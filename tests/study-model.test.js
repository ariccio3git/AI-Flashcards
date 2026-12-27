// The study rules behind the screens, without a browser: which cards a session takes,
// where it resumes, its results, missed cards (Q-31) and equivalent answer options (Rule 3).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { choiceProblem } = require("../src/core/cards.js");
const { SAMPLES } = require("../src/core/samples.js");
const { deckView } = require("../src/ui/model.js");
const M = require("../src/ui/study-model.js");
const { pair, confirmed, card, start, rate, option, neverOverwritten } = require("./support/world.js");

const TODAY = "2027-03-05";
const asked = (back, ...distractors) => choiceProblem({ back, distractors });

test("Rule 3: options that differ only in immaterial ways count as the same", () => {
  for (const [a, b] of [
    ["Paris", "paris"], ["Paris", " Paris  "], ["Paris", "Paris."], ["Dwarf planet", "Dwarf  Planet"], ["The bill", "the bill."],
    ["Earth's axis is tilted.", "Earth’s axis is tilted"], ["Brasília", "Brasi\u0301lia"], ["東京", "東京。"],
  ]) assert.deepEqual(asked(a, b, "x", "y")?.same, [a, b], `${a} | ${b}`);
  assert.deepEqual(asked("x", "Rome", "y", "rome").same, ["Rome", "rome"], "also between two wrong answers");
});

test("Rule 3: differences that can carry meaning are kept", () => {
  for (const [a, b] of [
    ["mW", "MW"], ["CO", "Co"], ["pH", "PH"], ["Pb", "PB"], ["C", "C++"], ["C", "C#"], ["x", "X"], ["5", "5!"], ["1.5", "15"], ["1,000", "1000"],
    ["a-b", "ab"], ["in side", "inside"], ["NaN", "nan"], ["getValue", "getvalue"], ["f(x)", "f x"], ["año", "ano"], ["Why?", "Why"],
  ]) assert.equal(asked(a, b, "other", "another"), null, `${a} | ${b}`);
});

test("a card needs an answer and three wrong ones, and every sample card has four different options", () => {
  for (const card of [{ back: "A" }, { back: "A", distractors: ["B", "C"] }, { back: "A", distractors: ["B", "C", " "] }, { back: "", distractors: ["B", "C", "D"] }]) {
    assert.deepEqual(choiceProblem(card), { missing: true });
  }
  for (const card of SAMPLES.flatMap((deck) => deck.cards)) assert.equal(choiceProblem(card), null, card.front);
});

test("the workspace leaves a card with equivalent options out of multiple choice only", async () => {
  const { a } = await pair([card("c1"), card("c2", { distractors: ["paris.", "Nice", "Lille"] })]);
  const view = deckView(a.ws, "d1", TODAY);
  assert.deepEqual(M.choose(view, "classic"), ["c1", "c2"]);
  assert.deepEqual(M.choose(view, "reverse"), ["c1", "c2"]);
  assert.deepEqual(M.choose(view, "choice"), ["c1"]);
  assert.deepEqual(view.cards[1].choice.same, ["Paris", "paris."]);
  assert.equal(a.ws.startSession("d1", { id: "s1", mode: "choice", cardIds: ["c2"] }).code, "no_usable_cards");
  await start(a, "s2", "choice");
  assert.deepEqual(a.ws.session("s2").cards.map((one) => one.cardId), ["c1"]);
  assert.equal(a.ws.get("d1").cards[1].distractors.length, 3, "nothing is removed or replaced");
});

test("a card whose options become equivalent during a session leaves it, or refuses the answer", async () => {
  const { a } = await pair();
  await start(a, "s1", "choice");
  await confirmed(a.ws.editCard("d1", "c2", { distractors: ["PARIS.", "Paris.", "Nice"] }));
  assert.equal(a.ws.session("s1").cards[1].unavailable, "no_distractors");
  assert.equal(a.ws.recordAssessment("s1", "c2", { selected: 0 }).status, "rejected");
  assert.deepEqual(M.shown(a.ws.session("s1")).map((one) => one.cardId), ["c1", "c3"]);
});

test("scope takes the due cards, and a session resumes at the first card without an answer", async () => {
  const { a } = await pair();
  await start(a, "s1");
  await rate(a, "s1", "c1", "again");
  await rate(a, "s1", "c2", "good");
  assert.deepEqual(M.choose(deckView(a.ws, "d1", TODAY), "classic", "due"), ["c1"]);
  assert.deepEqual(M.choose(deckView(a.ws, "d1", "2027-03-06"), "classic", "due"), ["c1", "c2"]);
  const at = () => M.resumeAt(a.ws.session("s1")).cardId;
  assert.equal(at(), "c3", "nothing was stored about the position");
  await confirmed(a.ws.moveTo("s1", 0)); // back to look at the first card
  assert.equal(at(), "c3");
  await rate(a, "s1", "c3");
  assert.equal(at(), "c3", "everything answered: the last card, where Finish is");
});

test("a skipped card is where the session resumes", async () => {
  const { a } = await pair();
  await start(a, "s1");
  await confirmed(a.ws.moveTo("s1", 1)); // skipped the first
  assert.equal(M.resumeAt(a.ws.session("s1")).cardId, "c2");
  await rate(a, "s1", "c2");
  assert.equal(M.resumeAt(a.ws.session("s1")).cardId, "c3");
  await confirmed(a.ws.moveTo("s1", 0));
  assert.equal(M.resumeAt(a.ws.session("s1")).cardId, "c1");
});

test("results count answers, skips and ratings", async () => {
  const { a } = await pair();
  await start(a, "s1", "choice");
  await confirmed(a.ws.recordAssessment("s1", "c1", { selected: option(a, "s1", "c1", false) }));
  await confirmed(a.ws.recordAssessment("s1", "c2", { selected: option(a, "s1", "c2") }));
  const found = M.results(a.ws.session("s1"));
  assert.deepEqual({ ...found, ratings: { ...found.ratings } }, {
    cards: 3, answered: 2, correct: 1, skipped: 1, unrated: 1, ratings: { again: 1, hard: 0, good: 0, easy: 0 },
  });
  assert.equal(M.percent(found.correct, found.answered), "50%");
  assert.equal(M.percent(0, 0), "–");
});

test("Q-31: missed cards are those not recalled that can still be asked", async () => {
  const { a } = await pair([card("c1"), card("c2"), card("c3"), card("c4"), card("c5")]);
  await start(a, "s1", "choice");
  for (const id of ["c1", "c2", "c3"]) await confirmed(a.ws.recordAssessment("s1", id, { selected: option(a, "s1", id, false) }));
  await confirmed(a.ws.recordAssessment("s1", "c4", { selected: option(a, "s1", "c4") }));
  await confirmed(a.ws.rateAnswer("s1", "c4", "again")); // a lucky guess is not a miss
  const session = a.ws.session("s1");
  await confirmed(a.ws.completeSession("s1"));
  assert.deepEqual(M.missed(session, deckView(a.ws, "d1", TODAY)), ["c1", "c2", "c3"]);
  await confirmed(a.ws.deleteCard("d1", "c1"));
  await confirmed(a.ws.editCard("d1", "c2", { distractors: null }));
  await confirmed(a.ws.editCard("d1", "c3", { front: "Changed, still usable?", distractorsReviewed: true, distractors: ["Lyon", "Nice", "Lille"] }, "cosmetic"));
  assert.deepEqual(M.missed(session, deckView(a.ws, "d1", TODAY)), ["c3"]);
  neverOverwritten();
});
