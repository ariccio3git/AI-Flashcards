// Looks at what this browser keeps. Loaded first, so that `boot` is read before any other
// code of the page runs. Reading changes nothing. Test code, not part of the app.
(function (root) {
  "use strict";

  const COPY = "flashcards.unsaved."; // the production prefix (src/storage/recovery.js)
  const MARK = "td11-mark."; // written without any production code

  // Short text to compare two values. Not for security.
  function digest(value) {
    let [a, b] = [3735928559, 1103547991];
    for (const char of JSON.stringify(value)) {
      a = Math.imul(a ^ char.codePointAt(0), 2654435761) >>> 0;
      b = Math.imul(b ^ char.codePointAt(0), 1597334677) >>> 0;
    }
    return a.toString(36) + b.toString(36);
  }

  // open(): gives the Storage object, and may throw. "none", "error" and an empty but
  // readable storage are different findings; the production code treats them alike.
  function look(open) {
    try {
      const storage = open();
      if (!storage) return { state: "none", keys: 0, copies: [], marks: {} };
      const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(Boolean);
      return {
        state: "ok", keys: keys.length,
        copies: keys.filter((key) => key.startsWith(COPY)).map((key) => [key, storage.getItem(key)]),
        marks: Object.fromEntries(keys.filter((key) => key.startsWith(MARK)).map((key) => [key.slice(MARK.length), storage.getItem(key)])),
      };
    } catch (error) {
      return { state: "error", error: String(error && error.name), keys: 0, copies: [], marks: {} };
    }
  }
  // The answers that have a readable copy of this user and test area.
  function answersIn(seen, scope) {
    const out = new Set();
    for (const [key, text] of seen.copies) {
      if (!key.startsWith(`${COPY}${scope}.`)) continue;
      try {
        for (const id of Object.keys(JSON.parse(text).doc.sessions?.s1?.answers || {})) out.add(id);
      } catch { /* an unreadable copy is no copy */ }
    }
    return [...out].sort();
  }

  // The same storage, for the production code, with a count of what it does and what the
  // browser refuses. The production code swallows such errors, by design.
  function watched(storage) {
    const seen = { written: 0, removed: 0, errors: [] };
    const noted = (work) => { try { return work(); } catch (error) { seen.errors.push(String(error && error.name)); throw error; } };
    return { seen, storage: {
      get length() { return noted(() => storage.length); },
      key: (i) => noted(() => storage.key(i)),
      getItem: (key) => noted(() => storage.getItem(key)),
      setItem: (key, value) => noted(() => { storage.setItem(key, value); seen.written += 1; }),
      removeItem: (key) => noted(() => { storage.removeItem(key); seen.removed += 1; }),
    } };
  }

  const markIn = (open) => ({
    async put(name, value) { try { open().setItem(MARK + name, value); } catch { /* shows when it is read */ } },
    async all() { const { state, marks } = look(open); return { state, marks }; },
  });
  // The same kind of mark in IndexedDB: is only localStorage lost, or everything?
  function markInIndexedDb(open, ms = 5000) {
    const request = (work) => Promise.race([
      new Promise((resolve, reject) => { const asked = work(); asked.onsuccess = () => resolve(asked.result); asked.onerror = () => reject(asked.error); if ("onupgradeneeded" in asked) asked.onupgradeneeded = () => asked.result.createObjectStore("marks"); }),
      new Promise((_, reject) => { setTimeout(() => reject(new Error("no answer")), ms); }),
    ]);
    async function store(mode, work) {
      const db = await request(() => open().open("td11", 1));
      try { return await work(db.transaction("marks", mode).objectStore("marks")); } finally { db.close(); }
    }
    return {
      async put(name, value) { try { await store("readwrite", (marks) => request(() => marks.put(value, name))); } catch { /* shows when it is read */ } },
      async all() {
        try {
          return await store("readonly", async (marks) => {
            const [names, values] = await Promise.all([request(() => marks.getAllKeys()), request(() => marks.getAll())]);
            return { state: "ok", marks: Object.fromEntries(names.map((name, i) => [name, values[i]])) };
          });
        } catch (error) {
          return { state: "error", error: String(error && error.name), marks: {} };
        }
      },
    };
  }

  // Where the page runs. The origin only as a digest: a new one means new, empty storage.
  function surroundings(page) {
    const attempt = (work) => { try { return work(); } catch { return null; } };
    return {
      origin: digest(attempt(() => page.origin) || "none"), opaque: attempt(() => page.origin) === "null",
      framed: attempt(() => page.top !== page) ?? true,
      navigation: attempt(() => page.performance.getEntriesByType("navigation")[0].type) || "unknown",
      agent: attempt(() => page.navigator.userAgent) || "none",
    };
  }

  const api = { COPY, MARK, digest, look, answersIn, watched, markIn, markInIndexedDb, surroundings };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.TD11 = { browser: api, boot: look(() => root.localStorage) };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
