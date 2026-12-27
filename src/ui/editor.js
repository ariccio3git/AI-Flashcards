// Adding and editing one card by hand (DCK-02). Rules: docs/learning-model.md "Card and
// deck lifecycle"; the workspace applies them.
(function (root) {
  "use strict";

  const { h } = root.Flashcards.dom;
  const { cardProblem, refusal } = root.Flashcards.model;
  const { editNeedsKind } = root.Flashcards.cards;

  // cardId: null for a new card. done(text): announces the change that was made.
  function openEditor({ workspace, dialog, deckId, cardId = null, done }) {
    const find = () => (cardId ? workspace.get(deckId)?.cards.find((card) => card.id === cardId) : null);
    const card = find();
    if (cardId && !card) return done(refusal({ code: "unknown_card" }));

    const original = { front: card?.front || "", back: card?.back || "", options: card?.distractors?.slice() || ["", "", ""] };
    // stash: the wrong answers written for the text before it was changed.
    show({ ...original, options: original.options.slice(), stash: null, version: card?.version });

    function show(draft) {
      const area = (key, label, value, rows) => h("textarea", { "data-field": key, "aria-label": label, rows, dir: "auto", value });
      const front = area("front", "Question", draft.front, 3);
      const back = area("back", "Answer", draft.back, 3);
      const options = draft.options.map((text, i) => area(`option-${i}`, `Wrong answer ${i + 1}`, text, 2));
      options.forEach((field, i) => field.setAttribute("placeholder", `Wrong answer ${i + 1}`));
      const fields = [front, back, ...options];

      const optionTexts = () => options.map((field) => field.value.trim());
      const read = () => ({ front: front.value.trim(), back: back.value.trim(), options: optionTexts() });
      const fill = (texts) => options.forEach((field, i) => { field.value = texts[i]; });
      const changed = () => { const now = read(); return now.front !== original.front || now.back !== original.back; };

      const restore = h("div", { class: "note", role: "status", hidden: true },
        h("p", null, "The question or answer changed, so the wrong answers written for the old text were taken out."),
        h("button", { type: "button", class: "btn", onclick: () => { fill(draft.stash); restore.hidden = true; options[0].focus(); } }, "Put them back to review"));
      const update = () => { restore.hidden = !draft.stash || optionTexts().some(Boolean); };

      // STU-05: a text change invalidates the wrong answers. What the user then puts
      // back or types counts as checked against the new text.
      const textInput = () => {
        if (changed() && !draft.stash && original.options.some(Boolean) && optionTexts().some(Boolean)) {
          draft.stash = options.map((field) => field.value);
          fill(["", "", ""]);
        } else if (!changed() && draft.stash && !optionTexts().some(Boolean)) {
          fill(draft.stash);
          draft.stash = null;
        }
        update();
      };
      front.addEventListener("input", textInput);
      back.addEventListener("input", textInput);
      options.forEach((field) => field.addEventListener("input", update));

      dialog.open({
        title: cardId ? "Edit card" : "Add card",
        body: [
          h("label", { class: "field" }, h("span", null, "Question"), front),
          h("label", { class: "field" }, h("span", null, "Answer"), back),
          h("fieldset", { class: "options" }, h("legend", null, "Wrong answers for multiple choice (optional)"),
            h("p", { class: "small muted" }, "Enter three plausible wrong answers, or none. Without them the card is left out of multiple choice."),
            restore, options),
        ],
        focus: front,
        isDirty: () => {
          const now = read();
          return now.front !== original.front || now.back !== original.back || now.options.some((text, i) => text !== original.options[i]);
        },
        submit: { label: cardId ? "Save changes" : "Add card", run },
      });
      update();

      function run() {
        const values = read();
        const problem = cardProblem(values);
        if (problem) {
          fields.find((field) => field.dataset.field === problem.field).focus();
          return problem.text;
        }
        const distractors = values.options.some(Boolean) ? values.options : null;
        if (!cardId) {
          return finish(workspace.addCard(deckId, { id: workspace.newId(), front: values.front, back: values.back, ...(distractors ? { distractors } : {}) }), "Card added.");
        }
        const now = find();
        if (!now) return refusal({ code: "unknown_card" });
        if (now.version !== draft.version) {
          draft.version = now.version;
          return "This card was changed on another device while you were editing. Close this to see the new version, or save again to replace it with yours.";
        }
        const changes = { front: values.front, back: values.back, distractors, distractorsReviewed: true };
        if (editNeedsKind(now, now.state, changes)) {
          askKind(changes, { ...draft, front: front.value, back: back.value, options: options.map((field) => field.value) });
          return null;
        }
        return finish(workspace.editCard(deckId, cardId, changes), "Card changed.");
      }
    }

    // Only the user can tell a typo from a new meaning.
    function askKind(changes, draft) {
      const choice = (value, label, text) => h("label", { class: "choice" },
        h("input", { type: "radio", name: "kind", value }), h("span", null, h("strong", null, label), h("span", { class: "small muted" }, text)));
      const choices = h("fieldset", { class: "choices" }, h("legend", null, "This card has learning progress."),
        choice("cosmetic", "Small correction", "The meaning is the same. Progress is kept."),
        choice("substantive", "The meaning changed", "The card starts again as new. Past sessions stay in Progress."));
      dialog.open({
        title: "What kind of change is this?",
        body: [choices, h("button", { type: "button", class: "btn quiet start", onclick: () => show(draft) }, "Back to editing")],
        focus: choices.querySelector("input"),
        isDirty: () => true,
        submit: {
          label: "Save changes",
          run() {
            const kind = choices.querySelector("input:checked")?.value;
            if (!kind) return "Choose one of the two.";
            if (find()?.version !== draft.version) {
              show(draft);
              return null; // the editor explains it at the next attempt
            }
            return finish(workspace.editCard(deckId, cardId, changes, kind),
              kind === "cosmetic" ? "Card changed. Its progress was kept." : "Card changed. It starts again as new.");
          },
        },
      });
    }

    function finish(result, text) {
      if (!result.ok) return refusal(result);
      dialog.close();
      done(text);
      return null;
    }
  }

  root.Flashcards.editor = { openEditor };
})(globalThis);
