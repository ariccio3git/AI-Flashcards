// The personal workspace: synchronising, saving and every change to stored data.
// Layout, rules and guarantees: docs/storage.md.
//
// Every saved change is a new document that is never written again, holding only the
// facts it adds. So a late, repeated or reordered write can only restore facts that
// are still true (D-06).
//
// All card changes go through this file. Callers receive copies only.
// The platform is reached only through the adapter (D-04).
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const cards = node ? require("../core/cards.js") : root.Flashcards.cards;
  const sessions = node ? require("../core/session.js") : root.Flashcards.session;
  const D = node ? require("../core/documents.js") : root.Flashcards.documents;
  const R = node ? require("../core/resolve.js") : root.Flashcards.resolve;
  const A = node ? require("../core/archive.js") : root.Flashcards.archive;
  const I = node ? require("../core/import-area.js") : root.Flashcards.importArea;
  const { createOutbox, STUCK, LONGEST_CHECK } = node ? require("./outbox.js") : root.Flashcards.outbox;
  const { createMaintenance } = node ? require("./maintenance.js") : root.Flashcards.maintenance;
  const { createTransfers } = node ? require("./transfers.js") : root.Flashcards.transfers;

  const ok = (extra) => ({ ok: true, ...extra });
  const no = (code, problems = []) => ({ ok: false, code, problems });
  const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
  // Deletion marks are read first, so a deleted deck is never shown. A deck's
  // progress is written before its content, so content is read before progress.
  const KINDS = ["control", "content", "progress"];
  // The import area is read before every area that its facts may move to later, also its
  // deletion marks: in another order a deck, or its deletion, could be missed.
  const AREAS = ["import", ...KINDS];

  // recovery: see recovery.js, or null. delay: a timer, for tests.
  // now: the wall clock. elapsed: running time in ms, which no clock change affects.
  // maintenance: { compaction, purge, automatic }. Everything that deletes documents.
  // Off by default, and refused on real data until accepted (docs/storage.md
  // "Maintenance"). purge: deleteForever() and sweep(). automatic: upkeep by itself.
  // imports: false switches new imports off, for a rollback build. Earlier ones are read
  // all the same. importLimits: see transfers.js.
  function createWorkspace({
    adapter, today, now = () => Date.now(), elapsed = () => performance.now(), random = Math.random, appVersion,
    reservedDeckIds = [], recovery = null, maintenance = {}, capacity = {}, imports = true, importLimits = {},
    delay = (work, ms) => { setTimeout(work, ms); },
  }) {
    const reserved = new Set(reservedDeckIds); // sample decks are never stored (D-02)
    const limits = { ...D.CAPACITY, ...capacity };
    const randomId = () => Array.from({ length: 10 }, () => ALPHABET[Math.floor(random() * 36)]).join("");
    const writer = randomId();
    let serial = 0;
    const newId = () => `${writer}-${(serial++).toString(36)}`;

    const decks = new Map(); // deckId -> { content, progress, control, has }
    const damaged = new Map(); // path -> { deckId, kind, problems }
    const merged = new Set(); // paths whose facts are here; documents never change
    const stored = new Map(); // path -> { kind, deckId, bytes, generation, since }, known to be saved
    const startSaved = new Set(); // sessions whose start is known to be saved
    const area = I.createImportArea(); // what is known of the import area
    const importedMarks = new Map(); // deckId -> the deletion marks that came with imports
    const workspaces = new Set(); // ids this workspace is known by, see adoptUnsaved()
    const listeners = new Set();
    let state = "new";
    let held = []; // unsaved work found on this device that waits for the user
    let broken = []; // copies on this device that cannot be read: { path, raw }
    let marked = null; // this instance's own id for a workspace that has none
    let full = false; // the platform refused a write for lack of space
    let clock = 0; // counts reads and saves, to put them in order

    /* ---------- the merged view ---------- */

    function entry(deckId) {
      if (!decks.has(deckId)) {
        decks.set(deckId, { content: D.emptyDoc(deckId), progress: D.emptyDoc(deckId), control: D.emptyDoc(deckId), has: {} });
      }
      return decks.get(deckId);
    }

    const emit = () => { for (const listener of listeners) listener(); };

    const pathOf = (kind, id) => `app/${kind}/${id}`;

    function note(path, kind, doc) {
      stored.set(path, { kind, deckId: doc.deckId, bytes: D.byteSize(doc), generation: D.generationOf(doc), since: ++clock });
      noteStarts(doc);
    }
    function noteStarts(doc) {
      for (const [id, session] of Object.entries(doc.sessions || {})) if (session && session.start) startSaved.add(id);
    }

    // Notes a document of the import area, as read from storage. Its facts count only once
    // showImports() finds a completion record that lists it.
    function takeImport(id, raw) {
      const path = pathOf("import", id);
      if (merged.has(path)) return false;
      if (D.versionOf(raw) === "newer") {
        state = "read_only";
        return true;
      }
      if (I.isRecord(id)) {
        merged.add(path);
        if (!I.recordOk(raw)) {
          damaged.set(path, { deckId: "", kind: "import", problems: ["Damaged: the record of an import."] });
          return true;
        }
      }
      area.add(id, raw);
      return false;
    }

    // Merges what finished imports list. Call only after a complete read of the area, so
    // that an import appears whole or not at all.
    function showImports() {
      const found = area.take();
      for (const [id, raw] of found) {
        const { kind, doc } = I.openPart(raw);
        merge(kind, I.deckOf(id), doc, pathOf("import", id));
        if (kind !== "control" || !doc) continue;
        const { doc: marks } = D.sanitize(kind, doc, I.deckOf(id));
        if (!marks) continue;
        delete marks.k;
        importedMarks.set(I.deckOf(id), D.absorb(importedMarks.get(I.deckOf(id)) || D.emptyDoc(I.deckOf(id)), marks));
      }
      return found.length > 0;
    }

    // Merges one document. Returns whether anything was new. known: it was read from
    // storage, not from a cache or a notification.
    function take(kind, id, raw, known = false) {
      if (kind === "import") return takeImport(id, raw);
      const path = pathOf(kind, id);
      if (merged.has(path)) return false;
      const [deckId] = id.split("~");
      if (D.versionOf(raw) === "newer") {
        state = "read_only";
        return true;
      }
      merge(kind, deckId, raw, path, known);
      return true;
    }

    // known: also remember which sessions have a stored start. Not for imports: a session
    // that goes on after an import gets its start stored again beside its answers, so that
    // the ordinary documents are complete without the import area.
    function merge(kind, deckId, raw, path, known = false) {
      const { doc, problems } = D.sanitize(kind, A.open(raw), deckId);
      if (problems.length) damaged.set(path, { deckId, kind, problems });
      merged.add(path);
      if (!deckId) {
        for (const mark of Object.keys((doc && doc.workspaces) || {})) workspaces.add(mark);
        return;
      }
      const deck = entry(deckId);
      if (doc) {
        delete doc.k;
        if (known) noteStarts(doc);
        D.absorb(deck[kind], doc);
        if (kind !== "progress") D.prune(deck[kind]);
        deck.has[kind] = true;
      }
    }

    // Reads what is stored now, never a cached copy. Fails as a whole: an unanswered
    // read does not prove there is no data. Merging only adds, so a slow, outdated
    // read cannot undo anything newer.
    async function read(kind) {
      const began = ++clock;
      const found = await adapter.list(`app/${kind}`);
      const paths = new Set();
      let changed = false;
      for (const [id, raw] of found) {
        const path = pathOf(kind, id);
        paths.add(path);
        if (take(kind, id, raw, true)) changed = true;
        if (state === "read_only") continue;
        if (!stored.has(path)) note(path, kind, D.isObject(raw) ? { ...raw, deckId: id.split("~")[0] } : { deckId: id.split("~")[0] });
      }
      if (kind === "import" && state !== "read_only" && showImports()) changed = true;
      for (const [path, known] of stored) {
        if (known.kind === kind && known.since < began && !paths.has(path)) {
          stored.delete(path);
          damaged.delete(path);
        }
      }
      return changed;
    }

    let running = null;
    let queued = null;

    // Brings in what other devices saved, and sends waiting work without waiting for
    // it. Never discards anything held here. Calls made meanwhile share one more read.
    function sync() {
      if (running) return (queued ||= running.then(() => { queued = null; return sync(); }));
      running = (async () => {
        const before = state;
        try {
          let changed = false;
          for (const kind of AREAS) if (await read(kind)) changed = true;
          const regained = !lastSync;
          lastSync = true; // before anyone is told
          if (state === "new" || state === "load_failed") state = "ready";
          adoptUnsaved();
          dropPurged();
          // Also when nothing is stored yet, and when storage answers again.
          if (changed || regained || state !== "ready" || state !== before) emit();
          if (state === "ready") outbox.retry({ automatic: true });
        } catch (error) {
          if (["revoked", "not_granted", "capability_disabled", "capability_removed"].includes(error && error.code)) state = "revoked";
          else if (state === "new") state = "load_failed";
          lastSync = false;
          emit();
          throw error;
        }
      })().then(() => {}, () => {}).then(() => {
        running = null;
        return status();
      });
      return running;
    }
    let lastSync = true;

    // Keeps the view up to date: changes as they arrive, and a full read whenever the
    // app returns to the foreground or the connection comes back. Returns a stop
    // function. A cached or repeated notification carries only facts, so it is safe to
    // merge, but it proves nothing about what is stored or missing.
    function watch() {
      let stopped = false;
      const stops = new Map();
      let failures = 0;
      const refresh = async () => {
        await sync();
        if (stopped || state === "revoked") return;
        failures = lastSync ? 0 : failures + 1;
        if (failures) delay(() => { if (!stopped) refresh(); }, Math.min(60000, 2000 * 2 ** (failures - 1)));
        else {
          upkeep.finishRestores();
          upkeep.later();
        }
      };
      const listen = (kind) => {
        if (stopped || !adapter.subscribe) return;
        stops.set(kind, adapter.subscribe(`app/${kind}`, (id, raw) => {
          // A removed document was compacted or purged; its facts stay true.
          if (raw === undefined || (state !== "ready" && state !== "read_only")) return;
          // An import appears only after a read: a notification can come before the rest
          // of its parts, or before it is stored at all.
          if (kind === "import") {
            if (!merged.has(pathOf(kind, id)) && (I.isRecord(id) || area.isListed(id) || D.versionOf(raw) === "newer")) sync();
            return;
          }
          if (take(kind, id, raw)) emit();
        }, (code) => {
          if (stopped || code === "revoked") return;
          delay(() => { listen(kind); if (!stopped) refresh(); }, 5000);
        }));
      };
      AREAS.forEach(listen);
      const resumed = adapter.onResume ? adapter.onResume(refresh) : null;
      // Repeats unanswered writes while the app simply stays open. It reads first, so
      // nothing is repeated offline, unless a read is itself without an answer.
      let checks = 0; // in a row that found an unanswered write
      let planned = null;
      const guard = () => {
        const left = stopped ? null : outbox.untilRepeat();
        if (left === null) {
          if (checks) planned = null; // a long wait does not apply to later work
          checks = 0;
        } else if (!planned) {
          const plan = planned = {};
          delay(() => {
            if (planned !== plan) return;
            planned = null;
            if (stopped) return;
            if (outbox.untilRepeat() === 0) {
              checks += 1;
              if (running) outbox.retry({ automatic: true });
              else sync();
            } else checks = 0;
            guard();
          }, Math.max(left, checks ? Math.min(LONGEST_CHECK, STUCK * 2 ** checks) : 0));
        }
      };
      listeners.add(guard);
      guard();
      if (state === "ready") {
        upkeep.finishRestores();
        upkeep.later();
      } else refresh();
      return () => {
        stopped = true;
        listeners.delete(guard);
        stops.forEach((stop) => stop());
        if (resumed) resumed();
      };
    }

    /* ---------- saving ---------- */

    const outbox = createOutbox({
      adapter, now, elapsed, random, delay,
      identity(kind, deckId) {
        const id = newId();
        return { path: pathOf(kind, `${deckId}~${id}`), k: D.sortKey(0, id) };
      },
      // The file is the copy of an import.
      remember: ({ kind, path, body }) => kind !== "import" && !!recovery && recovery.save({ path, doc: body, workspace: mark() }),
      forget: ({ path }) => { if (recovery) recovery.remove(path); },
      open: () => state === "ready",
      lost: () => state === "revoked",
      onSaved({ kind, path, body }) {
        full = false;
        if (kind === "import") takeImport(path.split("/")[2], body);
        else merged.add(path);
        note(path, kind, body);
      },
      onChange() {
        // A large part that did not fit says little about one answer.
        if (ownItems().some((item) => item.code === "quota_exceeded")) full = true;
        emit();
      },
      onRevoked: () => { state = "revoked"; },
    });

    // The user's own changes that wait to be saved, without the parts of an import.
    const ownItems = () => outbox.items().filter((item) => item.kind !== "import");

    const upkeep = createMaintenance({
      adapter, enabled: maintenance, stored, damaged, decks, random, delay, today, newId,
      refresh: async () => { await sync(); return lastSync && state === "ready"; },
      keep(path, kind, doc) {
        merged.add(path);
        note(path, kind, doc);
      },
      adopt(kind, id, doc) {
        full = false;
        take(kind, id, doc, true);
        note(pathOf(kind, id), kind, doc);
        dropPurged();
        emit();
      },
      view(deckId) {
        const deck = entry(deckId);
        const view = viewOf(deck);
        return { status: statusOf(deckId, view), deletion: view.deletion, content: deck.content, unreadable: unreadable(deckId) };
      },
      mayRestore: (deckId) => open(deckId, RESTORABLE).refusal || null,
      // Asked again after the fresh read, which may have brought a change the user has
      // not seen, a restored deck, or another device's permanent deletion.
      mayErase(deckId, shown, seen) {
        const { found, refusal } = open(deckId, ERASABLE);
        if (refusal) return refusal;
        if (found === "unresolved") {
          // Unreadable marks cannot be decided on: only recoverDeck() is left.
          const problems = problemsOf(deckId, "control");
          if (shown !== found || problems.length) return no(found, problems);
          if (seenOf(deckId).some((id) => !seen.includes(id))) return no("deletion_conflict");
        }
        return outbox.items().some((item) => item.kind === "control" && item.deckId === deckId) ? no("not_saved") : null;
      },
      idle: () => state === "ready" && !outbox.items().length,
      level: () => usage().level,
      imported: () => importedMarks,
    });

    const transfers = createTransfers({
      adapter, outbox, areas: AREAS, decks, stored, area, usage, capacity: limits, delay, now, today, newId: randomId, appVersion, emit,
      enabled: imports === true, limits: importLimits,
      ready: () => state === "ready",
      sync: async () => { await sync(); return lastSync && state === "ready"; },
      active: () => list().filter((d) => !UNCOUNTED.includes(d.status)).length,
      sizeRefusal: (deckId, facts) => sizeRefusal(deckId, facts),
      confirmed(id, doc) {
        takeImport(id, doc);
        note(pathOf("import", id), "import", doc);
        showImports();
        emit();
      },
    });
    // Nothing more is sent then, and an import must not wait for ever.
    listeners.add(() => { if (state === "read_only") transfers.stopImport(); });

    // The workspace's id, made with the first change if it has none. It keeps unsaved
    // work found on a device from being sent to another copy of the app.
    const mark = () => [...workspaces].sort()[0] || marked;
    function markWorkspace() {
      if (mark()) return;
      marked = randomId();
      outbox.add({ kind: "control", deckId: "", facts: { workspaces: { [marked]: 1 } } });
    }

    // The kind, deck and id of a document of unsaved work, or null if this version
    // cannot use it: damaged, too large or from another version.
    function usable(path, doc) {
      const [app, kind, id, more] = String(path).split("/");
      const deckId = String(id).split("~")[0];
      if (app !== "app" || more !== undefined || !KINDS.includes(kind) || !/^[A-Za-z0-9_~-]+$/.test(id)) return null;
      try {
        if (D.versionOf(doc) !== "current" || doc.deckId !== deckId || D.byteSize(doc) > D.LIMITS.documentBytes) return null;
        return D.sanitize(kind, A.open(doc), deckId).problems.length ? null : { kind, deckId, id };
      } catch {
        return null;
      }
    }

    const waitingHere = (path) => outbox.items().some((item) => item.path === path || item.parts?.some((part) => part.path === path));

    const ownWork = (workspace) => !!workspace && (workspaces.has(workspace) || workspace === marked);
    const heldNow = () => JSON.stringify([held.map((found) => [found.path, found.usable]), broken.map((found) => found.path)]);

    // Work a previous launch on this device could not confirm. What cannot be shown to
    // belong here, or cannot be used, is held. reviewed: the paths the user chose to
    // recover; nothing else of unknown origin is taken.
    function adoptUnsaved(reviewed = null) {
      if (!recovery || (state !== "ready" && state !== "read_only")) return [];
      const adopted = [];
      const before = heldNow();
      held = [];
      broken = (recovery.unreadable?.() || []).filter(({ path }) => !waitingHere(path));
      for (const found of recovery.entries()) {
        if (waitingHere(found.path)) continue;
        if (stored.has(found.path)) {
          recovery.remove(found.path);
          continue;
        }
        const known = usable(found.path, found.doc);
        const own = ownWork(found.workspace);
        if (!known || state !== "ready" || !(own || reviewed?.has(found.path))) {
          held.push({ ...found, usable: !!known });
          continue;
        }
        const { kind, deckId, id } = known;
        if (!own) {
          // The id of the workspace it came from stays behind: taking it over would let
          // work that the user never saw pass as this workspace's later.
          if (!deckId) {
            recovery.remove(found.path);
            continue;
          }
          markWorkspace();
        }
        take(kind, id, found.doc);
        const item = outbox.adopt({ kind, deckId, path: found.path, body: D.copy(found.doc) });
        if (item) adopted.push(item);
      }
      if (adopted.length || heldNow() !== before) emit();
      return adopted;
    }

    const isPurged = (deckId) => decks.has(deckId) && deletionOf(deckId)?.state === "purged";

    // Card text of a permanently deleted deck is dropped, here and from the copy of
    // unsaved work on this device. Unsaved study still counts in history.
    function dropPurged() {
      outbox.cancel((item) => item.kind === "content" && isPurged(item.deckId));
      for (const [deckId, deck] of decks) if (isPurged(deckId)) deck.content = D.emptyDoc(deckId);
    }

    // What is known to be stored, plus what waits to be. An estimate: the platform
    // does not report its own figures to the app.
    function usage() {
      let bytes = 0;
      for (const item of stored.values()) bytes += item.bytes;
      const waiting = outbox.items();
      for (const item of waiting) bytes += item.bytes;
      const documents = stored.size + waiting.length;
      const share = Math.max(bytes / limits.bytes, documents / limits.documents);
      const level = full ? "full" : share >= limits.reserve ? "reserved" : share >= limits.restrict ? "restricted" : share >= limits.warn ? "warning" : "ok";
      return { bytes, documents, share, level };
    }

    // Why the change does not fit, or null. New cards stop first. Study and edits stop
    // before the space needed for upkeep, deletion and ending sessions is used.
    function noRoom(adds = false) {
      const { level } = usage();
      if (level === "full" || level === "reserved") return no("storage_reserved");
      return adds && level === "restricted" ? no("storage_restricted") : null;
    }

    // state, and how the user's work stands: `saving` was sent or waits its turn,
    // `retrying` failed and will be repeated by itself, `failed` needs retry().
    // `recoverable` counts items that also have a copy on this device: a chance, not a
    // promise. `waitingMs`: running time since the oldest change. Sleep may be missing.
    // `imports`: { running: { saved, total } or null, unfinished: { decks, documents, bytes } }.
    function status() {
      const items = ownItems();
      const failed = items.filter((item) => item.state === "failed");
      return {
        state,
        unsaved: items.length,
        saving: items.filter((item) => item.state === "sending" || item.state === "waiting").length,
        retrying: items.filter((item) => item.state === "retrying").length,
        waitingMs: items.length ? elapsed() - Math.min(...items.map((item) => item.since)) : 0,
        failures: failed.map((item) => ({ deckId: item.deckId, code: item.code })),
        recoverable: items.filter((item) => item.safe).length,
        held: held.length + broken.length,
        reachable: lastSync, // whether storage answered the last read
        usage: usage(),
        canDeleteForever: upkeep.allowed("purge"),
        canImport: imports === true,
        imports: transfers.progress(),
      };
    }

    // Records facts: visible here at once, saved in the background. Returns the work
    // that must be confirmed. `after` must be saved before the first of it.
    function author(kind, deckId, facts, after = []) {
      markWorkspace();
      const deck = entry(deckId);
      const body = D.copy(facts);
      deck.has[kind] = true;
      D.absorb(deck[kind], body);
      if (kind !== "progress") D.prune(deck[kind]);
      const dress = (part) => ({ schemaVersion: D.SCHEMA_VERSION, deckId, k: D.sortKey(0, newId()), ...part });
      const [first, ...rest] = A.split(kind, body, dress, D.LIMITS.documentBytes - 64); // ids may grow a little
      // The first part names the deck. It goes last, so that no device sees a deck
      // with only some of its cards.
      const others = rest.map((part) => outbox.add({ kind, deckId, facts: part, after }));
      return [...others, outbox.add({ kind, deckId, facts: first, after: [...after, ...others] })];
    }

    // Repeats everything unsaved now, including what failed for good.
    function retry() {
      full = false;
      outbox.retry();
      emit();
      return status();
    }

    // Resolves when nothing is on its way or waiting to be sent.
    async function flush() {
      for (let items; (items = outbox.items().filter((item) => item.state !== "failed")).length && state === "ready";) {
        await Promise.all(items.map((item) => item.saved));
      }
      return status();
    }

    // A change result. `saved` resolves to "confirmed", or to "failed" when repeating
    // it cannot help; until then the change is pending. Nothing pending is ever lost
    // from memory while the app stays open.
    function done(work, extra) {
      outbox.pump();
      emit();
      const saved = Promise.all(work.map((item) => item.saved)).then((all) => (all.every((one) => one === "confirmed") ? "confirmed" : "failed"));
      return ok({ ...extra, saved });
    }

    /* ---------- unsaved work, for the user ---------- */

    const RECOVERY_FORMAT = "ai-flashcards-unsaved";

    const asFile = (more) => D.copy({
      format: RECOVERY_FORMAT,
      schemaVersion: D.SCHEMA_VERSION,
      workspaces: [...new Set([...workspaces, ...(marked ? [marked] : [])])],
      ...more,
    });
    const entryOf = ({ path, doc, workspace }) => ({ path, doc, workspace });

    // This workspace's unsaved work, as a file the user can keep. Contains card text.
    // Held work is exported on its own.
    const exportUnsaved = () => asFile({
      entries: ownItems().map(({ path, body }) => ({ path, doc: body, workspace: mark() })),
    });

    // Held work. `entries` can be imported again; what this version cannot use is kept
    // as it was found, in `other` and `unreadable`.
    const exportHeld = () => asFile({
      entries: held.filter((found) => found.usable).map(entryOf),
      other: held.filter((found) => !found.usable).map(entryOf),
      unreadable: broken,
    });

    // What is held, in figures. paths: names what was shown, for discardHeld().
    function heldWork() {
      const ready = held.filter((found) => found.usable);
      const count = (kind, read) => ready.filter(({ path }) => path.startsWith(`app/${kind}/`)).reduce((sum, { doc }) => sum + read(doc), 0);
      const sizeOf = (value) => (D.isObject(value) ? Object.keys(value).length : 0);
      return {
        recoverable: ready.length,
        other: held.length - ready.length + broken.length,
        cards: count("content", (doc) => sizeOf(doc.cards)),
        answers: count("progress", (doc) => Object.values(doc.sessions || {}).reduce((sum, one) => sum + sizeOf(one?.answers), 0)),
        eligible: ready.map((found) => found.path), // what keepHeld() may be given
        paths: [...held, ...broken].map((found) => found.path),
      };
    }

    // Adds the work in such a file to the same workspace. Doing it twice changes nothing.
    // A workspace whose own id was never confirmed cannot be told apart from another:
    // its file is added only if the user confirms, with `confirmed`.
    function importUnsaved(file, { confirmed = false } = {}) {
      const refusal = closed();
      if (refusal) return refusal;
      if (!D.isObject(file) || file.format !== RECOVERY_FORMAT || !Array.isArray(file.entries)) return no("invalid", ["Not a file of unsaved work."]);
      const work = [];
      // Ids of workspaces whose own id is part of the unsaved work in this file.
      const unstored = new Set(file.entries.flatMap((found) => (String(found?.path).startsWith("app/control/~") ? Object.keys(found.doc?.workspaces || {}) : [])));
      let unknown = false;
      for (const found of file.entries) {
        const known = usable(found && found.path, found && found.doc);
        if (!known) return no("invalid", ["The file is damaged."]);
        if (!ownWork(found.workspace)) {
          if (!unstored.has(found.workspace)) return no("other_workspace");
          unknown = true;
          if (!known.deckId) continue; // that workspace's id stays behind, as for held work
        }
        if (!stored.has(found.path) && !waitingHere(found.path)) work.push({ ...known, path: found.path, body: D.copy(found.doc) });
      }
      if (unknown && work.length) {
        if (!confirmed) return no("unknown_origin");
        markWorkspace();
      }
      return done(work.map((one) => {
        take(one.kind, one.id, one.body);
        return outbox.adopt(one);
      }).filter(Boolean), { added: work.length });
    }

    // Work on this device that cannot be shown to belong to this workspace, for
    // example from a first launch that never reached storage. Call only after the user
    // chose: keep it here, or remove it from the device.
    // paths: the entries the user reviewed and confirmed (heldWork().eligible). Work
    // found since, and what cannot be used, stays held.
    const keepHeld = (paths) => closed() || (Array.isArray(paths) ? done(adoptUnsaved(new Set(paths))) : no("not_confirmed"));
    // paths: what the user was shown (heldWork().paths), so that nothing found since
    // is removed unseen. All held work if omitted.
    function discardHeld(paths) {
      const gone = (found) => !paths || paths.includes(found.path);
      [...held, ...broken].filter(gone).forEach(({ path }) => recovery.remove(path));
      held = held.filter((found) => !gone(found));
      broken = broken.filter((found) => !gone(found));
      emit();
      return ok();
    }

    /* ---------- reading ---------- */

    const problemsOf = (deckId, kind) => [...damaged.values()]
      .filter((d) => d.deckId === deckId && (!kind || d.kind === kind)).flatMap((d) => d.problems);

    const hasProgress = (progress) => Object.keys(progress.cards || {}).length + Object.keys(progress.sessions || {}).length > 0;

    // Damaged content documents, by the name they are stored under.
    const unreadable = (deckId) => [...damaged].filter(([, d]) => d.deckId === deckId && d.kind === "content").map(([path]) => path.split("/")[2]);
    // What a deletion made now has seen.
    const seenOf = (deckId) => [...R.contentIds(decks.get(deckId).content), ...unreadable(deckId)];

    const trouble = (deckId) => ({ damaged: problemsOf(deckId, "control").length > 0, unreadable: unreadable(deckId) });
    const viewOf = (deck) => R.deck(deck.content, deck.control, trouble(deck.content.deckId));
    const deletionOf = (deckId) => R.deletion(decks.get(deckId).content, decks.get(deckId).control, trouble(deckId));

    function statusOf(deckId, view) {
      const deck = decks.get(deckId);
      if (state === "read_only") return "newer_version";
      if (view.deletion) return view.deletion.state;
      if (!deck.has.content || !view.name) {
        if (problemsOf(deckId, "content").length) return "content_damaged";
        return hasProgress(deck.progress) ? "content_missing" : "unfinished";
      }
      if (!deck.has.progress) return problemsOf(deckId, "progress").length ? "progress_damaged" : "progress_missing";
      return "ready";
    }

    const list = () => [...decks.keys()].map((deckId) => {
      const view = viewOf(decks.get(deckId));
      return { deckId, name: view.name, status: statusOf(deckId, view), deleted: view.deletion ? view.deletion.date : null, unseen: view.deletion ? view.deletion.unseen : 0 };
    });

    // A copy of the deck as it now stands, with learning state for each card.
    function get(deckId) {
      const deck = decks.get(deckId);
      if (!deck) return null;
      const view = viewOf(deck);
      const status = statusOf(deckId, view);
      return D.copy({
        deckId,
        status,
        name: view.name,
        otherNames: view.otherNames,
        created: view.created,
        cards: view.cards.map((c) => {
          const learned = R.learning(deck.progress, c.id, c.rev);
          // Whether choosing this version gives up progress that is shown now.
          const startsAgain = (choice) => c.conflict.kind === "text" && !choice.deleted && !!learned.state
            && !R.version(deck.content.cards[c.id], choice.id).sameRevision;
          return {
            ...c.card,
            conflict: c.conflict && { ...c.conflict, choices: c.conflict.choices.map((choice) => (startsAgain(choice) ? { ...choice, startsAgain: true } : choice)) },
            otherNotes: c.otherNotes,
            version: c.version,
            revision: c.rev,
            state: learned.state,
            progressDamaged: learned.damaged.length > 0,
          };
        }),
        unsavedChanges: ownItems().some((item) => item.deckId === deckId),
        problems: problemsOf(deckId),
        imports: area.importsOf(deckId), // [{ imported, exported, source }], latest first
      });
    }

    // Past sessions, also of a deleted deck, unless the user removed them.
    function history(deckId) {
      const deck = decks.get(deckId);
      if (!deck) return null;
      return D.copy(R.history(isPurged(deckId) && R.historyGone(deck.control) ? D.emptyDoc(deckId) : deck.progress));
    }

    /* ---------- changes ---------- */

    // Why nothing may be changed now, or null. A revoked workspace still accepts
    // changes in memory so that they can be exported; nothing more is written.
    const closed = () => (state === "ready" || state === "revoked" ? null : no(state === "read_only" ? "read_only" : "not_ready"));

    // The deck, if it is in one of the given statuses.
    function open(deckId, allowed) {
      const refusal = closed();
      if (refusal) return { refusal };
      const deck = decks.get(deckId);
      if (!deck) return { refusal: no("unknown_deck") };
      const view = viewOf(deck);
      const found = statusOf(deckId, view);
      return allowed.includes(found) ? { deck, view, found } : { refusal: no(found) };
    }

    const EDITABLE = ["ready", "progress_missing", "progress_damaged"];
    const RECOVERABLE = ["purge_pending", "unresolved", "deletion_damaged"];
    const RESTORABLE = ["deleted", "deletion_conflict", "restoring"];
    const ERASABLE = ["deleted", "purge_pending", "unresolved"];
    // Hidden decks that do not count towards the number of decks.
    const UNCOUNTED = ["deleted", "purge_pending", "unresolved", "deletion_damaged", "purged", "unfinished"];

    const register = (value, replaced = []) => ({
      set: { [newId()]: value },
      ...(replaced.length ? { gone: Object.fromEntries(replaced.map((id) => [id, 1])) } : {}),
    });
    // Replaces the current values of a field. `facts` is the field as stored.
    const replace = (facts, value) => register(value, D.live(facts).map(([id]) => id));

    // The facts for a card that does not exist yet.
    function newCard(card, order) {
      const text = register({ front: card.front, back: card.back });
      const textId = Object.keys(text.set)[0];
      const facts = { add: { [newId()]: order }, text, rev: register(1) };
      if (card.distractors) facts.dist = register({ list: card.distractors.slice(), for: textId });
      for (const key of D.NOTES) if (card[key] !== undefined) facts[key] = register(D.copy(card[key]));
      return facts;
    }

    function sizeRefusal(deckId, facts) {
      const merged = D.prune(D.absorb(D.copy(decks.get(deckId)?.content || D.emptyDoc(deckId)), D.copy(facts)));
      if (R.deck(merged).cards.length > D.LIMITS.cardsPerDeck) return no("limit_cards");
      return D.byteSize(merged) > D.LIMITS.contentBytes ? no("limit_size") : null;
    }

    const tooMany = () => list().filter((d) => !UNCOUNTED.includes(d.status)).length >= D.LIMITS.decks;

    function createDeck({ deckId, name, cards: given, importedFrom }) {
      const refusal = closed();
      if (refusal) return refusal;
      const problems = [];
      if (!D.isId(deckId)) problems.push("A deck id may hold up to 64 letters, digits, - and _.");
      if (typeof name !== "string" || !name.trim()) problems.push("The deck has no name.");
      problems.push(...D.lengthProblems("name", name));
      if (!Array.isArray(given)) problems.push("cards must be a list.");
      else {
        for (const card of given) problems.push(...D.cardProblems(card));
        if (new Set(given.map((card) => card && card.id)).size !== given.length) problems.push("Card ids repeat.");
      }
      if (problems.length) return no("invalid", problems);
      if (decks.has(deckId) || reserved.has(deckId)) return no("deck_id_used");
      if (noRoom(true)) return noRoom(true);
      if (tooMany()) return no("limit_decks");
      if (given.length > D.LIMITS.cardsPerDeck) return no("limit_cards");

      const at = now();
      const content = {
        ...D.emptyDoc(deckId),
        createdWith: appVersion,
        name: register(name),
        created: { [newId()]: today() },
        cards: Object.fromEntries(given.map((card, i) => [card.id, newCard(card, [at, i])])),
      };
      if (importedFrom !== undefined) content.importedFrom = D.copy(importedFrom);
      const tooBig = sizeRefusal(deckId, content);
      if (tooBig) return tooBig;
      // Progress first: a deck is never seen without it.
      const progress = author("progress", deckId, {});
      return done([...progress, ...author("content", deckId, content, progress)]);
    }

    function renameDeck(deckId, name) {
      const { deck, refusal } = open(deckId, EDITABLE);
      if (refusal) return refusal;
      if (typeof name !== "string" || !name.trim()) return no("invalid", ["The deck has no name."]);
      const problems = D.lengthProblems("name", name);
      if (problems.length) return no("invalid", problems);
      return done(author("content", deckId, { name: replace(deck.content.name, name) }));
    }

    // Call only after the user confirms. [A] Past sessions stay. If cards were added
    // or changed where this device had not seen it, the status becomes
    // deletion_conflict and deleting again is a renewed confirmation.
    function deleteDeck(deckId, { discardDamaged = false } = {}) {
      const { deck, found, refusal } = open(deckId,
        [...EDITABLE, "content_missing", "content_damaged", "deletion_conflict", "unfinished"]);
      if (refusal) return refusal;
      if (["progress_damaged", "content_damaged"].includes(found) && !discardDamaged) return no(found);
      const record = {
        date: today(), name: viewOf(deck).name || "",
        seen: Object.fromEntries(seenOf(deckId).map((id) => [id, 1])),
      };
      return done(author("control", deckId, { deletions: { [newId()]: record } }));
    }

    // Brings back a deck that was deleted but not permanently, or settles a deletion that
    // is waiting for a renewed confirmation. Needs storage to answer: the deck is back
    // once this resolves with ok. Otherwise the code is where the deck now stands, or
    // "not_ready" (nothing was changed) or "interrupted" (try again; a device that is
    // online finishes it by itself).
    async function keepDeck(deckId) {
      const { refusal } = open(deckId, RESTORABLE);
      if (refusal) return refusal;
      const result = await upkeep.restore(deckId);
      return result.ok ? ok({ saved: Promise.resolve("confirmed") }) : result;
    }

    // Copies the cards of a deck whose deletion cannot be settled into a new deck.
    // Nothing of the old deck changes. Its mastery and past sessions stay with it.
    // Needs storage to answer. Asking again returns the same copy, unless that was
    // permanently deleted. complete: false if cards may be missing.
    async function recoverDeck(deckId, { name } = {}) {
      const given = name === undefined ? [] : D.lengthProblems("name", name);
      if (name !== undefined && (typeof name !== "string" || !name.trim())) given.push("The deck has no name.");
      if (given.length) return no("invalid", given);
      const first = open(deckId, RECOVERABLE).refusal;
      if (first) return first;
      // The marks are read again after the content: if removing it has not begun then,
      // the content was read whole.
      await sync();
      if (!lastSync) return no("not_ready");
      try {
        if (await read("control")) emit();
      } catch {
        return no("not_ready");
      }
      const { deck, view, found, refusal } = open(deckId, RECOVERABLE);
      if (refusal) return refusal;
      const problems = problemsOf(deckId, "content");
      const result = { complete: found !== "deletion_damaged" && !problems.length, problems };
      const earlier = [...decks].find(([, other]) => other.content.recoveredFrom === deckId);
      if (earlier) return ok({ ...result, deckId: earlier[0], already: true, saved: Promise.resolve("confirmed") });
      if (!view.cards.length) return no("nothing_to_recover", problems);
      if (noRoom(true)) return noRoom(true);
      if (tooMany()) return no("limit_decks");

      const copyId = newId();
      const old = view.name || "Deck";
      const suffixed = `${old} (recovered)`;
      const content = {
        ...D.readable(deck.content), ...D.emptyDoc(copyId), createdWith: appVersion, recoveredFrom: deckId,
        name: register(name ?? (D.lengthProblems("name", suffixed).length ? old : suffixed)),
        created: { [newId()]: today() },
      };
      const progress = author("progress", copyId, {});
      return done([...progress, ...author("content", copyId, content, progress)], { ...result, deckId: copyId });
    }

    // Deletes a deleted deck for good: its cards can never be brought back. Call only
    // after the user confirms exactly that. Needs storage to answer. Resolves to
    // { ok, complete }, or to a refusal; "deletion_conflict" means that the user has to
    // see what changed and confirm again. Also settles an "unresolved" deck, for which
    // every call has to be a new confirmation.
    // removeHistory: the user also chose to remove its past sessions from Progress.
    async function deleteForever(deckId, { confirmed = false, removeHistory: withHistory = false } = {}) {
      const { view, found, refusal } = open(deckId, ERASABLE);
      if (refusal) return refusal;
      if (!confirmed) return no("not_confirmed");
      return upkeep.erase(deckId, { removeHistory: withHistory, status: found, seen: [...seenOf(deckId), ...view.deletion.ids] });
    }

    // Takes a permanently deleted deck's past sessions out of Progress for good. Call
    // only after the user confirms. Not offered while the deck can still be restored:
    // it would come back without its history.
    function removeHistory(deckId, { confirmed = false } = {}) {
      const { refusal } = open(deckId, ["purged"]);
      if (refusal) return refusal;
      if (!confirmed) return no("not_confirmed");
      if (!upkeep.allowed("purge")) return no("disabled");
      return done(author("control", deckId, { historyRemoved: { [newId()]: 1 } }));
    }

    // [A] Only on the user's explicit choice. Removes nothing that can still be read:
    // only cards whose progress is unreadable start again.
    function resetProgress(deckId, { confirmed = false } = {}) {
      const { deck, view, found, refusal } = open(deckId, EDITABLE);
      if (refusal) return refusal;
      const records = {};
      for (const c of view.cards) {
        const { damaged: ids } = R.learning(deck.progress, c.id, c.rev);
        if (ids.length) records[c.id] = { [newId()]: { rev: c.rev, date: today(), outcome: "reset", state: null, prev: ids } };
      }
      if (found === "ready" && !Object.keys(records).length) return no("nothing_to_reset");
      if (!confirmed) return no("not_confirmed");
      return done(author("progress", deckId, { cards: records }));
    }

    // The card as it now stands, for a change.
    function findCard(deckId, cardId) {
      const found = open(deckId, EDITABLE);
      if (found.refusal) return found;
      const current = found.view.cards.find((c) => c.id === cardId);
      if (!current) return { refusal: no("unknown_card") };
      return { ...found, current, facts: found.deck.content.cards[cardId] };
    }

    const sameList = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

    // Saves the difference between the current card and `next`.
    // newText writes the text even if unchanged; newRevision resets learning.
    function changeCard(deckId, cardId, { current, facts }, next, { newText, newRevision, notes }) {
      const problems = D.cardProblems(next);
      if (problems.length) return no("invalid", problems);
      if (noRoom()) return noRoom();
      const card = current.card;
      const change = {};
      let textId = current.textIds[0];
      const textChanged = newText || next.front !== card.front || next.back !== card.back;
      if (textChanged) {
        change.text = replace(facts.text, { front: next.front, back: next.back });
        textId = Object.keys(change.text.set)[0];
      }
      if (newRevision) change.rev = replace(facts.rev, 1);
      // Distractors are tied to a text, so they are written again with a new one.
      if (textChanged ? !!next.distractors : !sameList(card.distractors, next.distractors)) {
        change.dist = replace(facts.dist, { list: next.distractors ? next.distractors.slice() : null, for: textId });
      }
      for (const key of D.NOTES) {
        if (notes && notes[key] !== undefined) change[key] = replace(facts[key], notes[key] === null ? false : D.copy(notes[key]));
      }
      if (!Object.keys(change).length) return done([]);
      const factsChange = { cards: { [cardId]: change } };
      const tooBig = sizeRefusal(deckId, factsChange);
      if (tooBig) return tooBig;
      return done(author("content", deckId, factsChange));
    }

    // Only a question or answer conflict holds a card back.
    const conflicted = (current) => (current.conflict?.kind === "text" ? no("conflict") : null);

    // changes and kind as for cards.applyEdit.
    function editCard(deckId, cardId, changes, kind) {
      const found = findCard(deckId, cardId);
      if (found.refusal) return found.refusal;
      const { current, deck } = found;
      if (conflicted(current)) return conflicted(current);
      const { state: learned } = R.learning(deck.progress, cardId, current.rev);
      const result = cards.applyEdit(current.card, learned, changes, kind);
      const rewritten = result.card.front !== current.card.front || result.card.back !== current.card.back;
      // Without an answer to "cosmetic or substantive?" (no progress known here), the
      // text counts as new: progress earned elsewhere must not move to unseen text.
      const outcome = changeCard(deckId, cardId, found, result.card, { newRevision: rewritten && kind !== "cosmetic" });
      return outcome.ok ? { ...outcome, clearedDistractors: result.clearedDistractors } : outcome;
    }

    // Call only when the user accepts the regenerated card. [A] Always resets learning.
    function regenerateCard(deckId, cardId, regenerated) {
      const found = findCard(deckId, cardId);
      if (found.refusal) return found.refusal;
      if (conflicted(found.current)) return conflicted(found.current);
      const result = cards.applyRegeneration(found.current.card, regenerated);
      const next = { ...result.card };
      for (const key of D.NOTES) {
        if (regenerated[key] === null) delete next[key];
        else if (regenerated[key] !== undefined) next[key] = D.copy(regenerated[key]);
      }
      const outcome = changeCard(deckId, cardId, found, next, { newText: true, newRevision: true, notes: regenerated });
      return outcome.ok ? { ...outcome, clearedDistractors: result.clearedDistractors } : outcome;
    }

    // confidence, excerpt, flag, report: null removes. Progress is not affected.
    function annotateCard(deckId, cardId, notes) {
      const found = findCard(deckId, cardId);
      if (found.refusal) return found.refusal;
      const next = { ...found.current.card };
      for (const key of D.NOTES) {
        if (notes[key] === null) delete next[key];
        else if (notes[key] !== undefined) next[key] = D.copy(notes[key]);
      }
      return changeCard(deckId, cardId, found, next, { notes });
    }

    function deleteCard(deckId, cardId) {
      const { facts, refusal } = findCard(deckId, cardId);
      if (refusal) return refusal;
      return done(author("content", deckId, { cards: { [cardId]: { text: replace(facts.text, { deleted: true }) } } }));
    }

    const addCard = (deckId, card) => addCards(deckId, [card]);

    // All of them in one document, or none.
    function addCards(deckId, given) {
      const { deck, refusal } = open(deckId, EDITABLE);
      if (refusal) return refusal;
      const problems = given.flatMap(D.cardProblems);
      if (problems.length) return no("invalid", problems);
      if (noRoom(true)) return noRoom(true);
      // A deleted card's id is never used again, nor one with leftover progress.
      if (new Set(given.map((card) => card.id)).size !== given.length
        || given.some(({ id }) => deck.content.cards?.[id] || deck.progress.cards?.[id])) return no("card_id_used");
      if (!given.length) return done([]);
      const at = now();
      const facts = { cards: Object.fromEntries(given.map((card, i) => [card.id, newCard(card, [at, i])])) };
      const tooBig = sizeRefusal(deckId, facts);
      if (tooBig) return tooBig;
      return done(author("content", deckId, facts));
    }

    // Settles a conflict with one of the offered choices; the others are replaced. Call it
    // only while the card's `version` is the one the user was shown: a version that arrived
    // since would be replaced unseen.
    // A chosen text brings its wrong answers. It keeps the learning progress only if that is
    // known to belong to it (resolve.js); otherwise the card starts again as new.
    function resolveCard(deckId, cardId, choiceId) {
      const found = findCard(deckId, cardId);
      if (found.refusal) return found.refusal;
      const { current, facts } = found;
      const choice = current.conflict?.choices.find((c) => c.id === choiceId);
      if (!choice) return no("unknown_choice");
      if (!choice.deleted && noRoom()) return noRoom(); // as for editCard and deleteCard
      let change;
      if (current.conflict.kind === "distractors") {
        change = { dist: replace(facts.dist, { list: choice.distractors, for: current.textIds[0] }) };
      } else {
        const text = replace(facts.text, choice.deleted ? { deleted: true } : { front: choice.front, back: choice.back });
        change = { text };
        const textId = Object.keys(text.set)[0];
        const { lists, sameRevision } = R.version(facts, choiceId);
        if (!choice.deleted && !sameRevision) change.rev = replace(facts.rev, 1); // right after the text, as R.version expects
        if (!choice.deleted && lists.length) {
          change.dist = replace(facts.dist, { list: lists[0], for: textId });
          // Devices that agreed on the text but not on its wrong answers: still to be decided.
          for (const list of lists.slice(1)) change.dist.set[newId()] = { list, for: textId };
        }
      }
      return done(author("content", deckId, { cards: { [cardId]: change } }));
    }

    /* ---------- study ---------- */

    function sessionDeck(sessionId) {
      for (const [deckId, deck] of decks) {
        if (deck.progress.sessions?.[sessionId]?.start) return { deckId, deck, session: deck.progress.sessions[sessionId] };
      }
      return null;
    }

    // A session's later facts carry its start until that is known to be saved, so that
    // no answer can be stored without the session it belongs to.
    const sessionFacts = (sessionId, session, facts) => ({
      sessions: { [sessionId]: { ...(startSaved.has(sessionId) ? {} : { start: session.start }), ...facts } },
    });

    // cardIds: the chosen scope in study order; all usable cards if omitted.
    // endCurrent: the user confirmed ending the unfinished session.
    function startSession(deckId, { id, mode, cardIds, scope = "all", endCurrent = false }) {
      const { deck, view, refusal } = open(deckId, ["ready"]);
      if (refusal) return refusal;
      if (!D.isId(id) || !sessions.MODES.includes(mode)) return no("invalid", ["A session needs an id and a known mode."]);
      if (sessionDeck(id)) return no("session_id_used");
      const current = R.activeSession(deck.progress);
      if (current && !endCurrent) return { ...no("session_open"), sessionId: current };
      if (noRoom()) return noRoom();

      const usable = new Map(view.cards
        .filter((c) => !conflicted(c) && !R.learning(deck.progress, c.id, c.rev).damaged.length)
        .filter((c) => mode !== "choice" || !cards.choiceProblem(c.card))
        .map((c) => [c.id, c]));
      const order = cardIds === undefined ? [...usable.keys()] : cardIds;
      if (!order.length || new Set(order).size !== order.length || !order.every((cardId) => usable.has(cardId))) {
        return no("no_usable_cards");
      }
      const start = {
        mode, scope, date: today(), at: now(), cards: order.slice(),
        // [A] Option order is fixed for the whole attempt, on every device.
        ...(mode === "choice"
          ? { options: Object.fromEntries(order.map((cardId) => [cardId, cards.shuffle([0, 1, 2, 3], random).join("")])) }
          : {}),
      };
      // One document ends every unfinished session, also one that was set aside, and
      // starts this one.
      const facts = { sessions: { [id]: { start } } };
      for (const other of R.unfinished(deck.progress)) {
        D.absorb(facts, D.copy(sessionFacts(other, deck.progress.sessions[other], { ended: { [newId()]: { how: "ended" } } })));
      }
      return done(author("progress", deckId, facts), { sessionId: id });
    }

    const optionTexts = (card, perm) => [...perm].map((i) => [card.back, ...card.distractors][Number(i)]);

    // The session as it now stands, ready to resume. Null if it does not exist.
    function session(sessionId) {
      const found = sessionDeck(sessionId);
      if (!found) return null;
      const { deckId, deck, session: facts } = found;
      const view = viewOf(deck);
      const byId = new Map(view.cards.map((c) => [c.id, c]));
      let status = R.sessionStatuses(deck.progress)[sessionId];
      if (view.deletion && status === "open") status = "ended";
      const { start } = facts;

      const items = start.cards.map((cardId) => {
        const current = byId.get(cardId);
        const given = R.answer(facts, cardId);
        const item = { cardId, card: current ? D.copy(current.card) : null, unavailable: null, answer: null };
        if (!current) item.unavailable = "deleted";
        else if (conflicted(current)) item.unavailable = "conflict";
        else if (start.mode === "choice" && cards.choiceProblem(current.card)) item.unavailable = "no_distractors";
        if (start.mode === "choice" && current?.card.distractors) item.options = optionTexts(current.card, start.options[cardId]);
        if (given) {
          const rated = R.rating(facts, cardId, given.id);
          const changed = !current || current.version !== given.version;
          const learned = current && R.learning(deck.progress, cardId, current.rev);
          item.answer = {
            date: given.date,
            success: given.success,
            selected: given.selected,
            rating: rated ? rated.rating : given.rating,
            cardChanged: changed,
            // [A] DEF-03: a changed card never gets its pending rating back.
            canRate: status === "open" && start.mode === "choice" && given.success && !rated && !changed
              && learned.heads.length === 1 && learned.heads[0].id === given.record,
          };
          item.unavailable = null;
          if (changed) delete item.options;
        }
        return item;
      });
      const answered = items.filter((item) => item.answer);
      return D.copy({
        id: sessionId, deckId, mode: start.mode, scope: start.scope, date: start.date, status,
        position: Math.min(R.position(facts).index, start.cards.length - 1),
        cards: items,
        answered: answered.length,
        correct: answered.filter((item) => item.answer.success).length,
      });
    }

    function activeSession(deckId) {
      const deck = decks.get(deckId);
      if (!deck || viewOf(deck).deletion) return null;
      const id = R.activeSession(deck.progress);
      return id ? session(id) : null;
    }

    // An open session of a deck that can be studied.
    function studying(sessionId) {
      const found = sessionDeck(sessionId);
      if (!found) return { problem: "There is no such session." };
      const { view, refusal } = open(found.deckId, ["ready"]);
      if (refusal) return { problem: `The deck cannot be studied: ${refusal.code}.` };
      const status = R.sessionStatuses(found.deck.progress)[sessionId];
      if (status !== "open") return { problem: `The session is ${status}.` };
      return { ...found, view };
    }

    // Saving the position never counts or removes an assessment.
    function moveTo(sessionId, index) {
      const { problem, deckId, session: facts } = studying(sessionId);
      if (problem) return no("rejected", [problem]);
      if (noRoom()) return noRoom();
      if (!Number.isInteger(index) || index < 0 || index >= facts.start.cards.length) return no("invalid", ["No such position."]);
      const move = R.position(facts).move + 1;
      return done(author("progress", deckId, sessionFacts(sessionId, facts, { pos: { [newId()]: [move, index] } })));
    }

    const refused = (status, problems = [], code) => ({ status, state: null, problems, ...(code ? { code } : {}) });
    const NO_ROOM = ["Storage is almost full. Free some space to continue studying."];

    // input: { rating }, or { selected } (0 to 3) in multiple choice.
    // Returns { status: "recorded" | "duplicate" | "rejected", state, problems, saved }.
    function recordAssessment(sessionId, cardId, input) {
      const found = sessionDeck(sessionId);
      // A repeat is a duplicate whatever has happened to the card or session since.
      if (found && R.answer(found.session, cardId)) return refused("duplicate");
      const { problem, deckId, deck, session: facts, view } = studying(sessionId);
      if (problem) return refused("rejected", [problem]);
      if (noRoom()) return refused("rejected", NO_ROOM, noRoom().code);
      const current = view.cards.find((c) => c.id === cardId);
      if (!facts.start.cards.includes(cardId) || !current) return refused("rejected", ["The card is not in this session."]);
      if (conflicted(current)) return refused("rejected", ["The card has conflicting versions."]);
      const learned = R.learning(deck.progress, cardId, current.rev);
      if (learned.damaged.length) return refused("rejected", ["The card's progress is damaged."]);

      const { mode, date: started, options } = facts.start;
      const date = today();
      const event = { sessionId, cardId, date, rating: input.rating, selected: input.selected };
      if (mode === "choice") {
        if (cards.choiceProblem(current.card)) return refused("rejected", ["The card has no usable wrong answers."]);
        event.options = optionTexts(current.card, options[cardId]);
      }
      const engine = sessions.createSession({ id: sessionId, mode, date: started });
      const result = sessions.recordAssessment(engine, current.card, learned.state, event);
      if (result.status !== "recorded") return refused(result.status, result.problems);

      const given = result.session.answers[cardId];
      const answerId = newId();
      const recordId = newId();
      const answer = {
        date, success: given.success, rating: given.rating, selected: given.selected,
        version: current.version, record: recordId, before: learned.state,
      };
      const record = {
        rev: current.rev, date, state: result.state, prev: learned.heads.map((h) => h.id),
        outcome: given.rating || "unrated", session: sessionId, answer: answerId,
      };
      // One document write holds the assessment and the card's new state.
      const work = author("progress", deckId, {
        ...sessionFacts(sessionId, facts, { answers: { [cardId]: { [answerId]: answer } } }),
        cards: { [cardId]: { [recordId]: record } },
      });
      const { saved } = done(work);
      return { status: "recorded", state: D.copy(result.state), problems: [], saved };
    }

    // The one optional rating of a correct multiple-choice answer.
    // Returns { status: "rated" | "rejected", state, problems, saved }.
    function rateAnswer(sessionId, cardId, rating) {
      const { problem, deckId, deck, session: facts, view } = studying(sessionId);
      if (problem) return refused("rejected", [problem]);
      if (noRoom()) return refused("rejected", NO_ROOM, noRoom().code);
      const current = view.cards.find((c) => c.id === cardId);
      const given = R.answer(facts, cardId);
      if (!current || !given) return refused("rejected", ["There is no answer to rate."]);
      if (R.rating(facts, cardId, given.id)) return refused("rejected", ["The first rating is final."]);
      const learned = R.learning(deck.progress, cardId, current.rev);
      if (current.version !== given.version) return refused("rejected", ["This card changed after it was answered."]);
      if (learned.heads.length !== 1 || learned.heads[0].id !== given.record) {
        return refused("rejected", ["This card's progress changed after it was answered."]);
      }
      const { mode, date } = facts.start;
      const engine = sessions.createSession({ id: sessionId, mode, date });
      engine.answers = {
        [cardId]: {
          date: given.date, rating: given.rating, success: given.success, before: given.before,
          after: learned.state, card: cards.snapshot(current.card), closed: false,
        },
      };
      const result = sessions.rateAnswer(engine, current.card, learned.state, rating);
      if (result.status !== "rated") return refused("rejected", result.problems);

      const ratingId = newId();
      const recordId = newId();
      const work = author("progress", deckId, {
        ...sessionFacts(sessionId, facts, { ratings: { [cardId]: { [ratingId]: { rating, answer: given.id } } } }),
        cards: {
          [cardId]: {
            [recordId]: {
              rev: current.rev, date: given.date, state: result.state, prev: [given.record],
              outcome: rating, session: sessionId, answer: given.id, ratingId,
            },
          },
        },
      });
      const { saved } = done(work);
      return { status: "rated", state: D.copy(result.state), problems: [], saved };
    }

    // [A] A session ends only by an intentional action.
    function finish(sessionId, how) {
      const { problem, deckId, session: facts } = studying(sessionId);
      if (problem) return no("rejected", [problem]);
      return done(author("progress", deckId, sessionFacts(sessionId, facts, { ended: { [newId()]: { how } } })));
    }

    return {
      load: sync, sync, watch, status, flush, retry,
      compact: upkeep.compact, sweep: upkeep.sweep,
      exportDecks: transfers.exportDecks, planImport: transfers.planImport, importDecks: transfers.importDecks, stopImport: transfers.stopImport,
      exportUnsaved, exportHeld, heldWork, importUnsaved, keepHeld, discardHeld,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      newId: randomId,
      list, get, history,
      createDeck, renameDeck, deleteDeck, keepDeck, recoverDeck, deleteForever, removeHistory, resetProgress,
      addCard, addCards, editCard, regenerateCard, annotateCard, deleteCard, resolveCard,
      startSession, session, activeSession, moveTo, recordAssessment, rateAnswer,
      completeSession: (id) => finish(id, "completed"),
      endSession: (id) => finish(id, "ended"),
    };
  }

  const api = { createWorkspace };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).workspace = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
