// Card content: multiple-choice options and what an edit does to progress.
// Rules: docs/learning-model.md "Multiple choice" and "Card and deck lifecycle".
//
// A card is { id, front, back, distractors? }. Other fields are carried through.
(function (root) {
  "use strict";

  const filled = (value) => typeof value === "string" && value.trim() !== "";

  const sameList = (a, b) => {
    if (!a || !b) return !a && !b;
    return a.length === b.length && a.every((value, i) => value === b[i]);
  };

  // [A] Fisher-Yates. `random` returns a number in [0, 1) and is passed in (D-04).
  function shuffle(list, random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // The four options for one attempt. The caller keeps them for the whole attempt [A].
  // This only checks that the parts exist. Full STU-05 eligibility (no equivalent
  // options) belongs to the distractor work.
  function buildOptions(card, random) {
    const distractors = card && card.distractors;
    if (!card || !filled(card.back) || !Array.isArray(distractors) || distractors.length !== 3 || !distractors.every(filled)) {
      throw new TypeError("A multiple-choice card needs an answer and three distractors.");
    }
    return shuffle([card.back, ...distractors], random);
  }

  // Rule 3 [A]: options that differ only in immaterial capitals, spacing or punctuation
  // count as the same. When in doubt they count as different (TD-06): only a capital
  // that starts an ordinary word of three letters or more is ignored, so "mW" and "MW"
  // or "CO" and "Co" stay apart, and the only punctuation ignored is a final full stop.
  function optionKey(text) {
    return text.normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim()
      .replace(/ ?[.\u3002]+$/, "")
      .replace(/\p{L}+/gu, (word) => (/^\p{Lu}\p{Ll}{2,}$/u.test(word) ? word.toLowerCase() : word));
  }

  // Why a card cannot be asked in multiple choice: { missing: true } without an answer
  // and three wrong ones, { same: [text, text] } for two options that count as the
  // same, or null. Whether an option is also correct in other words needs reading.
  function choiceProblem(card) {
    const distractors = card && card.distractors;
    if (!card || !filled(card.back) || !Array.isArray(distractors) || distractors.length !== 3 || !distractors.every(filled)) {
      return { missing: true };
    }
    const texts = [card.back, ...distractors];
    const keys = texts.map(optionKey);
    for (let i = 1; i < keys.length; i++) {
      const first = keys.indexOf(keys[i]);
      if (first < i) return { same: [texts[first], texts[i]] };
    }
    return null;
  }

  // What the user saw, to detect a later change.
  function snapshot(card) {
    return { front: card.front, back: card.back, distractors: card.distractors ? card.distractors.slice() : undefined };
  }

  function contentChanged(before, after) {
    return before.front !== after.front || before.back !== after.back || !sameList(before.distractors, after.distractors);
  }

  // Question or answer text. Compared exactly: the editor trims input before calling.
  function textChanged(card, changes) {
    return (changes.front !== undefined && changes.front !== card.front)
      || (changes.back !== undefined && changes.back !== card.back);
  }

  // [A] Ask "small correction or meaning changed?" only when both are true.
  function editNeedsKind(card, state, changes) {
    return !!state && textChanged(card, changes);
  }

  function withDistractors(card, distractors) {
    const next = { ...card };
    if (distractors) next.distractors = distractors.slice();
    else delete next.distractors;
    return next;
  }

  // changes: { front?, back?, distractors?, distractorsReviewed? }
  //   distractors: undefined keeps the current ones, null removes them.
  //   distractorsReviewed: the user checked `distractors` against the new text.
  // kind: "cosmetic" or "substantive", required when editNeedsKind() is true.
  // Returns { card, state, clearedDistractors }; the last can be offered for restoring.
  // Past assessments are not touched by any edit.
  function applyEdit(card, state, changes, kind) {
    const rewritten = textChanged(card, changes);
    if (editNeedsKind(card, state, changes) && kind !== "cosmetic" && kind !== "substantive") {
      throw new TypeError('Say whether the edit is "cosmetic" or "substantive".');
    }

    let distractors = changes.distractors === undefined ? card.distractors : changes.distractors;
    // [A] Text changes invalidate distractors. [A] A distractor-only change keeps progress.
    if (rewritten && !changes.distractorsReviewed) distractors = undefined;

    const next = withDistractors(card, distractors);
    if (changes.front !== undefined) next.front = changes.front;
    if (changes.back !== undefined) next.back = changes.back;

    return {
      card: next,
      state: rewritten && kind === "substantive" ? null : state || null,
      clearedDistractors: rewritten && card.distractors && !distractors ? card.distractors.slice() : null,
    };
  }

  // [A] Accepting a regenerated card resets it, whatever changed. Old distractors are
  // invalidated; ones generated with the new text may be supplied.
  function applyRegeneration(card, regenerated) {
    if (!filled(regenerated.front) || !filled(regenerated.back)) {
      throw new TypeError("A regenerated card needs a question and an answer.");
    }
    const next = withDistractors(card, regenerated.distractors);
    next.front = regenerated.front;
    next.back = regenerated.back;
    return { card: next, state: null, clearedDistractors: card.distractors ? card.distractors.slice() : null };
  }

  const api = { shuffle, buildOptions, choiceProblem, snapshot, contentChanged, editNeedsKind, applyEdit, applyRegeneration };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).cards = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
