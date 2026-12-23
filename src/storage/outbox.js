// Work waiting to be saved. Rules: docs/storage.md "Saving and failure".
//
// Every item is one document with its own path and a body that never changes. It is
// sent again under the same path with the same body until it is confirmed, so a lost
// reply, a repeat or a late arrival can never replace anything.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("../core/documents.js") : root.Flashcards.documents;

  const PARALLEL = 4; // writes on their way at once
  const STUCK = 30000; // ms after which an unanswered write may be sent again
  const FIRST_DELAY = 1000;
  const LONGEST_DELAY = 60000;
  const REVOKED = ["revoked", "not_granted", "capability_disabled", "capability_removed"];
  // Repeating these cannot succeed by itself; the user decides.
  const FINAL = ["quota_exceeded", "invalid_argument", "transform_error"];

  // identity(kind, deckId) -> { path, k }. remember/forget: the recovery copy.
  // open(): whether anything may be sent now. lost(): whether it never will be. delay(fn, ms): a timer.
  function createOutbox({ adapter, identity, remember, forget, open, lost, now, random, delay, onSaved, onChange, onRevoked }) {
    let items = []; // unsaved, oldest first
    let parallel = PARALLEL;

    // `saved` resolves to "confirmed", or to "failed" once repeating is pointless.
    function item({ kind, deckId, path, body, after = [] }) {
      const made = { kind, deckId, path, body, bytes: D.byteSize(body), after, state: "waiting", tries: 0, sends: 0, since: now(), done: false, code: null, safe: false };
      made.saved = new Promise((resolve) => { made.settle = resolve; });
      made.safe = remember(made);
      items.push(made);
      return made;
    }

    const add = ({ kind, deckId, facts, after }) => {
      const { path, k } = identity(kind, deckId);
      return item({ kind, deckId, path, after, body: D.copy({ schemaVersion: D.SCHEMA_VERSION, deckId, k, ...facts }) });
    };

    function finish(made) {
      if (made.done) return;
      made.done = true;
      items = items.filter((other) => other !== made);
      forget(made);
      onSaved(made);
      for (const part of made.parts || []) {
        part.done = true;
        forget(part);
      }
      for (const part of [made, ...(made.parts || [])]) part.settle("confirmed");
    }

    function giveUp(made, code) {
      made.state = "failed";
      made.code = code;
      for (const part of [made, ...(made.parts || [])]) part.settle("failed");
      // Work that has to follow this cannot be sent either.
      for (const other of items) {
        if (other.state !== "failed" && other.after.some((one) => one === made || (made.parts || []).includes(one))) giveUp(other, code);
      }
    }

    async function send(made) {
      const attempt = ++made.sends;
      made.state = "sending";
      made.sentAt = now();
      try {
        await adapter.set(made.path, D.copy(made.body));
        parallel = Math.min(PARALLEL, parallel + 1);
        finish(made);
      } catch (error) {
        // An answer to an attempt that has been repeated since says nothing new.
        if (made.done || attempt !== made.sends) return;
        const code = (error && error.code) || "unknown";
        if (REVOKED.includes(code)) {
          onRevoked();
          for (const each of items) giveUp(each, "revoked");
        } else if (FINAL.includes(code)) giveUp(made, code);
        else {
          if (code === "resource_exhausted") parallel = 1;
          made.state = "retrying";
          made.code = code;
          made.tries += 1;
          const wait = Math.min(LONGEST_DELAY, FIRST_DELAY * 2 ** (made.tries - 1)) * (0.5 + random() / 2);
          delay(() => {
            if (made.state !== "retrying" || made.done) return;
            made.state = "waiting";
            pump();
          }, wait);
        }
      }
      onChange();
      pump();
    }

    const ready = (made) => made.state === "waiting" && made.after.every((other) => other.done);

    // Work that has never been sent and belongs to one deck goes together, under a
    // new path. The recovery copy of the whole is written before the parts' go.
    function together(first) {
      const group = [first];
      let size = first.bytes;
      for (const other of items) {
        if (other === first || other.sends || first.sends || !ready(other) || other.after.length || first.after.length) continue;
        if (other.kind !== first.kind || other.deckId !== first.deckId) continue;
        const more = other.bytes;
        if (size + more > D.LIMITS.documentBytes) break;
        size += more;
        group.push(other);
      }
      if (group.length === 1) return first;
      const { path, k } = identity(first.kind, first.deckId);
      const body = D.prune(group.reduce((all, one) => D.absorb(all, { ...one.body, k }), D.copy({})));
      items = items.filter((other) => !group.includes(other));
      const whole = item({ kind: first.kind, deckId: first.deckId, path, body });
      whole.parts = group.flatMap((one) => [one, ...(one.parts || [])]);
      whole.since = Math.min(...group.map((one) => one.since));
      if (whole.safe) group.forEach(forget);
      else whole.safe = group.every((one) => one.safe);
      return whole;
    }

    function pump() {
      if (lost()) for (const one of items) if (one.state === "waiting") giveUp(one, "revoked");
      while (open() && items.filter((one) => one.state === "sending").length < parallel) {
        const next = items.find(ready);
        if (!next) return;
        send(together(next));
      }
    }

    return {
      add,
      // Work found in the recovery copy, with the path and body it already had.
      adopt(entry) {
        if (items.some((one) => one.path === entry.path)) return null;
        const made = item(entry);
        made.sends = 1; // it may have been sent before, so it keeps its path
        return made;
      },
      pump,
      // Tries everything again now. A write without an answer for long is repeated
      // too, which is harmless because its path and body are the same.
      retry({ failed = true } = {}) {
        for (const one of items) {
          if (one.state === "retrying" || (failed && one.state === "failed") || (one.state === "sending" && now() - one.sentAt > STUCK)) {
            one.state = "waiting";
            one.code = null;
          }
        }
        pump();
      },
      // Drops work the user has authorised to be deleted.
      cancel(match) {
        for (const one of items.filter(match)) {
          one.done = true;
          forget(one);
          for (const part of [one, ...(one.parts || [])]) {
            if (one.parts) forget(part);
            part.settle("failed");
          }
        }
        items = items.filter((one) => !one.done);
      },
      items: () => items.slice(),
    };
  }

  const api = { createOutbox };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).outbox = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
