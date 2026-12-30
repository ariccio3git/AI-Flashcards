// Export of decks by the workspace (DCK-04, step 2): IE-01, IE-07 and IE-08 of
// docs/import-export.md. Made-up content; devices and storage are simulated.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../src/core/documents.js");
const T = require("../src/core/transfer.js");
const { card, deck, tick, world, pair, confirmed, fresh, sync, start, rate, neverOverwritten } = require("./support/world.js");
const { library, factsIn } = require("./support/library.js");
const { facts } = require("./support/transfer.js");
const { AREA, plain, shown, exported, add, added, rest, deletes, study } = require("./support/imports.js");

test.afterEach(neverOverwritten);

const EAGER = { maintenance: { compaction: true }, capacity: { warn: 0 } };
const decksOf = (text) => { const file = T.readFile(text); assert.equal(file.ok, true, `${file.problems}`); return file; };

test("IE-01 a library exported and imported into an empty workspace shows the same, also on the next device and beside other decks", async () => {
  const source = await fresh(await library());
  const made = await source.exportDecks();
  assert.deepEqual([made.ok, made.complete, plain(made.counts), made.leftOut, made.unfinished], [true, true, { decks: 4, cards: 9, sessions: 4, answers: 12 }, [], []]);
  for (const own of [false, true]) {
    const env = world(900);
    const a = await env.device();
    if (own) await confirmed(a.ws.createDeck(deck()));
    const before = shown(a.ws);
    const result = await added(a.ws, made.text);
    assert.deepEqual([...result.decks].sort(), ["bells", "harbour", "ropes", "tides"]);
    const expected = [...before, ...shown(source)].sort((x, y) => (x.entry.deckId < y.entry.deckId ? -1 : 1));
    assert.deepEqual(shown(a.ws), expected);
    const later = await fresh(env);
    assert.deepEqual(shown(later), expected);
    assert.equal(later.get("tides").cards[1].conflict.kind, "text");
    assert.equal(later.activeSession("harbour").cards[0].answer.canRate, true, "the pending rating");
    assert.deepEqual(plain(later.get("tides").imports), [{ imported: "2027-03-05", exported: made.exportedAt, source: "export" }]);
    // What was imported can be exported again, with the same facts.
    assert.deepEqual(decksOf(await exported(later, { deckIds: ["bells", "harbour", "ropes", "tides"] })).decks.map(facts), decksOf(made.text).decks.map(facts));
  }
});

test("DCK-04 one deck, or a group, is exported alone; together they make the library", async () => {
  const source = await fresh(await library());
  const one = await exported(source, { deckIds: ["tides"] });
  assert.deepEqual(decksOf(one).decks.map((d) => d.deckId), ["tides"]);
  const others = await exported(source, { deckIds: ["ropes", "bells", "harbour"] });
  const { device } = world(900);
  const { ws } = await device();
  await added(ws, one);
  await added(ws, others);
  assert.deepEqual(shown(ws), shown(source));
  assert.equal((await source.exportDecks({ deckIds: ["tides", "nowhere"] })).code, "unknown_deck");
  for (const bad of [[], "tides"]) assert.equal((await source.exportDecks({ deckIds: bad })).code, "invalid");
  const empty = await (await world(950).device()).ws.exportDecks();
  assert.deepEqual([empty.code, empty.leftOut], ["nothing_to_export", []]);
});

/* ---------- one confirmed moment (IE-08) ---------- */

// Runs `work` while the exporting device waits for the answer to its `at`-th list.
function during(device, at, work, always = false) {
  const list = device.link.list;
  let calls = 0;
  device.link.list = async (collection) => {
    const early = calls % 2 === 0; // before or after the answer was made
    const found = early ? null : await list(collection);
    if (calls++ === at || (always && calls > at)) await work();
    return found || list(collection);
  };
  return () => calls;
}

for (const [what, change] of Object.entries({
  "studies, edits and adds a deck": async (b) => {
    await study(b, "d1", "s2", { c1: "good", c2: "again" });
    await confirmed(b.ws.editCard("d1", "c3", { back: "Rome" }, "cosmetic"));
    await confirmed(b.ws.createDeck(deck({ deckId: "d2", name: "New", cards: [card("n1")] })));
  },
  compacts: async (b) => { await b.ws.compact({ groups: 9 }); },
  "finishes an import": async (b, text) => { await added(b.ws, text); },
})) {
  test(`IE-08 an export while another device ${what}, at any moment, holds one state that was stored`, async () => {
    const other = world(800);
    const far = await other.device();
    await confirmed(far.ws.createDeck(deck({ deckId: "far", name: "Far", cards: [card("f1"), card("f2")] })));
    await study(far, "far", "fs1", { f1: "good" });
    const text = await exported(far.ws);
    let last = 0;
    for (let at = 0; at <= last; at++) {
      const env = world();
      const a = await env.device();
      await confirmed(a.ws.createDeck(deck()));
      await study(a, "d1", "s1", { c1: "good", c2: "hard", c3: "easy" });
      const b = await env.device(EAGER);
      const states = [];
      const stored = () => states.push([...factsIn(env.server).values()].map(facts).sort().join());
      stored();
      // Between the steps of one change the store passes through further states.
      const peek = b.link.set;
      b.link.set = async (...call) => { await peek(...call); try { stored(); } catch { /* */ } };
      const calls = during(a, at, () => change(b, text));
      const made = await a.ws.exportDecks();
      last = Math.min(calls() - 1, 24);
      assert.equal(made.ok, true, `${at}: ${JSON.stringify(made)}`);
      const { decks } = decksOf(made.text);
      const near = decks.filter((d) => d.deckId !== "far").map(facts).sort().join();
      assert.ok(states.includes(near), `list ${at}: a state that never was`);
      const imported = decks.find((d) => d.deckId === "far");
      if (imported) assert.equal(facts(imported), facts(decksOf(text).decks[0]), `list ${at}: part of an import`);
    }
    assert.ok(last >= 11, "the change was tried at every list");
  });
}

test("IE-08 while another device keeps saving there is no export, and it works once that stops", async () => {
  const { a, b } = await pair();
  let busy = true;
  let n = 0;
  during(a, 4, async () => { if (busy) await confirmed(b.ws.renameDeck("d1", `Name ${n++}`)); }, true);
  assert.equal((await a.ws.exportDecks()).code, "changing");
  busy = false;
  assert.equal(decksOf(await exported(a.ws)).decks[0].name, `Name ${n - 1}`);
});

test("IE-08 the export waits for this device's own work, and never holds what is not confirmed", async () => {
  const { a } = await pair();
  a.link.hold();
  const change = a.ws.renameDeck("d1", "Capitals");
  let made = null;
  a.ws.exportDecks().then((result) => { made = result; });
  await rest();
  assert.equal(made, null, "it waits");
  a.link.release();
  await confirmed(change);
  await rest();
  assert.deepEqual([made.ok, made.complete, decksOf(made.text).decks[0].name], [true, true, "Capitals"]);

  // Without an answer it stops waiting after a while, and asks.
  a.link.hold();
  a.ws.renameDeck("d1", "Atlas");
  const asked = a.ws.exportDecks();
  await rest();
  await a.wait();
  const refused = await asked;
  assert.deepEqual([refused.code, refused.unconfirmed, refused.leftOut], ["partial", 1, []]);
  const partial = a.ws.exportDecks({ accept: { unconfirmed: 1 } });
  await rest();
  await a.wait();
  const file = decksOf((await partial).text);
  assert.deepEqual([file.complete, file.decks[0].name], [false, "Capitals"]);
  assert.equal(a.ws.exportUnsaved().entries.length, 1, "still offered as unsaved work");
  a.link.release();
});

test("IE-07 work that can't be stored is named; another deck's failed work does not matter to a single deck", async () => {
  const env = await pair();
  const { a, server } = env;
  await confirmed(a.ws.createDeck(deck({ deckId: "d2", name: "Two" })));
  server.fail({ op: "set", path: "app/content/d2", code: "quota_exceeded", times: Infinity });
  assert.equal(await a.ws.renameDeck("d2", "Full").saved, "failed");
  assert.equal((await a.ws.exportDecks()).unconfirmed, 1);
  assert.equal(decksOf(await exported(a.ws, { deckIds: ["d1"] })).complete, true);
  assert.equal((await a.ws.exportDecks({ deckIds: ["d2"] })).code, "partial");
  assert.equal(decksOf(await exported(a.ws, { accept: { unconfirmed: 1 } })).decks[1].name, "Two");
  // A deck of which nothing is stored: nothing but unconfirmed work.
  server.heal();
  server.fail({ op: "set", path: "app/", code: "quota_exceeded", times: Infinity });
  a.ws.retry();
  await rest();
  const third = await (await env.device()).ws.exportDecks({ deckIds: ["d3"] });
  assert.equal(third.code, "unknown_deck");
});

test("IE-08 no answer, a newer version or lost access: no export", async () => {
  const { a, server } = await pair();
  a.link.offline();
  assert.equal((await a.ws.exportDecks()).code, "not_ready");
  a.link.online();
  await tick();
  // Storage stops answering in the middle of the reads.
  server.fail({ op: "list", after: 9 });
  assert.equal((await a.ws.exportDecks()).code, "not_ready");
  server.heal();
  assert.equal((await a.ws.exportDecks()).ok, true);
  server.seed("app/content/d9~zz-1", { schemaVersion: 2, deckId: "d9", k: "000000~zz-1" });
  assert.equal((await a.ws.exportDecks()).code, "not_ready");
  assert.equal(a.ws.status().state, "read_only");
});

/* ---------- what can't be part of a file (IE-07) ---------- */

test("IE-07 damaged, undecided and incomplete decks stop the export, are named with the reason, and only those the user agreed to are left out", async () => {
  const env = world();
  const a = await env.device({ date: "2027-03-05" });
  for (const [deckId, name] of [["good", "Good"], ["torn", "Torn"], ["lost", "Lost card"], ["open", "Undecided"]]) await confirmed(a.ws.createDeck(deck({ deckId, name })));
  const { server } = env;
  // An unreadable entry.
  const torn = server.paths().find((path) => path.startsWith("app/content/torn~"));
  const doc = server.peek(torn);
  doc.cards.c2.text = { set: { "zz-1": { front: 7 } } };
  server.seed(torn, doc);
  // An answer to a card whose own save never arrived (kept as it is: owner, 2026-12-30).
  server.fail({ op: "set", path: "app/content/lost", code: "invalid_argument" });
  assert.equal(await a.ws.addCard("lost", card("c9")).saved, "failed");
  await study(a, "lost", "ls1", { c9: "good" });
  // A deletion that did not see a card added elsewhere.
  const b = await env.device();
  b.link.offline();
  const late = b.ws.addCard("open", card("c8"));
  await confirmed(a.ws.deleteDeck("open"));
  b.link.online();
  await confirmed(late);

  const ws = await fresh(env);
  const asked = await ws.exportDecks();
  assert.equal(asked.code, "partial");
  assert.deepEqual(asked.leftOut.map(({ deckId, name, reason }) => [deckId, name, reason]), [["lost", "Lost card", "incomplete"], ["open", "Undecided", "undecided"], ["torn", "Torn", "damaged"]]);
  assert.match(asked.leftOut[0].problems.join(), /c9 has no card|has no card/);
  assert.equal(asked.text, undefined);
  assert.equal((await ws.exportDecks({ accept: { decks: ["torn", "lost"] } })).code, "partial", "one was not agreed to");
  const file = decksOf(await exported(ws, { accept: { decks: ["torn", "lost", "open"] } }));
  assert.deepEqual([file.complete, file.leftOut.map((d) => d.reason), file.decks.map((d) => d.deckId)], [false, ["incomplete", "undecided", "damaged"], ["good"]]);
  // The preview says so too.
  const { plan } = await (await world(900).device()).ws.planImport((await ws.exportDecks({ accept: { decks: ["torn", "lost", "open"] } })).text);
  assert.deepEqual([plan.complete, plan.leftOut.length], [false, 3]);
  const alone = await ws.exportDecks({ deckIds: ["torn"], accept: { decks: ["torn"] } });
  assert.deepEqual([alone.code, alone.leftOut[0].reason], ["nothing_to_export", "damaged"]);
  assert.equal((await ws.exportDecks({ deckIds: ["good"] })).ok, true);
});

test("DCK-04 a deck that was never completely created holds nothing: it is named, and does not make the export partial", async () => {
  const env = await pair();
  env.server.fail({ op: "set", path: "app/content/d2", code: "invalid_argument" });
  assert.equal(await env.a.ws.createDeck(deck({ deckId: "d2", name: "Never" })).saved, "failed");
  const ws = await fresh(env);
  assert.equal(ws.list().find((d) => d.deckId === "d2").status, "unfinished");
  const made = await ws.exportDecks();
  assert.deepEqual([made.ok, made.complete, made.unfinished], [true, true, ["d2"]]);
  assert.deepEqual(decksOf(made.text).decks.map((d) => d.deckId), ["d1"]);
});

test("IE-07 decks over the approved limits are named, and a permanently deleted deck too", async () => {
  const env = await pair();
  const { a, b } = env;
  await confirmed(a.ws.createDeck(deck({ deckId: "many", name: "Many", cards: Array.from({ length: 199 }, (_, i) => card(`m${i}`)) })));
  await sync(b);
  b.link.offline();
  const late = b.ws.addCard("many", card("x1"));
  await confirmed(a.ws.addCard("many", card("x2")));
  b.link.online();
  await confirmed(late);
  for (const deckId of ["gone", "never"]) await confirmed(a.ws.createDeck(deck({ deckId, name: "Gone" })));
  await study(a, "gone", "gs1", { c1: "good" });
  const purger = await fresh(env, { maintenance: { purge: true } });
  for (const deckId of ["gone", "never"]) {
    await confirmed(a.ws.deleteDeck(deckId));
    await purger.sync();
    assert.equal((await purger.deleteForever(deckId, { confirmed: true })).ok, true);
  }
  const asked = await (await fresh(env)).exportDecks();
  assert.deepEqual(asked.leftOut.map(({ deckId, reason }) => [deckId, reason]), [["gone", "deleted_for_good"], ["many", "too_large"]], "its history would be missing; the other one had none");
});

test("DCK-04 hidden parts of an unfinished import are not exported, and an unreadable record is not passed over", async () => {
  const far = await world(800).device();
  await confirmed(far.ws.createDeck(deck({ deckId: "far", name: "Far" })));
  const text = await exported(far.ws);
  const env = await pair();
  env.server.fail({ op: "set", path: `${AREA}~`, times: Infinity });
  assert.equal((await add(env.a.ws, text)).code, "interrupted");
  env.server.heal();
  assert.deepEqual(decksOf(await exported(await fresh(env))).decks.map((d) => d.deckId), ["d1"]);
  await added(env.a.ws, text);
  const [record] = env.server.paths().filter((path) => path.startsWith(`${AREA}~`));
  env.server.seed(record, { ...env.server.peek(record), parts: ["../x"] });
  const asked = await (await fresh(env)).exportDecks();
  assert.deepEqual([asked.code, asked.leftOut.map(({ deckId, reason }) => [deckId, reason])], ["partial", [["far", "damaged"]]]);
  assert.deepEqual(deletes(env.server), []);
});

test("DCK-04 study goes on during an export, on the same device", async () => {
  const { a } = await pair();
  await start(a, "s1");
  const list = a.link.list;
  let calls = 0;
  a.link.list = async (collection) => { if (calls++ === 6) await rate(a, "s1", "c1"); return list(collection); };
  const file = decksOf(await exported(a.ws));
  assert.equal(file.counts.answers, 1);
  assert.equal(a.ws.activeSession("d1").answered, 1);
  assert.equal(D.canonical(file.leftOut), "[]");
});

test("IE-08 an export while a failed change is being sent again waits for it without holding up the page, as flush() does", async () => {
  for (const wait of ["exportDecks", "flush"]) {
    const env = world();
    const { ws, link } = await env.device();
    await confirmed(ws.createDeck(deck()));
    env.server.fail({ op: "set", path: "app/content", code: "quota_exceeded" });
    assert.equal(await ws.editCard("d1", "c1", { back: "Rome" }, "cosmetic").saved, "failed");
    link.hold();
    ws.retry();
    const waiting = ws[wait]();
    // Before the correction this turn of the event loop never came.
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    link.release();
    const result = await waiting;
    assert.equal(ws.status().unsaved, 0);
    if (wait === "exportDecks") assert.deepEqual([result.ok, result.complete, /Rome/.test(result.text)], [true, true, true]);
  }
});
