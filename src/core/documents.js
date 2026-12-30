// Stored document shapes, merging, validation and approved limits.
// Layout and rules: docs/storage.md. Limits: docs/storage-analytics.md.
//
// A stored document is written once and never changed (D-06). It is a set of facts,
// each under a unique id and never changed afterwards, so merging is a recursive
// union: it gives the same result in any order, any number of times. A replaced
// value is not overwritten; its id is added to `gone`. Pure: nothing is read or
// written here.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const dates = node ? require("./dates.js") : root.Flashcards.dates;
  const scheduler = node ? require("./scheduler.js") : root.Flashcards.scheduler;
  const { MODES } = node ? require("./session.js") : root.Flashcards.session;

  const SCHEMA_VERSION = 1;

  const LIMITS = Object.freeze({
    cardsPerDeck: 200, // [A] Q-24
    contentBytes: 200 * 1024, // [A] Q-24, the merged content of one deck
    decks: 200, // [A] Q-24
    sessions: 200, // [A] Q-24, detailed history rows
    studyDates: 400, // [A] the newest distinct study dates that keep daily rows
    documentBytes: 200 * 1024, // [A] every stored document, checkpoints included
  });
  // Documented platform limits, and the shares of them at which the app reacts.
  // What is stored is estimated from what was read, not reported by the platform.
  const CAPACITY = Object.freeze({
    bytes: 100e6,
    documents: 25000,
    warn: 0.8,
    restrict: 0.9, // no new decks or cards
    reserve: 0.96, // no edits or study either: the rest is for upkeep and deletion
  });
  // [A] Q-37, counted in Unicode code points.
  const LENGTHS = Object.freeze({ name: 80, front: 300, back: 500, distractor: 500, excerpt: 300, report: 300, flag: 300, confidence: 300, id: 64 });
  const NOTES = Object.freeze(["confidence", "excerpt", "flag", "report"]);

  const isObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);
  // Ids are parts of storage paths and object keys.
  const isId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value) && value.length <= LENGTHS.id;
  // An id as the workspace makes them: the running app, and a number that only rises.
  // Null for any other id.
  function madeId(id) {
    const match = /^([0-9a-z]{10})-(0|[1-9a-z][0-9a-z]{0,8})$/.exec(id);
    return match && { app: match[1], number: parseInt(match[2], 36) };
  }
  const byteSize = (doc) => new TextEncoder().encode(JSON.stringify(doc)).length;
  const length = (text) => [...text].length;

  // Objects have no prototype, so ids such as "__proto__" are ordinary keys.
  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (!isObject(value)) return value;
    const out = Object.create(null);
    for (const key of Object.keys(value)) if (value[key] !== undefined) out[key] = copy(value[key]);
    return out;
  }

  // Adds the facts in `source` to `target`, which it changes and returns.
  // null marks a damaged entry; a readable copy of the same entry replaces it.
  function absorb(target, source) {
    for (const key of Object.keys(source)) {
      const mine = target[key];
      const theirs = source[key];
      if (theirs === undefined) continue;
      if (mine === undefined || mine === null) target[key] = copy(theirs);
      else if (isObject(mine) && isObject(theirs)) absorb(mine, theirs);
      else if (theirs !== null && JSON.stringify(theirs) > JSON.stringify(mine)) target[key] = copy(theirs);
    }
    return target;
  }

  // The same text for equal values, whatever the order of their keys.
  function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (!isObject(value)) return JSON.stringify(value);
    return `{${Object.keys(value).filter((key) => value[key] !== undefined).sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }

  // The field collections are read in order of. A checkpoint's generation is higher
  // than that of everything it replaces, so a reader going through the pages meets
  // the checkpoint after any source that disappeared meanwhile.
  const sortKey = (generation, id) => `${String(generation).padStart(6, "0")}~${id}`;
  const generationOf = (doc) => (typeof doc.k === "string" ? Number(doc.k.split("~")[0]) || 0 : 0);

  const emptyDoc = (deckId) => copy({ schemaVersion: SCHEMA_VERSION, deckId });

  // The current values of a replaceable field, as [id, value], oldest id first.
  function live(register) {
    if (!register || !register.set) return [];
    const gone = register.gone || {};
    return Object.keys(register.set).filter((id) => !(id in gone) && register.set[id] !== null).sort()
      .map((id) => [id, register.set[id]]);
  }

  // Drops what can no longer matter: replaced values (their ids stay in `gone`, so
  // that repeated editing does not use up the deck's size limit), and what a deletion
  // had seen, once permanent removal has begun. Until then it may decide a conflict.
  function prune(content) {
    if (Object.values(content.begun || {}).some(Boolean)) for (const record of Object.values(content.deletions || {})) if (record) record.seen = copy({});
    const registers = [content.name];
    for (const card of Object.values(content.cards || {})) registers.push(...Object.values(card));
    for (const register of registers) {
      if (!register || !register.set || !register.gone) continue;
      for (const id of Object.keys(register.gone)) delete register.set[id];
    }
    return content;
  }

  // A copy of a deck's content without its damaged entries.
  function readable(content) {
    const out = copy(content);
    for (const card of Object.values(out.cards || {})) {
      for (const field of [card.add, ...Object.values(card).map((register) => register && register.set)]) {
        for (const id of Object.keys(field || {})) if (field[id] === null) delete field[id];
      }
    }
    return out;
  }

  // "current", "newer" (written by a newer app: read-only) or "invalid".
  function versionOf(doc) {
    if (!isObject(doc) || !Number.isInteger(doc.schemaVersion) || doc.schemaVersion < 1) return "invalid";
    return doc.schemaVersion > SCHEMA_VERSION ? "newer" : "current";
  }

  /* ---------- reading stored documents ---------- */

  const text = (value) => typeof value === "string";
  const filled = (value) => text(value) && value.trim() !== "";
  const list = Array.isArray;

  const VALUE_CHECKS = {
    name: filled,
    text: (v) => isObject(v) && (v.deleted === true || (filled(v.front) && filled(v.back))),
    dist: (v) => isObject(v) && text(v.for) && (v.list === null || (list(v.list) && v.list.length === 3 && v.list.every(text))),
    rev: (v) => v === 1,
  };

  const stateOk = (state) => state === null || (isObject(state) && scheduler.stateProblems(state).length === 0);
  const recordOk = (r) => isObject(r) && text(r.rev) && dates.isDate(r.date) && stateOk(r.state)
    && list(r.prev) && (r.outcome === "reset" || r.outcome === "unrated" || scheduler.RATINGS.includes(r.outcome));
  const startOk = (s) => isObject(s) && MODES.includes(s.mode) && dates.isDate(s.date) && list(s.cards)
    && Number.isFinite(s.at) && (s.options === undefined || isObject(s.options));
  const answerOk = (a) => isObject(a) && dates.isDate(a.date) && typeof a.success === "boolean"
    && text(a.version) && text(a.record) && stateOk(a.before);
  const ratingOk = (r) => isObject(r) && scheduler.RATINGS.includes(r.rating) && text(r.answer);

  // Returns { doc, problems }. Damaged entries are replaced by null and reported;
  // doc is null when nothing in the document can be trusted. The stored original
  // is never rewritten.
  // kind: "content", "progress" or "control" (deletion and workspace marks).
  function sanitize(kind, stored, deckId) {
    if (versionOf(stored) !== "current" || stored.deckId !== deckId) {
      return { doc: null, problems: ["The document header is damaged."] };
    }
    const doc = copy(stored);
    const problems = [];
    const bad = (what) => problems.push(`Damaged: ${what}.`);

    // Keeps the key, so that a damaged entry can be recognised and superseded.
    const entries = (parent, key, ok, what) => {
      const map = parent[key];
      if (map === undefined) return;
      if (!isObject(map)) {
        delete parent[key];
        bad(what);
        return;
      }
      for (const id of Object.keys(map)) {
        if (!ok(map[id])) {
          map[id] = null;
          bad(`${what} ${id}`);
        }
      }
    };
    const register = (parent, key, ok, what) => {
      const value = parent[key];
      if (value === undefined) return;
      if (!isObject(value)) {
        delete parent[key];
        bad(what);
        return;
      }
      if (value.set !== undefined) entries(value, "set", ok, what);
      if (value.gone !== undefined && !isObject(value.gone)) delete value.gone;
    };
    const children = (key, visit) => {
      const map = doc[key];
      if (map === undefined) return;
      if (!isObject(map)) {
        delete doc[key];
        bad(key);
        return;
      }
      for (const id of Object.keys(map)) {
        if (isObject(map[id])) visit(map[id], id);
        else {
          delete map[id];
          bad(`${key} ${id}`);
        }
      }
    };

    if (kind === "content") {
      register(doc, "name", VALUE_CHECKS.name, "deck name");
      entries(doc, "created", dates.isDate, "creation date");
      children("cards", (card, id) => {
        entries(card, "add", (v) => list(v) && v.every(Number.isFinite), `card ${id} order`);
        for (const key of ["text", "dist", "rev"]) register(card, key, VALUE_CHECKS[key], `card ${id} ${key}`);
        for (const key of NOTES) register(card, key, (v) => v !== null && v !== undefined, `card ${id} ${key}`);
      });
    } else if (kind === "control") {
      entries(doc, "deletions", (d) => isObject(d) && dates.isDate(d.date) && isObject(d.seen) && text(d.name), "deletion");
      // A mark names the deletions it belongs to. One that does not is void (Q-44).
      entries(doc, "purged", (m) => isObject(m) && list(m.for) && m.for.length > 0 && m.for.every(isId)
        && (m.history === undefined || m.history === true), "purged");
      for (const key of ["kept", "restored", "begun", "historyRemoved", "workspaces"]) entries(doc, key, (v) => v === 1, key);
    } else {
      children("cards", (records, id) => {
        for (const recordId of Object.keys(records)) {
          if (!recordOk(records[recordId])) {
            records[recordId] = null;
            bad(`progress of card ${id}`);
          }
        }
      });
      children("sessions", (session, id) => {
        if (session.start !== undefined && !startOk(session.start)) {
          delete session.start;
          bad(`session ${id}`);
        }
        entries(session, "pos", (p) => list(p) && p.length === 2 && p.every(Number.isFinite), `session ${id} position`);
        entries(session, "ended", (e) => isObject(e) && (e.how === "completed" || e.how === "ended"), `session ${id} end`);
        for (const [key, ok] of [["answers", answerOk], ["ratings", ratingOk]]) {
          if (session[key] === undefined) continue;
          if (!isObject(session[key])) {
            delete session[key];
            bad(`session ${id} ${key}`);
            continue;
          }
          for (const cardId of Object.keys(session[key])) entries(session[key], cardId, ok, `session ${id} ${key}`);
        }
      });
    }
    return { doc, problems };
  }

  /* ---------- input limits ---------- */

  // Why this text may not be stored in this field. Nothing is ever shortened.
  function lengthProblems(field, value) {
    if (value === undefined || value === null) return [];
    const max = LENGTHS[field];
    const values = typeof value === "object" ? Object.values(value) : [value];
    return values.some((v) => typeof v === "string" && length(v) > max)
      ? [`${field} is longer than ${max} characters.`] : [];
  }

  // What is wrong with a card the caller wants to store.
  function cardProblems(card) {
    if (!isObject(card)) return ["A card is not an object."];
    const problems = [];
    if (!isId(card.id)) problems.push("A card id may hold up to 64 letters, digits, - and _.");
    if (!filled(card.front) || !filled(card.back)) problems.push(`Card ${card.id} needs a question and an answer.`);
    const options = card.distractors;
    if (options !== undefined && !(list(options) && options.length === 3 && options.every(text))) {
      problems.push(`Card ${card.id} must have exactly three distractors or none.`);
    }
    for (const field of ["front", "back", ...NOTES]) problems.push(...lengthProblems(field, card[field]));
    if (list(options)) for (const option of options) problems.push(...lengthProblems("distractor", option));
    return problems;
  }

  const api = {
    SCHEMA_VERSION, LIMITS, CAPACITY, LENGTHS, NOTES, isObject, isId, madeId, byteSize, copy, canonical, sortKey, generationOf, absorb, prune, readable, emptyDoc, live, versionOf, sanitize,
    lengthProblems, cardProblems,
  };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).documents = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
