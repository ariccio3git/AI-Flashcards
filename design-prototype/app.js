// DESIGN PROTOTYPE - simulated interactions over mock data (data.js).
// No Claude calls, no storage of content, no network. Throwaway code.
(function () {
  "use strict";

  const M = window.Mock;
  const $ = (id) => document.getElementById(id);
  const main = $("main");
  const dialog = $("dialog");

  const MODES = { classic: "Classic", reverse: "Reverse", choice: "Multiple choice" };
  const RATINGS = [["again", "Again"], ["hard", "Hard"], ["good", "Good"], ["easy", "Easy"]];
  const STATES = [["mastered", "Mastered"], ["learning", "Learning"], ["new", "New"]];
  const MATERIAL_LIMIT = 20000;
  const PROBLEMS = {
    none: "Not in multiple choice: no wrong answers yet.",
    incomplete: "Enter all three wrong answers, or leave all three empty.",
    duplicate: "Each wrong answer must differ from the others and from the answer.",
  };

  let persona, decks, samples, sessions, draft, gen, study, search, sort, range, timer;
  // simulated storage: nothing is ever written anywhere
  let workspace, saveState, unsaved, messages, saveTimer, slowTimer, stash, imported, editing, pendingImport, sequence = 0;

  function reset(who) {
    persona = who;
    decks = who === "returning" ? M.ownDecks() : [];
    samples = M.sampleDecks();
    sessions = who === "returning" ? M.history() : [];
    draft = { source: "topic", text: "", count: 10, difficulty: "Intermediate", focus: "", detail: "Short" };
    gen = { status: "idle", cards: [], name: "" };
    study = null;
    search = "";
    sort = "recent";
    range = 30;
    workspace = "ready";
    saveState = "idle";
    unsaved = 0;
    messages = [];
    stash = null;
    imported = new Set();
    editing = null;
    clearTimeout(timer);
    clearTimeout(saveTimer);
    clearTimeout(slowTimer);
  }

  /* ---------- helpers ---------- */
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const pct = (v) => (v === null ? "–" : Math.round(v * 100) + "%");
  const shortDate = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const newId = (prefix) => `${prefix}-${++sequence}-${Date.now().toString(36)}`;
  const allDecks = () => decks.concat(samples);
  const findDeck = (id) => allDecks().find((d) => d.id === id);
  const count = (d, state) => d.cards.filter((c) => c.state === state).length;
  const dueCount = (d) => (d.progressMissing ? 0 : d.cards.filter(M.isDue).length);
  const nextDue = (d) => d.cards.filter((c) => c.state !== "new").map((c) => c.dueDate).sort()[0] || null;
  const dueText = (c) => (c.state === "new" ? "Not studied yet" : M.isDue(c) ? "Due today" : "Due " + shortDate(c.dueDate));
  const lastStudied = (d) => sessions.filter((s) => s.deckId === d.id).map((s) => s.date).sort().pop() || null;
  const eligible = (cards) => cards.filter(M.validChoices);
  const ellipsisIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3" stroke-linecap="round"/></svg>';
  const closeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function toast(message) {
    $("toast").textContent = message;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { $("toast").textContent = ""; }, 3500);
  }
  const head = (title, sub, actions = "") =>
    `<div class="page-head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div><div class="row">${actions}</div></div>`;
  const empty = (title, text, actions) => `<div class="empty"><h2>${title}</h2><p>${text}</p><div class="row">${actions}</div></div>`;
  const meter = (d) => {
    if (d.progressMissing) return '<p class="small not-ready">Progress unavailable</p>';
    const parts = STATES.map(([key]) => [key, count(d, key)]).filter(([, n]) => n);
    const label = STATES.map(([key, name]) => `${count(d, key)} ${name.toLowerCase()}`).join(", ");
    return `<div class="meter" role="img" aria-label="${label}">${parts.map(([key, n]) => `<i class="${key}" style="flex:${n}"></i>`).join("")}</div>`;
  };
  const recallBar = (correct, answered, label) => {
    const value = answered ? correct / answered : null;
    return `<div class="recall"><span class="small muted">Recall, ${label}: <strong>${pct(value)}</strong>${answered ? ` (${correct} of ${answered})` : " (no reviews)"}</span>
      <div class="bar" aria-hidden="true"><i style="width:${(value || 0) * 100}%"></i></div></div>`;
  };
  const howToCopy = () => `<ol><li>Open this page on claude.ai and sign in to your Claude account.</li>
    <li>Make your own copy of the app.</li><li>Open your copy and allow it to use Claude when asked.</li></ol>`;

  /* ---------- simulated saving ---------- */
  // Changes are applied in memory first. A success message appears only after
  // the simulated write succeeds; after a failure the changes stay in memory.
  function persist(message) {
    if (persona === "anon") return;
    unsaved++;
    if (message) messages.push(message);
    if (saveState !== "saving") flush();
    else updateBanner();
  }
  function flush() {
    saveState = "saving";
    updateBanner();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const cannot = workspace === "lost" || workspace === "unavailable";
      const result = cannot ? "failed" : $("savemode").value;
      if (result === "ok") {
        saveState = "idle";
        unsaved = 0;
        const last = messages.pop();
        messages = [];
        if (last) toast(last);
      } else {
        saveState = result;
      }
      updateBanner();
      // screens that state whether something is saved
      if ((route().page === "generate" && gen.status === "saved") || (route().page === "study-session" && study && study.done)) render();
    }, 700);
  }

  function updateBanner() {
    $("saving").hidden = saveState !== "saving" || persona === "anon";
    let html = "";
    const exportButton = '<button class="btn" data-action="export-library">Export library</button>';
    const waiting = unsaved ? `${plural(unsaved, "change")} not saved.` : "";
    const note = (cls, text, buttons) => `<div class="note ${cls}" role="alert"><span>${text}</span><span class="row">${buttons}</span></div>`;
    if (persona !== "anon") {
      if (workspace === "lost") {
        html = note("error", `<strong>Access to your workspace was lost.</strong> ${waiting} Changes can no longer be saved. Export a copy before closing this page.`, exportButton);
      } else if (workspace === "unavailable") {
        html = note("error", `<strong>Your workspace can't be reached.</strong> ${waiting} Nothing you do here will be saved.`,
          '<button class="btn" data-action="workspace-retry">Try again</button>' + exportButton);
      } else if (saveState === "failed" || saveState === "full") {
        html = note("error", saveState === "full"
          ? `<strong>Not saved: storage is full.</strong> ${waiting} Delete decks you no longer need, then retry. Your changes are still in this open page.`
          : `<strong>Not saved.</strong> ${waiting} Your changes are still in this open page.`,
        '<button class="btn primary" data-action="retry-save">Retry</button>' + exportButton);
      }
    }
    if ($("banner").innerHTML !== html) $("banner").innerHTML = html;
  }

  function setWorkspace(value) {
    clearTimeout(slowTimer);
    // undo the previous simulation without losing work done during it
    if (stash) {
      decks = stash.decks.concat(decks);
      sessions = stash.sessions.concat(sessions);
      stash = null;
    }
    sessions = sessions.filter((s) => !s.orphanDemo);
    decks.forEach((d) => { delete d.progressMissing; });
    workspace = value;
    $("workspace").value = value;
    if (persona !== "anon") {
      if (value === "loading" || value === "slow" || value === "unavailable") {
        stash = { decks, sessions };
        decks = [];
        sessions = [];
        if (study && !findDeck(study.deckId)) study = null;
      }
      if (value === "loading") slowTimer = setTimeout(() => { if (workspace === "loading") setWorkspace("slow"); }, 10000);
      if (value === "damaged") {
        const d = decks.find((x) => x.id === "frv");
        if (d) d.progressMissing = true;
        for (const [ago, correct] of [[9, 5], [4, 6]]) {
          sessions.push({ id: "orphan-" + ago, date: M.addDays(M.TODAY, -ago), deckId: "orphan", deckName: "Organic chemistry", mode: "classic", answered: 8, correct, orphanDemo: true });
        }
        if (study && d && study.deckId === d.id) study = null;
      }
      if (value === "ready" && unsaved) saveState = "failed";
    }
    closeDialog();
    render();
  }
  const loading = () => persona !== "anon" && (workspace === "loading" || workspace === "slow");
  const loadingNote = () => (workspace === "slow"
    ? '<div class="note warn" role="status">Can\'t reach your workspace yet. Sample decks still work. <button class="btn" data-action="workspace-retry">Try again</button></div>'
    : '<p class="note" role="status">Loading your workspace…</p>');

  /* ---------- generate ---------- */
  function viewGenerate() {
    if (persona === "anon") {
      return head("Generate", "Turn a topic or your notes into flashcards.") +
        `<div class="panel stack" style="max-width:40rem"><h2>Generating cards needs your own copy</h2>
          <p>This shared page can't call Claude for you. Your copy is your private workspace, and generation uses your own Claude plan.</p>
          ${howToCopy()}
          <div class="row"><a class="btn primary" href="#decks">Study a sample deck</a></div></div>`;
    }
    if (gen.status === "preview") return viewPreview();
    if (gen.status === "saved") {
      const d = findDeck(gen.savedId);
      if (d) {
        const title = saveState === "saving" ? "Saving your deck…" : saveState === "idle" ? "Deck saved" : "Deck not saved yet";
        const text = saveState === "idle" ? `${plural(d.cards.length, "card")} added to My Decks.`
          : saveState === "saving" ? `${plural(d.cards.length, "card")}.`
            : `${plural(d.cards.length, "card")} held in this open page only. Retry or export before closing.`;
        return head(title) +
          `<div class="panel stack" style="max-width:34rem"><h2>${esc(d.name)}</h2><p>${text}</p>
          <div class="row"><button class="btn primary" data-action="study" data-id="${d.id}">Study now</button>
          <a class="btn" href="#decks">Go to My Decks</a><button class="btn quiet" data-action="gen-new">Make another deck</button></div></div>`;
      }
      gen.status = "idle";
    }
    const busy = gen.status === "loading";
    const material = draft.source === "material";
    const radio = (name, value, label, current) =>
      `<label><input type="radio" name="${name}" id="${name}-${value}" value="${value}" ${current === value ? "checked" : ""}><span>${label}</span></label>`;

    return head("Generate", "Turn a topic or your notes into flashcards.") + (loading() ? loadingNote() : "") +
      `<div class="generate"><div class="panel stack">
        <fieldset class="segmented"><legend>Source</legend>
          ${radio("source", "topic", "From a topic", draft.source)}${radio("source", "material", "From my material", draft.source)}</fieldset>
        <div class="field">
          <label for="material">${material ? "Study material" : "Topic"}</label>
          <textarea id="material" ${busy ? "disabled" : ""} ${material ? "" : 'maxlength="200" style="min-height:5rem"'}
            placeholder="${material ? "Paste notes, a chapter or an article" : "For example: cell biology for a first-year exam"}">${esc(draft.text)}</textarea>
          <p class="small muted" id="counter">${counterText()}</p>
        </div>
        ${gen.status === "error" ? `<div class="note error" role="alert"><strong>${gen.error[0]}</strong><br>${gen.error[1]}</div>` : ""}
        ${busy ? `<div class="stack tight" role="status"><p><strong>Writing ${draft.count} cards…</strong> Your text stays here if you cancel.</p>
            <div class="progress-bar"><i></i></div><div class="skeleton"></div><div class="skeleton"></div>
            <div class="row"><button class="btn" data-action="gen-cancel">Cancel</button></div></div>`
          : `<button class="btn primary" data-action="generate" id="generate" ${canGenerate() ? "" : "disabled"}>Generate flashcards</button>
             <p class="small muted">Uses your Claude plan. Nothing is saved until you review the cards.</p>`}
      </div>
      <div class="panel stack"><h2>Options</h2>
        <div class="field"><label for="count">Number of cards</label>
          <div class="row"><input type="range" id="count" min="5" max="30" value="${draft.count}" style="flex:1;border:0;padding:0">
          <output id="count-out" for="count"><strong>${draft.count}</strong></output></div></div>
        <div class="field"><span>Difficulty</span><fieldset class="segmented"><legend>Difficulty</legend>
          ${["Beginner", "Intermediate", "Advanced"].map((v) => radio("difficulty", v, v, draft.difficulty)).join("")}</fieldset></div>
        <div class="field"><span>Answer detail</span><fieldset class="segmented"><legend>Answer detail</legend>
          ${["Short", "Explained"].map((v) => radio("detail", v, v, draft.detail)).join("")}</fieldset></div>
        <div class="field"><label for="focus">Subtopic focus <span class="muted" style="font-weight:400">(optional)</span></label>
          <input id="focus" value="${esc(draft.focus)}" placeholder="For example: organelles"></div>
      </div></div>`;
  }
  const canGenerate = () => !loading() && draft.text.trim() !== "" && !(draft.source === "material" && draft.text.length > MATERIAL_LIMIT);
  function counterText() {
    if (draft.source !== "material") return `${draft.text.length} of 200 characters`;
    const n = draft.text.length, limit = MATERIAL_LIMIT.toLocaleString("en-GB");
    return n > MATERIAL_LIMIT
      ? `${n.toLocaleString("en-GB")} characters. Shorten to ${limit} or fewer to generate.`
      : `${n.toLocaleString("en-GB")} of ${limit} characters`;
  }

  const GENERATION_ERRORS = {
    invalid: ["Claude's reply couldn't be read.", "Nothing was saved. Try again."],
    limit: ["You've reached your Claude usage limit for now.", "Your text is kept. Try again after the limit resets."],
    denied: ["This app isn't allowed to use Claude.", "Allow it in the permission prompt, then generate again."],
  };

  function startGeneration() {
    const outcome = $("outcome").value;
    gen = { status: "loading", cards: [], name: "" };
    render();
    timer = setTimeout(() => {
      if (outcome === "ok") {
        const material = draft.source === "material";
        const cards = M.GENERATED.slice(0, draft.count).map(([front, back, distractors], i) => ({
          id: "g" + i, front, back, distractors: distractors.slice(), writtenFor: [front, back],
          confidence: i === 4 ? "Low" : i % 4 === 1 ? "Medium" : "High",
          excerpt: material ? (i === 2 ? null : "Example excerpt from your material that supports this answer.") : undefined,
          flag: i === 6 ? "Possibly ambiguous: more than one answer could fit this question." : "",
        }));
        gen = { status: "preview", cards, name: (draft.source === "topic" ? draft.text.trim() : "New deck").slice(0, 60), asked: draft.count };
      } else {
        gen = { status: "error", cards: [], error: GENERATION_ERRORS[outcome] };
      }
      render(true);
    }, 1400);
  }

  const optionStatus = (card) => {
    const problem = M.choiceProblem(card);
    return problem ? `<span class="not-ready">${PROBLEMS[problem]}</span>` : '<span class="ready">Ready for multiple choice.</span>';
  };

  function viewPreview() {
    const short = gen.cards.length < gen.asked && !gen.trimmed;
    const cards = gen.cards.map((c, i) => `
      <li class="draft"><span class="draft-num">${i + 1}</span><div class="stack tight">
        <div class="sides">
          <label class="field"><span>Front</span><textarea id="front-${c.id}" data-card="${c.id}" data-side="front">${esc(c.front)}</textarea></label>
          <label class="field"><span>Back</span><textarea id="back-${c.id}" data-card="${c.id}" data-side="back">${esc(c.back)}</textarea></label>
        </div>
        <details id="options-${c.id}" ${c.open ? "open" : ""}><summary data-action="draft-toggle" data-id="${c.id}">Answer options</summary>
          <div class="stack tight">
            <div class="option-fields">${[0, 1, 2].map((n) => `<label class="field"><span class="sr">Wrong answer ${n + 1}</span>
              <textarea rows="2" id="opt-${c.id}-${n}" data-draft="${c.id}" data-n="${n}" placeholder="Wrong answer ${n + 1}">${esc((c.distractors || [])[n] || "")}</textarea></label>`).join("")}</div>
            <p class="small" id="stale-${c.id}" ${c.stale ? "" : "hidden"}>The text changed, so these options were cleared.
              <button class="btn quiet" data-action="draft-reuse" data-id="${c.id}">Put them back to review</button></p>
          </div></details>
        <p class="small" id="status-${c.id}">${optionStatus(c)}</p>
        ${c.flag ? `<p class="note warn small">${esc(c.flag)}</p>` : ""}
        ${c.excerpt ? `<p class="small muted">Source: “${esc(c.excerpt)}”</p>` : ""}
        ${c.excerpt === null ? '<p class="note warn small">No supporting passage was found in your material. Check this card.</p>' : ""}
        <div class="spread"><span class="small muted">Claude's confidence: <strong>${c.confidence}</strong>${c.report ? ` · Marked incorrect: ${esc(c.report.reason)}` : ""}</span>
          <span class="row">${c.previous ? `<button class="btn quiet" data-action="draft-restore" data-id="${c.id}">Restore original</button><button class="btn quiet" data-action="draft-accept" data-id="${c.id}">Keep new</button>` : ""}
          <button class="btn quiet" data-action="draft-regen" data-id="${c.id}">Regenerate</button>
          <button class="btn quiet" data-action="report" data-id="${c.id}">Report</button>
          <button class="btn quiet danger" data-action="draft-remove" data-id="${c.id}">Remove</button></span></div>
      </div></li>`).join("");

    return head("Review your cards", `${plural(gen.cards.length, "card")}. Edit or remove any before saving.`,
      '<button class="btn" data-action="gen-back">Back to options</button>') +
      `<p class="note small">Prototype: these are fixed example cards, not generated from your input. Confidence is the model's own assessment, not a fact check.</p>
      ${short ? `<p class="note warn" style="margin-top:12px">You asked for ${gen.asked} cards and got ${gen.cards.length}.</p>` : ""}
      <div class="panel" style="margin-top:16px">
        <ol style="list-style:none;margin:0;padding:0">${cards}</ol>
        ${gen.cards.length ? "" : '<p class="muted">You removed every card. Go back to generate again.</p>'}
        <p class="note error small" id="save-error" role="alert" hidden></p>
        <div class="save-bar">
          <label class="field"><span>Deck name</span><input id="deck-name" value="${esc(gen.name)}" maxlength="80"></label>
          <button class="btn quiet danger" data-action="gen-discard">Discard</button>
          <button class="btn primary" data-action="gen-save" id="gen-save" ${gen.cards.length && gen.name.trim() ? "" : "disabled"}>Save deck</button>
        </div>
      </div>`;
  }

  // A preview card whose text changed loses the options written for the old text.
  function draftTextChanged(card) {
    const changed = card.front !== card.writtenFor[0] || card.back !== card.writtenFor[1];
    const untouched = card.distractors && card.stash === undefined;
    if (changed && untouched) {
      card.stash = card.distractors;
      card.distractors = undefined;
      card.stale = true;
    } else if (!changed && card.stale && !card.distractors) {
      card.distractors = card.stash;
      delete card.stash;
      card.stale = false;
    } else return;
    showDraftOptions(card);
  }
  // updates in place: re-rendering here would swallow a click on Save
  function showDraftOptions(card) {
    [0, 1, 2].forEach((n) => { $(`opt-${card.id}-${n}`).value = (card.distractors || [])[n] || ""; });
    $("stale-" + card.id).hidden = !card.stale;
    $("status-" + card.id).innerHTML = optionStatus(card);
  }

  /* ---------- my decks ---------- */
  function deckTile(d) {
    const last = lastStudied(d);
    const due = dueCount(d);
    const next = nextDue(d);
    const dueLine = d.progressMissing ? "progress missing" : due ? `<strong>${due} due</strong>` : next ? "next due " + shortDate(next) : "none due";
    const info = d.sample
      ? `<p class="muted small">${plural(d.cards.length, "card")} · Sample deck</p>`
      : `<p class="muted small">${plural(d.cards.length, "card")} · ${dueLine} · ${last ? "studied " + shortDate(last) : "not studied yet"}</p>
         ${meter(d)}${d.progressMissing ? "" : `<p class="small">${pct(count(d, "mastered") / (d.cards.length || 1))} mastered</p>`}`;
    return `<li class="deck"><div class="deck-head"><h3><a href="#deck-${d.id}">${esc(d.name)}</a></h3>
        ${d.sample ? "" : `<button class="btn icon quiet" data-action="menu" data-id="${d.id}" aria-label="Manage ${esc(d.name)}" aria-haspopup="dialog">${ellipsisIcon}</button>`}</div>
      <div class="deck-body">${info}</div>
      <div class="deck-foot"><button class="btn" data-action="study" data-id="${d.id}" ${d.cards.length ? "" : "disabled"}>Study deck</button></div></li>`;
  }

  const sortDecks = (list) => {
    if (sort === "name") return list.slice().sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "due") return list.slice().sort((a, b) => dueCount(b) - dueCount(a));
    if (sort === "cards") return list.slice().sort((a, b) => b.cards.length - a.cards.length);
    // recently studied; sample decks have no history and keep their order
    return list.slice().sort((a, b) => (a.sample ? 0 : (lastStudied(b) || b.created).localeCompare(lastStudied(a) || a.created)));
  };
  const grid = (list) => `<ul class="deck-grid">${list.map(deckTile).join("")}</ul>`;

  // Personal and sample decks are searched together and shown as separate groups.
  function deckResults() {
    const q = search.trim().toLowerCase();
    const match = (d) => d.name.toLowerCase().includes(q);
    const own = persona === "anon" ? [] : sortDecks(decks.filter(match));
    const others = sortDecks(samples.filter(match));
    if (q && !own.length && !others.length && !loading()) {
      return empty("No decks match", `Nothing is called “${esc(search)}”.`, '<button class="btn" data-action="search-clear">Clear search</button>');
    }
    let mine = "";
    if (persona !== "anon") {
      if (loading()) mine = loadingNote() + '<ul class="deck-grid" aria-hidden="true"><li class="skeleton"></li><li class="skeleton"></li></ul>';
      else if (own.length) mine = grid(own);
      else if (!q) {
        mine = workspace === "unavailable"
          ? empty("Your saved decks can't be loaded", "This doesn't mean they're gone. Try again when your workspace is reachable.", '<button class="btn" data-action="workspace-retry">Try again</button>')
          : empty("No decks yet", "Generate a deck from a topic or your notes, add cards yourself, or import a deck you exported.",
            '<a class="btn primary" href="#generate">Generate a deck</a><button class="btn" data-action="deck-new">Create empty deck</button><button class="btn" data-action="import">Import</button>');
      }
    }
    const heading = persona === "anon" ? "" : '<h2 class="section-title">Sample decks</h2>';
    return `<div id="own-decks">${mine}</div><div id="sample-decks">${others.length ? heading + grid(others) : ""}</div>`;
  }

  function resumeBanner() {
    if (!study || study.done) return "";
    const d = findDeck(study.deckId);
    if (!d) return "";
    return `<div class="resume"><p><strong>${esc(d.name)}</strong> is paused at card ${study.index + 1} of ${study.order.length}.</p>
      <div class="row"><button class="btn quiet" data-action="session-discard">End session</button><a class="btn primary" href="#study-session">Resume</a></div></div>`;
  }

  function recoveryNotices() {
    if (workspace !== "damaged" || persona === "anon") return "";
    const lost = decks.find((d) => d.progressMissing);
    const orphan = sessions.some((s) => s.orphanDemo && !s.kept);
    const note = (text, buttons) => `<div class="note warn" role="alert"><span>${text}</span><span class="row">${buttons}</span></div>`;
    return `<div class="recovery">${lost ? note(`<strong>${esc(lost.name)}: study progress is missing.</strong> Your cards are safe. Studying is paused so nothing is overwritten.`,
      `<button class="btn" data-action="import">Import a backup</button><button class="btn" data-action="progress-reset" data-id="${lost.id}">Start progress again</button>`) : ""}
      ${orphan ? note("<strong>Saved progress for “Organic chemistry” has no cards.</strong> Its past sessions stay in Progress.",
        '<button class="btn" data-action="import">Import a backup</button><button class="btn" data-action="orphan-remove">Remove leftover progress</button>') : ""}</div>`;
  }

  function viewDecks() {
    const own = persona !== "anon";
    const actions = own && decks.length
      ? '<button class="btn" data-action="import">Import</button><button class="btn" data-action="export-library">Export library</button><button class="btn" data-action="deck-new">Empty deck</button><a class="btn primary" href="#generate">New deck</a>' : "";
    const visitor = own ? "" : '<p class="note" style="margin-bottom:16px">You\'re browsing as a visitor. Study any sample deck below; your progress isn\'t kept. <a href="#generate">Make your own copy</a> to create and save decks.</p>';
    return head(own ? "My Decks" : "Sample decks", "", actions) + resumeBanner() + recoveryNotices() + visitor +
      `<div class="toolbar"><label class="search"><span class="sr">Search decks</span><input type="search" id="search" placeholder="Search decks" value="${esc(search)}"></label>
        <label><span class="sr">Sort decks</span><select id="sort">
          ${[["recent", "Recently studied"], ["due", "Most due"], ["name", "Name"], ["cards", "Most cards"]].map(([v, l]) => `<option value="${v}" ${sort === v ? "selected" : ""}>${l}</option>`).join("")}
        </select></label></div><div id="deck-results">${deckResults()}</div>`;
  }

  function viewDeck(id) {
    const d = findDeck(id);
    if (!d) return head("Deck not found") + (loading() ? loadingNote() : "") + '<a class="btn" href="#decks">Back to My Decks</a>';
    const stateName = Object.fromEntries(STATES);
    const rows = d.cards.map((c) => {
      const problem = M.choiceProblem(c);
      const meta = [
        d.sample || d.progressMissing ? "" : `<span><i class="key ${c.state}"></i>${stateName[c.state]}</span><span>${dueText(c)}</span>`,
        `<span class="${problem ? "not-ready" : "ready"}">Multiple choice: ${problem ? "not ready" : "ready"}</span>`,
        c.confidence ? `<span>Claude's confidence: ${esc(c.confidence)}</span>` : "",
        c.report ? `<span class="not-ready">Reported: ${esc(c.report.reason)}</span>` : "",
      ].join("");
      return `<li><p class="side">${esc(c.front)}</p><p class="side">${esc(c.back)}</p>
        <div class="actions row">${d.sample ? "" : `<button class="btn icon quiet" data-action="card-menu" data-id="${c.id}" data-deck="${d.id}" aria-label="Card options: ${esc(c.front)}" aria-haspopup="dialog">${ellipsisIcon}</button>`}</div>
        <p class="card-meta">${meta}</p></li>`;
    }).join("");
    const mine = sessions.filter((s) => s.deckId === d.id && s.date >= M.dateBack(range - 1));
    const total = (key) => mine.reduce((n, s) => n + s[key], 0);
    const due = dueCount(d), next = nextDue(d);
    const sub = `${plural(d.cards.length, "card")}${d.sample ? " · Sample deck, read only" : d.progressMissing ? " · progress missing" : ` · ${due} due today${!due && next ? " · next due " + shortDate(next) : ""}`}`;
    return `<p><a class="btn quiet" href="#decks">← ${persona === "anon" ? "Sample decks" : "My Decks"}</a></p>` +
      head(esc(d.name), sub,
        `${d.sample ? "" : `<button class="btn" data-action="card-add" data-id="${d.id}">Add card</button><button class="btn" data-action="menu" data-id="${d.id}">Manage</button>`}
         <button class="btn primary" data-action="study" data-id="${d.id}" ${d.cards.length ? "" : "disabled"}>Study deck</button>`) +
      (d.sample ? "" : `<div class="stack tight" style="margin-bottom:16px;max-width:32rem">${meter(d)}
        ${d.progressMissing ? "" : `<ul class="legend">${STATES.map(([k, n]) => `<li><i class="key ${k}"></i>${n} <b>${count(d, k)}</b></li>`).join("")}</ul>`}
        ${recallBar(total("correct"), total("answered"), `last ${range} days`)}</div>`) +
      (d.cards.length ? `<div class="panel"><ul class="card-list">${rows}</ul></div>`
        : empty("This deck has no cards", "Add your first card to start studying.", `<button class="btn primary" data-action="card-add" data-id="${d.id}">Add card</button>`));
  }

  /* ---------- dialogs ---------- */
  function openDialog(title, body) {
    dialog.innerHTML = `<div class="stack"><div class="spread" style="flex-wrap:nowrap"><h2 id="dialog-title">${title}</h2>
      <button class="btn icon quiet" data-action="close" aria-label="Close">${closeIcon}</button></div>${body}</div>`;
    if (!dialog.open) dialog.showModal();
  }
  const closeDialog = () => dialog.open && dialog.close();
  const dialogActions = (action, label, extra = "", cls = "primary") =>
    `<div class="row end"><button type="button" class="btn" data-action="close">Cancel</button><button type="button" class="btn ${cls}" data-action="${action}" ${extra}>${label}</button></div>`;

  function findCard(id) {
    for (const d of allDecks()) {
      const card = d.cards.find((c) => c.id === id);
      if (card) return { d, card };
    }
    const card = gen.cards.find((c) => c.id === id);
    return card ? { card } : {};
  }

  /* ---------- card editor ---------- */
  const trimmed = (values) => values.map((v) => v.trim());
  const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function openEditor(deckId, cardId, values) {
    const card = cardId ? findCard(cardId).card : null;
    const orig = card ? { front: card.front, back: card.back, options: card.distractors && card.distractors.length ? card.distractors.slice() : ["", "", ""] }
      : { front: "", back: "", options: ["", "", ""] };
    editing = { deckId, cardId: cardId || "", orig, stale: false, reviewed: false };
    const v = values || orig;
    openDialog(card ? "Edit card" : "Add card",
      `<label class="field"><span>Front</span><textarea id="edit-front" rows="2">${esc(v.front)}</textarea></label>
       <label class="field"><span>Back</span><textarea id="edit-back" rows="2">${esc(v.back)}</textarea></label>
       <fieldset class="options"><legend>Wrong answers for multiple choice (optional)</legend>
         ${[0, 1, 2].map((n) => `<textarea rows="2" id="edit-d${n}" aria-label="Wrong answer ${n + 1}" placeholder="Wrong answer ${n + 1}">${esc(v.options[n] || "")}</textarea>`).join("")}
         <p class="small" id="edit-stale" hidden>The question or answer changed, so these options no longer apply.
           <button type="button" class="btn quiet" data-action="options-reuse">Put them back to review</button></p>
         <div class="row"><button type="button" class="btn" data-action="options-generate" id="options-generate">Generate answer options</button></div>
         <p class="small" id="edit-note" role="status"></p>
         <p class="small" id="edit-eligibility"></p>
       </fieldset>
       <p class="note error small" id="edit-error" role="alert" hidden></p>
       ${dialogActions("card-save", card ? "Save changes" : "Add card")}`);
    if (values) { editing.reviewed = values.reviewed; editorTextChanged(); }
    editorStatus();
  }
  const editorValues = () => ({
    front: $("edit-front").value.trim(), back: $("edit-back").value.trim(),
    options: trimmed([0, 1, 2].map((n) => $("edit-d" + n).value)),
  });
  const setOptions = (options) => [0, 1, 2].forEach((n) => { $("edit-d" + n).value = options[n] || ""; });
  const editorStatus = () => {
    const v = editorValues();
    $("edit-eligibility").innerHTML = optionStatus({ back: v.back, distractors: v.options.some(Boolean) ? v.options : [] });
  };
  function editorTextChanged() {
    if (!editing.cardId) return;
    const v = editorValues(), { orig } = editing;
    const changed = v.front !== orig.front || v.back !== orig.back;
    const hadOptions = orig.options.some(Boolean);
    if (changed && hadOptions && !editing.reviewed && sameList(v.options, orig.options)) {
      setOptions(["", "", ""]);
      editing.stale = true;
    } else if (!changed && editing.stale && !v.options.some(Boolean)) {
      setOptions(orig.options);
      editing.stale = false;
    }
    $("edit-stale").hidden = !editing.stale;
    editorStatus();
  }

  function applyCard(deckId, cardId, v, resetProgress) {
    const d = findDeck(deckId);
    const distractors = v.options.some(Boolean) ? v.options : undefined;
    if (!cardId) {
      if (d.cards.length >= M.LIMITS.cards) return toast(`A deck holds up to ${M.LIMITS.cards} cards.`);
      d.cards.push({ id: newId(d.id), front: v.front, back: v.back, distractors, ...M.fresh() });
    } else {
      const { card } = findCard(cardId);
      const changed = card.front !== v.front || card.back !== v.back || !sameList(card.distractors || [], distractors || []);
      Object.assign(card, { front: v.front, back: v.back, distractors });
      if (resetProgress) Object.assign(card, M.fresh());
      if (changed) cardChanged(cardId);
    }
    editing = null;
    closeDialog();
    render();
    persist(cardId ? (resetProgress ? "Card saved. Its progress was reset." : "Card updated.") : "Card added.");
  }

  /* ---------- study ---------- */
  function viewStudy() {
    const list = persona === "anon" ? samples : decks.concat(samples);
    const rows = list.map((d) => `<li class="deck"><div class="deck-head"><h3>${esc(d.name)}</h3></div>
      <div class="deck-body"><p class="small muted">${plural(d.cards.length, "card")}${d.sample ? " · Sample deck" : d.progressMissing ? " · progress missing" : ` · ${dueCount(d)} due today`}</p></div>
      <div class="deck-foot"><button class="btn" data-action="study" data-id="${d.id}" ${d.cards.length ? "" : "disabled"}>Study deck</button></div></li>`).join("");
    return head("Study", "Choose a deck, then how you want to be asked.") + (loading() ? loadingNote() : "") + resumeBanner() + recoveryNotices() + `<ul class="deck-grid">${rows}</ul>`;
  }

  function chooseMode(id) {
    const d = findDeck(id);
    if (d.progressMissing) {
      openDialog("Progress is missing", `<p>Studying <strong>${esc(d.name)}</strong> now would write over whatever is left of its progress. Import a backup, or start its progress again.</p>
        <div class="row end"><button class="btn" data-action="import">Import a backup</button><button class="btn primary" data-action="progress-reset" data-id="${d.id}">Start progress again</button></div>`);
      return;
    }
    const due = dueCount(d);
    const ready = eligible(d.cards).length;
    const missing = d.cards.length - ready;
    openDialog("Study " + esc(d.name),
      `<fieldset class="segmented"><legend>Mode</legend>${Object.entries(MODES).map(([v, l], i) =>
        `<label><input type="radio" name="mode" value="${v}" ${i ? "" : "checked"} ${v === "choice" && !ready ? "disabled" : ""}><span>${l}</span></label>`).join("")}</fieldset>
       ${missing ? `<p class="small muted" id="choice-note">${ready
          ? `Multiple choice will use ${ready} of ${d.cards.length} cards. The others have no answer options written for them.`
          : "Multiple choice isn't available: no card in this deck has answer options yet."}</p>` : ""}
       <fieldset class="segmented"><legend>Cards</legend>
        <label><input type="radio" name="scope" value="all" checked><span>All ${d.cards.length}</span></label>
        ${due ? `<label><input type="radio" name="scope" value="due"><span>Due today (${due})</span></label>` : ""}</fieldset>
       <p class="note warn small" id="start-error" role="alert" hidden>None of the cards due today have answer options. Choose all cards or another mode.</p>
       ${dialogActions("start", "Start studying", `data-id="${id}"`)}`);
  }

  function startSession(deckId, mode, ids) {
    study = { deckId, mode, order: ids, index: 0, flipped: false, options: {}, answers: {}, row: null, done: false };
    closeDialog();
    if (location.hash === "#study-session") render(true);
    else location.hash = "#study-session";
  }

  const liveCard = (id) => (findDeck(study.deckId) || { cards: [] }).cards.find((c) => c.id === id);

  // Fixed for the attempt, so going back or resuming shows the same order.
  function choicesFor(card) {
    if (!study.options[card.id]) study.options[card.id] = M.choiceOptions(card);
    return study.options[card.id];
  }

  // The first answer to a card in a session is final. It is stored with what was
  // on screen, so later edits cannot change or re-mark it.
  function commit(card, { rating, correct, picked }) {
    if (study.answers[card.id]) return;
    const d = findDeck(study.deckId);
    const answer = { rating, correct, picked, closed: false, before: M.progressOf(card),
      view: { front: card.front, back: card.back, options: study.mode === "choice" ? study.options[card.id] : null } };
    study.answers[card.id] = answer;
    if (d.sample) return;
    Object.assign(card, M.schedule(answer.before, rating || "unrated"));
    if (!study.row) {
      study.row = { id: newId("s"), date: M.TODAY, deckId: d.id, deckName: d.name, mode: study.mode, answered: 0, correct: 0 };
      sessions.push(study.row);
    }
    study.row.answered++;
    if (correct) study.row.correct++;
    persist();
  }

  // Only a correct multiple-choice answer can gain a rating afterwards, once.
  function addRating(card, rating) {
    const answer = study.answers[card.id];
    answer.rating = rating;
    if (findDeck(study.deckId).sample) return;
    Object.assign(card, M.schedule(answer.before, rating));
    persist();
  }
  const canRate = (answer) => !!answer && study.mode === "choice" && answer.correct && !answer.rating && !answer.closed;

  // A card was edited, regenerated or deleted while a session holds it.
  function cardChanged(id) {
    if (!study || study.done || !study.order.includes(id)) return;
    const answer = study.answers[id];
    delete study.options[id];
    if (answer) { answer.closed = true; return; }
    const card = liveCard(id);
    if (card && (study.mode !== "choice" || M.validChoices(card))) {
      if (study.order[study.index] === id) study.flipped = false;
      return;
    }
    const at = study.order.indexOf(id);
    study.order.splice(at, 1);
    if (at < study.index) study.index--;
    study.index = Math.max(0, Math.min(study.index, study.order.length - 1));
    study.flipped = false;
    study.notice = card ? "A changed card no longer has answer options, so it left this session." : "A deleted card left this session.";
    if (!study.order.length) study = null;
  }

  function viewSession() {
    const d = study && findDeck(study.deckId);
    if (!d) return viewStudy();
    if (study.done) return viewSummary(d);
    const id = study.order[study.index];
    const answer = study.answers[id];
    const card = answer ? answer.view : liveCard(id);
    const total = study.order.length;
    const choice = study.mode === "choice";
    const reverse = study.mode === "reverse";
    const question = reverse ? card.back : card.front;
    const shown = reverse ? card.front : card.back;
    const notice = study.notice ? `<p class="note warn small" role="status">${study.notice}</p>` : "";
    study.notice = "";

    let body, ratings = "";
    const rateButtons = (enabled) => `<div class="ratings" role="group" aria-label="How well did you know it?">${RATINGS.map(([key, name], i) =>
      `<button class="btn rate ${key}" data-action="rate" data-rating="${key}" ${enabled ? "" : "disabled"} aria-pressed="${!!answer && answer.rating === key}">${name}<kbd>${choice ? key[0].toUpperCase() : i + 1}</kbd></button>`).join("")}</div>`;

    if (choice) {
      const options = answer ? card.options : choicesFor(card);
      body = `<div class="flashcard"><span class="label">Question</span><p class="text">${esc(card.front)}</p></div>
        <div class="choices">${options.map((text, i) => {
          const cls = !answer ? "" : text === card.back ? "right" : i === answer.picked ? "wrong" : "";
          const mark = cls === "right" ? "✓ " : cls === "wrong" ? "✕ " : "";
          return `<button class="btn choice ${cls}" data-action="pick" data-i="${i}" ${answer ? "disabled" : ""}><kbd>${i + 1}</kbd> ${mark}${esc(text)}</button>`;
        }).join("")}</div>`;
      let status = "";
      if (answer && !answer.correct) status = "<strong>Not quite.</strong> Recorded as Again. The correct answer is marked.";
      else if (answer && answer.rating) status = "<strong>Correct.</strong> Your rating is final.";
      else if (answer && answer.closed) status = "<strong>Correct.</strong> This card changed after you answered, so it can't be rated.";
      else if (answer) status = "<strong>Correct.</strong> Answer recorded. Rate it if you like.";
      body += `<p role="status" style="margin-top:8px">${status}</p>`;
      if (answer && !answer.correct) ratings = `<div class="row end"><button class="btn primary" data-action="next" id="continue">Continue</button></div>`;
      else if (answer) ratings = rateButtons(canRate(answer));
    } else {
      body = `<button class="flashcard" id="flashcard" data-action="flip" aria-live="polite">
        <span class="label">${study.flipped ? "Answer" : "Question"}</span>
        ${study.flipped ? `<span class="asked">${esc(question)}</span>` : ""}
        <span class="text">${esc(study.flipped ? shown : question)}</span>
        <span class="prompt">${study.flipped ? "Select to see the question again" : "Select to reveal the answer"}</span></button>`;
      if (answer) ratings = rateButtons(false) + '<p class="small muted" role="status" style="margin-top:8px">Rating recorded. The first rating is final.</p>';
      else if (study.flipped) ratings = rateButtons(true);
    }

    const last = study.index === total - 1;
    return `<div class="study-top"><button class="btn quiet" data-action="exit">← Exit</button>
        <h1>${esc(d.name)}</h1><p class="muted small" role="status">${study.index + 1} of ${total} · ${total - study.index - 1} left</p></div>
      <div class="track" aria-hidden="true"><i style="width:${(study.order.filter((x) => study.answers[x]).length / total) * 100}%"></i></div>
      ${notice}${body}
      ${ratings}
      <div class="study-nav"><button class="btn quiet" data-action="prev" ${study.index ? "" : "disabled"}>Previous</button>
        ${liveCard(id) ? `<button class="btn quiet" data-action="report" data-id="${id}">Report card</button>` : "<span></span>"}
        <button class="btn quiet" data-action="next">${last ? "Finish" : answer ? "Next" : "Skip"}</button></div>
      <p class="muted small keys-hint" style="text-align:center;margin-top:16px">${choice
        ? "Keys: 1–4 choose · A H G E rate · ← → move · Esc exit"
        : "Keys: Space reveal · 1–4 rate · ← → move · Esc exit"}</p>`;
  }

  function goTo(index) {
    study.index = index;
    study.flipped = false;
    render();
    const card = $("flashcard");
    if (card) card.focus();
  }
  const advance = () => (study.index < study.order.length - 1 ? goTo(study.index + 1) : finish());

  function rate(rating) {
    const id = study.order[study.index];
    const answer = study.answers[id];
    if (study.mode === "choice") {
      if (!canRate(answer)) return;
      addRating(liveCard(id), rating);
    } else {
      if (answer) return;
      commit(liveCard(id), { rating, correct: rating !== "again" });
    }
    advance();
  }

  function finish() {
    study.done = true;
    render(true);
  }

  function viewSummary(d) {
    const answers = Object.values(study.answers);
    const correct = answers.filter((a) => a.correct).length;
    const missed = study.order.filter((id) => study.answers[id] && !study.answers[id].correct && liveCard(id) && (study.mode !== "choice" || M.validChoices(liveCard(id))));
    const skipped = study.order.filter((id) => !study.answers[id]).length;
    const unrated = answers.filter((a) => !a.rating).length;
    const saved = d.sample ? "Sample deck sessions aren't recorded in Progress."
      : !answers.length ? "No cards were answered, so nothing was recorded."
        : saveState === "saving" ? "Saving…"
          : saveState === "idle" ? "Saved to your progress (prototype: until you reload)."
            : "Not saved yet. Retry or export before closing this page.";
    return `<div class="panel stack" style="text-align:center;justify-items:center;margin-top:24px">
      <h1>Session complete</h1><p class="muted">${esc(d.name)} · ${MODES[study.mode]}</p>
      <div><p class="summary-score">${answers.length ? pct(correct / answers.length) : "–"}</p><p>successful recall · ${correct} of ${plural(answers.length, "card")}${skipped ? ` · ${skipped} skipped` : ""}${unrated ? ` · ${unrated} not rated` : ""}</p></div>
      <dl class="row" style="justify-content:center;gap:24px;margin:0">${RATINGS.map(([key, name]) =>
        `<div><dt class="muted small">${name}</dt><dd style="margin:0;font-size:1.3rem;font-weight:650">${answers.filter((a) => a.rating === key).length}</dd></div>`).join("")}</dl>
      <p class="small muted">${saved}</p>
      <div class="row" style="justify-content:center">
        ${missed.length ? `<button class="btn primary" data-action="again-missed">Study ${missed.length} missed again</button>` : ""}
        <button class="btn" data-action="study" data-id="${d.id}">Study this deck again</button>
        <a class="btn ${missed.length ? "" : "primary"}" href="#decks">Done</a></div></div>`;
  }

  /* ---------- progress ---------- */
  function viewProgress() {
    if (persona === "anon") {
      return head("Progress") + empty("Progress is kept in your own copy", "As a visitor you can study sample decks, but nothing is recorded.", '<a class="btn primary" href="#decks">Study a sample deck</a><a class="btn" href="#generate">How to get your copy</a>');
    }
    if (loading()) return head("Progress") + loadingNote() + '<div class="stack"><div class="skeleton"></div><div class="skeleton"></div></div>';
    if (workspace === "unavailable" && !sessions.length) {
      return head("Progress") + empty("Your progress can't be loaded", "This doesn't mean it's gone. Try again when your workspace is reachable.", '<button class="btn" data-action="workspace-retry">Try again</button>');
    }
    if (!sessions.length) {
      return head("Progress") + empty("No study sessions yet", "Rate some cards in one of your own decks and your activity and recall appear here.",
        decks.length ? '<a class="btn primary" href="#study">Start studying</a>' : '<a class="btn primary" href="#generate">Generate your first deck</a>');
    }
    const m = M.metrics(decks, sessions, range);
    const tile = (label, value, note) => `<div class="panel tile"><dt>${label}</dt><dd>${value}<small>${note}</small></dd></div>`;
    const period = `Last ${range} days`;
    const top = Math.max(4, Math.ceil(Math.max(...m.buckets.map((b) => b.answered)) / 4) * 4);
    const span = (b) => (m.weekly ? `${shortDate(b.first)} – ${shortDate(b.last)}` : shortDate(b.last));
    const xAxis = `<div class="axis-x"><span>${shortDate(m.buckets[0].first)}</span><span>${shortDate(m.buckets[Math.floor(m.buckets.length / 2)].last)}</span><span>${shortDate(M.TODAY)}</span></div>`;
    const columns = m.buckets.map((b) => `<div class="column" tabindex="0" data-tip="${span(b)}\n${plural(b.answered, "card")} reviewed" aria-label="${span(b)}: ${plural(b.answered, "card")} reviewed">
      ${b.answered ? `<i style="height:${(b.answered / top) * 100}%"></i>` : ""}</div>`).join("");
    const points = m.buckets.map((b, i) => ({ b, x: ((i + 0.5) / m.buckets.length) * 100 })).filter((p) => p.b.recall !== null);
    const line = points.map((p) => `${p.x},${100 - p.b.recall * 100}`).join(" ");
    const dots = points.map((p) => `<span class="dot" tabindex="0" style="left:${p.x}%;top:${100 - p.b.recall * 100}%" data-tip="${span(p.b)}\n${pct(p.b.recall)} recall (${p.b.correct} of ${p.b.answered})" aria-label="${span(p.b)}: ${pct(p.b.recall)} recall"></span>`).join("");
    const deckName = (s) => {
      const d = decks.find((x) => x.id === s.deckId);
      return d ? esc(d.name) : s.deckName ? `${esc(s.deckName)} (deleted)` : "Deleted deck";
    };
    const none = '<p class="muted">No sessions in this period.</p>';
    const share = (n) => (m.total ? pct(n / m.total) : "–");
    const missing = decks.find((d) => d.progressMissing);

    return head("Progress", "Mock data. Today is 21 December 2026.",
      `<fieldset class="segmented"><legend>Date range</legend>${[7, 30, 90].map((n) =>
        `<label><input type="radio" name="range" id="range-${n}" value="${n}" ${range === n ? "checked" : ""}><span>${n} days</span></label>`).join("")}</fieldset>`) +
      (missing ? `<p class="note warn" style="margin-bottom:16px">${esc(missing.name)}'s card progress is missing, so it's left out of mastery and due counts. Its past sessions are included.</p>` : "") +
      `<dl class="tiles" style="margin-top:0">
        ${tile("Study sessions", m.sessions, period)}
        ${tile("Cards reviewed", m.answered, period)}
        ${tile("Successful recall", pct(m.recall), m.answered ? `${m.correct} of ${m.answered} · ${period.toLowerCase()}` : period)}
        ${tile("Cards mastered", m.mastered, `of ${m.total} · as of today`)}
      </dl>
      <div class="charts">
        <section class="panel"><div class="panel-head"><h2>Cards reviewed</h2><span class="muted small">Per ${m.weekly ? "week" : "day"}</span></div>
          ${m.answered ? `<div class="plot"><div class="axis-y"><span>${top}</span><span>${top / 2}</span><span>0</span></div><div class="plot-area"><div class="columns">${columns}</div></div>${xAxis}</div>` : none}</section>
        <section class="panel"><div class="panel-head"><h2>Successful recall</h2><span class="muted small">Per ${m.weekly ? "week" : "study day"}</span></div>
          ${m.answered ? `<div class="plot"><div class="axis-y"><span>100%</span><span>50%</span><span>0%</span></div><div class="plot-area"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${line}"/></svg>${dots}</div>${xAxis}</div>` : none}</section>
        <section class="panel"><div class="panel-head"><h2>Card mastery</h2><span class="muted small">As of today, not affected by date range</span></div>
          <div class="stack"><div class="meter" style="height:28px" role="img" aria-label="${m.mastered} mastered, ${m.learning} learning, ${m.new} new">
            ${STATES.map(([k]) => (m[k] ? `<i class="${k}" style="flex:${m[k]}" tabindex="0" data-tip="${k}: ${m[k]} of ${m.total}"></i>` : "")).join("")}</div>
          <ul class="legend">${STATES.map(([k, n]) => `<li><i class="key ${k}"></i>${n} <b>${m[k]}</b> (${share(m[k])})</li>`).join("")}</ul>
          <p><strong>${plural(m.due, "card")} due today.</strong> <a href="#study">Study now</a></p></div></section>
        <section class="panel"><div class="panel-head"><h2>By deck</h2><span class="muted small">Mastery today · recall for ${period.toLowerCase()}</span></div>
          <ul class="deck-bars">${m.byDeck.map((x) => `<li class="stack tight"><div class="spread"><a href="#deck-${x.id}">${esc(x.name)}</a><span class="small muted">${x.mastered} of ${x.total} mastered · ${x.due} due</span></div>${meter(findDeck(x.id))}${recallBar(x.correct, x.answered, period.toLowerCase())}</li>`).join("")}</ul></section>
        <section class="panel wide"><div class="panel-head"><h2>Study history</h2><span class="muted small">${period}</span></div>
          ${m.history.length ? `<details ${m.history.length <= 8 ? "open" : ""}><summary>${plural(m.history.length, "session")}</summary><div class="table-wrap"><table>
            <thead><tr><th scope="col">Date</th><th scope="col">Deck</th><th scope="col">Mode</th><th scope="col" class="num">Cards</th><th scope="col" class="num">Recall</th></tr></thead>
            <tbody>${m.history.map((s) => `<tr><td>${shortDate(s.date)}</td><td>${deckName(s)}</td><td>${MODES[s.mode]}</td><td class="num">${s.answered}</td><td class="num">${pct(s.correct / s.answered)}</td></tr>`).join("")}</tbody></table></div></details>` : none}</section>
      </div>`;
  }

  /* ---------- export and import ---------- */
  function openExport(deck) {
    const file = M.buildExport(deck ? [deck] : decks, sessions, { removedHistory: !deck });
    const cards = file.decks.reduce((n, d) => n + d.cards.length, 0);
    openDialog(deck ? "Export " + esc(deck.name) : "Export library",
      `<p>${plural(file.decks.length, "deck")}, ${plural(cards, "card")}, with answer options, progress and study history.</p>
       ${unsaved ? '<p class="note warn small">Includes your unsaved changes.</p>' : ""}
       ${workspace === "unavailable" ? '<p class="note warn small">Your saved decks couldn\'t be loaded, so this holds only what is in this page.</p>' : ""}
       <textarea id="export-text" rows="7" readonly aria-label="Export file contents">${esc(JSON.stringify(file, null, 2))}</textarea>
       <p class="small muted">The file includes your study history. Keep it private.</p>
       <div class="row end"><button class="btn" data-action="download">Download file</button><button class="btn primary" data-action="copy">Copy</button></div>`);
  }

  const IMPORT_SOURCES = [["other", "A deck from another copy"], ["backup", "A backup of this library"], ["damaged", "A damaged file"], ["newer", "A file from a newer version"]];
  const openImport = () => openDialog("Import", `<p class="muted small">Prototype: choose which file to pretend you picked.</p>
    <div class="menu">${IMPORT_SOURCES.map(([v, l]) => `<button class="btn" data-action="import-pick" data-id="${v}">${l}</button>`).join("")}</div>
    <p class="note error" id="import-error" role="alert" hidden></p>`);

  const freeName = (name) => {
    let candidate = name;
    for (let n = 2; decks.some((d) => d.name === candidate); n++) candidate = `${name} (${n})`;
    return candidate;
  };

  function previewImport(file) {
    const ids = new Set(sessions.map((s) => s.id));
    const all = file.decks.flatMap((d) => d.history.sessions);
    const repeats = all.filter((s) => ids.has(s.id)).length;
    const already = file.decks.filter((d) => imported.has(d.deckId) || decks.some((x) => x.id === d.deckId));
    pendingImport = file;
    openDialog("Import preview", `<div class="table-wrap"><table><thead><tr><th scope="col">New deck</th><th scope="col" class="num">Cards</th><th scope="col" class="num">With options</th><th scope="col" class="num">Sessions</th></tr></thead>
      <tbody>${file.decks.map((d) => `<tr><td>${esc(freeName(d.name))}</td><td class="num">${d.cards.length}</td><td class="num">${eligible(d.cards).length}</td><td class="num">${d.history.sessions.length}</td></tr>`).join("")}</tbody></table></div>
      ${already.length ? `<p class="note warn" role="alert">Already in your library or imported before: ${already.map((d) => esc(d.name)).join(", ")}. Importing creates another copy; nothing is overwritten.</p>` : ""}
      ${repeats ? `<p class="note small">${plural(repeats, "past session")} already in Progress will not be counted again.</p>` : ""}
      ${dialogActions("import-commit", `Import ${plural(file.decks.length, "deck")}`)}`);
  }

  function commitImport() {
    const file = pendingImport;
    if (decks.length + file.decks.length > M.LIMITS.decks) return toast(`A library holds up to ${M.LIMITS.decks} decks.`);
    const ids = new Set(sessions.map((s) => s.id));
    for (const source of file.decks) {
      const id = newId("i");
      const name = freeName(source.name);
      decks.push({ id, name, created: M.TODAY, sample: false, importedFrom: source.deckId,
        cards: source.cards.map((c) => ({ id: newId(id), front: c.front, back: c.back, distractors: c.distractors && c.distractors.slice(),
          confidence: c.confidence, report: c.report, ...c.progress })) });
      imported.add(source.deckId);
      for (const s of source.history.sessions) if (!ids.has(s.id)) sessions.push({ ...s, deckId: id, deckName: name });
    }
    pendingImport = null;
    closeDialog();
    render();
    persist(`Imported ${plural(file.decks.length, "deck")}.`);
  }

  /* ---------- routing ---------- */
  function route() {
    const hash = location.hash.slice(1);
    if (hash.startsWith("deck-")) return { page: "decks", deck: hash.slice(5) };
    if (["generate", "decks", "study", "study-session", "progress"].includes(hash)) return { page: hash };
    return { page: persona === "new" ? "generate" : "decks" };
  }

  function render(moveFocus) {
    const r = route();
    const studying = r.page === "study-session" && !!study;
    document.body.classList.toggle("studying", studying);
    const focused = document.activeElement && document.activeElement.id;
    main.innerHTML = r.deck ? viewDeck(r.deck)
      : { generate: viewGenerate, decks: viewDecks, study: viewStudy, "study-session": viewSession, progress: viewProgress }[r.page]();
    const current = r.page === "study-session" ? "study" : r.page;
    for (const a of $("nav").querySelectorAll("a")) {
      if (a.getAttribute("href") === "#" + current) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    updateBanner();
    $("tip").hidden = true;
    if (moveFocus) main.focus({ preventScroll: true });
    else if (focused && $(focused)) $(focused).focus();
  }

  /* ---------- actions ---------- */
  const actions = {
    skip: () => main.focus(),
    close: closeDialog,
    generate: startGeneration,
    "gen-cancel": () => { clearTimeout(timer); gen = { status: "idle", cards: [] }; render(); },
    "gen-back": () => { gen.status = "idle"; render(true); },
    "gen-new": () => { gen = { status: "idle", cards: [] }; draft.text = ""; render(true); },
    "gen-discard": () => openDialog("Discard these cards?", `<p>The cards haven't been saved and can't be recovered.</p>${dialogActions("gen-discard-yes", "Discard cards", "", "danger")}`),
    "gen-discard-yes": () => { gen = { status: "idle", cards: [] }; closeDialog(); render(true); },
    "gen-save": () => {
      const numbers = gen.cards.map((c, i) => (["incomplete", "duplicate"].includes(M.choiceProblem(c)) ? i + 1 : 0)).filter(Boolean);
      const error = $("save-error");
      if (numbers.length) {
        error.textContent = `Fix the answer options on card ${numbers.join(", ")}: enter three different ones, or clear all three.`;
        error.hidden = false;
        return;
      }
      if (decks.length >= M.LIMITS.decks) return toast(`A library holds up to ${M.LIMITS.decks} decks.`);
      const id = newId("u");
      decks.push({ id, name: gen.name.trim(), created: M.TODAY, sample: false,
        cards: gen.cards.map((c) => ({ id: newId(id), front: c.front, back: c.back, confidence: c.confidence, report: c.report,
          distractors: c.distractors && c.distractors.some(Boolean) ? trimmed(c.distractors) : undefined, ...M.fresh() })) });
      gen = { status: "saved", cards: [], savedId: id };
      persist();
      render(true);
    },
    "draft-remove": (el) => {
      gen.cards = gen.cards.filter((c) => c.id !== el.dataset.id);
      gen.trimmed = true;
      render(true);
    },
    "draft-toggle": (el) => { const { card } = findCard(el.dataset.id); card.open = !el.parentElement.open; },
    "draft-reuse": (el) => {
      const { card } = findCard(el.dataset.id);
      card.distractors = card.stash;
      delete card.stash;
      card.writtenFor = [card.front, card.back];
      card.stale = false;
      showDraftOptions(card);
    },
    "draft-regen": (el) => {
      const { card } = findCard(el.dataset.id);
      if (!card.previous) card.previous = { front: card.front, back: card.back, distractors: card.distractors, writtenFor: card.writtenFor };
      card.back = card.previous.back + " (Example of a regenerated answer.)";
      card.distractors = undefined;
      card.stale = false;
      delete card.stash;
      card.writtenFor = [card.front, card.back];
      render();
      toast("Card regenerated. Keep it or restore the original.");
    },
    "draft-restore": (el) => { const { card } = findCard(el.dataset.id); Object.assign(card, card.previous); delete card.previous; delete card.stash; card.stale = false; render(); },
    "draft-accept": (el) => { delete findCard(el.dataset.id).card.previous; render(); },

    report: (el) => {
      const { d, card } = findCard(el.dataset.id);
      if (d && d.sample) {
        openDialog("Sample card", `<p>Reports on sample cards aren't kept. You can report cards in your own decks.</p><div class="row end"><button class="btn primary" data-action="close">Close</button></div>`);
        return;
      }
      openDialog("Report an incorrect card",
        `<p class="muted">${esc(card.front)}</p>
         <label class="field"><span>What's wrong with it?</span><textarea id="report-reason" rows="3" placeholder="For example: the date is wrong">${esc(card.report ? card.report.reason : "")}</textarea></label>
         <p class="small muted">The reason is kept in your workspace and used if you regenerate the card.</p>
         <p class="note error small" id="report-error" role="alert" hidden>Say what's wrong first.</p>
         ${card.report ? `<div class="row"><button class="btn quiet danger" data-action="report-remove" data-id="${card.id}">Remove report</button></div>` : ""}
         ${dialogActions("report-send", "Mark incorrect", `data-id="${card.id}"`)}`);
    },
    "report-send": (el) => {
      const reason = $("report-reason").value.trim();
      if (!reason) { $("report-error").hidden = false; return; }
      const { d, card } = findCard(el.dataset.id);
      card.report = { reason, date: M.TODAY };
      closeDialog();
      render();
      if (d) persist("Card marked incorrect.");
    },
    "report-remove": (el) => {
      const { d, card } = findCard(el.dataset.id);
      delete card.report;
      closeDialog();
      render();
      if (d) persist("Report removed.");
    },

    "search-clear": () => { search = ""; render(); },
    study: (el) => chooseMode(el.dataset.id),
    start: (el) => {
      const d = findDeck(el.dataset.id);
      const mode = dialog.querySelector('[name="mode"]:checked').value;
      const scope = dialog.querySelector('[name="scope"]:checked').value;
      let cards = d.cards.filter((c) => scope === "all" || M.isDue(c));
      if (mode === "choice") cards = eligible(cards);
      if (!cards.length) { $("start-error").hidden = false; return; }
      startSession(d.id, mode, cards.map((c) => c.id));
    },
    menu: (el) => {
      const d = findDeck(el.dataset.id);
      openDialog(esc(d.name), `<div class="menu">
        <a class="btn" href="#deck-${d.id}" data-action="close">View and edit cards</a>
        <button class="btn" data-action="deck-rename" data-id="${d.id}">Rename</button>
        <button class="btn" data-action="deck-export" data-id="${d.id}">Export</button>
        <button class="btn danger" data-action="deck-delete" data-id="${d.id}">Delete</button></div>`);
    },
    "deck-new": () => {
      if (decks.length >= M.LIMITS.decks) return toast(`A library holds up to ${M.LIMITS.decks} decks.`);
      openDialog("Create empty deck", `<label class="field"><span>Deck name</span><input id="name-input" maxlength="80"></label>${dialogActions("deck-name-save", "Create deck", 'data-id=""')}`);
    },
    "deck-rename": (el) => openDialog("Rename deck", `<label class="field"><span>Deck name</span><input id="name-input" maxlength="80" value="${esc(findDeck(el.dataset.id).name)}"></label>${dialogActions("deck-name-save", "Rename", `data-id="${el.dataset.id}"`)}`),
    "deck-name-save": (el) => {
      const name = $("name-input").value.trim();
      if (!name) return $("name-input").focus();
      closeDialog();
      if (el.dataset.id) {
        findDeck(el.dataset.id).name = name;
        render();
        persist("Deck renamed.");
      } else {
        const id = newId("n");
        decks.push({ id, name, cards: [], created: M.TODAY, sample: false });
        location.hash = "#deck-" + id;
        persist("Deck created.");
      }
    },
    "deck-export": (el) => openExport(findDeck(el.dataset.id)),
    "export-library": () => openExport(),
    download: () => toast("Prototype: no file is downloaded."),
    copy: () => {
      const box = $("export-text");
      box.select();
      (navigator.clipboard ? navigator.clipboard.writeText(box.value) : Promise.reject())
        .then(() => toast("Copied."), () => toast("Copying was blocked. The text is selected: press Ctrl+C."));
    },
    import: openImport,
    "import-pick": (el) => {
      const problems = {
        damaged: "That file isn't a flashcard export, or it's damaged. Nothing changed.",
        newer: "That file was made by a newer version of the app. Make a copy of the newer app to import it. Nothing changed.",
      };
      if (problems[el.dataset.id]) {
        $("import-error").textContent = problems[el.dataset.id];
        $("import-error").hidden = false;
      } else if (el.dataset.id === "backup" && !decks.length) {
        $("import-error").textContent = "There's nothing in this library to back up yet.";
        $("import-error").hidden = false;
      } else previewImport(el.dataset.id === "other" ? M.otherCopyFile() : M.buildExport(decks.filter((d) => !d.progressMissing), sessions));
    },
    "import-commit": commitImport,
    "deck-delete": (el) => {
      const d = findDeck(el.dataset.id);
      openDialog("Delete this deck?", `<p><strong>${esc(d.name)}</strong> and its ${plural(d.cards.length, "card")} will be removed. This can't be undone. Past sessions stay in Progress.</p>
        ${dialogActions("deck-delete-yes", "Delete deck", `data-id="${d.id}"`, "danger")}`);
    },
    "deck-delete-yes": (el) => {
      const d = findDeck(el.dataset.id);
      sessions.forEach((s) => { if (s.deckId === d.id) s.deckName = d.name; });
      decks = decks.filter((x) => x !== d);
      if (study && study.deckId === d.id) study = null;
      closeDialog();
      if (location.hash === "#decks") render(true); else location.hash = "#decks";
      persist("Deck deleted.");
    },

    "progress-reset": (el) => {
      const d = findDeck(el.dataset.id);
      openDialog("Start progress again?", `<p>Every card in <strong>${esc(d.name)}</strong> becomes new. Past sessions stay in Progress. If you have a backup, import it instead.</p>
        ${dialogActions("progress-reset-yes", "Start again", `data-id="${d.id}"`, "danger")}`);
    },
    "progress-reset-yes": (el) => {
      const d = findDeck(el.dataset.id);
      d.cards.forEach((c) => Object.assign(c, M.fresh()));
      delete d.progressMissing;
      closeDialog();
      render(true);
      persist(`Progress started again for ${d.name}.`);
    },
    "orphan-remove": () => openDialog("Remove leftover progress?", `<p>This removes card progress that has no cards. Past sessions stay in Progress.</p>${dialogActions("orphan-remove-yes", "Remove", "", "danger")}`),
    "orphan-remove-yes": () => {
      sessions.forEach((s) => { if (s.orphanDemo) s.kept = true; });
      closeDialog();
      render(true);
      persist("Leftover progress removed.");
    },

    "card-menu": (el) => {
      const { card } = findCard(el.dataset.id);
      openDialog("Card options", `<p class="muted">${esc(card.front)}</p><div class="menu">
        <button class="btn" data-action="card-edit" data-id="${card.id}" data-deck="${el.dataset.deck}">Edit</button>
        <button class="btn" data-action="card-regen" data-id="${card.id}">Regenerate</button>
        <button class="btn" data-action="report" data-id="${card.id}">Report as incorrect</button>
        <button class="btn danger" data-action="card-delete" data-id="${card.id}">Delete</button></div>`);
    },
    "card-add": (el) => openEditor(el.dataset.id),
    "card-edit": (el) => openEditor(el.dataset.deck, el.dataset.id),
    "options-reuse": () => {
      setOptions(editing.orig.options);
      editing.stale = false;
      editing.reviewed = true;
      $("edit-stale").hidden = true;
      editorStatus();
    },
    "options-generate": () => {
      const v = editorValues();
      const error = $("edit-error");
      error.hidden = true;
      if (!v.front || !v.back) {
        error.textContent = "Write the question and answer first.";
        error.hidden = false;
        return;
      }
      const token = editing, outcome = $("outcome").value;
      const button = $("options-generate");
      button.disabled = true;
      button.textContent = "Generating…";
      $("edit-note").textContent = "";
      setTimeout(() => {
        if (editing !== token || !dialog.open || !$("options-generate")) return;
        button.disabled = false;
        button.textContent = "Generate answer options";
        if (outcome !== "ok") {
          error.textContent = GENERATION_ERRORS[outcome].join(" ");
          error.hidden = false;
          return;
        }
        setOptions(M.suggest(v.front, v.back));
        editing.stale = false;
        editing.reviewed = true;
        $("edit-stale").hidden = true;
        $("edit-note").textContent = "Example options from the prototype, not from AI. Check them before saving.";
        editorStatus();
      }, 700);
    },
    "card-save": () => {
      const { deckId, cardId } = editing;
      editorTextChanged();
      const v = editorValues();
      const error = $("edit-error");
      const fail = (text) => { error.textContent = text; error.hidden = false; };
      if (!v.front || !v.back) return fail("The front and back both need text.");
      const problem = M.choiceProblem({ back: v.back, distractors: v.options.some(Boolean) ? v.options : [] });
      if (problem && problem !== "none") return fail(PROBLEMS[problem]);
      const card = cardId ? findCard(cardId).card : null;
      // a studied card whose text changed: ask what kind of change it was
      if (card && card.state !== "new" && (card.front !== v.front || card.back !== v.back)) {
        editing.pending = { ...v, reviewed: editing.reviewed };
        openDialog("What kind of change is this?",
          `<p>You've studied this card. A small correction keeps its progress. If the meaning changed, start it again.</p>
           <p class="small muted">Past sessions stay in Progress either way.</p>
           <div class="menu"><button class="btn" data-action="edit-keep">Small correction: keep progress</button>
           <button class="btn" data-action="edit-reset">Meaning changed: reset progress</button>
           <button class="btn quiet" data-action="edit-back">Back to editing</button></div>`);
        return;
      }
      applyCard(deckId, cardId, v, false);
    },
    "edit-keep": () => applyCard(editing.deckId, editing.cardId, editing.pending, false),
    "edit-reset": () => applyCard(editing.deckId, editing.cardId, editing.pending, true),
    "edit-back": () => openEditor(editing.deckId, editing.cardId, editing.pending),
    "card-regen": (el) => {
      const { card } = findCard(el.dataset.id);
      openDialog("Regenerated card", `<div class="field"><span>Current answer</span><p>${esc(card.back)}</p></div>
        <div class="field"><span>New answer (example)</span><p>${esc(card.back)} (Example of a regenerated answer.)</p></div>
        ${card.report ? `<p class="small muted">Your report is sent with the request: “${esc(card.report.reason)}”</p>` : ""}
        <p class="note warn small">Using the new answer resets this card's progress and clears its answer options.</p>
        <div class="row end"><button class="btn" data-action="close">Keep current</button><button class="btn primary" data-action="card-regen-accept" data-id="${card.id}">Use new</button></div>`);
    },
    "card-regen-accept": (el) => {
      const { card } = findCard(el.dataset.id);
      Object.assign(card, M.fresh(), { back: card.back + " (Example of a regenerated answer.)", distractors: undefined });
      delete card.report;
      cardChanged(card.id);
      closeDialog();
      render();
      persist("Card replaced.");
    },
    "card-delete": (el) => {
      openDialog("Delete this card?", `<p>${esc(findCard(el.dataset.id).card.front)}</p>${dialogActions("card-delete-yes", "Delete card", `data-id="${el.dataset.id}"`, "danger")}`);
    },
    "card-delete-yes": (el) => {
      const { d } = findCard(el.dataset.id);
      d.cards = d.cards.filter((c) => c.id !== el.dataset.id);
      cardChanged(el.dataset.id);
      closeDialog();
      render(true);
      persist("Card deleted.");
    },

    flip: () => { study.flipped = !study.flipped; render(); $("flashcard").focus(); },
    pick: (el) => {
      const id = study.order[study.index];
      if (study.answers[id]) return;
      const card = liveCard(id);
      const picked = Number(el.dataset.i);
      const correct = choicesFor(card)[picked] === card.back;
      commit(card, { picked, correct, rating: correct ? null : "again" });
      render();
      if ($("continue")) $("continue").focus();
    },
    rate: (el) => rate(el.dataset.rating),
    prev: () => study.index && goTo(study.index - 1),
    next: advance,
    exit: () => { location.hash = "#decks"; },
    // everything answered was recorded when it was answered
    "session-discard": () => { study = null; render(true); },
    "again-missed": () => startSession(study.deckId, study.mode,
      study.order.filter((id) => study.answers[id] && !study.answers[id].correct && liveCard(id) && (study.mode !== "choice" || M.validChoices(liveCard(id))))),

    "retry-save": flush,
    "workspace-retry": () => setWorkspace("ready"),
  };

  /* ---------- events ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || el.disabled) return;
    if (el.dataset.action === "skip") e.preventDefault();
    actions[el.dataset.action](el);
  });

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.id === "material") {
      draft.text = el.value;
      $("counter").textContent = counterText();
      const button = $("generate");
      if (button) button.disabled = !canGenerate();
    } else if (el.id === "count") {
      draft.count = Number(el.value);
      $("count-out").innerHTML = `<strong>${draft.count}</strong>`;
    } else if (el.id === "focus") draft.focus = el.value;
    else if (el.id === "deck-name") { gen.name = el.value; $("gen-save").disabled = !el.value.trim() || !gen.cards.length; }
    else if (el.dataset.card) findCard(el.dataset.card).card[el.dataset.side] = el.value;
    else if (el.dataset.draft) {
      const { card } = findCard(el.dataset.draft);
      const options = [0, 1, 2].map((n) => $(`opt-${card.id}-${n}`).value);
      card.distractors = options.some((v) => v.trim()) ? options : undefined;
      // options typed after a text change are the user's own for the new text
      card.writtenFor = [card.front, card.back];
      card.stale = false;
      delete card.stash;
      $("stale-" + card.id).hidden = true;
      $("status-" + card.id).innerHTML = optionStatus(card);
    } else if (/^edit-d\d$/.test(el.id)) { editing.reviewed = true; editing.stale = false; $("edit-stale").hidden = true; editorStatus(); }
    else if (el.id === "edit-back") editorStatus();
    else if (el.id === "search") { search = el.value; $("deck-results").innerHTML = deckResults(); }
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.name === "source") { draft.source = el.value; if (el.value === "topic") draft.text = draft.text.slice(0, 200); render(); }
    else if (el.name === "difficulty") draft.difficulty = el.value;
    else if (el.name === "detail") draft.detail = el.value;
    else if (el.name === "range") { range = Number(el.value); render(); }
    else if (el.id === "sort") { sort = el.value; render(); }
    else if (el.id === "edit-front" || el.id === "edit-back") editorTextChanged();
    else if (el.dataset.card) draftTextChanged(findCard(el.dataset.card).card);
    else if (el.id === "workspace") setWorkspace(el.value);
    else if (el.id === "persona") {
      reset(el.value);
      $("workspace").value = "ready";
      history.replaceState(null, "", location.pathname + location.search);
      render(true);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (route().page !== "study-session" || !study || study.done || dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches("input, textarea, select")) return;
    const choice = study.mode === "choice";
    const answer = study.answers[study.order[study.index]];
    const key = e.key.toLowerCase();
    if (key === "escape") actions.exit();
    else if (key === "arrowright") advance();
    else if (key === "arrowleft") actions.prev();
    else if ((key === " " || key === "enter") && !choice) {
      if (e.target.matches("button, a") && e.target.id !== "flashcard") return;
      e.preventDefault();
      actions.flip();
    } else if (choice && !answer && "1234".includes(key)) actions.pick({ dataset: { i: Number(key) - 1 } });
    else if (choice && "ahge".includes(key)) rate(RATINGS["ahge".indexOf(key)][0]);
    else if (!choice && study.flipped && "1234".includes(key)) rate(RATINGS[Number(key) - 1][0]);
  });

  // hover and focus tooltips for chart marks
  function showTip(el) {
    const tip = $("tip");
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const box = el.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, box.left + box.width / 2 - tip.offsetWidth / 2)) + "px";
    tip.style.top = Math.max(8, box.top - tip.offsetHeight - 6) + "px";
  }
  for (const type of ["pointerover", "focusin"]) document.addEventListener(type, (e) => {
    const el = e.target.closest("[data-tip]");
    if (el) showTip(el); else $("tip").hidden = true;
  });
  addEventListener("scroll", () => { $("tip").hidden = true; }, { passive: true });

  // Appearance: follows the system until the toggle sets data-theme. Held in
  // memory only, so every new launch starts from the system setting again.
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => {
    const chosen = document.documentElement.dataset.theme;
    return chosen ? chosen === "dark" : systemDark.matches;
  };
  function syncThemeButton() {
    const label = isDark() ? "Switch to light appearance" : "Switch to dark appearance";
    const button = $("theme-toggle");
    button.setAttribute("aria-label", label);
    button.title = label;
    button.dataset.icon = isDark() ? "sun" : "moon";
  }
  actions.theme = () => { document.documentElement.dataset.theme = isDark() ? "light" : "dark"; syncThemeButton(); };
  systemDark.addEventListener("change", syncThemeButton);

  addEventListener("hashchange", () => { closeDialog(); render(true); scrollTo(0, 0); });

  $("version").textContent = `AI Flashcards · version ${M.APP_VERSION} (design prototype)`;
  syncThemeButton();
  reset("returning");
  $("persona").value = persona;
  $("workspace").value = workspace;
  render();
})();
