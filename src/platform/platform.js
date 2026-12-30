// The platform interface (D-11, docs/architecture.md "Platform interface"): what a
// deployment gives the shared code. Shared code asks platform.can("ai"), never which
// platform it runs on.
//
//   name          for diagnostics and wording only, never for decisions
//   storage       a storage adapter (docs/storage.md "Adapter contract"), or null if
//                 nothing can be saved here. Changes from other devices and the return
//                 to the app arrive through it (subscribe, onResume)
//   recovery      copies of unsaved work in this browser (recovery.js), or null
//   ai            asks the user's AI, on the user's own plan, or null:
//                   name                  how to call it on screen, such as "Claude"
//                   ask(prompt, { signal, onText })  resolves with the reply, read as JSON.
//                     onText(text): everything written so far. Rejects with { code, text }:
//                     a code of AI_ERRORS, and what was written before it failed, if any.
//                     Call it only when the user asks for it, and never in a loop
//   saveFile      saveFile(filename, text) offers the user a file, or null. Resolves once
//                 the file was handed to the device, which does not show that it was
//                 kept. Rejects with { code }: "declined" or "failed". Call it only when
//                 the user asks for it
//   olderCopies   how the user gets decks out of a copy of the app made before it could
//                 export (docs/import-export.md), where the platform has such copies, or
//                 null: { steps: [texts], message }, the message being for the user to send
//   capabilities  the state of each capability below
//
// Files the user picks are read by the page itself (files/extract.js), so "readFiles"
// needs no function.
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

  const AI_ERRORS = Object.freeze([
    "cancelled", // by the signal
    "not_allowed", // the user declined
    "unavailable", // not for this user, plan or view
    "signed_out",
    "limit_reached", // the user's own usage limit
    "busy", // too many requests; later
    "refused", // the AI declined this request
    "too_long",
    "unreadable", // no JSON, or cut off
    "failed", // anything else
  ]);

  // Every capability needs a state, so that none is forgotten when one is added.
  function describePlatform({ name, storage = null, recovery = null, ai = null, saveFile = null, olderCopies = null, capabilities }) {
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
    if ((capabilities.ai === "available") !== (typeof ai?.ask === "function")) {
      throw new TypeError("AI is available exactly when the platform can be asked.");
    }
    if ((capabilities.saveFiles === "available") !== (typeof saveFile === "function")) {
      throw new TypeError("Files can be saved exactly when the platform offers a way to.");
    }
    const states = Object.freeze({ ...capabilities });
    const stateOf = (capability) => {
      if (!CAPABILITIES.includes(capability)) throw new TypeError(`Unknown capability: ${capability}`);
      return states[capability];
    };
    return Object.freeze({
      name, storage, recovery, ai, saveFile, olderCopies, capabilities: states,
      can: (capability) => stateOf(capability) === "available",
    });
  }

  const api = { CAPABILITIES, STATES, AI_ERRORS, describePlatform };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).platform = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
