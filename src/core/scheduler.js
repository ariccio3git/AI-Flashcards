// Spaced repetition and mastery (PRG-03, PRG-04). Rules: docs/learning-model.md.
// [A] = approved by the product owner.
//
// A card state is null for a card never assessed, otherwise
// { step, due, last, lapse?, from?, good? } [A].
(function (root) {
  "use strict";

  const dates = typeof module !== "undefined" && module.exports ? require("./dates.js") : root.Flashcards.dates;

  const LADDER = Object.freeze([1, 3, 7, 14, 30, 60]); // [A] days, for steps 0 to 5
  const TOP = LADDER.length - 1;
  const RATINGS = Object.freeze(["again", "hard", "good", "easy"]);
  const STEPS_UP = { hard: 0, good: 1, easy: 2 };

  // Returns what is wrong with a card state; an empty list means it is usable.
  function stateProblems(state) {
    if (state === null || state === undefined) return [];
    if (typeof state !== "object" || Array.isArray(state)) return ["Card state is not an object."];
    const problems = [];
    if (!Number.isInteger(state.step) || state.step < 0 || state.step > TOP) problems.push("step must be 0 to 5.");
    for (const key of ["due", "last"]) {
      if (!dates.isDate(state[key])) problems.push(`${key} must be a date.`);
    }
    for (const key of ["lapse", "from", "good"]) {
      if (state[key] !== undefined && !dates.isDate(state[key])) problems.push(`${key} must be a date.`);
    }
    if ((state.from === undefined) !== (state.good === undefined)) problems.push("from and good go together.");
    return problems;
  }

  // A damaged state is refused rather than replaced with a default.
  function checkState(state) {
    const problems = stateProblems(state);
    if (problems.length) throw new TypeError("Invalid card state: " + problems.join(" "));
  }

  // [A] Time never runs backwards for a card.
  function effectiveDate(state, today) {
    if (!dates.isDate(today)) throw new TypeError(`Not a calendar date: ${today}`);
    return state && state.last > today ? state.last : today;
  }

  // outcome: a rating, or "unrated" for a correct multiple-choice answer with no rating.
  // Returns a new state; the one passed in is not changed.
  function schedule(state, outcome, today) {
    checkState(state);
    const unrated = outcome === "unrated";
    if (!unrated && !RATINGS.includes(outcome)) throw new TypeError(`Unknown outcome: ${outcome}`);
    const rating = unrated ? "hard" : outcome; // [A] Q-19: unrated schedules as Hard
    const day = effectiveDate(state, today);

    let step;
    let due;
    if (rating === "again") {
      step = 0;
      due = day; // [A] due the same day
    } else if (!state) {
      step = rating === "easy" ? 1 : 0; // rule 1, new card
      due = dates.addDays(day, LADDER[step]);
    } else if (state.lapse === day) {
      step = 0; // rule 2, assessed Again earlier today
      due = dates.addDays(day, LADDER[0]);
    } else if (state.due > day) {
      step = state.step; // rule 3, early: schedule unchanged
      due = state.due;
    } else {
      step = Math.min(TOP, state.step + STEPS_UP[rating]); // rule 4, due or overdue
      due = dates.addDays(day, LADDER[step]); // counted from today: no overdue bonus
    }

    const next = { step, due, last: day };
    const lapse = rating === "again" ? day : state && state.lapse;
    if (lapse) next.lapse = lapse;

    // Mastery. [A] Q-19: an unrated answer leaves it untouched.
    if (unrated) {
      if (state && state.from) Object.assign(next, { from: state.from, good: state.good });
    } else if (rating === "good" || rating === "easy") {
      next.from = (state && state.from) || day;
      next.good = day;
    }
    return next;
  }

  // [A] derived states; [A] mastery needs Good or Easy on two different days.
  function cardStatus(state) {
    checkState(state);
    if (!state) return "new";
    return state.from && state.good > state.from ? "mastered" : "learning";
  }

  // [A] New cards are not "due".
  function isDue(state, today) {
    checkState(state);
    const day = effectiveDate(state, today);
    return !!state && state.due <= day;
  }

  const api = { LADDER, RATINGS, stateProblems, schedule, cardStatus, isDue };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).scheduler = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
