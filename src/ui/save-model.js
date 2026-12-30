// What the app says about saving. Pure: no page, no clock. Statuses: docs/storage.md
// "Save status on screen". Nothing is called saved unless storage confirmed all of it.
(function (root) {
  "use strict";

  const SLOW = 10000; // ms after which pending work is called delayed

  const view = (level, short, text, extra = {}) => ({ level, short, text, attention: !["none", "confirmed", "pending"].includes(level), retry: false, ...extra });
  const NONE = view("none", "", "");

  // access: as in app.js. persistent: saved work would outlive the app here; null if
  // the platform could not be opened. status: workspace.status(), or null.
  // Unsent work from an earlier visit (status.held) is never counted as saved: every
  // level mentions it.
  function saveView(input) {
    const found = levelOf(input);
    if (found.level === "none" || !input.status?.held) return found;
    return found.level === "confirmed"
      ? { ...found, short: "Saved; older work unsent", text: "Your other changes are saved. Unsent work from earlier is still on this device." }
      : { ...found, text: `${found.text} Unsent work from earlier is also on this device.` };
  }

  // An import is no change of the user's until it is finished, so it is told apart: nothing
  // may call everything saved while one is under way.
  function importing({ saved, total, retrying, waitingMs }) {
    const parts = total ? ` ${saved} of ${total} parts stored.` : "";
    return retrying || waitingMs >= SLOW
      ? view("delayed", "Import is waiting", `The import is waiting for your storage.${parts} Keep the app open.`, { retry: true })
      : view("pending", "Importing… keep open", `Importing…${parts} Keep the app open.`);
  }

  function levelOf({ access, persistent, status }) {
    if (access === "unreachable") return view("unavailable", "Can't save", "Nothing can be saved until your workspace is reached.");
    if (!persistent || !status || access === "loading" || access === "visitor") return NONE;
    const { unsaved, failures, retrying, waitingMs, reachable } = status;
    if (access === "revoked" || access === "read_only") {
      return view("unavailable", "Can't save", unsaved
        ? "Saving isn't possible now. What isn't confirmed is lost when the app closes: export it first."
        : "Saving isn't possible now.");
    }
    if (failures.length) {
      const full = failures.some((one) => one.code === "quota_exceeded") ? " Your storage is full." : "";
      return view("failed", "Saving failed", `Saving failed for some changes.${full} Keep the app open, then retry or export them.`, { retry: true });
    }
    if (unsaved && (retrying || !reachable || waitingMs >= SLOW)) {
      return view("delayed", "Not confirmed", "Some changes aren't confirmed as saved yet. Keep the app open: closing it can lose them.", { retry: true });
    }
    if (unsaved) return view("pending", "Saving… keep app open", "Saving… Keep the app open.");
    if (!reachable) return view("unavailable", "Storage unreachable", "Storage can't be reached right now. New changes may not be saved.", { retry: true });
    if (status.imports?.running) return importing(status.imports.running);
    return view("confirmed", "Saved", "All changes saved");
  }

  const api = { SLOW, saveView };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).saveModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
