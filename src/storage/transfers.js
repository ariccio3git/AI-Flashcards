// Decks as files: export, and import into the hidden import area (DCK-04, PLT-11). Rules:
// docs/import-export.md. The file itself: core/transfer.js. How it is stored:
// core/import-area.js. Used by workspace.js only, whose view and save queue it works with.
//
// Nothing here deletes or changes a stored document.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("../core/documents.js") : root.Flashcards.documents;
  const R = node ? require("../core/resolve.js") : root.Flashcards.resolve;
  const A = node ? require("../core/archive.js") : root.Flashcards.archive;
  const T = node ? require("../core/transfer.js") : root.Flashcards.transfer;
  const I = node ? require("../core/import-area.js") : root.Flashcards.importArea;

  const ok = (extra) => ({ ok: true, ...extra });
  const no = (code, problems = [], extra = {}) => ({ ok: false, code, problems, ...extra });

  const LIMITS = Object.freeze({ // [P]
    reads: 5, // of everything, for one export
    wait: 10000, // ms an export waits for this device's own work to be confirmed
    writes: 2, // parts under way at once, so that study in the meantime is still saved
    unfinishedBytes: 10e6, // of all imports that are not finished
    unfinishedDocuments: 1000,
    areaBytes: 20e6, // of the import area as a whole
    areaDocuments: 2000,
    startShare: 0.8, // of the workspace, bytes or documents: a new import must leave it below this (owner, 2026-12-30)
  });

  // areas: the collections, in the order they are read. decks, stored, area, usage, sync
  // and ready: the workspace's view. sync() resolves to whether storage answered and the
  // workspace may be changed. capacity: its limits. active(): how many decks count
  // towards the limit. sizeRefusal(deckId, content): why a deck would become too large.
  // confirmed(id, doc): a record was stored. enabled: whether new imports are allowed.
  function createTransfers({
    adapter, outbox, areas, decks, stored, area, usage, capacity, sync, ready, active, sizeRefusal, confirmed, emit,
    delay, now, elapsed, today, newId, appVersion, enabled, limits: given = {},
  }) {
    const limits = { ...LIMITS, ...given };
    const PREFIX = "app/import/";

    /* ---------- export ---------- */

    // Every stored document, [collection, id, document], as it was at one moment. A stored
    // document never changes, so when two reads in a row list the same paths, all of them
    // were there between the two reads, and nothing else was. Null if other devices keep
    // saving.
    async function snapshot() {
      let before = null;
      for (let i = 0; i < limits.reads; i++) {
        const docs = [];
        for (const kind of areas) for (const [id, raw] of await adapter.list(`app/${kind}`)) docs.push([kind, id, raw]);
        const names = docs.map(([kind, id]) => `${kind}/${id}`).sort().join("\n");
        if (names === before) return docs;
        before = names;
      }
      return null;
    }

    // The merged facts of each deck in such a snapshot, with what could not be read.
    function decksIn(docs) {
      const found = new Map();
      const add = (deckId, kind, raw) => {
        if (!found.has(deckId)) found.set(deckId, { content: D.emptyDoc(deckId), progress: D.emptyDoc(deckId), control: D.emptyDoc(deckId), problems: [] });
        const deck = found.get(deckId);
        const { doc, problems } = D.sanitize(kind, A.open(raw), deckId);
        deck.problems.push(...problems);
        if (!doc) return;
        delete doc.k;
        D.absorb(deck[kind], doc);
      };
      const imported = I.createImportArea();
      let unsure = false; // some completion record is unreadable
      for (const [kind, id, raw] of docs) {
        if (kind !== "import") {
          if (I.deckOf(id)) add(I.deckOf(id), kind, raw);
        } else if (I.isRecord(id) && !I.recordOk(raw)) unsure = true;
        else imported.add(id, raw);
      }
      for (const [id, raw] of imported.take()) {
        const { kind, doc } = I.openPart(raw);
        add(I.deckOf(id), kind, doc);
      }
      // Then any hidden part may belong to it, and must not be missing without a word.
      if (unsure) for (const id of imported.hiddenIds()) add(I.deckOf(id), "content", null);
      // Nor may a deck of an import that is not whole, also if the rest of it can be read.
      for (const deckId of imported.incomplete()) {
        if (!found.has(deckId)) add(deckId, "content", D.emptyDoc(deckId));
        found.get(deckId).incomplete = true;
      }
      for (const deck of found.values()) for (const kind of ["content", "control"]) D.prune(deck[kind]);
      return found;
    }

    const size = (map) => Object.keys(map || {}).length;
    // Nothing of it is left or was ever there: no name, no cards and no study.
    const isEmpty = ({ content, progress, problems, incomplete }) => !problems.length && !incomplete && !size(content.name) && !size(content.cards)
      && !size(progress.cards) && !size(progress.sessions);

    // Why this deck can't be part of a file, or null.
    function obstacle({ content, progress, control, problems, incomplete }) {
      if (problems.length) return { reason: "damaged", problems };
      if (incomplete) return { reason: "incomplete", problems: ["Part of an import of this deck is missing."] };
      const { deletion, cards } = R.deck(content, control);
      if (deletion?.state === "purged") return { reason: "deleted_for_good", problems: [] };
      if (deletion && deletion.state !== "deleted") return { reason: "undecided", problems: [] };
      if (cards.length > D.LIMITS.cardsPerDeck || D.byteSize(content) > D.LIMITS.contentBytes) return { reason: "too_large", problems: [] };
      const found = T.checkDeck({ content, progress, control });
      return found.problems.length ? { reason: found.damaged ? "contradictory" : "incomplete", problems: found.problems } : null;
    }

    // A name that a file may hold.
    const nameOf = ({ content, control }) => [...R.deck(content, control).name.replace(/\p{Surrogate}/gu, "")].slice(0, D.LENGTHS.name).join("");

    // The user's own work that is not confirmed yet, of these decks.
    const waitingFor = (wanted) => outbox.items().filter((item) => item.kind !== "import" && item.deckId && (!wanted || wanted.has(item.deckId)));

    // Waits for that work, but not for what failed for good, and not for ever.
    async function confirmedOrLate(wanted) {
      let late = false;
      const alarm = new Promise((resolve) => { delay(() => { late = true; resolve(); }, limits.wait); });
      for (let items; !late && ready() && (items = waitingFor(wanted).filter((item) => item.state !== "failed")).length;) {
        await Promise.race([alarm, Promise.all(items.map((item) => item.saved))]);
      }
      return waitingFor(wanted).length;
    }

    // Makes the file of some decks, or of all of them. Only from what storage holds, never
    // from what is shown. Needs storage to answer. Resolves to
    //   { ok: true, text, exportedAt, counts, complete, leftOut, gaps, unfinished }
    //     unfinished: decks whose creation was cut short; they hold nothing
    //   { ok: false, code, problems }: "not_ready", "unknown_deck", "changing" (another
    //     device is saving), "nothing_to_export" (leftOut says why), "too_large" (export
    //     single decks) or another refusal of transfer.js
    //   { ok: false, code: "partial", leftOut: [{ deckId, name, reason, problems }], unconfirmed }:
    //     nothing was made. Ask the user, naming these decks and the number of changes.
    // accept: { decks: [ids], unconfirmed: number }, what the user was shown and agreed to
    // leave out. Anything beyond it asks again.
    async function exportDecks({ deckIds = null, accept = {} } = {}) {
      if (deckIds !== null && (!Array.isArray(deckIds) || !deckIds.length)) return no("invalid", ["No deck was chosen."]);
      const wanted = deckIds && new Set(deckIds);
      if (!(await sync())) return no("not_ready");
      const unconfirmed = await confirmedOrLate(wanted);
      let docs;
      try {
        docs = await snapshot();
      } catch {
        return no("not_ready");
      }
      if (!docs) return no("changing");
      if (docs.some(([, , raw]) => D.versionOf(raw) === "newer")) return no("read_only");

      const found = decksIn(docs);
      const missing = deckIds?.find((id) => !found.has(id) && !waitingFor(new Set([id])).length);
      if (missing !== undefined) return no("unknown_deck");
      const [chosen, leftOut, unfinished] = [[], [], []];
      for (const [deckId, deck] of [...found].sort(([a], [b]) => (a < b ? -1 : 1))) {
        if (wanted && !wanted.has(deckId)) continue;
        const why = obstacle(deck);
        if (isEmpty(deck)) {
          if (!size(deck.control.deletions)) unfinished.push(deckId);
        } else if (why) leftOut.push({ deckId, name: nameOf(deck), ...why });
        else chosen.push(deck);
      }
      if (!chosen.length) return no("nothing_to_export", [], { leftOut, unconfirmed, unfinished });
      const agreed = new Set(accept.decks);
      if (leftOut.some(({ deckId }) => !agreed.has(deckId)) || unconfirmed > (accept.unconfirmed || 0)) return no("partial", [], { leftOut, unconfirmed });

      const complete = !leftOut.length && !unconfirmed;
      const exportedAt = new Date(now()).toISOString();
      const named = leftOut.map(({ deckId, name, reason }) => ({ deckId, name, reason }));
      const made = T.makeFile({ decks: chosen, appVersion, exportId: newId(), exportedAt, leftOut: named, complete });
      return made.ok ? ok({ ...made, exportedAt, complete, leftOut, unfinished }) : made;
    }

    /* ---------- import ---------- */

    const plans = new WeakMap(); // plan -> the checked file. Callers only hold figures
    let running = null; // { saved, total, stopped }

    // What the file would change here, for each deck. refusal: why it can't be chosen.
    function figures({ decks: checked }) {
      return T.preview(checked, decks).map((deck, i) => {
        const { content, figures: shown, gaps } = checked[i];
        const refusal = !["absent", "present"].includes(deck.here) ? (deck.news ? "deleted_here" : "nothing_new")
          : deck.altered ? "altered"
            : !deck.news ? "nothing_new"
              : deck.here === "present" ? sizeRefusal(deck.deckId, content)?.code || null : null;
        return { ...deck, figures: shown, gaps, refusal };
      });
    }
    function planFor(file) {
      const { source, appVersion: madeWith, exportId, exportedAt, complete, leftOut, counts, unfinished } = file;
      const plan = D.copy({ source, appVersion: madeWith, exportId, exportedAt, complete, leftOut, counts, unfinished, decks: figures(file) });
      plans.set(plan, file);
      return plan;
    }

    // Checks a file and works out the preview. Writes nothing. Resolves to { ok: true, plan }
    // or to a refusal of transfer.js, "not_ready" or "disabled".
    async function planImport(text) {
      if (!enabled) return no("disabled");
      const file = T.readFile(text);
      if (!file.ok) return file;
      return (await sync()) ? ok({ plan: planFor(file) }) : no("not_ready");
    }

    // The cards of one deck of a plan as the file has them, for the user to compare, or null.
    function importCards(plan, deckId) {
      const deck = plans.get(plan)?.decks.find((one) => one.deckId === deckId);
      return deck ? D.copy(R.deck(deck.content).cards.map(({ card }) => ({ front: card.front, back: card.back, distractors: card.distractors || null }))) : null;
    }

    // Whether the plan still holds, on a view just read. Null, or the refusal.
    async function recheck(plan, file, ids) {
      if (!(await sync())) return no("not_ready");
      const next = planFor(file);
      const of = ({ decks: all }) => all.filter(({ deckId }) => ids.includes(deckId));
      if (D.canonical(of(next)) !== D.canonical(of(plan))) return no("changed", [], { plan: next });
      const refused = of(plan).find(({ refusal }) => refusal);
      if (refused) return no(refused.refusal, [], { deckId: refused.deckId });
      const added = of(plan).filter(({ here, deleted }) => here === "absent" && !deleted).length;
      return added && active() + added > D.LIMITS.decks ? no("limit_decks") : null;
    }

    // Why these documents don't fit, or null. Everything that is stored counts, also what
    // other imports left unfinished. This limits what one device starts, on what it has
    // just read: two devices that start at once can pass a limit together.
    // So an import that has begun is not held to the shared limits. Otherwise two that were
    // cut short could each refuse to finish because of the other, for good: hidden parts
    // can't be removed. It only has to leave the space for upkeep and deletion.
    function noRoomFor(parts, record) {
      const sum = (items) => ({ bytes: items.reduce((total, item) => total + item, 0), documents: items.length });
      const own = new Set(parts.map(({ id }) => id));
      const isNew = ({ id }) => !stored.has(PREFIX + id);
      const news = sum([...parts, record].filter(isNew).map(({ doc }) => D.byteSize(doc)));
      const others = sum(area.hiddenIds().filter((id) => !own.has(id)).map((id) => stored.get(PREFIX + id)?.bytes || 0));
      const mine = sum(parts.filter(({ id }) => !area.isShown(id)).map(({ doc }) => D.byteSize(doc)));
      const all = sum([...stored.values()].filter(({ kind }) => kind === "import").map(({ bytes }) => bytes));
      const begun = parts.some(({ id }) => (stored.has(PREFIX + id) || area.isListed(id)) && !area.isShown(id));
      if (begun && !parts.some(isNew)) return null; // only the record is missing
      if (begun) Object.assign(others, { bytes: 0, documents: 0 });
      if (others.bytes + mine.bytes > limits.unfinishedBytes || others.documents + mine.documents > limits.unfinishedDocuments) return no("limit_unfinished_imports");
      if (!begun && (all.bytes + news.bytes > limits.areaBytes || all.documents + news.documents > limits.areaDocuments)) return no("limit_imports");
      const { bytes, documents, level } = usage();
      const share = Math.max((bytes + news.bytes) / capacity.bytes, (documents + news.documents) / capacity.documents);
      const limit = begun ? capacity.reserve : limits.startShare;
      return level === "full" || share >= limit ? no("storage_restricted", [], { begun, share, limit }) : null;
    }

    // Whether storage holds another document under the path of one of these parts. That
    // can only be damage, and nothing stored is ever replaced.
    const differs = (parts) => parts.some(({ id, doc }) => area.hidden(id) !== undefined && D.canonical(area.hidden(id)) !== D.canonical(doc));

    // Sends the parts through the save queue, a few at a time. Resolves to null once all
    // are confirmed, or to the refusal.
    async function send(parts) {
      let failure = null;
      const left = [...parts];
      const worker = async () => {
        for (let part; !failure && !running.stopped && ready() && (part = left.shift());) {
          const item = outbox.adopt({ kind: "import", deckId: I.deckOf(part.id), path: PREFIX + part.id, body: part.doc });
          outbox.pump();
          if (await item.saved === "confirmed") {
            running.saved += 1;
            emit();
          } else failure ||= no({ quota_exceeded: "storage_full", revoked: "revoked" }[item.code] || "not_saved", item.code ? [item.code] : []);
        }
      };
      await Promise.all(Array.from({ length: limits.writes }, worker));
      if (running.stopped) return no("stopped");
      return failure || (ready() ? null : no("not_ready"));
    }

    // The record is not queued: a queued one could be sent long after the check before it.
    // Null once it is stored, or the refusal. The limits are not asked again: everything
    // else is stored by now, and refusing would only leave it hidden.
    async function finish(record) {
      try {
        await adapter.set(PREFIX + record.id, record.doc);
        confirmed(record.id, record.doc);
        return null;
      } catch (error) {
        // A failed answer does not mean that it was not stored.
        if ((await sync()) && area.hasRecord(record.id)) return null;
        return no(error?.code === "quota_exceeded" ? "storage_full" : "interrupted");
      }
    }

    async function run(plan, file, ids) {
      const before = await recheck(plan, file, ids);
      if (before) return before;
      const shown = new Map(plan.decks.map((deck) => [deck.deckId, deck]));
      const cut = file.decks.filter(({ deckId }) => ids.includes(deckId)).map((deck) => I.partsOf(deck, { withControl: shown.get(deck.deckId).here === "absent" }));
      if (cut.includes(null)) return no("too_large");
      const parts = cut.flat();
      const record = I.recordOf({ parts: parts.map(({ id }) => id), imported: today(), exported: file.exportedAt, source: file.source });
      if (differs(parts)) return no("import_damaged");
      const full = noRoomFor(parts, record);
      if (full) return full;

      const missing = parts.filter(({ id }) => !stored.has(PREFIX + id));
      Object.assign(running, { saved: parts.length - missing.length, total: parts.length });
      emit();
      const failed = await send(missing);
      if (failed) return failed;
      const after = await recheck(plan, file, ids);
      if (after) return after;
      if (running.stopped) return no("stopped");
      // Read back: every part is stored exactly as it was made.
      if (differs(parts)) return no("import_damaged");
      if (!parts.every(({ id }) => stored.has(PREFIX + id))) return no("interrupted");
      return (await finish(record)) || ok({ decks: ids.slice(), imported: record.doc.imported });
    }

    // Adds the chosen decks of a plan, all or none. Call only after the user saw the plan
    // and chose: decks lists each deck to add or update. compared: the user compared the
    // figures of a file from an older copy with that copy.
    // Resolves to { ok: true, decks, imported } once everything is stored and visible.
    // Any refusal leaves the workspace as it was; the same file continues where it stopped.
    // "changed" comes with a new `plan` to show. "interrupted" is not certain: the last
    // step may still arrive.
    async function importDecks(plan, { decks: ids, compared = false } = {}) {
      if (!enabled) return no("disabled");
      const file = plans.get(plan);
      if (!file || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length
        || !ids.every((id) => file.decks.some(({ deckId }) => deckId === id))) return no("invalid", ["No deck of this file was chosen."]);
      if (file.source === "older_copy" && compared !== true) return no("not_compared");
      if (running) return no("busy");
      running = { saved: 0, total: 0, stopped: false };
      try {
        return await run(plan, file, ids);
      } finally {
        clear();
        running = null;
        emit();
      }
    }

    // Parts that wait to be sent are dropped: the file is their copy.
    const clear = () => outbox.cancel((item) => item.kind === "import");
    function stopImport() {
      if (!running || running.stopped) return;
      running.stopped = true;
      clear();
      emit();
    }

    // For status(): the import under way here, and what unfinished ones left in storage,
    // also decks of a finished one that is not whole here.
    function progress() {
      const ids = area.hiddenIds().filter((id) => stored.has(PREFIX + id));
      const sent = running ? outbox.items().filter((item) => item.kind === "import") : [];
      return {
        running: running && {
          saved: running.saved, total: running.total, stopping: running.stopped,
          retrying: sent.some((item) => item.state === "retrying"),
          waitingMs: sent.length ? elapsed() - Math.min(...sent.map((item) => item.since)) : 0,
        },
        unfinished: { decks: [...new Set([...ids.map(I.deckOf), ...area.incomplete()])], documents: ids.length, bytes: ids.reduce((sum, id) => sum + stored.get(PREFIX + id).bytes, 0) },
      };
    }

    return { exportDecks, planImport, importCards, importDecks, stopImport, progress };
  }

  const api = { createTransfers, LIMITS };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).transfers = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
