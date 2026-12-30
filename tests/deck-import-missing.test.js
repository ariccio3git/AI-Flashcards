// A completion record whose parts are not all there (DCK-04, IE-04, IE-07). Nothing moves
// parts out of the import area today, so a listed part that a read does not find is
// missing: the import must stay hidden, be reported, and never enter an export as if it
// were whole. Found by the independent QA of checkpoint 017ed1f. Made-up content;
// devices and storage are SIMULATED.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../src/core/transfer.js");
const I = require("../src/core/import-area.js");
const { createMemoryAdapter } = require("../src/storage/memory-adapter.js");
const { deck, world, pair, confirmed, fresh, neverOverwritten } = require("./support/world.js");
const { AREA, shown, exported, planned, added, rest, parts, records, study } = require("./support/imports.js");

test.afterEach(neverOverwritten);

// "d1" and "own" are here; the import updates "d1", adds "d2", and adds "d3" as deleted.
// whole: every document afterwards. news: the parts of that import, without its record.
async function finished() {
  const source = await pair();
  const old = await exported(source.a.ws);
  await study(source.a, "d1", "s1", { c1: "good", c2: "again" });
  await confirmed(source.a.ws.editCard("d1", "c3", { back: "Rome" }, "cosmetic")); // otherwise both imports share its content
  await confirmed(source.a.ws.createDeck(deck({ deckId: "d2", name: "Rivers" })));
  await study(source.a, "d2", "s2", { c1: "easy" });
  await confirmed(source.a.ws.createDeck(deck({ deckId: "d3", name: "Gone" })));
  await confirmed(source.a.ws.deleteDeck("d3"));
  const text = await exported(source.a.ws);
  const env = world(500);
  const a = await env.device();
  await added(a.ws, old);
  await confirmed(a.ws.createDeck(deck({ deckId: "own", name: "Own" })));
  const [before, earlier] = [shown(a.ws), env.server.paths()];
  await added(a.ws, text);
  const [record] = records(env.server).filter((path) => !earlier.includes(path));
  const whole = new Map(env.server.paths().map((path) => [path, env.server.peek(path)]));
  return { text, before, after: shown(a.ws), whole, record, news: whole.get(record).parts.map((id) => AREA + id), device: env.device };
}
// Storage that holds these documents, except some.
function holding(docs, missing = []) {
  const server = createMemoryAdapter();
  for (const [path, doc] of docs) if (!missing.includes(path)) server.seed(path, doc);
  return server;
}
const open = async (from, server, options = {}) => (await from.device({ adapter: server.device(), ...options })).ws;
const subsets = (all) => Array.from({ length: 2 ** all.length - 1 }, (_, i) => all.filter((_one, bit) => (i + 1) & (1 << bit)));
const ids = (left) => left.map(({ deckId }) => deckId).sort();
const waiting = (ws) => ws.status().imports.unfinished.decks.toSorted();

test("IE-04 whichever parts of a finished import a fresh workspace does not find, it shows nothing of it, says so, and shows all of it once they are there", async () => {
  const from = await finished();
  assert.ok(from.news.length >= 5);
  for (const missing of subsets(from.news)) {
    const server = holding(from.whole, missing);
    const ws = await open(from, server);
    assert.deepEqual(shown(ws), from.before, `without ${missing}`);
    assert.deepEqual(waiting(ws), ["d1", "d2", "d3"], "also a deck of which nothing is there");
    assert.deepEqual(ws.get("d1").imports.length, 1, "not said to be imported by it");
    // They arrive one by one, in another order.
    for (const path of missing.toReversed()) {
      assert.deepEqual(shown(ws), from.before);
      server.seed(path, from.whole.get(path));
      await ws.sync();
    }
    assert.deepEqual(shown(ws), from.after, `after ${missing} arrived`);
    assert.deepEqual([waiting(ws), ws.get("d1").imports.length], [[], 2]);
  }
});

test("IE-04 an open page learns by itself that the missing parts are there, and never shows a part of the import", async () => {
  const from = await finished();
  for (const missing of from.news) {
    const server = holding(from.whole, [missing]);
    const ws = await open(from, server);
    const states = [from.before, from.after].map((one) => JSON.stringify(one));
    ws.subscribe(() => assert.ok(states.includes(JSON.stringify(shown(ws)))));
    const stop = ws.watch();
    await rest();
    assert.deepEqual(shown(ws), from.before);
    await server.device().set(missing, from.whole.get(missing));
    await rest();
    stop();
    assert.deepEqual(shown(ws), from.after);
  }
});

test("IE-11 an import that was visible stays so on an open device whose later reads miss parts of it", async () => {
  const from = await finished();
  const server = holding(from.whole);
  const ws = await open(from, server);
  assert.deepEqual(shown(ws), from.after);
  for (const path of from.news) await server.device().delete(path);
  await ws.sync();
  assert.deepEqual(shown(ws), from.after);
  assert.deepEqual([waiting(ws), ws.get("d2").imports.length], [[], 1]);
  assert.deepEqual(shown(await open(from, server)), from.before, "a fresh one can't know it");
});

test("IE-04 IE-11 records that share parts: what one whole import shows stays, the incomplete one adds nothing until it is whole", async () => {
  const from = await finished();
  const of = (deckId) => from.news.filter((path) => path.startsWith(`${AREA}${deckId}~`));
  const other = I.recordOf({ parts: of("d2").map((path) => path.slice(AREA.length)), imported: "2027-03-04", exported: null, source: "export" });
  const again = I.recordOf({ parts: from.whole.get(from.record).parts, imported: "2027-03-06", exported: null, source: "export" });
  const [d2] = [from.after.find(({ entry }) => entry.deckId === "d2")];
  for (const records_ of [[other], [other, again]]) {
    const docs = new Map([...from.whole, ...records_.map(({ id, doc }) => [AREA + id, doc])]);
    for (const missing of [...of("d1"), ...of("d3")]) {
      const server = holding(docs, [missing]);
      const ws = await open(from, server);
      assert.deepEqual(shown(ws), [...from.before, d2].sort((x, y) => (x.entry.deckId < y.entry.deckId ? -1 : 1)), missing);
      assert.deepEqual(waiting(ws), ["d1", "d3"]);
      assert.deepEqual(ws.get("d2").imports.map(({ imported }) => imported), ["2027-03-04"]);
      server.seed(missing, from.whole.get(missing));
      await ws.sync();
      assert.deepEqual(shown(ws), from.after);
    }
    // Missing in both: neither shows anything.
    const none = await open(from, holding(docs, [of("d2")[0]]));
    assert.deepEqual(shown(none), from.before);
  }
});

test("IE-07 an incomplete import never enters an export as if it were whole: its decks are named, and the file says that it is partial", async () => {
  const from = await finished();
  for (const missing of subsets(from.news)) {
    const server = holding(from.whole, missing);
    // A device that has not seen the import, and one that holds all of it in memory.
    const full = holding(from.whole);
    const seen = await open(from, full);
    for (const path of missing) await full.device().delete(path);
    for (const ws of [await open(from, server), seen]) {
      const asked = await ws.exportDecks();
      assert.deepEqual([asked.code, ids(asked.leftOut || [])], ["partial", ["d1", "d2", "d3"]], `without ${missing}`);
      assert.ok(asked.leftOut.every(({ reason }) => reason === "incomplete"));
      for (const deckId of ["d1", "d2"]) assert.equal((await ws.exportDecks({ deckIds: [deckId] })).ok, false);
      assert.equal((await ws.exportDecks({ deckIds: ["own"] })).complete, true, "another deck is not held up");
      const made = await ws.exportDecks({ accept: { decks: ["d1", "d2", "d3"], unconfirmed: 0 } });
      const file = T.readFile(made.text);
      assert.deepEqual([file.complete, file.decks.map((one) => one.deckId), ids(file.leftOut)], [false, ["own"], ["d1", "d2", "d3"]]);
    }
    for (const path of missing) server.seed(path, from.whole.get(path));
    assert.equal(T.readFile(await exported(await open(from, server))).counts.decks, 4);
  }
});

test("IE-07 the same when the decks were studied since: the ordinary documents alone don't pass for the whole deck", async () => {
  const from = await finished();
  const server = holding(from.whole);
  const device = await from.device({ adapter: server.device() });
  await study(device, "d1", "s8", { c3: "good" });
  await study(device, "d2", "s9", { c2: "good" });
  const after = shown(device.ws);
  const docs = new Map(server.paths().map((path) => [path, server.peek(path)]));
  for (const missing of from.news) {
    const later = holding(docs, [missing]);
    const ws = await open(from, later);
    assert.deepEqual(ids((await ws.exportDecks()).leftOut), ["d1", "d2", "d3"], missing);
    assert.equal(ws.get("d2").cards.length, 0, "no cards of an import that is not whole");
    later.seed(missing, from.whole.get(missing));
    await ws.sync();
    assert.deepEqual(shown(ws), after);
  }
});

test("IE-04 IE-09 the same file finishes such an import, writing only what is missing, also when no new import may start", async () => {
  const from = await finished();
  for (const date of ["2027-03-05", "2027-03-20"]) for (const missing of [...from.news.map((path) => [path]), from.news]) {
    const server = holding(from.whole, missing);
    const ws = await open(from, server, { date, importLimits: { startShare: 0 } });
    const plan = await planned(ws, from.text);
    const start = server.writes.length;
    const result = await ws.importDecks(plan, { decks: ["d1", "d2", "d3"] });
    // Its record is there already, so it is visible with the last part.
    assert.ok(result.ok || (result.code === "changed" && result.plan.decks.every(({ here, refusal }) => refusal === "nothing_new" || here === "deleted")), JSON.stringify(result));
    assert.deepEqual(server.writes.slice(start).filter(({ path }) => !records(server).includes(path)).map(({ path }) => path).sort(), missing.toSorted());
    assert.deepEqual([shown(ws), shown(await open(from, server))], [from.after, from.after]);
  }
});

test("IE-07 an unreadable record may belong to an update of a deck that is here: it is not exported as if nothing were missing", async () => {
  const from = await finished();
  const docs = new Map([...from.whole, [from.record, { ...from.whole.get(from.record), imported: "someday" }]]);
  const ws = await open(from, holding(docs));
  assert.deepEqual(shown(ws), from.before);
  assert.deepEqual(ids((await ws.exportDecks()).leftOut || []), ["d1", "d2", "d3"]);
});
