// A made-up library for the tests of deck export and import (DCK-04), made by the
// application's own workspace in simulated storage. Invented content only.
//   node tests/support/library.js <folder>   writes the sample files of
//   tests/fixtures/transfer/ again. A sample of a released format is never replaced:
//   it shows that files made then still import (docs/import-export.md, IE-13).
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const D = require("../../src/core/documents.js");
const A = require("../../src/core/archive.js");
const T = require("../../src/core/transfer.js");
const { world, confirmed, sync } = require("./world.js");

const COMPACT = { maintenance: { compaction: true }, capacity: { warn: 0 } };
const ABOUT = { appVersion: "0.9.0-test", exportId: "export-1", exportedAt: "2027-03-20T10:00:00.000Z" };

// Two devices, three modes, edits of both kinds, conflicts, notes, a pending rating, an
// unfinished session, a deleted card, a deleted and a restored deck. Partly compacted.
async function library() {
  const env = world(40);
  const a = await env.device({ date: "2027-03-01" });
  const ok = confirmed;
  const at = (date) => { a.clock.date = date; };
  // Chooses the right or a wrong option.
  const choose = (id, cardId, right) => {
    const { card, options } = a.ws.session(id).cards.find((one) => one.cardId === cardId);
    return a.ws.recordAssessment(id, cardId, { selected: options.findIndex((option) => (option === card.back) === right) });
  };
  const wrong = (n) => [1, 2, 3].map((i) => `Wrong ${n}.${i}`);

  await ok(a.ws.createDeck({ deckId: "harbour", name: "Harbour lights", cards: [
    { id: "h1", front: "What colour is the north lamp?", back: "Green", distractors: ["Red", "White", "Amber"], confidence: "high", excerpt: "The north lamp burns green." },
    { id: "h2", front: "¿Cuántos faros hay? 灯台はいくつ?", back: "Sept — سبعة 🗼", distractors: ["Seis", "Ocho", ""] },
    { id: "h3", front: "Who keeps the south lamp?", back: "Mira Oldacre", distractors: wrong(3) },
    { id: "h4", front: "How often is the lens turned?", back: "Twice an hour", distractors: wrong(4) },
    { id: "h5", front: "A card that is deleted later?", back: "Yes" },
  ] }));
  for (const [date, id, ratings] of [["2027-03-01", "hs1", ["good", "again", "hard", "easy"]], ["2027-03-04", "hs2", ["good", "good", "good", "good"]]]) {
    at(date);
    await ok(a.ws.startSession("harbour", { id, mode: id === "hs1" ? "classic" : "reverse", cardIds: ["h1", "h2", "h3", "h4"] }));
    for (const [i, rating] of ratings.entries()) await ok(a.ws.recordAssessment(id, `h${i + 1}`, { rating }));
    await ok(a.ws.completeSession(id));
  }
  await ok(a.ws.editCard("harbour", "h4", { back: "Three times an hour" }, "substantive"));
  await ok(a.ws.editCard("harbour", "h1", { front: "What colour is the northern lamp?", distractors: ["Red", "White", "Amber"], distractorsReviewed: true }, "cosmetic"));
  await ok(a.ws.annotateCard("harbour", "h1", { excerpt: null }));
  await ok(a.ws.deleteCard("harbour", "h5"));
  await (await env.device(COMPACT)).ws.compact({ groups: 9 });

  at("2027-03-08");
  await a.ws.sync();
  await ok(a.ws.startSession("harbour", { id: "hs3", mode: "choice", cardIds: ["h3", "h1"] }));
  await ok(choose("hs3", "h3", true)); // left open, and the right answer not rated yet
  await ok(a.ws.moveTo("hs3", 1));
  at("2027-03-09");
  await ok(a.ws.createDeck({ deckId: "tides", name: "Tide words", cards: ["t1", "t2", "t3"].map((id) => ({ id, front: `Tide word ${id}?`, back: `Meaning ${id}`, distractors: wrong(id) })) }));
  await ok(a.ws.startSession("tides", { id: "ts1", mode: "choice" }));
  for (const [cardId, right] of [["t1", true], ["t2", false], ["t3", true]]) await ok(choose("ts1", cardId, right));
  await ok(a.ws.rateAnswer("ts1", "t1", "good"));
  await ok(a.ws.endSession("ts1"));

  // Two devices edit one card without seeing each other: a conflict that stays open.
  const b = await env.device({ date: "2027-03-09" });
  const both = [a.ws.editCard("tides", "t2", { front: "Tide word two?" }, "cosmetic"), b.ws.editCard("tides", "t2", { front: "The second tide word?" }, "cosmetic")];
  for (const result of both) await ok(result);
  await ok(b.ws.renameDeck("tides", "Tide words, revised"));
  await sync(a, b);

  await ok(a.ws.createDeck({ deckId: "ropes", name: "Rope knots", cards: [{ id: "r1", front: "Which knot is made first?", back: "The bowline" }] }));
  await ok(a.ws.deleteDeck("ropes"));
  await ok(a.ws.createDeck({ deckId: "bells", name: "Ship's bells", cards: [{ id: "b1", front: "How many bells at noon?", back: "Eight" }] }));
  await ok(a.ws.deleteDeck("bells"));
  await ok(await a.ws.keepDeck("bells"));
  return env;
}

// The merged facts of every deck in a simulated store, as the workspace holds them.
function factsIn(server) {
  const decks = new Map();
  for (const at of server.paths()) {
    const [, kind, id] = at.split("/");
    const [deckId] = id.split("~");
    if (!deckId) continue;
    const { doc, problems } = D.sanitize(kind, A.open(server.peek(at)), deckId);
    if (problems.length) throw new Error(problems.join(" "));
    delete doc.k;
    if (!decks.has(deckId)) decks.set(deckId, { control: D.emptyDoc(deckId), content: D.emptyDoc(deckId), progress: D.emptyDoc(deckId) });
    const deck = decks.get(deckId);
    D.absorb(deck[kind], doc);
    if (kind !== "progress") D.prune(deck[kind]);
  }
  return decks;
}

// What the owner of an older copy gets from a chat.
const olderCopy = (server) => ({
  documents: server.paths().map((at) => [at, server.peek(at)]),
  counts: Object.fromEntries(["control", "content", "progress"].map((kind) => [kind, server.paths().filter((at) => at.startsWith(`app/${kind}/`)).length])),
});

if (require.main === module) {
  (async () => {
    const { server } = await library();
    const made = T.makeFile({ ...ABOUT, decks: [...factsIn(server).values()] });
    if (!made.ok) throw new Error(JSON.stringify(made));
    fs.writeFileSync(path.join(process.argv[2], "export-v1.json"), `${JSON.stringify(JSON.parse(made.text), null, 1)}\n`);
    fs.writeFileSync(path.join(process.argv[2], "older-copy.json"), `${JSON.stringify(olderCopy(server), null, 1)}\n`);
  })();
}

module.exports = { library, factsIn, olderCopy, ABOUT };
