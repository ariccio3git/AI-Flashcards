// TEST BUILD ONLY (build.js --stage6). Made-up study, the same on every run: units of work
// for the application's own workspace, which schedules and stores them as if a user had
// done them. No AI, and no card made by hand. The same units in a workspace in memory give
// the result to expect (docs/validation.md "Stage 6 test build").
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { addDays } = node ? require("../../../src/core/dates.js") : root.Flashcards.dates;

  // Repeatable choices: a number from 0 up to 1 for a text.
  function chance(text) {
    let seed = 2166136261;
    for (const ch of text) seed = Math.imul(seed ^ ch.codePointAt(0), 16777619) >>> 0;
    for (let i = 0; i < 3; i++) seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0;
    return seed / 4294967296;
  }

  const card = (deckId, n, choice) => ({
    id: `c${n}`, front: `${deckId} question ${n} (v1)`, back: `${deckId} answer ${n}`,
    ...(choice ? { distractors: [1, 2, 3].map((i) => `${deckId} wrong ${n}.${i}`) } : {}),
  });
  const cards = (deckId, count, choice) => Array.from({ length: count }, (_, i) => card(deckId, i + 1, choice));
  const SIZES = { "s6-tide": 12, "s6-salt": 8, "s6-reef": 8, "s6-kelp": 4, "s6-drift": 4 };
  const versionIn = (text) => Number(/\(v(\d+)\)$/.exec(text || "")?.[1] || 0);

  // One operation: { date, done(ws), run(ws) }. done() makes it safe to go through a unit
  // again after the page was closed in the middle of it.
  const create = (deckId, name, choice) => (date) => ({
    date, done: (ws) => !!ws.get(deckId), run: (ws) => ws.createDeck({ deckId, name: `${name} (v1)`, cards: cards(deckId, SIZES[deckId], choice) }),
  });
  const cardIn = (ws, deckId, cardId) => ws.get(deckId).cards.find((one) => one.id === cardId);
  const edit = (deckId, cardId, version, kind) => (date) => ({
    date, done: (ws) => versionIn(cardIn(ws, deckId, cardId).front) >= version,
    run: (ws) => ws.editCard(deckId, cardId, { front: `${deckId} question ${cardId.slice(1)}, ${kind} change (v${version})` }, kind),
  });
  const rename = (deckId, name, version) => (date) => ({
    date, done: (ws) => versionIn(ws.get(deckId).name) >= version, run: (ws) => ws.renameDeck(deckId, `${name} (v${version})`),
  });

  // One study session. stop: leave it open after so many cards.
  function session(deckId, id, mode, { stop = null } = {}) {
    const ids = cards(deckId, SIZES[deckId]).map((one) => one.id);
    const at = (ws, cardId) => ws.session(id).cards.find((one) => one.cardId === cardId);
    const ops = [{ done: (ws) => !!ws.session(id), run: (ws) => ws.startSession(deckId, { id, mode, cardIds: ids }) }];
    for (const cardId of stop === null ? ids : ids.slice(0, stop)) {
      const luck = chance(`${id} ${cardId}`);
      if (mode !== "choice") {
        const rating = luck < 0.15 ? "again" : luck < 0.3 ? "hard" : luck < 0.8 ? "good" : "easy";
        ops.push({ done: (ws) => !!at(ws, cardId).answer, run: (ws) => ws.recordAssessment(id, cardId, { rating }) });
        continue;
      }
      const right = luck < 0.75;
      ops.push({
        done: (ws) => !!at(ws, cardId).answer,
        run: (ws) => ws.recordAssessment(id, cardId, { selected: at(ws, cardId).options.findIndex((text) => (text === at(ws, cardId).card.back) === right) }),
      });
      // Some right answers stay without a rating, as users leave them.
      if (right && luck < 0.45) ops.push({ done: (ws) => !!at(ws, cardId).answer.rating, run: (ws) => ws.rateAnswer(id, cardId, luck < 0.25 ? "easy" : "good") });
    }
    ops.push(stop === null
      ? { done: (ws) => ws.session(id).status !== "open", run: (ws) => ws.completeSession(id) }
      : { done: (ws) => ws.session(id).position >= stop, run: (ws) => ws.moveTo(id, stop) });
    return (date) => ops.map((op) => ({ ...op, date }));
  }

  // The library every run starts with: three modes, several study dates, edits of both
  // kinds, notes, an added and a deleted card, a deleted deck, a restored deck, and a
  // session that stays open to the end.
  function library(day) {
    const edits = Array.from({ length: 21 }, (_, i) => edit("s6-reef", `c${1 + (i % 7)}`, 2 + Math.floor(i / 7), i % 3 ? "cosmetic" : "substantive")(day(-30)));
    return {
      "s6-tide": [create("s6-tide", "Tide tables", false)(day(-46)), ...[-45, -20, -6].flatMap((d) => session("s6-tide", `base-tide${-d}`, "classic")(day(d)))],
      "s6-salt": [create("s6-salt", "Salt pans", true)(day(-40)), ...[-38, -19, -5].flatMap((d) => session("s6-salt", `base-salt${-d}`, "choice")(day(d)))],
      "s6-reef": [
        create("s6-reef", "Reef fish", false)(day(-36)), ...session("s6-reef", "base-reef35", "reverse")(day(-35)), ...edits,
        { date: day(-29), done: (ws) => !!cardIn(ws, "s6-reef", "c2").confidence, run: (ws) => ws.annotateCard("s6-reef", "c2", { confidence: "low", excerpt: "A made-up source." }) },
        { date: day(-29), done: (ws) => !!cardIn(ws, "s6-reef", "c9"), run: (ws) => ws.addCard("s6-reef", card("s6-reef", 9, false)) },
        rename("s6-reef", "Reef fishes", 2)(day(-29)),
        ...session("s6-reef", "base-reef-open", "classic", { stop: 4 })(day(-7)),
        { date: day(-7), done: (ws) => !cardIn(ws, "s6-reef", "c8"), run: (ws) => ws.deleteCard("s6-reef", "c8") },
      ],
      "s6-kelp": [
        create("s6-kelp", "Kelp", false)(day(-33)), ...session("s6-kelp", "base-kelp32", "classic")(day(-32)),
        { date: day(-31), done: (ws) => ws.list().find((one) => one.deckId === "s6-kelp").deleted !== null || versionIn(ws.get("s6-kelp").name) >= 2, run: (ws) => ws.deleteDeck("s6-kelp") },
        { date: day(-31), done: (ws) => ws.list().find((one) => one.deckId === "s6-kelp").deleted === null, run: (ws) => ws.keepDeck("s6-kelp") },
        rename("s6-kelp", "Kelp, restored", 2)(day(-31)),
      ],
      "s6-drift": [
        create("s6-drift", "Driftwood", false)(day(-28)), ...session("s6-drift", "base-drift27", "classic")(day(-27)),
        { date: day(-26), done: (ws) => ws.list().find((one) => one.deckId === "s6-drift").deleted !== null, run: (ws) => ws.deleteDeck("s6-drift") },
      ],
    };
  }

  // Later units, in the order in which they count: name -> [deck, sessions, days before
  // the run's date]. Two sessions make more than the 20 documents that compaction waits
  // for. Units that run at the same time never use the same deck.
  const LATER = {
    "interrupt-first": ["s6-tide", 2, 4], "overlap-first": ["s6-tide", 2, 3], "overlap-second": ["s6-salt", 2, 3],
    "load-a": ["s6-tide", 2, 2], "live-a": ["s6-tide", 1, 1], "load-b": ["s6-salt", 2, 1], "live-b": ["s6-salt", 1, 0],
    "interrupt-second": ["s6-tide", 2, 0],
  };
  const NAMES = ["base", ...Object.keys(LATER)];
  const unitId = (name, round = 1) => `${name}-r${round}`;
  const parse = (unit) => { const [, name, round] = /^(.+)-r(\d+)$/.exec(unit) || []; if (!NAMES.includes(name)) throw new Error(`Unknown unit: ${unit}`); return { name, round: Number(round) }; };
  const orderOf = (unit) => { const { name, round } = parse(unit); return NAMES.indexOf(name) * 100 + round; };

  // The operations of a unit, by deck. base: the date the run started.
  function operations(unit, base) {
    const { name } = parse(unit);
    if (name === "base") return library((days) => addDays(base, days));
    const [deckId, count, ago] = LATER[name];
    const mode = deckId === "s6-salt" ? "choice" : "classic";
    return { [deckId]: Array.from({ length: count }, (_, i) => session(deckId, `${unit}-${i + 1}`, mode)(addDays(base, -ago))).flat() };
  }

  // Does a unit in a workspace. clock.date: what the workspace takes for today. Each
  // operation is confirmed before the next one of that deck, as in ordinary study: work
  // that waits together would be stored together. check() may throw to stop.
  async function perform(ws, unit, base, clock, check = () => {}) {
    let done = 0;
    await Promise.all(Object.values(operations(unit, base)).map(async (ops) => {
      for (const op of ops) {
        check();
        if (op.done(ws)) continue;
        clock.date = op.date;
        let result;
        try { result = op.run(ws); } finally { clock.date = null; }
        result = await result;
        if (!(result.ok ?? ["recorded", "rated"].includes(result.status))) throw new Error(`${unit}: refused: ${result.code || result.status} ${(result.problems || []).join(" ")}`);
        if (await result.saved !== "confirmed") throw new Error(`${unit}: a change was not saved.`);
        done += 1;
      }
    }));
    return done;
  }

  const api = { NAMES, unitId, orderOf, operations, perform };
  if (node) module.exports = api;
  else (root.Stage6 = root.Stage6 || {}).workload = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
