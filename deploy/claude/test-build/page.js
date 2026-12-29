// TEST BUILD ONLY (build.js --stage6). Puts the stage 6 test between the application and
// Claude, and shows it: a bar with what happens now, and a sheet when the tester has to do
// something. The application's own files are unchanged. While a test is open its pages can
// be seen but not used, so that nobody studies in the middle of a comparison.
"use strict";
(function () {
  const F = window.Flashcards;
  const { h } = F.dom;
  const { startApp } = F.app;
  const make = F.workspace.createWorkspace;
  const open = F.claudePlatform.openClaudePlatform;

  const place = document.createElement("style");
  place.textContent = `
    #stage6-bar { position: sticky; top: 0; z-index: 20; display: flex; gap: 12px; align-items: center; justify-content: space-between; padding: calc(6px + env(safe-area-inset-top)) 12px 6px; background: #7a4f00; color: #fff; font: 600 14px/1.35 system-ui; }
    #stage6-bar button { flex: none; min-height: 44px; padding: 0 14px; }
    #stage6-sheet { position: fixed; inset: 0; z-index: 30; display: grid; place-items: center; overflow: auto; padding: calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom)); background: rgb(0 0 0 / .6); }
    #stage6-sheet > div { display: grid; gap: 12px; width: min(560px, 100%); padding: 20px; border-radius: 10px; background: var(--surface); color: var(--ink); }
    #stage6-sheet.strong { background: #b3261e; }
    #stage6-sheet textarea { width: 100%; height: 45vh; font: 12px/1.4 ui-monospace, monospace; }
    #stage6-sheet button { min-height: 48px; }`;
  document.head.append(place);

  const label = h("span", { role: "status", id: "stage6-status" }, "TEST BUILD · opening");
  const more = h("button", { type: "button", class: "btn", id: "stage6-report" }, "Report");
  document.body.prepend(h("div", { id: "stage6-bar" }, label, more));
  for (const part of document.querySelectorAll(".shell, .skip")) part.inert = true;

  let sheet = null;
  const dismiss = () => { sheet?.remove(); sheet = null; };
  function show({ title, strong = false }, ...parts) {
    dismiss();
    const heading = h("h2", { id: "stage6-title", tabindex: "-1" }, title);
    sheet = h("div", { id: "stage6-sheet", class: strong ? "strong" : null, role: "dialog", "aria-modal": "true", "aria-labelledby": "stage6-title" }, h("div", null, heading, ...parts));
    document.body.append(sheet);
    heading.focus();
  }
  const button = (text, onclick, main) => h("button", { type: "button", class: `btn ${main ? "primary" : ""}`, onclick }, text);

  // Screens that turn off stop the page's clocks. Not every view allows this.
  let awake = null;
  async function stayAwake() {
    try { awake = await navigator.wakeLock.request("screen"); } catch { awake = null; }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") stayAwake(); });

  let device = null;
  let documents = null;
  const ui = {
    status(text, figures) {
      const { run, me } = test ? test.state() : {};
      if (figures?.documents) documents = figures.documents;
      device = me;
      label.textContent = ["TEST BUILD", run && `run ${run.n}`, device && `${device} device`, text, documents && `${documents} documents`].filter(Boolean).join(" · ");
    },
    ask: ({ title, lines, choices, strong }) => new Promise((resolve) => {
      show({ title, strong }, lines.map((line) => h("p", null, line)), choices.map((choice, i) => button(choice.label, () => {
        dismiss();
        stayAwake();
        resolve(choice.id);
      }, i === 0 && !strong)));
    }),
    dismiss,
    report(text, verdict, unfinished = false) {
      const said = h("p", { role: "status" });
      const box = h("textarea", { readonly: true, "aria-label": "Report", id: "stage6-text" });
      box.value = text;
      const copy = button("Copy the report", async () => {
        try {
          await navigator.clipboard.writeText(text);
          said.textContent = "Copied. Paste it outside the app.";
        } catch {
          box.focus();
          box.select();
          said.textContent = document.execCommand?.("copy") ? "Copied. Paste it outside the app." : "Copying isn't allowed here. The text is selected: copy it yourself.";
        }
      }, true);
      show({ title: unfinished ? "Report so far" : `Finished: ${verdict}` }, box, copy, said,
        unfinished && !test.state().over && button("End this run (Incomplete)", async () => { dismiss(); await test.abandon(); }), button("Close", dismiss));
    },
  };
  more.addEventListener("click", async () => {
    if (sheet || !test?.state().run) return;
    try {
      const made = await test.text();
      if (!sheet) ui.report(made.text, made.verdict, !test.state().over);
    } catch (error) {
      label.textContent = `TEST BUILD · no report: ${error?.message || error}`;
    }
  });

  let test = null;
  // Coarse on purpose: no version, no name.
  const about = `${/iPhone|iPad|Android|Windows|Mac|Linux/.exec(navigator.userAgent)?.[0] || "unknown"}, ${navigator.maxTouchPoints ? "touch" : "no touch"}, ${screen.width}×${screen.height}`;
  const bar = () => {
    const place = document.getElementById("savebar");
    return document.visibilityState === "visible" && place?.innerText.trim() ? place.innerText : null;
  };

  let build = null;
  F.app.startApp = (given) => {
    build = given.build;
    return startApp(given);
  };
  F.claudePlatform.openClaudePlatform = (options) => {
    test ||= window.Stage6.engine.createStage6({ claude: options.claude, page: options.page, browserStorage: options.browserStorage, build, ui, bar, about });
    return test.openPlatform(open, options);
  };
  F.workspace.createWorkspace = (options) => (test ? test.openWorkspace(make, options) : make(options));
  setInterval(() => test?.lookAtStatus(), 250);
})();
