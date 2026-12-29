// TEST BUILD ONLY (build.js --test). Never part of the app: the production build refuses
// it. A switch that holds saves back while the connection stays up, as in the TD-11 test
// L2: held writes are not handed to the platform until released, and are gone if the
// page is closed first. Reading is untouched. Made-up data only.
"use strict";
(function () {
  const open = Flashcards.claudePlatform.openClaudePlatform;
  const waiting = [];
  let holdSaves = false;

  const bar = document.createElement("div");
  bar.style.cssText = "display:flex;gap:12px;align-items:center;justify-content:center;padding:calc(6px + env(safe-area-inset-top)) 8px 6px;background:#7a4f00;color:#fff;font:600 14px system-ui";
  const label = document.createElement("span");
  const button = document.createElement("button");
  button.type = "button";
  button.id = "hold-saves";
  button.style.cssText = "min-height:44px;padding:0 16px";
  const show = () => {
    label.textContent = `TEST BUILD · ${holdSaves ? `saves held: ${waiting.length} waiting` : "saves are sent"}`;
    button.textContent = holdSaves ? "Release saves" : "Hold saves";
  };
  button.addEventListener("click", () => {
    holdSaves = !holdSaves;
    if (!holdSaves) for (const send of waiting.splice(0)) send();
    show();
  });
  bar.append(label, button);
  document.body.prepend(bar);
  show();

  Flashcards.claudePlatform.openClaudePlatform = async (options) => {
    const platform = await open(options);
    if (!platform.storage) return platform;
    const real = platform.storage;
    // Its own place for unsaved copies, so that they never meet those of the app itself.
    const scope = `${real.scope}-test`;
    const storage = {
      ...real,
      scope,
      set(path, doc) {
        if (!holdSaves) return real.set(path, doc);
        const sent = JSON.parse(JSON.stringify(doc));
        return new Promise((resolve, reject) => {
          waiting.push(() => real.set(path, sent).then(resolve, reject));
          show();
        });
      },
    };
    const { name, ai, saveFile, capabilities } = platform;
    const recovery = options.browserStorage ? Flashcards.recovery.createRecovery({ storage: options.browserStorage, scope }) : null;
    return Flashcards.platform.describePlatform({ name, storage, recovery, ai, saveFile, capabilities });
  };
})();
