// TD-08 (PLT-10): each platform has its own maintenance lock, and whatever is not clearly
// approved is locked. The "platforms" here are made up, on storage in memory: an open lock
// in this file says nothing about a real platform and opens nothing in the application.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createArtifactAdapter, MAINTENANCE_APPROVAL } = require("../src/storage/artifact-adapter.js");
const { createMemoryAdapter } = require("../src/storage/memory-adapter.js");
const { openMemoryPlatform } = require("../src/platform/memory.js");
const { createPlatform } = require("./support/platform.js");
const { sourceFiles } = require("./support/boundaries.js");
const { deck, tick, world, confirmed, fresh, visible, neverOverwritten } = require("./support/world.js");

test.afterEach(neverOverwritten);

const ON = { compaction: true, purge: true };
const OFF = { compaction: false, purge: false };
const EAGER = { capacity: { warn: 0 } }; // compacts from two documents

// A made-up platform with user data: a store of its own, and an adapter that states what
// `lock` holds, or nothing.
function platform(lock = {}) {
  const env = world();
  const device = async (options = {}) => {
    const link = { ...env.server.device(), disposable: false, ...lock };
    return { ...await env.device({ adapter: link, maintenance: ON, ...EAGER, ...options }), link };
  };
  return { ...env, device };
}
const deletes = (env) => env.server.writes.filter(({ op }) => op === "delete").length;
// A deck with several documents, and a second one that is deleted.
async function filled(env) {
  const { ws } = await env.device({ maintenance: {} });
  await confirmed(ws.createDeck(deck()));
  await confirmed(ws.renameDeck("d1", "Maps"));
  await confirmed(ws.renameDeck("d1", "Atlas"));
  await confirmed(ws.createDeck(deck({ deckId: "d2", name: "Gone" })));
  await confirmed(ws.deleteDeck("d2"));
}
// What really happens when everything that removes documents is tried: { compaction, purge }.
async function tried(env, options) {
  await filled(env);
  const { ws } = await env.device(options);
  const before = visible(ws);
  const start = deletes(env);
  const compact = await ws.compact();
  const compacted = deletes(env) - start;
  const canDelete = ws.status().canDeleteForever;
  const sweep = await ws.sweep();
  const erase = await ws.deleteForever("d2", { confirmed: true });
  const purged = deletes(env) - start - compacted;
  assert.deepEqual(visible(await fresh(env, { maintenance: {} })), before, "the deck in use is unchanged");
  if (!compact.ok) assert.deepEqual([compact.code, compacted], ["disabled", 0]);
  else assert.ok(compacted >= 2);
  assert.equal(canDelete, erase.ok);
  assert.equal(sweep.ok, erase.ok);
  if (!erase.ok) assert.deepEqual([sweep.code, erase.code, purged], ["disabled", "disabled", 0]);
  else assert.ok(purged >= 1);
  return { compaction: compact.ok, purge: erase.ok };
}

test("each permission opens exactly its own work, and only together with its switch", async () => {
  const flags = [false, true];
  for (const compaction of flags) for (const purge of flags) {
    const approval = { compaction, purge };
    assert.deepEqual(await tried(platform({ maintenanceApproval: approval })), approval, JSON.stringify(approval));
    assert.deepEqual(await tried(platform({ maintenanceApproval: ON }), { maintenance: approval }), approval, `switches ${JSON.stringify(approval)}`);
  }
  assert.deepEqual(await tried(platform({ maintenanceApproval: ON }), { maintenance: undefined }), OFF, "approved, but not switched on");
});

test("an approval on one platform opens nothing on another, side by side in one program", async () => {
  const [open, locked, silent] = [platform({ maintenanceApproval: ON }), platform({ maintenanceApproval: OFF }), platform()];
  for (const env of [open, locked, silent]) await filled(env);
  const [a, b, c] = [await open.device(), await locked.device(), await silent.device()];
  assert.ok((await a.ws.compact()).removed >= 2);
  for (const { ws } of [b, c]) {
    assert.equal((await ws.compact()).code, "disabled");
    assert.equal((await ws.deleteForever("d2", { confirmed: true })).code, "disabled");
    assert.equal(ws.status().canDeleteForever, false);
  }
  assert.equal((await a.ws.deleteForever("d2", { confirmed: true })).ok, true);
  assert.equal((await b.ws.sweep()).code, "disabled", "still, after the other one did it");
  assert.deepEqual([deletes(locked), deletes(silent)], [0, 0]);
});

test("unknown, unconfigured and malformed approvals are locked", async () => {
  for (const [what, lock] of Object.entries({
    "nothing stated": {}, "undefined": { maintenanceApproval: undefined }, "null": { maintenanceApproval: null }, "empty": { maintenanceApproval: {} },
    "true for everything": { maintenanceApproval: true }, "a word": { maintenanceApproval: "compaction" }, "a list": { maintenanceApproval: ["compaction", "purge"] },
    "words": { maintenanceApproval: { compaction: "true", purge: "yes" } }, "numbers": { maintenanceApproval: { compaction: 1, purge: 1 } },
    "objects": { maintenanceApproval: { compaction: {}, purge: [true] } }, "other names": { maintenanceApproval: { Compaction: true, all: true, automatic: true, "*": true } },
    "by platform name": { maintenanceApproval: { claude: ON, chatgpt: ON } }, "in another place": { approved: ON, ACCEPTED: ON, name: "claude" },
    "disposable, but not exactly": { disposable: "true" }, "disposable as a number": { disposable: 1 }, "disposable not stated": { disposable: undefined },
  })) assert.deepEqual(await tried(platform(lock)), OFF, what);
});

test("half an approval leaves the other half locked", async () => {
  assert.deepEqual(await tried(platform({ maintenanceApproval: { compaction: true } })), { compaction: true, purge: false });
  assert.deepEqual(await tried(platform({ maintenanceApproval: { purge: true } })), { compaction: false, purge: true });
});

test("the application cannot give the approval itself", async () => {
  const options = { maintenance: { ...ON, maintenanceApproval: ON, approved: true, disposable: true }, maintenanceApproval: ON, disposable: true };
  assert.deepEqual(await tried(platform({ maintenanceApproval: OFF }), options), OFF);
  assert.deepEqual(await tried(platform(), options), OFF);
});

test("automatic upkeep is planned only where approved, and does only that", async () => {
  const run = async (approval) => {
    const env = platform({ maintenanceApproval: approval });
    await filled(env);
    const timers = [];
    const { ws } = await env.device({ maintenance: { ...ON, automatic: true }, delay: (work) => timers.push(work) });
    const stop = ws.watch();
    await tick();
    const planned = timers.length;
    for (const work of timers.splice(0)) await work();
    stop();
    return { planned, removed: deletes(env) };
  };
  assert.deepEqual(await run(OFF), { planned: 0, removed: 0 });
  assert.deepEqual(await run(undefined), { planned: 0, removed: 0 });
  const { planned, removed } = await run({ compaction: true, purge: false });
  assert.ok(planned === 1 && removed >= 2);
  assert.equal((await run({ compaction: false, purge: true })).removed, 0, "nothing was confirmed for permanent deletion");
});

test("disposable storage needs no approval, but still every switch", async () => {
  for (const lock of [{ disposable: true }, { disposable: true, maintenanceApproval: OFF }]) {
    assert.deepEqual(await tried(platform(lock)), ON);
    assert.deepEqual(await tried(platform(lock), { maintenance: { compaction: true } }), { compaction: true, purge: false });
    assert.deepEqual(await tried(platform(lock), { maintenance: undefined }), OFF);
  }
});

test("restoring is never locked: it removes nothing", async () => {
  const env = platform();
  await filled(env);
  const { ws } = await env.device();
  assert.equal((await ws.keepDeck("d2")).ok, true);
  assert.equal(ws.get("d2").name, "Gone");
  assert.equal(deletes(env), 0);
});

test("the real adapters: Claude is open for compaction only (owner, 2026-12-29) and cannot be changed while running; only a test area is disposable; memory states nothing", async () => {
  const { claude } = createPlatform().page("user-1");
  const [user, area] = [await createArtifactAdapter({ claude }), await createArtifactAdapter({ claude, testArea: "run-1" })];
  for (const adapter of [user, area]) {
    assert.equal(adapter.maintenanceApproval, MAINTENANCE_APPROVAL);
    assert.deepEqual({ ...adapter.maintenanceApproval }, { compaction: true, purge: false });
    assert.throws(() => { adapter.maintenanceApproval.purge = true; }, TypeError);
  }
  assert.deepEqual([user.disposable, area.disposable], [false, true]);
  for (const adapter of [createMemoryAdapter(), createMemoryAdapter().device(), openMemoryPlatform().storage]) {
    assert.deepEqual([adapter.disposable, "maintenanceApproval" in adapter], [true, false]);
  }
});

// No approval may be given anywhere without this test being changed on purpose.
test("only Claude's own file holds a lock, and there is none for all platforms", () => {
  const src = path.join(__dirname, "..", "src");
  const read = (file) => fs.readFileSync(path.join(src, file), "utf8");
  const files = sourceFiles(src);
  assert.deepEqual(files.filter((file) => /MAINTENANCE_APPROVAL/.test(read(file))), ["storage/artifact-adapter.js"]);
  assert.deepEqual(files.filter((file) => /\bACCEPTED\b/.test(read(file))), []);
  assert.deepEqual(Object.keys(require("../src/storage/maintenance.js")), ["createMaintenance"]);
});
