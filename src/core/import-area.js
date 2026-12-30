// The import area: how decks from a file are stored beside the ordinary documents, hidden
// until all of them are there (D-12). Rules: docs/import-export.md "Saving" and "Reading".
//
//   app/import/<deckId>~<fingerprint>-<n>   a part: facts of one kind of one deck
//   app/import/~<fingerprint>               a completion record: the parts of one import
//
// A path is made from the content, so the same facts always have the same path, and a
// changed file can never replace what is stored (D-06). A part that no record lists is not
// part of the workspace. Pure: nothing is read or written here.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("./documents.js") : root.Flashcards.documents;
  const T = node ? require("./transfer.js") : root.Flashcards.transfer;
  const { sha256 } = node ? require("./sha256.js") : root.Flashcards.sha256;
  const { isDate } = node ? require("./dates.js") : root.Flashcards.dates;

  const KINDS = ["control", "content", "progress"];
  const PART = /^[A-Za-z0-9_-]{1,64}~[0-9a-f]{32}-\d{1,6}$/;
  const SOURCES = ["export", "older_copy"];

  const fingerprint = (doc) => sha256(D.canonical(doc)).slice(0, 32);
  // The same facts in the same order, whatever file they came from.
  const sorted = (doc) => D.copy(JSON.parse(D.canonical(doc)));

  // The parts of one checked deck (transfer.js), as [{ id, doc }], or null if a card is too
  // large. withControl: whether its deletions go along. Only for a deck that is not here:
  // an import never deletes or restores one that is.
  function partsOf(deck, { withControl }) {
    const { deckId } = deck.content;
    const facts = { content: sorted(deck.content), progress: sorted(deck.progress), control: withControl ? sorted(deck.control) : D.emptyDoc(deckId) };
    const parts = T.partsOf(facts, { limit: D.LIMITS.documentBytes - 100 }); // room for the sort key
    if (!parts) return null;
    const numbers = {};
    return parts.map((part) => {
      const n = numbers[part.kind] = (numbers[part.kind] ?? -1) + 1; // so that parts of one kind don't move others
      const id = `${fingerprint(part)}-${n}`;
      return { id: `${deckId}~${id}`, doc: { ...part, k: D.sortKey(1, id) } };
    });
  }

  // The record that makes an import visible. It sorts before all parts, so a reader who
  // meets it in a list still meets every part. The dates belong to the fingerprint: the
  // same import finished on another day is another document, never a changed one.
  function recordOf({ parts, imported, exported, source }) {
    const body = { schemaVersion: D.SCHEMA_VERSION, deckId: "", parts: [...parts].sort(), imported, exported, source };
    const id = fingerprint(body);
    return { id: `~${id}`, doc: { ...body, k: D.sortKey(0, id) } };
  }

  const isRecord = (id) => id.startsWith("~");
  const deckOf = (id) => id.split("~")[0];
  const recordOk = (doc) => D.versionOf(doc) === "current" && doc.deckId === "" && Array.isArray(doc.parts) && doc.parts.length > 0
    && doc.parts.every((id) => typeof id === "string" && PART.test(id)) && isDate(doc.imported)
    && (doc.exported === null || typeof doc.exported === "string") && SOURCES.includes(doc.source);

  // A part as an ordinary document. One that does not say what it holds counts as
  // unreadable content, so that it is reported and not passed over.
  function openPart(raw) {
    const { kind, ...doc } = D.isObject(raw) ? raw : {};
    return KINDS.includes(kind) ? { kind, doc } : { kind: "content", doc: null };
  }

  // What is known of the area. It hands out parts only once a record lists them and all the
  // parts of that record are known. Nothing moves parts elsewhere: a listed part that was
  // not found is missing, whatever the reason, and may still be found by a later read.
  // Settling (docs/import-export.md) will need a mark of its own for parts it moved.
  function createImportArea() {
    const hidden = new Map(); // part id -> its document, as read
    const records = new Map(); // record id -> its document
    const listed = new Set(); // part ids
    const shown = new Set(); // part ids that were handed out. They stay so: facts only add up
    const isWhole = (record) => record.parts.every((id) => shown.has(id) || hidden.has(id));

    return {
      // From a read of storage that is complete, or confirmed: a record is only written
      // after its parts, so whoever read it can have all of them.
      add(id, raw) {
        if (!isRecord(id)) hidden.set(id, raw);
        else {
          records.set(id, raw);
          raw.parts.forEach((part) => listed.add(part));
        }
      },
      // The parts that became visible since the last call, as [id, document].
      take() {
        const visible = new Set([...records.values()].filter(isWhole).flatMap((record) => record.parts));
        const found = [...hidden].filter(([id]) => visible.has(id));
        for (const [id] of found) {
          hidden.delete(id);
          shown.add(id);
        }
        return found;
      },
      // The decks of which a record lists a part that is not visible, after take().
      incomplete: () => [...new Set([...listed].filter((id) => !shown.has(id)).map(deckOf))],
      hidden: (id) => hidden.get(id),
      hiddenIds: () => [...hidden.keys()],
      isListed: (id) => listed.has(id),
      isShown: (id) => shown.has(id),
      hasRecord: (id) => records.has(id),
      // When and from what the deck was imported, latest first.
      importsOf: (deckId) => [...records.values()].filter((record) => isWhole(record) && record.parts.some((id) => deckOf(id) === deckId))
        .map(({ imported, exported, source }) => ({ imported, exported, source }))
        .sort((a, b) => (a.imported === b.imported ? 0 : a.imported < b.imported ? 1 : -1)),
    };
  }

  const api = { partsOf, recordOf, isRecord, deckOf, recordOk, openPart, createImportArea };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).importArea = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
