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

  // Copies made before decks could be exported have no way out of their own, and may never
  // get one. Tested once (docs/validation.md "Legacy export from an existing copy"); the
  // counts were added since. [P] wording.
  const OLDER_COPIES = Object.freeze({
    steps: Object.freeze([
      "Open the old copy. For each deck, note its number of cards, sessions and answers. Then copy the link of that copy.",
      "Start a new chat with Claude in the account the old copy belongs to. Paste the message below, with the link in place of [link].",
      "Save the file that Claude makes, and choose it above. You then compare it with the old copy before anything is imported.",
    ]),
    message: "This is my own artifact: [link]. Read its saved data without changing the data or the artifact. In my private area, read every document in app/control, app/content and app/progress, including all pages. "
      + 'Create a file with the documents unchanged: {"documents": [[path, document], …], "counts": {…}}. Each path starts with "app/". Copy the data with your tools; don\'t retype, summarize or invent anything. '
      + 'In "counts", give the number of documents the database reports for each collection. If this isn\'t possible, say why and stop.',
  });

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
      olderCopies: storage ? OLDER_COPIES : null,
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
