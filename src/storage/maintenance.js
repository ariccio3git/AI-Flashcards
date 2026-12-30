// Everything that deletes stored documents: compaction, and permanent deletion of
// decks, together with restoring them. Rules: docs/storage.md "Maintenance".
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
  const R = node ? require("../core/resolve.js") : root.Flashcards.resolve;

  const ENOUGH = 20; // small documents of one deck before they are worth merging
  const BATCH = 50; // most documents replaced in one go
  // Decks whose restoration or permanent deletion is not settled. Compaction loses no
  // fact, but the documents that decide such a case stay as they are.
  const UNSETTLED = ["restoring", "purge_pending", "unresolved", "deletion_damaged"];

  // view(deckId): { status, deletion, content, unreadable } as this device knows it.
  // imported(): the deletion marks that came with imports, by deck. They were read from
  // storage, never change and are never removed, and no request to restore or to delete
  // for good is ever among them. So they need not be read again.
  // The import area itself is left alone: nothing here merges or removes its documents.
  function createMaintenance({
    adapter, enabled, stored, damaged, decks, random, delay, today, newId, refresh, view, keep, adopt, idle, level, mayErase, mayRestore, imported,
  }) {
    let working = null;
    let planned = false;
    // [A] Q-49, TD-08. Neither may touch real data until it is validated on that platform
    // and accepted by the owner. Each platform's own adapter holds its approvals, one for
    // compaction and one for purge. Whatever is not exactly `true` there is locked, so a
    // platform that states nothing is too. There is no setting for all platforms.
    const allowed = (name) => enabled[name] === true && (adapter.maintenanceApproval?.[name] === true || adapter.disposable === true);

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
        if (!item.deckId || item.kind === "import" || damaged.has(path) || settled) continue;
        const key = `${item.kind} ${item.deckId}`;
        if (!groups.has(key)) groups.set(key, { kind: item.kind, deckId: item.deckId, paths: [] });
        groups.get(key).paths.push(path);
      }
      const enough = level() === "ok" ? ENOUGH : 2;
      return [...groups.values()].filter((group) => group.paths.length >= enough && !UNSETTLED.includes(view(group.deckId).status))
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

    // Restoring and removing a deck exclude each other without locks, order or time:
    // each side stores its request, and only a read that starts after that decides.
    // Whichever request is stored first, the other side's read shows it. Why that is
    // enough, and what it relies on: docs/storage.md "Restore against permanent deletion".

    // The deletion marks as they are stored now, by deck, and whether some of them are
    // unreadable. Never what this device merely remembers.
    async function storedMarks() {
      const marks = new Map([...imported()].map(([deckId, control]) => [deckId, { control: D.copy(control), damaged: false }]));
      for (const [id, raw] of await adapter.list("app/control")) {
        const [deckId] = id.split("~");
        if (!deckId) continue;
        const { doc, problems } = D.sanitize("control", A.open(raw), deckId);
        const known = marks.get(deckId) || { control: D.emptyDoc(deckId), damaged: false };
        if (doc) D.absorb(known.control, doc);
        marks.set(deckId, { control: known.control, damaged: known.damaged || problems.length > 0 });
      }
      return marks;
    }

    // Stores facts directly. They are not queued: a queued one could be sent long
    // after the check it depends on.
    async function write(deckId, facts) {
      const id = newId();
      const doc = { schemaVersion: D.SCHEMA_VERSION, deckId, k: D.sortKey(0, id), ...facts };
      await adapter.set(`app/control/${deckId}~${id}`, doc);
      return () => adopt("control", `${deckId}~${id}`, doc);
    }
    const put = async (deckId, facts) => (await write(deckId, facts))();
    const each = (ids) => Object.fromEntries(ids.map((id) => [id, 1]));
    const refusal = (code, problems = []) => ({ ok: false, code, problems });
    const interrupted = (error) => refusal("interrupted", [String((error && error.code) || error)]);
    // Where the deck stands after another look at storage.
    async function standing(deckId) {
      if (!(await refresh())) throw new Error("Storage did not answer.");
      return refusal(view(deckId).status);
    }

    // Settles a restoration whose request for these deletions is known to be stored.
    // Not ok if the deck stays deleted, for example by another device meanwhile.
    async function settle(deckId, ids) {
      const found = (await storedMarks()).get(deckId);
      if (!found || !ids.every((id) => found.control.kept?.[id])) throw new Error("The request to restore was not stored as written.");
      if (found.damaged || R.marksOn(found.control).length) return standing(deckId);
      await put(deckId, { restored: each(ids) });
      return R.active(found.control).every((id) => ids.includes(id)) ? { ok: true } : standing(deckId);
    }

    // The user's choice to bring a deleted deck back. Never locked: it removes nothing.
    async function restore(deckId) {
      try {
        if (!(await refresh())) return refusal("not_ready");
        const refused = mayRestore(deckId);
        if (refused) return refused;
        const { ids } = view(deckId).deletion;
        await put(deckId, { kept: each(ids) });
        return await settle(deckId, ids);
      } catch (error) {
        return interrupted(error);
      }
    }

    // Finishes restorations that were cut short, on this device or another. The request
    // may be known only from a notification, so a first read has to find it stored.
    async function finishRestores() {
      const wanted = [...decks.keys()].filter((deckId) => view(deckId).status === "restoring");
      if (!wanted.length) return;
      try {
        const marks = await storedMarks();
        for (const deckId of wanted) {
          const { status, deletion } = view(deckId);
          if (status === "restoring" && deletion.ids.every((id) => marks.get(deckId)?.control.kept?.[id])) await settle(deckId, deletion.ids);
        }
      } catch { /* the next refresh tries again */ }
    }

    // Lets the removal begin on the strength of a mark that is known to be stored, or
    // says why not. Returns { marks }, which show that it has begun.
    async function begin(deckId, id, mark) {
      const now = await standing(deckId);
      const found = (await storedMarks()).get(deckId);
      if (D.canonical(found?.control.purged?.[id]) !== D.canonical(mark)) throw new Error("The mark was not stored as written.");
      if (now.code !== "purge_pending") return now;
      const { content, unreadable } = view(deckId);
      if (found.damaged || !R.removable(content, found.control, mark, unreadable)) return standing(deckId);

      // Complete without any other document, so the deck stays gone and keeps its name.
      const deletions = Object.fromEntries(mark.for.map((key) => {
        const { date, name } = found.control.deletions[key];
        return [key, { date, name, seen: {} }];
      }));
      const show = await write(deckId, { deletions, purged: { [id]: mark }, begun: { [id]: 1 } });
      const marks = await storedMarks();
      const after = marks.get(deckId);
      if (!after?.control.begun?.[id]) throw new Error("The deletion was not stored as written.");
      if (!isGone(after)) return standing(deckId);
      show();
      return { marks: new Map([[deckId, after]]) };
    }
    const isGone = ({ control, damaged: unsure }) => !unsure && R.deletion({}, control)?.state === "purged";

    // Removes what is stored of permanently deleted decks: the content, and the
    // history if the user asked for that.
    async function clear(marks) {
      let removed = 0;
      for (const [path, { kind, deckId }] of [...stored]) {
        const found = marks.get(deckId);
        if (kind === "control" || kind === "import" || !found || !isGone(found)) continue;
        if (kind === "progress" && !R.historyGone(found.control)) continue;
        await remove(path);
        removed += 1;
      }
      return removed;
    }

    // The user's confirmed choice to delete a deck for good. `status` and `seen`: what
    // the user was shown. In an unresolved conflict the choice counts as a new deletion
    // with a mark of its own, stored apart, so that nothing written before can act on it.
    // Once the removal has begun the deck is gone, even if removing the content is cut
    // short (`complete` is false); sweep() finishes that.
    async function erase(deckId, { removeHistory = false, status, seen }) {
      while (working) await working;
      return alone("purge", () => mayErase(deckId, status, seen), async () => {
        const { deletion } = view(deckId);
        let ids = deletion.open;
        if (deletion.state === "unresolved") {
          ids = [newId()];
          await put(deckId, { deletions: { [ids[0]]: { date: today(), name: deletion.name, seen: each(seen) } } });
        }
        const id = newId();
        const mark = { for: ids, ...(removeHistory ? { history: true } : {}) };
        await put(deckId, { purged: { [id]: mark } });
        const { marks, ...refused } = await begin(deckId, id, mark);
        if (!marks) return refused;
        try {
          return { ok: true, complete: true, removed: await clear(marks) };
        } catch {
          return { ok: true, complete: false };
        }
      });
    }

    // Removes content that reached a permanently deleted deck afterwards, or that an
    // interrupted deletion left, and finishes deletions the user confirmed, with the
    // same checks. It never decides that a deck is to be deleted, nor a conflict.
    const sweep = () => alone("purge", waits, async () => {
      const at = (status) => [...decks.keys()].filter((deckId) => view(deckId).status === status);
      const [pending, purged] = [at("purge_pending"), new Set(at("purged"))];
      const left = [...stored.values()].some(({ kind, deckId }) => kind !== "control" && kind !== "import" && purged.has(deckId));
      if (!pending.length && !left) return { ok: true, removed: 0 };
      for (const deckId of pending) {
        const found = (await storedMarks()).get(deckId);
        const { content, unreadable } = view(deckId);
        const mark = Object.entries(found?.control.purged || {}).find(([, one]) => one && R.removable(content, found.control, one, unreadable));
        if (mark) await begin(deckId, ...mark);
      }
      return { ok: true, removed: await clear(await storedMarks()) };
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

    return { compact, restore, finishRestores, erase, sweep, later, allowed };
  }

  const api = { createMaintenance };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).maintenance = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
