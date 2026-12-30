// The file of exported decks: its format, and the check of a file before anything of it
// is used (DCK-04, PLT-11). Rules: docs/import-export.md "The file" and "Check".
//
// A file holds the stored facts of whole decks with their permanent ids. It may come from
// anyone, so only what is listed here gets through: known fields, safe ids, texts within
// the limits, and facts that belong together. One problem refuses the whole file.
// Pure: nothing is read or written here.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const dates = node ? require("./dates.js") : root.Flashcards.dates;
  const scheduler = node ? require("./scheduler.js") : root.Flashcards.scheduler;
  const { choiceProblem } = node ? require("./cards.js") : root.Flashcards.cards;
  const { MODES } = node ? require("./session.js") : root.Flashcards.session;
  const D = node ? require("./documents.js") : root.Flashcards.documents;
  const R = node ? require("./resolve.js") : root.Flashcards.resolve;
  const A = node ? require("./archive.js") : root.Flashcards.archive;
  const { sha256 } = node ? require("./sha256.js") : root.Flashcards.sha256;
  const { SAMPLE_IDS } = node ? require("./samples.js") : root.Flashcards.samples;
  const { isObject, isId, canonical, copy } = D;

  const FORMAT = "ai-flashcards";
  const FORMAT_VERSION = 1; // any change of the format raises it
  const UNSAVED_FORMAT = "ai-flashcards-unsaved"; // the export of unsaved work, workspace.js
  const KINDS = ["control", "content", "progress"];

  const LIMITS = Object.freeze({
    fileBytes: 30 * 1024 * 1024, // [P]
    unpacked: 64 * 1024 * 1024, // [P] characters of progress in the whole file, once unpacked
    partBytes: D.LIMITS.documentBytes,
    // [P] Of one card in one session. More than one comes only from devices that did not
    // see each other; thousands would take minutes to settle.
    rivals: 20,
    depth: 30, // of lists and objects in each other. An export needs about 12
    problems: 20, // named in one answer
  });

  /* ---------- single values ---------- */

  const { hasOwn } = Object;
  const text = (value, max) => typeof value === "string" && value.length <= 2 * max && [...value].length <= max
    && !/\p{Surrogate}/u.test(value); // half a character: storage may change it
  const filled = (value, max) => text(value, max) && value.trim() !== "";
  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  const moment = Number.isSafeInteger; // a device's clock, right or wrong; it only orders
  const one = (value) => value === 1;
  const list = Array.isArray;
  const ids = (value) => list(value) && value.every(isId) && new Set(value).size === value.length;
  // Versions and revisions: ids joined with "+", or none.
  const joined = (value) => value === "" || (typeof value === "string" && ids(value.split("+")));
  // Later dates would leave the calendar once a card is scheduled again, and the deck
  // could then not be shown any more.
  const day = (value) => dates.isDate(value) && value < "9000-01-01";
  const instant = (value) => typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString() === value;

  // Whether nothing is nested deeper than `left`. Asked first: turning deeply nested values
  // back into text takes a browser minutes.
  const shallow = (value, left) => typeof value !== "object" || value === null || (left > 0 && Object.values(value).every((inner) => shallow(inner, left - 1)));

  // Exactly these fields, each as it should be.
  const shape = (needed, optional = {}) => (value) => isObject(value)
    && Object.keys(needed).every((key) => hasOwn(value, key))
    && Object.keys(value).every((key) => (hasOwn(needed, key) ? needed[key](value[key]) : hasOwn(optional, key) && optional[key](value[key])));

  const schedule = shape({ step: count, due: day, last: day }, { lapse: day, from: day, good: day });
  // The order of the dates holds for every schedule the app can make.
  const state = (value) => value === null || (schedule(value) && scheduler.stateProblems(value).length === 0
    && value.due >= value.last && (value.lapse || "") <= value.last && (value.from || "") <= (value.good || "") && (value.good || "") <= value.last);
  const rating = (value) => scheduler.RATINGS.includes(value);

  const content = { deleted: shape({ deleted: (v) => v === true }), text: shape({ front: (v) => filled(v, D.LENGTHS.front), back: (v) => filled(v, D.LENGTHS.back) }) };
  const wrongAnswers = (value) => list(value) && value.length === 3 && value.every((v) => text(v, D.LENGTHS.distractor));

  const startFields = shape({ mode: (v) => MODES.includes(v), scope: isId, date: day, at: moment, cards: (v) => ids(v) && v.length > 0 }, { options: isObject });
  // In multiple choice every card has its order of the four options, and only there.
  const start = (value) => startFields(value) && (value.mode !== "choice" ? value.options === undefined
    : value.options !== undefined && Object.keys(value.options).length === value.cards.length
      && value.cards.every((id) => hasOwn(value.options, id) && typeof value.options[id] === "string" && [...value.options[id]].sort().join("") === "0123"));

  /* ---------- stored facts ---------- */

  // What a deck may hold. A function checks one fact, which never changes once stored.
  const each = (spec, key = isId) => ({ each: spec, key });
  const register = (check) => ({ fields: { set: each(check), gone: each(one) } });
  const note = (name) => register((v) => v === false || text(v, D.LENGTHS[name])); // false: removed
  const SPEC = {
    content: { fields: {
      name: register((v) => filled(v, D.LENGTHS.name)),
      created: each(day),
      createdWith: (v) => text(v, 64),
      recoveredFrom: isId,
      cards: each({ fields: {
        add: each((v) => list(v) && v.length === 2 && moment(v[0]) && count(v[1])),
        text: register((v) => content.deleted(v) || content.text(v)),
        dist: register(shape({ list: (v) => v === null || wrongAnswers(v), for: isId })),
        rev: register(one),
        ...Object.fromEntries(D.NOTES.map((name) => [name, note(name)])),
      } }),
    } },
    progress: { fields: {
      cards: each(each(shape({ rev: joined, date: day, state, prev: ids, outcome: (v) => rating(v) || v === "unrated" || v === "reset" },
        { session: isId, answer: isId, ratingId: isId }))),
      sessions: each({ fields: {
        start,
        pos: each((v) => list(v) && v.length === 2 && v.every(count)),
        ended: each(shape({ how: (v) => v === "completed" || v === "ended" })),
        answers: each(each(shape({
          date: day, success: (v) => typeof v === "boolean", rating: (v) => v === null || rating(v),
          selected: (v) => v === null || (count(v) && v < 4), version: joined, record: isId, before: state,
        }))),
        ratings: each(each(shape({ rating, answer: isId }))),
      } }),
    } },
    // Not the marks of a permanent deletion: added to a deck that is here, they would
    // remove it for good.
    control: { fields: {
      deletions: each(shape({
        date: day, name: (v) => text(v, D.LENGTHS.name),
        // Also names of damaged documents: "<deck>~<id>".
        seen: (v) => isObject(v) && Object.entries(v).every(([id, seen]) => /^[A-Za-z0-9_~-]{1,140}$/.test(id) && seen === 1),
      })),
      kept: each(one),
      restored: each(one),
    } },
  };

  // Calls bad(place, reason) for whatever is not as `spec` says. Goes no deeper than that.
  function walk(value, spec, place, bad) {
    if (typeof spec === "function") {
      if (!spec(value)) bad(place, "is not valid");
    } else if (!isObject(value)) bad(place, "is not valid");
    else {
      for (const key of Object.keys(value)) {
        if (spec.each ? !spec.key(key) : !hasOwn(spec.fields, key)) bad(place, spec.each ? "has an unsafe id" : "has an unknown field");
        else walk(value[key], spec.each || spec.fields[key], [...place, key], bad);
      }
    }
  }

  // Whether both hold the same fact with different values. Facts never change, so then
  // one of them was altered. Damaged facts (null) say nothing.
  function clash(mine, theirs, spec) {
    if (mine === undefined || mine === null || theirs === undefined || theirs === null) return false;
    if (typeof spec === "function") return canonical(mine) !== canonical(theirs);
    return Object.keys(theirs).some((key) => {
      const inner = spec.each || (hasOwn(spec.fields, key) && spec.fields[key]);
      return inner && clash(mine[key], theirs[key], inner);
    });
  }

  /* ---------- whole decks ---------- */

  const emptyDeck = (deckId) => Object.fromEntries(KINDS.map((kind) => [kind, D.emptyDoc(deckId)]));
  const factsOf = ({ schemaVersion, deckId, k, ...facts }) => facts;
  const size = (map) => Object.keys(map || {}).length;
  const known = (register, id) => !!register && (id in (register.set || {}) || id in (register.gone || {}));

  // What the app shows of a deck, for the counts, the preview and the user's comparison.
  function figures(deck) {
    const { cards } = R.deck(deck.content, deck.control);
    const { sessions, answered, correct } = R.history(deck.progress).totals;
    return { cards: cards.length, withOptions: cards.filter((c) => !choiceProblem(c.card)).length, sessions, answers: answered, correct };
  }

  // Whether some result was built on one that was built on it. The app would show none.
  function circular(records) {
    const left = new Map(Object.entries(records).map(([id, record]) => [id, record.prev.filter((prev) => prev in records).length]));
    const next = new Map();
    for (const [id, record] of Object.entries(records)) {
      for (const prev of record.prev) (next.get(prev) || next.set(prev, []).get(prev)).push(id);
    }
    const free = [...left].filter(([, waits]) => !waits).map(([id]) => id);
    let done = 0;
    for (; free.length; done += 1) {
      for (const id of next.get(free.pop()) || []) {
        left.set(id, left.get(id) - 1);
        if (!left.get(id)) free.push(id);
      }
    }
    return done < left.size;
  }

  // The rules of scheduling as released with the first beta (2026-12-29). Frozen: results
  // stored under them have to pass for good, whatever becomes of scheduler.js, so this is
  // a copy and not a call. Only for checking; the app never schedules with it.
  function firstRules(before, outcome, date) {
    const ladder = [1, 3, 7, 14, 30, 60];
    const day = before && before.last > date ? before.last : date;
    let step = 0;
    let due = day;
    if (outcome !== "again") {
      if (before && before.lapse !== day && before.due > day) ({ step, due } = before);
      else {
        if (!before) step = outcome === "easy" ? 1 : 0;
        else if (before.lapse !== day) step = Math.min(5, before.step + { unrated: 0, hard: 0, good: 1, easy: 2 }[outcome]);
        due = dates.addDays(day, ladder[step]);
      }
    }
    const next = { step, due, last: day };
    const lapse = outcome === "again" ? day : before?.lapse;
    if (lapse) next.lapse = lapse;
    if (outcome === "good" || outcome === "easy") Object.assign(next, { from: before?.from || day, good: day });
    else if (outcome === "unrated" && before?.from) Object.assign(next, { from: before.from, good: before.good });
    return next;
  }
  // Every set of rules that was ever released. One deck may hold results of several. A
  // change of the rules adds the replaced ones here, and raises the format version.
  const RULES = [firstRules, scheduler.schedule];

  // Whether a result is what the app worked out from the answer.
  function follows(record, answer, records) {
    const from = answer.record && records[answer.record]?.prev;
    const earlier = from?.length === 1 ? records[from[0]] : null; // several: merged by rules of their own
    const result = canonical(record.state);
    return RULES.some((rules) => canonical(rules(answer.before, record.outcome, record.date)) === result)
      && (!earlier || canonical(earlier.state) === canonical(answer.before)) && (!from || from.length > 0 || answer.before === null);
  }

  // Every id under which the deck holds a fact.
  function factIds({ content, progress, control }) {
    const found = new Set();
    const add = (map) => { for (const id of Object.keys(map || {})) found.add(id); };
    const registers = [content.name, ...Object.values(content.cards || {}).flatMap((card) => ["text", "dist", "rev", ...D.NOTES].map((key) => card[key]))];
    for (const register of registers) for (const map of [register?.set, register?.gone]) add(map);
    for (const map of [content.created, ...Object.values(content.cards || {}).map((card) => card.add), control.deletions, ...Object.values(progress.cards || {})]) add(map);
    for (const { pos, ended, answers, ratings } of Object.values(progress.sessions || {})) {
      for (const map of [pos, ended, ...Object.values(answers || {}), ...Object.values(ratings || {})]) add(map);
    }
    return found;
  }

  // An id as the workspace makes them: the running app, and a number that only rises.
  const made = (id) => { const match = /^([0-9a-z]{10})-(0|[1-9a-z][0-9a-z]{0,8})$/.exec(id); return match && { app: match[1], number: parseInt(match[2], 36) }; };

  // Whether `id`, which is not where it should be, can be a fact whose save never arrived:
  // it looks like one, is not some other fact of the deck, and was made before the fact
  // `by` that refers to it, as far as one running app made both. Otherwise it is damage.
  function neverArrived(id, by, facts) {
    const [lost, later] = [made(id), made(by)];
    return !!lost && !facts.has(id) && !(later && later.app === lost.app && later.number <= lost.number);
  }

  // Whether the facts of a deck, each valid on its own, belong together and are complete.
  // deck: { content, progress, control }, merged. Returns { problems, damaged, gaps }.
  // damaged: whether some problem is a contradiction, which no lost save explains.
  // gaps: how often something refers to a save that never arrived, with nothing else wrong.
  // A real workspace can hold such references for good, so they are reported, not refused.
  function checkDeck({ content: { cards: contents = {}, ...head }, progress, control }) {
    const problems = [];
    let damaged = false;
    const missing = (reason) => { if (problems.length < LIMITS.problems) problems.push(reason); };
    const bad = (reason) => { damaged = true; missing(reason); };
    const gaps = { versions: 0, records: 0, cards: 0 };
    const deckContent = { ...head, cards: contents };

    if (D.byteSize(deckContent) > D.LIMITS.contentBytes) return { problems: ["Its content is larger than 200 KB."], damaged: true, gaps };
    const facts = factIds({ content: deckContent, progress, control });
    // Counts the references of the fact `by` that lead nowhere, or names them as damage.
    const refer = (ids, isHere, by, gap, what) => {
      const lost = ids.filter((id) => !isHere(id));
      if (lost.every((id) => neverArrived(id, by, facts))) gaps[gap] += gap === "versions" ? Math.min(1, lost.length) : lost.length;
      else bad(`${what} refers to something that never existed.`);
    };
    const deletion = R.deletion(deckContent, control);
    if (deletion && deletion.state !== "deleted") missing("Whether it is deleted is not decided."); // by the user, or a save is missing
    for (const kind of ["kept", "restored"]) {
      if (Object.keys(control[kind] || {}).some((id) => !control.deletions?.[id])) missing("A deletion is missing.");
    }
    if (!D.live(head.name).length || !size(head.created)) missing("Its name or creation date is missing.");
    if (R.deck(deckContent).cards.length > D.LIMITS.cardsPerDeck) bad(`It has more than ${D.LIMITS.cardsPerDeck} cards.`);
    for (const [cardId, card] of Object.entries(contents)) {
      if (!D.live(card.text).length) missing(`Card ${cardId} has no text.`);
      // A deck recovered from damaged documents was made without the damaged facts.
      else if (!head.recoveredFrom && (!size(card.add) || !D.live(card.rev).length
        || Object.values(card.dist?.set || {}).some((value) => !known(card.text, value.for)))) missing(`Card ${cardId} is not complete.`);
    }

    const { cards: records = {}, sessions = {} } = progress;
    for (const [id, session] of Object.entries(sessions)) {
      if (!session.start) {
        missing(`Session ${id} has no start.`);
        continue;
      }
      const { mode, cards } = session.start;
      const inSession = new Set(cards);
      gaps.cards += cards.filter((cardId) => !contents[cardId]).length;
      if (Object.values(session.pos || {}).some(([, index]) => index >= cards.length)) bad(`Session ${id} has a position outside its cards.`);
      for (const [cardId, answers] of Object.entries(session.answers || {})) {
        if (size(answers) > LIMITS.rivals) bad(`Session ${id} has too many answers for card ${cardId}.`);
        if (size(answers) && !contents[cardId]) missing(`An answer in session ${id} has no card.`);
        if (!inSession.has(cardId)) bad(`An answer in session ${id} is for a card outside it.`);
        for (const [answerId, answer] of Object.entries(answers)) {
          const record = records[cardId]?.[answer.record];
          if (!record || record.session !== id || record.answer !== answerId || record.ratingId !== undefined) bad(`An answer in session ${id} has no schedule.`);
          const right = mode !== "choice" ? answer.rating !== null && answer.selected === null && answer.success === (answer.rating !== "again")
            : answer.selected !== null && answer.rating === (answer.success ? null : "again")
              && answer.success === (session.start.options[cardId]?.[answer.selected] === "0"); // option 0 is the right one
          if (!right) bad(`An answer in session ${id} contradicts itself.`);
          const text = contents[cardId];
          if (text) refer(answer.version.split("+"), (part) => known(text.text, part) || known(text.dist, part), answerId, "versions", `An answer in session ${id}`);
        }
      }
      for (const [cardId, ratings] of Object.entries(session.ratings || {})) {
        if (size(ratings) > LIMITS.rivals) bad(`Session ${id} has too many ratings for card ${cardId}.`);
        for (const [ratingId, given] of Object.entries(ratings)) {
          const answer = session.answers?.[cardId]?.[given.answer];
          if (!answer && neverArrived(given.answer, ratingId, facts)) missing(`A rating in session ${id} has no answer.`);
          else if (!answer || mode !== "choice" || !answer.success) bad(`A rating in session ${id} does not belong to its answer.`);
          if (!Object.values(records[cardId] || {}).some((record) => record.ratingId === ratingId)) bad(`A rating in session ${id} has no schedule.`);
        }
      }
    }
    for (const [cardId, all] of Object.entries(records)) {
      if (size(all) && !contents[cardId]) missing(`The schedule of card ${cardId} has no card.`);
      for (const [recordId, record] of Object.entries(all)) {
        const text = contents[cardId];
        if (text && record.rev) refer(record.rev.split("+"), (part) => known(text.rev, part), recordId, "versions", `A schedule of card ${cardId}`);
        refer(record.prev, (id) => !!all[id], recordId, "records", `A schedule of card ${cardId}`);
        if (record.outcome === "reset") {
          if (record.state !== null || record.session || record.answer || record.ratingId) bad(`A reset of card ${cardId} is not valid.`);
          continue;
        }
        const session = sessions[record.session];
        const answer = session?.answers?.[cardId]?.[record.answer];
        const given = record.ratingId === undefined ? null : session?.ratings?.[cardId]?.[record.ratingId];
        // The save with the answer never arrived; the later one with its rating did.
        if (!answer && record.ratingId && session && neverArrived(record.answer, recordId, facts)) {
          missing(`A schedule of card ${cardId} has no answer.`);
          continue;
        }
        const belongs = answer && answer.date === record.date && (given === null
          ? answer.record === recordId && record.outcome === (answer.rating || "unrated")
          : given && given.answer === record.answer && record.outcome === given.rating);
        if (!belongs) bad(`A schedule of card ${cardId} does not belong to an answer.`);
        else if (!follows(record, answer, all)) bad(`A schedule of card ${cardId} does not follow from its answers.`);
      }
      if (circular(all)) bad(`The schedule of card ${cardId} goes in a circle.`);
    }
    return { problems, damaged, gaps };
  }

  /* ---------- reading a file ---------- */

  const refusal = (code, problems) => Object.assign(new Error(code), { refusal: { ok: false, code, problems: [].concat(problems) } });
  const need = (condition, code, reason) => { if (!condition) throw refusal(code, reason); };

  // Collects the documents of a file into decks.
  function collector() {
    const decks = new Map();
    const seen = new Map(); // deck -> the kinds that were there
    const budget = { left: LIMITS.unpacked };
    return {
      decks,
      has: (deckId, kind) => !!seen.get(deckId)?.has(kind),
      // raw: { schemaVersion, deckId, ...facts } or { schemaVersion, deckId, packed }.
      add(kind, deckId, raw) {
        const place = `Deck ${deckId}, ${kind}`;
        need(D.versionOf(raw) !== "newer", "newer_version", "It was made by a newer version of the app.");
        need(D.versionOf(raw) === "current" && raw.deckId === deckId, "invalid", `${place}: the header is damaged.`);
        need(D.byteSize(raw) <= LIMITS.partBytes, "too_large", `${place}: a part is larger than 200 KB.`);
        let { packed, ...facts } = factsOf(raw);
        if (packed !== undefined) {
          need(kind === "progress" && !size(facts), "invalid", `${place}: it is encoded in the wrong way.`);
          try {
            facts = A.unpack(packed, budget);
          } catch (error) {
            throw error.code === "too_large" ? refusal("too_large", "It holds too much study history for one file.") : refusal("invalid", `${place}: the encoding is damaged.`);
          }
        }
        const problems = [];
        walk(facts, SPEC[kind], [], (path, reason) => {
          if (problems.length < LIMITS.problems) problems.push(`${place}: ${path.join(".") || "it"} ${reason}.`);
        });
        need(!problems.length, "invalid", problems);
        // Exact: the same facts have one encoding only.
        need(packed === undefined || canonical(A.pack(facts)) === canonical(packed), "invalid", `${place}: the encoding is damaged.`);
        // What the workspace itself asks of a stored document.
        const { doc, problems: damaged } = D.sanitize(kind, { ...facts, schemaVersion: raw.schemaVersion, deckId }, deckId);
        need(doc && !damaged.length, "invalid", damaged);
        if (!decks.has(deckId)) {
          decks.set(deckId, emptyDeck(deckId));
          seen.set(deckId, new Set());
        }
        const deck = decks.get(deckId);
        need(!clash(deck[kind], doc, SPEC[kind]), "invalid", `${place}: it contradicts itself.`);
        D.absorb(deck[kind], doc);
        seen.get(deckId).add(kind);
      },
    };
  }

  // The checked decks, or a refusal that names each problem.
  function finish(decks) {
    const problems = [];
    let damaged = false;
    const sessions = new Set();
    const out = [...decks].map(([deckId, deck]) => {
      D.prune(deck.content);
      const found = checkDeck(deck);
      damaged ||= found.damaged;
      problems.push(...found.problems.map((reason) => `Deck ${deckId}: ${reason}`));
      if (found.problems.length) return null;
      for (const id of Object.keys(deck.progress.sessions || {})) {
        if (sessions.has(id)) {
          damaged = true;
          problems.push(`Deck ${deckId}: session ${id} is also in another deck.`);
        }
        sessions.add(id);
      }
      const { name, deletion } = R.deck(deck.content, deck.control);
      return { deckId, name, deleted: !!deletion, ...deck, figures: figures(deck), gaps: found.gaps };
    });
    if (out.filter((deck) => deck && !deck.deleted).length > D.LIMITS.decks) {
      damaged = true;
      problems.push(`It has more than ${D.LIMITS.decks} decks.`);
    }
    need(!problems.length, damaged ? "invalid" : "incomplete", problems.slice(0, LIMITS.problems));
    return out;
  }

  function countOf(decks) {
    const sum = (key) => decks.reduce((total, deck) => total + deck.figures[key], 0);
    return { decks: decks.length, cards: sum("cards"), sessions: sum("sessions"), answers: sum("answers") };
  }

  const isDeckId = (value) => isId(value) && !SAMPLE_IDS.includes(value);
  const HEADER = {
    format: (v) => v === FORMAT,
    formatVersion: (v) => v === FORMAT_VERSION,
    appVersion: (v) => text(v, 64),
    exportId: isId,
    exportedAt: instant,
    complete: (v) => typeof v === "boolean",
    leftOut: (v) => list(v) && v.every(shape({ deckId: isDeckId, name: (name) => text(name, D.LENGTHS.name), reason: (code) => typeof code === "string" && /^[a-z_]{1,64}$/.test(code) })),
    counts: shape({ decks: count, cards: count, sessions: count, answers: count }),
    parts: list,
    checksum: (v) => typeof v === "string" && /^sha256:[0-9a-f]{64}$/.test(v),
  };

  // Over everything else in the file, written with sorted keys and no spaces. So it stays
  // the same when a program only arranges the text differently.
  const checksumOf = ({ checksum, ...rest }) => `sha256:${sha256(canonical(rest))}`;

  function readExport(file) {
    // Before anything else: a newer file may differ in every other way.
    need(!(Number.isInteger(file.formatVersion) && file.formatVersion > FORMAT_VERSION), "newer_version", "It was made by a newer version of the app.");
    need(hasOwn(file, "checksum") && HEADER.checksum(file.checksum), "damaged", "Its checksum is missing or not valid.");
    need(file.checksum === checksumOf(file), "damaged", "It was changed or damaged after it was made.");
    const wrong = [...new Set([...Object.keys(HEADER), ...Object.keys(file)])]
      .filter((key) => !hasOwn(HEADER, key) || !hasOwn(file, key) || !HEADER[key](file[key]));
    need(!wrong.length, "invalid", wrong.slice(0, LIMITS.problems).map((key) => (hasOwn(HEADER, key) ? `"${key}" is missing or not valid.` : "It has an unknown field.")));

    const all = collector();
    for (const part of file.parts) {
      need(isObject(part) && KINDS.includes(part.kind) && isDeckId(part.deckId), "invalid", "A part does not say what it holds.");
      const { kind, ...raw } = part;
      need((kind === "progress") === hasOwn(raw, "packed") && !hasOwn(raw, "k"), "invalid", `Deck ${part.deckId}, ${kind}: it is encoded in the wrong way.`);
      all.add(kind, part.deckId, raw);
    }
    for (const deckId of all.decks.keys()) {
      for (const kind of ["content", "progress"]) need(all.has(deckId, kind), "incomplete", `Deck ${deckId}: its ${kind} is missing.`);
    }
    const missing = new Set(file.leftOut.map(({ deckId }) => deckId));
    need(missing.size === file.leftOut.length && ![...missing].some((id) => all.decks.has(id)) && !(file.complete && missing.size),
      "invalid", "What it says about missing decks contradicts itself.");
    const decks = finish(all.decks);
    const counts = countOf(decks);
    need(canonical(counts) === canonical(file.counts), "incomplete", "It does not hold as much as it says.");
    const { appVersion, exportId, exportedAt, complete, leftOut } = file;
    return { ok: true, source: "export", appVersion, exportId, exportedAt, complete, leftOut: copy(leftOut), counts, decks, unfinished: [] };
  }

  // The stored documents of a copy made before there was an export, as its owner had them
  // saved in a chat: { documents: [[path, document], …], counts? }.
  function readOlderCopy(file) {
    need(list(file.documents) && Object.keys(file).every((key) => key === "documents" || key === "counts"), "invalid", "It has an unknown field.");
    const all = collector();
    const paths = new Map(); // path -> document
    const found = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
    for (const pair of file.documents) {
      const match = list(pair) && pair.length === 2 && typeof pair[0] === "string" && pair[0].length <= 200 && /^app\/(control|content|progress)\/([^/~]*)~([^/~]+)$/.exec(pair[0]);
      need(match, "invalid", "It holds something other than the documents of a copy.");
      const [path, kind, deckId, id] = match;
      const raw = pair[1];
      const own = kind === "control" && deckId === ""; // the old workspace's own id: checked, not used
      need(isId(id) && (own || isDeckId(deckId)), "invalid", "It holds a document with an unsafe id.");
      need(isObject(raw), "invalid", `Deck ${deckId}, ${kind}: a document is damaged.`);
      need(raw.k === undefined || (typeof raw.k === "string" && /^\d{6}~/.test(raw.k) && raw.k.slice(7) === id), "invalid", `Deck ${deckId}, ${kind}: a sort key is damaged.`);
      // The same document twice, from two pages of a list, is harmless.
      if (paths.has(path)) {
        need(canonical(paths.get(path)) === canonical(raw), "invalid", `Deck ${deckId}, ${kind}: it contradicts itself.`);
        continue;
      }
      paths.set(path, raw);
      found[kind] += 1;
      if (!own) all.add(kind, deckId, raw);
      else need(D.versionOf(raw) === "current" && raw.deckId === "" && shape({ workspaces: (v) => isObject(v) && Object.entries(v).every(([mark, value]) => isId(mark) && value === 1) })(factsOf(raw)), "invalid", "The id of the old copy is damaged.");
    }
    if (hasOwn(file, "counts")) {
      const given = file.counts;
      const kindOf = (key) => key.replace(/^app\//, "");
      need(isObject(given) && Object.entries(given).every(([key, value]) => KINDS.includes(kindOf(key)) && count(value)), "invalid", `"counts" is not valid.`);
      need(Object.entries(given).every(([key, value]) => found[kindOf(key)] === value), "incomplete", "It does not hold as many documents as it says.");
    }
    // Creating a deck stores its progress first, so one that was cut short leaves a deck
    // without content and without study. The app never showed it.
    const unfinished = [];
    for (const [deckId, deck] of all.decks) {
      const studied = size(deck.progress.cards) + size(deck.progress.sessions) > 0;
      if (!all.has(deckId, "content") && !studied) {
        unfinished.push(deckId);
        all.decks.delete(deckId);
        continue;
      }
      for (const kind of ["content", "progress"]) need(all.has(deckId, kind), "incomplete", `Deck ${deckId}: its ${kind} is missing.`);
    }
    need(all.decks.size, "incomplete", "It holds no decks.");
    const decks = finish(all.decks);
    return { ok: true, source: "older_copy", appVersion: null, exportId: null, exportedAt: null, complete: true, leftOut: [], counts: countOf(decks), decks, unfinished };
  }

  // Checks a whole file, given as text. Returns
  //   { ok: true, source: "export" | "older_copy", appVersion, exportId, exportedAt,
  //     complete, leftOut, counts, decks, unfinished }
  //     decks: [{ deckId, name, deleted, content, progress, control, figures, gaps }]
  //     unfinished: decks of an older copy that were never completely created
  //   { ok: false, code, problems }, with code "too_large", "unreadable" (not JSON),
  //     "unsupported" (another file), "unsaved_work" (the export of unsaved work),
  //     "newer_version", "damaged" (the checksum of an export does not fit), "incomplete"
  //     (something is missing) or "invalid" (it contradicts itself or the limits).
  // An older copy has no checksum: a change of its card texts can't be noticed.
  // Ids in `problems` are safe to show; text from the file is never repeated.
  function readFile(source) {
    try {
      need(typeof source === "string", "unreadable", "It is not a text file.");
      need(source.length <= LIMITS.fileBytes && new TextEncoder().encode(source).length <= LIMITS.fileBytes, "too_large", "It is larger than 30 MB.");
      let file;
      try {
        file = JSON.parse(source);
      } catch {
        throw refusal("unreadable", "It is damaged, incomplete or not an export.");
      }
      need(isObject(file), "unsupported", "It is not an export of decks.");
      need(file.format !== UNSAVED_FORMAT, "unsaved_work", "It holds unsaved work, not decks.");
      const older = !hasOwn(file, "format") && hasOwn(file, "documents");
      need(older || file.format === FORMAT, "unsupported", "It is not an export of decks.");
      need(shallow(file, LIMITS.depth), "invalid", "It is damaged.");
      return older ? readOlderCopy(file) : readExport(file);
    } catch (error) {
      if (error.refusal) return error.refusal;
      // Encoded values that refer to each other without end: the only other way to fail.
      if (error instanceof RangeError) return refusal("invalid", "It is damaged.").refusal;
      throw error;
    }
  }

  /* ---------- making a file ---------- */

  // The parts for the merged facts of one deck. The same facts, in the same order, give
  // the same parts. Null if a single card is too large. limit: the size of a part.
  function partsOf(deck, { limit = LIMITS.partBytes } = {}) {
    const parts = [];
    for (const kind of KINDS) {
      const facts = factsOf(kind === "progress" ? deck[kind] : D.prune(copy(deck[kind])));
      if (kind === "control" && !size(facts)) continue;
      const header = { kind, schemaVersion: D.SCHEMA_VERSION, deckId: deck.content.deckId };
      const dress = (body) => (kind === "progress" ? { ...header, packed: A.pack(body) } : { ...header, ...body });
      const bodies = A.split(kind, facts, dress, limit);
      if (!bodies) return null;
      parts.push(...bodies.map(dress));
    }
    return parts;
  }

  // decks: [{ content, progress, control }], the merged facts as read from storage.
  // leftOut: [{ deckId, name, reason }]. complete: false also if other work was left out.
  // The finished text is read back and compared. Returns { ok: true, text, counts, gaps },
  // or the refusal readFile() would give, so nothing is offered that could not be imported.
  // gaps: [{ deckId, versions, records, cards }], the decks that have any (checkDeck).
  function makeFile({ decks, appVersion, exportId, exportedAt, leftOut = [], complete = leftOut.length === 0 }) {
    const parts = decks.map((deck) => partsOf(deck));
    if (parts.includes(null)) return refusal("too_large", "A card is too large.").refusal;
    const counts = countOf(decks.map((deck) => ({ figures: figures(deck) })));
    const file = { format: FORMAT, formatVersion: FORMAT_VERSION, appVersion, exportId, exportedAt, complete, leftOut, counts, parts: parts.flat() };
    const source = JSON.stringify({ ...file, checksum: checksumOf(file) });
    const back = readFile(source);
    if (!back.ok) return back;
    const same = back.decks.length === decks.length && back.decks.every((deck, i) => KINDS.every((kind) => canonical(factsOf(deck[kind]))
      === canonical(factsOf(kind === "progress" ? decks[i][kind] : D.prune(copy(decks[i][kind]))))));
    const gaps = back.decks.filter((deck) => Object.values(deck.gaps).some(Boolean)).map((deck) => ({ deckId: deck.deckId, ...deck.gaps }));
    return same ? { ok: true, text: source, counts, gaps } : refusal("invalid", "The file does not hold what was exported.").refusal;
  }

  /* ---------- before an import ---------- */

  // What adding checked decks to the decks that are here would change, in figures.
  // here: Map of deck id -> { content, progress, control }, merged. Changes nothing.
  // For each deck:
  //   here            "absent", "present", or where its deletion stands (resolve.js)
  //   altered         the file has other values for facts that are here, or a session of
  //                   another deck: it was changed, and must not be added
  //   news            whether anything would change
  //   cards           { added, changed, removed, conflicts }
  //   sessions, answers  how many more would count
  //   renamedTo       the new name, or null
  //   nameInUse       a deck that is not here has the name of one that is
  // A deletion in the file is not applied to a deck that is here: `deleted` only tells.
  function preview(decks, here) {
    const named = new Set([...here.values()].map((deck) => R.deck(deck.content, deck.control)).filter((view) => !view.deletion).map((view) => view.name));
    const homes = new Map([...here].flatMap(([deckId, deck]) => Object.keys(deck.progress.sessions || {}).map((id) => [id, deckId])));
    return decks.map(({ deckId, name, deleted, content: facts, progress, control }) => {
      const found = here.get(deckId);
      const mine = found || emptyDeck(deckId);
      const altered = Object.keys(progress.sessions || {}).some((id) => homes.has(id) && homes.get(id) !== deckId)
        || clash(mine.content, facts, SPEC.content) || clash(mine.progress, progress, SPEC.progress) || clash(mine.control, control, SPEC.control);
      const before = { content: D.prune(copy(mine.content)), progress: mine.progress };
      const after = { content: D.prune(D.absorb(copy(mine.content), facts)), progress: D.absorb(copy(mine.progress), progress) };

      const cards = { added: 0, changed: 0, removed: 0, conflicts: 0 };
      const [old, now] = [before, after].map((deck) => R.deck(deck.content));
      const left = new Map(old.cards.map((card) => [card.id, card]));
      for (const card of now.cards) {
        const was = left.get(card.id);
        left.delete(card.id);
        if (was && canonical(was) === canonical(card)) continue;
        if (card.conflict && canonical(card.conflict) !== canonical(was?.conflict ?? null)) cards.conflicts += 1;
        else if (was || mine.content.cards?.[card.id]) cards.changed += 1;
        else cards.added += 1;
      }
      cards.removed = left.size;
      const [had, has] = [before, after].map((deck) => R.history(deck.progress).totals);
      return {
        deckId, name, deleted, altered, cards,
        here: found ? R.deletion(mine.content, mine.control)?.state || "present" : "absent",
        news: !found || canonical(before) !== canonical(after),
        sessions: has.sessions - had.sessions,
        answers: has.answered - had.answered,
        renamedTo: found && now.name !== old.name ? now.name : null,
        nameInUse: !found && !deleted && named.has(name),
      };
    });
  }

  const api = { FORMAT, FORMAT_VERSION, LIMITS, firstRules, checksumOf, readFile, makeFile, partsOf, checkDeck, preview };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).transfer = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
