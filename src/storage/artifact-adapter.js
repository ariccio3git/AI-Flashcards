// The adapter contract (docs/storage.md) on Claude Artifact storage: capability `db`
// of runtime contract 0.2.111, with `user` for the private area.
// Tested only against a stand-in for the platform.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const PAGE = 200; // documents per query; the platform allows 1,000
  const CODES = ["invalid_argument", "resource_exhausted", "quota_exceeded", "unavailable", "revoked",
    "not_granted", "capability_disabled", "capability_removed", "transform_error"];

  const failure = (code, message) => Object.assign(new Error(message || `Storage error: ${code}`), { code });
  // Unknown codes count as "unavailable", as the contract asks. A bad path throws a
  // TypeError, which repeating cannot help.
  function classify(error) {
    if (error instanceof TypeError) return failure("invalid_argument", error.message);
    const code = error && error.code;
    return failure(CODES.includes(code) ? code : "unavailable", error && error.message);
  }
  const attempt = async (call) => {
    try {
      return await call();
    } catch (error) {
      throw classify(error);
    }
  };

  // Tells users of one browser apart without storing their id.
  function scopeOf(text) {
    let one = 2166136261;
    let two = 5381;
    for (const ch of text) {
      one = Math.imul(one ^ ch.codePointAt(0), 16777619) >>> 0;
      two = (Math.imul(two, 33) + ch.codePointAt(0)) >>> 0;
    }
    return one.toString(36) + two.toString(36);
  }

  // Resolves to null if this view has no personal storage: use the memory adapter
  // and warn that nothing is saved. Can take a minute; the caller limits the wait.
  // testArea: the name of a separate area for made-up data (private-test.js). Only
  // there may compaction and permanent deletion run before they are accepted.
  async function createArtifactAdapter({ claude, page = null, pageSize = PAGE, testArea = null }) {
    if (testArea !== null && !/^[a-z0-9-]{1,40}$/.test(testArea)) throw new TypeError("A test area is named with a-z, 0-9 and -.");
    const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
    const uid = db && user ? await user.id() : null;
    if (!uid) return null;
    const area = testArea === null ? "" : `/private-test/${testArea}`;
    const base = `data/users/${uid}${area}`;
    const plain = (snapshot) => JSON.parse(JSON.stringify(snapshot.data())); // delivered data is frozen
    // Only a definite `false` means that storage itself answered.
    const answered = (snapshot) => {
      if (!snapshot.metadata || snapshot.metadata.fromCache !== false) throw failure("unavailable", "Only a cached copy is available.");
      return snapshot;
    };
    const unsaved = (snapshot) => !!(snapshot.metadata && snapshot.metadata.hasPendingWrites);

    return {
      scope: scopeOf(uid + area),
      disposable: testArea !== null,

      get: (path) => attempt(async () => {
        const found = answered(await db.doc(`${base}/${path}`).get());
        if (unsaved(found)) throw failure("unavailable", "This document is not saved yet.");
        return found.exists ? plain(found) : undefined;
      }),
      set: (path, doc) => attempt(() => db.doc(`${base}/${path}`).set(JSON.parse(JSON.stringify(doc)))),
      delete: (path) => attempt(() => db.doc(`${base}/${path}`).delete()),

      // All documents, page by page in order of `k`, which is unique. The platform has
      // no cursor: each page asks for what follows the last key. Documents this page
      // has not saved yet are left out.
      list: (path) => attempt(async () => {
        const collection = db.collection(`${base}/${path}`);
        const out = [];
        for (let last = null; ;) {
          const from = last === null ? collection : collection.where("k", ">", last);
          const { docs } = answered(await from.orderBy("k").limit(pageSize).get());
          for (const found of docs) if (!unsaved(found)) out.push([found.id, plain(found)]);
          if (docs.length < pageSize) return out;
          const next = docs[docs.length - 1].data().k;
          if (typeof next !== "string" || (last !== null && !(next > last))) throw failure("unavailable", "The pages do not advance.");
          last = next;
        }
      }),

      // onChange(id, doc), with undefined for a removed document. onEnd(code) once if
      // the platform ends the subscription.
      subscribe(path, onChange, onEnd = () => {}) {
        try {
          return db.collection(`${base}/${path}`).onSnapshot((snapshot) => {
            for (const change of snapshot.docChanges()) {
              onChange(change.doc.id, change.type === "removed" ? undefined : plain(change.doc));
            }
          }, (error) => onEnd(classify(error).code));
        } catch (error) {
          onEnd(classify(error).code);
          return () => {};
        }
      },

      // Calls back when the app returns to the foreground or the network comes back.
      onResume(callback) {
        if (!page) return () => {};
        const shown = () => { if (page.document.visibilityState === "visible") callback(); };
        page.document.addEventListener("visibilitychange", shown);
        page.addEventListener("online", callback);
        page.addEventListener("pageshow", callback);
        return () => {
          page.document.removeEventListener("visibilitychange", shown);
          page.removeEventListener("online", callback);
          page.removeEventListener("pageshow", callback);
        };
      },
    };
  }

  const api = { createArtifactAdapter };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).artifactAdapter = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
