// The storage limits of imports when several devices import at once, and storage that is
// really full (DCK-04, IE-04, IE-09; docs/import-export.md "Hard and best-effort limits").
// Made-up content; devices and storage are simulated, also the platform's quota.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../src/core/documents.js");
const { storageError } = require("../src/storage/memory-adapter.js");
const { card, deck, world, confirmed, fresh, neverOverwritten } = require("./support/world.js");
const { AREA, plain, shown, exported, planned, offered, add, added, rest, parts, records, deletes, study } = require("./support/imports.js");

test.afterEach(neverOverwritten);

const sizeOf = (server, paths = server.paths()) => paths.reduce((sum, path) => sum + D.byteSize(server.peek(path)), 0);
const area = (server) => server.paths().filter((path) => path.startsWith(AREA));

// Two files of four decks each, and the size of what one of them stores.
async function twoFiles() {
  const files = [];
  for (const [i, name] of ["a", "b"].entries()) {
    const source = await world(700 + 50 * i).device();
    for (let n = 0; n < 4; n++) {
      await confirmed(source.ws.createDeck(deck({ deckId: `${name}${n}`, name: `${name}${n}` })));
      await study(source, `${name}${n}`, `${name}s${n}`, { c1: "good", c2: "again" });
    }
    files.push(await exported(source.ws));
  }
  const trial = world(900);
  await added((await trial.device()).ws, files[0]);
  return { files, bytes: sizeOf(trial.server, parts(trial.server)), documents: parts(trial.server).length };
}
// The device's writes to the import area fail from its `count`-th on.
function cutAfter(device, count) {
  const set = device.link.set;
  let writes = 0;
  device.link.set = (path, doc) => (path.startsWith(AREA) && writes++ >= count ? Promise.reject(storageError("invalid_argument")) : set(path, doc));
}
const LIMITS = ({ bytes, documents }) => ({
  unfinishedBytes: { unfinishedBytes: Math.round(bytes * 1.3) }, unfinishedDocuments: { unfinishedDocuments: documents + 2 },
  areaBytes: { areaBytes: Math.round(bytes * 1.3) }, areaDocuments: { areaDocuments: documents + 3 },
});

test("IE-09 two devices that start at once can pass a shared limit together, by no more than what each may start; nothing is lost, and the next import is refused", async () => {
  const sizes = await twoFiles();
  for (const [name, importLimits] of Object.entries(LIMITS(sizes))) {
    const env = world(500);
    const devices = [await env.device({ importLimits }), await env.device({ importLimits })];
    await confirmed(devices[0].ws.createDeck(deck({ deckId: "own", name: "Own" })));
    await devices[1].ws.sync();
    const ordinary = env.server.paths().map((path) => [path, env.server.peek(path)]);
    const own = shown(devices[0].ws);
    const results = await Promise.all(devices.map(({ ws }, i) => add(ws, sizes.files[i])));
    assert.deepEqual(results.map((one) => one.ok), [true, true], name);
    assert.equal(parts(env.server).length, 2 * sizes.documents);
    const ws = await fresh(env, { importLimits });
    assert.equal(ws.list().length, 9);
    assert.deepEqual(shown(ws).filter(({ entry }) => entry.deckId === "own"), own);
    for (const [path, doc] of ordinary) assert.deepEqual(env.server.peek(path), doc);
    assert.deepEqual(deletes(env.server), []);
    // From now on every device sees it, and starts nothing more in a full area.
    if (name.startsWith("area")) {
      const more = await world(800).device();
      await confirmed(more.ws.createDeck(deck({ deckId: "more", name: "More" })));
      const writes = env.server.writes.length;
      assert.equal((await add(ws, await exported(more.ws))).code, "limit_imports");
      assert.equal(env.server.writes.length, writes);
    }
  }
});

test("IE-04 IE-09 two imports that were cut short at the same time can both be finished, wherever they stopped", async () => {
  const sizes = await twoFiles();
  for (const [name, importLimits] of Object.entries(LIMITS(sizes))) {
    for (let stop = 1; stop <= sizes.documents; stop++) for (const order of [[0, 1], [1, 0]]) {
      const env = world(500);
      const devices = [await env.device({ importLimits }), await env.device({ importLimits })];
      devices.forEach((device) => cutAfter(device, stop));
      const results = await Promise.all(devices.map(({ ws }, i) => add(ws, sizes.files[i])));
      assert.ok(results.every((one) => !one.ok), `${name}, ${stop}`);
      assert.deepEqual((await fresh(env)).list(), []);
      for (const i of order) await added(await fresh(env, { importLimits }), sizes.files[i]);
      const ws = await fresh(env);
      assert.deepEqual([ws.list().length, ws.status().imports.unfinished.documents], [8, 0], `${name}, ${stop}`);
    }
  }
});

test("IE-09 an import that has begun still keeps its own limit, and the space for upkeep and deletion", async () => {
  const { files, bytes, documents } = await twoFiles();
  const begun = async () => {
    const env = world(500);
    const device = await env.device();
    cutAfter(device, 3);
    assert.equal((await add(device.ws, files[0])).ok, false);
    return env;
  };
  const env = await begun();
  const writes = env.server.writes.length;
  const refused = async (options, code) => assert.equal((await add(await fresh(env, options), files[0])).code, code, JSON.stringify(options));
  await refused({ importLimits: { unfinishedDocuments: documents - 1 } }, "limit_unfinished_imports");
  await refused({ importLimits: { unfinishedBytes: bytes - 1 } }, "limit_unfinished_imports");
  // A new import has to stay under 80% of the workspace, one that has begun under 96%.
  const capacity = { documents: Math.ceil((documents + 1) / 0.95) };
  await refused({ capacity: { documents: Math.floor((documents + 1) / 0.96) } }, "storage_restricted");
  assert.equal(env.server.writes.length, writes);
  assert.equal((await add(await (await world(600).device({ capacity })).ws, files[0])).code, "storage_restricted");
  await added(await fresh(env, { capacity }), files[0]);
  // If only the record is missing, no estimate stands in the way.
  const last = world(500);
  const device = await last.device();
  cutAfter(device, documents);
  assert.equal((await add(device.ws, files[0])).code, "interrupted");
  await added(await fresh(last, { capacity: { documents: 2 }, importLimits: { areaDocuments: 1 } }), files[0]);
});

test("IE-09 a new import has to leave the workspace below 80%, counted with what is there, in bytes and in documents; the user's own work goes on to 90%", async () => {
  const { files } = await twoFiles();
  const start = async () => {
    const env = world(500);
    await confirmed((await env.device()).ws.createDeck(deck({ deckId: "own", name: "Own" })));
    return env;
  };
  const trial = await start();
  const before = trial.server.paths().length;
  await added(await fresh(trial), files[0]);
  const after = { bytes: sizeOf(trial.server), documents: trial.server.paths().length };
  for (const [key, used] of Object.entries(after)) {
    for (const [share, code] of [[0.79, undefined], [0.8, "storage_restricted"], [0.85, "storage_restricted"]]) {
      const env = await start();
      const ws = await fresh(env, { capacity: { [key]: used / share } });
      assert.equal((await add(ws, files[0])).code, code, `${key} at ${share}`);
      assert.equal(env.server.paths().length, code ? before : after.documents, "refused before the first write");
      if (!code) continue;
      // The limit is for imports only.
      await confirmed(ws.addCard("own", card("c9")));
      await confirmed(ws.editCard("own", "c1", { back: "Rome" }, "cosmetic"));
    }
  }
});

test("IE-09 with the 80% limit, two imports that start at once stay below 90%, and both can be finished between 80% and 96%", async () => {
  const { files, bytes, documents } = await twoFiles();
  // Room for one import below 80%, as each device sees it, but not for both. No import is
  // larger than a tenth of the workspace, as with the real limits.
  for (const [key, one] of Object.entries({ bytes: bytes + 500, documents: documents + 1 })) {
    const capacity = { [key]: one * 10 };
    const env = world(500);
    const { ws } = await env.device();
    const size = () => (key === "bytes" ? sizeOf(env.server) : env.server.paths().length);
    for (let n = 0; size() + one < 0.795 * capacity[key] - (key === "bytes" ? 1000 : 2); n++) {
      await confirmed(ws.createDeck(deck({ deckId: `own${n}`, name: `Own ${n}`, cards: [card("c1")] })));
    }
    const devices = [await env.device({ capacity }), await env.device({ capacity })];
    devices.forEach((device) => cutAfter(device, documents - 2));
    const cut = await Promise.all(devices.map((device, i) => add(device.ws, files[i])));
    assert.ok(cut.every((result) => result.code === "not_saved"), `${key}: ${JSON.stringify(cut)}`);
    for (const file of files) await added(await fresh(env, { capacity }), file);
    const share = size() / capacity[key];
    assert.ok(share > 0.8 && share < 0.9, `${key}: ${share}`);
    const last = await fresh(env, { capacity });
    assert.equal(last.list().filter(({ deckId }) => /^[ab]\d$/.test(deckId)).length, 8);
    assert.equal(last.status().usage.level, "warning");
  }
});

/* ---------- storage that is really full ---------- */

// Simulated storage that refuses what does not fit, as the platform documents it.
function limited(first) {
  const env = world(first);
  const quota = { bytes: Infinity, refused: 0 };
  const device = async (options) => {
    const link = env.server.device();
    const set = link.set;
    link.set = async (path, doc) => {
      const now = env.server.peek(path) === undefined ? 0 : D.byteSize(env.server.peek(path));
      if (sizeOf(env.server) - now + D.byteSize(doc) > quota.bytes) {
        quota.refused += 1;
        throw storageError("quota_exceeded");
      }
      return set(path, doc);
    };
    return { ...await env.device({ ...options, adapter: link }), link };
  };
  return { ...env, device, quota };
}

test("IE-04 IE-09 two imports, study and compaction on storage that fills up at any point: nothing stored is changed or lost, and everything can be finished once there is room", async () => {
  const { files, bytes } = await twoFiles();
  let [none, one, both, unsaved, stopped] = [0, 0, 0, 0, 0];
  for (let step = 0; step <= 24; step++) {
    const env = limited(500);
    const [a, b, c] = [await env.device(), await env.device(), await env.device({ maintenance: { compaction: true }, capacity: { warn: 0 } })];
    await confirmed(a.ws.createDeck(deck({ deckId: "own", name: "Own" })));
    await study(a, "own", "o1", { c1: "good", c2: "hard" });
    await Promise.all([b, c].map(({ ws }) => ws.sync()));
    const before = shown(a.ws);
    const kept = env.server.paths().map((path) => [path, env.server.peek(path)]);
    env.quota.bytes = Math.round(sizeOf(env.server) + (bytes * 2.4 * step) / 24);

    const work = [add(a.ws, files[0]), add(b.ws, files[1])];
    await rest(3);
    const own = [c.ws.startSession("own", { id: "o2", mode: "classic", endCurrent: true })];
    for (const cardId of ["c1", "c2", "c3"]) own.push(c.ws.recordAssessment("o2", cardId, { rating: "good" }));
    const results = await Promise.all(work);
    const saved = await Promise.all(own.map((change) => change.saved));
    for (const result of results) assert.ok(result.ok || result.code === "storage_full", `step ${step}: ${JSON.stringify(result)}`);
    if (results.every((result) => result.ok)) both += 1; else if (results.some((result) => result.ok)) one += 1; else none += 1;

    // Each import is there whole or not at all, and everything from before is as it was.
    for (const [path, doc] of kept) assert.deepEqual(env.server.peek(path), doc, `step ${step}`);
    const ws = await fresh(env);
    const ids = ws.list().map(({ deckId }) => deckId).filter((id) => id !== "own").sort();
    assert.deepEqual(ids, ["a", "b"].filter((_, i) => results[i].ok).flatMap((name) => [0, 1, 2, 3].map((n) => name + n)), `step ${step}`);
    if (saved.every((state) => state === "failed")) assert.deepEqual(shown(ws).filter(({ entry }) => entry.deckId === "own"), before);
    // What was not saved is not hidden from the user, and can be exported.
    const failed = saved.filter((state) => state === "failed").length;
    assert.equal(c.ws.status().failures.length > 0, failed > 0, `step ${step}`);
    assert.equal(c.ws.exportUnsaved().entries.length > 0, failed > 0);
    unsaved += failed ? 1 : 0;

    // Compaction needs room for its checkpoint first. Without it, it removes nothing.
    const compacted = await (await env.device({ maintenance: { compaction: true }, capacity: { warn: 0 } })).ws.compact({ groups: 9 });
    if (!compacted.ok) { stopped += 1; assert.equal(compacted.code, "interrupted"); }
    assert.ok(deletes(env.server).every((path) => !path.startsWith(AREA)));
    assert.deepEqual(plain(shown(await fresh(env))), plain(shown(ws)), `step ${step}, after compaction`);

    // Room again: the same files, and "Retry" for the user's own work.
    env.quota.bytes = Infinity;
    c.ws.retry();
    await c.ws.flush();
    for (const [i, { ws: again }] of [a, b].entries()) await added(again, files[i]);
    const end = await fresh(env);
    assert.deepEqual([end.list().length, end.history("own").totals.answered, end.status().imports.unfinished.documents], [9, 5, 0], `step ${step}`);
    for (const name of ["a", "b"]) for (let n = 0; n < 4; n++) assert.deepEqual([end.get(name + n).cards.length, end.history(name + n).totals.answered], [3, 2]);
    assert.deepEqual(env.server.overwrites, []);
  }
  for (const [what, count] of Object.entries({ none, one, both, unsaved, stopped })) assert.ok(count > 0, `${what} was tried`);
});

test("IE-04 storage that is full at the last step says so; an answer that was only lost is recognised", async () => {
  const { files } = await twoFiles();
  const env = world(500);
  const { ws } = await env.device();
  env.server.fail({ op: "set", path: `${AREA}~`, code: "quota_exceeded" });
  assert.equal((await add(ws, files[0])).code, "storage_full");
  assert.deepEqual([ws.list(), ws.status().usage.level, records(env.server)], [[], "ok", []]);
  const plan = await planned(ws, files[0]);
  assert.equal((await ws.importDecks(plan, { decks: offered(plan) })).ok, true);
  env.server.fail({ op: "set", path: `${AREA}~`, code: "quota_exceeded", applied: true });
  await added(ws, files[1]);
  assert.deepEqual([(await fresh(env)).list().length, area(env.server).length], [8, 18]);
  await confirmed(ws.addCard("a0", card("c9")));
});
