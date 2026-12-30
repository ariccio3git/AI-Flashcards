// Import and export of decks beside what was there before them (DCK-04, step 5): unsaved
// work kept by the browser or in a file (Q-52), compaction, and a rollback build. Made-up
// content; devices, storage and browser storage are SIMULATED.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../src/core/transfer.js");
const { createRecovery } = require("../src/storage/recovery.js");
const { deck, world, pair, confirmed, fresh, totals, neverOverwritten } = require("./support/world.js");
const { AREA, shown, exported, add, added, rest, parts, records, deletes, study } = require("./support/imports.js");

test.afterEach(neverOverwritten);

const EAGER = { maintenance: { compaction: true }, capacity: { warn: 0 } };
const browser = () => {
  const map = new Map();
  const storage = {
    get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: (key) => { map.delete(key); },
  };
  return { map, options: () => ({ recovery: createRecovery({ storage, scope: "user1" }) }) };
};
// A file with deck "d1", studied: two of three cards answered in session "s1".
async function studied() {
  const source = await pair();
  const early = await exported(source.a.ws);
  await study(source.a, "d1", "s1", { c1: "good", c2: "again" });
  return { early, text: await exported(source.a.ws), source };
}
const answer = (device, cardId, rating = "good") => device.ws.recordAssessment("s1", cardId, { rating });
async function refused(env, change) {
  env.server.fail({ op: "set", code: "quota_exceeded", times: Infinity });
  assert.equal(await change().saved, "failed");
}

test("Q-52 IE-11 an import is the first thing in a workspace; an answer to its deck that can't be saved is back after the page was closed", async () => {
  const { text } = await studied();
  const env = world(500);
  const kept = browser();
  const a = await env.device(kept.options());
  await added(a.ws, text);
  await refused(env, () => answer(a, "c3"));
  assert.equal(totals(await fresh(env)).answered, 2);
  env.server.heal();
  // The workspace's own id was never stored either, so the user is asked, as for a first deck.
  const again = await env.device(kept.options());
  assert.equal(again.ws.heldWork().answers, 1);
  await confirmed(again.ws.keepHeld(again.ws.heldWork().eligible));
  assert.equal(totals(again.ws).answered, 3);
  for (const ws of [await fresh(env), await fresh(env, EAGER)]) assert.deepEqual([totals(ws).answered, ws.get("d1").cards.length], [3, 3]);
  assert.equal(kept.map.size, 0);
  // With the id stored, the next one comes back without a question.
  await refused(env, () => again.ws.editCard("d1", "c1", { back: "Rome" }, "cosmetic"));
  env.server.heal();
  const last = await env.device(kept.options());
  await rest();
  assert.equal(last.ws.status().held, 0);
  assert.equal((await fresh(env)).get("d1").cards.find((card) => card.id === "c1").back, "Rome");
});

test("Q-52 IE-02 unsaved work of a deck survives an update of the same deck by an import, from the browser or a file, and counts once", async () => {
  const { early, text } = await studied();
  const env = world(500);
  const kept = browser();
  const a = await env.device(kept.options());
  await added(a.ws, early);
  await confirmed(a.ws.createDeck(deck({ deckId: "own", name: "Own" })));
  await confirmed(a.ws.startSession("d1", { id: "mine", mode: "classic" }));
  await refused(env, () => a.ws.recordAssessment("mine", "c1", { rating: "easy" }));
  const file = a.ws.exportUnsaved();
  env.server.heal();
  // Another device imports and compacts meanwhile.
  const b = await env.device(EAGER);
  await added(b.ws, text);
  await study(b, "d1", "s9", { c3: "good" });
  await b.ws.compact({ groups: 9 });
  const again = await env.device(kept.options());
  await rest();
  assert.equal(again.ws.status().unsaved, 0);
  await confirmed(again.ws.importUnsaved(JSON.parse(JSON.stringify(file))));
  const total = totals(await fresh(env)).answered;
  assert.equal(total, 4, "two from the file, one from each device");
  await added(again.ws, text);
  assert.equal(totals(await fresh(env)).answered, total);
});

test("Q-52 IE-07 unsaved work that waits for the user's choice is no obstacle to export or import, and is not in the file", async () => {
  const { text } = await studied();
  const kept = browser();
  const first = world(300); // a first launch that never reached storage
  const lost = await first.device(kept.options());
  await refused(first, () => lost.ws.createDeck(deck({ deckId: "found", name: "Found" })));
  const env = world(500);
  const a = await env.device(kept.options());
  assert.ok(a.ws.status().held > 0);
  await added(a.ws, text);
  assert.deepEqual(T.readFile(await exported(a.ws)).counts.decks, 1);
  assert.ok(a.ws.status().held > 0, "still waiting");
  await confirmed(a.ws.keepHeld(a.ws.heldWork().eligible));
  assert.deepEqual((await fresh(env)).list().map((one) => one.deckId).sort(), ["d1", "found"]);
});

test("IE-04 IE-10 Q-52 back to the rollback build and forward again: a finished and an unfinished import, study, unsaved work and compaction there", async () => {
  const { text } = await studied();
  const other = world(100);
  const c = await other.device();
  await confirmed(c.ws.createDeck(deck({ deckId: "d2", name: "Rivers" })));
  await confirmed(c.ws.createDeck(deck({ deckId: "d3", name: "Lakes" })));
  const more = await exported(c.ws);

  const env = world(500);
  const kept = browser();
  const a = await env.device(kept.options());
  await added(a.ws, text);
  const [doneParts, doneRecords] = [parts(env.server), records(env.server)];
  env.server.fail({ op: "set", path: AREA, after: 1, times: Infinity });
  add(a.ws, more); // the page is closed in the middle
  await rest();
  env.server.heal();
  const area = parts(env.server);
  assert.equal(area.length, doneParts.length + 1);

  const back = await env.device({ ...kept.options(), ...EAGER, imports: false });
  assert.deepEqual([back.ws.status().canImport, back.ws.status().imports.unfinished.documents], [false, 1]);
  assert.equal((await back.ws.planImport(more)).code, "disabled");
  assert.deepEqual(shown(back.ws).map(({ entry }) => entry.deckId), ["d1"], "the finished one is there");
  await confirmed(answer(back, "c3"));
  await refused(env, () => back.ws.editCard("d1", "c2", { back: "Rome" }, "cosmetic"));
  env.server.heal();
  const later = await env.device({ ...kept.options(), ...EAGER, imports: false });
  await rest();
  await later.ws.compact({ groups: 9 });
  assert.equal(later.ws.get("d1").cards.find((card) => card.id === "c2").back, "Rome");
  assert.equal(T.readFile(await exported(later.ws)).counts.answers, 3, "it can export");

  const forward = await env.device(kept.options());
  assert.deepEqual(shown(forward.ws), shown(later.ws));
  await added(forward.ws, more);
  assert.deepEqual(forward.ws.list().map((one) => one.deckId).sort(), ["d1", "d2", "d3"]);
  assert.equal(forward.ws.status().imports.unfinished.documents, 0);
  assert.ok(doneRecords.concat(area).every((path) => env.server.paths().includes(path)), "nothing of the import area is gone");
  assert.deepEqual(deletes(env.server).filter((path) => path.startsWith(AREA)), []);
});
