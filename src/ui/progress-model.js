// What the Progress dashboard shows (PRG-02, PRG-05 to PRG-07), worked out from the
// workspace. Pure: no page, no clock, and nothing is stored or kept between calls.
// Figures: docs/storage-analytics.md "Analytics" and docs/learning-model.md "Recall".
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { addDays } = node ? require("../core/dates.js") : root.Flashcards.dates;
  const { SAMPLE_IDS } = node ? require("../core/samples.js") : root.Flashcards.samples;
  const { library, arrange } = node ? require("./model.js") : root.Flashcards.model;

  const RANGES = Object.freeze([7, 30, 90]);
  const sum = (list, key) => list.reduce((total, one) => total + one[key], 0);
  const totals = (rows) => ({ sessions: sum(rows, "sessions"), answered: sum(rows, "answered"), correct: sum(rows, "correct") });

  // The range cut into days, or for 90 days into weeks that end today. The oldest week
  // may be shorter.
  function periods(today, range) {
    const size = range > 30 ? 7 : 1;
    const out = [];
    for (let end = 0; end < range; end += size) out.unshift({ first: addDays(today, 1 - Math.min(end + size, range)), last: addDays(today, -end) });
    return out;
  }

  // Newest first. Summaries of a day have no time, so they follow that day's sessions.
  const newest = (a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (b.at - a.at) || a.key.localeCompare(b.key));

  // range: the days that the period figures cover, today included (PRG-07). The figures
  // under `now` and each deck's card counts are as of today and ignore it.
  function progress(workspace, today, range = 30) {
    const from = addDays(today, 1 - range);
    const within = (date) => date >= from && date <= today;

    // Past sessions of every personal deck, deleted ones too (Q-23). The workspace gives
    // each session once, as its own row or inside a daily summary, never both.
    let any = false;
    const history = [];
    const partial = []; // decks with saved data that can't be read
    const damaged = new Set(); // their ids
    for (const { deckId, name, deleted } of workspace.list()) {
      if (SAMPLE_IDS.includes(deckId)) continue; // Q-14
      const { sessions, days } = workspace.history(deckId);
      if (sessions.length || days.length) any = true;
      if (workspace.get(deckId).problems.length) {
        partial.push(name);
        damaged.add(deckId);
      }
      const about = { deckId, deck: name, deleted: deleted !== null };
      for (const one of sessions) {
        if (!within(one.date)) continue;
        history.push({ ...about, key: one.id, date: one.date, at: one.at || 0, mode: one.mode, summary: false, sessions: 1, answered: one.answered, correct: one.correct });
      }
      for (const day of days) {
        if (!within(day.date)) continue;
        history.push({ ...about, key: `${deckId} ${day.date} ${day.mode}`, date: day.date, at: -1, mode: day.mode, summary: true, sessions: day.sessions, answered: day.answered, correct: day.correct });
      }
    }
    history.sort(newest);

    // Decks as they are now. The counts are the ones My Decks shows.
    const { own, unreadable } = library(workspace, today);
    const personal = own.filter((deck) => !SAMPLE_IDS.includes(deck.deckId));
    const decks = arrange(personal.filter((deck) => deck.progress), { sort: "recent" }).map((deck) => {
      const { mastered, learning, due } = deck.progress;
      const fresh = deck.progress.new;
      const rows = history.filter((row) => row.deckId === deck.deckId);
      const total = mastered + learning + fresh;
      return {
        deckId: deck.deckId, name: deck.name, cards: deck.count, mastered, learning, new: fresh, due, total,
        // Nothing of it can be counted, although it may hold cards.
        unreadable: !total && (deck.count > 0 || damaged.has(deck.deckId)),
        answered: sum(rows, "answered"), correct: sum(rows, "correct"),
      };
    });

    // What the current counts can't include. Nothing unreadable may look like zero.
    const left = {
      progress: personal.filter((deck) => !deck.progress).map((deck) => deck.name),
      decks: unreadable.map((deck) => deck.name),
      cards: sum(decks, "cards") - sum(decks, "total"),
      partial,
      newer: workspace.status().state === "read_only", // saved by a newer version of the app
    };
    // Then figures and past sessions may be missing, and a zero may not be one.
    const incomplete = left.newer || left.cards > 0 || [left.progress, left.decks, left.partial].some((list) => list.length > 0);
    const counts = Object.fromEntries(["mastered", "learning", "new", "total", "due"].map((key) => [key, sum(decks, key)]));

    return {
      any, range, from, weekly: range > 30,
      period: totals(history),
      buckets: periods(today, range).map((period) => ({ ...period, ...totals(history.filter((row) => row.date >= period.first && row.date <= period.last)) })),
      history,
      now: incomplete && !counts.total ? null : counts, // null: not available
      decks,
      left,
      incomplete,
      hasDecks: personal.length > 0 || unreadable.length > 0,
    };
  }

  const api = { RANGES, periods, progress };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).progressModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
