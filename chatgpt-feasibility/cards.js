// FT-1: what counts as a valid delivery of flashcards. Pure; no AI, storage or network.
"use strict";

// Production code, read only: the approved field limits and card checks.
const { LENGTHS, isObject, cardProblems } = require("../src/core/documents.js");

const COUNT = Object.freeze({ min: 5, max: 30 }); // GEN-03
const TOPIC_MAX = LENGTHS.name;
const CARD_FIELDS = ["front", "back", "distractors"];

// JSON Schema shown to ChatGPT. The checks below decide; they do not rely on the client using it.
const text = (maxLength, description) => ({ type: "string", minLength: 1, maxLength, description });
const CARD_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: CARD_FIELDS,
  properties: {
    front: text(LENGTHS.front, "The question."),
    back: text(LENGTHS.back, "The one correct answer."),
    distractors: {
      type: "array", minItems: 3, maxItems: 3, items: text(LENGTHS.distractor, "A plausible but wrong answer."),
      description: "Exactly three wrong answers, different from each other and from the correct answer.",
    },
  },
};

const filled = (value) => typeof value === "string" && value.trim() !== "";

// Harness rule, not the production rule (TD-06 is open). Ignores spacing and a final full stop,
// and ignores capitals only where there is an ordinary word, so "mW" and "MW" stay different.
function optionKey(value) {
  const plain = value.normalize("NFC").trim().replace(/\s+/g, " ").replace(/\.$/, "");
  return /\p{L}{4}/u.test(plain) ? plain.toLowerCase() : plain;
}

const unknownFields = (value, known) => Object.keys(value).filter((key) => !known.includes(key))
  .map((key) => `Unknown field "${key.slice(0, 40)}".`);

// Reasons why one card is refused; empty if it is fine.
function problemsOf(card) {
  if (!isObject(card)) return ["A card must be an object."];
  const problems = unknownFields(card, CARD_FIELDS);
  for (const field of ["front", "back"]) if (!filled(card[field])) problems.push(`"${field}" must be text and not empty.`);
  const options = card.distractors;
  if (!Array.isArray(options) || options.length !== 3) problems.push('"distractors" must hold exactly three wrong answers.');
  else if (!options.every(filled)) problems.push("Every wrong answer must be text and not empty.");
  if (problems.length) return problems;

  problems.push(...cardProblems({ id: "ft1", front: card.front, back: card.back, distractors: options }));
  const keys = options.map(optionKey);
  if (new Set(keys).size < 3) problems.push("Two wrong answers are the same.");
  if (keys.includes(optionKey(card.back))) problems.push("A wrong answer is the same as the correct answer.");
  return problems;
}

const refuse = (...problems) => ({ ok: false, problems });

function envelope(input, fields) {
  if (!isObject(input)) return ["The request must be an object."];
  const problems = unknownFields(input, fields);
  if (!filled(input.topic) || [...input.topic].length > TOPIC_MAX) problems.push(`"topic" must be text of 1 to ${TOPIC_MAX} characters.`);
  if (!Array.isArray(input.cards) || !input.cards.length) problems.push('"cards" must be a list with at least one card.');
  else if (input.cards.length > COUNT.max) problems.push(`"cards" may hold at most ${COUNT.max} cards.`);
  return problems;
}

const tidy = (card) => ({ front: card.front.trim(), back: card.back.trim(), distractors: card.distractors.map((o) => o.trim()) });

// ChatGPT's delivery. Good cards are kept even if others are refused.
function checkDelivery(input) {
  const problems = envelope(input, ["topic", "requestedCount", "cards"]);
  const count = isObject(input) ? input.requestedCount : undefined;
  if (!Number.isInteger(count) || count < COUNT.min || count > COUNT.max) {
    problems.push(`"requestedCount" must be a whole number from ${COUNT.min} to ${COUNT.max}.`);
  } else if (Array.isArray(input.cards) && input.cards.length > count) {
    problems.push(`${input.cards.length} cards were sent, but ${count} were requested.`);
  }
  if (problems.length) return refuse(...problems);

  const cards = [];
  const rejected = [];
  input.cards.forEach((card, i) => {
    const reasons = problemsOf(card);
    if (reasons.length) rejected.push({ position: i + 1, reasons });
    else cards.push(tidy(card));
  });
  if (!cards.length) return refuse("No card passed the checks.", ...rejected.map((r) => `Card ${r.position}: ${r.reasons.join(" ")}`));
  return { ok: true, topic: input.topic.trim(), requestedCount: count, cards, rejected, missing: count - cards.length };
}

// The user's reviewed cards. All of them must pass.
function checkReview(input) {
  const problems = envelope(input, ["topic", "cards"]);
  if (problems.length) return refuse(...problems);
  input.cards.forEach((card, i) => {
    const reasons = problemsOf(card);
    if (reasons.length) problems.push(`Card ${i + 1}: ${reasons.join(" ")}`);
  });
  return problems.length ? refuse(...problems) : { ok: true, topic: input.topic.trim(), cards: input.cards.map(tidy) };
}

module.exports = { COUNT, TOPIC_MAX, CARD_SCHEMA, optionKey, checkDelivery, checkReview };
