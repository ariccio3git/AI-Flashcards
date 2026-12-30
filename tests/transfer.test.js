// The file of exported decks and its check (DCK-04, PLT-11): IE-06 and IE-13 of
// docs/import-export.md. Made-up content; storage and devices are simulated.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const D = require("../src/core/documents.js");
const A = require("../src/core/archive.js");
const T = require("../src/core/transfer.js");
const { SAMPLE_IDS } = require("../src/core/samples.js");
const { world, pair, confirmed, start, rate, fresh, neverOverwritten } = require("./support/world.js");
const { seeded, randomHistory } = require("./support/history.js");
const { library, factsIn, olderCopy, ABOUT } = require("./support/library.js");
const { mutations } = require("./support/mutations.js");

test.afterEach(neverOverwritten);

const sample = (name) => fs.readFileSync(path.join(__dirname, "fixtures", "transfer", `${name}.json`), "utf8");
const EXPORT = sample("export-v1");
const OLDER = sample("older-copy");
const KINDS = ["control", "content", "progress"];
const plain = (value) => JSON.parse(JSON.stringify(value));
const read = (file) => T.readFile(typeof file === "string" ? file : JSON.stringify(file));
const accepted = (file) => {
  const result = read(file);
  assert.equal(result.ok, true, `${result.code}: ${result.problems}`);
  return result;
};
function refused(file, code, reason = /./) {
  const result = read(file);
  assert.deepEqual([result.ok, result.code, Object.keys(result).sort()], [false, code, ["code", "ok", "problems"]], JSON.stringify(result.problems));
  assert.ok(result.problems.length && result.problems.length <= T.LIMITS.problems);
  assert.match(result.problems.join("\n"), reason);
}
// A copy of the sample after `change`.
const changed = (change, text = EXPORT) => { const file = JSON.parse(text); change(file); return file; };
const part = (file, deckId, kind) => file.parts.find((one) => one.deckId === deckId && one.kind === kind);
// The same for the study history of one deck, encoded again as the app would.
const restudied = (deckId, change) => changed((file) => {
  const one = part(file, deckId, "progress");
  const facts = plain(A.unpack(one.packed));
  change(facts);
  one.packed = A.pack(facts);
});
const make = (decks, about = {}) => T.makeFile({ ...ABOUT, ...about, decks });
const facts = (deck) => D.canonical(KINDS.map((kind) => { const { schemaVersion, ...rest } = deck[kind]; return rest; }));

/* ---------- the format, and files made before (IE-13) ---------- */

// Never replace a sample of a released format, nor these figures.
test("IE-13 the sample files of an export and of an older copy give the same decks, complete", () => {
  const [file, copy] = [accepted(EXPORT), accepted(OLDER)];
  assert.deepEqual([file.source, file.appVersion, file.exportId, file.exportedAt, file.complete, file.leftOut],
    ["export", "0.9.0-test", "export-1", "2027-03-20T10:00:00.000Z", true, []]);
  assert.deepEqual([copy.source, copy.appVersion, copy.exportedAt], ["older_copy", null, null]);
  for (const result of [file, copy]) {
    assert.deepEqual(result.counts, { decks: 4, cards: 9, sessions: 4, answers: 12 });
    assert.deepEqual(result.unfinished, []);
    assert.deepEqual(result.decks.map(({ deckId, name, deleted, figures }) => [deckId, name, deleted, ...Object.values(figures)]), [
      ["bells", "Ship's bells", false, 1, 0, 0, 0, 0],
      ["harbour", "Harbour lights", false, 4, 2, 3, 9, 8],
      ["ropes", "Rope knots", true, 1, 0, 0, 0, 0],
      ["tides", "Tide words, revised", false, 3, 2, 1, 3, 2],
    ]);
    for (const deck of result.decks) assert.deepEqual(deck.gaps, { versions: 0, records: 0, cards: 0 });
  }
  assert.deepEqual(file.decks.map(facts), copy.decks.map(facts));
});

test("IE-13 what was read shows the same in an empty workspace: cards, conflicts, schedule, history, open session", async () => {
  const original = await library();
  const source = await fresh(original);
  for (const text of [EXPORT, OLDER]) {
    const { server, device } = world(900);
    accepted(text).decks.flatMap(T.partsOf).forEach(({ kind, ...doc }, i) => server.seed(`app/${kind}/${doc.deckId}~part-${i}`, { ...doc, k: D.sortKey(0, `part-${i}`) }));
    const { ws } = await device();
    assert.deepEqual(ws.list(), source.list());
    for (const { deckId } of source.list()) {
      for (const view of ["get", "history", "activeSession"]) assert.deepEqual(plain(ws[view](deckId)), plain(source[view](deckId)), `${deckId} ${view}`);
    }
    assert.equal(ws.get("tides").cards[1].conflict.kind, "text");
    assert.equal(ws.activeSession("harbour").cards[0].answer.canRate, true, "the pending rating");
    assert.equal(ws.get("harbour").cards.find((card) => card.id === "h2").back, "Sept — سبعة 🗼");
  }
});

test("DCK-04 a file has the approved fields, readable content, encoded progress and parts within the limit", async () => {
  const { server } = await library();
  const made = make([...factsIn(server).values()]);
  assert.equal(made.ok, true, made.problems);
  assert.equal(D.canonical(JSON.parse(made.text)), D.canonical(JSON.parse(EXPORT)), "the format of the sample is what the app makes");
  const file = JSON.parse(made.text);
  assert.deepEqual(Object.keys(file), ["format", "formatVersion", "appVersion", "exportId", "exportedAt", "complete", "leftOut", "counts", "parts"]);
  assert.deepEqual([file.format, file.formatVersion, file.counts], ["ai-flashcards", 1, made.counts]);
  for (const one of file.parts) assert.equal(one.kind === "progress", !!one.packed && !one.sessions && !one.cards);
  assert.match(made.text, /What colour is the northern lamp\?/);
  // The original workspace's own id names an account's storage; it stays out.
  const [own] = Object.keys(server.peek(server.paths().find((at) => at.startsWith("app/control/~"))).workspaces);
  assert.ok(!made.text.includes(own));
});

test("DCK-04 a partial export says so and names what is missing; the contrary is refused", () => {
  const decks = accepted(EXPORT).decks;
  const leftOut = [{ deckId: "wreck", name: "Wreck", reason: "content_damaged" }];
  const partial = accepted(make(decks, { leftOut }).text);
  assert.deepEqual([partial.complete, plain(partial.leftOut)], [false, leftOut]);
  assert.equal(accepted(make(decks, { complete: false }).text).complete, false, "only unconfirmed work was left out");
  for (const bad of [{ leftOut, complete: true }, { leftOut: [...leftOut, ...leftOut] }, { leftOut: [{ ...leftOut[0], deckId: "tides" }] },
    { leftOut: [{ ...leftOut[0], reason: "<b>" }] }, { leftOut: [{ ...leftOut[0], name: "x".repeat(81) }] }]) assert.equal(make(decks, bad).code, "invalid", JSON.stringify(bad));
});

test("DCK-04 every random history of three devices can be exported and read again, or its deletion is undecided", async () => {
  let undecided = 0;
  let rivals = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { server } = await randomHistory(seed);
    const [deck] = factsIn(server).values();
    const made = make([deck]);
    const copy = read(olderCopy(server));
    if (!made.ok) {
      for (const result of [made, copy]) assert.match(result.problems.join(), /^Deck d1: Whether it is deleted is not decided\.$/, `seed ${seed}`);
      undecided += 1;
      continue;
    }
    assert.equal(facts(accepted(made.text).decks[0]), facts(deck), `seed ${seed}`);
    assert.equal(copy.ok, true, `seed ${seed}: ${copy.problems}`);
    assert.equal(facts(copy.decks[0]), facts(deck), `seed ${seed}`);
    assert.deepEqual(copy.decks[0].gaps, { versions: 0, records: 0, cards: 0 }, `seed ${seed}`);
    rivals += Object.values(deck.progress.sessions || {}).flatMap((one) => Object.values(one.answers || {})).filter((all) => Object.keys(all).length > 1).length;
  }
  assert.ok(undecided < 20, `${undecided} undecided`);
  assert.ok(rivals > 0, "the histories include conflicting assessments");
});

test("DCK-04 a deck recovered from damaged documents can be exported", async () => {
  const env = await pair();
  const recovered = [...factsIn(env.server).values()][0];
  recovered.content.recoveredFrom = "old-deck";
  delete recovered.content.cards.c1.add; // recoverDeck() leaves damaged facts out
  recovered.content.cards.c2.dist = { set: { x1: { list: ["a", "b", "c"], for: "gone-text" } } };
  assert.equal(make([recovered]).ok, true);
  delete recovered.content.recoveredFrom;
  assert.match(make([recovered]).problems.join(), /Card c1 is not complete/);
});

test("IE-06 nothing is offered as an export that could not be imported", () => {
  const { decks } = accepted(EXPORT);
  const broken = plain(decks[1]);
  delete broken.progress.sessions.hs1;
  assert.match(make([broken]).problems.join(), /Deck harbour: A schedule of card h1 does not belong to an answer/);
  assert.equal(make(decks, { exportId: "../x" }).code, "invalid");
  assert.equal(make([decks[0], decks[0]]).ok, false);
});

/* ---------- damaged, incomplete and other files (IE-06) ---------- */

test("IE-06 files of another kind, newer files and text that is cut short are told apart", () => {
  for (const text of ["", "{", "PK\u0003\u0004", "NaN", EXPORT.slice(0, -3)]) refused(text, "unreadable");
  for (const value of [undefined, null, new Uint8Array(4)]) assert.equal(T.readFile(value).code, "unreadable");
  for (const value of ["null", "[]", "7", '"text"', "{}", '{"format":"ai-flashcards-prototype","version":1}', '{"format":null,"documents":[]}']) refused(value, "unsupported");
  refused({ format: "ai-flashcards-unsaved", schemaVersion: 1, workspaces: [], entries: [] }, "unsaved_work");
  refused({ format: "ai-flashcards", formatVersion: 2, anything: [1] }, "newer_version");
  refused(changed((f) => { f.parts[1].schemaVersion = 2; }), "newer_version");
  refused(changed((f) => { f.documents[3][1].schemaVersion = 2; }, OLDER), "newer_version");
  for (const version of [0, -1, 1.5, "1", null]) refused(changed((f) => { f.formatVersion = version; }), "invalid", /formatVersion/);
  const compact = JSON.stringify(JSON.parse(EXPORT));
  for (let at = 0; at < compact.length; at += 97) refused(compact.slice(0, at), "unreadable");
});

test("IE-06 a missing part, deck, document or count is noticed", () => {
  JSON.parse(EXPORT).parts.forEach((one, i) => {
    const file = changed((f) => { f.parts.splice(i, 1); });
    if (one.kind === "control" && one.deckId === "bells") accepted(file); // a deletion that was undone: nothing is lost
    else if (one.kind === "control") assert.equal(accepted(file).decks.find((deck) => deck.deckId === one.deckId).deleted, false); // can't be noticed: the format has no checksum
    else refused(file, "incomplete", new RegExp(`Deck ${one.deckId}: its ${one.kind} is missing`));
  });
  refused(changed((f) => { f.parts = f.parts.filter((one) => one.deckId !== "tides"); }), "incomplete", /not hold as much/);
  for (const key of ["decks", "cards", "sessions", "answers"]) refused(changed((f) => { f.counts[key] += 1; }), "incomplete", /not hold as much/);
  JSON.parse(OLDER).documents.forEach((_, i) => {
    assert.ok(["incomplete", "invalid"].includes(read(changed((f) => { f.documents.splice(i, 1); }, OLDER)).code), `document ${i}`);
  });
  refused(changed((f) => { delete f.counts; f.documents = f.documents.filter(([at]) => !at.startsWith("app/progress/tides")); }, OLDER), "incomplete", /Deck tides: its progress is missing/);
  refused(changed((f) => { delete f.counts; f.documents = f.documents.filter(([at]) => !at.startsWith("app/content/harbour")); }, OLDER), "incomplete", /Deck harbour: its content is missing/);
  refused({ documents: [] }, "incomplete");
});

test("IE-13 older copies: only their three collections, with or without sort keys and counts", () => {
  const expected = accepted(OLDER).decks.map(facts);
  const same = (change) => assert.deepEqual(accepted(changed(change, OLDER)).decks.map(facts), expected);
  same((f) => { delete f.counts; for (const [, doc] of f.documents) delete doc.k; });
  same((f) => { f.counts = Object.fromEntries(Object.entries(f.counts).map(([key, value]) => [`app/${key}`, value])); });
  same((f) => { f.documents.push(plain(f.documents[4])); }); // read twice, from two pages
  // Another order of keys and documents, as a database may return them.
  const turned = (value) => (D.isObject(value) ? Object.fromEntries(Object.entries(value).reverse().map(([key, inner]) => [key, turned(inner)])) : Array.isArray(value) ? value.map(turned) : value);
  const back = accepted({ documents: JSON.parse(OLDER).documents.reverse().map(([at, doc]) => [at, turned(doc)]) });
  assert.deepEqual(back.decks.map(facts).sort(), [...expected].sort());

  for (const at of ["app/other/tides~1", "app/content/tides", "app/content/../x~1", "content/tides~1", "app/content/tides~1~2", "app/content/~1", `app/content/${"x".repeat(65)}~1`, "app/import/tides~1", 7]) {
    refused(changed((f) => { f.documents[6][0] = at; }, OLDER), "invalid");
  }
  refused(changed((f) => { f.documents[6][0] = `app/content/${SAMPLE_IDS[0]}~1`; }, OLDER), "invalid", /unsafe id/);
  refused(changed((f) => { f.documents[6][1].k = "000000~other"; }, OLDER), "invalid", /sort key/);
  refused(changed((f) => { const again = plain(f.documents[6]); again[1].createdWith = "other"; f.documents.push(again); }, OLDER), "invalid", /contradicts itself/);
  refused(changed((f) => { f.note = "Here is your file"; }, OLDER), "invalid", /unknown field/);
  refused(changed((f) => { f.counts.other = 0; }, OLDER), "invalid", /counts/);
});

test("IE-13 older copies: a deck whose creation was cut short is named, not taken for damage", () => {
  const empty = ["app/progress/never~n1", { schemaVersion: 1, deckId: "never", k: "000000~n1" }];
  const result = accepted(changed((f) => { f.documents.push(empty); delete f.counts; }, OLDER));
  assert.deepEqual([result.unfinished, result.decks.length], [["never"], 4]);
});

/* ---------- edited and hostile files (IE-06) ---------- */

test("IE-06 one changed value: never an error, and in progress and structure it is noticed or cannot be known", async () => {
  // What an accepted change may be about. Everything else has to be refused.
  const UNKNOWABLE = [
    /^(appVersion|exportId|complete)$/, /^(content|control)(\.|$)/,
    /^progress\.packed\.strings\./, // the same id under another name, everywhere
    /^progress\.sessions\.\w+\.(start\.(scope|date|at)|pos|ended|answers\.\w+\.[\w-]+\.selected)(\.|$)/,
    /^progress\.sessions(\.\w+)?$/, /^progress(\.k)?$/, /^progress\.cards\.\w+\.[\w-]+\.prev\./, /^progress\.packed$/, // one lost document, without counts
  ];
  const older = JSON.parse(OLDER);
  delete older.counts;
  for (const file of [JSON.parse(EXPORT), older]) {
    let number = 0;
    let through = 0;
    for (const [at, change, copy] of mutations(file)) {
      number += 1;
      const result = read(copy);
      if (!result.ok) {
        assert.ok(["invalid", "incomplete", "newer_version", "unsupported"].includes(result.code) && result.problems.length, `${at.join(".")} ${change}`);
        continue;
      }
      through += 1;
      const place = at[0] === "parts" ? [file.parts[at[1]].kind, ...at.slice(2)] : at[0] === "documents" ? [file.documents[at[1]][0].split("/")[1], ...at.slice(2 + (at.length > 2))] : at;
      const gaps = result.decks.some((deck) => Object.values(deck.gaps).some(Boolean));
      if (!gaps && !place.join(".").startsWith("progress.packed.data")) assert.ok(UNKNOWABLE.some((known) => known.test(place.join("."))), `not noticed: ${place.join(".")} ${change}`);
      // Whatever gets through is a deck that the workspace can read.
      for (const deck of result.decks) for (const kind of KINDS) assert.deepEqual(D.sanitize(kind, deck[kind], deck.deckId).problems, []);
    }
    assert.ok(number > 4000 && through < number / 10, `${through} of ${number} accepted`);
  }
});

const FACT = "x-1";
const card = (file) => part(file, "harbour", "content").cards.h1;
const HOSTILE = {
  "an unknown field in the file": [(f) => { f.script = "<script>"; }, /unknown field/],
  "an unknown field in a deck": [(f) => { part(f, "tides", "content").importedFrom = {}; }, /unknown field/],
  "an unknown field in a card": [(f) => { card(f).html = { set: { [FACT]: "x" } }; }, /unknown field/],
  "an unknown field in a text": [(f) => { Object.values(card(f).text.set)[0].style = "x"; }, /not valid/],
  "a text that is also a deletion": [(f) => { Object.values(card(f).text.set)[0].deleted = true; }, /not valid/],
  "a sort key": [(f) => { part(f, "tides", "content").k = "000000~x"; }, /encoded in the wrong way/],
  "another kind of part": [(f) => { f.parts[0].kind = "import"; }, /does not say what it holds/],
  "a part that is not an object": [(f) => { f.parts.push(null); }, /does not say what it holds/],
  "a sample deck": [(f) => { for (const one of f.parts) if (one.deckId === "tides") one.deckId = SAMPLE_IDS[1]; }, /does not say what it holds/],
  "a deck id that is a path": [(f) => { for (const one of f.parts) if (one.deckId === "tides") one.deckId = "../control/tides"; }, /does not say what it holds/],
  "a deck id with a tilde": [(f) => { for (const one of f.parts) if (one.deckId === "tides") one.deckId = "tides~1"; }, /does not say what it holds/],
  "a card id with a slash": [(f) => { const { cards } = part(f, "bells", "content"); cards["a/b"] = cards.b1; delete cards.b1; }, /unsafe id/],
  "a fact id with markup": [(f) => { card(f).rev.set["<b>"] = 1; }, /unsafe id/],
  "a question that is too long": [(f) => { Object.values(card(f).text.set)[0].front = "é".repeat(301); }, /not valid/],
  "a question of megabytes": [(f) => { Object.values(card(f).text.set)[0].front = "x".repeat(3e6); }, /200 KB/, "too_large"],
  "an empty answer": [(f) => { Object.values(card(f).text.set)[0].back = " \n"; }, /not valid/],
  "a wrong answer that is too long": [(f) => { Object.values(card(f).dist.set)[0].list[1] = "x".repeat(501); }, /not valid/],
  "two wrong answers": [(f) => { Object.values(card(f).dist.set)[0].list.pop(); }, /not valid/],
  "a note that is an object": [(f) => { card(f).flag = { set: { [FACT]: { toString: 1 } } }; }, /not valid/],
  "half a character": [(f) => { Object.values(card(f).text.set)[0].front = "a\ud83d"; }, /not valid/],
  "a name that is too long": [(f) => { part(f, "tides", "content").name.set[FACT] = "x".repeat(81); }, /not valid/],
  "no name": [(f) => { delete part(f, "tides", "content").name; }, /name or creation date/],
  "a day that does not exist": [(f) => { part(f, "tides", "content").created[FACT] = "2027-02-30"; }, /not valid/],
  "a card without a text": [(f) => { delete card(f).text; }, /has no text/],
  "a text that was replaced by nothing": [(f) => { for (const id of Object.keys(card(f).text.set)) card(f).text.gone = { [id]: 1 }; }, /has no text/],
  "one fact with two values": [(f) => { const again = plain(part(f, "bells", "content")); again.created = { [Object.keys(again.created)[0]]: "2027-01-01" }; f.parts.push(again); }, /contradicts itself/],
  // Facts that would act on a deck that is here.
  "a permanent deletion": [(f) => { const c = part(f, "ropes", "control"); c.purged = { [FACT]: { for: Object.keys(c.deletions) } }; }, /unknown field/],
  "a permanent deletion that has begun": [(f) => { part(f, "ropes", "control").begun = { [FACT]: 1 }; }, /unknown field/],
  "removed history": [(f) => { part(f, "ropes", "control").historyRemoved = { [FACT]: 1 }; }, /unknown field/],
  "a deletion that is not decided": [(f) => { part(f, "ropes", "control").deletions[Object.keys(part(f, "ropes", "control").deletions)[0]].seen = {}; }, /not decided/],
  "a restored deletion that is not there": [(f) => { part(f, "ropes", "control").restored = { [FACT]: 1 }; }, /deletion is missing/],
};
for (const [name, [change, reason, code = "invalid"]] of Object.entries(HOSTILE)) {
  test(`IE-06 refused: ${name}`, () => refused(changed(change), code, reason));
}

const first = (map) => Object.values(map)[0];
const CONTRADICTING = {
  "an answer without its card": [(p) => { p.sessions.ts1.answers.t9 = p.sessions.ts1.answers.t1; }, /has no card/],
  "an answer to a card outside the session": [(p) => { p.sessions.ts1.start.cards.shift(); delete p.sessions.ts1.start.options.t1; delete p.sessions.ts1.start.options.t2; delete p.sessions.ts1.start.options.t3; for (const id of p.sessions.ts1.start.cards) p.sessions.ts1.start.options[id] = "0123"; }, /has no card/],
  "an answer without its schedule": [(p) => { p.cards.t2 = {}; }, /has no schedule/],
  "a schedule without its answer": [(p) => { delete p.sessions.ts1.answers.t2; }, /does not belong to an answer/],
  "a schedule without its session": [(p) => { delete p.sessions.ts1; }, /does not belong to an answer/],
  "a session without its start": [(p) => { delete p.sessions.ts1.start; }, /has no start/],
  "a rating without its answer": [(p) => { first(p.sessions.ts1.ratings.t1).answer = "x"; }, /has no answer/],
  "a rating without its schedule": [(p) => { p.sessions.ts1.ratings.t1[FACT] = first(p.sessions.ts1.ratings.t1); }, /has no schedule/],
  "a wrong choice that counts as right": [(p) => { first(p.sessions.ts1.answers.t2).success = true; }, /contradicts itself/],
  "another choice than the one that counted": [(p) => { const a = first(p.sessions.ts1.answers.t1); a.selected = (a.selected + 1) % 4; }, /contradicts itself/],
  "a learning step that was not earned": [(p) => { first(p.cards.t2).state.step = 5; }, /does not follow/],
  "a due date that was moved": [(p) => { first(p.cards.t2).state.due = "2027-12-31"; }, /does not follow/],
  "mastery that was not earned": [(p) => { Object.assign(first(p.cards.t2).state, { from: "2027-03-01", good: "2027-03-09" }); }, /does not follow/],
  "an unknown rating": [(p) => { first(p.sessions.ts1.ratings.t1).rating = "perfect"; }, /not valid/],
  "a date at the end of the calendar": [(p) => { first(p.cards.t2).date = "9999-12-31"; }, /not valid/],
  "options that repeat": [(p) => { p.sessions.ts1.start.options.t1 = "0012"; }, /not valid/],
  "options for a card that is not in the session": [(p) => { p.sessions.ts1.start.options.t9 = "0123"; }, /not valid/],
  "no options": [(p) => { delete p.sessions.ts1.start.options; }, /not valid/],
  "a card twice in a session": [(p) => { p.sessions.ts1.start.cards.push("t1"); }, /not valid/],
  "an unknown mode": [(p) => { p.sessions.ts1.start.mode = "exam"; }, /not valid/],
  "a position outside the session": [(p) => { p.sessions.ts1.pos = { [FACT]: [1, 3] }; }, /outside its cards/],
  "schedules that go in a circle": [(p) => { const [id] = Object.keys(p.cards.t2); p.cards.t2[id].prev = [id]; }, /in a circle/],
};
for (const [name, [change, reason]] of Object.entries(CONTRADICTING)) {
  test(`IE-06 refused: ${name}`, () => refused(restudied("tides", change), "invalid", reason));
}

test("IE-06 one session in two decks is refused", () => {
  const other = restudied("bells", (progress) => { progress.sessions = { hs1: { start: { mode: "classic", scope: "all", date: "2027-03-01", at: 1, cards: ["b1"] } } }; });
  refused(other, "invalid", /also in another deck/);
});

test("IE-06 references to saves that never arrived are counted, not refused", () => {
  const gaps = (change) => accepted(restudied("tides", change)).decks.find((deck) => deck.deckId === "tides").gaps;
  assert.deepEqual(gaps((p) => { first(p.cards.t2).rev = "x-9"; first(p.sessions.ts1.answers.t2).version = "x-8+x-9"; }), { versions: 2, records: 0, cards: 0 });
  assert.deepEqual(gaps((p) => { p.sessions[FACT] = { start: { mode: "reverse", scope: "all", date: "2027-03-09", at: 5, cards: ["t1", "t9"] } }; }), { versions: 0, records: 0, cards: 1 });
  assert.deepEqual(gaps((p) => { const [record] = Object.values(p.cards.t2); record.prev = ["x-7"]; }), { versions: 0, records: 1, cards: 0 });
});

/* ---------- limits ---------- */

const packedInto = (packed) => changed((f) => { part(f, "bells", "progress").packed = packed; });
const quickly = (work) => { const began = performance.now(); work(); assert.ok(performance.now() - began < 5000, "within five seconds"); };

test("IE-06 unpacking stops at its limit and at anything damaged", () => {
  // Each value holds the one before it twice: 40 of them stand for a million million.
  const doubling = Array.from({ length: 40 }, (_, i) => (i ? [-1, [-3, i - 1], [-3, i - 1]] : [-1, 0]));
  const bomb = packedInto({ strings: ["0x"], shapes: [], values: doubling, data: [-3, 39] });
  assert.ok(JSON.stringify(part(bomb, "bells", "progress")).length < 1500);
  quickly(() => refused(bomb, "too_large", /too much study history/));
  const long = "x".repeat(1e5);
  quickly(() => refused(packedInto({ strings: [`0${long}`], shapes: [], values: [], data: [-1, ...Array(30000).fill(0)] }), "too_large"));
  const deep = JSON.parse(`${"[-1,".repeat(20000)}0${"]".repeat(20000)}`);
  for (const packed of [null, {}, [], "x", { strings: ["0x"], shapes: [], values: [[-3, 0]], data: [-3, 0] }, { strings: [7], shapes: [], values: [], data: 0 },
    { strings: [], shapes: [], values: [], data: [5] }, { strings: [], shapes: [], values: [], data: [-2, 0, 0] }, { strings: [], shapes: [], values: [], data: [-2], extra: 1 },
    { strings: [], shapes: [], values: [], data: ["{}"] }, { strings: [], shapes: [], values: [], data: "1e999" }, { strings: ["0x"], shapes: [], values: [], data: deep }]) {
    quickly(() => refused(packedInto(packed), "invalid"));
  }
  assert.equal(accepted(packedInto(A.pack({}))).decks.length, 4, "an empty one is fine");
});

test("IE-06 the limit on unpacking holds for the whole file, and leaves stored checkpoints alone", () => {
  const packed = A.pack({ a: ["one", "two", { b: 1 }], c: "x".repeat(100) });
  const budget = { left: 1000 };
  const value = D.canonical(A.unpack(packed, budget));
  const used = 1000 - budget.left;
  assert.ok(used >= value.length, "never less than what came out");
  A.unpack(packed, { left: used });
  assert.throws(() => A.unpack(packed, { left: used - 1 }), { code: "too_large" });
  A.unpack(packed, budget);
  assert.equal(budget.left, 1000 - 2 * used, "shared by all parts");
  assert.equal(D.canonical(A.unpack(packed)), value, "no limit for the app's own documents");
});

test("IE-06 text that is nested or repeated without end is refused in time", () => {
  for (const [open, close] of [["[", "]"], ['{"a":', "}"]]) {
    const nested = `${open.repeat(2e6)}1${close.repeat(2e6)}`;
    quickly(() => assert.equal(read(nested).ok, false));
    quickly(() => assert.equal(read(EXPORT.replace('"leftOut": []', () => `"leftOut": ${nested}`)).ok, false));
    quickly(() => assert.equal(read(EXPORT.replace('"createdWith": "1.0.0"', () => `"createdWith": ${nested}`)).ok, false));
  }
  const small = { kind: "control", schemaVersion: 1, deckId: "bells" };
  const crowded = JSON.stringify(changed((f) => { f.parts.push(...Array(1e5).fill(small)); }));
  quickly(() => assert.equal(read(crowded).ok, true)); // odd, but harmless
  // Answers of one card in one session are compared with each other.
  const rivals = (many) => restudied("tides", (p) => {
    const [[, answer]] = Object.entries(p.sessions.ts1.answers.t2);
    const record = first(p.cards.t2);
    for (let i = 1; i < many; i++) {
      p.sessions.ts1.answers.t2[`y-${i}`] = { ...answer, record: `z-${i}` };
      p.cards.t2[`z-${i}`] = { ...record, answer: `y-${i}` };
    }
  });
  accepted(rivals(T.LIMITS.rivals));
  quickly(() => refused(rivals(T.LIMITS.rivals + 1), "invalid", /too many answers/));
});

test("IE-06 names that JavaScript knows are ordinary ids, and change nothing else", async () => {
  const text = JSON.stringify(JSON.parse(EXPORT)).replaceAll('"b1"', '"__proto__"').replaceAll("bells", "constructor");
  const { decks } = accepted(text);
  assert.deepEqual(Object.keys(decks.find((deck) => deck.deckId === "constructor").content.cards), ["__proto__"]);
  assert.equal({}.set, undefined);
  refused(EXPORT.replace('"format":', () => '"__proto__": {"x": 1}, "format":'), "invalid", /unknown field/);
});

test("IE-06 the approved limits of a deck and of the library hold", async () => {
  const { device } = world();
  const { ws } = await device();
  const cards = (count, more = "") => Array.from({ length: count }, (_, i) => ({ id: `c${i}`, front: `Question ${i}?`, back: `Answer ${i}${more}` }));
  await confirmed(ws.createDeck({ deckId: "big", name: "Big", cards: cards(200) }));
  const env = world(5);
  const a = await env.device();
  await confirmed(a.ws.createDeck({ deckId: "big", name: "Big", cards: cards(200) }));
  const [deck] = factsIn(env.server).values();
  const text = make([deck]).text;
  assert.equal(accepted(text).counts.cards, 200);

  const more = plain(deck);
  more.content.cards.extra = plain(more.content.cards.c1);
  assert.match(make([more]).problems.join(), /more than 200 cards/);
  const heavy = plain(deck);
  for (const one of Object.values(heavy.content.cards)) first(one.text.set).back = "語".repeat(400);
  assert.match(make([heavy]).problems.join(), /larger than 200 KB/);

  const many = (count) => Array.from({ length: count }, (_, i) => JSON.parse(JSON.stringify(accepted(EXPORT).decks[0]).replaceAll("bells", `bells-${i}`)));
  assert.equal(make(many(200)).ok, true);
  assert.match(make(many(201)).problems.join(), /more than 200 decks/);
});

test("IE-06 a file that is too large is refused before it is read", () => {
  quickly(() => refused(" ".repeat(T.LIMITS.fileBytes + 1), "too_large", /30 MB/));
  quickly(() => refused(`"${"語".repeat(T.LIMITS.fileBytes / 3)}"`, "too_large", /30 MB/)); // counted in bytes
});

test("DCK-04 much history is cut into parts of at most 200 KB and reads back exactly", () => {
  // Made directly: 60 cards, 200 sessions, 12,000 answers under the app's own rules.
  const { schedule } = require("../src/core/scheduler.js");
  const { addDays } = require("../src/core/dates.js");
  const random = seeded(11);
  const deck = plain(accepted(EXPORT).decks[0]);
  const template = deck.content.cards.b1;
  const names = Array.from({ length: 60 }, (_, i) => `c${i}`);
  deck.content.cards = Object.fromEntries(names.map((id) => [id, template]));
  const [rev] = Object.keys(template.rev.set);
  const [version] = Object.keys(template.text.set);
  deck.progress = { schemaVersion: 1, deckId: "bells", cards: Object.fromEntries(names.map((id) => [id, {}])), sessions: {} };
  const last = {};
  for (let s = 0; s < 200; s++) {
    const date = addDays("2027-01-01", s);
    const session = deck.progress.sessions[`s${s}`] = { start: { mode: "classic", scope: "all", date, at: s, cards: names }, ended: { [`e${s}`]: { how: "completed" } }, answers: {} };
    for (const id of names) {
      const outcome = ["again", "hard", "good", "easy"][Math.floor(random() * 4)];
      const before = last[id]?.state ?? null;
      const record = `r${s}-${id}`;
      const state = schedule(before, outcome, date);
      session.answers[id] = { [`a${s}-${id}`]: { date, success: outcome !== "again", rating: outcome, selected: null, version, record, before } };
      deck.progress.cards[id][record] = { rev, date, state, prev: last[id] ? [last[id].record] : [], outcome, session: `s${s}`, answer: `a${s}-${id}` };
      last[id] = { state, record };
    }
  }
  const made = make([deck]);
  assert.equal(made.ok, true, made.problems);
  const { parts } = JSON.parse(made.text);
  assert.ok(parts.length > 5 && parts.every((one) => D.byteSize(one) <= D.LIMITS.documentBytes), `${parts.length} parts`);
  assert.deepEqual(made.counts, { decks: 1, cards: 60, sessions: 200, answers: 12000 });
  assert.equal(facts(accepted(made.text).decks[0]), facts(deck));
});

/* ---------- the preview ---------- */

const preview = (server, text) => T.preview(accepted(text).decks, factsIn(server))[0];
const exported = (server) => make([...factsIn(server).values()]).text;
const NOTHING = { added: 0, changed: 0, removed: 0, conflicts: 0 };

test("IE-05 the preview counts what an update would change, and an older file changes nothing", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1");
  await rate(a, "s1", "c1");
  const older = exported(env.server);
  const mine = factsIn(env.server);
  const untouched = D.canonical([...mine.values()]);
  assert.deepEqual(T.preview(accepted(older).decks, mine)[0], {
    deckId: "d1", name: "Geography", deleted: false, altered: false, cards: NOTHING, here: "present", news: false, sessions: 0, answers: 0, renamedTo: null, nameInUse: false,
  });

  await rate(a, "s1", "c2");
  await confirmed(a.ws.completeSession("s1"));
  await start(a, "s2");
  await rate(a, "s2", "c1");
  await confirmed(a.ws.editCard("d1", "c1", { back: "Rome" }, "cosmetic"));
  await confirmed(a.ws.deleteCard("d1", "c3"));
  await confirmed(a.ws.addCard("d1", { id: "c4", front: "New?", back: "Yes" }));
  await confirmed(a.ws.renameDeck("d1", "Capitals"));
  const newer = accepted(exported(env.server)).decks;
  const [ahead] = T.preview(newer, mine);
  assert.deepEqual([ahead.cards, ahead.sessions, ahead.answers, ahead.renamedTo, ahead.news], [{ added: 1, changed: 1, removed: 1, conflicts: 0 }, 1, 2, "Capitals", true]);
  assert.equal(D.canonical([...mine.values()]), untouched, "looking changes nothing");
  assert.deepEqual([preview(env.server, older).news, preview(env.server, older).cards], [false, NOTHING], "an older file undoes nothing");

  // Edited on both sides without seeing each other.
  const apart = await pair();
  const before = exported(apart.server);
  await confirmed(apart.a.ws.editCard("d1", "c1", { back: "Rome" }, "cosmetic"));
  const there = exported(apart.server);
  const { server } = world(700);
  accepted(before).decks.flatMap(T.partsOf).forEach(({ kind, ...doc }, i) => server.seed(`app/${kind}/d1~p${i}`, { ...doc, k: `000000~p${i}` }));
  const other = await fresh({ device: (options) => deviceOn(server, options) });
  await confirmed(other.editCard("d1", "c1", { back: "Oslo" }, "cosmetic"));
  assert.deepEqual(preview(server, there).cards, { ...NOTHING, conflicts: 1 });
  assert.equal(b.ws.status().state, "ready");
});

// One more device on a store that was filled by hand.
async function deviceOn(server) {
  const { createWorkspace } = require("../src/storage/workspace.js");
  const ws = createWorkspace({ adapter: server.device(), today: () => "2027-03-06", random: seeded(4242), appVersion: "1.0.0", delay: () => {} });
  await ws.load();
  return { ws };
}

test("IE-05 the preview tells decks that are new, deleted here or deleted in the file apart, and names in use", async () => {
  const { decks } = accepted(EXPORT);
  const nothing = T.preview(decks, new Map());
  assert.deepEqual(nothing.map((one) => [one.deckId, one.here, one.deleted, one.news, one.cards.added + one.cards.conflicts, one.answers]),
    [["bells", "absent", false, true, 1, 0], ["harbour", "absent", false, true, 4, 9], ["ropes", "absent", true, true, 1, 0], ["tides", "absent", false, true, 3, 3]]);

  const env = world(300);
  const a = await env.device();
  await confirmed(a.ws.createDeck({ deckId: "mine", name: "Harbour lights", cards: [] }));
  await confirmed(a.ws.createDeck({ deckId: "gone", name: "Tide words, revised", cards: [] }));
  await confirmed(a.ws.deleteDeck("gone"));
  const here = factsIn(env.server);
  assert.deepEqual(T.preview(decks, here).map((one) => one.nameInUse), [false, true, false, false], "a deleted deck's name is free");
  // Present here, deleted in the file: it only tells.
  const kept = plain(decks[2]);
  delete kept.control.deletions;
  assert.deepEqual(T.preview(decks, new Map([["ropes", kept]])).filter((one) => one.deckId === "ropes").map((one) => [one.here, one.deleted, one.news]), [["present", true, false]]);
  assert.equal(T.preview(decks, new Map([["ropes", decks[2]]]))[2].here, "deleted");
});

test("IE-06 a file with other values for facts that are here is shown as altered", () => {
  const { decks } = accepted(EXPORT);
  const here = new Map(decks.map((deck) => [deck.deckId, deck]));
  const altered = (file, deckId) => T.preview(accepted(file).decks, here).filter((one) => one.altered).map((one) => one.deckId).join() === deckId;
  assert.ok(altered(EXPORT, ""));
  assert.ok(altered(changed((f) => { Object.values(card(f).text.set)[0].back = "Purple"; }), "harbour"), "an edited answer text");
  assert.ok(altered(changed((f) => { part(f, "tides", "content").created = Object.fromEntries(Object.keys(part(f, "tides", "content").created).map((id) => [id, "2020-01-01"])); }), "tides"));
  assert.ok(altered(restudied("tides", (p) => { p.sessions.ts1.start.date = "2020-01-01"; }), "tides"));
  // A session that belongs to another deck here.
  const moved = new Map([["elsewhere", decks.find((deck) => deck.deckId === "tides")]]);
  assert.deepEqual(T.preview(decks, moved).filter((one) => one.altered).map((one) => one.deckId), ["tides"]);
});

test("D-03 the file format loads as a plain browser script", () => {
  const page = vm.createContext({ TextEncoder });
  for (const file of ["dates", "scheduler", "cards", "session", "documents", "resolve", "archive", "samples", "transfer"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src", "core", `${file}.js`), "utf8"), page);
  }
  page.text = EXPORT;
  assert.equal(vm.runInContext("Flashcards.transfer.readFile(text).counts.answers", page), 12);
});
