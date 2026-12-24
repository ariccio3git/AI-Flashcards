// The contract tests have to notice a faulty adapter. Each one here is the working
// Claude adapter (simulated) with one fault, and names the cases that must fail.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { failures, checkEnv, CASES } = require("./support/adapter-contract.js");
const { claudeEnv, memoryEnv } = require("./support/adapter-envs.js");

const orElse = async (call, value) => { try { return await call(); } catch { return value; } };

const BROKEN = [
  { fault: "lists only the first page", caught: ["complete"],
    change: (a) => ({ list: async (path) => (await a.list(path)).slice(0, 3) }) },
  { fault: "passes a partial list off as complete", caught: ["partial"],
    change(a, env) {
      const fail = env.fail;
      let requests = 0; // answered before the failure
      env.fail = (code, options = {}) => { requests = options.after || 0; fail(code, options); };
      return { list: async (path) => {
        try { return await a.list(path); } catch (error) {
          if (!requests) throw error;
          env.heal();
          return (await a.list(path)).slice(0, 3 * requests);
        }
      } };
    } },
  { fault: "repeats an entry across pages", caught: ["complete"],
    change: (a) => ({ list: async (path) => { const all = await a.list(path); return all.length > 3 ? [...all, all[2]] : all; } }) },
  { fault: "lists other collections too", caught: ["complete"],
    change: (a) => ({ list: async (path) => [...await a.list(path), ...(path === "app/content" ? await a.list("app/progress") : [])] }) },
  { fault: "answers from a cache when storage does not", caught: ["cached", "errors", "pending"],
    change(a) {
      const copies = new Map();
      return {
        async set(path, doc) { await a.set(path, doc); copies.set(path, JSON.parse(JSON.stringify(doc))); },
        get: (path) => orElse(() => a.get(path), copies.get(path)),
        list: (path) => orElse(() => a.list(path), [...copies].filter(([p]) => p.startsWith(path)).map(([p, doc]) => [p.slice(path.length + 1), doc])),
      };
    } },
  { fault: "treats an unanswered read as no data", caught: ["cached", "errors", "partial"],
    change: (a) => ({ get: (path) => orElse(() => a.get(path)), list: (path) => orElse(() => a.list(path), []) }) },
  { fault: "swallows failed writes", caught: ["errors", "full", "size"],
    change: (a) => ({ set: (path, doc) => orElse(() => a.set(path, doc)), delete: (path) => orElse(() => a.delete(path)) }) },
  { fault: "passes unknown error codes through", caught: ["unknown-errors", "ended"],
    change(a, env) {
      const fail = env.fail;
      let raw = null;
      env.fail = (code, options) => { raw = { code }; fail(code, options); };
      const through = (call) => async (...args) => { try { return await call(...args); } catch (error) { throw Object.assign(error, raw); } };
      return { get: through(a.get), set: through(a.set), delete: through(a.delete), list: through(a.list),
        subscribe: (path, change, end) => a.subscribe(path, change, (code) => end(code === "unavailable" ? "something_new" : code)) };
    } },
  { fault: "reports revoked access as a passing problem", caught: ["errors"],
    change: (a) => ({ get: async (path) => { try { return await a.get(path); } catch (error) { throw Object.assign(error, { code: "unavailable" }); } } }) },
  { fault: "shows every user the same documents", caught: ["users", "scope"],
    change: async (a, env) => { const shared = await env.openGood({ user: "user-a" }); return { ...shared }; } },
  { fault: "uses the user id as scope", caught: ["scope"],
    change: (a, env, { user = "user-a" } = {}) => ({ scope: user }) },
  { fault: "merges a write into the old document", caught: ["whole"],
    change: (a) => ({ set: async (path, doc) => a.set(path, { ...(path.startsWith("app/content") && await orElse(() => a.get(path))), ...doc }) }) },
  { fault: "refuses to repeat a write", caught: ["repeat"],
    change: (a) => ({ set: async (path, doc) => {
      if (await orElse(() => a.get(path))) assert.fail("exists already");
      return a.set(path, doc);
    } }) },
  { fault: "fails when there is nothing to delete", caught: ["delete"],
    change: (a) => ({ delete: async (path) => { if (await a.get(path) === undefined) throw new Error("not found"); return a.delete(path); } }) },
  { fault: "does not delete", caught: ["delete", "full", "changes"], change: () => ({ delete: async () => {} }) },
  { fault: "returns null for a missing document", caught: ["missing"],
    change: (a) => ({ get: async (path) => (await a.get(path)) ?? null }) },
  { fault: "drops null values", caught: ["round-trip"],
    change: (a) => ({ get: async (path) => { const doc = await a.get(path); return doc && Object.fromEntries(Object.entries(doc).filter(([, v]) => v !== null)); } }) },
  { fault: "hands out its own objects", caught: ["copies"],
    change(a) {
      const held = new Map();
      return { get: async (path) => { const doc = await a.get(path); if (doc && !held.has(path)) held.set(path, doc); return doc && held.get(path); } };
    } },
  { fault: "loses one of two simultaneous writes", caught: ["parallel"],
    change(a, env) {
      return { set: async (path, doc) => {
        if (env.writing) return;
        env.writing = true;
        try { await a.set(path, doc); } finally { env.writing = false; }
      } };
    } },
  { fault: "shows another device's confirmed write only from the second reading on", caught: ["visible", "round-trip"],
    change(a) {
      const known = new Set(); // written here, or found before
      return {
        set: async (path, doc) => { await a.set(path, doc); known.add(path); },
        list: async (path) => (await a.list(path)).filter(([id]) => {
          const old = known.has(`${path}/${id}`);
          known.add(`${path}/${id}`);
          return old;
        }),
      };
    } },
  { fault: "keeps reporting changes after it was stopped", caught: ["changes"],
    change: (a) => ({ subscribe: (...args) => { a.subscribe(...args); return () => {}; } }) },
  { fault: "says nothing when a subscription ends", caught: ["ended"],
    change: (a) => ({ subscribe: (path, change) => a.subscribe(path, change, () => {}) }) },
  { fault: "never reports the app's return", caught: ["resume"], change: () => ({ onResume: () => () => {} }) },
  { fault: "calls real data disposable", caught: ["disposable"], change: () => ({ disposable: true }) },
  { fault: "stores the sort key wrongly", caught: ["round-trip"],
    change: (a) => ({ set: (path, doc) => a.set(path, { ...doc, k: `${doc.k}!` }) }) },
  { fault: "does not keep what it confirmed", caught: ["write-once", "round-trip"], change: () => ({ set: async () => {} }) },
];

function brokenEnv(change) {
  const env = claudeEnv();
  env.openGood = env.open;
  env.open = async (options) => {
    const good = await env.openGood(options);
    return { ...good, ...await change(good, env, options) };
  };
  return env;
}

test("an unchanged adapter in the same wrapping passes every case", async () => {
  assert.deepEqual([...await failures(() => brokenEnv(() => ({})))], []);
});

for (const { fault, caught, change } of BROKEN) {
  test(`caught: an adapter that ${fault}`, async () => {
    const failed = await failures(() => brokenEnv(change));
    for (const id of caught) {
      assert.ok(failed.has(id), `case "${id}" did not notice; failed: ${[...failed.keys()]}`);
      assert.ok(failed.get(id) instanceof assert.AssertionError, `case "${id}" failed by accident: ${failed.get(id)}`);
    }
  });
}

test("every case is shown to notice at least one fault", () => {
  const caught = new Set(BROKEN.flatMap((one) => one.caught));
  assert.deepEqual(CASES.map(({ id }) => id).filter((id) => !caught.has(id)), []);
});

test("a hook cannot be left out without a reason", () => {
  assert.doesNotThrow(() => checkEnv(memoryEnv()));
  const env = memoryEnv();
  delete env.notApplicable.cached;
  assert.throws(() => checkEnv(env), /cached/);
  assert.throws(() => checkEnv({ ...claudeEnv(), users: undefined }), /users/);
  assert.throws(() => checkEnv({ ...claudeEnv(), notApplicable: { errors: "no" } }), /errors/);
});
