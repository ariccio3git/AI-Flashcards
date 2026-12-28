// What to check in generated cards before they are kept (AIQ-01, AIQ-03, Rule 3). Pure.
// Everything found here is a hint for the user's review (AIQ-02), never a decision:
// nothing is removed or rewritten.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { choiceProblem } = node ? require("./cards.js") : root.Flashcards.cards;

  // Words that carry no subject matter. English only: in other languages they count as
  // content, so fewer near-duplicates are noticed there.
  const FILLER = new Set(("a an the of in on at to for from by with and or is are was were be been do does did has have had it its "
    + "this that these those there what which who whom whose when where why how name list give state define describe explain "
    + "identify term word called known mean means meaning many much").split(" "));
  // Words that turn a question into a different one.
  const DECISIVE = /^(?:not|no|never|except|without|only|least|most|first|second|third|next|last|\p{N}.*)$/u;

  const words = typeof Intl === "object" && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;
  const split = (text) => (words ? [...words.segment(text)].filter((part) => part.isWordLike).map((part) => part.segment) : text.match(/[\p{L}\p{N}]+/gu) || []);

  const plain = (text) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{S}]+/gu, " ").trim();
  const stem = (word) => (/^[a-z]{4,}s$/.test(word) && !/ss$/.test(word) ? word.slice(0, -1) : word);

  const known = new Map(); // text -> its parts, so that typing in one card stays cheap
  function parts(text) {
    let found = known.get(text);
    if (!found) {
      const key = plain(text);
      const tokens = split(key).map(stem);
      const content = tokens.filter((token) => !FILLER.has(token));
      found = { key, tokens: new Set(content.length ? content : tokens) };
      if (known.size > 2000) known.clear();
      known.set(text, found);
    }
    return found;
  }

  // How alike two questions are: "same" (nothing but punctuation, spacing or capitals
  // differs), "near", or null. Two questions that each have a word of their own and
  // different answers are different ("Capital of France?", "Capital of Spain?").
  function likeness(one, two) {
    const a = parts(one.front);
    const b = parts(two.front);
    if (!a.key || !b.key) return null;
    if (a.key === b.key) return "same";
    const onlyA = [...a.tokens].filter((token) => !b.tokens.has(token));
    const onlyB = [...b.tokens].filter((token) => !a.tokens.has(token));
    const shared = a.tokens.size - onlyA.length;
    const alike = (2 * shared) / (a.tokens.size + b.tokens.size);
    if (parts(one.back).key === parts(two.back).key) return alike >= 0.6 ? "near" : null;
    if ([...onlyA, ...onlyB].some((token) => DECISIVE.test(token))) return null;
    return alike >= 0.75 && (!onlyA.length || !onlyB.length) ? "near" : null;
  }

  // Letters, digits and symbols only: line breaks, hyphenation and quotation marks
  // change when text is copied out of a document.
  const bare = (text) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{S}]+/gu, "");
  const sources = new Map();
  function isInMaterial(excerpt, material) {
    const wanted = bare(excerpt);
    if (!wanted) return false;
    if (!sources.has(material)) {
      sources.clear(); // one material at a time
      sources.set(material, bare(material));
    }
    return sources.get(material).includes(wanted);
  }

  const VAGUE = /\b(?:(?:according to|in|from|based on|mentioned in|described in) (?:the|this) (?:text|passage|material|document|article|notes|chapter|excerpt|study guide)|the (?:above|following)|(?:shown|listed|mentioned|described) (?:above|below|here)|this (?:figure|table|diagram|example))\b/i;
  const CATCH_ALL = /^\W*(?:(?:all|none|both|any) of (?:the )?(?:above|these|those|them)|both [a-d] and [a-d])\W*$/i;
  const LINK = /\b(?:https?:\/\/|www\.)\S+/i;
  const size = (text) => [...text.trim()].length;

  // What to say about each card, in the order of `cards`: lists of { kind, text }.
  // cards: { front, back, distractors, excerpt, unclear }; excerpt null: none was given.
  // material: the user's text, or null for a topic. existing: cards of the deck that
  // the new ones would join.
  function hints(cards, { material = null, existing = [] } = {}) {
    return cards.map((card, i) => {
      const found = [];
      const add = (kind, text) => found.push({ kind, text });
      if (!card.front.trim() || !card.back.trim()) return found;

      for (let j = 0; j < cards.length; j++) {
        const alike = j !== i && likeness(card, cards[j]);
        if (alike) { add("duplicate", `${alike === "same" ? "Asks the same as" : "Very similar to"} card ${j + 1}.`); break; }
      }
      const old = existing.find((other) => likeness(card, other));
      if (old) add("duplicate", `Already in this deck, or very similar: “${old.front}”`);

      if (card.unclear) add("unclear", `Possibly ambiguous: ${card.unclear}`);
      if (VAGUE.test(card.front)) add("unclear", "The question refers to something that the card doesn't show.");
      const answer = parts(card.back).key;
      if (answer.length > 2 && ` ${parts(card.front).key} `.includes(` ${answer} `)) add("giveaway", "The question contains its own answer.");

      const options = card.distractors;
      if (options && !choiceProblem(card)) {
        if (options.some((option) => CATCH_ALL.test(option))) add("options", "“All of the above” and similar options don't work here, because the order is shuffled.");
        const longest = Math.max(...options.map(size));
        const shortest = Math.min(...options.map(size));
        const length = size(card.back);
        if (length >= 25 && length > longest * 2) add("options", "The right answer is much longer than the wrong ones, which gives it away.");
        else if (shortest >= 25 && shortest > length * 2) add("options", "The right answer is much shorter than the wrong ones, which gives it away.");
      }

      if (material !== null) {
        if (!card.excerpt) add("source", "No supporting passage was given. Check this card against your material.");
        else if (!isInMaterial(card.excerpt, material)) add("source", "The supporting passage isn't in your material. Check this card.");
      }
      const link = [card.front, card.back, ...(options || [])].join("\n").match(LINK);
      if (link && !(material && isInMaterial(link[0], material))) add("link", "Contains a link that nobody has checked.");
      return found;
    });
  }

  const api = { likeness, isInMaterial, hints };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).quality = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
