// The storage adapter contract (docs/storage.md "Adapter contract") as tests. Every
// adapter runs the same cases; a new one needs only an environment. How to add one:
// docs/storage.md "Contract tests".
//
// makeEnv() -> a new, empty store:
//   open({ user })       an adapter for "user-a" (the default) or "user-b". Opening
//                        again for the same user is another device
//   testDataOnly         what `disposable` has to be
//   pageSize             lists longer than this need several requests, if there is a limit
//   documentBytes        the largest document the store takes
//   fail(code, { after }) every store request fails with this code, after `after` of them
//   heal()               ends fail()
//   settle()             waits until notifications have arrived. Optional
//   notApplicable        { hook: reason } for each hook below that is left out:
//   users: true          the store keeps several users
//   unknownErrors: true  fail() can also produce codes outside the contract
//   cached(on)           answers now come from a cache, not from storage
//   pending(path)        the page's own write to this path is not confirmed yet
//   endSubscriptions(code)  the platform ends all subscriptions
//   resume()             the app is visible again. Needed if the adapter has onResume
// A case whose hook is not applicable is reported as skipped, with the reason. A hook
// that is missing without a reason is an error, so nothing is left out unnoticed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../../src/core/documents.js");
const { createWorkspace } = require("../../src/storage/workspace.js");
const { deck, confirmed } = require("./world.js");

// Every code an adapter may report. Others count as "unavailable".
const CODES = ["unavailable", "resource_exhausted", "quota_exceeded", "invalid_argument", "transform_error",
  "revoked", "not_granted", "capability_disabled", "capability_removed"];
const HOOKS = ["users", "unknownErrors", "cached", "pending", "endSubscriptions", "resume"];

const CONTENT = "app/content";
const doc = (id, extra = {}) => ({ schemaVersion: 1, deckId: "d1", k: D.sortKey(0, id), ...extra });
const put = (adapter, id, extra) => adapter.set(`${CONTENT}/d1~${id}`, doc(id, extra));
const at = (id) => `${CONTENT}/d1~${id}`;
const ids = (found) => found.map(([id]) => id).sort();
const settle = async (env) => {
  if (env.settle) return env.settle();
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setImmediate(resolve));
};
const operations = (adapter) => [
  ["get", () => adapter.get(at("a"))], ["list", () => adapter.list(CONTENT)],
  ["set", () => put(adapter, "b")], ["delete", () => adapter.delete(at("a"))],
];
// Rejects with an Error that carries exactly this code.
async function refuses(call, code, message) {
  let error;
  try { await call(); } catch (thrown) { error = thrown; }
  assert.ok(error instanceof Error, `${message}: must fail`);
  assert.equal(error.code, code, message);
}

const CASES = [
  { id: "missing", title: "a missing document is undefined and an empty collection is an empty list", async run(env) {
    const adapter = await env.open();
    assert.equal(await adapter.get(at("none")), undefined);
    assert.deepEqual(await adapter.list(CONTENT), []);
  } },
  { id: "round-trip", title: "what is saved is read back unchanged, also by another device", async run(env) {
    const adapter = await env.open();
    const body = { text: "Zoë 学生 🎓 \" \\ \n", list: [1, null, { deep: [] }], zero: 0, no: false, none: null };
    await put(adapter, "a", body);
    for (const reader of [adapter, await env.open()]) {
      assert.deepEqual(await reader.get(at("a")), doc("a", body));
      assert.deepEqual(await reader.list(CONTENT), [["d1~a", doc("a", body)]]);
    }
  } },
  { id: "copies", title: "stored documents are not shared with the caller", async run(env) {
    const adapter = await env.open();
    const mine = doc("a", { card: { front: "Q" } });
    const saving = adapter.set(at("a"), mine);
    mine.card.front = "changed after the call";
    await saving;
    (await adapter.get(at("a"))).card.front = "changed after reading";
    (await adapter.list(CONTENT))[0][1].card.front = "changed after listing";
    assert.equal((await adapter.get(at("a"))).card.front, "Q");
  } },
  { id: "repeat", title: "repeating a write leaves one document with the same content", async run(env) {
    const [a, b] = [await env.open(), await env.open()];
    for (const adapter of [a, a, b]) await put(adapter, "a", { n: 1 });
    assert.deepEqual(await a.list(CONTENT), [["d1~a", doc("a", { n: 1 })]]);
  } },
  { id: "whole", title: "a write replaces the whole document and merges nothing", async run(env) {
    const adapter = await env.open();
    await put(adapter, "a", { old: 1 });
    await put(adapter, "a", { fresh: 2 });
    assert.deepEqual(await adapter.get(at("a")), doc("a", { fresh: 2 }));
  } },
  { id: "delete", title: "a deleted document is gone, others stay, and deleting nothing succeeds", async run(env) {
    const adapter = await env.open();
    await put(adapter, "a");
    await put(adapter, "b");
    await adapter.delete(at("a"));
    assert.equal(await adapter.get(at("a")), undefined);
    assert.deepEqual(ids(await adapter.list(CONTENT)), ["d1~b"]);
    await assert.doesNotReject(async () => { await adapter.delete(at("a")); await adapter.delete(at("never")); });
  } },
  { id: "complete", title: "a list holds every document of its collection once, whatever its length and order", async run(env) {
    const adapter = await env.open();
    await adapter.set("app/progress/d1~other", doc("other"));
    const page = env.pageSize || 3;
    const expected = [];
    // Neither ids nor writes are in sort-key order, and generations differ.
    for (const upTo of [page - 1, page, page + 1, 2 * page, 3 * page + 1]) {
      while (expected.length < upTo) {
        const id = `n${(expected.length * 7) % 101}`;
        await adapter.set(at(id), doc(id, { k: D.sortKey(expected.length % 3, id) }));
        expected.push(`d1~${id}`);
      }
      assert.deepEqual(ids(await adapter.list(CONTENT)), expected.slice().sort(), `${upTo} documents`);
    }
  } },
  { id: "parallel", title: "simultaneous writes of two devices are all kept", async run(env) {
    const [a, b] = [await env.open(), await env.open()];
    await Promise.all([0, 1, 2, 3].flatMap((n) => [put(a, `a${n}`), put(b, `b${n}`)]));
    assert.equal((await a.list(CONTENT)).length, 8);
  } },
  { id: "visible", title: "a confirmed write is in every read that starts afterwards, on every device", async run(env) {
    const devices = [await env.open(), await env.open()];
    for (let n = 0; n < 6; n++) {
      const others = put(devices[1 - (n % 2)], `other${n}`); // still under way
      await put(devices[n % 2], `n${n}`);
      for (const reader of devices) {
        const found = ids(await reader.list(CONTENT));
        for (let i = 0; i <= n; i++) assert.ok(found.includes(`d1~n${i}`), `n${i} is missing`);
        assert.ok(await reader.get(at(`n${n}`)), "and by itself");
      }
      await others;
    }
  } },
  { id: "errors", title: "every failure is reported with its contract code, and heals", async run(env) {
    const adapter = await env.open();
    await put(adapter, "a");
    for (const code of CODES) {
      env.fail(code);
      for (const [name, call] of operations(adapter)) await refuses(call, code, `${name}, ${code}`);
      env.heal();
    }
    assert.deepEqual(ids(await adapter.list(CONTENT)), ["d1~a"], "refused changes were not made");
  } },
  { id: "unknown-errors", needs: "unknownErrors", title: "an unknown failure counts as unavailable", async run(env) {
    const adapter = await env.open();
    for (const code of ["something_new", undefined]) {
      env.fail(code);
      for (const [name, call] of operations(adapter)) await refuses(call, "unavailable", `${name}, ${code}`);
      env.heal();
    }
  } },
  { id: "partial", title: "a list that fails on the way is a failure, never a shorter list", async run(env) {
    const adapter = await env.open();
    const count = 3 * (env.pageSize || 3);
    for (let i = 0; i < count; i++) await put(adapter, `n${i}`);
    for (const after of [0, 1, 2]) {
      env.fail("unavailable", { after });
      let found = null;
      try { found = await adapter.list(CONTENT); } catch (error) { assert.equal(error.code, "unavailable"); }
      env.heal();
      assert.ok(found === null || found.length === count, `${found && found.length} of ${count} documents passed off as all`);
    }
  } },
  { id: "full", title: "a full store refuses writes and can still be read and cleared", async run(env) {
    const adapter = await env.open();
    await put(adapter, "a");
    env.fail("quota_exceeded");
    await refuses(() => put(adapter, "b"), "quota_exceeded", "set");
    env.heal();
    assert.equal(await adapter.get(at("b")), undefined);
    await adapter.delete(at("a"));
    assert.deepEqual(await adapter.list(CONTENT), []);
  } },
  { id: "size", title: "a document of the largest approved size fits; one the store cannot hold is refused", async run(env) {
    const adapter = await env.open();
    const text = "x".repeat(D.LIMITS.documentBytes - 200);
    await put(adapter, "a", { text });
    assert.equal((await adapter.get(at("a"))).text, text);
    await refuses(() => put(adapter, "b", { text: "x".repeat(env.documentBytes + 1) }), "invalid_argument", "too large");
    assert.equal(await adapter.get(at("b")), undefined);
  } },
  { id: "cached", needs: "cached", title: "a cached answer is a failure, not what is stored", async run(env) {
    const adapter = await env.open();
    await put(adapter, "a");
    env.cached(true);
    await refuses(() => adapter.get(at("a")), "unavailable", "get");
    await refuses(() => adapter.get(at("none")), "unavailable", "get, missing");
    await refuses(() => adapter.list(CONTENT), "unavailable", "list");
    env.cached(false);
    assert.deepEqual(ids(await adapter.list(CONTENT)), ["d1~a"]);
  } },
  { id: "pending", needs: "pending", title: "the page's own unconfirmed write is not reported as stored", async run(env) {
    const adapter = await env.open();
    await put(adapter, "a");
    await put(adapter, "b");
    env.pending(at("a"));
    await refuses(() => adapter.get(at("a")), "unavailable", "get");
    assert.deepEqual(ids(await adapter.list(CONTENT)), ["d1~b"]);
  } },
  { id: "changes", title: "a subscription reports another device's changes until it is stopped", async run(env) {
    const [a, b] = [await env.open(), await env.open()];
    if (!a.subscribe) return; // optional
    const heard = new Map();
    const stop = a.subscribe(CONTENT, (id, found) => heard.set(id, found), () => {});
    await b.set("app/progress/d1~other", doc("other"));
    await put(b, "a", { n: 1 });
    await settle(env);
    assert.deepEqual([...heard], [["d1~a", doc("a", { n: 1 })]]);
    await b.delete(at("a"));
    await settle(env);
    assert.ok(heard.has("d1~a") && heard.get("d1~a") === undefined, "removed");
    stop();
    await put(b, "late");
    await settle(env);
    assert.ok(!heard.has("d1~late"), "stopped");
  } },
  { id: "ended", needs: "endSubscriptions", title: "a subscription ended by the platform says so once, with a contract code", async run(env) {
    const adapter = await env.open();
    for (const [code, expected] of [["revoked", "revoked"], ["something_new", "unavailable"]]) {
      const ended = [];
      adapter.subscribe(CONTENT, () => {}, (reason) => ended.push(reason));
      await settle(env);
      env.endSubscriptions(code);
      await settle(env);
      assert.deepEqual(ended, [expected]);
    }
  } },
  { id: "resume", needs: "resume", title: "the app's return is reported until stopped", async run(env) {
    const adapter = await env.open();
    let calls = 0;
    const stop = adapter.onResume(() => { calls += 1; });
    env.resume();
    assert.ok(calls > 0, "reported");
    stop();
    const before = calls;
    env.resume();
    assert.equal(calls, before, "stopped");
  } },
  { id: "disposable", title: "only a store of test data calls itself disposable", async run(env) {
    assert.strictEqual((await env.open()).disposable, env.testDataOnly);
  } },
  { id: "scope", needs: "users", title: "the scope is stable, differs between users and does not reveal them", async run(env) {
    const [a, again, b] = [await env.open(), await env.open(), await env.open({ user: "user-b" })];
    assert.ok(typeof a.scope === "string" && a.scope.length > 0);
    assert.equal(again.scope, a.scope);
    assert.notEqual(b.scope, a.scope);
    assert.ok(!a.scope.includes("user-a"));
  } },
  { id: "users", needs: "users", title: "users never see or change each other's documents", async run(env) {
    const [a, b] = [await env.open(), await env.open({ user: "user-b" })];
    const heard = [];
    const stop = b.subscribe ? b.subscribe(CONTENT, (id) => heard.push(id), () => {}) : () => {};
    await put(a, "a", { n: 1 });
    await settle(env);
    stop();
    assert.equal(await b.get(at("a")), undefined);
    assert.deepEqual(await b.list(CONTENT), []);
    assert.deepEqual(heard, []);
    await b.delete(at("a"));
    await put(b, "a", { n: 2 });
    assert.deepEqual(await a.get(at("a")), doc("a", { n: 1 }));
  } },
  // Not a duty of the adapter: what the shared code promises to every adapter.
  { id: "write-once", title: "the workspace writes each document once, with a unique sort key, and reads it back", async run(env) {
    const inner = await env.open();
    const written = new Map();
    const adapter = { ...inner, set(path, body) {
      const text = D.canonical(body);
      assert.equal(written.get(path) ?? text, text, `${path} was written with other content`);
      written.set(path, text);
      return inner.set(path, body);
    } };
    let seed = 7919;
    let time = 0;
    const open = async (on) => {
      const ws = createWorkspace({
        adapter: on, today: () => "2027-03-05", now: () => ++time, delay: () => {},
        random: () => (seed = (seed * 48271) % 2147483647) / 2147483647,
      });
      assert.equal((await ws.load()).state, "ready");
      return ws;
    };
    const ws = await open(adapter);
    await confirmed(ws.createDeck(deck()));
    await confirmed(ws.startSession("d1", { id: "s1", mode: "classic" }));
    for (const id of ["c1", "c2", "c3"]) await confirmed(ws.recordAssessment("s1", id, { rating: "good" }));
    await confirmed(ws.renameDeck("d1", "Capitals"));
    const keys = [...written].map(([path, text]) => [path, JSON.parse(text).k]);
    assert.ok(keys.length >= 6);
    for (const [path, k] of keys) assert.match(k, /^\d{6}~./, path);
    assert.equal(new Set(keys.map(([, k]) => k)).size, keys.length, "unique");
    const other = await open(await env.open());
    assert.equal(other.get("d1")?.name, "Capitals");
    assert.equal(other.history("d1").totals.answered, ws.history("d1").totals.answered);
  } },
];

function checkEnv(env) {
  const reasons = env.notApplicable || {};
  for (const hook of HOOKS) {
    assert.notEqual(!!env[hook], !!reasons[hook], `"${hook}" needs either the hook or the reason why it does not apply`);
  }
  for (const hook of Object.keys(reasons)) assert.ok(HOOKS.includes(hook), `"${hook}" cannot be left out`);
}

function testContract(name, makeEnv) {
  test(`${name}: the environment is complete`, () => checkEnv(makeEnv()));
  const { notApplicable = {} } = makeEnv();
  for (const { id, needs, title, run } of CASES) {
    const reason = needs && notApplicable[needs];
    test(`${name}: ${title} [${id}]`, { skip: reason ? `not applicable: ${reason}` : false }, () => run(makeEnv()));
  }
}

// Runs every case and returns the failed ones as a map of id to error.
async function failures(makeEnv) {
  checkEnv(makeEnv());
  const failed = new Map();
  for (const { id, needs, run } of CASES) {
    const env = makeEnv();
    if (needs && !env[needs]) continue;
    try { await run(env); } catch (error) { failed.set(id, error); }
  }
  return failed;
}

module.exports = { testContract, failures, checkEnv, CASES, CODES };
