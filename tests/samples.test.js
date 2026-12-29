// The sample decks: UX-04, Q-55, STU-05 and the approved answer punctuation.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { SAMPLES, SAMPLE_IDS } = require("../src/core/samples.js");
const { cardProblem } = require("../src/ui/model.js");
const D = require("../src/core/documents.js");
const { world } = require("./support/world.js");

const cards = SAMPLES.flatMap((deck) => deck.cards.map((card) => ({ ...card, deck: deck.name })));

test("three decks of 15 cards, with the approved names", () => {
  assert.deepEqual(SAMPLES.map((deck) => [deck.name, deck.cards.length]), [["Solar system", 15], ["World capitals", 15], ["Everyday Spanish", 15]]);
  assert.equal(new Set(cards.map((card) => card.id)).size, 45);
  for (const deck of SAMPLES) for (const side of ["front", "back"]) assert.equal(new Set(deck.cards.map((card) => card[side])).size, 15, `${deck.name}: ${side}`); // Reverse asks from the answer
});

test("every card is valid and has three different wrong answers", () => {
  for (const card of cards) {
    assert.deepEqual(D.cardProblems({ ...card, distractors: [...card.distractors] }), [], card.id);
    assert.equal(cardProblem({ front: card.front, back: card.back, options: [...card.distractors] }), null, card.id);
    const plain = [card.back, ...card.distractors].map((text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
    assert.equal(new Set(plain).size, 4, card.id);
  }
});

test("punctuation and length do not give the answer away", () => {
  for (const card of cards) {
    const options = [card.back, ...card.distractors];
    assert.equal(new Set(options.map((text) => /[.?!]$/.exec(text)?.[0] || "")).size, 1, `${card.id}: same ending`);
    if (options[0].endsWith(".")) for (const text of options) assert.ok(text.split(" ").length >= 3, `${card.id}: only sentences end in a period`);
    for (const text of options) assert.equal(text, text.trim());
  }
});

test("sample decks cannot be changed or stored", async () => {
  assert.throws(() => { SAMPLES[0].cards[0].front = "x"; }, TypeError);
  assert.throws(() => { SAMPLES[0].cards[0].distractors.push("x"); }, TypeError);
  const { ws } = await world().device({ reservedDeckIds: SAMPLE_IDS });
  for (const deckId of SAMPLE_IDS) assert.equal(ws.createDeck({ deckId, name: "Mine", cards: [] }).code, "deck_id_used");
});
