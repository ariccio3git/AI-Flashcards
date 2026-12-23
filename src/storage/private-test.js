// The controlled configuration for validating compaction and permanent deletion on the
// platform (docs/validation.md "Private maintenance test"). For a private Artifact with
// made-up data only; not part of the app that users get.
//
// It works in an area of its own, never on the app's data. Everything is off until
// switched on, one switch at a time.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { createArtifactAdapter } = node ? require("./artifact-adapter.js") : root.Flashcards.artifactAdapter;
  const { createRecovery } = node ? require("./recovery.js") : root.Flashcards.recovery;
  const { createWorkspace } = node ? require("./workspace.js") : root.Flashcards.workspace;

  // run: names the area; a new name starts empty.
  // compaction, purge: allow it when asked for. automatic: also by itself.
  // eager: compact from 2 documents instead of 20.
  // slowDeletes: ms to wait before each deletion, to leave time to close the app.
  // Resolves to null where there is no personal storage.
  async function openPrivateTest({
    claude, page = null, storage = null, run, today, appVersion,
    compaction = false, purge = false, automatic = false, eager = false, slowDeletes = 0, ...options
  }) {
    if (!run) throw new TypeError("A private test needs a name.");
    const adapter = await createArtifactAdapter({ claude, page, testArea: run });
    if (!adapter) return null;
    const paced = {
      ...adapter,
      async delete(path) {
        if (slowDeletes) await new Promise((resolve) => { setTimeout(resolve, slowDeletes); });
        return adapter.delete(path);
      },
    };
    return createWorkspace({
      ...options, adapter: paced, today, appVersion,
      recovery: storage && createRecovery({ storage, scope: adapter.scope }),
      maintenance: { compaction, purge, automatic },
      ...(eager ? { capacity: { warn: 0 } } : {}),
    });
  }

  const api = { openPrivateTest };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).privateTest = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
