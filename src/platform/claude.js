// The Claude Artifact deployment behind the platform interface (platform.js). Tested
// only against a stand-in for the platform.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { describePlatform } = node ? require("./platform.js") : root.Flashcards.platform;
  const { createArtifactAdapter } = node ? require("../storage/artifact-adapter.js") : root.Flashcards.artifactAdapter;
  const { createRecovery } = node ? require("../storage/recovery.js") : root.Flashcards.recovery;

  // claude: the platform's object. page: the window. browserStorage: such as
  // localStorage, or null. Can take a minute, and fails if the platform does: a
  // failure does not mean that the user is signed out.
  async function openClaudePlatform({ claude, page = null, browserStorage = null }) {
    const storage = await createArtifactAdapter({ claude, page });
    // Without personal storage the platform does not say why: signed out, or refused.
    const personal = storage ? "available" : "unavailable";
    return describePlatform({
      name: "claude",
      storage,
      recovery: storage && browserStorage ? createRecovery({ storage: browserStorage, scope: storage.scope }) : null,
      capabilities: {
        identity: personal, persistence: personal, sync: personal,
        ai: "not_built", readFiles: "not_built", saveFiles: "not_built",
      },
    });
  }

  const api = { openClaudePlatform };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).claudePlatform = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
