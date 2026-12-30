// The save status with Retry and Export, adding work from an export, and the notice for
// unsent work found on this device (Q-52). The work and its rules are the workspace's.
(function (root) {
  "use strict";

  const F = root.Flashcards;
  const { h, plural } = F.dom;
  const { refusal } = F.model;
  const { SLOW, saveView } = F.saveModel;

  const MAX_FILE = 30 * 1024 * 1024;

  function createSaving({ app, dialog, say, changed, today }) {
    const putOff = new Set(); // held work the user put off for this visit
    let timer = null;
    let live = null; // updates the open dialog

    const workspace = () => app.workspace();
    const persistent = () => (app.platform() ? app.platform().can("persistence") : null);
    const button = (label, key, onclick, kind = "") => h("button", { type: "button", class: `btn ${kind}`, "data-key": key, onclick }, label);

    function view() {
      const status = workspace()?.status() || null;
      const found = saveView({ access: app.state().access, persistent: persistent(), status });
      // Pending work turns into delayed work without any event.
      clearTimeout(timer);
      if (found.level === "pending") timer = setTimeout(changed, Math.max(0, SLOW - Math.max(status.waitingMs, status.imports.running?.waitingMs || 0)) + 50);
      return found;
    }

    function model() {
      const found = view();
      // The notice returns for work found since it was put off.
      const held = app.state().access !== "visitor" && workspace()?.status().held
        ? workspace().heldWork().paths.some((path) => !putOff.has(path)) : false;
      return { view: found, held };
    }

    function retry() {
      workspace().retry();
      workspace().sync(); // reads first, so that the status says whether storage answers
      say("Trying again…");
    }

    // The line, or the warning, for a page. Nothing where nothing can be said.
    function line(found, where = "") {
      if (found.level === "none") return [];
      const details = button("Save status", `save-details${where}`, open, "quiet");
      if (!found.attention) return [h("div", { class: "save-line" }, h("p", { class: "small muted" }, found.text), details)];
      return [h("div", { class: `note ${found.level === "failed" ? "error" : "warn"}`, role: "alert" },
        h("p", null, found.text),
        h("div", { class: "row" }, found.retry && button("Retry", `save-retry${where}`, retry, "primary"), details))];
    }

    const bar = (shown) => [
      ...line(shown.view),
      ...(shown.held ? [h("div", { class: "note warn" },
        h("p", null, h("strong", null, "Unsent work was found on this device."), " It hasn't been sent."),
        h("div", { class: "row" },
          button("Review", "held-review", reviewHeld, "primary"),
          button("Decide later", "held-later", () => {
            for (const path of workspace().heldWork().paths) putOff.add(path);
            changed();
          }, "quiet")))] : []),
    ];

    /* ---------- files ---------- */

    // Where an export goes: a file where the platform offers one, and always as text.
    // text(): what to export, asked for when it is needed.
    function exporter(text, name) {
      const said = h("p", { class: "small", role: "status" });
      const box = h("textarea", { readonly: true, rows: 6, "aria-label": "Exported text", hidden: true });
      const copy = button("Copy the text", "export-copy", async () => {
        try {
          await navigator.clipboard.writeText(box.value);
          said.textContent = "Copied. Paste it somewhere safe before you close the app.";
        } catch {
          box.select();
          said.textContent = "Copying isn't allowed here. The text is selected: copy it yourself.";
        }
      });
      copy.hidden = true;
      const show = () => {
        box.value = text();
        box.hidden = copy.hidden = false;
      };
      async function save() {
        said.textContent = "";
        try {
          await app.platform().saveFile(`${name}-${today()}.json`, text());
          said.textContent = "The file was handed to your device. Check that it is there before you close the app.";
        } catch (error) {
          if (error?.code === "declined") said.textContent = "No file was saved.";
          else {
            show();
            said.textContent = "A file couldn't be saved here. Copy the text instead.";
          }
        }
      }
      const controls = [
        app.platform().saveFile && button("Export as a file", "export-file", save, "primary"),
        button("Show as text", "export-text", show),
      ].filter(Boolean);
      return { controls, parts: [h("div", { class: "row" }, controls), box, h("div", { class: "row" }, copy), said] };
    }

    /* ---------- adding work from an export ---------- */

    function importer() {
      const said = h("div", { class: "stack tight", role: "status" });
      const tell = (...content) => said.replaceChildren(...content);
      const message = (text) => h("p", { class: "small" }, text);
      function add(text, confirmed = false) {
        let file;
        try {
          file = JSON.parse(text);
        } catch {
          return tell(message("This isn't an export of unsaved work. Nothing was added."));
        }
        if (file?.format === F.transfer.FORMAT) return tell(message("This is an export of decks. Import it under My Decks, “Import or export”. Nothing was added."));
        const result = workspace().importUnsaved(file, { confirmed });
        if (result.ok) {
          return tell(message(result.added ? "The work was added. Keep the app open until the status says that it is saved."
            : "Nothing to add: this work is already here."));
        }
        if (result.code === "other_workspace") return tell(message("This file belongs to another workspace. Nothing was added."));
        if (result.code === "unknown_origin") {
          return tell(message("The workspace this file came from had not been saved, so it can't be checked that it is this one. Add it only if you made it yourself, with this account."),
            h("div", { class: "row" }, button("Add it here", "import-confirm", () => add(text, true))));
        }
        return tell(message(result.code === "invalid" ? `${result.problems.join(" ")} Nothing was added.` : refusal(result)));
      }
      const file = h("input", {
        type: "file", accept: ".json,application/json", "data-key": "import-file",
        async onchange(event) {
          const [chosen] = event.target.files;
          event.target.value = "";
          if (!chosen) return;
          if (chosen.size > MAX_FILE) return tell(message("This file is too large to be an export. Nothing was added."));
          try {
            add(await chosen.text());
          } catch {
            tell(message("This file couldn't be read. Nothing was added."));
          }
        },
      });
      const pasted = h("textarea", { rows: 3, "data-key": "import-text" });
      return h("fieldset", { class: "options" }, h("legend", null, "Add work from an export"),
        h("label", { class: "field" }, h("span", null, "Exported file"), file),
        h("label", { class: "field" }, h("span", null, "Or paste the exported text"), pasted),
        h("div", { class: "row" }, button("Add pasted work", "import-paste", () => add(pasted.value))),
        said);
    }

    /* ---------- the save status ---------- */

    function open() {
      const state = h("p", { role: "status" });
      const again = button("Retry", "status-retry", retry);
      const out = exporter(() => JSON.stringify(workspace().exportUnsaved()), "flashcards-unsaved");
      const about = h("p", { class: "small muted" }, "An export holds the changes that aren't confirmed, with their card text. Some of them may have been stored all the same; adding them twice changes nothing.");
      const nothing = h("p", { class: "small muted" });
      const held = button("Review unsent work", "status-held", reviewHeld);
      const body = h("div", { class: "stack" }, state, h("div", { class: "row" }, again, held),
        h("div", { class: "stack tight" }, about, nothing, ...out.parts), importer());
      live = () => {
        const found = view();
        const status = workspace().status();
        state.textContent = found.text;
        again.hidden = !found.retry;
        held.hidden = !status.held;
        nothing.hidden = status.unsaved > 0;
        nothing.textContent = status.held ? "No unconfirmed changes to export here. Unsent work has its own export, under Review unsent work."
          : "There is nothing to export.";
        for (const control of out.controls) control.disabled = !status.unsaved;
      };
      live.body = body;
      dialog.open({ title: "Save status", body, cancel: "Close" });
      live();
    }

    /* ---------- unsent work of unknown origin (Q-52) ---------- */

    function reviewHeld() {
      live = null;
      const found = workspace().heldWork();
      if (!found.recoverable && !found.other) return say("There is no unsent work any more.");
      const holds = [found.answers && plural(found.answers, "answer"), found.cards && plural(found.cards, "card")].filter(Boolean).join(" and ");
      const out = exporter(() => JSON.stringify(workspace().exportHeld()), "flashcards-unsent");
      const ready = app.state().access === "ready";
      const more = h("p", { class: "warn-text", role: "status", hidden: true }, "More unsent work was found since you opened this. It isn't included: close this and review again.");
      const body = h("div", { class: "stack" },
          h("p", null, "This work can't be shown to belong to this workspace, so it wasn't sent. It may be from a visit that never reached your workspace, or from another copy of this app."),
          found.recoverable > 0 && h("p", null, holds ? `It holds ${holds} that can be recovered.` : "It holds changes that can be recovered.", " Recover it only if it is yours."),
          found.other > 0 && h("p", { class: "warn-text" }, "Some of it can't be read by this version of the app. That part can only be exported."),
          more,
          h("div", { class: "row" },
            found.recoverable > 0 && ready && button("Recover", "held-recover", () => {
              const result = workspace().keepHeld(found.eligible); // only what was reviewed
              if (!result.ok) return say(refusal(result));
              dialog.close();
              return say("Recovered. Keep the app open until the status says that it is saved.");
            }, "primary"),
            button("Discard…", "held-discard", () => confirmDiscard(found.paths), "danger")),
          h("div", { class: "stack tight" }, ...out.parts));
      live = () => { more.hidden = workspace().heldWork().paths.every((path) => found.paths.includes(path)); };
      live.body = body;
      dialog.open({ title: "Unsent work on this device", cancel: "Decide later", body });
      return null;
    }

    function confirmDiscard(paths) {
      dialog.open({
        title: "Discard this work?",
        body: h("p", null, "It is removed from this device and can't be brought back. Export it first if you may want it: work that can't be matched to this workspace may not be accepted again from a file. A save already on its way may still arrive."),
        submit: {
          label: "Discard", danger: true,
          run() {
            workspace().discardHeld(paths);
            dialog.close();
            say("Discarded from this device.");
            return null;
          },
        },
      });
    }

    /* ---------- closing ---------- */

    // Best effort: a platform or browser may not ask, so the visible status is what counts.
    window.addEventListener("beforeunload", (event) => {
      if (!workspace() || !persistent() || !(workspace().status().unsaved || workspace().status().imports.running)) return;
      event.preventDefault();
      event.returnValue = "";
    });

    // Keeps the open dialog up to date.
    function refresh() {
      if (live && !live.body?.isConnected) live = null;
      live?.();
    }

    return { view, model, line, bar, open, refresh, exporter };
  }

  F.saving = { createSaving };
})(globalThis);
