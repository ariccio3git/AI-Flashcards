// The platform interface (D-11, docs/architecture.md "Platform interface"): what a
// deployment gives the shared code. Shared code asks platform.can("ai"), never which
// platform it runs on.
//
//   name          for diagnostics and wording only, never for decisions
//   storage       a storage adapter (docs/storage.md "Adapter contract"), or null if
//                 nothing can be saved here. Changes from other devices and the return
//                 to the app arrive through it (subscribe, onResume)
//   recovery      copies of unsaved work in this browser (recovery.js), or null
//   capabilities  the state of each capability below
//
// No functions for AI or files yet: they are added with the features that use them.
(function (root) {
  "use strict";

  const CAPABILITIES = Object.freeze([
    "identity", // a signed-in user is known
    "persistence", // saved work is still there after the app closes
    "sync", // the user's other devices see it
    "ai", // cards can be generated
    "readFiles", // the user can hand the app a file
    "saveFiles", // the app can give the user a file
  ]);
  const STATES = Object.freeze([
    "available", // works now
    "unavailable", // built, but not for this user or view, for example signed out
    "not_built", // the application does not have it yet; says nothing about the platform
    "unsupported", // the platform cannot do it
  ]);

  // Every capability needs a state, so that none is forgotten when one is added.
  function describePlatform({ name, storage = null, recovery = null, capabilities }) {
    if (!name) throw new TypeError("A platform needs a name.");
    for (const key of Object.keys(capabilities)) {
      if (!CAPABILITIES.includes(key)) throw new TypeError(`Unknown capability: ${key}`);
    }
    for (const key of CAPABILITIES) {
      if (!STATES.includes(capabilities[key])) throw new TypeError(`The state of "${key}" is missing or unknown.`);
    }
    if (!storage && (capabilities.persistence === "available" || capabilities.sync === "available")) {
      throw new TypeError("Nothing can be saved or synchronized without storage.");
    }
    const states = Object.freeze({ ...capabilities });
    const stateOf = (capability) => {
      if (!CAPABILITIES.includes(capability)) throw new TypeError(`Unknown capability: ${capability}`);
      return states[capability];
    };
    return Object.freeze({
      name, storage, recovery, capabilities: states,
      can: (capability) => stateOf(capability) === "available",
    });
  }

  const api = { CAPABILITIES, STATES, describePlatform };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).platform = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
