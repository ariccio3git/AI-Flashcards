// Builds page elements. Text is always set as text, never as HTML, so card content
// cannot become markup.
(function (root) {
  "use strict";

  // h("button", { class: "btn", onclick: f, "data-key": "x" }, "Text", [more, null])
  // Properties that are null, undefined or false are left out.
  function h(tag, props, ...children) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
      else if (name === "value") element.value = value;
      else element.setAttribute(name, value === true ? "" : value);
    }
    element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
    return element;
  }

  const ICONS = {
    more: "M5 12h.01M12 12h.01M19 12h.01",
    close: "M6 6l12 12M18 6L6 18",
    back: "M15 5l-7 7 7 7",
  };
  function icon(name) {
    const space = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(space, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add(name);
    const path = document.createElementNS(space, "path");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
  }

  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  // A stored calendar date, which has no time zone.
  const shortDate = (date) => new Date(`${date}T12:00:00Z`)
    .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  (root.Flashcards = root.Flashcards || {}).dom = { h, icon, plural, shortDate };
})(globalThis);
