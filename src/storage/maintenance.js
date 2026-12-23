// Everything that deletes stored documents: compaction, and permanent deletion of
// decks. Rules: docs/storage.md "Maintenance".
//
// Why compaction can lose nothing, whatever other devices do and wherever it stops:
// documents never change, and a source is deleted only after this run read it, wrote
// it into a new checkpoint and read that checkpoint back. The checkpoint is always
// newer than what it replaces, so deletions by several devices cannot go in a circle.
// Deleting a source because some other document already holds its facts would break
// this: two devices could each delete the document the other relies on.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("../core/documents.js") : root.Flashcards.documents;
  const A = node ? require("../core/archive.js") : root.Flashcards.archive;

  // [A] Q-49. Neither may touch real data until it is validated on the platform and
  // accepted by the owner. Until then both also need a store marked as disposable.
  const ACCEPTED = Object.freeze({ compaction: false, purge: false });
  const ENOUGH = 20; // small documents of one deck before they are worth merging
  const BATCH = 50; // most documents replaced in one go

  function createMaintenance({ adapter, enabled, stored, damaged, decks, random, delay, refresh, newId, keep, adopt, idle, level, mayErase }) {
    let working = null;
    let planned = false;
    const allowed = (name) => enabled[name] === true && (ACCEPTED[name] || adapter.disposable === true);

    // One at a time and only on a view just read from storage. `refuses` says why the
    // work may not be done on that view.
    async function alone(name, refuses, work) {
      if (!allowed(name)) return { ok: false, code: "disabled", problems: [] };
      if (working) return { ok: false, code: "busy", problems: [] };
      working = (async () => {
        try {
          if (!(await refresh())) return { ok: false, code: "not_ready", problems: [] };
          return refuses() || await work();
        } catch (error) {
          return { ok: false, code: "interrupted", problems: [String((error && error.code) || error)] }; // what is left is harmless
        }
      })();
      const result = await working;
      working = null;
      return result;
    }
    // Upkeep never runs while work waits to be saved.
    const waits = () => (idle() ? null : { ok: false, code: "not_ready", problems: [] });

    const remove = async (path) => {
      await adapter.delete(path);
      stored.delete(path);
      damaged.delete(path);
    };

    /* ---------- compaction ---------- */

    // The loose documents of one deck and kind, if there are enough of them.
    function candidates() {
      const groups = new Map();
      for (const [path, item] of stored) {
        // A checkpoint that is more than half full stays as it is.
        const settled = item.generation > 0 && item.bytes > D.LIMITS.documentBytes / 2;
        if (!item.deckId || damaged.has(path) || settled) continue;
        const key = `${item.kind} ${item.deckId}`;
        if (!groups.has(key)) groups.set(key, { kind: item.kind, deckId: item.deckId, paths: [] });
        groups.get(key).paths.push(path);
      }
      const enough = level() === "ok" ? ENOUGH : 2;
      return [...groups.values()].filter((group) => group.paths.length >= enough)
        .sort((a, b) => b.paths.length - a.paths.length);
    }

    async function compactGroup({ kind, deckId, paths }) {
      const finish = (doc) => (kind === "progress" ? doc : D.prune(doc));
      const facts = (raw) => {
        const { doc, problems } = D.sanitize(kind, A.open(raw), deckId);
        if (!doc || problems.length) return null;
        delete doc.k;
        return finish(doc);
      };

      const sources = [];
      let generation = 0;
      for (const path of paths.slice(0, BATCH)) {
        const raw = await adapter.get(path);
        if (raw === undefined) stored.delete(path); // another device replaced it
        // Anything damaged or from a newer app is left exactly as it is.
        else if (D.versionOf(raw) === "current" && facts(raw)) {
          sources.push({ path, facts: facts(raw) });
          generation = Math.max(generation, D.generationOf(raw));
        }
      }
      if (sources.length < 2) return 0;

      const whole = finish(sources.reduce((all, source) => D.absorb(all, source.facts), D.emptyDoc(deckId)));
      const header = (id) => ({ schemaVersion: D.SCHEMA_VERSION, deckId, k: D.sortKey(generation + 1, id) });
      const dress = (body, id = newId()) => {
        if (kind !== "progress") return { ...body, ...header(id) };
        const { schemaVersion, deckId: owner, ...rest } = body;
        return { ...header(id), packed: A.pack(rest) };
      };
      const bodies = A.split(kind, whole, dress, D.LIMITS.documentBytes - 64);
      if (!bodies) throw new Error("A part is larger than a document may be.");

      // Written, confirmed, then read back from storage.
      const back = D.emptyDoc(deckId);
      for (const body of bodies) {
        const id = newId();
        const path = `app/${kind}/${deckId}~${id}`;
        const doc = dress(body, id);
        await adapter.set(path, doc);
        const read = await adapter.get(path);
        if (read === undefined || D.canonical(read) !== D.canonical(doc)) throw new Error("A checkpoint was not stored as written.");
        const found = facts(read);
        if (!found) throw new Error("A checkpoint cannot be read.");
        D.absorb(back, found);
        keep(path, kind, doc);
      }
      const held = D.canonical(finish(back));
      let removed = 0;
      for (const source of sources) {
        // Adding the source to what was read back must change nothing.
        if (D.canonical(finish(D.absorb(D.copy(back), source.facts))) !== held) throw new Error("A checkpoint is incomplete.");
      }
      for (const source of sources) {
        await remove(source.path);
        removed += 1;
      }
      return removed;
    }

    const compact = ({ groups = 3 } = {}) => alone("compaction", waits, async () => {
      let removed = 0;
      for (const group of candidates().slice(0, groups)) removed += await compactGroup(group);
      return { ok: true, removed };
    });

    /* ---------- permanent deletion ---------- */

    const marked = (marks) => Object.values(marks || {}).some(Boolean);

    // The deletion marks as they are stored now, by deck. Content is removed only on
    // the strength of these, never of what this device merely remembers.
    async function storedMarks() {
      const marks = new Map();
      for (const [id, raw] of await adapter.list("app/control")) {
        const [deckId] = id.split("~");
        const { doc } = deckId ? D.sanitize("control", A.open(raw), deckId) : {};
        if (doc) marks.set(deckId, D.absorb(marks.get(deckId) || D.emptyDoc(deckId), doc));
      }
      return marks;
    }

    // Removes what is stored of permanently deleted decks: the content, and the
    // history if the user asked for that.
    async function clear(marks) {
      let removed = 0;
      for (const [path, { kind, deckId }] of [...stored]) {
        const mark = marks.get(deckId);
        if (kind === "control" || !mark || !marked(mark.purged)) continue;
        if (kind === "progress" && !marked(mark.historyRemoved)) continue;
        await remove(path);
        removed += 1;
      }
      return removed;
    }

    // The user's confirmed choice to delete a deck for good. The mark is not queued: a
    // queued one could be sent long after this check for changes nobody has seen.
    // It also carries the deletion itself, so it is complete without other documents.
    // Once the mark is stored the deck is gone, even if removing the content is cut
    // short (`complete` is false); sweep() finishes that.
    async function erase(deckId, { removeHistory = false } = {}) {
      while (working) await working;
      return alone("purge", () => mayErase(deckId), async () => {
        const id = newId();
        const deletions = {};
        for (const [key, record] of Object.entries(decks.get(deckId).control.deletions)) {
          if (record) deletions[key] = { date: record.date, name: record.name, seen: {} };
        }
        const doc = {
          schemaVersion: D.SCHEMA_VERSION, deckId, k: D.sortKey(0, id), deletions, purged: { [newId()]: 1 },
          ...(removeHistory ? { historyRemoved: { [newId()]: 1 } } : {}),
        };
        await adapter.set(`app/control/${deckId}~${id}`, doc);
        const marks = await storedMarks();
        const mark = marks.get(deckId);
        if (!mark || !marked(mark.purged) || !Object.keys(deletions).every((key) => mark.deletions?.[key])
          || (removeHistory && !marked(mark.historyRemoved))) throw new Error("The deletion was not stored as written.");
        adopt("control", `${deckId}~${id}`, doc);
        try {
          return { ok: true, complete: true, removed: await clear(new Map([[deckId, mark]])) };
        } catch {
          return { ok: true, complete: false };
        }
      });
    }

    // Removes content that reached a permanently deleted deck afterwards, or that an
    // interrupted deletion left. It never decides that a deck is to be deleted.
    const sweep = () => alone("purge", waits, async () => {
      const wanted = [...stored.values()].some(({ kind, deckId }) => kind !== "control" && marked(decks.get(deckId)?.control.purged));
      return { ok: true, removed: wanted ? await clear(await storedMarks()) : 0 };
    });

    // Runs what is enabled a little later, at a different moment on each device.
    // Devices working at once lose nothing, but do the same work twice.
    // Only if asked for: `automatic` is off by default too.
    function later() {
      if (planned || enabled.automatic !== true || !(allowed("compaction") || allowed("purge"))) return;
      planned = true;
      delay(async () => {
        planned = false;
        if (allowed("compaction")) await compact();
        if (allowed("purge")) await sweep();
      }, 30000 + random() * 60000);
    }

    return { compact, erase, sweep, later, allowed };
  }

  const api = { createMaintenance, ACCEPTED };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).maintenance = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
