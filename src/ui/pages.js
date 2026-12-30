// The pages. Each is a title and a list of parts: { key, model, draw(model) }. A part is
// drawn again only when its model changed, so typing and clicking are not interrupted by
// changes that arrive meanwhile.
(function (root) {
  "use strict";

  const { h, icon, plural, shortDate } = root.Flashcards.dom;
  const { SORTS, deckView, library, arrange } = root.Flashcards.model;
  const { SAMPLES } = root.Flashcards.samples;
  const { percent } = root.Flashcards.studyModel;
  const { originText } = root.Flashcards.transferModel;

  // The order of the bars and their legends, from left to right (UI-13).
  const STATES = [["new", "New"], ["learning", "Learning"], ["mastered", "Mastered"]];
  // What each state means, shown from its legend item (UI-15, the owner's wording). The
  // rules themselves are the scheduler's.
  const MEANINGS = Object.freeze({
    new: "This card has not been assessed yet.",
    learning: "This card has been assessed but has not yet met the mastery criteria.",
    mastered: "Rated Good or Easy twice consecutively on different days. A Hard or Again rating returns it to Learning.",
  });

  /* ---------- the legend of the mastery colors ---------- */

  let tips = 0;
  let closeTip = null; // closes the explanation that is open; only one is at a time

  // One item, which explains itself: under the mouse, on a click or tap, and when it has
  // the keyboard focus. A click or tap keeps it open until the next one, Escape, or a
  // press elsewhere.
  function term(key, label, about) {
    const id = `meaning-${++tips}`;
    const tip = h("span", { id, class: "term-tip", role: "tooltip", hidden: true }, h("span", null, MEANINGS[key]));
    const button = h("button", { type: "button", class: "term", "data-key": `legend-${key}`, "aria-describedby": id },
      h("span", null, h("i", { class: `key ${key}`, "aria-hidden": "true" }), label, about));
    const item = h("li", null, button, tip);
    let pinned = false;
    const hide = () => {
      tip.hidden = true;
      pinned = false;
      if (closeTip === hide) closeTip = null;
    };
    const show = () => {
      if (closeTip && closeTip !== hide) closeTip();
      tip.hidden = false;
      tip.style.top = `${item.offsetTop + item.offsetHeight}px`; // right under its row of the legend
      closeTip = hide;
    };
    item.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") show(); });
    item.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse" && !pinned) hide(); });
    button.addEventListener("focus", () => { if (button.matches(":focus-visible")) show(); });
    button.addEventListener("blur", hide);
    button.addEventListener("click", () => {
      if (pinned) return hide();
      show();
      pinned = true;
    });
    return item;
  }
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && closeTip) closeTip(); });
  // Not every browser moves the focus on a tap, so a press elsewhere is watched for too.
  document.addEventListener("pointerdown", (event) => {
    if (closeTip && !event.target.closest(".legend li")) closeTip();
  });

  // about(key): what follows the name of a state, if anything.
  const legend = (props, about = () => null) => h("ul", { ...props, class: "legend" }, STATES.map(([key, label]) => term(key, label, about(key))));
  const LIMITED = "In this version it can't be repaired yet. Nothing was changed or removed.";

  const button = (label, key, onclick, kind = "") => h("button", { type: "button", class: `btn ${kind}`, "data-key": key, onclick }, label);
  const link = (label, href, kind = "", key = null) => h("a", { class: `btn ${kind}`, href, "data-key": key }, label);
  const moreButton = (label, key, onclick) => h("button", { type: "button", class: "btn icon quiet", "data-key": key, "aria-label": label, "aria-haspopup": "dialog", onclick }, icon("more"));
  const head = (title, sub, ...actions) => h("div", { class: "page-head" },
    h("div", null, h("h1", { dir: "auto" }, title), sub && h("p", null, sub)), h("div", { class: "row" }, actions));
  const empty = (title, text, ...actions) => h("div", { class: "empty" }, h("h2", null, title), h("p", null, text), h("div", { class: "row" }, actions));
  const note = (kind, title, text, ...actions) => h("div", { class: `note ${kind}` },
    h("p", null, title && h("strong", null, title, " "), text), actions.length > 0 && h("div", { class: "row" }, actions));
  const back = (label, href) => ({ key: "back", model: label, draw: () => h("p", null, h("a", { class: "btn quiet back", href }, icon("back"), label)) });

  /* ---------- the state of the personal workspace ---------- */

  // access: see app.js.
  function notice(app) {
    const { access, slow, temporary } = app.state();
    const retry = () => button("Try again", "retry-open", app.reopen);
    const notes = {
      visitor: () => note("", "You're viewing the sample decks.", "To create decks of your own, sign in to Claude and make your own copy: select “Duplicate” on this app's page. Nothing is kept from this visit."),
      loading: () => (slow ? note("warn", "Can't reach your workspace yet.", "Still trying. The sample decks work meanwhile.") : null),
      unreachable: () => note("error", "Your workspace can't be reached.", "This doesn't mean that your decks are gone. The sample decks work meanwhile.", retry()),
      read_only: () => note("warn", "This version of the app is too old for your workspace.", "A newer version has saved data here. You can look at your decks but not change them."),
      revoked: () => note("error", "Access to your workspace was lost.", "Changes can no longer be saved. Close the app and open it again."),
      // Where work is kept, the save status says how it stands (UI-4).
      ready: () => (temporary ? note("warn", "Nothing is saved here.", "Your decks are gone when this page is closed or reloaded.") : null),
    };
    return { key: "notice", model: [access, slow, temporary], draw: () => notes[access]() };
  }

  /* ---------- my decks ---------- */

  const meter = (progress) => h("div", {
    class: "meter", role: "img", "aria-label": STATES.map(([key, label]) => `${progress[key]} ${label.toLowerCase()}`).join(", "),
  }, STATES.filter(([key]) => progress[key]).map(([key]) => {
    const bar = h("i", { class: key });
    bar.style.flexGrow = progress[key];
    return bar;
  }));
  const dueText = ({ due, next }) => (due ? `${due} due` : next ? `next due ${shortDate(next)}` : "none due");
  const studyButton = (app, deckId, name, count, kind = "", label = "Study deck") => h("button", {
    type: "button", class: `btn ${kind}`, "data-key": `study-${deckId}`, disabled: !count, onclick: () => app.study.choose(deckId),
  }, label, name && h("span", { class: "sr" }, ` ${name}`));

  const tile = (deck, menu, study) => h("li", { class: "deck" },
    h("div", { class: "deck-head" }, h("h3", { dir: "auto" }, h("a", { href: `#deck-${deck.deckId}`, "data-key": `open-${deck.deckId}` }, deck.name)), menu),
    h("div", { class: "deck-body" },
      deck.sample ? h("p", { class: "small muted" }, `${plural(deck.count, "card")} · Sample deck`)
        : deck.progress ? [
          h("p", { class: "small muted" }, `${plural(deck.count, "card")} · ${dueText(deck.progress)} · ${deck.progress.last ? `studied ${shortDate(deck.progress.last)}` : "not studied yet"}`),
          deck.count > 0 && meter(deck.progress),
          deck.count > 0 && h("p", { class: "small" }, `${deck.progress.mastered} of ${deck.count} mastered`),
        ] : [h("p", { class: "small muted" }, plural(deck.count, "card")), h("p", { class: "small warn-text" }, "Learning progress can't be read")],
      deck.conflicts > 0 && h("p", { class: "small warn-text" }, `${plural(deck.conflicts, "card")} changed differently on two devices`)),
    study && h("div", { class: "deck-foot" }, study));

  function decksPage(app) {
    const { access } = app.state();
    const visitor = access === "visitor";
    const canChange = access === "ready";
    const canGenerate = canChange && app.platform().can("ai");
    const known = canChange || access === "read_only" || access === "revoked";
    const { own, deleted, unreadable } = known ? library(app.workspace(), app.today()) : { own: [], deleted: [], unreadable: [] };
    const { search, sort } = app.filter;
    const mine = arrange(own, { search, sort });
    const samples = arrange(SAMPLES.map(({ deckId, name, cards }) => ({ deckId, name, sample: true, count: cards.length })), { search, sort });
    const found = mine.length + samples.length;
    app.found = found;
    const metered = own.some((deck) => deck.progress && deck.count > 0);

    return {
      title: visitor ? "Sample decks" : "My Decks",
      parts: [
        {
          key: "head", model: [visitor, canChange, deleted.length],
          draw: () => head(visitor ? "Sample decks" : "My Decks", null,
            deleted.length > 0 && link(`Deleted decks (${deleted.length})`, "#deleted", "", "deleted-decks"),
            canChange && link("Import or export", "#transfer", "", "transfer"),
            canChange && button("New deck", "new-deck", app.newDeck, "primary")),
        },
        notice(app),
        app.transfer.unfinishedPart(),
        app.study.resumePart(),
        {
          key: "tools", model: null, draw: () => h("div", { class: "toolbar", role: "search" },
            h("input", { type: "search", "data-key": "search", "aria-label": "Search decks", placeholder: "Search decks", value: search, oninput: (event) => app.setFilter({ search: event.target.value }) }),
            h("select", { "data-key": "sort", "aria-label": "Sort decks", onchange: (event) => app.setFilter({ sort: event.target.value }) },
              SORTS.map(([value, label]) => h("option", { value, selected: value === sort }, label)))),
        },
        // One legend for the bars of all decks (UI-6), where there is a bar to explain.
        {
          key: "mastery", model: metered,
          draw: () => metered && h("div", { class: "mastery-key" },
            legend({ "aria-label": "Mastery colors" })),
        },
        {
          key: "own", model: [access, mine, own.length, found, !!search.trim()],
          draw() {
            if (visitor || access === "unreachable") return null;
            if (!known) return h("div", { role: "status" }, h("p", { class: "sr" }, "Loading your decks"), h("div", { class: "deck-grid", "aria-hidden": "true" }, h("div", { class: "skeleton" }), h("div", { class: "skeleton" })));
            if (mine.length) return h("ul", { class: "deck-grid" }, mine.map((deck) => tile(deck,
              canChange && moreButton(`Manage ${deck.name}`, `menu-${deck.deckId}`, () => app.deckMenu(deck.deckId)),
              canChange && studyButton(app, deck.deckId, deck.name, deck.count))));
            // Only a workspace that was read completely is known to be empty.
            if (search.trim() || own.length || !canChange) return null;
            if (canGenerate) return empty("No decks yet", "Generate cards from a topic, your notes or a study guide, or create a deck and add cards yourself.", link("Generate cards", "#generate", "primary"), button("Create a deck", "first-deck", app.newDeck));
            return empty("No decks yet", "Create a deck and add cards yourself, or look at the sample decks below.", button("Create a deck", "first-deck", app.newDeck, "primary"));
          },
        },
        {
          key: "unreadable", model: unreadable,
          draw: () => unreadable.map(({ name, status }) => note("warn", `${name || "A deck without a readable name"}:`,
            status === "unfinished" ? "this deck hasn't arrived completely. It appears once the rest is there. If the app was closed before everything was saved, the rest may never arrive." : `its cards can't be read. ${LIMITED}`)),
        },
        {
          key: "samples", model: [visitor, samples],
          draw: () => samples.length > 0 && [!visitor && h("h2", { class: "section-title" }, "Sample decks"), h("ul", { class: "deck-grid" }, samples.map((deck) => tile(deck, null, studyButton(app, deck.deckId, deck.name, deck.count))))],
        },
        {
          key: "none", model: [known || visitor, found, search.trim()],
          draw: () => found === 0 && search.trim() && (known || visitor)
            && empty("No decks match", `Nothing is called “${search.trim()}”.`, button("Clear search", "clear-search", app.clearSearch)),
        },
      ],
    };
  }

  /* ---------- one deck ---------- */

  function cardRow(card, { personal, readable, menu, compare }) {
    const same = card.choice?.same;
    const state = STATES.find(([key]) => key === card.status);
    return h("li", null,
      h("p", { class: "side", dir: "auto" }, card.front),
      h("p", { class: "side answer", dir: "auto" }, card.back),
      menu && h("div", { class: "actions" }, menu),
      h("div", { class: "card-meta" },
        personal && readable && state && h("span", null, h("i", { class: `key ${card.status}` }), state[1]),
        personal && readable && state && h("span", null, !card.due ? "Not studied yet" : card.isDue ? "Due today" : `Due ${shortDate(card.due)}`),
        personal && card.status === "damaged" && h("span", { class: "warn-text" }, "Learning progress can't be read"),
        card.conflict === "text" && h("span", { class: "warn-text" }, "Changed differently on two devices. One version is shown, all are kept. Left out of study until you choose one."),
        card.confidence && h("span", null, `AI's own confidence: ${card.confidence}`),
        card.conflict === "distractors" ? h("span", { class: "warn-text" }, "Its wrong answers were changed differently on two devices. Left out of multiple choice until you choose.")
          : card.distractors ? h("details", null, h("summary", { "data-key": `options-${card.id}` }, "Wrong answers"), h("ul", null, card.distractors.map((text) => h("li", { dir: "auto" }, text))))
            : card.conflict !== "text" && h("span", null, "No wrong answers: left out of multiple choice"),
        card.conflict && compare,
        card.excerpt && h("details", null, h("summary", { "data-key": `source-${card.id}` }, "From your material"), h("p", { class: "side", dir: "auto" }, `“${card.excerpt}”`)),
        same && h("span", { class: "warn-text" }, `“${same[0]}” and “${same[1]}” count as the same answer: left out of multiple choice`)));
  }
  const cardList = (cards, options) => h("div", { class: "panel" }, h("ul", { class: "card-list" }, cards.map((card) => cardRow(card, options(card)))));

  function samplePage(sample, app) {
    return {
      title: sample.name,
      parts: [
        back(app.state().access === "visitor" ? "Sample decks" : "My Decks", "#decks"),
        { key: "head", model: null, draw: () => head(sample.name, `${plural(sample.cards.length, "card")} · Sample deck, read only`,
          studyButton(app, sample.deckId, null, sample.cards.length, "primary")) },
        app.study.resumePart(sample.deckId),
        { key: "cards", model: null, draw: () => cardList(sample.cards, () => ({ personal: false })) },
      ],
    };
  }

  // Different wrong answers only keep a card out of multiple choice.
  function undecidedFrom(undecided) {
    const texts = undecided.filter(({ kind }) => kind === "text").length;
    return !texts ? "multiple choice" : texts === undecided.length ? "study" : "study, or only of multiple choice if just the wrong answers differ,";
  }

  function deckPage(app, deckId) {
    const sample = SAMPLES.find((one) => one.deckId === deckId);
    if (sample) return samplePage(sample, app);
    const { access } = app.state();
    const canChange = access === "ready";
    const known = canChange || access === "read_only" || access === "revoked";
    const deck = known ? deckView(app.workspace(), deckId, app.today()) : null;
    const home = back(access === "visitor" ? "Sample decks" : "My Decks", "#decks");
    if (!deck) {
      const loading = access === "loading";
      const title = loading ? "Loading deck…" : access === "unreachable" ? "Deck not loaded" : "Deck not found";
      return {
        title,
        parts: [home, { key: "head", model: title, draw: () => head(title, known ? "It may have been deleted, perhaps on another device." : null) }, notice(app)],
      };
    }
    const { cards, progress } = deck;
    return {
      title: deck.name,
      parts: [
        home,
        {
          key: "head", model: [deck.name, cards.length, progress && [progress.due, progress.next], canChange],
          draw: () => head(deck.name, `${plural(cards.length, "card")}${progress && cards.length ? ` · ${dueText(progress)}` : ""}`,
            canChange && button("Manage", "manage", () => app.deckMenu(deckId, true)),
            canChange && button("Add card", "add-card", () => app.editCard(deckId), cards.length ? "" : "primary"),
            canChange && studyButton(app, deckId, null, cards.length, cards.length ? "primary" : "")),
        },
        notice(app),
        app.study.resumePart(deckId),
        { key: "imported", model: deck.imports, draw: () => deck.imports.length > 0 && h("p", { class: "small muted" }, originText(deck.imports, shortDate)) },
        // Q-51. A long deck would hide the one card that waits for a decision.
        {
          key: "undecided", model: [deck.undecided, canChange],
          draw: () => deck.undecided.length > 0 && note("warn", `${plural(deck.undecided.length, "card")} changed differently on two devices.`,
            `Left out of ${undecidedFrom(deck.undecided)} until you choose which version to keep. The rest of the deck isn't affected.`,
            ...(canChange ? [button("Compare versions", "undecided", () => app.chooseVersion(deckId, deck.undecided[0].id))] : [])),
        },
        {
          key: "progress", model: [progress, deck.status, cards.length, deck.totals],
          draw: () => (!progress ? note("warn", "The learning progress of this deck can't be read.", `Your cards are there and can be edited. ${LIMITED}`)
            : cards.length > 0 && h("div", { class: "deck-progress" }, meter(progress),
              legend({}, (key) => [" ", h("b", null, String(progress[key]))]),
              deck.totals.answered > 0 && h("p", { class: "small" },
                `Successful recall: ${percent(deck.totals.correct, deck.totals.answered)} (${deck.totals.correct} of ${plural(deck.totals.answered, "assessment")})`))),
        },
        {
          key: "cards", model: [cards, !!progress, canChange],
          draw: () => (cards.length ? cardList(cards, (card) => ({
            personal: true, readable: !!progress,
            menu: canChange && moreButton(`Card options: ${card.front}`, `card-${card.id}`, () => app.cardMenu(deckId, card.id)),
            compare: canChange && h("button", { type: "button", class: "btn quiet", "data-key": `compare-${card.id}`, onclick: () => app.chooseVersion(deckId, card.id) },
              "Compare versions", h("span", { class: "sr" }, ` of ${card.front}`)),
          })) : empty("This deck has no cards", canChange ? "Add your first card." : "Nothing to show yet.", canChange && button("Add card", "first-card", () => app.editCard(deckId), "primary"))),
        },
      ],
    };
  }

  /* ---------- deleted decks (Q-50) ---------- */

  function deletedPage(app) {
    const { access } = app.state();
    const canChange = access === "ready";
    const known = canChange || access === "read_only" || access === "revoked";
    const decks = known ? library(app.workspace(), app.today()).deleted.map((deck) => ({ ...deck, busy: app.restoring.has(deck.deckId) || deck.status === "restoring" })) : [];
    const about = (deck) => [plural(deck.count, "card"), `deleted ${shortDate(deck.date)}`, deck.unseen > 0 && `${plural(deck.unseen, "change")} since`].filter(Boolean).join(" · ");
    const row = (deck) => h("li", null,
      h("div", null, h("h2", { dir: "auto" }, deck.name || "Deck without a readable name"), h("p", { class: "small muted" }, about(deck)),
        deck.status === "deletion_conflict" && h("p", { class: "small warn-text" }, "Cards were added or changed after this deck was deleted. Restore it to see them, or delete it again."),
        !["deleted", "deletion_conflict", "restoring", "newer_version"].includes(deck.status) && h("p", { class: "small warn-text" }, `This deck can't be restored at the moment. ${LIMITED}`)),
      canChange && ["deleted", "deletion_conflict", "restoring"].includes(deck.status) && h("div", { class: "row" },
        deck.status === "deletion_conflict" && button("Delete", `again-${deck.deckId}`, () => app.deleteDeck(deck.deckId), "danger"),
        h("button", { type: "button", class: "btn", "data-key": `restore-${deck.deckId}`, "aria-disabled": deck.busy && "true", onclick: () => { if (!app.restoring.has(deck.deckId)) app.restoreDeck(deck.deckId, deck.name); } },
          deck.busy ? "Restoring…" : "Restore", h("span", { class: "sr" }, ` ${deck.name}`))));
    return {
      title: "Deleted decks",
      parts: [
        back("My Decks", "#decks"),
        { key: "head", model: null, draw: () => head("Deleted decks", "Restoring brings back the cards, the learning progress and the history. It needs a connection.") },
        notice(app),
        {
          key: "list", model: [decks, canChange, known],
          draw: () => known && (decks.length ? h("div", { class: "panel" }, h("ul", { class: "plain-list" }, decks.map(row))) : empty("No deleted decks", "Decks you delete are listed here.", link("Back to My Decks", "#decks"))),
        },
      ],
    };
  }

  root.Flashcards.pages = { decksPage, deckPage, deletedPage, parts: { back, button, empty, head, link, note, notice, studyButton, meter, legend } };
})(globalThis);
