// What the deck screens show, worked out from the workspace. Pure: no page, no clock.
// Screens: docs/design.md "Pages and workflows" and "Deleted decks".
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("../core/documents.js") : root.Flashcards.documents;
  const scheduler = node ? require("../core/scheduler.js") : root.Flashcards.scheduler;
  const { choiceProblem } = node ? require("../core/cards.js") : root.Flashcards.cards;

  // Decks whose cards can be read. The other statuses: docs/storage.md "Loading and recovery".
  const READABLE = ["ready", "progress_missing", "progress_damaged", "newer_version"];
  const SORTS = Object.freeze([["recent", "Recently studied"], ["due", "Most due"], ["name", "Name"], ["cards", "Most cards"]]);

  // A card's learning state for the screen. Damaged progress is not shown as "new".
  function cardView(card, today) {
    const { id, front, back, distractors = null, confidence, excerpt, version, conflict, state, progressDamaged } = card;
    return {
      id, front, back, distractors, version,
      confidence: ["high", "medium", "low"].includes(confidence) ? confidence : null, // AIQ-06
      excerpt: typeof excerpt === "string" ? excerpt : null, // AIQ-03
      conflict: conflict ? conflict.kind : null,
      status: progressDamaged ? "damaged" : scheduler.cardStatus(state),
      due: state && !progressDamaged ? state.due : null,
      isDue: !progressDamaged && scheduler.isDue(state, today),
      choice: choiceProblem(card), // why multiple choice leaves it out, or null
    };
  }

  // One personal deck, or null if it is not there or its cards cannot be shown.
  function deckView(workspace, deckId, today) {
    const deck = workspace.get(deckId);
    if (!deck || !READABLE.includes(deck.status)) return null;
    const cards = deck.cards.map((card) => cardView(card, today));
    const count = (status) => cards.filter((card) => card.status === status).length;
    const known = deck.status !== "progress_missing" && deck.status !== "progress_damaged";
    const history = workspace.history(deckId);
    return {
      deckId, name: deck.name, status: deck.status, created: deck.created || "", cards,
      imports: deck.imports, // where it came from, latest first
      conflicts: cards.filter((card) => card.conflict).length,
      undecided: cards.filter((card) => card.conflict).map((card) => ({ id: card.id, kind: card.conflict })), // Q-51
      // null when progress cannot be read: nothing may look like zero progress.
      progress: known ? {
        mastered: count("mastered"), learning: count("learning"), new: count("new"),
        due: cards.filter((card) => card.isDue).length,
        next: cards.map((card) => card.due).filter(Boolean).sort()[0] || null,
        last: history.sessions[0]?.date || null,
      } : null,
      totals: history.totals, // every recorded assessment of the deck (PRG-02)
    };
  }

  // The versions of a card in conflict (Q-51), each with everything a user can edit, and
  // which of it differs. card: as workspace.get() gives it.
  //   { versions: [{ id, deleted, front, back, distractors, startsAgain }], differ, same }
  // differ and same name the parts; both are empty if only one version still has a text.
  const PARTS = [["front", "question"], ["back", "answer"], ["distractors", "wrong answers"]];
  function versionsOf({ front, back, conflict }) {
    const versions = conflict.choices.map((choice) => ({ deleted: false, startsAgain: false, ...(choice.deleted ? {} : { front, back, distractors: null }), ...choice }));
    const texts = versions.filter((version) => !version.deleted);
    const differs = (key) => new Set(texts.map((version) => JSON.stringify(version[key]))).size > 1;
    const named = (wanted) => (texts.length < 2 ? [] : PARTS.filter(([key]) => differs(key) === wanted).map(([, name]) => name));
    return { versions, differ: named(true), same: named(false) };
  }

  // Everything My Decks lists, without the cards.
  function library(workspace, today) {
    const own = [];
    const deleted = [];
    const unreadable = [];
    for (const { deckId, name, status, deleted: date, unseen } of workspace.list()) {
      if (status === "purged") continue;
      if (date !== null) deleted.push({ deckId, name, status, date, unseen, count: workspace.get(deckId).cards.length });
      else if (READABLE.includes(status)) {
        const { cards, ...deck } = deckView(workspace, deckId, today);
        own.push({ ...deck, count: cards.length });
      } else unreadable.push({ deckId, name, status });
    }
    deleted.sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? 1 : -1));
    return { own, deleted, unreadable };
  }

  const searchable = (text) => text.normalize("NFC").toLowerCase();

  // DCK-05. Decks without the figure asked for, such as samples, keep their order.
  function arrange(decks, { search = "", sort = "recent" } = {}) {
    const wanted = searchable(search.trim());
    const by = {
      name: (a, b) => a.name.localeCompare(b.name),
      cards: (a, b) => b.count - a.count,
      due: (a, b) => (b.progress?.due || 0) - (a.progress?.due || 0),
      recent: (a, b) => (b.progress?.last || b.created || "").localeCompare(a.progress?.last || a.created || ""),
    }[sort];
    return decks.filter((deck) => searchable(deck.name).includes(wanted)).sort(by);
  }

  /* ---------- what the user typed ---------- */

  const length = (text) => [...text].length;
  // The editor refuses only text that is plainly identical. Options that merely count
  // as the same (Rule 3, cards.choiceProblem) are saved and left out of multiple choice.
  const same = (a, b) => a.normalize("NFC").replace(/\s+/g, " ") === b.normalize("NFC").replace(/\s+/g, " ");

  function nameProblem(name) {
    if (!name) return "Enter a name for the deck.";
    if (length(name) > D.LENGTHS.name) return `The name has ${length(name)} characters. Up to ${D.LENGTHS.name} fit.`;
    return null;
  }

  // draft: { front, back, options: three texts }, trimmed. Returns the first problem as
  // { field, text }, or null. Nothing is ever shortened (Q-37).
  function cardProblem({ front, back, options }) {
    if (!front) return { field: "front", text: "Enter the question." };
    if (!back) return { field: "back", text: "Enter the answer." };
    const fields = [["front", "The question", front, D.LENGTHS.front], ["back", "The answer", back, D.LENGTHS.back],
      ...options.map((option, i) => [`option-${i}`, `Wrong answer ${i + 1}`, option, D.LENGTHS.distractor])];
    for (const [field, label, text, max] of fields) {
      if (length(text) > max) return { field, text: `${label} has ${length(text)} characters. Up to ${max} fit.` };
    }
    if (!options.some(Boolean)) return null;
    const missing = options.findIndex((option) => !option);
    if (missing >= 0) return { field: `option-${missing}`, text: "Enter all three wrong answers, or leave all three empty." };
    const repeated = options.findIndex((option, i) => same(option, back) || options.slice(0, i).some((other) => same(option, other)));
    if (repeated >= 0) return { field: `option-${repeated}`, text: "Each wrong answer must differ from the answer and from the others." };
    return null;
  }

  /* ---------- refusals ---------- */

  const REFUSALS = {
    limit_cards: `A deck holds up to ${D.LIMITS.cardsPerDeck} cards.`,
    limit_size: "This deck is full: its text takes up all the space a deck can use. Shorten or delete some cards, or start another deck.",
    limit_decks: `You can have up to ${D.LIMITS.decks} decks. Delete one to add another.`,
    storage_restricted: "Your storage is almost full, so no decks or cards can be added.",
    storage_reserved: "Your storage is full, so nothing can be changed.",
    not_ready: "Your workspace can't be reached right now. Nothing was changed.",
    read_only: "A newer version of the app has saved data here, so this version can't change anything.",
    conflict: "This card was changed differently on two devices, so it can't be edited until you choose the version to keep.",
    unknown_choice: "This version isn't there any more. Close this and look at the card again.",
    unknown_card: "This card was deleted, perhaps on another device.",
    unknown_deck: "This deck isn't there any more.",
    interrupted: "It isn't certain yet whether this worked. Check again when you are connected.",
    deletion_conflict: "The deck was changed after it was deleted. Look at it again, then decide.",
    no_usable_cards: "None of these cards can be studied in this way.",
    session_open: "A session of this deck was started meanwhile. Close this and look again.",
  };
  const HIDDEN = ["deleted", "restoring", "purge_pending", "unresolved", "deletion_damaged", "purged"];

  // Why the workspace refused a change, in words for the user.
  function refusal({ code, problems = [] }) {
    if (REFUSALS[code]) return REFUSALS[code];
    if (HIDDEN.includes(code)) return "This deck was deleted or restored on another device. Nothing was changed.";
    return `This change isn't possible. ${problems.join(" ")}`.trim();
  }

  const api = { SORTS, deckView, versionsOf, library, arrange, nameProblem, cardProblem, refusal };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).model = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
