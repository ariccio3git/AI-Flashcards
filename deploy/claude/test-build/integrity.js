// TEST BUILD ONLY (build.js --stage6). Whether two stores hold the same learning: fact by
// fact, and as the user sees it. Only reads.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const F = root.Flashcards;
  const D = node ? require("../../../src/core/documents.js") : F.documents;
  const A = node ? require("../../../src/core/archive.js") : F.archive;
  const { cardStatus, isDue } = node ? require("../../../src/core/scheduler.js") : F.scheduler;
  const { progress, RANGES } = node ? require("../../../src/ui/progress-model.js") : F.progressModel;
  const { scopeOf } = node ? require("../../../src/platform/browser.js") : F.browser;
  // Kept from the start: the test build wraps the application's own one.
  const { createWorkspace } = node ? require("../../../src/storage/workspace.js") : F.workspace;

  const KINDS = ["content", "progress", "control"];
  const AREAS = ["decks", "cards", "schedules", "mastery", "history", "analytics", "sessions"];
  const text = (value) => D.canonical(JSON.parse(JSON.stringify(value ?? null)));
  const print = (value) => scopeOf(text(value)); // a short fingerprint, for the report only
  const size = (value) => Object.keys(value || {}).length;

  // Everything stored in an area, read once: [{ path, kind, deckId, generation, bytes, raw }].
  async function readAll(adapter) {
    const out = [];
    for (const kind of KINDS) {
      for (const [id, raw] of await adapter.list(`app/${kind}`)) {
        out.push({ path: `app/${kind}/${id}`, id, kind, deckId: id.split("~")[0], generation: D.generationOf(raw), bytes: D.byteSize(raw), raw });
      }
    }
    return out;
  }

  // The merged facts, by deck and kind, and how many there are.
  function factsOf(docs) {
    const merged = {};
    const problems = [];
    for (const { path, kind, deckId, raw } of docs) {
      const found = D.sanitize(kind, A.open(raw), deckId);
      if (!found.doc || found.problems.length) problems.push(`${path}: ${found.problems.join(" ")}`);
      if (!found.doc) continue;
      delete found.doc.k;
      const key = `${kind} ${deckId}`;
      merged[key] = D.absorb(merged[key] || D.emptyDoc(deckId), found.doc);
      if (kind !== "progress") D.prune(merged[key]);
    }
    const count = { sessions: 0, answers: 0, ratings: 0, schedules: 0 };
    for (const [key, doc] of Object.entries(merged)) {
      if (!key.startsWith("progress ")) continue;
      count.sessions += size(doc.sessions);
      for (const one of Object.values(doc.sessions || {})) for (const kind of ["answers", "ratings"]) for (const given of Object.values(one[kind] || {})) count[kind] += size(given);
      for (const records of Object.values(doc.cards || {})) count.schedules += size(records);
    }
    return { merged, problems, count };
  }

  // What a user sees in a workspace. today: the run's date, the same on both devices.
  function snapshot(ws, today) {
    const list = ws.list().filter((deck) => deck.deckId).sort((a, b) => (a.deckId < b.deckId ? -1 : 1));
    const by = (read) => Object.fromEntries(list.map(({ deckId }) => [deckId, read(deckId, ws.get(deckId))]));
    const states = (read) => by((_, deck) => Object.fromEntries(deck.cards.map((card) => [card.id, read(card)])));
    return JSON.parse(JSON.stringify({
      decks: list.map(({ deckId, name, status, deleted }) => ({ deckId, name, status, deleted })),
      cards: by((_, deck) => ({ created: deck.created, otherNames: deck.otherNames, problems: deck.problems, cards: deck.cards.map(({ state, ...card }) => card) })),
      schedules: states((card) => card.state),
      mastery: states((card) => ({ status: cardStatus(card.state), due: isDue(card.state, today) })),
      history: by((deckId) => ws.history(deckId)),
      // By deck id: decks last studied on the same day are shown in the order in which they
      // were read, which compaction may change. That is order on screen, not a fact.
      analytics: Object.fromEntries(RANGES.map((range) => {
        const { decks, ...figures } = progress(ws, today, range);
        return [range, { ...figures, decks: Object.fromEntries(decks.map((deck) => [deck.deckId, deck])) }];
      })),
      sessions: by((deckId) => ws.activeSession(deckId)),
    }));
  }

  // The same without what differs between two separate runs of the same work: internal
  // ids, clock times, the random order of answer options, and orders that depend on them.
  const RANDOM = ["at", "version", "revision", "options", "selected"];
  function repeatable(seen) {
    const strip = (value) => {
      if (Array.isArray(value)) {
        const list = value.map(strip);
        const key = ["key", "id", "deckId"].find((name) => list.length && list.every((one) => one && typeof one === "object" && typeof one[name] === "string"));
        return key ? list.sort((a, b) => (a[key] < b[key] ? -1 : 1)) : list;
      }
      if (!value || typeof value !== "object") return value;
      return Object.fromEntries(Object.entries(value).filter(([name]) => !RANDOM.includes(name)).map(([name, one]) => [name, strip(one)]));
    };
    return strip(seen);
  }

  // Where two values differ: at most `most` places, in words.
  function differences(expected, found, most = 6) {
    const out = [];
    const short = (value) => { const said = JSON.stringify(value); return said === undefined ? "nothing" : said.length > 90 ? `${said.slice(0, 90)}…` : said; };
    const walk = (a, b, at) => {
      if (out.length >= most || text(a) === text(b)) return;
      if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) {
        for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (out.length >= most) return;
          if (!(key in b)) out.push(`lost: ${at}${key} = ${short(a[key])}`);
          else if (!(key in a)) out.push(`not expected: ${at}${key} = ${short(b[key])}`);
          else walk(a[key], b[key], `${at}${key} › `);
        }
      } else out.push(`changed: ${at.slice(0, -3)}: ${short(a)} → ${short(b)}`);
    };
    walk(expected, found, "");
    return out;
  }

  // A workspace that only shows the given documents. It cannot write, and it has no
  // maintenance.
  async function viewOf(docs, today) {
    const refuse = async () => { throw Object.assign(new Error("This view only reads."), { code: "invalid_argument" }); };
    const ws = createWorkspace({
      adapter: {
        disposable: false, set: refuse, delete: refuse, get: refuse,
        list: async (collection) => docs.filter((doc) => `app/${doc.kind}` === collection).map(({ id, raw }) => [id, JSON.parse(JSON.stringify(raw))]),
      }, today: () => today, appVersion: "stage-6-view",
    });
    const { state } = await ws.load();
    if (state !== "ready") throw new Error(`The stored data could not be shown: ${state}.`);
    return ws;
  }

  const api = { KINDS, AREAS, text, print, readAll, factsOf, snapshot, repeatable, differences, viewOf, createWorkspace };
  if (node) module.exports = api;
  else (root.Stage6 = root.Stage6 || {}).integrity = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
