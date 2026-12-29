// The study screens (STU-01 to STU-06, PRG-01, PRG-02, Q-31, Q-39): choosing a deck and
// mode, the session, and its results. Sessions and ratings are the workspace's; this file
// only shows them and passes on what the user does. Only the save status calls work saved.
(function (root) {
  "use strict";

  const F = root.Flashcards;
  const { h, icon, plural } = F.dom;
  const { deckView, library, refusal } = F.model;
  const { SAMPLES, SAMPLE_IDS } = F.samples;
  const M = F.studyModel;

  // practice: the in-memory workspace of the sample decks, and when it is ready.
  // at(): the name of the current route. app.saving: the save status (saving.js).
  function createStudy({ app, dialog, say, changed, redraw, focusOn, at, practice }) {
    const { button, empty, head, link, note, notice, studyButton } = F.pages.parts;
    let current = null; // the open session: { deckId, sessionId, cardId, flipped, text }
    let result = null; // the session just finished or ended
    // When a tap or an answer last moved something under the finger. The second tap of a
    // double tap is ignored; keys and assistive activation (detail 0) never are.
    let moved = -Infinity;
    const tooSoon = (event) => event?.detail > 0 && performance.now() - moved < 350;

    const isSample = (deckId) => SAMPLE_IDS.includes(deckId);
    const wsOf = (deckId) => (isSample(deckId) ? practice.workspace : app.workspace());
    // Personal decks are studied only while changes are accepted. "revoked" still takes
    // them in memory; the screen says that they can't be saved.
    const open = () => ["ready", "revoked"].includes(app.state().access);
    const known = () => ["ready", "read_only", "revoked"].includes(app.state().access);
    const deckOf = (deckId) => wsOf(deckId) && deckView(wsOf(deckId), deckId, app.today());
    const nameOf = (deckId) => wsOf(deckId)?.get(deckId)?.name || "Deck";

    /* ---------- paused sessions ---------- */

    function paused(only) {
      const own = open() ? app.workspace().list().filter((deck) => deck.deleted === null).map((deck) => deck.deckId) : [];
      return [...own, ...SAMPLE_IDS].filter((deckId) => !only || deckId === only).flatMap((deckId) => {
        const session = wsOf(deckId).activeSession(deckId);
        if (!session) return [];
        const list = M.shown(session);
        const next = M.resumeAt(session);
        return [{
          deckId, name: nameOf(deckId), mode: session.mode, total: list.length,
          card: next ? list.findIndex((item) => item.cardId === next.cardId) + 1 : 0,
        }];
      });
    }

    function resumePart(only) {
      const list = paused(only);
      return {
        key: "resume", model: list,
        draw: () => list.map((one) => h("div", { class: "resume" },
          h("p", null, h("strong", { dir: "auto" }, one.name), one.total
            ? ` · ${M.modeName(one.mode)} is paused at card ${one.card} of ${one.total}.`
            : " · The paused session has no cards left to ask."),
          h("div", { class: "row" },
            button("End session", `end-${one.deckId}`, () => confirmEnd(one.deckId), "quiet"),
            button("Resume", `resume-${one.deckId}`, () => resume(one.deckId), "primary")))),
      };
    }

    function resume(deckId) {
      const session = wsOf(deckId).activeSession(deckId);
      if (!session) {
        say("That session isn't there any more.");
        return changed();
      }
      show(deckId, session.id, M.resumeAt(session)?.cardId);
    }

    /* ---------- choosing ---------- */

    const radio = (name, value, label, checked, disabled = false) => {
      const text = h("span", null, label);
      return [h("label", { class: "choice" }, h("input", { type: "radio", name, value, checked, disabled }), text), text];
    };

    async function choose(deckId) {
      if (isSample(deckId)) await practice.ready;
      const deck = deckOf(deckId);
      if (!deck) return say(refusal({ code: "unknown_deck" }));
      const tell = (title, text) => dialog.open({ title, body: h("p", null, text), cancel: "Close" });
      // [A] A deck whose progress cannot be read is not studied: it would be written over.
      if (!deck.progress) return tell("This deck can't be studied", "Its learning progress can't be read, and studying it now could write over what is left. In this version it can't be repaired yet. Nothing was changed or removed.");
      if (!M.choose(deck, "classic").length) return tell("Nothing to study", deck.cards.length ? "None of this deck's cards can be studied at the moment." : "Add a card first.");

      const session = wsOf(deckId).activeSession(deckId);
      const eligible = M.choose(deck, "choice").length;
      const missing = M.choose(deck, "classic").length - eligible;
      const modes = M.MODES.map(([value, label], i) => radio("mode", value, label, !i, value === "choice" && !eligible)[0]);
      const [all, allText] = radio("scope", "all", "", true);
      const [due, dueText] = radio("scope", "due", "", false);
      const picked = (body, name) => body.querySelector(`[name=${name}]:checked`).value;
      const count = (mode) => {
        allText.textContent = `All cards (${M.choose(deck, mode).length})`;
        const waiting = M.choose(deck, mode, "due").length;
        dueText.textContent = `Due today (${waiting})`;
        due.querySelector("input").disabled = !waiting;
        if (!waiting) all.querySelector("input").checked = true;
      };
      const body = h("div", { class: "stack study-choose", onchange: (event) => { if (event.target.name === "mode") count(event.target.value); } },
        session && h("div", { class: "note warn" },
          h("p", null, "A session of this deck is paused. Starting a new one ends it; its answers are kept."),
          h("button", { type: "button", class: "btn", onclick: () => { dialog.close(); resume(deckId); } }, "Resume it")),
        h("fieldset", { class: "choices" }, h("legend", null, "Mode"), modes),
        missing > 0 && h("p", { class: "small muted" }, eligible
          ? `Multiple choice will use ${eligible} of ${eligible + missing} cards. The others don't have three different wrong answers.`
          : "Multiple choice isn't available: no card in this deck has three different wrong answers."),
        h("fieldset", { class: "choices" }, h("legend", null, "Cards"), all, due));
      count("classic");
      dialog.open({
        title: `Study ${deck.name}`, body,
        focus: body.querySelector("[name=mode]"),
        submit: {
          label: session ? "End it and start" : "Start studying",
          run() {
            const mode = picked(body, "mode");
            const scope = picked(body, "scope");
            const fresh = deckOf(deckId);
            const cardIds = fresh?.progress ? M.choose(fresh, mode, scope) : [];
            // The session the user was told about may be ended; one that appeared since may not.
            const done = start(deckId, { mode, scope, cardIds, endCurrent: !!session && wsOf(deckId).activeSession(deckId)?.id === session.id });
            return done.ok ? null : refusal(done);
          },
        },
      });
    }

    function start(deckId, { mode, scope, cardIds, endCurrent = false }) {
      const workspace = wsOf(deckId);
      const sessionId = workspace.newId();
      const order = M.sequence(cardIds, app.random); // every new session, whatever its scope (STU-07)
      const done = workspace.startSession(deckId, { id: sessionId, mode, scope, cardIds: order, endCurrent });
      if (!done.ok) return done;
      dialog.close();
      show(deckId, sessionId, order[0]);
      return done;
    }

    function show(deckId, sessionId, cardId) {
      current = { deckId, sessionId, cardId, flipped: false, text: null };
      result = null;
      say(""); // a message about the page just left would cover the buttons
      if (at() === "study-session") {
        redraw();
        focus();
      } else location.hash = "#study-session";
    }

    /* ---------- the session ---------- */

    // The open session and the card on screen, as they stand now.
    function view() {
      if (!current) return null;
      const session = wsOf(current.deckId)?.session(current.sessionId);
      if (!session) return null;
      const list = M.shown(session);
      const place = session.cards.findIndex((one) => one.cardId === current.cardId);
      const found = list.findIndex((one) => one.index >= place);
      const position = found < 0 ? list.length - 1 : found;
      const item = list[position] || null;
      // A card that left, or whose text changed elsewhere, is shown from its question.
      const text = item?.card ? JSON.stringify([item.card.front, item.card.back]) : null;
      if (item && (item.cardId !== current.cardId || (current.text !== null && text !== current.text))) current.flipped = false;
      current.cardId = item ? item.cardId : current.cardId;
      current.text = text;
      return { session, list, item, position, last: position === list.length - 1, left: list.filter((one) => !one.answer).length };
    }

    // Where the keyboard goes on arriving at a card. Never an answer or a rating.
    function focus() {
      if (at() !== "study-session" || !current) return false;
      const target = document.querySelector("[data-key=flashcard], [data-key=question]");
      if (!target) return false;
      target.focus({ preventScroll: true });
      return true;
    }

    function goTo(cardId) {
      current.cardId = cardId;
      current.flipped = false;
      current.text = null;
      redraw();
      focus();
    }

    // Previous, Next and Skip. Only these store the position (see resumeAt).
    function move(by) {
      const now = view();
      const next = now?.list[now.position + by];
      if (!next) return;
      wsOf(current.deckId).moveTo(current.sessionId, next.index);
      goTo(next.cardId);
    }

    // After a rating: on to the next card. The last card never finishes anything (Q-39).
    function advance() {
      const now = view();
      const next = now?.list[now.position + 1];
      if (next) return goTo(next.cardId);
      redraw();
      focusOn("finish");
    }

    // A refused answer: say why. The redraw shows a session that was ended elsewhere.
    function refuse(answer) {
      say(answer.code ? refusal(answer) : `Not recorded. ${answer.problems.join(" ")}`);
      redraw();
    }

    function flip(event) {
      if (tooSoon(event)) return;
      moved = performance.now();
      current.flipped = !current.flipped;
      redraw();
      focusOn("flashcard");
    }

    // Multiple choice: the answer locks and is recorded on selection (STU-02).
    function pick(index, text) {
      const now = view();
      if (!now?.item || now.item.answer || now.item.options?.[index] !== text) return redraw();
      const answer = wsOf(current.deckId).recordAssessment(current.sessionId, now.item.cardId, { selected: index });
      if (answer.status === "rejected") return refuse(answer);
      moved = performance.now();
      redraw();
      const given = view().item?.answer;
      focusOn(given && !given.success && !now.last ? "continue" : now.last ? "finish" : "next");
    }

    // Classic and Reverse record the rating as the answer; in multiple choice it is the
    // one optional rating of a correct answer. The first is final either way (Q-21).
    function rate(rating, event) {
      if (tooSoon(event)) return;
      const now = view();
      if (!now?.item) return;
      const workspace = wsOf(current.deckId);
      const { cardId, answer: given } = now.item;
      let answer;
      if (now.session.mode === "choice") {
        if (!given?.canRate) return;
        answer = workspace.rateAnswer(current.sessionId, cardId, rating);
      } else {
        if (given || !current.flipped) return;
        answer = workspace.recordAssessment(current.sessionId, cardId, { rating });
      }
      if (answer.status === "rejected") return refuse(answer);
      moved = performance.now();
      advance();
    }

    function exit() {
      location.hash = "#study";
      say("Session paused.");
    }

    /* ---------- finishing and ending (Q-39) ---------- */

    // how: "completed" or "ended". Returns a problem as text, or null.
    function close(deckId, sessionId, how) {
      const workspace = wsOf(deckId);
      const session = workspace.session(sessionId);
      const done = how === "completed" ? workspace.completeSession(sessionId) : workspace.endSession(sessionId);
      if (!done.ok) return refusal(done);
      const counts = M.results(session);
      // Ending a session without an answer leaves nothing to report.
      result = how === "completed" || counts.answered ? { deckId, how, session, ...counts } : null;
      if (current?.sessionId === sessionId) current = null;
      if (result && at() !== "study-session") location.hash = "#study-session";
      else if (!result && at() === "study-session") location.hash = "#study";
      if (!result) say("Session ended.");
      redraw();
      return null;
    }

    function finish() {
      const now = view();
      if (!now) return;
      const { deckId, sessionId } = current;
      const run = () => close(deckId, sessionId, "completed");
      if (!now.left) {
        const problem = run();
        if (problem) say(problem);
        return;
      }
      dialog.open({
        title: "Finish this session?",
        body: h("p", null, `${plural(now.left, "card")} ${now.left === 1 ? "has" : "have"} no answer and will count as skipped. A finished session can't be resumed.`),
        submit: { label: "Finish session", run: () => run() || (dialog.close(), null) },
      });
    }

    function confirmEnd(deckId) {
      const session = wsOf(deckId).activeSession(deckId);
      if (!session) return changed();
      dialog.open({
        title: "End this session?",
        body: h("p", null, "It stops here and can't be resumed. The answers you gave are kept."),
        submit: { label: "End session", danger: true, run: () => close(deckId, session.id, "ended") || (dialog.close(), null) },
      });
    }

    /* ---------- drawing ---------- */

    // What happens to the answers where they are not kept. Elsewhere the save status says it (UI-4).
    function keeping(deckId) {
      if (isSample(deckId)) return "Sample deck: your answers are kept only until you close or reload the app.";
      if (app.state().temporary) return "Nothing is saved here: your answers are gone when this page is closed or reloaded.";
      return null;
    }

    function cardPart(mode, item, flipped) {
      const { card, answer, options } = item;
      return {
        key: "card", model: [mode, item.cardId, card?.front, card?.back, options, answer, flipped],
        draw() {
          if (!card) return note("warn", "This card was deleted.", "The answer you gave is kept.");
          if (mode !== "choice") {
            const [question, other] = mode === "reverse" ? [card.back, card.front] : [card.front, card.back];
            return h("button", { type: "button", class: "flashcard", "data-key": "flashcard", onclick: flip },
              h("span", { class: "label" }, flipped ? "Answer" : "Question"),
              flipped && h("span", { class: "asked", dir: "auto" }, question),
              h("span", { class: "text", dir: "auto" }, flipped ? other : question),
              h("span", { class: "prompt" }, flipped ? "Select to see the question again" : "Select to reveal the answer"));
          }
          const option = (text, i) => {
            const state = !answer ? "" : text === card.back ? "right" : i === answer.selected ? "wrong" : "";
            return h("button", {
              type: "button", class: `btn quiz-option ${state}`, dir: "auto", "data-key": `option-${i}`,
              "aria-disabled": answer && "true", onclick: () => pick(i, text),
            }, h("kbd", { "aria-hidden": "true" }, String(i + 1)),
            state ? h("span", { "aria-hidden": "true" }, state === "right" ? "✓" : "✕") : null,
            h("span", { class: "option-text" }, text),
            state ? h("span", { class: "sr" }, state === "right" ? " (correct answer)" : " (your answer, not correct)") : null);
          };
          let status = "";
          if (answer && !answer.success) status = ["Not quite.", "Recorded as Again. The correct answer is marked."];
          else if (answer && answer.rating) status = ["Correct.", "Your rating is final."];
          else if (answer && !answer.canRate) status = ["Correct.", "This card or its progress changed after you answered, so it can't be rated."];
          else if (answer) status = ["Correct.", "Answer recorded. Rate it if you like."];
          return [
            h("div", { class: "flashcard", tabindex: "-1", "data-key": "question" },
              h("span", { class: "label" }, "Question"), h("span", { class: "text", dir: "auto" }, card.front)),
            options ? h("div", { class: options.some((text) => text.length > 60) ? "quiz long" : "quiz" }, options.map(option))
              : h("p", { class: "muted" }, "This card changed after you answered. The correct answer now is: ", h("strong", { dir: "auto" }, card.back)),
            h("p", { class: "quiz-status", role: "status" }, status && [h("strong", null, status[0]), ` ${status[1]}`]),
          ];
        },
      };
    }

    function ratingPart(mode, item, flipped, last) {
      const { answer, card } = item;
      const choice = mode === "choice";
      const visible = card && (choice ? !!answer && answer.success : flipped || !!answer);
      const enabled = choice ? !!answer?.canRate : !answer;
      return {
        key: "ratings", model: [mode, item.cardId, visible, enabled, answer?.rating, !!answer, last],
        // In multiple choice the style sheet keeps this space, so that the options don't
        // move; otherwise the card takes it until the ratings appear.
        draw: () => h("div", { class: "rating-space" }, content()),
      };
      function content() {
        if (choice && answer && !answer.success) {
          return last ? h("p", { class: "study-foot" }, "That was the last card. Finish the session when you're ready.")
            : h("div", { class: "row end" }, button("Continue", "continue", () => move(1), "primary"));
        }
        return [
          visible && h("div", { class: "ratings", role: "group", "aria-label": "How well did you know it?" }, M.RATINGS.map(([key, label], i) => h("button", {
            type: "button", class: `btn rate ${key}`, "data-key": `rate-${key}`, disabled: !enabled, "aria-label": label,
            "aria-pressed": String(answer?.rating === key), onclick: (event) => rate(key, event),
          }, label, h("kbd", { "aria-hidden": "true" }, choice ? label[0] : String(i + 1))))),
          !choice && answer && h("p", { class: "study-foot", role: "status" }, "Rating recorded. The first rating is final."),
          answer && last && h("p", { class: "study-foot" }, "That was the last card. Finish the session when you're ready."),
        ];
      }
    }

    // The session card by card, each thin segment in the colour of its rating (UI-7). The
    // ratings are counted in words beside them, and a screen reader is told each card's.
    function trackPart(list, position) {
      const marks = list.map((one) => (one.answer ? one.answer.rating || "unrated" : "open"));
      return {
        key: "track", model: [marks, position],
        draw: () => h("div", { class: "track" },
          // Read out card by card; what is seen is left out of that. role: a list
          // without markers is otherwise not announced as one everywhere.
          h("ol", { class: `segments ${marks.length > 50 ? "dense" : ""}`, role: "list", "aria-label": "Cards in this session" }, marks.map((mark, i) => {
            const rated = M.RATINGS.find(([key]) => key === mark)?.[1];
            return h("li", { class: `segment ${mark} ${i === position ? "current" : ""}`, "aria-current": i === position && "step" },
              h("span", { class: "sr" }, `Card ${i + 1}: ${rated || (mark === "unrated" ? "answered, not rated" : "not answered")}`),
              h("i", { "aria-hidden": "true" }));
          })),
          h("div", { class: "rating-key" }, h("span", { "aria-hidden": "true" }, "Ratings"),
            h("ul", { "aria-label": "Ratings in this session" }, M.RATINGS.map(([key, label]) => h("li", null,
              h("i", { class: `swatch ${key}`, "aria-hidden": "true" }), `${label} ${marks.filter((mark) => mark === key).length}`))))),
      };
    }

    // A session that is no longer open: ended here or elsewhere, or its deck deleted.
    function over(deckId, status) {
      const text = status === "completed" ? "This session was finished." : "This session was ended.";
      const another = wsOf(deckId).activeSession(deckId);
      return {
        title: "Session over",
        parts: [{
          key: "over", model: [status, !!another],
          draw: () => empty(text, "It may have happened on another device, or the deck was deleted. Answers already given are kept.",
            another && button("Resume the current session", "resume-current", () => resume(deckId), "primary"),
            link("Back to Study", "#study", another ? "" : "primary")),
        }],
      };
    }

    function runningPage() {
      const now = view();
      if (!now) return null;
      const { session, list, item, position, last } = now;
      const { deckId } = current;
      if (session.status !== "open") return over(deckId, session.status);
      const name = nameOf(deckId);
      const exitButton = () => h("button", { type: "button", class: "btn quiet back", "data-key": "exit", onclick: exit }, icon("back"), "Exit");
      const ending = () => h("div", { class: "study-nav" },
        button("End session", "end", () => confirmEnd(deckId), "quiet"),
        button("Finish session", "finish", finish, item && (last || !now.left) ? "primary" : ""));
      const removed = session.cards.length - list.length;
      const lost = app.state().access === "revoked" && !isSample(deckId);
      const notes = {
        key: "notes", model: [removed, lost],
        draw: () => [
          lost && note("error", "Access to your workspace was lost.", "Answers can no longer be saved."),
          removed > 0 && note("warn", null, `${plural(removed, "card")} left this session: deleted, changed differently on two devices, or without usable wrong answers.`),
        ],
      };
      if (!item) {
        return {
          title: name,
          parts: [
            { key: "top", model: name, draw: () => h("div", { class: "study-top" }, exitButton(), h("h1", { dir: "auto" }, name)) },
            notes,
            { key: "none", model: null, draw: () => [empty("No cards left to ask", "The cards of this session are gone or can't be asked in this mode."), ending()] },
          ],
        };
      }
      const { answered, correct } = session;
      const status = `${position + 1} of ${list.length} · ${list.length - position - 1} left${answered ? ` · ${M.percent(correct, answered)} recalled` : ""}`;
      const choice = session.mode === "choice";
      // Sample answers are never saved, so there is no status to show for them.
      const save = isSample(deckId) ? null : app.saving.view();
      return {
        title: name,
        layout: choice ? "choice" : "cards",
        parts: [
          {
            key: "top", model: [name, status, save?.short, save?.level],
            draw: () => h("div", { class: "study-top" }, exitButton(),
              h("div", null, h("h1", { dir: "auto" }, name), h("p", { class: "small muted" },
                h("span", { role: "status" }, status), save?.short && [
                  h("span", { class: "save-sep", "aria-hidden": "true" }, " · "),
                  h("span", { class: `save-short ${save.level === "confirmed" ? "" : "warn-text"}` }, save.short),
                ]))),
          },
          trackPart(list, position),
          notes,
          // Only when something needs attention, so that the card keeps its room.
          { key: "save", model: save?.attention ? save : null, draw: () => (save?.attention ? app.saving.line(save, "-study") : null) },
          cardPart(session.mode, item, current.flipped),
          ratingPart(session.mode, item, current.flipped, last),
          {
            key: "nav", model: [position, list.length, !!item.answer, last, now.left],
            draw: () => [
              h("div", { class: "study-nav" },
                h("button", { type: "button", class: "btn", "data-key": "prev", disabled: !position, onclick: () => move(-1) }, "Previous"),
                h("button", { type: "button", class: "btn", "data-key": "next", disabled: last, onclick: () => move(1) }, item.answer || last ? "Next" : "Skip")),
              ending(),
            ],
          },
          {
            key: "foot", model: [choice, keeping(deckId)],
            draw: () => h("div", { class: "study-foot" },
              h("p", { class: "keys-hint" }, choice ? "Keys: 1–4 choose · E Easy, G Good, H Hard, A Again · ← → move · Esc exit" : "Keys: Space reveal · 1 Easy, 2 Good, 3 Hard, 4 Again · ← → move · Esc exit"),
              keeping(deckId) && h("p", null, keeping(deckId))),
          },
        ],
      };
    }

    function resultsPage() {
      const { deckId, how, session, cards, answered, correct, skipped, unrated, ratings } = result;
      const deck = deckOf(deckId);
      const studyable = deck?.progress && (isSample(deckId) || app.state().access === "ready");
      const again = studyable && how === "completed" ? M.missed(session, deck) : [];
      const title = how === "completed" ? "Session complete" : "Session ended";
      const save = isSample(deckId) ? null : app.saving.view();
      return {
        title,
        parts: [{
          key: "save", model: save, draw: () => (save ? app.saving.line(save, "-results") : null),
        }, {
          key: "results", model: [deckId, title, answered, correct, skipped, unrated, ratings, again, !!studyable],
          draw: () => h("div", { class: "panel summary" },
            h("h1", null, title),
            h("p", { class: "muted", dir: "auto" }, `${nameOf(deckId)} · ${M.modeName(session.mode)}`),
            h("div", null, h("p", { class: "summary-score" }, M.percent(correct, answered)),
              h("p", null, [`successful recall · ${correct} of ${plural(answered, "answer")}`,
                skipped && `${skipped} of ${plural(cards, "card")} skipped`, unrated && `${unrated} not rated`].filter(Boolean).join(" · "))),
            h("dl", null, M.RATINGS.map(([key, label]) => h("div", null, h("dt", { class: "small muted" }, label), h("dd", null, String(ratings[key]))))),
            keeping(deckId) && h("p", { class: "small muted" }, keeping(deckId)),
            h("div", { class: "row" },
              again.length > 0 && button(`Study ${again.length} missed again`, "again-missed", () => {
                const done = start(deckId, { mode: session.mode, scope: "missed", cardIds: again });
                // A session started meanwhile is offered first, as for any new one.
                if (done.code === "session_open") choose(deckId);
                else if (!done.ok) say(refusal(done));
              }, "primary"),
              studyable && studyButton(app, deckId, null, deck.cards.length, "", "Study this deck again"),
              link("Done", "#decks", again.length ? "" : "primary", "done"))),
        }],
      };
    }

    // The page of #study-session, or null if there is nothing to show there.
    function sessionPage() {
      if (result) return resultsPage();
      return current ? runningPage() : null;
    }

    function studyPage() {
      const access = app.state().access;
      const own = known() ? library(app.workspace(), app.today()).own : [];
      const samples = SAMPLES.map(({ deckId, name, cards }) => ({ deckId, name, count: cards.length }));
      const tile = (deck, about, canStudy) => h("li", { class: "deck" },
        h("div", { class: "deck-head" }, h("h3", { dir: "auto" }, deck.name)),
        h("div", { class: "deck-body" }, h("p", { class: "small muted" }, about)),
        canStudy && h("div", { class: "deck-foot" }, studyButton(app, deck.deckId, deck.name, deck.count)));
      const mine = own.map(({ deckId, name, count, progress }) => ({ deckId, name, count, due: progress ? progress.due : null }));
      return {
        title: "Study",
        parts: [
          { key: "head", model: null, draw: () => head("Study", "Choose a deck, then how you want to be asked.") },
          notice(app),
          resumePart(),
          {
            key: "own", model: [access, mine],
            draw() {
              if (!known()) return null;
              if (!mine.length) return access === "ready" && empty("No decks of your own yet", "Create a deck in My Decks, or study a sample deck below.", link("Open My Decks", "#decks", "primary"));
              return h("ul", { class: "deck-grid" }, mine.map((deck) => tile(deck,
                `${plural(deck.count, "card")} · ${deck.due === null ? "learning progress can't be read" : `${deck.due} due today`}`, open())));
            },
          },
          {
            key: "samples", model: null,
            draw: () => [h("h2", { class: "section-title" }, "Sample decks"),
              h("ul", { class: "deck-grid" }, samples.map((deck) => tile(deck, `${plural(deck.count, "card")} · Sample deck`, true)))],
          },
        ],
      };
    }

    /* ---------- the keyboard (STU-01) ---------- */

    function key(event) {
      if (at() !== "study-session" || !current || result || dialog.isOpen()) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return;
      const now = view();
      if (!now || now.session.status !== "open") return;
      const pressed = event.key.toLowerCase();
      if (pressed === "escape") return exit();
      if (pressed === "arrowright") return move(1);
      if (pressed === "arrowleft") return move(-1);
      if (!now.item?.card) return;
      const rating = (index) => M.RATINGS[index]?.[0];
      if (now.session.mode === "choice") {
        const index = "1234".indexOf(pressed);
        if (pressed.length !== 1) return;
        if (index >= 0) return now.item.answer ? undefined : pick(index, now.item.options?.[index]);
        const [key] = M.RATINGS.find(([, label]) => label[0].toLowerCase() === pressed) || [];
        if (key) rate(key);
      } else if (pressed === " " || pressed === "enter") {
        // A focused button does this itself.
        if (event.target.closest("button, a")) return;
        event.preventDefault();
        flip();
      } else if (pressed.length === 1 && "1234".includes(pressed)) rate(rating(Number(pressed) - 1));
    }

    return { choose, resumePart, studyPage, sessionPage, focus, key };
  }

  F.study = { createStudy };
})(globalThis);
