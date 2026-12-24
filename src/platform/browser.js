// Browser code that every platform adapter can use. It knows no platform.
(function (root) {
  "use strict";

  // Tells users of one browser apart without storing their id. Copies of unsaved work
  // are filed under the result: changing it would hide the copies users already have.
  function scopeOf(text) {
    let one = 2166136261;
    let two = 5381;
    for (const ch of text) {
      one = Math.imul(one ^ ch.codePointAt(0), 16777619) >>> 0;
      two = (Math.imul(two, 33) + ch.codePointAt(0)) >>> 0;
    }
    return one.toString(36) + two.toString(36);
  }

  // Calls back when the app returns to the foreground or the network comes back.
  // page: the window, or null where there is none. Returns a stop function.
  function onResume(page, callback) {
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
  }

  const api = { scopeOf, onResume };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).browser = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
