// The Claude Artifact deployment behind the platform interface (platform.js). Tested
// only against a stand-in for the platform.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { describePlatform } = node ? require("./platform.js") : root.Flashcards.platform;
  const { createArtifactAdapter } = node ? require("../storage/artifact-adapter.js") : root.Flashcards.artifactAdapter;
  const { createRecovery } = node ? require("../storage/recovery.js") : root.Flashcards.recovery;

  // Asking Claude on the user's own account ("sample", runtime contract 0.2.113, as
  // documented). The first request makes Claude ask the user for permission.
  const CODES = {
    cancelled: "cancelled", not_granted: "not_allowed", session_expired: "signed_out", rate_limited: "busy", refused: "refused",
    prompt_too_large: "too_long", invalid_json: "unreadable", empty_completion: "unreadable",
    sampling_disabled: "unavailable", not_declared: "unavailable", capability_disabled: "unavailable", capability_removed: "unavailable",
  };
  function createAi(sample) {
    return {
      name: "Claude",
      async ask(prompt, { signal, onText = () => {} } = {}) {
        try {
          // No replay of an earlier answer: asking again is meant to give new cards.
          return await sample.json(prompt, { cache: false, ...(signal ? { signal } : {}), onText: ({ text }) => onText(text) });
        } catch (error) {
          const code = error?.code === "rate_limited" && error.reason === "usage_limit" ? "limit_reached" : CODES[error?.code] || "failed";
          throw Object.assign(new Error(`Claude did not answer: ${error?.code || "unknown"}`), { code, text: typeof error?.text === "string" ? error.text : "" });
        }
      },
    };
  }

  // Offering a file ("downloads", runtime contract 0.2.114, as documented). The viewer
  // usually confirms, and may decline.
  const createSaveFile = (downloads) => async (filename, text) => {
    try {
      await downloads.save({ filename, data: text });
    } catch (error) {
      throw Object.assign(new Error(`The file was not saved: ${error?.code || "unknown"}`), { code: error?.code === "declined" ? "declined" : "failed" });
    }
  };

  // claude: the platform's object. page: the window. browserStorage: such as
  // localStorage, or null. Can take a minute, and fails if the platform does: a
  // failure does not mean that the user is signed out.
  async function openClaudePlatform({ claude, page = null, browserStorage = null }) {
    // Asked for together, because a view without them can take a minute to say so. AI
    // that can't be reached never keeps the user from their decks.
    const [storage, sample, downloads] = await Promise.all([
      createArtifactAdapter({ claude, page }),
      (async () => claude.use("sample"))().catch(() => null),
      (async () => claude.use("downloads"))().catch(() => null),
    ]);
    // Without personal storage the platform does not say why: signed out, or refused.
    const personal = storage ? "available" : "unavailable";
    return describePlatform({
      name: "claude",
      storage,
      ai: sample ? createAi(sample) : null,
      saveFile: downloads ? createSaveFile(downloads) : null,
      recovery: storage && browserStorage ? createRecovery({ storage: browserStorage, scope: storage.scope }) : null,
      capabilities: {
        identity: personal, persistence: personal, sync: personal,
        ai: sample ? "available" : "unavailable", readFiles: "available", saveFiles: downloads ? "available" : "unavailable",
      },
    });
  }

  const api = { openClaudePlatform };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).claudePlatform = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
