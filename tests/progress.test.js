// The figures of the Progress dashboard (PRG-02, PRG-05 to PRG-07) from made-up data with
// known results. Simulated storage and fixed dates.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { progress, periods, RANGES } = require("../src/ui/progress-model.js");
const { percent } = require("../src/ui/study-model.js");
const { SAMPLE_IDS } = require("../src/core/samples.js");
const { card, deck, world, confirmed, neverOverwritten } = require("./support/world.js");

test.afterEach(neverOverwritten);

const TODAY = "2027-03-05";
const at = (d, range = 30, today = TODAY) => progress(d.ws, today, range);
let serial = 0;
// One session on a date: ratings by card id.
async function study(d, date, ratings, deckId = "d1") {
  d.clock.date = date;
  const id = `s${++serial}`;
  await confirmed(d.ws.startSession(deckId, { id, mode: "classic", cardIds: Object.keys(ratings), endCurrent: true }));
  for (const [cardId, rating] of Object.entries(ratings)) await confirmed(d.ws.recordAssessment(id, cardId, { rating }));
  await confirmed(d.ws.completeSession(id));
  return id;
}
const single = async (options) => {
  const env = world();
  const a = await env.device(options);
  await confirmed(a.ws.createDeck(deck()));
  return { ...env, a };
};

test("no decks and no study: zeros, a dash instead of a recall, nothing left out (PRG-06)", async () => {
  const a = await world().device();
  const data = at(a);
  assert.equal(data.any, false);
  assert.deepEqual(data.period, { sessions: 0, answered: 0, correct: 0 });
  assert.equal(percent(data.period.correct, data.period.answered), "–");
  assert.deepEqual(data.now, { mastered: 0, learning: 0, new: 0, total: 0, due: 0 });
  assert.deepEqual([data.decks, data.history], [[], []]);
  assert.equal(data.buckets.length, 30);
});

test("recall divides the summed counts and never averages percentages; a deck without answers has a dash (PRG-02)", async () => {
  const { a } = await single();
  await confirmed(a.ws.createDeck(deck({ deckId: "d2", name: "Art", cards: ["c1", "c2", "c3", "c4"].map((id) => card(id)) })));
  await confirmed(a.ws.createDeck(deck({ deckId: "d3", name: "Idle" })));
  await study(a, TODAY, { c1: "good" }); // 1 of 1: 100 %
  await study(a, TODAY, { c1: "hard", c2: "again", c3: "again", c4: "again" }, "d2"); // 1 of 4: 25 %
  const data = at(a);
  assert.deepEqual(data.period, { sessions: 2, answered: 5, correct: 2 });
  assert.equal(percent(data.period.correct, data.period.answered), "40%", "not 62.5 %, the average");
  const of = Object.fromEntries(data.decks.map((one) => [one.name, percent(one.correct, one.answered)]));
  assert.deepEqual(of, { Geography: "100%", Art: "25%", Idle: "–" });
});

test("7, 30 and 90 days include today and end at the right day; today's figures ignore them (PRG-07)", async () => {
  const { a } = await single();
  // today, the first and the day before each range, and tomorrow (a wrong device date).
  for (const date of ["2026-12-05", "2026-12-06", "2027-02-03", "2027-02-04", "2027-02-26", "2027-02-27", TODAY, "2027-03-06"]) {
    await study(a, date, { c1: "good" });
  }
  const dates = (range) => at(a, range).history.map((row) => row.date);
  assert.deepEqual(RANGES, [7, 30, 90]);
  assert.deepEqual(dates(7), [TODAY, "2027-02-27"]);
  assert.deepEqual(dates(30), [TODAY, "2027-02-27", "2027-02-26", "2027-02-04"]);
  assert.deepEqual(dates(90), [TODAY, "2027-02-27", "2027-02-26", "2027-02-04", "2027-02-03", "2026-12-06"]);
  for (const range of RANGES) {
    const data = at(a, range);
    assert.equal(data.period.sessions, dates(range).length);
    assert.equal(data.buckets.reduce((n, b) => n + b.answered, 0), data.period.answered, `the chart adds up over ${range} days`);
    assert.deepEqual(data.now, at(a).now, "mastery and due do not follow the filter");
  }
});

test("7 and 30 days are shown by day, 90 days by week ending today, without gap or overlap", () => {
  for (const [range, count] of [[7, 7], [30, 30], [90, 13]]) {
    const found = periods(TODAY, range);
    assert.equal(found.length, count);
    assert.equal(found.at(-1).last, TODAY);
  }
  const weeks = periods(TODAY, 90);
  assert.deepEqual(weeks[0], { first: "2026-12-06", last: "2026-12-11" }, "the oldest week is the shorter one");
  assert.deepEqual(weeks[1], { first: "2026-12-12", last: "2026-12-18" });
  assert.deepEqual(weeks.at(-1), { first: "2027-02-27", last: TODAY });
});

test("mastery and due counts are those of today (PRG-03, PRG-04)", async () => {
  const { a } = await single();
  await study(a, "2027-02-01", { c1: "good" });
  await study(a, "2027-02-02", { c1: "good" }); // mastered, next due 2027-02-05
  await study(a, TODAY, { c2: "good" }); // learning, due tomorrow
  a.clock.date = TODAY;
  assert.deepEqual(at(a).now, { mastered: 1, learning: 1, new: 1, total: 3, due: 1 });
  assert.deepEqual(at(a, 30, "2027-03-06").now, { mastered: 1, learning: 1, new: 1, total: 3, due: 2 }, "a new day changes what is due");
});

test("sample decks are excluded, even if one were ever stored (Q-14)", async () => {
  const { a } = await single();
  await confirmed(a.ws.createDeck(deck({ deckId: SAMPLE_IDS[0], name: "Sample" })));
  await study(a, TODAY, { c1: "good" }, SAMPLE_IDS[0]);
  const data = at(a);
  assert.deepEqual([data.any, data.period.answered, data.now.total, data.decks.map((one) => one.name)], [false, 0, 3, ["Geography"]]);
});

test("a deleted deck keeps its history and leaves mastery and due; restoring brings it back (Q-23)", async () => {
  const { a } = await single({ maintenance: { purge: true } }); // made-up data in memory
  await study(a, TODAY, { c1: "good", c2: "again" });
  await confirmed(a.ws.deleteDeck("d1"));
  let data = at(a);
  assert.deepEqual(data.period, { sessions: 1, answered: 2, correct: 1 });
  assert.deepEqual(data.history.map((row) => [row.deck, row.deleted]), [["Geography", true]]);
  assert.deepEqual([data.now.total, data.now.due, data.decks], [0, 0, []]);

  assert.equal((await a.ws.keepDeck("d1")).ok, true);
  data = at(a);
  assert.deepEqual([data.now.total, data.now.due, data.history[0].deleted], [3, 1, false]);

  // Permanent deletion is locked on real data; here it shows that its rules are followed.
  await confirmed(a.ws.deleteDeck("d1"));
  assert.equal((await a.ws.deleteForever("d1", { confirmed: true })).ok, true);
  data = at(a);
  assert.deepEqual([data.period.answered, data.history[0].deck, data.history[0].deleted, data.now.total], [2, "Geography", true, 0]);
  await confirmed(a.ws.removeHistory("d1", { confirmed: true }));
  assert.deepEqual([at(a).any, at(a).period.answered], [false, 0]);
});

test("unreadable progress is named and never counted as zero progress", async () => {
  const { a, server, device } = await single();
  await study(a, TODAY, { c1: "good" });
  for (const path of server.paths().filter((p) => p.startsWith("app/progress/d1~"))) await a.link.delete(path);
  const b = await device();
  assert.equal(b.ws.list()[0].status, "progress_missing");
  const data = at(b);
  assert.equal(data.now, null);
  assert.deepEqual(data.left.progress, ["Geography"]);
});

test("figures follow synchronization, and one card answered on two devices counts once (Q-47)", async () => {
  const { a, device } = await single();
  const b = await device();
  await confirmed(a.ws.startSession("d1", { id: "both", mode: "classic" }));
  await b.ws.sync();
  assert.equal(at(b).any, false, "a session without an answer is not history");
  await confirmed(a.ws.recordAssessment("both", "c1", { rating: "good" }));
  await confirmed(b.ws.recordAssessment("both", "c1", { rating: "again" }));
  assert.deepEqual(at(a).period, { sessions: 1, answered: 1, correct: 1 }, "before the other answer arrives");
  await a.ws.sync();
  await b.ws.sync();
  for (const d of [a, b]) {
    assert.deepEqual(at(d).period, { sessions: 1, answered: 1, correct: 0 }, "the wrong answer stands");
    assert.equal(at(d).history.length, 1);
  }
  assert.deepEqual(at(a), at(b), "both devices show the same");
});

test("past 200 sessions of a deck, daily summaries add up without counting anything twice (Q-24, Q-48)", async () => {
  const { a } = await single();
  for (let i = 0; i < 205; i++) await study(a, i < 5 ? "2027-03-01" : TODAY, { c1: i < 2 ? "again" : "good" });
  const data = at(a);
  assert.deepEqual(data.period, { sessions: 205, answered: 205, correct: 203 });
  assert.equal(data.history.length, 201);
  assert.deepEqual(data.history.at(-1), { deckId: "d1", deck: "Geography", deleted: false, key: "d1 2027-03-01 classic", date: "2027-03-01", at: -1, mode: "classic", summary: true, sessions: 5, answered: 5, correct: 3 });
  assert.deepEqual(data.buckets.filter((b) => b.sessions).map((b) => [b.last, b.sessions]), [["2027-03-01", 5], [TODAY, 200]]);
});

test("sessions of one day are listed newest first, across decks (PRG-05)", async () => {
  const { a } = await single();
  await confirmed(a.ws.createDeck(deck({ deckId: "d2", name: "Art" })));
  const first = await study(a, TODAY, { c1: "good" });
  const second = await study(a, TODAY, { c1: "good" }, "d2");
  const third = await study(a, TODAY, { c2: "good" });
  assert.deepEqual(at(a).history.map((row) => row.key), [third, second, first]);
});

test("compaction changes no figure", async () => {
  const { a } = await single({ maintenance: { compaction: true } }); // made-up data in memory
  for (let i = 0; i < 25; i++) await study(a, i < 3 ? "2027-02-01" : TODAY, { c1: "good", c2: i % 2 ? "again" : "hard" });
  a.clock.date = TODAY;
  const before = at(a, 90);
  const loose = a.ws.status().usage.documents;
  await a.ws.compact();
  assert.ok(a.ws.status().usage.documents < loose, "documents were merged");
  assert.deepEqual(at(a, 90), before);
});

/* ---------- decks, but no assessment yet ---------- */

// A stored document with a damaged or newer entry, written below the workspace.
const stored = (server, kind, id, facts, schemaVersion = 1) => server.seed(`app/${kind}/${id}~zz-1`, { schemaVersion, deckId: id, k: "000000~zz-1", ...facts });

test("decks without study have their current counts, and nothing is called incomplete", async () => {
  const { a } = await single();
  await confirmed(a.ws.startSession("d1", { id: "open", mode: "classic" })); // no answer: not history
  const data = at(a);
  assert.deepEqual([data.any, data.incomplete, data.hasDecks, data.history.length], [false, false, true, 0]);
  assert.deepEqual(data.now, { mastered: 0, learning: 0, new: 3, total: 3, due: 0 });
  assert.deepEqual(data.decks.map((one) => [one.name, one.new, one.due, one.unreadable]), [["Geography", 3, 0, false]]);
});

test("missing progress without history is incomplete, and no count of it is zero", async () => {
  const { a, server, device } = await single();
  for (const path of server.paths().filter((p) => p.startsWith("app/progress/d1~"))) await a.link.delete(path);
  const data = at(await device());
  assert.deepEqual([data.any, data.incomplete, data.hasDecks, data.now], [false, true, true, null]);
  assert.deepEqual(data.left.progress, ["Geography"]);
});

test("cards whose progress can't be read make a deck unavailable, not a deck of zero", async () => {
  const env = world();
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck({ cards: [card("c1")] })));
  stored(env.server, "progress", "d1", { cards: { c1: { broken: { rev: 1 } } } });
  let data = at(await env.device());
  assert.deepEqual([data.any, data.incomplete, data.left.cards, data.now, data.decks[0].unreadable], [false, true, 1, null, true]);
  // Beside a deck that can be read, the counts are that deck's, and the gap is still named.
  await confirmed(a.ws.createDeck(deck({ deckId: "d2", name: "Art" })));
  data = at(await env.device());
  assert.deepEqual([data.incomplete, data.now.new, data.now.total, data.left.cards], [true, 3, 3, 1]);
});

test("an empty deck beside an unreadable one does not turn the counts into zero", async () => {
  const env = world();
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck({ cards: [] })));
  assert.deepEqual(at(a).now, { mastered: 0, learning: 0, new: 0, total: 0, due: 0 }, "an empty deck alone is truly zero");
  await confirmed(a.ws.createDeck(deck({ deckId: "d2", name: "Art" })));
  for (const path of env.server.paths().filter((p) => p.startsWith("app/content/d2~"))) await a.link.delete(path);
  const data = at(await env.device());
  assert.deepEqual([data.incomplete, data.left.decks.length, data.now], [true, 1, null]);
});

test("data saved by a newer version is incomplete even if nothing of it can be shown", async () => {
  const env = world();
  stored(env.server, "content", "d1", {}, 99);
  const data = at(await env.device());
  assert.deepEqual([data.any, data.incomplete, data.left.newer, data.now], [false, true, true, null]);
});
