// Work waiting to be saved. Rules: docs/storage.md "Saving and failure".
//
// Every item is one document with its own path and a body that never changes. It is
// sent again under the same path with the same body until it is confirmed, so a lost
// reply, a repeat or a late arrival can never replace anything.
//
// Waiting is measured in running time, which no clock change affects. It can stand
// still while the device sleeps, so the wall clock may show that more time has passed.
// It never shows that less has.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("../core/documents.js") : root.Flashcards.documents;

  // Writes this outbox waits for at once. Not a limit on the platform: an attempt that
  // was repeated may still be under way there.
  const PARALLEL = 4;
  const STUCK = 30000; // ms after which an unanswered write may be sent again
  const LONGEST_CHECK = 300000; // ms between automatic repeats while nothing is answered
  const FIRST_DELAY = 1000;
  const LONGEST_DELAY = 60000;
  const REVOKED = ["revoked", "not_granted", "capability_disabled", "capability_removed"];
  // Repeating these cannot succeed by itself; the user decides.
  const FINAL = ["quota_exceeded", "invalid_argument", "transform_error"];

  // identity(kind, deckId) -> { path, k }. remember/forget: the recovery copy.
  // open(): whether anything may be sent now. lost(): whether it never will be. delay(fn, ms): a timer.
  // elapsed(): running time in ms, never set back. now(): the wall clock.
  function createOutbox({ adapter, identity, remember, forget, open, lost, now, elapsed, random, delay, onSaved, onChange, onRevoked }) {
    let items = []; // unsaved, oldest first
    let parallel = PARALLEL; // 1 from a rate limit until a write sent after it succeeds
    let attempts = 0;
    let limited = 0; // attempts made when the last rate limit was reported

    const expect = (made) => { made.saved = new Promise((resolve) => { made.settle = resolve; }); };

    // `saved` resolves to "confirmed", or to "failed" once repeating is pointless.
    function item({ kind, deckId, path, body, after = [] }) {
      const made = { kind, deckId, path, body, bytes: D.byteSize(body), after, state: "waiting", tries: 0, sends: 0, since: elapsed(), done: false, code: null, safe: false };
      expect(made);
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
      const turn = ++attempts;
      made.state = "sending";
      made.sentAt = elapsed();
      made.sentClock = now();
      try {
        await adapter.set(made.path, D.copy(made.body));
        // A late answer from before a rate limit does not show that it is over.
        if (turn > limited) parallel = Math.min(PARALLEL, parallel + 1);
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
          if (code === "resource_exhausted") [parallel, limited] = [1, attempts];
          made.state = "retrying";
          made.code = code;
          made.tries += 1;
          const wait = Math.min(LONGEST_DELAY, FIRST_DELAY * 2 ** (made.tries - 1)) * (0.5 + random() / 2);
          delay(() => {
            // A delay from before an earlier repeat must not cut this one short.
            if (made.state !== "retrying" || made.done || attempt !== made.sends) return;
            made.state = "waiting";
            pump();
          }, wait);
        }
      }
      onChange();
      pump();
    }

    // Whether a write may be repeated before its time in running time. Once in STUCK for
    // each write, so that many returns to the app or clock changes do not add up. Never
    // between a rate limit and the next success.
    function early(made) {
      if (parallel === 1) return false;
      if (made.early !== undefined && elapsed() - made.early < STUCK) return false;
      made.early = elapsed();
      return true;
    }
    const unanswered = (made) => made.state === "sending"
      && (elapsed() - made.sentAt >= STUCK || (now() - made.sentClock >= STUCK && early(made)));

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
      // automatic: not asked for by the user. What failed for good stays, and a rate
      // limit keeps its delay: the platform did answer, and asked for less.
      retry({ automatic = false } = {}) {
        for (const one of items) {
          const again = automatic
            ? one.state === "retrying" && one.code !== "resource_exhausted" && early(one)
            : one.state === "retrying" || one.state === "failed";
          if (again || unanswered(one)) {
            // Its answer was "failed" and is open again. Whoever waits for the queue would
            // otherwise ask for ever without a pause, and freeze the page.
            if (one.state === "failed") expect(one);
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
      // Running time in whole ms until the next unanswered write may be repeated: 0 if one
      // may be now, null if nothing is left that is sent by itself.
      untilRepeat() {
        if (!items.some((one) => one.state !== "failed")) return null;
        const sending = items.filter((one) => one.state === "sending");
        return Math.max(0, Math.ceil(STUCK - Math.max(0, ...sending.map((one) => elapsed() - one.sentAt))));
      },
      items: () => items.slice(),
    };
  }

  const api = { createOutbox, STUCK, LONGEST_CHECK };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).outbox = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
