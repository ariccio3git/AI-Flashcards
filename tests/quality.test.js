// Hints for the review of generated cards (AIQ-01, AIQ-03, STU-05, Rule 3).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { likeness, isInMaterial, hints } = require("../src/core/quality.js");

const card = (front, back = "x", more = {}) => ({ front, back, distractors: null, excerpt: null, unclear: null, ...more });
const kinds = (cards, options) => hints(cards, options).map((list) => list.map((hint) => hint.kind));

test("seeded exact and near duplicates are all found (AIQ-01)", () => {
  for (const [one, two, expected] of [
    [["What is osmosis?"], ["what is  Osmosis"], "same"],
    [["What is osmosis?", "Water moving through a membrane"], ["Define osmosis.", "Diffusion of water"], "near"],
    [["What year did World War II end?", "1945"], ["When did World War II end?", "1945"], "near"],
    [["Which organelle produces ATP?", "Mitochondrion"], ["What organelle produces ATP in cells?", "The mitochondrion"], "near"],
    [["Where does photosynthesis occur?", "Chloroplasts"], ["Where does photosynthesis occur in plants?", "In the chloroplast"], "near"],
    [["¿Cuál es la capital de Francia?", "París"], ["Cuál es la capital de Francia", "París"], "same"],
    [["日本の首都はどこですか？", "東京"], ["日本の首都はどこですか", "東京"], "same"],
  ]) assert.equal(likeness(card(...one), card(...two)), expected, `${one[0]} / ${two[0]}`);
});

test("different facts asked in the same way are not called duplicates", () => {
  for (const [one, two] of [
    [["What is the capital of France?", "Paris"], ["What is the capital of Spain?", "Madrid"]],
    [["What is the boiling point of water at sea level in Celsius?", "100"], ["What is the freezing point of water at sea level in Celsius?", "0"]],
    [["Which planet is the largest?", "Jupiter"], ["Which planet is the second largest?", "Saturn"]],
    [["What was the population of Rome?", "A"], ["What was the population of Rome in 1900?", "B"]],
    [["How do you say cat?", "gato"], ["How do you say dog?", "perro"]],
    [["Who wrote Hamlet?", "Shakespeare"], ["Who wrote Macbeth?", "Shakespeare"]],
  ]) assert.equal(likeness(card(...one), card(...two)), null, `${one[0]} / ${two[0]}`);
});

test("duplicates name the other card, also one that is in the deck already", () => {
  const list = [card("What is osmosis?"), card("Name a cell type", "y"), card("What is osmosis")];
  const found = hints(list, { existing: [{ front: "Name one cell type", back: "z" }] });
  assert.match(found[0][0].text, /card 3/);
  assert.match(found[2][0].text, /card 1/);
  assert.match(found[1][0].text, /Already in this deck.*Name one cell type/);
});

test("a passage counts only if it is in the material, whatever a line break did to it (AIQ-03)", () => {
  const material = "The cell’s “power-\nhouse” makes ATP: about 30–32\nmolecules, x > 2.";
  assert.equal(isInMaterial('the cell\'s "powerhouse" makes ATP', material), true);
  assert.equal(isInMaterial("makes ATP: about 40 molecules", material), false);
  assert.equal(isInMaterial("x < 2", material), false);
  assert.equal(isInMaterial("…", material), false);
  assert.deepEqual(kinds([card("A?", "b", { excerpt: "makes ATP" }), card("C?", "d", { excerpt: "invented" }), card("E?", "f")], { material }), [[], ["source"], ["source"]]);
  assert.deepEqual(kinds([card("A?", "b")]), [[]], "a topic has no material to compare with");
});

test("ambiguous, self-answering and lopsided cards are flagged with a reason", () => {
  const options = (...distractors) => ({ distractors });
  assert.deepEqual(hints([card("Which one?", "A", { unclear: "two fit" })])[0], [{ kind: "unclear", text: "Possibly ambiguous: two fit" }]);
  for (const front of ["According to the text, what is a cell?", "What does the above describe?", "What is shown below?", "What does this diagram show?"]) assert.deepEqual(kinds([card(front, "A cell")])[0].includes("unclear"), true, front);
  assert.deepEqual(kinds([card("What did the passage of the Act of 1833 change?", "Slavery")]), [[]], "an ordinary use of the word");
  assert.deepEqual(kinds([card("What is the Eiffel Tower in Paris?", "The Eiffel Tower")]), [["giveaway"]]);
  assert.deepEqual(kinds([card("Q one", "A", options("B", "C", "All of the above"))]), [["options"]]);
  assert.deepEqual(kinds([card("Q one", "A long explained answer that says far more than any other", options("B", "C", "D"))]), [["options"]]);
  assert.deepEqual(kinds([card("Q one", "Paris", options("Lyon", "Nice", "Marseille"))]), [[]]);
  assert.deepEqual(kinds([card("See https://example.org/x ?")]), [["link"]]);
  assert.deepEqual(kinds([card("", "")]), [[]], "an unfinished card has its own message");
});
