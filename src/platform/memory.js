// A platform that keeps everything in memory: for tests, for local development, and
// for using the app where nothing can be saved. All work is gone when the app closes.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { describePlatform } = node ? require("./platform.js") : root.Flashcards.platform;
  const { createMemoryAdapter } = node ? require("../storage/memory-adapter.js") : root.Flashcards.memoryAdapter;

  // ai: a simulated AI for tests and local development (dev/), or null.
  function openMemoryPlatform({ ai = null } = {}) {
    return describePlatform({
      name: "memory",
      storage: createMemoryAdapter(),
      ai,
      capabilities: {
        identity: "unsupported", persistence: "unsupported", sync: "unsupported", ai: ai ? "available" : "unsupported",
        readFiles: "available", saveFiles: "not_built",
      },
    });
  }

  const api = { openMemoryPlatform };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).memoryPlatform = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
