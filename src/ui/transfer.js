// Import and export of decks (DCK-04, PLT-11): the page, the export dialog, and what other
// pages say about an import. The rules are the workspace's (storage/transfers.js), the
// words are in transfer-model.js. An import goes on while the user is on other pages.
(function (root) {
  "use strict";

  const F = root.Flashcards;
  const { h, plural, shortDate } = F.dom;
  const M = F.transferModel;
  const { SLOW } = F.saveModel;
  const MAX_FILE = F.transfer.LIMITS.fileBytes;

  // at(): the name of the current route.
  function createTransfer({ app, dialog, say, changed, at }) {
    const { back, button, head, link, note, notice } = F.pages.parts;

    let step = "choose"; // "choose", "checking", "preview", "running" or "done"
    let text = null; // the file, kept to check it again
    let plan = null;
    let chosen = new Set();
    let compared = false; // the user compared the decks of an older copy
    let problem = null; // { title, text, again, status: whether to offer Save status }
    let done = null; // { added, updated, deleted, conflicts: [{ deckId, name }], older }
    let turn = 0; // so that a late answer for an earlier file is dropped

    const workspace = () => app.workspace();
    // Lets the page show what it is doing before work that holds it up.
    const painted = () => new Promise((resolve) => { setTimeout(resolve, 30); });
    const list = (items) => h("ul", { class: "bullets" }, items.map((item) => h("li", { dir: "auto" }, item)));
    const nameOf = (deck) => deck.name || "Deck without a readable name";
    const problemNote = (found, ...actions) => h("div", { class: "note error", role: "alert" },
      h("p", null, h("strong", null, found.title), " ", found.text), actions.some(Boolean) && h("div", { class: "row" }, actions));

    /* ---------- export ---------- */

    // deckId: one deck, or null for the whole library.
    function openExport(deckId = null) {
      const name = deckId === null ? null : workspace().get(deckId)?.name || "";
      const body = h("div", { class: "stack" });
      const show = (...content) => body.replaceChildren(...content.flat(Infinity).filter(Boolean));
      const again = () => button("Try again", "export-again", () => make());
      dialog.open({ title: deckId === null ? "Export the whole library" : "Export this deck", body, cancel: "Close" });

      async function make(accept) {
        show(name && h("p", null, h("strong", { dir: "auto" }, name)),
          h("p", { role: "status" }, "Reading everything that is stored…"), h("div", { class: "working" }, h("i")));
        await painted();
        let result;
        try {
          result = await workspace().exportDecks({ deckIds: deckId === null ? null : [deckId], accept });
        } catch {
          result = { ok: false, code: "failed" };
        }
        if (!body.isConnected) return; // closed meanwhile
        const missing = (result.leftOut || []).map((deck) => `${nameOf(deck)}: ${M.reasonOf(deck.reason)}.`);
        if (result.code === "partial") {
          const { leftOut, unconfirmed } = result;
          const parts = [leftOut.length && (leftOut.length === 1 ? "this deck" : "these decks"), unconfirmed && plural(unconfirmed, "unconfirmed change")].filter(Boolean).join(" and ");
          show(h("div", { class: "note warn", role: "alert" }, h("p", null, h("strong", null, "This export would not be complete."), " No file was made yet.")),
            leftOut.length > 0 && [h("p", null, "Can't be exported:"), list(missing)],
            unconfirmed > 0 && h("p", null, `${plural(unconfirmed, "change")} on this device ${unconfirmed === 1 ? "isn't" : "aren't"} confirmed as saved and would be missing. You can wait and try again, or export unsaved work under Save status.`),
            h("div", { class: "row" }, again(), button(`Export without ${parts}`, "export-partial", () => make({ decks: leftOut.map((deck) => deck.deckId), unconfirmed }))));
          return;
        }
        if (!result.ok) {
          const found = M.exportProblem(result, { single: deckId !== null });
          return show(problemNote(found, found.again !== false && again()), missing.length > 0 && list(missing));
        }
        const { counts, complete, gaps, unfinished } = result;
        const out = app.saving.exporter(() => result.text, M.fileName(name));
        const deleted = deckId === null ? workspace().list().filter((deck) => deck.deleted !== null && deck.status !== "purged").length : 0;
        show(name && h("p", null, h("strong", { dir: "auto" }, name)),
          h("p", { role: "status" }, `${complete ? "The export is ready" : "The export is ready, but not complete"}: ${M.countsOf(counts)}.`),
          !complete && h("div", { class: "note warn" }, h("p", null, h("strong", null, "This is a partial export."), " The file says so, and so does the import."), missing.length > 0 && list(missing)),
          deleted > 0 && h("p", { class: "small muted" }, "Deleted decks are included, with their cards, and stay deleted when they are imported."),
          gaps.length > 0 && h("p", { class: "small muted" }, `Some earlier changes in ${plural(gaps.length, "deck")} never reached your storage. Everything that did is in the file.`),
          unfinished.length > 0 && h("p", { class: "small muted" }, `${plural(unfinished.length, "deck")} that never arrived completely ${unfinished.length === 1 ? "holds" : "hold"} nothing yet and ${unfinished.length === 1 ? "is" : "are"} left out.`),
          h("p", { class: "small muted" }, "The file holds your cards and your study history: keep it private. Work on another device that wasn't sent yet isn't in it, and can't be noticed here."),
          out.parts);
        out.controls[0].focus();
      }
      make();
    }

    /* ---------- the file ---------- */

    async function check(given) {
      const mine = ++turn;
      [step, text, plan, problem, done, compared] = ["checking", given, null, null, null, false];
      changed();
      await painted();
      let result;
      try {
        result = await workspace().planImport(given);
      } catch {
        result = { ok: false, code: "failed" };
      }
      if (mine !== turn) return;
      if (result.ok) take(result.plan);
      else {
        const found = M.fileProblem(result);
        [step, problem] = ["choose", { ...found, status: result.code === "unsaved_work" }];
        if (!found.again) text = null;
      }
      changed();
    }
    function take(next, keep = null) {
      plan = next;
      step = "preview";
      const possible = new Set(plan.decks.filter((deck) => !deck.refusal).map((deck) => deck.deckId));
      chosen = new Set((keep || M.preselected(plan)).filter((id) => possible.has(id)));
    }
    async function readFile(file) {
      if (!file) return;
      const mine = ++turn;
      const failed = (code) => {
        [step, text, problem] = ["choose", null, M.fileProblem({ code })];
        changed();
      };
      if (file.size > MAX_FILE) return failed("too_large");
      [step, problem] = ["checking", null];
      changed();
      try {
        const found = await file.text();
        if (mine === turn) check(found);
      } catch {
        if (mine === turn) failed("unreadable");
      }
    }
    function reset() {
      turn += 1;
      [step, text, plan, problem, done, compared, chosen] = ["choose", null, null, null, null, false, new Set()];
      changed();
    }

    /* ---------- importing ---------- */

    const chosenDecks = () => plan.decks.filter((deck) => chosen.has(deck.deckId));

    function confirm() {
      if (!chosen.size) return tell({ title: "No deck is chosen.", text: "Choose at least one." });
      if (plan.source === "older_copy" && !compared) return tell(M.importProblem({ code: "not_compared" }, workspace().status()));
      const decks = chosenDecks();
      const updated = decks.filter((deck) => deck.here === "present");
      const [added, deleted] = [false, true].map((gone) => decks.filter((deck) => deck.here === "absent" && Boolean(deck.deleted) === gone));
      const conflicts = updated.reduce((sum, deck) => sum + deck.cards.conflicts, 0);
      const removed = updated.reduce((sum, deck) => sum + deck.cards.removed, 0);
      const names = (all) => list([...all.slice(0, 8).map(nameOf), ...(all.length > 8 ? [`and ${all.length - 8} more`] : [])]);
      return dialog.open({
        title: `Import ${plural(decks.length, "deck")}?`,
        body: [
          added.length > 0 && h("div", { class: "stack tight" }, h("p", null, "Added:"), names(added)),
          deleted.length > 0 && h("div", { class: "stack tight" }, h("p", null, "Added to Deleted decks:"), names(deleted)),
          updated.length > 0 && h("div", { class: "stack tight" }, h("p", null, "Updated:"), names(updated)),
          updated.length > 0 && h("div", { class: "note warn" }, h("p", null, h("strong", null, "An update can't be undone."),
            removed > 0 && ` ${plural(removed, "card")} will be deleted.`,
            conflicts > 0 && ` For ${plural(conflicts, "card")} you will have to choose between versions.`)),
          !plan.complete && h("p", { class: "warn-text" }, "The file is a partial export: something was left out when it was made."),
          h("p", { class: "small muted" }, "Keep the app open until the import is finished. Nothing of it is visible before all of it is stored."),
        ],
        submit: { label: "Import", run() { dialog.close(); start(); return null; } },
      });
    }
    function tell(found) {
      problem = found;
      changed();
    }

    async function start() {
      const decks = [...chosen];
      const names = new Map(chosenDecks().map((deck) => [deck.deckId, deck]));
      const mine = ++turn;
      [step, problem] = ["running", null];
      changed();
      let result;
      try {
        result = await workspace().importDecks(plan, { decks, compared });
      } catch {
        result = { ok: false, code: "interrupted" };
      }
      if (mine !== turn) return;
      // The last step of an import whose answer was lost had arrived after all.
      const arrived = result.code === "changed" && result.plan
        && decks.every((id) => result.plan.decks.find((deck) => deck.deckId === id)?.refusal === "nothing_new"
          || (names.get(id).deleted && workspace().get(id) && result.plan.decks.find((deck) => deck.deckId === id)?.here === "deleted"));
      if (result.ok || arrived) finish([...names.values()]);
      else {
        if (result.plan) take(result.plan, decks);
        else step = "preview";
        problem = M.importProblem(result, workspace().status());
        if (at() !== "transfer") say("The import isn't finished. See My Decks, Import or export.");
      }
      changed();
    }
    function finish(decks) {
      const conflicts = decks.filter(({ deckId, deleted }) => !deleted && workspace().get(deckId)?.cards.some((card) => card.conflict));
      done = {
        added: decks.filter((deck) => deck.here === "absent" && !deck.deleted).length, updated: decks.filter((deck) => deck.here === "present").length,
        deleted: decks.filter((deck) => deck.here === "absent" && deck.deleted).length,
        conflicts: conflicts.map(({ deckId, name }) => ({ deckId, name: workspace().get(deckId).name || name })), older: plan.source === "older_copy",
      };
      [step, text, plan] = ["done", null, null];
      if (at() !== "transfer") say("The import is finished.");
    }

    /* ---------- the page ---------- */

    const picker = (label, kind = "") => h("label", { class: `btn pick ${kind}` }, label,
      h("input", {
        type: "file", accept: ".json,application/json", "data-key": "transfer-file",
        onchange(event) {
          const [file] = event.target.files;
          event.target.value = ""; // the same file can be chosen again
          readFile(file);
        },
      }));

    function chooseFile() {
      const pasted = h("textarea", { rows: 3, "data-key": "transfer-text" });
      const drop = { ondragover: (event) => event.preventDefault(), ondrop: (event) => { event.preventDefault(); readFile(event.dataTransfer.files[0]); } };
      return [
        problem && problemNote(problem, problem.again && text !== null && button("Try again", "check-again", () => check(text)),
          problem.status && button("Open Save status", "open-status", () => app.saving.open())),
        app.platform().can("readFiles") && h("div", { class: "drop", ...drop }, h("p", null, h("strong", null, "Choose an export of decks")),
          h("p", { class: "muted" }, "It is checked first, and you see what it would change. Nothing is imported before you confirm."), picker("Choose a file")),
        h("details", { class: "reveal" }, h("summary", { "data-key": "transfer-paste" }, "Paste the text instead"),
          h("div", { class: "stack tight" }, h("label", { class: "field" }, h("span", null, "Exported text"), pasted),
            h("div", { class: "row" }, button("Check the text", "check-text", () => { if (pasted.value.trim()) check(pasted.value); }))))];
    }

    const unfinishedIds = () => new Set(workspace().status().imports.unfinished.decks);

    function deckRow(deck, waiting) {
      const older = plan.source === "older_copy";
      const { kind, lines, warnings } = M.deckLines(deck, { unfinished: waiting.has(deck.deckId), older });
      const words = [h("strong", { dir: "auto" }, nameOf(deck)), lines.map((line) => h("span", { class: "small muted" }, line)),
        warnings.map((line) => h("span", { class: "small warn-text" }, line))];
      if (kind === "none") return h("li", null, h("div", { class: "not-offered" }, words));
      const cards = h("div", { class: "table-wrap" });
      return h("li", null,
        h("label", { class: "choice" },
          h("input", { type: "checkbox", "data-key": `choose-${deck.deckId}`, checked: chosen.has(deck.deckId), onchange: (event) => { chosen[event.target.checked ? "add" : "delete"](deck.deckId); compared = false; changed(); } }),
          h("span", null, words, h("span", { class: "small" }, kind === "add" ? "Add this deck" : "Update this deck"))),
        older && h("details", { class: "reveal", ontoggle(event) { // only drawn when asked for: a library can hold thousands
          if (!event.target.open || cards.firstChild) return;
          cards.append(h("ol", { class: "compare" }, workspace().importCards(plan, deck.deckId).map((card) => h("li", null,
            h("p", { class: "quote", dir: "auto" }, card.front), h("p", { class: "quote muted", dir: "auto" }, card.back),
            h("p", { class: "small muted", dir: "auto" }, card.distractors ? `Wrong answers: ${card.distractors.map((one) => `“${one}”`).join(", ")}` : "No wrong answers")))));
        } }, h("summary", { "data-key": `cards-${deck.deckId}` }, "Show its cards", h("span", { class: "sr" }, ` ${deck.name}`)), cards),
        kind === "update" && h("div", { class: "row" }, h("button", { type: "button", class: "btn quiet", "data-key": `first-${deck.deckId}`, onclick: () => openExport(deck.deckId) },
          "Export this deck first", h("span", { class: "sr" }, ` ${deck.name}`))));
    }

    function preview() {
      const older = plan.source === "older_copy";
      const waiting = unfinishedIds();
      const offered = plan.decks.filter((deck) => !deck.refusal);
      const refused = plan.decks.filter((deck) => deck.refusal);
      const { leftOut } = plan;
      return [
        problem && problemNote(problem, problem.again && button(problem.again, "import-again", start, "primary")),
        h("div", null, h("h3", null, older ? "File from an older copy" : `Export of ${shortDate(plan.exportedAt.slice(0, 10))}`),
          h("p", { class: "muted" }, `It holds ${M.countsOf(plan.counts)}.`)),
        !plan.complete && h("div", { class: "note warn" },
          h("p", null, h("strong", null, "This is a partial export."), " ", leftOut.length ? "Left out when it was made:" : "Changes that weren't saved yet were left out when it was made."),
          leftOut.length > 0 && list(leftOut.map((deck) => `${nameOf(deck)}: ${M.reasonOf(deck.reason)}.`))),
        older && h("div", { class: "note warn" }, h("p", null, h("strong", null, "Compare every deck with the old copy."),
          " This file has no seal: a changed card or a lost answer can't always be noticed. Check the figures below against the old copy, and the cards one by one.")),
        plan.unfinished.length > 0 && h("p", { class: "small muted" }, `${plural(plan.unfinished.length, "deck")} in it ${plan.unfinished.length === 1 ? "was" : "were"} never completely created and ${plan.unfinished.length === 1 ? "holds" : "hold"} nothing.`),
        offered.length > 0 ? h("div", { class: "stack tight" }, h("h3", null, "Choose the decks to import"),
          offered.length > 1 && h("div", { class: "row" },
            button("Choose all", "choose-all", () => { chosen = new Set(offered.map((deck) => deck.deckId)); compared = false; changed(); }, "quiet"),
            button("Choose none", "choose-none", () => { chosen.clear(); compared = false; changed(); }, "quiet")),
          h("ul", { class: "transfer-list" }, offered.map((deck) => deckRow(deck, waiting))))
          : h("div", { class: "note" }, h("p", null, h("strong", null, "There is nothing to import."), " Every deck of this file is listed below with the reason.")),
        refused.length > 0 && h("div", { class: "stack tight" }, h("h3", null, "Not offered"),
          h("ul", { class: "transfer-list" }, refused.map((deck) => deckRow(deck, waiting))),
          refused.some((deck) => deck.refusal === "deleted_here") && h("div", { class: "row" }, link("Deleted decks", "#deleted", "", "to-deleted"), button("Check the file again", "check-file-again", () => check(text)))),
        older && offered.length > 0 && h("label", { class: "choice framed" },
          h("input", { type: "checkbox", "data-key": "compared", checked: compared, onchange: (event) => { compared = event.target.checked; changed(); } }),
          h("span", null, "I compared the figures and the cards of the chosen decks with the old copy, and they match.")),
        h("div", { class: "row" },
          offered.length > 0 && button(chosen.size ? `Import ${plural(chosen.size, "deck")}…` : "Import…", "import-start", confirm, "primary"),
          button(offered.length ? "Cancel" : "Choose another file", "import-cancel", reset)),
      ];
    }

    function running(now) {
      const { saved = 0, total = 0, stopping = false } = now || {};
      return [
        h("p", { role: "status" }, h("strong", null, "Importing. "), M.runningText(now || { saved, total }, SLOW)),
        h("progress", { "aria-label": "Parts stored", max: total || 1, value: total ? saved : 0 }),
        h("p", { class: "muted" }, "Keep the app open. You can go on studying meanwhile. Nothing of the import is visible before all of it is stored."),
        h("div", { class: "row" }, h("button", { type: "button", class: "btn", "data-key": "import-stop", "aria-disabled": stopping && "true", onclick: () => workspace().stopImport() }, "Stop")),
      ];
    }

    function finished() {
      const { added, updated, deleted, conflicts, older } = done;
      const parts = [added && `${plural(added, "deck")} added`, updated && `${plural(updated, "deck")} updated`, deleted && `${plural(deleted, "deck")} added to Deleted decks`].filter(Boolean).join(", ");
      return [
        h("div", { role: "status" }, h("p", null, h("strong", null, "The import is finished."), ` ${parts}. It is stored completely.`)),
        conflicts.length > 0 && h("div", { class: "note warn" }, h("p", null, h("strong", null, "Some cards have different versions."), " Every version is kept. Open the deck to choose:"),
          h("div", { class: "row" }, conflicts.map(({ deckId, name }) => link(name, `#deck-${deckId}`, "", `conflicts-${deckId}`)))),
        older && h("p", null, "Keep the old copy until you have looked at the decks here. What you study there from now on doesn't come here by itself."),
        h("div", { class: "row" }, link("Open My Decks", "#decks", "primary", "to-decks"), button("Import another file", "import-another", reset)),
      ];
    }

    // Copies made before there was an export. Only where the platform has them.
    function olderCopies({ steps, message }) {
      const said = h("p", { class: "small", role: "status" });
      const box = h("textarea", { readonly: true, rows: 9, "aria-label": "Message to send", value: message });
      const copy = button("Copy the message", "copy-message", async () => {
        try {
          await navigator.clipboard.writeText(message);
          said.textContent = "Copied. Put the link of your old copy in place of [link].";
        } catch {
          box.select();
          said.textContent = "Copying isn't allowed here. The message is selected: copy it yourself.";
        }
      });
      return h("details", { class: "reveal" }, h("summary", { "data-key": "older-copy" }, "Import from an older version of AI Flashcards"),
        h("div", { class: "stack" },
          h("p", null, "An older copy can't export its decks, but their saved data can be read out in a chat. This is a rescue, not a promise: it may not work for every account."),
          h("ol", { class: "bullets" }, steps.map((one) => h("li", null, one))), box, h("div", { class: "row" }, copy), said,
          h("p", { class: "small muted" }, "The file holds your cards and study history. Don't change or delete the old copy before you have checked the decks here.")));
    }

    function page() {
      const { access } = app.state();
      const canChange = access === "ready";
      const status = workspace()?.status();
      const now = canChange ? status.imports.running : null;
      const busy = step === "running";
      const older = app.platform()?.olderCopies || null;
      const model = {
        choose: () => [problem, text !== null],
        checking: () => null,
        preview: () => [plan, [...chosen], compared, problem, status?.imports.unfinished.decks],
        running: () => now && M.runningText(now, SLOW),
        done: () => done,
      }[step];
      const drawStep = {
        choose: chooseFile, preview, done: finished, running: () => running(now),
        checking: () => [h("p", { role: "status" }, "Checking the file… A large one can hold up the page for a while."), h("div", { class: "working" }, h("i"))],
      }[step];
      return {
        title: "Import and export",
        parts: [
          back("My Decks", "#decks"),
          { key: "head", model: null, draw: () => head("Import and export", "Move decks to another copy of the app, or keep them as a file. Learning progress and history go along.") },
          notice(app),
          unfinishedPart(false),
          {
            key: "export", model: canChange,
            draw: () => canChange && h("section", { class: "panel box stack" }, h("h2", null, "Export"),
              h("p", null, "The whole library in one file. To export a single deck, open Manage on its page."),
              h("div", { class: "row" }, button("Export the whole library", "export-library", () => openExport()))),
          },
          {
            key: "import", model: canChange ? [step, model(), status.canImport] : access,
            draw: () => canChange && h("section", { class: "panel box stack", "data-step": step }, h("h2", null, "Import"),
              status.canImport || busy ? drawStep() : note("", M.fileProblem({ code: "disabled" }).title, "Decks imported earlier are still here.")),
          },
          {
            key: "older", model: [canChange && !!older && status.canImport, busy],
            draw: () => canChange && older && status.canImport && h("section", { class: "panel box" }, olderCopies(older)),
          },
        ],
      };
    }

    /* ---------- on other pages ---------- */

    // An import that is running, or was not finished. elsewhere: not on the page itself.
    function unfinishedPart(elsewhere = true) {
      const { imports: status, canImport } = app.state().access === "ready" ? workspace().status() : { imports: null };
      const isRunning = !!status?.running || step === "running";
      // On the page itself, what went wrong and how to go on may be said already.
      const known = !elsewhere && step === "preview" && !!problem?.again;
      const waiting = status && !isRunning && !known ? status.unfinished.decks.length : 0;
      return {
        key: "imports", model: [elsewhere && isRunning, waiting, canImport],
        draw: () => (elsewhere && isRunning ? note("", "An import is running.", "Its decks appear when all of it is stored. Keep the app open.", link("Show the import", "#transfer", "", "show-import"))
          : waiting > 0 && note("warn", "An import was not finished.",
            `What was stored of ${plural(waiting, "deck")} is hidden, and your other decks are unchanged. ${canImport ? "Choose the same file again to finish it. If it is still running on another device, wait for it."
              : "It can't be finished now, because importing is switched off in this version. Keep the file: a later version can finish it."}`,
            ...(elsewhere && canImport ? [link("Finish the import", "#transfer", "", "finish-import")] : []))),
      };
    }

    return { page, openExport, unfinishedPart };
  }

  F.transferPage = { createTransfer };
})(globalThis);
