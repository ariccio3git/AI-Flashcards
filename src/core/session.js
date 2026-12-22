// Assessments within one study session: validation, once-only recording, the later
// multiple-choice rating, and recall. Rules: docs/learning-model.md.
//
// Nothing passed in is modified. A refused call returns the same session and state.
// A skipped card is one that is never recorded.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const dates = node ? require("./dates.js") : root.Flashcards.dates;
  const scheduler = node ? require("./scheduler.js") : root.Flashcards.scheduler;
  const cards = node ? require("./cards.js") : root.Flashcards.cards;

  const MODES = Object.freeze(["classic", "reverse", "choice"]);
  const STATE_KEYS = ["step", "due", "last", "lapse", "from", "good"];
  const filled = (value) => typeof value === "string" && value !== "";
  const sameState = (a, b) => (a && b ? STATE_KEYS.every((key) => a[key] === b[key]) : !a && !b);
  const answerFor = (session, cardId) => (Object.hasOwn(session.answers, cardId) ? session.answers[cardId] : null);

  // [A] A session belongs to the date it started.
  function createSession({ id, mode, date }) {
    if (!filled(id)) throw new TypeError("A session needs an id.");
    if (!MODES.includes(mode)) throw new TypeError(`Unknown mode: ${mode}`);
    if (!dates.isDate(date)) throw new TypeError(`Not a calendar date: ${date}`);
    return { id, mode, date, answers: {} };
  }

  // event: { sessionId, cardId, date, rating } in classic and reverse,
  //        { sessionId, cardId, date, options, selected } in multiple choice.
  function eventProblems(session, card, state, event) {
    if (!event || typeof event !== "object") return ["No assessment."];
    const problems = [];
    if (event.sessionId !== session.id) problems.push("The assessment belongs to another session.");
    if (!card || !filled(card.id) || event.cardId !== card.id) problems.push("The assessment does not match the card.");
    if (!dates.isDate(event.date)) problems.push("date must be a date.");
    problems.push(...scheduler.stateProblems(state));

    if (session.mode === "choice") {
      if (event.rating !== undefined) problems.push("A multiple-choice answer is rated after it is recorded.");
      const options = event.options;
      if (!card || !Array.isArray(card.distractors) || !Array.isArray(options)
        || JSON.stringify([...options].sort()) !== JSON.stringify([card.back, ...card.distractors].sort())
        || options.length !== 4 || options.filter((option) => option === card.back).length !== 1) {
        problems.push("options must be the card's answer and its three distractors.");
      }
      if (!Number.isInteger(event.selected) || event.selected < 0 || event.selected > 3) {
        problems.push("selected must be 0 to 3.");
      }
    } else {
      if (!scheduler.RATINGS.includes(event.rating)) problems.push("rating must be again, hard, good or easy.");
      if (event.selected !== undefined || event.options !== undefined) problems.push("Options belong to multiple choice.");
    }
    return problems;
  }

  // Returns { status: "recorded" | "duplicate" | "rejected", session, state, problems }.
  function recordAssessment(session, card, state, event) {
    const refused = (status, problems) => ({ status, session, state, problems });
    // [A] The first assessment is final; [A] (session id, card id) identifies it.
    // Checked first, so a repeat is a duplicate even if the card has since changed.
    if (event && event.sessionId === session.id && answerFor(session, event.cardId)) return refused("duplicate", []);
    const problems = eventProblems(session, card, state, event);
    if (problems.length) return refused("rejected", problems);

    let rating = event.rating;
    let success;
    let outcome = rating;
    if (session.mode === "choice") {
      success = event.options[event.selected] === card.back; // [A] the choice decides recall
      rating = success ? null : "again"; // [A] a wrong answer forces Again
      outcome = success ? "unrated" : "again";
    } else {
      success = rating !== "again"; // [A] Hard, Good and Easy are successes
    }

    const after = scheduler.schedule(state, outcome, event.date);
    const answer = {
      date: event.date,
      rating,
      success,
      selected: session.mode === "choice" ? event.selected : null,
      options: session.mode === "choice" ? event.options.slice() : null,
      card: cards.snapshot(card),
      before: state ? { ...state } : null,
      after,
      closed: false, // set by noteCardChange; a plain field, so it can be saved
    };
    return {
      status: "recorded",
      session: { ...session, answers: { ...session.answers, [card.id]: answer } },
      state: after,
      problems: [],
    };
  }

  // Call when a card is edited, regenerated or deleted, with the card as it was just
  // before and just after (undefined if deleted). [A] A content change closes a pending
  // rating for the rest of the session, even if the content is later restored.
  // Returns a new session, or the same one if there is nothing to close.
  function noteCardChange(session, before, after) {
    const answer = before && answerFor(session, before.id);
    if (!answer || answer.rating || answer.closed) return session;
    if (after && !cards.contentChanged(before, after)) return session;
    return { ...session, answers: { ...session.answers, [before.id]: { ...answer, closed: true } } };
  }

  // Why a rating cannot be added to this card's answer, or null if it can.
  function ratingProblem(session, card, state) {
    const answer = card && answerFor(session, card.id);
    if (!answer) return "There is no answer to rate.";
    if (session.mode !== "choice" || !answer.success) return "Only a correct multiple-choice answer can be rated.";
    if (answer.rating) return "The first rating is final.";
    // [A] 2026-12-22: no rating once the card has changed. The comparison also catches
    // a card that differs now although noteCardChange was not called.
    if (answer.closed || cards.contentChanged(answer.card, card)) return "This card changed after it was answered.";
    if (!sameState(answer.after, state)) return "This card's progress changed after it was answered.";
    return null;
  }

  // The one optional rating. It is applied to the state from before the answer, on the
  // answer's date, so the card is scheduled as if answered and rated in one step.
  // Returns { status: "rated" | "rejected", session, state, problems }.
  function rateAnswer(session, card, state, rating) {
    const problem = scheduler.RATINGS.includes(rating) ? ratingProblem(session, card, state) : "rating must be again, hard, good or easy.";
    if (problem) return { status: "rejected", session, state, problems: [problem] };
    const answer = answerFor(session, card.id);
    const after = scheduler.schedule(answer.before, rating, answer.date);
    return {
      status: "rated",
      // `success` stays: [A] Q-20, a correct choice rated Again still counts for recall.
      session: { ...session, answers: { ...session.answers, [card.id]: { ...answer, rating, after } } },
      state: after,
      problems: [],
    };
  }

  function sessionCounts(session) {
    const answers = Object.values(session.answers);
    return { answered: answers.length, correct: answers.filter((answer) => answer.success).length };
  }

  // successes ÷ assessments; null (shown as a dash) when there are none.
  // For several sessions, sum the counts first. Never average percentages.
  function recall(correct, answered) {
    if (!Number.isInteger(answered) || !Number.isInteger(correct) || correct < 0 || correct > answered) {
      throw new TypeError("Invalid recall counts.");
    }
    return answered === 0 ? null : correct / answered;
  }

  const api = { MODES, createSession, recordAssessment, noteCardChange, ratingProblem, rateAnswer, sessionCounts, recall };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).session = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
