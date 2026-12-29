// Best-effort copy of unsaved work in the browser, so that it can be sent again
// after the app was closed. The browser may refuse, lose or clear it at any time:
// never tell the user that work is safe because it is here.
//
// storage: a Storage object such as localStorage, or null.
// scope:   identifies the signed-in user without revealing them (adapter.scope).
// An entry is { path, doc, workspace }. It is removed once `path` is confirmed.
(function (root) {
  "use strict";

  function createRecovery({ storage, scope }) {
    const prefix = `flashcards.unsaved.${scope}.`;
    return {
      entries() {
        const out = [];
        try {
          const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((key) => key && key.startsWith(prefix));
          for (const key of keys) {
            try {
              const entry = JSON.parse(storage.getItem(key));
              if (entry && entry.doc && entry.path === key.slice(prefix.length)) out.push(entry);
            } catch { /* one unreadable entry does not hide the others */ }
          }
        } catch { /* no storage */ }
        return out;
      },
      // Copies that are there but cannot be read, as they were found.
      unreadable() {
        const out = [];
        try {
          const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((key) => key && key.startsWith(prefix));
          for (const key of keys) {
            const raw = storage.getItem(key);
            const path = key.slice(prefix.length);
            let entry = null;
            try { entry = JSON.parse(raw); } catch { /* reported below */ }
            if (raw !== null && !(entry && entry.doc && entry.path === path)) out.push({ path, raw });
          }
        } catch { /* no storage */ }
        return out;
      },
      // True only if the entry is there afterwards.
      save(entry) {
        try {
          const text = JSON.stringify(entry);
          storage.setItem(prefix + entry.path, text);
          return storage.getItem(prefix + entry.path) === text;
        } catch {
          return false;
        }
      },
      remove(path) {
        try {
          storage.removeItem(prefix + path);
        } catch { /* sent again at the next launch, which changes nothing */ }
      },
    };
  }

  const api = { createRecovery };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).recovery = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
