// What the merged facts mean: cards, deletion, learning state, sessions and history.
// Rules: docs/storage.md "Reconciliation" and docs/learning-model.md "Across devices".
//
// Every function is a pure function of the facts, so two devices holding the same
// facts show the same thing whatever order they arrived in.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const scheduler = node ? require("./scheduler.js") : root.Flashcards.scheduler;
  const D = node ? require("./documents.js") : root.Flashcards.documents;
  const { live } = D;

  const byKey = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const compare = (a, b) => {
    for (let i = 0; i < a.length; i++) {
      const order = byKey(a[i], b[i]);
      if (order) return order;
    }
    return 0;
  };
  // The entries of a map that are readable, as [id, value].
  const entries = (map) => Object.entries(map || {}).filter(([, value]) => value !== null);

  /* ---------- content ---------- */

  const distinct = (values, key) => [...new Map(values.map((pair) => [key(pair[1]), pair])).values()];

  // [A] Question and answer are one unit: concurrent edits to them conflict.
  // Distractors belong to the text they were written for; after a text change they
  // no longer apply. Notes and distractors merge independently of the text.
  function card(cardId, facts) {
    const texts = live(facts.text);
    if (!texts.length) return null; // no readable text
    const textIds = texts.map(([id]) => id);
    const kept = texts.filter(([, value]) => !value.deleted);
    if (!kept.length) return { id: cardId, deleted: true };

    const textChoices = distinct(texts, (v) => JSON.stringify([!!v.deleted, v.front, v.back]));
    const dists = live(facts.dist).filter(([, value]) => textIds.includes(value.for));
    const distChoices = distinct(dists, (v) => JSON.stringify(v.list));

    const [, shown] = kept[0];
    const view = { id: cardId, front: shown.front, back: shown.back };
    let conflict = null;
    if (textChoices.length > 1) {
      conflict = {
        kind: "text",
        choices: textChoices.map(([id, v]) => (v.deleted ? { id, deleted: true } : { id, front: v.front, back: v.back })),
      };
    } else if (distChoices.length > 1) {
      conflict = { kind: "distractors", choices: distChoices.map(([id, v]) => ({ id, distractors: v.list })) };
    } else if (distChoices.length === 1 && distChoices[0][1].list) {
      view.distractors = distChoices[0][1].list.slice();
    }

    const others = {};
    for (const key of D.NOTES) {
      const values = distinct(live(facts[key]), (v) => JSON.stringify(v));
      if (!values.length) continue;
      const [, value] = values[values.length - 1];
      if (value !== false) view[key] = D.copy(value); // false records a removal
      if (values.length > 1) others[key] = D.copy(values.slice(0, -1).map((pair) => pair[1]));
    }

    const added = Object.values(facts.add || {}).filter(Boolean).sort((a, b) => compare(a, b));
    return {
      id: cardId,
      deleted: false,
      order: added[0] || [0, 0],
      card: view,
      conflict,
      otherNotes: others,
      textIds,
      rev: live(facts.rev).map(([id]) => id).join("+"),
      // Changes with every content change and never returns to an earlier value.
      version: [...textIds, ...dists.map(([id]) => id)].join("+"),
    };
  }

  // Ids of the card values that exist now. A deck deletion records them, so that
  // anything it has not seen can be recognised.
  function contentIds(content) {
    const ids = [];
    for (const [cardId, facts] of entries(content.cards)) {
      const view = card(cardId, facts);
      if (!view || view.deleted) continue;
      for (const key of ["text", "dist", ...D.NOTES]) ids.push(...live(facts[key]).map(([id]) => id));
    }
    return ids;
  }

  // Deletion marks are kept apart from the content, so that they outlive it.
  function deletion(content, control) {
    const all = entries(control.deletions).sort((a, b) => byKey(a[0], b[0]));
    const purged = entries(control.purged).length > 0;
    if (!all.length && !purged) return null;
    const name = all.length ? all.at(-1)[1].name : "";
    const date = all.map(([, record]) => record.date).sort().at(-1);
    // A purge is final: its content is gone, so nothing can bring the deck back.
    if (purged) return { date, name, ids: all.map(([id]) => id), unseen: 0, purged: true };
    const active = all.filter(([id]) => !(control.kept || {})[id]);
    if (!active.length) return null;
    const seen = new Set(active.flatMap(([, record]) => Object.keys(record.seen)));
    return { date, name, ids: active.map(([id]) => id), unseen: contentIds(content).filter((id) => !seen.has(id)).length, purged: false };
  }

  function deck(content, control = {}) {
    const names = live(content.name);
    const cards = entries(content.cards).map(([id, facts]) => card(id, facts)).filter((c) => c && !c.deleted);
    cards.sort((a, b) => compare([...a.order, a.id], [...b.order, b.id]));
    const gone = deletion(content, control);
    const name = names.length ? names[names.length - 1][1] : (gone ? gone.name : "");
    return {
      name,
      // Names given apart from each other; the next rename replaces them all.
      otherNames: [...new Set(names.map((pair) => pair[1]))].filter((other) => other !== name),
      created: Object.values(content.created || {}).filter(Boolean).sort()[0],
      cards,
      deletion: gone,
    };
  }

  /* ---------- learning state ---------- */

  const mastered = (state) => (scheduler.cardStatus(state) === "mastered" ? 1 : 0);
  // [A] Same day: sooner due, then lower step, then not mastered.
  const conservative = (states) => states.slice().sort((a, b) => (a && b
    ? compare([a.due, a.step, mastered(a), JSON.stringify(a)], [b.due, b.step, mastered(b), JSON.stringify(b)])
    : (a ? -1 : 1)))[0] ?? null;

  // A record counts unless it comes from an assessment or rating that lost to
  // another one for the same card in the same session.
  function counts(progress, cardId, record) {
    if (!record.session) return true;
    const session = (progress.sessions || {})[record.session];
    if (!session) return true;
    const winner = answer(session, cardId);
    if (winner && winner.id !== record.answer) return false;
    if (!record.ratingId) return true;
    const rated = rating(session, cardId, record.answer);
    return !rated || rated.id === record.ratingId;
  }

  // { state, heads, damaged } for a card under its current learning revision.
  // Heads are the records no later record was built on.
  function learning(progress, cardId, rev) {
    const records = (progress.cards || {})[cardId] || {};
    const usable = entries(records).filter(([, record]) => counts(progress, cardId, record));
    const replaced = new Set();
    const queue = usable.flatMap(([, record]) => record.prev);
    while (queue.length) {
      const id = queue.pop();
      if (replaced.has(id)) continue;
      replaced.add(id);
      if (records[id]) queue.push(...records[id].prev);
    }
    const damaged = Object.keys(records).filter((id) => records[id] === null && !replaced.has(id));
    const heads = usable.filter(([id, record]) => !replaced.has(id) && record.rev === rev)
      .map(([id, record]) => ({ id, ...record }))
      .sort((a, b) => compare([a.date, a.id], [b.date, b.id]));

    // [A] The later date's rating is applied to the earlier state; on one day the
    // more conservative result is kept.
    let state = null;
    const days = [...new Set(heads.map((head) => head.date))];
    days.forEach((date, index) => {
      const group = heads.filter((head) => head.date === date);
      // A reset only clears unreadable progress; it never overrides a readable result.
      const results = group.map((head) => {
        if (index === 0 || !state) return head.state;
        return head.outcome === "reset" ? state : scheduler.schedule(state, head.outcome, head.date);
      });
      state = conservative(results);
    });
    return { state: state && D.copy(state), heads, damaged: heads.length ? [] : damaged };
  }

  /* ---------- sessions ---------- */

  // [A] Q-47. Two devices can assess one card in one session without seeing each
  // other. A wrong answer stands before a correct one, a rated correct answer before
  // an unrated one, and the least favourable rating before the others; then the
  // lowest id. No clock is involved.
  const SEVERITY = Object.freeze({ again: 0, hard: 1, good: 2, easy: 3 });

  // The rating that stands for one answer, or null.
  function rating(session, cardId, answerId) {
    return entries((session.ratings || {})[cardId]).map(([id, value]) => ({ ...value, id }))
      .filter((value) => value.answer === answerId)
      .sort((a, b) => compare([SEVERITY[a.rating], a.id], [SEVERITY[b.rating], b.id]))[0] || null;
  }

  function answer(session, cardId) {
    const found = entries((session.answers || {})[cardId]).map(([id, value]) => ({ ...value, id }));
    if (found.length < 2) return found[0] || null;
    const rank = (a) => {
      const rated = a.rating || rating(session, cardId, a.id)?.rating;
      return [a.success ? 1 : 0, rated ? SEVERITY[rated] : 4, a.id];
    };
    return found.sort((a, b) => compare(rank(a), rank(b)))[0];
  }

  const started = (progress) => {
    const out = Object.create(null);
    for (const [id, session] of entries(progress.sessions)) if (session.start) out[id] = session;
    return out;
  };

  const answered = (session) => Object.keys(session.answers || {}).filter((cardId) => answer(session, cardId)).length;

  // id -> "open", "completed", "ended" or "set_aside".
  // [A] Ending is permanent. Of several unfinished sessions, started without sight of
  // each other, the one with more answered cards is open (then the lowest id). The
  // choice is worked out from the facts and never stored, so devices cannot record
  // contradictory ones, and finishing one session does not close another.
  function sessionStatuses(progress) {
    const statuses = Object.create(null);
    const unfinished = [];
    for (const [id, session] of Object.entries(started(progress))) {
      const ends = entries(session.ended).map(([, value]) => value.how);
      if (ends.length) statuses[id] = ends.includes("completed") ? "completed" : "ended";
      else unfinished.push([-answered(session), id]);
    }
    unfinished.sort(compare).forEach(([, id], index) => { statuses[id] = index ? "set_aside" : "open"; });
    return statuses;
  }

  // Every session that was never ended.
  const unfinished = (progress) => Object.entries(sessionStatuses(progress))
    .filter(([, status]) => status === "open" || status === "set_aside").map(([id]) => id);

  // The deck's unfinished session, or null.
  const activeSession = (progress) => Object.entries(sessionStatuses(progress)).find(([, status]) => status === "open")?.[0] ?? null;

  // The latest move, by move number rather than clock.
  function position(session) {
    const moves = entries(session.pos).sort((a, b) => compare([a[1][0], a[0]], [b[1][0], b[0]]));
    return moves.length ? { move: moves.at(-1)[1][0], index: moves.at(-1)[1][1] } : { move: 0, index: 0 };
  }

  /* ---------- history ---------- */

  // [A] Each assessment counts once. 200 detailed rows, daily rows for older ones
  // within the newest 400 study dates, and totals over everything stored.
  // These are views: nothing stored is removed, so a wrong device date loses nothing.
  // The clock time only orders the rows of one day.
  function history(progress) {
    const statuses = sessionStatuses(progress);
    const rows = [];
    for (const [id, session] of Object.entries(started(progress))) {
      const winners = Object.keys(session.answers || {}).map((cardId) => answer(session, cardId)).filter(Boolean);
      if (!winners.length) continue;
      rows.push({
        id,
        date: session.start.date,
        mode: session.start.mode,
        answered: winners.length,
        correct: winners.filter((a) => a.success).length,
        status: statuses[id],
        at: session.start.at,
      });
    }
    rows.sort((a, b) => compare([b.date, b.at, b.id], [a.date, a.at, a.id]));
    for (const row of rows) delete row.at;

    const dates = new Set([...new Set(rows.map((row) => row.date))].slice(0, D.LIMITS.studyDates));
    const days = new Map();
    for (const row of rows.slice(D.LIMITS.sessions)) {
      if (!dates.has(row.date)) continue;
      const key = `${row.date} ${row.mode}`;
      if (!days.has(key)) days.set(key, { date: row.date, mode: row.mode, sessions: 0, answered: 0, correct: 0 });
      const day = days.get(key);
      day.sessions += 1;
      day.answered += row.answered;
      day.correct += row.correct;
    }
    const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
    return {
      sessions: rows.slice(0, D.LIMITS.sessions),
      days: [...days.values()],
      totals: { sessions: rows.length, answered: sum("answered"), correct: sum("correct") },
    };
  }

  const api = { card, contentIds, deck, learning, answer, rating, sessionStatuses, unfinished, activeSession, position, history, started };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).resolve = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
