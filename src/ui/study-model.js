// What the study screens work out: which cards a session takes, where it resumes and
// what it came to. Pure: no page, no clock. Rules: docs/learning-model.md.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { recall } = node ? require("../core/session.js") : root.Flashcards.session;
  const { shuffle } = node ? require("../core/cards.js") : root.Flashcards.cards;

  const MODES = Object.freeze([["classic", "Classic"], ["reverse", "Reverse"], ["choice", "Multiple choice"]]);
  // In the order of the buttons and of the keys 1 to 4 (UI-8). Screen order only: what a
  // rating means is the scheduler's.
  const RATINGS = Object.freeze([["easy", "Easy"], ["good", "Good"], ["hard", "Hard"], ["again", "Again"]]);
  const modeName = (mode) => MODES.find(([key]) => key === mode)[1];

  // PRG-02. A dash, not 0 %, when nothing was answered.
  function percent(correct, answered) {
    const share = recall(correct, answered);
    return share === null ? "–" : `${Math.round(share * 100)}%`;
  }

  // card: as in model.deckView. A card in conflict, or with unreadable progress, is held
  // back; multiple choice also needs three options that differ (STU-05, Rule 3).
  const usable = (card, mode) => card.conflict !== "text" && card.status !== "damaged" && (mode !== "choice" || !card.choice);

  // scope: "all" or "due". In deck order: for counting and checking. A new session asks
  // them in the order of `sequence`.
  const choose = (deck, mode, scope = "all") => deck.cards
    .filter((card) => usable(card, mode) && (scope !== "due" || card.isDue)).map((card) => card.id);

  // STU-07. The order in which a new session asks its cards: every order equally likely.
  // It is chosen once; the session stores it and keeps it, on every device.
  const sequence = (cardIds, random) => shuffle(cardIds, random);

  // session: as workspace.session() gives it. The cards still in it, each with its place
  // in the stored order. An unanswered card that was deleted or can no longer be asked
  // has left; an answered one stays.
  const shown = (session) => session.cards.map((item, index) => ({ ...item, index }))
    .filter((item) => item.answer || !item.unavailable);

  // STU-06. The position is stored when the user moves by hand, not after each answer, so
  // resuming goes on to the first card without an answer from there. Null with no cards.
  function resumeAt(session) {
    const list = shown(session);
    return list.find((item) => item.index >= session.position && !item.answer) || list.at(-1) || null;
  }

  function results(session) {
    const list = shown(session);
    const answers = list.map((item) => item.answer).filter(Boolean);
    return {
      cards: list.length,
      answered: answers.length,
      correct: answers.filter((answer) => answer.success).length,
      skipped: list.length - answers.length,
      unrated: answers.filter((answer) => !answer.rating).length,
      ratings: Object.fromEntries(RATINGS.map(([key]) => [key, answers.filter((answer) => answer.rating === key).length])),
    };
  }

  // Q-31: the cards not recalled, that are still there and can still be asked. A correct
  // choice later rated Again is not one of them.
  function missed(session, deck) {
    const still = new Set(choose(deck, session.mode));
    return session.cards.filter((item) => item.answer && !item.answer.success && still.has(item.cardId)).map((item) => item.cardId);
  }

  const api = { MODES, RATINGS, modeName, percent, usable, choose, sequence, shown, resumeAt, results, missed };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).studyModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
