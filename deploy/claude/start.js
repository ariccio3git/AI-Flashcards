// Start file of the Claude Artifact deployment. It takes the place of src/start.js in the
// package that build.js makes. No simulated AI and no simulated storage: where Claude
// offers nothing, the app says so.
"use strict";
Flashcards.app.startApp({
  development: true, // Progress is a placeholder, so this is a private build only (Q-53)
  build: "BUILD-ID", // set by build.js
  openPlatform() {
    let browserStorage = null;
    try {
      browserStorage = window.localStorage;
    } catch { /* the browser refuses it: no copies of unsaved work */ }
    return Flashcards.claudePlatform.openClaudePlatform({ claude: window.claude, page: window, browserStorage });
  },
});
