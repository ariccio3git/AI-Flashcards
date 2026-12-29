// The storage adapter contract, implemented in memory. Contract: docs/storage.md.
//
// Paths are relative to the signed-in user's private area: "app/<kind>/<id>", with
// kind "content", "progress" or "control". Every call returns a promise.
//   get(path)               the stored document, or undefined if there is none
//   set(path, doc)          replaces the whole document; resolves once stored
//   delete(path)            succeeds if there is nothing to delete
//   list(collection)        every document in the collection, as [id, doc] pairs;
//                           complete, or it fails
//   subscribe(collection, onChange(id, doc), onEnd(code))   optional; returns a stop
//                           function. Changes may be repeated or come from a cache
//   onResume(callback)      optional; the app is visible or online again
//   disposable              true only if everything stored is test data. Compaction and
//                           permanent deletion refuse to run elsewhere (maintenance.js)
//   its maintenance lock    optional; what the owner approved for this platform's real data
//                           (docs/storage.md "Activation"). Missing: locked
//   scope                   optional; tells users of one browser apart
// get and list answer from storage, not from a cache, or fail. A confirmed write is in
// every read that starts later, on every device; restoring and permanently deleting a
// deck rely on that (maintenance.js).
// A failed call rejects with an Error whose `code` is "unavailable",
// "resource_exhausted", "quota_exceeded", "invalid_argument", "transform_error",
// "revoked", "not_granted", "capability_disabled" or "capability_removed".
// Every document has a unique sort key `k`; an adapter may read in its order.
// A failed write may still be applied, now or later.
//
// This simulates the platform for tests. It verifies nothing about it.
(function (root) {
  "use strict";

  const D = typeof module !== "undefined" && module.exports ? require("../core/documents.js") : root.Flashcards.documents;

  function storageError(code) {
    return Object.assign(new Error(`Storage error: ${code}`), { code });
  }

  function createMemoryAdapter({ maxDocumentBytes = 256 * 1024 } = {}) {
    const docs = new Map(); // path -> JSON text, so callers never share objects
    const rules = [];
    const late = []; // failed writes that will still arrive
    const watchers = new Set();
    const writes = []; // applied set and delete calls, for tests
    const written = new Map(); // path -> the only text it may ever hold (D-06)
    const overwrites = []; // paths written with different content, for tests

    function notify(path) {
      const at = path.lastIndexOf("/");
      for (const watcher of watchers) {
        if (watcher.collection === path.slice(0, at)) {
          watcher.send(path.slice(at + 1), docs.has(path) ? JSON.parse(docs.get(path)) : undefined);
        }
      }
    }

    function apply(op, path, doc) {
      if (op === "delete") docs.delete(path);
      else {
        const text = JSON.stringify(doc);
        if (new TextEncoder().encode(text).length > maxDocumentBytes) throw storageError("invalid_argument");
        const facts = D.canonical(doc);
        if (written.has(path) && written.get(path) !== facts) overwrites.push(path);
        written.set(path, facts);
        docs.set(path, text);
      }
      writes.push({ op, path });
      notify(path);
    }

    // Returns the matching injected failure, if it is due now.
    function failure(op, path) {
      const write = op === "set" || op === "delete";
      for (const rule of rules) {
        if (rule.times <= 0 || (rule.path && !path.startsWith(rule.path))) continue;
        if (rule.op !== op && !(rule.op === "write" && write)) continue;
        if (rule.after > 0) {
          rule.after -= 1;
          continue;
        }
        rule.times -= 1;
        return rule;
      }
      return null;
    }

    function run(op, path, work) {
      const rule = failure(op, path);
      if (rule && rule.late) late.push(work);
      if (rule && !rule.applied) return Promise.reject(storageError(rule.code));
      let result;
      try {
        result = work();
      } catch (error) {
        return Promise.reject(error);
      }
      return rule ? Promise.reject(storageError(rule.code)) : Promise.resolve(result);
    }

    const read = (path) => (docs.has(path) ? JSON.parse(docs.get(path)) : undefined);
    const list = (collection) => [...docs.keys()]
      .filter((path) => path.startsWith(collection + "/") && !path.slice(collection.length + 1).includes("/"))
      .sort()
      .map((path) => [path.slice(collection.length + 1), read(path)]);

    const server = {
      disposable: true,
      get: (path) => run("get", path, () => read(path)),
      set: (path, doc) => {
        const sent = JSON.parse(JSON.stringify(doc));
        return run("set", path, () => apply("set", path, sent));
      },
      delete: (path) => run("delete", path, () => apply("delete", path)),
      list: (collection) => run("list", collection, () => list(collection)),
      subscribe(collection, onChange) {
        const watcher = { collection, send: onChange };
        watchers.add(watcher);
        return () => watchers.delete(watcher);
      },

      // Test controls.
      // op: "get", "list", "set", "delete" or "write" (set or delete).
      // path: a prefix. after: let that many matching calls succeed first.
      // applied: the change happens but the call still fails (a lost reply).
      // late: the call fails now and the change arrives at deliverLate().
      fail({ op, path, code = "unavailable", times = 1, after = 0, applied = false, late: delayed = false }) {
        rules.push({ op, path, code, times, after, applied, late: delayed });
      },
      heal: () => { rules.length = 0; },
      deliverLate: () => { for (const work of late.splice(0)) work(); },
      seed: (path, doc) => { docs.set(path, JSON.stringify(doc)); },
      peek: read,
      paths: () => [...docs.keys()].sort(),
      writes,
      overwrites,

      // One device's connection. Offline, reads fail and writes wait (as observed
      // on the platform). Held writes wait until release().
      device() {
        let online = true;
        let holding = false;
        const waiting = [];
        const unheard = [];
        const reading = (call) => (online ? call() : Promise.reject(storageError("unavailable")));
        const write = (call) => {
          if (online && !holding) return call();
          return new Promise((resolve, reject) => waiting.push(() => call().then(resolve, reject)));
        };
        return {
          disposable: true,
          get: (path) => reading(() => server.get(path)),
          list: (collection) => reading(() => server.list(collection)),
          set: (path, doc) => {
            const sent = JSON.parse(JSON.stringify(doc));
            return write(() => server.set(path, sent));
          },
          delete: (path) => write(() => server.delete(path)),
          subscribe: (collection, onChange) => server.subscribe(collection, (id, doc) => {
            if (online) onChange(id, doc);
            else unheard.push(() => onChange(id, doc));
          }),
          offline: () => { online = false; },
          online: () => {
            online = true;
            if (!holding) for (const send of waiting.splice(0)) send();
            for (const send of unheard.splice(0)) send();
          },
          hold: () => { holding = true; },
          release: () => {
            holding = false;
            if (online) for (const send of waiting.splice(0)) send();
          },
          waiting: () => waiting.length,
        };
      },
    };
    return server;
  }

  const api = { createMemoryAdapter, storageError };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).memoryAdapter = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
