// Scheduling and mastery engine. E1 to E23 are the worked examples in
// docs/learning-model.md. All dates are fixed; no clock or random source is read.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const dates = require("../src/core/dates.js");
const S = require("../src/core/scheduler.js");
const C = require("../src/core/cards.js");
const R = require("../src/core/session.js");

const card = (id = "c1") => ({ id, front: "Capital of France?", back: "Paris", distractors: ["Lyon", "Nice", "Lille"] });
const state = (step, due, extra = {}) => ({ step, due, last: "2027-01-01", ...extra });
// Rates a card through a series of [rating, date] pairs, starting from `from`.
const run = (steps, from = null) => steps.reduce((s, [rating, date]) => S.schedule(s, rating, date), from);
const mastered = () => run([["good", "2027-03-01"], ["good", "2027-03-02"]]);

const start = (mode, id = "s1", date = "2027-03-05") => R.createSession({ id, mode, date });
const event = (session, extra, c = card(), date = session.date) => ({ sessionId: session.id, cardId: c.id, date, ...extra });
const rate = (session, rating, s = null, c = card(), date) =>
  R.recordAssessment(session, c, s, event(session, { rating }, c, date));
const OPTIONS = ["Lyon", "Paris", "Nice", "Lille"];
const RIGHT = 1;
const WRONG = 0;
const choose = (session, selected, s = null, c = card()) =>
  R.recordAssessment(session, c, s, event(session, { options: OPTIONS, selected }, c));

// Runs `body` with the process in another time zone, then puts the zone back.
function inZone(zone, body) {
  const previous = process.env.TZ;
  process.env.TZ = zone;
  try {
    return body();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

// Edits a card and tells the session, as the app must.
function edit(session, c, s, changes, kind) {
  const result = C.applyEdit(c, s, changes, kind);
  return { ...result, session: R.noteCardChange(session, c, result.card) };
}

/* ---------- worked examples ---------- */

test("E1-E6 PRG-04 a card through the ladder, a lapse and recovery", () => {
  const rows = [
    ["good", "2027-03-01", 0, "2027-03-02", "learning"],
    ["good", "2027-03-02", 1, "2027-03-05", "mastered"],
    ["hard", "2027-03-05", 1, "2027-03-08", "learning"],
    ["again", "2027-03-08", 0, "2027-03-08", "learning"],
    ["good", "2027-03-08", 0, "2027-03-09", "learning"],
    ["good", "2027-03-09", 1, "2027-03-12", "mastered"],
  ];
  let s = null;
  rows.forEach(([rating, date, step, due, status], i) => {
    s = S.schedule(s, rating, date);
    assert.deepEqual([s.step, s.due, S.cardStatus(s)], [step, due, status], `E${i + 1}`);
  });
  assert.equal(rate(start("classic"), "good").session.answers.c1.success, true, "E1 success");
  assert.equal(rate(start("classic"), "again").session.answers.c1.success, false, "E4 failure");
});

test("E7 new card rated Easy starts at step 1 and is not mastered", () => {
  const s = S.schedule(null, "easy", "2027-03-01");
  assert.deepEqual([s.step, s.due, S.cardStatus(s)], [1, "2027-03-04", "learning"]);
});

test("E8 an overdue card gets no bonus", () => {
  const s = S.schedule(state(3, "2027-03-01"), "good", "2027-03-20");
  assert.deepEqual([s.step, s.due], [4, "2027-04-19"]);
});

test("E9 an early rating keeps the schedule and counts as a success", () => {
  const before = state(2, "2027-03-10");
  const result = rate(start("classic"), "easy", before);
  assert.deepEqual([result.state.step, result.state.due], [2, "2027-03-10"]);
  assert.equal(R.sessionCounts(result.session).correct, 1);
});

test("E10 the ladder stops at 60 days", () => {
  for (const rating of ["good", "easy"]) {
    const s = S.schedule(state(5, "2027-03-01"), rating, "2027-03-01");
    assert.deepEqual([s.step, s.due], [5, "2027-04-30"], rating);
  }
});

test("E11 STU-02 a wrong choice is recorded as Again at once", () => {
  const result = choose(start("choice"), WRONG);
  assert.deepEqual([result.state.step, result.state.due, result.state.lapse], [0, "2027-03-05", "2027-03-05"]);
  assert.equal(result.session.answers.c1.success, false);
  assert.equal(result.session.answers.c1.rating, "again");
});

test("E12 a correct choice left unrated", () => {
  const result = choose(start("choice"), RIGHT);
  assert.deepEqual([result.state.step, result.state.due, S.cardStatus(result.state)], [0, "2027-03-06", "learning"]);
  assert.equal(result.session.answers.c1.success, true);
  assert.equal(result.session.answers.c1.rating, null);
});

test("E13 a correct choice rated Again counts for recall but resets the card", () => {
  const first = choose(start("choice"), RIGHT, mastered());
  const result = R.rateAnswer(first.session, card(), first.state, "again");
  assert.deepEqual([result.state.step, result.state.due, S.cardStatus(result.state)], [0, "2027-03-05", "learning"]);
  assert.deepEqual(R.sessionCounts(result.session), { answered: 1, correct: 1 });
});

test("E14 either side of local midnight is two days", () => {
  const first = dates.toLocalDate(new Date(2027, 2, 1, 23, 59));
  const second = dates.toLocalDate(new Date(2027, 2, 2, 0, 1));
  const s = run([["good", first], ["good", second]]);
  assert.deepEqual([s.step, s.due, S.cardStatus(s)], [1, "2027-03-05", "mastered"]);
});

test("E15 Good twice on one day, in two sessions, does not master", () => {
  const a = rate(start("classic", "s1"), "good");
  const b = rate(start("classic", "s2"), "good", a.state);
  assert.deepEqual([b.state.step, b.state.due, S.cardStatus(b.state)], [0, "2027-03-06", "learning"]);
  assert.equal(R.sessionCounts(a.session).correct + R.sessionCounts(b.session).correct, 2);
});

test("E16 P4 a clock that moved back is treated as the last assessment date", () => {
  const before = S.schedule(null, "good", "2027-03-05");
  const after = S.schedule(before, "good", "2027-03-04");
  assert.equal(after.last, "2027-03-05");
  assert.equal(after.good, "2027-03-05");
  assert.equal(S.cardStatus(after), "learning");
  // A lapse on the later date still counts as "today".
  const lapsed = S.schedule(null, "again", "2027-03-05");
  assert.equal(S.schedule(lapsed, "good", "2027-03-04").due, "2027-03-06");
  assert.equal(S.isDue(lapsed, "2027-03-04"), true);
});

test("E17-E18 P9 a skipped card is not recorded; recall is 3 of 4", () => {
  let session = start("classic");
  const plan = [["c1", "good"], ["c2", "hard"], ["c3", "again"], ["c4", null], ["c5", "easy"]];
  for (const [id, rating] of plan) {
    if (rating) session = rate(session, rating, null, card(id)).session;
  }
  assert.deepEqual(R.sessionCounts(session), { answered: 4, correct: 3 });
  assert.equal(R.recall(3, 4), 0.75);
  assert.equal(Object.hasOwn(session.answers, "c4"), false);
});

test("E19 a second rating of the same card in a session is ignored", () => {
  const first = rate(start("classic"), "again");
  const again = rate(first.session, "easy", first.state);
  assert.equal(again.status, "duplicate");
  assert.equal(again.session, first.session);
  assert.equal(again.state, first.state);
});

test("E20 DCK-02 a small correction keeps progress and clears distractors", () => {
  const before = mastered();
  const result = C.applyEdit(card(), before, { front: "Capital city of France?" }, "cosmetic");
  assert.deepEqual(result.state, before);
  assert.equal("distractors" in result.card, false);
  assert.deepEqual(result.clearedDistractors, card().distractors);
});

test("E21 a change of meaning resets the card and leaves past sessions alone", () => {
  const past = rate(start("classic"), "good").session;
  const copy = JSON.stringify(past);
  const result = C.applyEdit(card(), mastered(), { back: "Marseille" }, "substantive");
  assert.equal(result.state, null);
  assert.equal(S.cardStatus(result.state), "new");
  assert.equal(S.isDue(result.state, "2027-03-05"), false);
  assert.equal(JSON.stringify(past), copy);
});

test("E22 DCK-03 accepting a regenerated answer resets the card", () => {
  const result = C.applyRegeneration(card(), { front: card().front, back: "Paris, on the Seine" });
  assert.equal(result.state, null);
  assert.equal("distractors" in result.card, false);
  assert.deepEqual(result.clearedDistractors, card().distractors);
});

test("E23 a card edited after it was answered cannot be rated", () => {
  const first = choose(start("choice"), RIGHT, mastered());
  for (const kind of ["cosmetic", "substantive"]) {
    const edit = C.applyEdit(card(), first.state, { back: "Paris." }, kind);
    const result = R.rateAnswer(first.session, edit.card, edit.state, "good");
    assert.equal(result.status, "rejected", kind);
    assert.equal(result.state, edit.state);
    assert.equal(result.session, first.session);
  }
  assert.equal(first.session.answers.c1.success, true, "the recorded answer stands");
});

/* ---------- transitions and boundaries ---------- */

test("PRG-04 every rating on new, early, due, overdue and lapsed cards", () => {
  const today = "2027-03-05";
  const table = {
    new: [null, { again: [0, today], hard: [0, "2027-03-06"], good: [0, "2027-03-06"], easy: [1, "2027-03-08"] }],
    early: [state(2, "2027-03-06"), { again: [0, today], hard: [2, "2027-03-06"], good: [2, "2027-03-06"], easy: [2, "2027-03-06"] }],
    due: [state(2, today), { again: [0, today], hard: [2, "2027-03-12"], good: [3, "2027-03-19"], easy: [4, "2027-04-04"] }],
    overdue: [state(2, "2027-01-02"), { again: [0, today], hard: [2, "2027-03-12"], good: [3, "2027-03-19"], easy: [4, "2027-04-04"] }],
    lapsed: [state(0, today, { last: today, lapse: today }), { again: [0, today], hard: [0, "2027-03-06"], good: [0, "2027-03-06"], easy: [0, "2027-03-06"] }],
  };
  for (const [name, [before, expected]] of Object.entries(table)) {
    for (const [rating, [step, due]] of Object.entries(expected)) {
      const after = S.schedule(before, rating, today);
      assert.deepEqual([after.step, after.due, after.last], [step, due, today], `${name} ${rating}`);
    }
  }
  assert.equal(S.schedule(state(4, today), "easy", today).step, 5, "Easy from step 4 stops at 5");
  assert.deepEqual(S.LADDER, [1, 3, 7, 14, 30, 60]);
});

test("PRG-03 Again and Hard reset mastery, including early ones; Good and Easy keep it", () => {
  for (const rating of ["again", "hard"]) {
    const s = S.schedule(mastered(), rating, "2027-03-03"); // early
    assert.deepEqual([s.from, s.good, S.cardStatus(s)], [undefined, undefined, "learning"], rating);
  }
  for (const rating of ["good", "easy"]) {
    const s = S.schedule(mastered(), rating, "2027-03-03");
    assert.deepEqual([s.from, s.good, S.cardStatus(s)], ["2027-03-01", "2027-03-03", "mastered"], rating);
  }
});

test("Q-18 early ratings on two different days master a card", () => {
  const s = run([["good", "2027-03-05"], ["easy", "2027-03-06"]], state(4, "2027-04-01"));
  assert.deepEqual([S.cardStatus(s), s.step, s.due], ["mastered", 4, "2027-04-01"]);
});

test("Q-19 an unrated choice leaves mastery as it was and schedules as Hard", () => {
  const before = mastered(); // step 1, due 2027-03-05
  const due = choose(start("choice"), RIGHT, before).state;
  assert.deepEqual([due.step, due.due, due.from, due.good], [1, "2027-03-08", before.from, before.good]);
  const early = S.schedule(before, "unrated", "2027-03-03");
  assert.deepEqual([early.step, early.due, early.from, early.good], [1, "2027-03-05", before.from, before.good]);
});

test("STU-04 a later choice rating is applied to the state from before the answer", () => {
  for (const before of [null, state(2, "2027-03-05"), state(2, "2027-03-20"), mastered()]) {
    for (const rating of S.RATINGS) {
      const first = choose(start("choice"), RIGHT, before);
      const result = R.rateAnswer(first.session, card(), first.state, rating);
      assert.equal(result.status, "rated");
      assert.deepEqual(result.state, S.schedule(before, rating, "2027-03-05"), rating);
    }
  }
});

test("STU-04 ratings that are refused", () => {
  const right = choose(start("choice"), RIGHT);
  const rated = R.rateAnswer(right.session, card(), right.state, "easy");
  const wrong = choose(start("choice"), WRONG);
  const classic = rate(start("classic"), "good");
  const refused = {
    "second rating": [rated.session, card(), rated.state, "good"],
    "wrong answer": [wrong.session, card(), wrong.state, "good"],
    "classic session": [classic.session, card(), classic.state, "easy"],
    "unanswered card": [right.session, card("c2"), null, "good"],
    "deleted card": [right.session, undefined, null, "good"],
    "unknown rating": [right.session, card(), right.state, "unrated"],
    "progress reset": [right.session, card(), null, "good"],
    "distractors edited": [right.session, { ...card(), distractors: ["Metz", "Nice", "Lille"] }, right.state, "good"],
  };
  for (const [name, args] of Object.entries(refused)) {
    const result = R.rateAnswer(...args);
    assert.equal(result.status, "rejected", name);
    assert.equal(result.session, args[0], name);
    assert.equal(result.state, args[2], name);
  }
});

test("STU-04 invalid assessments are rejected and change nothing", () => {
  const classic = start("classic");
  const choice = start("choice");
  const good = (extra) => event(classic, { rating: "good", ...extra });
  const pick = (extra) => event(choice, { options: OPTIONS, selected: 1, ...extra });
  const cases = [
    [classic, card(), null, undefined],
    [classic, card(), null, good({ sessionId: "other" })],
    [classic, card(), null, good({ cardId: "c9" })],
    [classic, undefined, null, good()],
    [classic, card(), null, good({ date: "2027-02-29" })],
    [classic, card(), null, good({ date: undefined })],
    [classic, card(), null, good({ rating: "Good" })],
    [classic, card(), null, good({ rating: "unrated" })],
    [classic, card(), null, good({ selected: 0 })],
    [classic, card(), state(6, "2027-03-01"), good()],
    [classic, card(), state(1, "soon"), good()],
    [classic, card(), state(1, "2027-03-01", { from: "2027-01-01" }), good()],
    [choice, card(), null, pick({ rating: "good" })],
    [choice, card(), null, pick({ selected: 4 })],
    [choice, card(), null, pick({ selected: "1" })],
    [choice, card(), null, pick({ options: ["Paris", "Lyon", "Nice", "Metz"] })],
    [choice, card(), null, pick({ options: ["Paris", "Lyon"] })],
    [choice, { ...card(), distractors: undefined }, null, pick()],
    [choice, { ...card(), distractors: ["Paris", "Nice", "Lille"] }, null, pick({ options: ["Paris", "Paris", "Nice", "Lille"] })],
  ];
  cases.forEach(([session, c, s, e], i) => {
    const result = R.recordAssessment(session, c, s, e);
    assert.equal(result.status, "rejected", `case ${i}`);
    assert.ok(result.problems.length > 0, `case ${i}`);
    assert.equal(result.session, session);
    assert.equal(result.state, s);
  });
});

test("P10 once only: a repeat is ignored in every mode, even after the card changed", () => {
  const first = choose(start("choice"), WRONG);
  const changed = { ...card(), back: "Marseille" };
  const repeat = R.recordAssessment(first.session, changed, first.state, event(first.session, { options: OPTIONS, selected: 1 }));
  assert.equal(repeat.status, "duplicate");
  assert.equal(repeat.session.answers.c1.success, false);
  // The same card in another session is a new assessment.
  assert.equal(choose(start("choice", "s2"), RIGHT, first.state).status, "recorded");
});

test("card ids that match object property names are still once only", () => {
  for (const id of ["constructor", "__proto__", "toString"]) {
    const first = rate(start("classic"), "good", null, card(id));
    assert.equal(first.status, "recorded", id);
    assert.equal(rate(first.session, "good", first.state, card(id)).status, "duplicate", id);
  }
});

test("nothing passed in is modified", () => {
  const session = start("choice");
  const c = card();
  const s = mastered();
  const copies = JSON.stringify([session, c, s]);
  const first = choose(session, RIGHT, s, c);
  R.rateAnswer(first.session, c, first.state, "again");
  C.applyEdit(c, s, { back: "x" }, "substantive");
  C.applyRegeneration(c, { front: "f", back: "b" });
  assert.equal(JSON.stringify([session, c, s]), copies);
});

test("assessments are dated individually; the session keeps its start date", () => {
  const session = start("classic", "s1", "2027-03-05");
  const result = rate(session, "good", null, card(), "2027-03-06");
  assert.equal(result.state.last, "2027-03-06");
  assert.equal(result.session.date, "2027-03-05");
});

test("recall with no assessments is null, and bad counts are refused", () => {
  assert.equal(R.recall(0, 0), null);
  assert.equal(R.recall(0, 3), 0);
  assert.throws(() => R.recall(2, 1), TypeError);
});

/* ---------- edits and options ---------- */

test("DCK-02 which edits ask what kind of change it was", () => {
  const s = mastered();
  assert.equal(C.editNeedsKind(card(), s, { back: "Paris!" }), true);
  assert.equal(C.editNeedsKind(card(), null, { back: "Paris!" }), false, "no progress");
  assert.equal(C.editNeedsKind(card(), s, { back: "Paris" }), false, "same text");
  assert.equal(C.editNeedsKind(card(), s, { distractors: ["a", "b", "c"] }), false, "distractors only");
  assert.throws(() => C.applyEdit(card(), s, { back: "Paris!" }), TypeError);
  assert.equal("distractors" in C.applyEdit(card(), null, { back: "Paris!" }).card, false);
});

test("STU-05 distractors: kept, replaced, removed or restored", () => {
  const s = mastered();
  const only = C.applyEdit(card(), s, { distractors: ["Metz", "Nice", "Lille"] });
  assert.deepEqual([only.state, only.clearedDistractors, only.card.distractors[0]], [s, null, "Metz"]);
  const none = C.applyEdit(card(), s, {});
  assert.deepEqual(none.card, card());
  assert.equal("distractors" in C.applyEdit(card(), s, { distractors: null }).card, false);
  const restored = C.applyEdit(card(), s,
    { back: "Paris!", distractors: card().distractors, distractorsReviewed: true }, "cosmetic");
  assert.deepEqual([restored.card.distractors, restored.clearedDistractors], [card().distractors, null]);
  const fresh = C.applyRegeneration(card(), { front: "f", back: "b", distractors: ["x", "y", "z"] });
  assert.deepEqual(fresh.card.distractors, ["x", "y", "z"]);
  assert.throws(() => C.applyRegeneration(card(), { front: "f", back: " " }), TypeError);
});

test("STU-02 the shuffle reaches all 24 orders once each", () => {
  const orders = new Set();
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 3; b++) {
      for (let c = 0; c < 2; c++) {
        const draws = [(a + 0.5) / 4, (b + 0.5) / 3, (c + 0.5) / 2];
        const options = C.buildOptions(card(), () => draws.shift());
        assert.deepEqual([...options].sort(), ["Lille", "Lyon", "Nice", "Paris"]);
        orders.add(options.join());
      }
    }
  }
  assert.equal(orders.size, 24);
  assert.throws(() => C.buildOptions({ ...card(), distractors: ["a", "b"] }, () => 0), TypeError);
  assert.throws(() => C.buildOptions({ ...card(), distractors: ["a", "b", " "] }, () => 0), TypeError);
});

/* ---------- closing a pending rating ---------- */

const answered = () => choose(start("choice"), RIGHT, mastered());
const assertClosed = (session, c, s, name) => {
  const result = R.rateAnswer(session, c, s, "easy");
  assert.equal(result.status, "rejected", name);
  assert.equal(result.session, session, name);
  assert.equal(result.state, s, name);
};

test("DEF-03 editing a card and restoring it does not reopen the rating", () => {
  const changes = {
    question: { front: "Capital city of France?" },
    answer: { back: "Paris!" },
    distractors: { distractors: ["Metz", "Nice", "Lille"] },
    "distractors removed": { distractors: null },
  };
  for (const [name, change] of Object.entries(changes)) {
    const first = answered();
    const changed = edit(first.session, card(), first.state, change, "cosmetic");
    assertClosed(changed.session, changed.card, changed.state, name);
    const restored = edit(changed.session, changed.card, changed.state,
      { front: card().front, back: card().back, distractors: card().distractors, distractorsReviewed: true }, "cosmetic");
    assert.deepEqual(restored.card, card(), name);
    assert.deepEqual(restored.state, first.state, `${name}: progress kept`);
    assertClosed(restored.session, restored.card, restored.state, `${name}, restored`);
  }
});

test("DEF-03 regeneration and deletion close the rating too", () => {
  const first = answered();
  const regenerated = C.applyRegeneration(card(), { front: card().front, back: "Lutetia" }).card;
  for (const after of [regenerated, undefined]) {
    const session = R.noteCardChange(first.session, card(), after);
    // Even against the original card and progress.
    assertClosed(session, card(), first.state, after ? "regenerated" : "deleted");
  }
});

test("Q-30 a closed rating keeps the answer, the counts, progress and once only", () => {
  const first = answered();
  const changed = edit(first.session, card(), first.state, { distractors: ["Metz", "Nice", "Lille"] });
  const { closed, ...kept } = changed.session.answers.c1;
  const { closed: wasClosed, ...original } = first.session.answers.c1;
  assert.deepEqual([wasClosed, closed], [false, true]);
  assert.deepEqual(kept, original);
  assert.deepEqual(changed.state, first.state);
  assert.deepEqual(R.sessionCounts(changed.session), { answered: 1, correct: 1 });
  const repeat = R.recordAssessment(changed.session, changed.card, changed.state,
    event(changed.session, { options: OPTIONS, selected: 1 }));
  assert.equal(repeat.status, "duplicate");
});

test("STU-04 an unchanged card stays rateable", () => {
  const first = answered();
  const same = [
    R.noteCardChange(first.session, card(), card()),
    R.noteCardChange(first.session, card(), { ...card(), flag: "Check this" }),
    R.noteCardChange(first.session, card("c2"), { ...card("c2"), back: "changed" }),
    edit(first.session, card(), first.state, { back: card().back }).session,
  ];
  for (const session of same) {
    assert.equal(session, first.session);
    assert.equal(R.rateAnswer(session, card(), first.state, "easy").status, "rated");
  }
});

test("STU-04 a saved and reloaded session keeps open and closed ratings", () => {
  const first = answered();
  const reload = (value) => JSON.parse(JSON.stringify(value));
  const open = R.rateAnswer(reload(first.session), card(), reload(first.state), "good");
  assert.equal(open.status, "rated");
  const closed = R.noteCardChange(first.session, card(), { ...card(), back: "Paris!" });
  assertClosed(reload(closed), card(), reload(first.state), "reloaded");
});

/* ---------- reverse mode and shared progress ---------- */

test("STU-03 reverse mode: ratings, recall and once only", () => {
  let session = start("reverse");
  S.RATINGS.forEach((rating, i) => {
    const result = rate(session, rating, null, card(`c${i}`));
    assert.equal(result.status, "recorded", rating);
    assert.equal(result.session.answers[`c${i}`].success, rating !== "again", rating);
    assert.deepEqual(result.state, S.schedule(null, rating, "2027-03-05"), rating);
    session = result.session;
  });
  assert.deepEqual(R.sessionCounts(session), { answered: 4, correct: 3 });
  assert.equal(R.recall(3, 4), 0.75);
  assert.equal(rate(session, "easy", null, card("c0")).status, "duplicate");
  assert.equal(R.rateAnswer(session, card("c1"), session.answers.c1.after, "easy").status, "rejected");
  const options = event(start("reverse"), { options: OPTIONS, selected: 1 });
  assert.equal(R.recordAssessment(start("reverse"), card(), null, options).status, "rejected");
});

test("P8 all three modes move one card state", () => {
  const classic = rate(start("classic", "s1", "2027-03-01"), "good");
  const picked = choose(start("choice", "s2", "2027-03-02"), RIGHT, classic.state);
  const rated = R.rateAnswer(picked.session, card(), picked.state, "good");
  assert.deepEqual([rated.state.step, S.cardStatus(rated.state)], [1, "mastered"]);
  const reverse = rate(start("reverse", "s3", "2027-03-05"), "again", rated.state);
  assert.deepEqual([reverse.state.step, reverse.state.lapse, S.cardStatus(reverse.state)], [0, "2027-03-05", "learning"]);
});

/* ---------- dates, states and loading ---------- */

test("dates cross months, years and leap days", () => {
  assert.equal(dates.addDays("2027-01-31", 1), "2027-02-01");
  assert.equal(dates.addDays("2027-12-31", 1), "2028-01-01");
  assert.equal(dates.addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(dates.addDays("2027-02-28", 1), "2027-03-01");
  assert.equal(dates.addDays("2027-12-15", 60), "2028-02-13");
  for (const bad of ["2027-02-29", "2027-13-01", "2027-3-1", "", null, 20270301]) {
    assert.equal(dates.isDate(bad), false, String(bad));
  }
  assert.throws(() => dates.addDays("2027-02-29", 1), TypeError);
  assert.throws(() => dates.toLocalDate(new Date("nonsense")), TypeError);
});

test("daylight saving and time zone do not shift calendar dates", () => {
  const moment = new Date("2027-03-14T03:30:00Z");
  inZone("America/New_York", () => { // clocks go forward on 14 March 2027
    assert.equal(dates.toLocalDate(moment), "2027-03-13");
    assert.equal(dates.addDays("2027-03-13", 1), "2027-03-14");
    assert.equal(dates.addDays("2027-03-14", 1), "2027-03-15");
  });
  inZone("Asia/Tokyo", () => assert.equal(dates.toLocalDate(moment), "2027-03-14"));
});

test("P3 stored dates are not converted when the time zone changes", () => {
  const moment = new Date("2027-03-05T20:00:00Z");
  const stored = inZone("America/Los_Angeles", () =>
    JSON.stringify(S.schedule(null, "good", dates.toLocalDate(moment))));
  inZone("Asia/Tokyo", () => { // the same moment is already 6 March here
    const loaded = JSON.parse(stored);
    assert.deepEqual([loaded.last, loaded.due], ["2027-03-05", "2027-03-06"]);
    assert.equal(dates.toLocalDate(moment), "2027-03-06");
    assert.equal(S.isDue(loaded, dates.toLocalDate(moment)), true);
    const early = S.schedule(loaded, "good", "2027-03-05");
    assert.deepEqual([early.due, early.from], ["2027-03-06", "2027-03-05"]);
  });
});

test("U1 due means assessed and due on or before today", () => {
  assert.equal(S.isDue(null, "2027-03-05"), false);
  assert.equal(S.isDue(state(0, "2027-03-05"), "2027-03-05"), true);
  assert.equal(S.isDue(state(0, "2027-03-04"), "2027-03-05"), true);
  assert.equal(S.isDue(state(0, "2027-03-06"), "2027-03-05"), false);
});

test("damaged states and unknown outcomes are refused, not defaulted", () => {
  assert.throws(() => S.schedule({}, "good", "2027-03-05"), TypeError);
  assert.throws(() => S.cardStatus(state(-1, "2027-03-05")), TypeError);
  assert.throws(() => S.isDue("mastered", "2027-03-05"), TypeError);
  assert.throws(() => S.schedule(null, "great", "2027-03-05"), TypeError);
  assert.throws(() => S.schedule(null, "good", "today"), TypeError);
  assert.throws(() => R.createSession({ id: "s", mode: "exam", date: "2027-03-05" }), TypeError);
});

test("D-03 the files load as plain browser scripts", () => {
  const page = vm.createContext({});
  for (const file of ["dates", "scheduler", "cards", "session"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src", "core", file + ".js"), "utf8"), page);
  }
  const due = vm.runInContext('Flashcards.scheduler.schedule(null, "good", "2027-03-01").due', page);
  assert.equal(due, "2027-03-02");
  assert.deepEqual(Object.keys(page.Flashcards), ["dates", "scheduler", "cards", "session"]);
});
