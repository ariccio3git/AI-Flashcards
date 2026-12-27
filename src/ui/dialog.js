// The one dialog of the app. Built into the page, because a platform may block alert
// and confirm.
(function (root) {
  "use strict";

  const { h, icon } = root.Flashcards.dom;

  // element: a <dialog>. onClosed(key): called after closing with the data-key of the
  // control that opened it.
  function createDialog(element, onClosed) {
    let current = null;
    let opener = null;

    element.addEventListener("cancel", (event) => {
      event.preventDefault();
      requestClose();
    });
    element.addEventListener("close", () => {
      if (element.open) return; // reported late: another dialog is open by now
      current = null;
      element.replaceChildren();
      onClosed(opener);
    });

    // Closes, unless that would throw away what the user typed.
    function requestClose() {
      if (!current || !current.isDirty || !current.isDirty()) return close();
      current.leaving.hidden = false;
      current.leaving.querySelector("button").focus();
    }
    function close() { if (element.open) element.close(); }

    // Shows a dialog, in place of the one that is open. submit: { label, danger, run },
    // where run() returns a problem as text, or null when it is done with the dialog.
    // focus: the element to start on; otherwise Cancel, the safe choice.
    function open({ title, body, submit = null, cancel = "Cancel", focus = null, isDirty = null }) {
      if (!element.open) opener = document.activeElement?.closest("[data-key]")?.dataset.key || null;
      const error = h("p", { class: "note error", role: "alert", hidden: true });
      const cancelButton = h("button", { type: "button", class: "btn", onclick: requestClose }, cancel);
      const leaving = h("div", { class: "note warn", role: "alert", hidden: true },
        h("p", null, "Close without keeping what you typed?"),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn", onclick: () => { leaving.hidden = true; (focus || cancelButton).focus(); } }, "Keep editing"),
          h("button", { type: "button", class: "btn danger", onclick: close }, "Discard")));
      const form = h("form", {
        class: "stack", novalidate: true,
        onsubmit(event) {
          event.preventDefault();
          const problem = submit && submit.run();
          if (!problem) return;
          error.textContent = problem;
          error.hidden = false;
          error.scrollIntoView({ block: "nearest" });
        },
      },
      h("div", { class: "dialog-head" }, h("h2", { id: "dialog-title" }, title),
        h("button", { type: "button", class: "btn icon quiet", "aria-label": "Close", onclick: requestClose }, icon("close"))),
      body, error, leaving,
      h("div", { class: "row end" }, cancelButton,
        submit && h("button", { type: "submit", class: `btn ${submit.danger ? "danger" : "primary"}` }, submit.label)));
      current = { isDirty, leaving };
      element.replaceChildren(form);
      if (!element.open) element.showModal();
      element.scrollTop = 0;
      (focus || cancelButton).focus();
    }

    return { open, close, isOpen: () => element.open, isDirty: () => !!(current && current.isDirty && current.isDirty()) };
  }

  root.Flashcards.dialog = { createDialog };
})(globalThis);
