// The application shell: opening the platform, navigation, appearance, and what the
// controls of the deck pages do. Shared by all deployments (D-11): it asks what is
// available, never which platform it runs on.
(function (root) {
  "use strict";

  const F = root.Flashcards;
  const { h, plural } = F.dom;
  const { nameProblem, refusal } = F.model;
  const { SAMPLE_IDS } = F.samples;

  const VERSION = "0.1.0"; // D-08
  const SLOW = 10000; // then the app says that it is still trying

  // openPlatform: () => Promise of the platform interface (platform/platform.js).
  // development: a local or private build, which the footer then says. Placeholders for
  // unfinished parts may appear only there (Q-53); there are none now.
  // build: names a deployed package, so that a test result can be traced to its files.
  function startApp({ openPlatform, development = false, build = null, today = () => F.dates.toLocalDate(new Date()), slowAfter = SLOW, random = Math.random }) {
    const $ = (id) => document.getElementById(id);
    const main = $("main");

    let platform = null;
    let workspace = null;
    let opening = "loading"; // "loading", "failed" or "open"
    let slow = false;
    let slowTimer = null;

    // Sample decks are studied in a second workspace that lives in memory only: the same
    // session rules, and nothing about them is ever stored or counted (D-02). No
    // recovery, so nothing reaches the browser either.
    const practice = F.workspace.createWorkspace({
      adapter: F.memoryAdapter.createMemoryAdapter(), today, appVersion: VERSION,
    });
    const practiceReady = practice.load().then(() => {
      for (const { deckId, name, cards } of F.samples.SAMPLES) practice.createDeck({ deckId, name, cards });
      practice.subscribe(changed);
      changed();
    });

    /* ---------- the personal workspace ---------- */

    // access: "loading", "unreachable" (opening or the first read failed), "visitor"
    // (no personal storage), "ready", "read_only" or "revoked".
    function state() {
      const access = opening === "failed" ? "unreachable"
        : opening === "loading" ? "loading"
          : !workspace ? "visitor"
            : { new: "loading", load_failed: "unreachable" }[workspace.status().state] || workspace.status().state;
      return { access, slow: slow && access === "loading", temporary: !!workspace && !platform.can("persistence") };
    }

    function waitVisibly() {
      clearTimeout(slowTimer);
      slow = false;
      slowTimer = setTimeout(() => { slow = true; changed(); }, slowAfter);
    }

    async function open() {
      opening = "loading";
      waitVisibly();
      changed();
      try {
        platform = await openPlatform();
      } catch {
        opening = "failed"; // not the same as signed out
        changed();
        return;
      }
      if (platform.storage) {
        workspace = F.workspace.createWorkspace({
          adapter: platform.storage, recovery: platform.recovery, today, appVersion: VERSION, reservedDeckIds: SAMPLE_IDS,
          // Runs only where the platform's own lock is open too (docs/storage.md "Activation").
          maintenance: { compaction: true, automatic: true },
        });
        workspace.subscribe(changed);
        workspace.watch(); // for as long as the page is open
      }
      opening = "open";
      changed();
    }

    /* ---------- drawing ---------- */

    const ROUTES = { decks: "decks", deleted: "decks", transfer: "decks", generate: "generate", study: "study", "study-session": "study", progress: "progress" };
    // Without an address people land on the decks, or on the samples if they have no
    // workspace. A new signed-in user is taken on to Generate (Rule 1).
    function route() {
      const name = location.hash.slice(1);
      if (name.startsWith("deck-")) return { name: "deck", deckId: name.slice(5), section: "decks" };
      return Object.hasOwn(ROUTES, name) ? { name, section: ROUTES[name] } : { name: "decks", section: "decks" };
    }

    const app = {
      state, today, random, workspace: () => workspace, platform: () => platform, filter: { search: "", sort: "recent" }, range: 30, historyOpen: null, restoring: new Set(), found: 0,
      reopen: () => (opening === "failed" ? open() : workspace.sync()),
      newDeck, deckMenu, deleteDeck, restoreDeck, cardMenu, editCard, chooseVersion, setFilter, setRange,
      clearSearch() {
        setFilter({ search: "" });
        const field = find("search");
        field.value = "";
        field.focus();
      },
    };

    const find = (key) => [...document.querySelectorAll("[data-key]")].find((element) => element.dataset.key === key);
    let shown = { path: null, parts: new Map() };
    let planned = false;

    // Many changes in a row are drawn once.
    function changed() {
      if (planned) return;
      planned = true;
      setTimeout(() => { planned = false; draw(); });
    }

    // Only at the start, and only if nothing was done yet: nobody is moved while working.
    let landing = !location.hash;
    let barShown = null;
    function land() {
      const { access } = state();
      if (!landing || (access === "loading" && !slow)) return;
      landing = false;
      if (access === "ready" && !location.hash && !dialog.isOpen() && !app.filter.search
        && platform.can("identity") && platform.can("ai") && !workspace.list().length) location.replace("#generate");
    }

    function draw() {
      land();
      const at = route();
      const session = at.name === "study-session" ? study.sessionPage() : null;
      const page = session || (at.name === "deck" ? F.pages.deckPage(app, at.deckId)
        : at.name === "decks" ? F.pages.decksPage(app)
          : at.name === "deleted" ? F.pages.deletedPage(app)
            : at.name === "transfer" ? transfer.page()
            : at.name === "study" || at.name === "study-session" ? study.studyPage()
              : at.name === "generate" ? generate.page() : F.progressPage(app));
      // A session hides the navigation and has one Exit control (design.md).
      document.body.classList.toggle("studying", !!session);
      // How a running session fills the screen (styles.css).
      if (page.layout) main.dataset.layout = page.layout;
      else delete main.dataset.layout;
      const path = `${at.name} ${at.deckId || ""} ${!!session}`;
      const keys = page.parts.map((part) => part.key).join(" ");
      if (shown.path !== path || shown.keys !== keys) {
        shown = { path, keys, parts: new Map(page.parts.map(({ key }) => [key, { place: h("div", { class: "part", "data-part": key }), text: null }])) };
        main.replaceChildren(...[...shown.parts.values()].map((part) => part.place));
      }
      for (const { key, model, draw: drawPart } of page.parts) {
        const part = shown.parts.get(key);
        const text = JSON.stringify(model ?? null);
        if (part.text === text) continue;
        part.text = text;
        const focused = part.place.contains(document.activeElement) ? document.activeElement.closest("[data-key]")?.dataset.key : null;
        const opened = [...part.place.querySelectorAll("details[open] > [data-key]")].map((element) => element.dataset.key);
        part.place.replaceChildren(...[drawPart()].flat(Infinity).filter(Boolean));
        for (const one of opened) if (find(one)) find(one).parentElement.open = true;
        if (focused) focusOn(focused);
      }
      drawSaveBar();
      saving.refresh();
      document.title = `${page.title} · AI Flashcards`;
      for (const item of $("nav").querySelectorAll("a")) {
        if (item.hash === `#${at.section}`) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      }
    }

    // The save status above the page, on every page but a session, which shows its own.
    function drawSaveBar() {
      const model = saving.model();
      const text = JSON.stringify(model);
      if (barShown === text) return;
      barShown = text;
      const bar = $("savebar");
      const focused = bar.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      bar.className = model.view.attention ? "attention" : "";
      bar.replaceChildren(...saving.bar(model));
      if (focused) focusOn(focused);
    }

    // The control with this key, or the page if it is gone.
    function focusOn(key) {
      const target = key && find(key);
      (target && !target.disabled ? target : main).focus({ preventScroll: true });
    }

    let toastTimer = null;
    // Says what changed on the screen. Never that something was saved: only the save
    // status says that.
    function say(text) {
      $("toast").textContent = text;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { $("toast").textContent = ""; }, 5000);
    }

    const dialog = F.dialog.createDialog($("dialog"), (opener) => {
      draw();
      if (document.activeElement === document.body) focusOn(opener);
    });

    let countTimer = null;
    function setFilter(filter) {
      Object.assign(app.filter, filter);
      draw();
      clearTimeout(countTimer);
      if ("search" in filter) countTimer = setTimeout(() => { $("live").textContent = `${plural(app.found, "deck")} found`; }, 600);
    }

    // The date range of the period figures on Progress (PRG-07). Kept while the page is open.
    function setRange(days) {
      app.range = days;
      app.historyOpen = null;
      draw();
      $("live").textContent = `Showing the last ${days} days`;
    }

    const saving = F.saving.createSaving({ app, dialog, say, changed, today });
    app.saving = saving;
    const transfer = F.transferPage.createTransfer({ app, dialog, say, changed, at: () => route().name });
    app.transfer = transfer;

    /* ---------- study ---------- */

    const study = F.study.createStudy({
      app, dialog, say, changed, redraw: draw, focusOn, at: () => route().name,
      practice: { workspace: practice, ready: practiceReady },
    });
    app.study = study;
    const generate = F.generate.createGenerate({ app, dialog, say, changed, redraw: draw, focusOn, at: () => route().name });

    /* ---------- decks ---------- */

    const nameOf = (deckId) => workspace.get(deckId)?.name || "";
    const nameField = (value = "") => h("input", { type: "text", dir: "auto", autocomplete: "off", value });

    function askName({ title, label, value, run }) {
      const field = nameField(value);
      dialog.open({
        title, focus: field,
        body: h("label", { class: "field" }, h("span", null, "Deck name"), field),
        submit: {
          label,
          run() {
            const name = field.value.trim();
            const problem = nameProblem(name);
            if (problem) field.focus();
            return problem || run(name);
          },
        },
      });
      field.select();
    }

    function newDeck() {
      askName({
        title: "New deck", label: "Create deck",
        run(name) {
          const deckId = workspace.newId();
          const result = workspace.createDeck({ deckId, name, cards: [] });
          if (!result.ok) return refusal(result);
          dialog.close();
          location.hash = `#deck-${deckId}`;
          say("Deck created.");
          return null;
        },
      });
    }

    function renameDeck(deckId) {
      const before = nameOf(deckId);
      askName({
        title: "Rename deck", label: "Rename", value: before,
        run(name) {
          const result = name === before ? { ok: true } : workspace.renameDeck(deckId, name);
          if (!result.ok) return refusal(result);
          dialog.close();
          if (name !== before) say("Deck renamed.");
          return null;
        },
      });
    }

    const menu = (title, ...items) => dialog.open({ title, body: h("div", { class: "menu" }, items), cancel: "Close", focus: items.find((item) => item) });
    const item = (label, onclick, kind = "") => h("button", { type: "button", class: `btn ${kind}`, onclick }, label);

    // here: the deck's own page is already open.
    function deckMenu(deckId, here = false) {
      menu(nameOf(deckId),
        !here && item("View and edit cards", () => { dialog.close(); location.hash = `#deck-${deckId}`; }),
        item("Rename", () => renameDeck(deckId)),
        item("Export", () => transfer.openExport(deckId)),
        item("Delete deck", () => deleteDeck(deckId), "danger"));
    }

    // Also for a deleted deck that was changed since: deleting it again settles that.
    function deleteDeck(deckId) {
      const deck = workspace.get(deckId);
      if (!deck) return say(refusal({ code: "unknown_deck" }));
      const damaged = deck.status === "progress_damaged";
      dialog.open({
        title: "Delete this deck?",
        body: [
          h("p", null, h("strong", { dir: "auto" }, deck.name), ` and its ${plural(deck.cards.length, "card")} will be removed from My Decks. You can restore the deck from Deleted decks at any time.`),
          h("p", { class: "muted" }, "Its past study sessions stay in Progress."),
          damaged && h("p", null, "Part of its learning progress can't be read."),
        ],
        submit: {
          label: "Delete deck", danger: true,
          run() {
            const result = workspace.deleteDeck(deckId, { discardDamaged: damaged });
            if (!result.ok) return refusal(result);
            dialog.close();
            if (route().deckId === deckId) location.hash = "#decks";
            say("Deck deleted. You can restore it from Deleted decks.");
            return null;
          },
        },
      });
    }

    async function restoreDeck(deckId, name) {
      app.restoring.add(deckId);
      changed();
      let result;
      try {
        result = await workspace.keepDeck(deckId);
      } catch {
        result = { ok: false, code: "interrupted" };
      }
      app.restoring.delete(deckId);
      changed();
      say(result.ok ? `“${name}” is back in My Decks.`
        : result.code === "not_ready" ? "Restoring needs a connection. Nothing was changed." : refusal(result));
    }

    /* ---------- cards ---------- */

    function editCard(deckId, cardId = null) {
      F.editor.openEditor({ workspace, dialog, deckId, cardId, done: say });
    }

    function cardMenu(deckId, cardId) {
      const card = workspace.get(deckId)?.cards.find((one) => one.id === cardId);
      if (!card) return say(refusal({ code: "unknown_card" }));
      menu("Card options",
        card.conflict && item("Compare versions", () => chooseVersion(deckId, cardId)),
        card.conflict?.kind !== "text" && item("Edit", () => editCard(deckId, cardId)),
        item("Delete card", () => deleteCard(deckId, card), "danger"));
    }

    // Q-51, the essentials: every version of a card that was changed differently on two
    // devices, each as a whole; keep one, or close this and decide later.
    function chooseVersion(deckId, cardId) {
      const card = workspace.get(deckId)?.cards.find((one) => one.id === cardId);
      if (!card) return say(refusal({ code: "unknown_card" }));
      if (!card.conflict) return say("This card has only one version now.");
      const { versions: all, differ, same } = F.model.versionsOf(card);
      const textsDiffer = card.conflict.kind === "text";
      const listed = (names) => names.join(names.length > 2 ? ", " : " and ").replace(/, ([^,]*)$/, " and $1");
      const side = (label, ...texts) => [h("span", { class: "small muted" }, label, differ.includes(label.toLowerCase()) && " (different)"), texts.map((text) => h("span", { class: "quote", dir: "auto" }, text))];
      const versions = h("fieldset", { class: "choices versions" }, h("legend", null, "Which version do you want to keep?"),
        all.map((choice, i) => h("label", { class: "choice" },
          h("input", { type: "radio", name: "version", value: choice.id }),
          h("span", null, h("strong", null, choice.deleted ? `Version ${i + 1}: deleted` : `Version ${i + 1}`),
            choice.deleted ? h("span", { class: "small muted" }, "The card is removed from the deck. A deleted card can't be restored.")
              : [side("Question", choice.front), side("Answer", choice.back),
                choice.distractors ? side("Wrong answers", ...choice.distractors) : side("Wrong answers", "None: left out of multiple choice")],
            choice.startsAgain && h("span", { class: "small muted" }, "The card starts again as new.")))));
      dialog.open({
        title: "Compare versions",
        body: [
          h("p", null, "This card was changed differently on two devices. You keep one version as a whole. The others are then gone."),
          differ.length > 0 && h("p", null, `Different: ${listed(differ)}.`, same.length > 0 && ` The same in every version: ${listed(same)}.`),
          versions,
          h("p", { class: "small muted" }, `Until you decide, every version is kept and the card is left out of ${textsDiffer ? "study" : "multiple choice"}. Past sessions stay in Progress either way.`),
        ],
        cancel: "Decide later",
        focus: versions.querySelector("input"),
        submit: {
          label: "Keep this version",
          run() {
            const id = versions.querySelector("input:checked")?.value;
            if (!id) return "Choose the version to keep.";
            const now = workspace.get(deckId)?.cards.find((one) => one.id === cardId);
            if (now && now.version !== card.version) return "This card was changed on another device. Close this and look at it again first.";
            const result = workspace.resolveCard(deckId, cardId, id);
            if (!result.ok) return refusal(result);
            const { deleted, startsAgain } = all.find((choice) => choice.id === id);
            dialog.close();
            say(deleted ? "Card deleted." : startsAgain ? "Version kept. The card starts again as new." : "Version kept.");
            return null;
          },
        },
      });
    }

    function deleteCard(deckId, card) {
      dialog.open({
        title: "Delete this card?",
        body: [
          h("p", { class: "quote", dir: "auto" }, card.front),
          h("p", null, card.conflict?.kind === "text" ? "All versions of this card are removed. A deleted card can't be restored." : "A deleted card can't be restored."),
        ],
        submit: {
          label: "Delete card", danger: true,
          run() {
            const now = workspace.get(deckId)?.cards.find((one) => one.id === card.id);
            if (now && now.version !== card.version) return "This card was changed on another device. Close this and look at it again first.";
            const result = workspace.deleteCard(deckId, card.id);
            if (!result.ok) return refusal(result);
            dialog.close();
            say("Card deleted.");
            return null;
          },
        },
      });
    }

    /* ---------- appearance (UX-05) ---------- */

    // Follows the system until the button is used. The choice lasts until the page is
    // closed or reloaded. A theme already set on the page counts as the current one.
    const system = matchMedia("(prefers-color-scheme: dark)");
    const page = document.documentElement;
    const dark = () => (page.dataset.theme ? page.dataset.theme === "dark" : system.matches);
    function showAppearance() {
      const button = $("appearance");
      const label = `Switch to ${dark() ? "light" : "dark"} appearance`;
      button.dataset.icon = dark() ? "sun" : "moon";
      button.setAttribute("aria-label", label);
      button.title = label;
    }
    // Nothing is drawn again, so a session stays as it is. After a tap or a click its card
    // has the focus again, so that the keys go on working on it.
    $("appearance").addEventListener("click", (event) => {
      page.dataset.theme = dark() ? "light" : "dark";
      if (event.detail > 0) study.focus();
    });
    system.addEventListener("change", showAppearance);
    new MutationObserver(showAppearance).observe(page, { attributeFilter: ["data-theme"] });
    showAppearance();

    /* ---------- start ---------- */

    // Going back with unsent text in a dialog keeps the dialog.
    window.addEventListener("hashchange", () => {
      if (dialog.isOpen() && !dialog.isDirty()) dialog.close();
      if (route().name !== "generate") generate.leave();
      draw();
      window.scrollTo(0, 0);
      if (!dialog.isOpen() && !study.focus()) main.focus({ preventScroll: true });
    });
    // The Generate link while already there changes no address (UI-1).
    $("nav").addEventListener("click", (event) => {
      if (event.target.closest("a")?.hash === "#generate" && route().name === "generate") { generate.leave(); draw(); }
    });
    document.addEventListener("keydown", study.key);
    // A new day changes what is due.
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") changed(); });
    $("skip").addEventListener("click", (event) => { event.preventDefault(); main.focus(); }); // the address names the page, not a place on it
    $("version").textContent = `Version ${VERSION} · ${development ? "Private development build" : "Beta"}${build ? ` · Build ${build}` : ""}`;
    draw();
    open();
    return { workspace: () => workspace };
  }

  F.app = { startApp, VERSION };
})(globalThis);
