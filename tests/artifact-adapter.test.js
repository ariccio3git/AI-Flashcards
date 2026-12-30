// The Artifact adapter against a stand-in for the documented platform API. Nothing
// here ran on the platform.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createArtifactAdapter } = require("../src/storage/artifact-adapter.js");
const { createWorkspace } = require("../src/storage/workspace.js");
const { openPrivateTest } = require("../src/storage/private-test.js");
const { createPlatform } = require("./support/platform.js");
const { card, deck, tick, confirmed } = require("./support/world.js");

const seeded = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
let devices = 0;
async function open(platform, { uid = "user-1", before, pageSize = 3, testArea = null, ...options } = {}) {
  const page = platform.page(uid, { before });
  const adapter = await createArtifactAdapter({ claude: page.claude, pageSize, testArea });
  const timers = [];
  let time = 0;
  const ws = adapter && createWorkspace({
    adapter, today: () => "2027-03-05", now: () => ++time, random: seeded(++devices * 7919), delay: (work) => timers.push(work), ...options,
  });
  return { page, adapter, ws, timers };
}
const view = (ws) => JSON.parse(JSON.stringify([ws.get("d1"), ws.history("d1"), ws.activeSession("d1")]));

const AREA = { testArea: "run-1" }; // where compaction may run
async function studied(platform, options) {
  const a = await open(platform, options);
  await a.ws.load();
  await confirmed(a.ws.createDeck(deck({ cards: Array.from({ length: 8 }, (_, i) => card("n" + i)) })));
  await confirmed(a.ws.startSession("d1", { id: "s1", mode: "classic" }));
  for (let i = 0; i < 8; i++) await confirmed(a.ws.recordAssessment("s1", "n" + i, { rating: "good" }));
  return a;
}

test("the whole workspace works on the documented API, inside the user's private area", async () => {
  const platform = createPlatform();
  const a = await studied(platform);
  assert.ok([...platform.docs.keys()].every((p) => /^data\/users\/user-1\/app\/(content|progress|control)\/[A-Za-z0-9~_-]+$/.test(p)));
  const b = await open(platform);
  await b.ws.load();
  assert.deepEqual(view(b.ws), view(a.ws));
  assert.equal((await open(platform, { uid: null })).adapter, null);
  const other = await open(platform, { uid: "user-2" });
  await other.ws.load();
  assert.deepEqual(other.ws.list(), []);
  assert.notEqual(other.adapter.scope, a.adapter.scope);
  assert.ok(!a.adapter.scope.includes("user"));
});

test("more than 1,000 documents are read page by page, each once", async () => {
  const platform = createPlatform();
  for (let i = 0; i < 2345; i++) platform.docs.set(`data/users/user-1/app/progress/d1~w-${i}`, JSON.stringify({ k: `000000~w-${i}`, i }));
  for (const pageSize of [200, 1000]) {
    const { adapter } = await open(platform, { pageSize });
    platform.calls.length = 0;
    const found = await adapter.list("app/progress");
    assert.equal(new Set(found.map(([id]) => id)).size, 2345);
    assert.equal(found.length, 2345);
    assert.equal(platform.calls.length, Math.floor(2345 / pageSize) + 1);
  }
});

test("a reader paging while other devices compact and save misses no fact that was stored when it began", async () => {
  let vanished = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const random = seeded(seed * 733);
    const platform = createPlatform();
    const a = await studied(platform, AREA);
    const expected = view(a.ws);
    const steps = [];
    const paused = ({ name }) => (name === "query" ? undefined : new Promise((resolve) => steps.push(resolve)));
    const works = [];
    for (let i = 0; i < 2; i++) {
      const c = await open(platform, { ...AREA, before: paused, maintenance: { compaction: true }, capacity: { warn: 0 } });
      works.push((async () => { for (let n = 0; n < 3; n++) await c.ws.compact({ groups: 9 }); })());
    }
    const advance = async (times) => {
      for (let i = 0; i < times; i++) {
        await tick();
        if (steps.length) steps.splice(Math.floor(random() * steps.length), 1)[0]();
      }
    };
    await advance(Math.floor(random() * 10));
    const reader = await open(platform, { ...AREA, pageSize: 2, before: () => advance(Math.floor(random() * 12)) });
    const count = platform.docs.size;
    await reader.ws.load();
    if (platform.docs.size < count) vanished += 1;
    assert.deepEqual(view(reader.ws), expected, `seed ${seed}`);
    for (let i = 0; i < 400; i++) { await tick(); steps.splice(0).forEach((go) => go()); }
    await Promise.all(works);
    const after = await open(platform, AREA);
    await after.ws.load();
    assert.deepEqual(view(after.ws), expected);
  }
  assert.ok(vanished > 50, "documents really disappeared while reading");
});

test("a cached answer is never taken for what is stored", async () => {
  const platform = createPlatform();
  const a = await studied(platform);
  a.page.state.cached = true;
  await assert.rejects(a.adapter.list("app/content"), { code: "unavailable" });
  await assert.rejects(a.adapter.get([...platform.docs.keys()][0].replace("data/users/user-1/", "")), { code: "unavailable" });
  const b = await open(platform);
  b.page.state.cached = true;
  assert.equal((await b.ws.load()).state, "load_failed");
  b.page.state.cached = false;
  assert.equal((await b.ws.load()).state, "ready");
});

test("the page's own unconfirmed writes are not reported as stored", async () => {
  const platform = createPlatform();
  const a = await studied(platform);
  const path = [...platform.docs.keys()].find((p) => p.includes("/progress/"));
  a.page.state.pending.add(path);
  const all = await a.adapter.list("app/progress");
  assert.ok(!all.some(([id]) => path.endsWith(id)));
  await assert.rejects(a.adapter.get(path.replace("data/users/user-1/", "")), { code: "unavailable" });
});

test("errors keep their documented code; unknown ones can be repeated; bad paths cannot", async () => {
  const platform = createPlatform();
  let error;
  const { adapter } = await open(platform, { before: () => { if (error) throw error; } });
  for (const [thrown, code] of [["quota_exceeded", "quota_exceeded"], ["revoked", "revoked"], ["queue_overflow", "unavailable"], [undefined, "unavailable"]]) {
    error = Object.assign(new Error(), { code: thrown });
    await assert.rejects(adapter.set("app/content/x", {}), { code });
  }
  error = null;
  await assert.rejects(adapter.set("app/content", {}), { code: "invalid_argument" });
  assert.equal(await adapter.get("app/content/none"), undefined);
});

test("subscriptions start with cached and repeated copies, deliver changes, and are renewed if they end", async () => {
  const platform = createPlatform();
  const a = await studied(platform);
  const b = await open(platform);
  await b.ws.load();
  let updates = 0;
  b.ws.subscribe(() => { updates += 1; });
  const stop = b.ws.watch();
  await tick();
  assert.equal(updates, 0, "nothing new in the first copies");
  await confirmed(a.ws.renameDeck("d1", "Capitals"));
  assert.equal(b.ws.get("d1").name, "Capitals");
  [...platform.listeners].forEach((listener) => listener.end("unavailable"));
  await confirmed(a.ws.renameDeck("d1", "Cities"));
  assert.equal(b.ws.get("d1").name, "Capitals");
  for (let i = 0; i < 3; i++) { b.timers.splice(0).forEach((work) => work()); for (let n = 0; n < 9; n++) await tick(); }
  assert.equal(b.ws.get("d1").name, "Cities");
  assert.equal(platform.listeners.size, 4, "one for each collection");
  stop();
  assert.equal(platform.listeners.size, 0);
});

test("the app hears when it is visible or online again", async () => {
  const events = () => {
    const map = new Map();
    return { addEventListener: (n, f) => map.set(n, f), removeEventListener: (n, f) => { if (map.get(n) === f) map.delete(n); }, map };
  };
  const page = { ...events(), document: { ...events(), visibilityState: "hidden" } };
  const adapter = await createArtifactAdapter({ claude: createPlatform().page("u").claude, page });
  let calls = 0;
  const stop = adapter.onResume(() => { calls += 1; });
  page.document.map.get("visibilitychange")();
  assert.equal(calls, 0);
  page.document.visibilityState = "visible";
  page.document.map.get("visibilitychange")();
  page.map.get("online")();
  page.map.get("pageshow")();
  assert.equal(calls, 3);
  stop();
  assert.equal(page.map.size + page.document.map.size, 0);
});

test("Q-49 on real data only compaction runs, and only when switched on; permanent deletion is refused even when switched on", async () => {
  const platform = createPlatform();
  await studied(platform);
  const start = async (maintenance) => {
    const timers = [];
    const d = await open(platform, { maintenance, capacity: { warn: 0 }, delay: (work) => timers.push(work) });
    await d.ws.load();
    return { ...d, timers, stop: d.ws.watch() };
  };
  const refused = async (...results) => { for (const result of results) assert.equal((await result).code, "disabled"); };

  const off = await start(undefined);
  await refused(off.ws.compact());
  const purge = await start({ purge: true, automatic: true });
  assert.deepEqual([off.timers.length, purge.timers.length], [0, 0], "nothing is planned");
  off.stop();
  purge.stop();

  const d = await start({ compaction: true, purge: true, automatic: true });
  assert.equal(d.timers.length, 1);
  await confirmed(d.ws.deleteDeck("d1"));
  platform.calls.length = 0;
  assert.equal(d.ws.status().canDeleteForever, false);
  await refused(d.ws.sweep(), d.ws.deleteForever("d1", { confirmed: true }));
  assert.deepEqual(platform.calls, []);
  const count = platform.docs.size;
  assert.ok((await d.ws.compact()).removed >= 2);
  assert.ok(platform.docs.size < count);
  assert.equal((await d.ws.keepDeck("d1")).ok, true, "the deleted deck is still there");
});

test("Q-49 the private test works in its own area, with every switch off at first", async () => {
  const platform = createPlatform();
  await studied(platform);
  const real = new Map(platform.docs);
  const launch = async (options) => {
    const timers = [];
    const ws = await openPrivateTest({
      claude: platform.page("user-1").claude, run: "run-1", today: () => "2027-03-05", appVersion: "1.0.0",
      random: seeded(++devices * 7919), delay: (work) => timers.push(work), ...options,
    });
    await ws.load();
    return { ws, timers };
  };
  const { ws } = await launch({ purge: "yes" });
  assert.deepEqual(ws.list(), [], "it starts empty");
  await confirmed(ws.createDeck(deck()));
  await confirmed(ws.renameDeck("d1", "Maps"));
  await confirmed(ws.deleteDeck("d1"));
  assert.equal((await ws.compact()).code, "disabled");
  assert.equal((await ws.deleteForever("d1", { confirmed: true })).code, "disabled");

  const some = await launch({ compaction: true, eager: true, slowDeletes: 1 });
  some.ws.watch();
  assert.equal(some.timers.length, 0, "only when asked for");
  assert.ok((await some.ws.compact()).removed > 0);
  assert.equal((await some.ws.sweep()).code, "disabled");
  const all = await launch({ compaction: true, purge: true, automatic: true });
  all.ws.watch();
  assert.equal(all.timers.length, 1);
  assert.equal((await all.ws.deleteForever("d1", { confirmed: true })).complete, true);

  // The app's own data was never touched, and documents have the depth the platform asks for.
  for (const [path, text] of real) assert.equal(platform.docs.get(path), text);
  const mine = [...platform.docs.keys()].filter((path) => !real.has(path));
  assert.ok(mine.length && mine.every((path) => path.startsWith("data/users/user-1/private-test/run-1/app/")));
  await assert.rejects(launch({ run: "../app" }), TypeError);
  await assert.rejects(launch({ run: "" }), TypeError);
});
