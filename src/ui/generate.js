// The Generate section: a topic, notes or a study guide becomes cards, the user reviews
// them, and only then do they enter a deck (GEN-01 to GEN-04, AIQ-01 to AIQ-03, AIQ-06,
// DCK-03). Everything here lives in this open page until then. Requests to the AI are
// made only when the user asks for one, one at a time.
(function (root) {
  "use strict";

  const F = root.Flashcards;
  const { h, plural } = F.dom;
  const { nameProblem, cardProblem, refusal, library } = F.model;
  const { choiceProblem } = F.cards;
  const { LENGTHS } = F.documents;
  const G = F.generation;
  const { hints } = F.quality;
  const { extract, ACCEPT } = F.extract;

  const number = (n) => n.toLocaleString("en-GB");
  const cutTo = (text, max) => [...text].slice(0, max).join("").trim();
  const BUSY = ["cards", "more"];

  // redraw(): draws now. at(): the name of the current route.
  function createGenerate({ app, dialog, say, changed, redraw, focusOn, at }) {
    const { button, empty, head, link, note, notice } = F.pages.parts;

    let view = "form"; // "form", "review" or "done"
    const blank = () => ({ topic: "", notes: "", count: G.COUNT.start, difficulty: "Intermediate", detail: "Short", focus: "" });
    const draft = { source: "topic", ...blank() };
    let cleared = 0; // how often the form was emptied, so that it is drawn again
    let file = null; // { name, about, warnings, parts, part }: the text of the document, never the file
    let reading = null; // { name, controller, text }
    let fileProblem = null;
    let job = null; // the request under way: { kind: "cards", "more", "card" or "check", controller, card, written }
    let failure = null; // what to say about the last request, { kind, title, text }
    let review = null; // { id, request, asked, got, cards, name, target, checked }
    let added = null; // { deckId, count, isNew }
    let ids = 0;

    const ai = () => app.platform()?.ai || null;
    const shownHere = () => at() === "generate";
    const place = (key) => [...document.querySelectorAll("[data-place]")].find((element) => element.dataset.place === key);
    const fill = (key, ...content) => place(key)?.replaceChildren(...content.flat(Infinity).filter(Boolean));

    // The new screen, from its top.
    function show(next) {
      view = next;
      if (!shownHere()) return changed();
      redraw();
      window.scrollTo(0, 0);
      return focusOn(null);
    }

    /* ---------- asking ---------- */

    const FAILURES = {
      unreadable: () => [`${ai().name}'s reply couldn't be read.`, "Nothing was added. Try again; fewer cards or less material can help."],
      limit_reached: () => [`You've reached your ${ai().name} usage limit for now.`, "Your text stays here. Try again after the limit resets."],
      busy: () => [`${ai().name} is busy with too many requests.`, "Your text stays here. Wait a moment, then try again."],
      not_allowed: () => [`This app isn't allowed to use ${ai().name}.`, "Reload the page and allow it when you are asked. Copy your text first: a reload clears it."],
      unavailable: () => [`${ai().name} isn't available for this app here.`, "It may be switched off for your account, or this may not be your own copy of the app."],
      signed_out: () => ["You have been signed out.", "Copy your text, sign in again, and reload the page."],
      refused: () => [`${ai().name} declined to write about this.`, "Change the topic or the material, then try again."],
      too_long: () => ["This is too much text for one request.", "Use less material, then try again."],
      failed: () => [`${ai().name} couldn't be reached, or stopped before it was done.`, "Your text stays here. Check your connection, then try again."],
      none: () => [`${ai().name} wrote no usable cards.`, "Try a more specific topic, or material with more facts in it."],
    };

    // Runs one request. Resolves with the reply (JSON, or text that was cut off), or
    // null if there is none; `failure` then says why, unless the user cancelled.
    async function ask(kind, prompt, { card = null, usable = () => true } = {}) {
      const mine = { kind, card, controller: new AbortController(), written: 0 };
      job = mine;
      failure = null;
      changed();
      let reply = null;
      try {
        reply = await ai().ask(prompt, {
          signal: mine.controller.signal,
          onText(text) {
            const written = G.countSoFar(text);
            if (job !== mine || written === mine.written) return;
            mine.written = written;
            fill("written", progressText());
          },
        });
      } catch (error) {
        if (job !== mine) return null; // cancelled
        const code = FAILURES[error?.code] || error?.code === "cancelled" ? error.code : "failed";
        // What was written before it broke off may still hold complete cards.
        if (!["cancelled", "refused"].includes(code) && error.text && usable(error.text)) reply = error.text;
        else if (code !== "cancelled") fail(kind, code, card);
      }
      if (job !== mine) return null; // cancelled meanwhile
      job = null;
      changed();
      return reply;
    }
    function fail(kind, code, card = null) {
      const [title, text] = FAILURES[code]();
      failure = { kind, title, text, card: card?.key ?? null };
    }
    function cancel() {
      if (!job) return;
      const { controller, card } = job;
      job = null;
      controller.abort();
      if (card) redrawCard(card);
      changed();
    }
    const progressText = () => (job.written ? `${job.written} so far` : "This can take a minute or two.");
    const failureNote = (...kinds) => failure && kinds.includes(failure.kind) && h("div", { class: "note error", role: "alert" }, h("p", null, h("strong", null, failure.title), " ", failure.text));

    /* ---------- an empty form (UI-1, UI-2) ---------- */

    // What was typed, chosen and set on the form. The source tab stays, and so do the
    // cards under review: they keep their own copy of what was asked.
    function emptyForm() {
      reading?.controller.abort();
      reading = null;
      Object.assign(draft, blank());
      file = null;
      fileProblem = null;
      if (failure?.kind === "cards") failure = null;
      cleared++;
    }

    // Asks first only if there is text or a document to lose.
    function clearInputs() {
      const run = () => {
        emptyForm();
        redraw();
        focusOn(draft.source === "document" ? "file" : draft.source);
      };
      if (![draft.topic, draft.notes, draft.focus].some((text) => text.trim()) && !file) return run();
      dialog.open({
        title: "Clear the inputs?",
        body: h("p", null, "The topic, notes, document and focus are emptied and the options reset.",
          review?.cards.length ? ` The ${plural(review.cards.length, "card")} waiting for review ${review.cards.length === 1 ? "stays" : "stay"}.` : ""),
        submit: { label: "Clear inputs", danger: true, run() { dialog.close(); run(); return null; } },
      });
    }

    // Once the cards are in a deck, Generate opens empty again (UI-1). A review that
    // isn't in a deck yet is not finished, and nothing of it is touched.
    function leave() {
      if (view !== "done") return;
      view = "form";
      added = null;
      emptyForm();
    }

    /* ---------- the study guide ---------- */

    async function readFile(chosen) {
      if (!chosen) return;
      reading?.controller.abort();
      const mine = { name: chosen.name, controller: new AbortController(), text: "Reading…" };
      reading = mine;
      fileProblem = null;
      changed();
      try {
        const found = await extract(chosen, {
          readPdf: F.pdf.readPdf, signal: mine.controller.signal,
          onProgress({ page, pages }) {
            mine.text = `Reading page ${page} of ${pages}…`;
            if (reading === mine) fill("reading", mine.text);
          },
        });
        if (reading !== mine) return;
        file = {
          id: ++ids, name: mine.name, parts: G.splitMaterial(found.text), part: 0,
          about: [found.pages && plural(found.pages, "page"), `${number(G.length(found.text))} characters of text`].filter(Boolean).join(" · "),
          warnings: [
            found.without > 0 && `${found.without} of ${plural(found.pages, "page")} ${found.without === 1 ? "holds" : "hold"} no text. Pictures and scanned pages aren't read.`,
            found.cut && "The document is very long. Only its first part was read.",
          ].filter(Boolean),
        };
      } catch (error) {
        if (reading !== mine) return;
        fileProblem = { name: mine.name, text: error?.code ? error.message : "This file couldn't be read." };
      }
      reading = null;
      changed();
    }
    function stopReading() {
      reading?.controller.abort();
      reading = null;
      changed();
    }

    const picker = (label, kind) => h("label", { class: `btn pick ${kind}` }, label,
      h("input", {
        type: "file", accept: ACCEPT, "data-key": "file", disabled: !!job,
        onchange(event) {
          const [chosen] = event.target.files;
          event.target.value = ""; // the page keeps no hold on the file
          readFile(chosen);
        },
      }));

    function documentFields() {
      const drop = {
        ondragover: (event) => event.preventDefault(),
        ondrop(event) {
          event.preventDefault();
          if (!job) readFile(event.dataTransfer.files[0]);
        },
      };
      const privacy = h("p", { class: "small muted" }, `The file is read on this device and not kept. Its text goes to ${ai().name} when you generate.`);
      const wrong = fileProblem && h("div", { class: "note error", role: "alert" }, h("p", null, h("strong", { dir: "auto" }, fileProblem.name), " ", fileProblem.text));
      if (reading) {
        return h("div", { class: "drop", ...drop }, h("p", { dir: "auto" }, h("strong", null, reading.name)), h("p", { role: "status", "data-place": "reading" }, reading.text),
          button("Cancel", "stop-reading", stopReading));
      }
      if (!file) {
        return [wrong, h("div", { class: "drop", ...drop },
          h("p", null, h("strong", null, "Choose a study guide")), h("p", { class: "muted" }, "PDF, Word (.docx) or plain text (.txt), up to 25 MB. Scanned pages and pictures can't be read."),
          picker("Choose a file", "")), privacy];
      }
      const text = h("textarea", {
        class: "material", "data-key": "document-text", dir: "auto", disabled: !!job, value: file.parts[file.part],
        oninput: (event) => { file.parts[file.part] = event.target.value; count(); },
      });
      return [wrong,
        h("div", { class: "file", ...drop },
          h("div", null, h("p", { dir: "auto" }, h("strong", null, file.name)), h("p", { class: "small muted" }, file.about)),
          h("div", { class: "row" }, picker("Choose another", "quiet"), button("Remove", "remove-file", () => { file = null; changed(); }, "quiet"))),
        file.warnings.map((warning) => note("warn", null, warning)),
        file.parts.length > 1 && h("label", { class: "field" }, h("span", null, "Part of the document"),
          h("select", { "data-key": "part", "aria-label": "Part of the document", disabled: !!job, onchange: (event) => { file.part = Number(event.target.value); changed(); } },
            file.parts.map((part, i) => h("option", { value: i, selected: i === file.part }, `Part ${i + 1} of ${file.parts.length}: ${cutTo(part.replace(/\s+/g, " "), 40)}…`))),
          h("span", { class: "small muted" }, `Up to ${number(G.TEXT.material)} characters fit one request, so a long document is used part by part.`)),
        h("label", { class: "field" }, h("span", null, "Text found in the document"), text),
        counter(), h("p", { class: "small muted" }, "Check that it looks right, and delete what you don't need."), privacy];
    }

    /* ---------- the form ---------- */

    const material = () => (draft.source === "notes" ? draft.notes : draft.source === "document" ? file?.parts[file.part] || "" : null);
    const request = () => ({
      ...(draft.source === "topic" ? { topic: draft.topic.trim() } : { material: material().trim() }),
      count: draft.count, difficulty: draft.difficulty, detail: draft.detail, focus: draft.focus.trim(),
    });
    const counterText = () => {
      const [text, max] = draft.source === "topic" ? [draft.topic, G.TEXT.topic] : [material(), G.TEXT.material];
      const n = G.length(text);
      return n > max ? `${number(n)} characters. Shorten to ${number(max)} or fewer to generate.` : `${number(n)} of ${number(max)} characters`;
    };
    const counter = () => h("p", { class: "small muted", "data-place": "counter" }, counterText());
    const count = () => fill("counter", counterText());

    const segmented = (label, name, values, current, onchange) => h("fieldset", { class: "segmented" }, h("legend", { class: "sr" }, label),
      values.map(([value, text]) => h("label", null, h("input", { type: "radio", name, value, checked: value === current, disabled: !!job, "data-key": `${name}-${value}`, onchange: () => onchange(value) }), h("span", null, text))));
    const same = (list) => list.map((value) => [value, value]);

    function sourceFields() {
      if (draft.source === "document") return documentFields();
      const topic = draft.source === "topic";
      return [
        h("label", { class: "field" }, h("span", null, topic ? "Topic" : "Notes or study material"),
          h("textarea", {
            class: topic ? null : "material", rows: topic ? 3 : null, "data-key": draft.source, dir: "auto", disabled: !!job, value: draft[draft.source],
            placeholder: topic ? "For example: cell biology for a first-year exam" : "Paste notes, a chapter or an article",
            oninput: (event) => { draft[draft.source] = event.target.value; count(); },
          })),
        counter()];
    }

    function drawForm() {
      const range = h("input", {
        type: "range", min: G.COUNT.min, max: G.COUNT.max, "data-key": "count", "aria-label": "Number of cards", disabled: !!job,
        oninput: (event) => { draft.count = Number(event.target.value); fill("count", String(draft.count)); },
      });
      range.value = draft.count;
      const sources = [["topic", "A topic"], ["notes", "My notes"], ...(app.platform().can("readFiles") ? [["document", "A document"]] : [])];
      return h("form", { class: "generate", novalidate: true, onsubmit: (event) => { event.preventDefault(); start(); } },
        h("div", { class: "panel box stack" },
          segmented("Make cards from", "source", sources, draft.source, (value) => { draft.source = value; failure = null; changed(); }),
          sourceFields(),
          h("div", { "data-place": "problem", role: "alert" }),
          failureNote("cards"),
          job?.kind === "cards" ? h("div", { class: "stack" },
            h("div", { role: "status" }, h("p", null, h("strong", null, `Writing ${draft.count} cards…`), " Your text stays here if you cancel.")),
            h("p", { class: "muted", "data-place": "written" }, progressText()), h("div", { class: "working" }, h("i")),
            h("div", { class: "row" }, button("Cancel", "cancel", cancel)))
            : [h("div", { class: "row spread" }, h("button", { type: "submit", class: "btn primary", "data-key": "start", disabled: !!job || !!reading }, "Generate flashcards"),
              h("button", { type: "button", class: "btn quiet", "data-key": "clear", disabled: !!job || !!reading, onclick: clearInputs }, "Clear inputs")),
              h("p", { class: "small muted" }, `Uses your ${ai().name} plan. You review the cards before any deck changes.`)]),
        h("div", { class: "panel box stack" }, h("h2", null, "Options"),
          h("div", { class: "field" }, h("span", { "aria-hidden": "true" }, "Number of cards"), h("div", { class: "row range" }, range, h("output", { "data-place": "count" }, String(draft.count)))),
          h("div", { class: "field" }, h("span", { "aria-hidden": "true" }, "Difficulty"), segmented("Difficulty", "difficulty", same(G.DIFFICULTIES), draft.difficulty, (value) => { draft.difficulty = value; })),
          h("div", { class: "field" }, h("span", { "aria-hidden": "true" }, "Answer detail"), segmented("Answer detail", "detail", same(G.DETAILS), draft.detail, (value) => { draft.detail = value; })),
          h("label", { class: "field" }, h("span", null, "Subtopic focus (optional)"),
            h("input", { type: "text", "data-key": "focus", dir: "auto", autocomplete: "off", disabled: !!job, value: draft.focus, placeholder: "For example: organelles", oninput: (event) => { draft.focus = event.target.value; } }))));
    }

    function start() {
      if (job || reading) return;
      const wanted = request();
      const problem = draft.source === "document" && !file ? "Choose a file first." : G.requestProblem(wanted);
      fill("problem", problem && h("p", { class: "note error" }, problem));
      if (problem) return;
      if (!review?.cards.length) return generate(wanted);
      dialog.open({
        title: "Replace the cards you haven't added?",
        body: h("p", null, `The ${plural(review.cards.length, "card")} from last time ${review.cards.length === 1 ? "isn't" : "aren't"} in a deck yet. New cards take their place once they are written.`),
        submit: { label: "Generate new cards", danger: true, run() { dialog.close(); generate(wanted); return null; } },
      });
    }

    async function generate(wanted) {
      const name = wanted.topic || (draft.source === "document" ? file.name.replace(/\.[^.]+$/, "") : wanted.focus) || "New deck";
      const reply = await ask("cards", G.cardsPrompt(wanted), { usable: (text) => G.readCards(text).length > 0 });
      if (reply === null) return;
      const cards = G.readCards(reply, wanted.count);
      if (!cards.length) {
        fail("cards", typeof reply === "string" ? "unreadable" : "none");
        return changed();
      }
      review = { id: ++ids, request: wanted, asked: wanted.count, got: cards.length, cards: cards.map(newDraft), name: cutTo(name.replace(/\s+/g, " "), LENGTHS.name), target: "", checked: null };
      if (!shownHere()) say("Your cards are ready to review in Generate.");
      return show("review");
    }

    /* ---------- the cards under review ---------- */

    // written: the text that the wrong answers, the confidence and the passage belong to.
    // stash: the wrong answers taken out after a change. previous: the card before it was
    // regenerated. findings: what the AI's check said about exactly this content.
    const newDraft = (card) => ({ key: `n${++ids}`, stash: null, previous: null, findings: null, open: false, ...content(card) });
    const content = ({ front, back, distractors, confidence, excerpt, unclear }) => ({
      front, back, options: distractors ? distractors.slice() : ["", "", ""], written: [front, back], confidence, excerpt, unclear,
    });
    const isEdited = (card) => card.front.trim() !== card.written[0] || card.back.trim() !== card.written[1];
    const optionsOf = (card) => { const texts = card.options.map((text) => text.trim()); return texts.some(Boolean) ? texts : null; };
    const stampOf = (card) => JSON.stringify([card.front.trim(), card.back.trim(), optionsOf(card)]);
    const findingsOf = (card) => (card.findings?.stamp === stampOf(card) ? card.findings.list : []);
    // Rule 3: such wrong answers stay out of multiple choice until the user settles it.
    const isDoubtful = (card) => findingsOf(card).some((finding) => finding.kind === "options") && !card.findings.kept;
    const viewed = (card) => ({
      front: card.front, back: card.back, distractors: optionsOf(card), excerpt: card.excerpt, unclear: isEdited(card) ? null : card.unclear,
    });
    const targetDeck = () => (review.target ? app.workspace()?.get(review.target) : null);
    const problemOf = (card) => cardProblem({ front: card.front.trim(), back: card.back.trim(), options: card.options.map((text) => text.trim()) });

    // What there is to say about each card, written into the page without touching the
    // fields, so that typing is not interrupted.
    function refresh() {
      if (!review || view !== "review") return;
      const all = hints(review.cards.map(viewed), { material: review.request.material ?? null, existing: targetDeck()?.cards || [] });
      review.cards.forEach((card, i) => {
        const problem = problemOf(card);
        const choice = choiceProblem({ back: card.back.trim(), distractors: optionsOf(card) });
        fill(`notes-${card.key}`,
          problem && h("p", { class: "note error small" }, problem.text),
          all[i].filter((hint) => hint.kind !== "source" || !isEdited(card)).map((hint) => h("p", { class: "note warn small" }, hint.text)),
          findingsOf(card).map((finding) => h("p", { class: "note warn small" }, `${ai().name} says: ${finding.reason}`)),
          isDoubtful(card) && h("div", { class: "note warn small" }, h("p", null, "Until you change or keep these wrong answers, the card is left out of multiple choice and added without them."),
            button("Keep the wrong answers", `keep-options-${card.key}`, () => { card.findings.kept = true; refresh(); }, "quiet")),
          !problem && !isDoubtful(card) && h("p", { class: `small ${choice ? "warn-text" : "good-text"}` }, !choice ? "Ready for multiple choice."
            : choice.same ? `“${choice.same[0]}” and “${choice.same[1]}” count as the same answer: left out of multiple choice.` : "No wrong answers: left out of multiple choice."));
        const stale = place(`stale-${card.key}`);
        if (stale) stale.hidden = !card.stash || card.options.some((text) => text.trim());
        fill(`confidence-${card.key}`, isEdited(card) ? "Changed by you" : card.confidence ? [`${ai().name}'s confidence: `, h("strong", null, card.confidence)] : `${ai().name} gave no confidence`);
        fill(`passage-${card.key}`, card.excerpt && !isEdited(card) && ["From your material: ", h("q", { dir: "auto" }, card.excerpt)]);
        for (const element of place(`card-${card.key}`)?.querySelectorAll("[data-n]") || []) element.textContent = element.dataset.n + (i + 1);
        for (const element of place(`card-${card.key}`)?.querySelectorAll("[data-n-label]") || []) element.setAttribute("aria-label", element.dataset.nLabel + (i + 1));
      });
    }

    // STU-05: a text change takes out the wrong answers written for the old text.
    function typed(card) {
      const filled = card.options.some((text) => text.trim());
      if (isEdited(card) && !card.stash && filled) {
        card.stash = card.options;
        card.options = ["", "", ""];
        showOptions(card);
      } else if (!isEdited(card) && card.stash && !filled) putBack(card);
      refresh();
    }
    function putBack(card) {
      card.options = card.stash;
      card.stash = null;
      showOptions(card);
      refresh();
    }
    const showOptions = (card) => card.options.forEach((text, i) => { const field = document.querySelector(`[data-key="option-${card.key}-${i}"]`); if (field) field.value = text; });

    // The card's number in a control's name. refresh() renews them after a removal.
    const numbered = (text) => h("span", { class: "sr", "data-n": text });

    function drawCard(card) {
      const busy = job?.card === card;
      const field = (side, label) => h("label", { class: "field" }, h("span", null, label, numbered(" ")),
        h("textarea", { "data-key": `${side}-${card.key}`, dir: "auto", rows: Math.min(8, Math.max(2, Math.ceil(card[side].length / 38))), disabled: busy, value: card[side], oninput: (event) => { card[side] = event.target.value; typed(card); } }));
      const action = (label, key, onclick, kind = "quiet") => h("button", { type: "button", class: `btn ${kind}`, "data-key": `${key}-${card.key}`, onclick }, label, numbered(" card "));
      return h("li", { class: "draft", "data-place": `card-${card.key}` },
        h("span", { class: "draft-number", "data-n": "" }),
        h("div", { class: "stack tight" },
          h("div", { class: "sides" }, field("front", "Question"), field("back", "Answer")),
          h("details", { open: card.open, ontoggle: (event) => { card.open = event.target.open; } }, h("summary", { "data-key": `options-${card.key}` }, "Wrong answers", numbered(" of card ")),
            h("div", { class: "option-fields" }, card.options.map((text, n) => h("textarea", {
              "data-key": `option-${card.key}-${n}`, "data-n-label": `Wrong answer ${n + 1} of card `, placeholder: `Wrong answer ${n + 1}`, rows: 2, dir: "auto", disabled: busy, value: text,
              oninput: (event) => { card.options[n] = event.target.value; refresh(); },
            })))),
          h("div", { class: "note small", role: "status", "data-place": `stale-${card.key}`, hidden: true },
            h("p", null, "The question or answer changed, so the wrong answers written for the old text were taken out."),
            action("Put them back to review", "put-back", () => { card.open = true; putBack(card); const box = place(`card-${card.key}`).querySelector("details"); box.open = true; }, "")),
          h("div", { class: "stack tight", "data-place": `notes-${card.key}` }),
          h("p", { class: "small muted", "data-place": `passage-${card.key}` }),
          failure?.card === card.key && failureNote("card"),
          busy ? h("div", { class: "row spread" }, h("p", { role: "status" }, h("strong", null, "Rewriting this card…")), action("Cancel", "cancel", cancel, ""))
            : h("div", { class: "row spread" }, h("p", { class: "small muted", "data-place": `confidence-${card.key}` }),
              h("div", { class: "row" },
                card.previous && action("Restore original", "restore", () => restore(card)),
                card.previous && action("Keep new", "keep", () => { card.previous = null; redrawCard(card, "again"); }),
                action("Regenerate", "again", () => regenerate(card)),
                action("Remove", "remove", () => remove(card), "quiet danger")))));
    }

    // Draws one card again. focus: the control to go to, by the start of its key.
    function redrawCard(card, focus = null) {
      const old = place(`card-${card.key}`);
      if (!old) return;
      const had = old.contains(document.activeElement);
      old.replaceWith(drawCard(card));
      refresh();
      if (had || focus) focusOn(`${focus || "again"}-${card.key}`);
    }

    function restore(card) {
      Object.assign(card, card.previous, { previous: null, findings: null });
      redrawCard(card, "again");
    }

    function remove(card) {
      if (job?.card === card) cancel();
      const i = review.cards.indexOf(card);
      review.cards.splice(i, 1);
      place(`card-${card.key}`)?.remove();
      refresh();
      redraw(); // the counts
      const next = review.cards[Math.min(i, review.cards.length - 1)];
      focusOn(next ? `remove-${next.key}` : null);
      say("Card removed.");
    }

    const frontsBut = (card) => [...review.cards.filter((one) => one !== card).map((one) => one.front), ...(targetDeck()?.cards || []).map((one) => one.front)];
    const waiting = () => job && (say(`Wait until ${ai().name} is done, or cancel first.`), true);

    // DCK-03: the old card can be brought back until the new one is accepted.
    function regenerate(card) {
      if (waiting()) return;
      const reason = h("textarea", { rows: 3, dir: "auto" });
      dialog.open({
        title: "Regenerate this card?",
        body: [h("p", { class: "quote", dir: "auto" }, card.front), h("label", { class: "field" }, h("span", null, "What should change? (optional)"), reason),
          h("p", { class: "small muted" }, `Uses your ${ai().name} plan. You can go back to the present card.`)],
        focus: reason,
        submit: {
          label: "Regenerate",
          run() {
            const text = reason.value.trim();
            if (G.length(text) > G.TEXT.reason) return `That has ${G.length(text)} characters. Up to ${G.TEXT.reason} fit.`;
            dialog.close();
            rewrite(card, text);
            return null;
          },
        },
      });
    }
    async function rewrite(card, reason) {
      const mine = review;
      const asked = ask("card", G.regeneratePrompt(review.request, { ...viewed(card), front: card.front.trim(), back: card.back.trim() }, reason, frontsBut(card)), { card, usable: (text) => G.readCards(text).length > 0 });
      redrawCard(card, "cancel");
      const reply = await asked;
      if (review !== mine || !review.cards.includes(card)) return;
      const [found] = reply === null ? [] : G.readCards(reply, 1);
      if (reply !== null && !found) fail("card", "unreadable", card);
      if (found) {
        const { front, back, options, written, confidence, excerpt, unclear, stash } = card;
        card.previous ||= { front, back, options, written, confidence, excerpt, unclear, stash };
        Object.assign(card, content(found), { stash: null, findings: null });
        say("Card regenerated. Keep it, or restore the original.");
      }
      redrawCard(card);
    }

    async function writeMore() {
      if (waiting()) return;
      const mine = review;
      const missing = review.asked - review.got;
      const reply = await ask("more", G.cardsPrompt({ ...review.request, count: missing }, frontsBut(null)), { usable: (text) => G.readCards(text).length > 0 });
      if (reply === null || review !== mine) return;
      const cards = G.readCards(reply, missing).map(newDraft);
      if (!cards.length) fail("more", typeof reply === "string" ? "unreadable" : "none");
      review.cards.push(...cards);
      review.got += cards.length;
      for (const card of cards) place("cards")?.append(drawCard(card));
      refresh();
      if (cards.length) say(`${plural(cards.length, "more card")} written.`);
      changed();
    }

    // Rule 3, AIQ-01: an optional second request that looks at meaning.
    async function check() {
      if (waiting() || !review.cards.length) return;
      const mine = review;
      const asked = review.cards.map((card) => [card, stampOf(card)]);
      const reply = await ask("check", G.checkPrompt(review.cards.map(viewed)), { usable: () => false });
      if (reply === null || review !== mine) return;
      const problems = G.readCheck(reply, asked.length);
      if (!problems) {
        fail("check", "unreadable");
        return changed();
      }
      asked.forEach(([card, stamp], i) => { card.findings = { stamp, list: problems.filter((problem) => problem.index === i), kept: false }; });
      review.checked = new Set(problems.map((problem) => problem.index)).size;
      refresh();
      return changed();
    }

    /* ---------- into a deck ---------- */

    const decks = () => (app.state().access === "ready" ? library(app.workspace(), app.today()).own.map(({ deckId, name, count: cards }) => ({ deckId, name, cards })) : []);

    function add() {
      const trouble = (text) => { fill("save-problem", h("p", { class: "note error" }, text)); };
      fill("save-problem");
      if (waiting()) return;
      const wrong = review.cards.find(problemOf);
      if (wrong) {
        const problem = problemOf(wrong);
        trouble(`Card ${review.cards.indexOf(wrong) + 1}: ${problem.text}`);
        if (problem.field.startsWith("option")) place(`card-${wrong.key}`).querySelector("details").open = true;
        const field = problem.field.startsWith("option") ? `option-${wrong.key}-${problem.field.slice(7)}` : `${problem.field}-${wrong.key}`;
        document.querySelector(`[data-key="${field}"]`)?.focus();
        return;
      }
      const workspace = app.workspace();
      if (!workspace || app.state().access !== "ready") return trouble("Your workspace can't be reached right now. Your cards stay here; try again in a moment.");
      const cards = review.cards.map((card) => {
        const options = isDoubtful(card) ? null : optionsOf(card);
        const own = isEdited(card); // the AI's notes were about its own text
        return {
          id: workspace.newId(), front: card.front.trim(), back: card.back.trim(), ...(options ? { distractors: options } : {}),
          ...(!own && card.confidence ? { confidence: card.confidence } : {}),
          ...(!own && card.excerpt && review.request.material && F.quality.isInMaterial(card.excerpt, review.request.material) ? { excerpt: card.excerpt } : {}),
        };
      });
      const isNew = !review.target;
      const name = review.name.trim();
      if (isNew && nameProblem(name)) {
        trouble(nameProblem(name));
        document.querySelector("[data-key='deck-name']")?.focus();
        return;
      }
      const deckId = review.target || workspace.newId();
      const result = isNew ? workspace.createDeck({ deckId, name, cards }) : workspace.addCards(deckId, cards);
      if (!result.ok) return trouble(refusal(result));
      added = { deckId, count: cards.length, isNew };
      review = null;
      failure = null;
      return show("done");
    }

    function discard() {
      dialog.open({
        title: "Discard these cards?",
        body: h("p", null, `${plural(review.cards.length, "card")} will be removed. Your topic or material stays in Generate.`),
        submit: { label: "Discard cards", danger: true, run() { dialog.close(); if (job) cancel(); review = null; failure = null; show("form"); return null; } },
      });
    }

    function drawSave(list) {
      const isNew = !review.target;
      return h("form", { class: "panel box stack", novalidate: true, onsubmit: (event) => { event.preventDefault(); add(); } },
        h("h2", null, "Add to My Decks"),
        h("div", { class: "save-fields" },
          list.length > 0 && h("label", { class: "field" }, h("span", null, "Deck"),
            h("select", { "data-key": "target", "aria-label": "Deck", onchange: (event) => { review.target = event.target.value; refresh(); changed(); } },
              h("option", { value: "", selected: isNew }, "New deck"),
              list.map((deck) => h("option", { value: deck.deckId, selected: deck.deckId === review.target }, `${deck.name} (${plural(deck.cards, "card")})`)))),
          isNew && h("label", { class: "field" }, h("span", null, "Deck name"),
            h("input", { type: "text", "data-key": "deck-name", dir: "auto", autocomplete: "off", value: review.name, oninput: (event) => { review.name = event.target.value; } }))),
        h("div", { "data-place": "save-problem", role: "alert" }),
        h("div", { class: "row end" }, button("Discard", "discard", discard, "quiet danger"),
          h("button", { type: "submit", class: "btn primary", "data-key": "add" }, isNew ? "Create deck" : "Add to deck")));
    }

    /* ---------- pages ---------- */

    const title = "Generate";
    const intro = { key: "head", model: null, draw: () => head(title, "Turn a topic, your notes or a study guide into flashcards.") };

    // Why cards can't be generated here, as a page part, or null.
    function closed() {
      const { access } = app.state();
      const platform = app.platform();
      if (!platform) {
        return access === "loading" ? { key: "wait", model: access, draw: () => h("p", { role: "status", class: "muted" }, "Opening your workspace…") } : { key: "none", model: null, draw: () => null };
      }
      if (platform.can("ai") && access !== "visitor") return null;
      if (platform.capabilities.ai === "available" || platform.capabilities.ai === "unavailable") {
        return {
          key: "copy", model: null, draw: () => h("div", { class: "panel box stack narrow" }, h("h2", null, "Generating cards needs your own copy"),
            h("p", null, "This page can't use an AI for you. Your own copy is your private workspace, and generating there uses your own plan."),
            h("ol", null, h("li", null, "Open this app in your account and sign in."), h("li", null, "Make your own copy: select “Duplicate” on this app's page."), h("li", null, "Open your copy, and allow it to write cards when you are asked.")),
            h("div", { class: "row" }, link("Open the sample decks", "#decks", "primary"))),
        };
      }
      return { key: "page", model: null, draw: () => empty("Generating cards isn't available here", "This version of the app has no connection to an AI. You can add cards yourself in My Decks.", link("Open My Decks", "#decks", "primary")) };
    }

    function reviewPage() {
      const list = decks();
      // The chosen deck may be gone by now, perhaps deleted on another device.
      if (review.target && app.state().access === "ready" && !list.some((deck) => deck.deckId === review.target)) review.target = "";
      const busy = job?.kind || null;
      const { asked, got, cards, checked } = review;
      setTimeout(refresh); // once the parts are in the page
      return {
        title: "Review your cards",
        parts: [
          { key: "head", model: cards.length, draw: () => head("Review your cards", `${plural(cards.length, "card")}. Edit or remove any before you add them to a deck.`, button("Back to options", "back-to-form", () => show("form"))) },
          notice(app),
          {
            key: "tools", model: [asked, got, busy, checked, failure, cards.length > 0],
            draw: () => [
              note("", null, `These cards are only in this open page so far. ${ai().name} can be wrong: its confidence is its own view, not a fact check.`,
                cards.length > 0 && !BUSY.includes(busy) && busy !== "check" && button(`Check with ${ai().name}`, "check", check)),
              busy === "check" && note("", "Checking the cards…", "Looking for wrong answers that are also right, unclear questions and repeats.", button("Cancel", "cancel", cancel)),
              checked !== null && busy !== "check" && note(checked ? "warn" : "", null, checked ? `${ai().name} found something to look at in ${plural(checked, "card")}. It is marked there.` : `${ai().name}'s check found no problems. It can miss some.`),
              got < asked && note("warn", null, `You asked for ${asked} cards and got ${got}.`, busy === "more" ? button("Cancel", "cancel", cancel) : button(`Write ${asked - got} more`, "more", writeMore)),
              busy === "more" && h("p", { class: "muted small", role: "status" }, "Writing more cards…"),
              failureNote("more", "check"),
            ],
          },
          {
            key: "cards", model: [review.id, cards.length > 0],
            draw: () => (cards.length ? h("div", { class: "panel" }, h("ol", { class: "drafts", "data-place": "cards" }, cards.map(drawCard)))
              : empty("No cards left", "You removed every card.", button("Back to options", "restart", () => { review = null; show("form"); }, "primary"))),
          },
          { key: "save", model: [review.id, list, review.target, cards.length > 0], draw: () => cards.length > 0 && drawSave(list) },
        ],
      };
    }

    function page() {
      const why = closed();
      if (why) return { title, parts: [intro, notice(app), why] };
      if (view === "review" && !review) view = "form";
      if (view === "review") return reviewPage();
      if (view === "done") {
        const deck = app.workspace()?.get(added.deckId);
        const name = deck?.name || "";
        return {
          title,
          parts: [
            { key: "head", model: added, draw: () => head(added.isNew ? "Deck created" : "Cards added") },
            notice(app),
            {
              key: "done", model: [added, name], draw: () => h("div", { class: "panel box stack narrow" }, h("h2", { dir: "auto" }, name || "This deck isn't there any more"),
                name && h("p", null, `${plural(added.count, "card")} ${added.isNew ? "in a new deck" : "added"} in My Decks.`),
                h("div", { class: "row" }, name && button("Study now", "study-now", () => app.study.choose(added.deckId), "primary"), name && link("Open deck", `#deck-${added.deckId}`),
                  button("Generate more", "again", () => { added = null; show("form"); }, "quiet"))),
            },
          ],
        };
      }
      return {
        title,
        parts: [
          intro, notice(app),
          {
            key: "pending", model: review?.cards.length || 0,
            draw: () => review?.cards.length > 0 && h("div", { class: "resume" }, h("p", null, `${plural(review.cards.length, "card")} from last time ${review.cards.length === 1 ? "isn't" : "aren't"} in a deck yet.`), button("Continue review", "continue", () => show("review"), "primary")),
          },
          {
            key: "form", model: [cleared, draft.source, job?.kind || null, failure, file && [file.id, file.part], fileProblem, reading?.name || null],
            draw: drawForm,
          },
        ],
      };
    }

    return { page, leave };
  }

  F.generate = { createGenerate };
})(globalThis);
