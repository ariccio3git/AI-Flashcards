// The page: buttons, instructions and results. Loading it writes nothing.
// Test code, not part of the app.
(function () {
  "use strict";

  const { createDiagnosis, PLACES } = TD11.diagnosis;
  const { TESTS } = TD11.judge;
  const { markIn, markInIndexedDb, surroundings } = TD11.browser;
  const { ACCEPTED } = Flashcards.maintenance;
  const at = (id) => document.getElementById(id);
  const claude = window.claude || null;
  // Real evidence comes from a hosted page on a platform that does not call itself simulated.
  const hosted = location.protocol === "https:" && !/^(localhost|127\.|\[)/.test(location.hostname);
  const kind = hosted && claude && !claude.simulated ? "platform" : "simulated";
  const settings = (kind === "simulated" && claude && claude.simulated) || {};
  const load = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => (n % 36).toString(36)).join("");
  const el = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text, ...(className ? { className } : {}) });
  let diagnosis = null;
  let ready = false;
  let busy = false;
  let last = [];

  // A code is shown large, apart from the instructions that follow it.
  function say(text) {
    const [, code, rest] = /^CODE (\S+)\. ([^]*)$/.exec(text) || [null, "", text];
    at("code").textContent = code;
    at("code").hidden = !code;
    at("now").textContent = rest;
  }
  function ask(question, answers) {
    say(question);
    return new Promise((resolve) => {
      at("question").replaceChildren(...answers.map((text) => {
        const button = el("button", text);
        button.addEventListener("click", () => { at("question").hidden = true; at("question").replaceChildren(); resolve(text); });
        return button;
      }));
      at("question").hidden = false;
    });
  }
  // Resolves to a valid code, or to null if there is none.
  function askCode(question, valid) {
    say(question);
    at("typed").value = "";
    at("code-entry").hidden = false;
    return new Promise((resolve) => {
      const end = (value) => { at("code-entry").hidden = true; resolve(value); };
      at("use-code").onclick = () => (valid(at("typed").value) ? end(at("typed").value) : say("This code does not fit this test. Check the digits, or press “I have no code”."));
      at("no-code").onclick = () => end(null);
    });
  }

  function show() {
    at("place").disabled = at("open").disabled = ready || busy;
    for (const button of [at("refresh"), at("copy"), ...at("tests").querySelectorAll("button")]) button.disabled = !ready || busy;
    const waiting = diagnosis?.evidence()?.unsaved() || 0;
    at("kept").textContent = !ready ? "" : waiting ? `${waiting} records are not stored yet. Keep this page open.` : "All records are stored on the platform.";
  }
  async function during(work) {
    if (busy) return;
    busy = true;
    show();
    // The screen has to stay on: a hidden page is stopped by the device.
    try { await navigator.wakeLock.request("screen"); } catch { /* the person keeps it on */ }
    try {
      const text = await work();
      if (text) say(text);
      if (ready) await results();
    } catch (error) {
      say(diagnosis?.evidence() ? diagnosis.evidence().redact(error.message) : String(error.message));
    }
    busy = false;
    show();
  }

  async function results() {
    last = await diagnosis.results();
    at("results").replaceChildren(...last.flatMap(({ name, tests, finding }) => {
      const list = el("ul", "");
      list.append(...tests.map((one) => {
        const row = el("li", "");
        row.append(el("strong", one.result, { Pass: "good", Fail: "bad" }[one.result] || "warn"), ` ${one.id} ${one.title}`, el("div", one.why, "muted"));
        return row;
      }));
      return [el("h3", name), ...finding.map((text) => el("p", text)), list];
    }));
  }
  const report = () => [
    `Unsaved work diagnosis (TD-11), build ${TD11.build.id}, source ${TD11.build.source}`,
    kind === "platform" ? "REAL PLATFORM EVIDENCE" : "SIMULATED. Says nothing about the real platform.",
    ...last.flatMap(({ name, tests, finding }) => ["", name, ...finding, ...tests.map((one) => `${one.id} ${one.result}: ${one.title}. ${one.why}${one.attempts.length > 1 ? ` (${one.attempts.length} attempts)` : ""}`)]),
    "", "RECORDS", JSON.stringify(last.map(({ place, records }) => ({ place, records }))),
  ].join("\n");

  at("build").textContent = `${TD11.build.id}, source ${TD11.build.source}`;
  at("kind").textContent = kind === "platform" ? "Real platform" : "SIMULATED";
  const locked = ACCEPTED.compaction === false && ACCEPTED.purge === false;
  at("locks").textContent = locked ? "Both production locks closed" : "A PRODUCTION LOCK IS OPEN";
  at("locks").className = locked ? "good" : "bad";
  at("place").append(...Object.entries(PLACES).map(([value, { name }]) => Object.assign(el("option", name), { value })));
  at("tests").append(...TESTS.map(({ id, title }) => {
    const row = el("li", "");
    const button = el("button", `${id}: start or continue`);
    button.addEventListener("click", () => during(() => diagnosis.test(id)));
    row.append(el("div", `${id} ${title}`), button);
    return row;
  }));

  at("open").addEventListener("click", () => during(async () => {
    const place = at("place").value;
    if (!place) return "Choose where this page is open first.";
    if (!claude) return "There is no platform storage here.";
    say("Checking the storage. This can take a minute.");
    diagnosis = createDiagnosis({
      claude, page: window, boot: TD11.boot, local: () => window.localStorage, where: surroundings(window), place, load, build: TD11.build.id, kind, say, ask, askCode,
      marks: { local: markIn(() => window.localStorage), session: markIn(() => window.sessionStorage), indexedDb: markInIndexedDb(() => window.indexedDB) },
      reload: () => location.reload(), online: () => navigator.onLine, onChange: show, ...settings,
    });
    await diagnosis.preflight();
    ready = true;
    return "Ready.";
  }));
  at("refresh").addEventListener("click", () => during(async () => "Results read."));
  at("copy").addEventListener("click", async () => {
    const box = at("report");
    await during(async () => "Reading the results.");
    box.value = report();
    box.hidden = false;
    try {
      await navigator.clipboard.writeText(box.value);
      say("The report is copied. Paste it into a file outside this page.");
    } catch {
      box.focus();
      box.select();
      say("The report is selected below. Copy it yourself.");
    }
  });
  show();
})();
