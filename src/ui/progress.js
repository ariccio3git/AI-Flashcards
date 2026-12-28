// The Progress page (PRG-02, PRG-05 to PRG-07). It only shows what progress-model.js
// works out. Design: docs/design.md "Pages and workflows".
(function (root) {
  "use strict";

  const { h, plural, shortDate } = root.Flashcards.dom;
  const { RANGES, progress } = root.Flashcards.progressModel;
  const { percent, modeName } = root.Flashcards.studyModel;
  const { button, empty, head, link, note, notice, meter, STATES } = root.Flashcards.pages.parts;

  const SPACE = "http://www.w3.org/2000/svg";
  const dayMonth = (date) => shortDate(date).replace(/ \d{4}$/, "");
  const span = ({ first, last }) => (first === last ? shortDate(last) : `${dayMonth(first)} – ${shortDate(last)}`);
  const panel = (title, sub, ...content) => h("section", { class: "panel box" },
    h("div", { class: "panel-head" }, h("h2", null, title), sub && h("span", { class: "muted small" }, sub)), content);
  const table = (headings, rows) => h("table", null,
    h("thead", null, h("tr", null, headings.map(([label, kind]) => h("th", { scope: "col", class: kind }, label)))),
    h("tbody", null, rows));

  /* ---------- the date range (PRG-07) ---------- */

  const ranges = (app) => h("fieldset", { class: "segmented range-choice" }, h("legend", { class: "sr" }, "Date range"),
    RANGES.map((days) => h("label", null,
      h("input", { type: "radio", name: "range", value: days, checked: app.range === days, "data-key": `range-${days}`, onchange: () => app.setRange(days) }),
      h("span", null, `${days} days`))));

  /* ---------- charts ---------- */

  // One plot. The whole plot is the target: the nearest mark answers a pointer, and the
  // arrow keys step through them, so that no mark has to be hit exactly.
  // points: { x (0 to 100), mark, text }.
  function plot(key, name, points, axis, drawing) {
    const tip = h("div", { class: "tip", role: "status" });
    const area = h("div", { class: "plot-area", tabindex: "0", role: "group", "data-key": `plot-${key}`, "aria-label": `${name}. Use the left and right arrow keys to read each figure.` }, drawing, tip);
    let chosen = null;
    function choose(index) {
      if (chosen !== null) points[chosen].mark.classList.remove("on");
      chosen = index;
      if (index === null) {
        tip.textContent = "";
        return;
      }
      const { x, mark, text } = points[index];
      mark.classList.add("on");
      tip.textContent = text;
      tip.style.left = `${x}%`;
      tip.style.transform = `translateX(-${x}%)`; // never past either end
    }
    const near = (event) => {
      const box = area.getBoundingClientRect();
      const x = ((event.clientX - box.left) / box.width) * 100;
      choose(points.reduce((best, point, i) => (Math.abs(point.x - x) < Math.abs(points[best].x - x) ? i : best), 0));
    };
    area.addEventListener("pointermove", near);
    area.addEventListener("pointerdown", near);
    // A finger leaves as soon as it lifts, so only a mouse that leaves puts the figure away.
    area.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse") choose(null); });
    area.addEventListener("focus", () => { if (chosen === null) choose(points.length - 1); });
    area.addEventListener("blur", () => choose(null));
    area.addEventListener("keydown", (event) => {
      const last = points.length - 1;
      const to = { ArrowLeft: chosen === null ? last : Math.max(0, chosen - 1), ArrowRight: chosen === null ? 0 : Math.min(last, chosen + 1), Home: 0, End: last, Escape: null }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      choose(to);
    });
    return h("div", { class: "plot" }, h("div", { class: "axis-y", "aria-hidden": "true" }, axis.y.map((label) => h("span", null, label))), area,
      h("div", { class: "axis-x", "aria-hidden": "true" }, axis.x.map((label) => h("span", null, label))));
  }

  const dates = ({ buckets }) => [buckets[0].first, buckets[Math.floor(buckets.length / 2)].last, buckets.at(-1).last].map(dayMonth);
  const place = (i, count) => ((i + 0.5) / count) * 100;

  function reviewed(data) {
    const top = Math.max(4, Math.ceil(Math.max(...data.buckets.map((b) => b.answered)) / 4) * 4);
    const points = data.buckets.map((b, i) => {
      const bar = h("i");
      bar.style.height = `${(b.answered / top) * 100}%`;
      return { x: place(i, data.buckets.length), mark: h("div", { class: "column" }, b.answered > 0 && bar), text: `${span(b)}: ${plural(b.answered, "card")} reviewed` };
    });
    return plot("reviewed", `Cards reviewed per ${data.weekly ? "week" : "day"}`, points, { y: [top, top / 2, 0].map(String), x: dates(data) },
      h("div", { class: "columns", "aria-hidden": "true" }, points.map((point) => point.mark)));
  }

  // Only periods with an assessment have a recall, so only they have a point.
  function recalled(data) {
    const points = data.buckets.flatMap((b, i) => {
      if (!b.answered) return [];
      const x = place(i, data.buckets.length);
      const y = 100 - (b.correct / b.answered) * 100;
      const mark = h("span", { class: "dot" });
      mark.style.left = `${x}%`;
      mark.style.top = `${y}%`;
      return [{ x, y, mark, text: `${span(b)}: ${percent(b.correct, b.answered)} recall (${b.correct} of ${b.answered})` }];
    });
    const svg = document.createElementNS(SPACE, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    const line = document.createElementNS(SPACE, "polyline");
    line.setAttribute("points", points.map((p) => `${p.x},${p.y}`).join(" "));
    svg.append(line);
    return plot("recall", `Successful recall per ${data.weekly ? "week" : "study day"}`, points, { y: ["100%", "50%", "0%"], x: dates(data) },
      h("div", { class: "lines", "aria-hidden": "true" }, svg, points.map((point) => point.mark)));
  }

  const figures = (data) => h("details", { class: "reveal figures" }, h("summary", { "data-key": "figures" }, "Show the chart figures as a table"),
    h("div", { class: "table-wrap" }, table([[data.weekly ? "Week" : "Day"], ["Cards reviewed", "num"], ["Recall", "num"]],
      data.buckets.map((b) => h("tr", null, h("td", null, span(b)), h("td", { class: "num" }, String(b.answered)), h("td", { class: "num" }, percent(b.correct, b.answered)))))));

  /* ---------- the parts ---------- */

  function tiles({ period, range, now }) {
    const when = `Last ${range} days`;
    const tile = (label, value, about) => h("div", { class: "panel tile" }, h("dt", null, label), h("dd", null, String(value), h("small", null, about)));
    return h("dl", { class: "tiles" },
      tile("Study sessions", period.sessions, when),
      tile("Cards reviewed", period.answered, when),
      tile("Successful recall", percent(period.correct, period.answered), period.answered ? `${period.correct} of ${period.answered} · ${when.toLowerCase()}` : when),
      tile("Cards mastered", now ? now.mastered : "–", now ? `of ${now.total} · as of today` : "Can't be read"));
  }

  const named = (names) => names.map((name) => (name ? `“${name}”` : "a deck without a readable name")).join(", ");
  const gaps = (left) => [
    left.progress.length > 0 && `Learning progress of ${named(left.progress)} can't be read, so it is left out of the mastery and due counts.`,
    left.decks.length > 0 && `Cards of ${named(left.decks)} can't be read, so they are left out of the mastery and due counts.`,
    left.cards > 0 && `${plural(left.cards, "card")} with unreadable progress ${left.cards === 1 ? "is" : "are"} left out of the mastery and due counts.`,
    left.partial.length > 0 && `Some saved data of ${named(left.partial)} can't be read, so figures may be incomplete.`,
    left.newer && "A newer version of the app has saved data here, so figures may be incomplete.",
  ].filter(Boolean);

  const share = (part, total) => (total ? ` (${Math.round((part / total) * 100)}%)` : "");
  function mastery({ now, any }) {
    return panel("Card mastery", any ? "As of today, not affected by date range" : "As of today",
      !now ? h("p", { class: "muted" }, "Not available: the saved data can't all be read.")
        : !now.total ? h("p", { class: "muted" }, "No cards in your decks now.")
          : h("div", { class: "stack" },
            h("div", { class: "tall" }, meter(now)),
            h("ul", { class: "legend" }, STATES.map(([key, label]) => h("li", null, h("i", { class: `key ${key}`, "aria-hidden": "true" }), `${label} `, h("b", null, String(now[key])), share(now[key], now.total)))),
            h("p", null, h("strong", null, `${plural(now.due, "card")} due today.`), now.due > 0 && [" ", h("a", { href: "#study", "data-key": "study-now" }, "Study now")])));
  }

  function byDeck({ decks, range, incomplete }) {
    return panel("By deck", `Mastery today · recall for last ${range} days`, decks.length
      ? h("ul", { class: "deck-bars" }, decks.map((deck) => {
        const bar = h("i");
        bar.style.width = deck.answered ? `${(deck.correct / deck.answered) * 100}%` : "0";
        return h("li", { class: "stack tight" },
          h("div", { class: "row spread" }, h("a", { href: `#deck-${deck.deckId}`, dir: "auto", "data-key": `deck-${deck.deckId}` }, deck.name),
            h("span", { class: "small muted" }, deck.unreadable ? "Mastery and due: not available" : `${deck.mastered} of ${deck.total} mastered · ${deck.due} due`)),
          deck.total > 0 && meter(deck),
          h("p", { class: "small" }, `Recall, last ${range} days: `, h("b", null, percent(deck.correct, deck.answered)), deck.answered > 0 && ` (${deck.correct} of ${deck.answered})`),
          h("div", { class: "recall-bar", "aria-hidden": "true" }, bar));
      }))
      : h("p", { class: "muted" }, incomplete ? "Not available: the saved data can't all be read." : "No decks to show."));
  }

  function deckCell(row) {
    const name = row.deck || (row.deleted ? "Deleted deck" : "Deck without a readable name");
    return h("td", null,
      row.deleted ? h("span", { dir: "auto" }, row.deck ? `${name} (deleted)` : name) : h("a", { href: `#deck-${row.deckId}`, dir: "auto" }, name),
      h("span", { class: "narrow-only small muted" }, modeName(row.mode)),
      row.summary && h("span", { class: "block small muted" }, `Summary of ${plural(row.sessions, "session")}`));
  }

  function past({ history, period, range }, app) {
    const list = h("details", { class: "reveal", open: app.historyOpen ?? period.sessions <= 8, ontoggle: (event) => { app.historyOpen = event.target.open; } },
      h("summary", { "data-key": "history" }, plural(period.sessions, "session")),
      h("div", { class: "table-wrap" }, table([["Date"], ["Deck"], ["Mode", "wide-only"], ["Cards", "num"], ["Recall", "num"]],
        history.map((row) => h("tr", null, h("td", null, dayMonth(row.date), h("span", { class: "wide-only" }, ` ${row.date.slice(0, 4)}`)), deckCell(row), h("td", { class: "wide-only" }, modeName(row.mode)),
          h("td", { class: "num" }, String(row.answered)), h("td", { class: "num" }, percent(row.correct, row.answered)))))));
    return panel("Study history", `Last ${range} days`, history.length ? list : h("p", { class: "muted" }, "No sessions in this period."));
  }

  /* ---------- the page ---------- */

  // What stands there instead of figures, or null.
  function instead(app, access, data) {
    if (access === "visitor") return empty("Progress is kept in your own copy", "As a visitor you can study sample decks, but nothing is recorded.", link("Study a sample deck", "#decks", "primary"));
    if (access === "unreachable") return empty("Your progress can't be loaded", "This doesn't mean that it is gone. Try again when your workspace can be reached.", button("Try again", "retry-progress", app.reopen));
    if (access === "loading") {
      return h("div", { role: "status" }, h("p", { class: "sr" }, "Loading your progress"),
        h("div", { class: "deck-grid", "aria-hidden": "true" }, h("div", { class: "skeleton" }), h("div", { class: "skeleton" })));
    }
    if (data.any) return null;
    const next = data.decks.length ? link("Start studying", "#study", "primary")
      : !data.hasDecks && access === "ready" && app.platform().can("ai") ? link("Generate your first deck", "#generate", "primary") : link("Open My Decks", "#decks", "primary");
    // Only data that was read completely shows that there is no study.
    return data.incomplete
      ? empty("No study history to show", "Some saved data can't be read, so past sessions may be missing.", next)
      : empty("No study sessions yet", "Rate some cards in one of your own decks and your activity and recall appear here.", next);
  }

  function progressPage(app) {
    const { access } = app.state();
    const known = ["ready", "read_only", "revoked"].includes(access);
    const data = known ? progress(app.workspace(), app.today(), app.range) : null;
    const full = !!data && data.any;
    // Current counts stand without any study, as soon as there is a deck of one's own.
    const current = !!data && (full || data.hasDecks);
    const notes = data ? gaps(data.left) : [];
    const part = (key, model, draw) => ({ key, model, draw: () => (model === null ? null : draw()) });

    return {
      title: "Progress",
      parts: [
        { key: "head", model: full, draw: () => head("Progress", null, full && ranges(app)) },
        known || access === "loading" ? notice(app) : { key: "notice", model: null, draw: () => null },
        part("gaps", notes.length ? notes : null, () => notes.map((text) => note("warn", "", text))),
        part("state", full ? null : [access, data && [data.decks.length > 0, data.hasDecks, data.incomplete]], () => instead(app, access, data)),
        part("tiles", full ? [data.period, data.range, data.now] : null, () => tiles(data)),
        part("charts", full ? [data.buckets, data.range] : null, () => (data.period.answered
          ? [h("div", { class: "duo" },
            panel("Cards reviewed", data.weekly ? "Per week" : "Per day", reviewed(data)),
            panel("Successful recall", data.weekly ? "Per week" : "Per study day", recalled(data))), figures(data)]
          : h("div", { class: "duo" },
            panel("Cards reviewed", null, h("p", { class: "muted" }, "No sessions in this period.")),
            panel("Successful recall", null, h("p", { class: "muted" }, "No sessions in this period."))))),
        part("mastery", current ? [data.any, data.now, data.decks, data.range, data.incomplete] : null, () => h("div", { class: "duo" }, mastery(data), byDeck(data))),
        part("history", full ? [data.history, data.range] : null, () => past(data, app)),
      ],
    };
  }

  root.Flashcards.progressPage = progressPage;
})(globalThis);
