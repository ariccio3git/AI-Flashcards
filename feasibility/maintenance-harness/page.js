// The page: buttons, instructions and results. Loading it touches no storage.
// Test code, not part of the app.
(function () {
  "use strict";

  const { createHarness, AUTO } = MH.scenarios;
  const { TESTS, OUTSIDE, judge, label } = MH.judge;
  const { ACCEPTED } = Flashcards.maintenance;
  const at = (id) => document.getElementById(id);
  const claude = window.claude || null;
  // Real evidence comes from a hosted page on a platform that does not call itself simulated.
  const hosted = location.protocol === "https:" && !/^(localhost|127\.|\[)/.test(location.hostname);
  const kind = hosted && claude && !claude.simulated ? "platform" : "simulated";
  const settings = (kind === "simulated" && claude && claude.simulated) || {};
  const load = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => (n % 36).toString(36)).join("");
  let local = null;
  try { local = window.localStorage; } catch { /* not offered here */ }
  let harness = null;
  let ready = false;
  let busy = false;
  let last = null;

  const say = (text) => { at("now").textContent = text; };
  const el = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text, ...(className ? { className } : {}) });
  const remember = (key, value) => { try { if (value === undefined) return local.getItem(key); local.setItem(key, value); } catch { /* convenience only */ } return null; };

  function ask(question, answers) {
    say(question);
    return new Promise((resolve) => {
      at("question").replaceChildren(...answers.map((text) => {
        const button = el("button", text);
        button.addEventListener("click", () => { at("question").hidden = true; at("question").replaceChildren(); say("Checking."); resolve(text); });
        return button;
      }));
      at("question").hidden = false;
    });
  }

  function show() {
    const laptop = at("device").value === "laptop";
    at("device").disabled = at("run").disabled = at("open").disabled = ready || busy;
    for (const id of ["auto", "assist", "refresh", "copy", "plan"]) at(id).disabled = !ready || busy;
    at("stop").disabled = !busy;
    at("assist-row").hidden = at("again-row").hidden = !laptop;
    at("auto").textContent = laptop ? "Run the automatic tests" : "Join the automatic tests";
    at("guided-hint").textContent = laptop ? "First the automatic tests. Then press the button here and do the tests on the iPhone." : "First the automatic tests. Then the laptop has to be helping.";
    for (const row of at("guided").children) {
      row.hidden = !(TESTS.find((one) => one.id === row.dataset.id).needs[laptop ? "laptop" : "iphone"] && (!laptop || ["H4", "H5"].includes(row.dataset.id)));
      row.querySelector("button").disabled = !ready || busy;
    }
    const waiting = harness?.evidence()?.unsaved() || 0;
    at("kept").textContent = !ready ? "" : waiting ? `${waiting} records are not stored yet. Keep this page open.` : "All records are stored on the platform.";
  }

  // The screen has to stay on: a hidden page is stopped by the device.
  async function awake() {
    try {
      await navigator.wakeLock.request("screen");
      at("wake").textContent = "The screen stays on by itself.";
    } catch {
      at("wake").textContent = "Turn the screen's auto-lock off for the time of the tests.";
    }
  }
  document.addEventListener("visibilitychange", () => { if (busy && document.visibilityState === "visible") awake(); });

  async function during(work) {
    if (busy) return;
    busy = true;
    show();
    awake();
    try {
      const text = await work();
      if (text) say(text);
    } catch (error) {
      say(harness?.evidence() ? harness.evidence().redact(error.message) : String(error.message));
    }
    busy = false;
    if (ready) await results().catch(() => {});
    show();
  }

  async function results() {
    last = await harness.results(judge);
    at("results").replaceChildren(...last.tests.map((one) => {
      const row = el("li", "");
      const word = el("strong", label(one), { Pass: "good", Fail: "bad" }[one.result] || "warn");
      row.append(word, ` ${one.id} ${one.title}`);
      if (one.why) row.append(el("div", one.why, "muted"));
      return row;
    }));
    return last;
  }
  function report() {
    const count = (result) => last.tests.filter((one) => one.result === result).length;
    return [
      `Maintenance test harness, build ${MH.build.id}, source ${MH.build.source}`,
      kind === "platform" ? "REAL PLATFORM EVIDENCE" : "SIMULATED. Says nothing about the real platform.",
      `Run ${harness.evidence().run}, reported by the ${harness.evidence().device}. ${last.records.length} records in storage.`,
      `Pass ${count("Pass")}, Fail ${count("Fail")}, Not Tested ${count("Not Tested")}`, "",
      ...last.tests.map((one) => `${one.id} ${label(one)}: ${one.title} [${one.covers}]${one.attempts.length > 1 ? `, ${one.attempts.length} attempts` : ""}${one.why ? `\n   ${one.why}` : ""}`), "",
      ...OUTSIDE.map((one) => `${one.id} Not Tested: ${one.why}`),
    ].join("\n");
  }

  at("build").textContent = `${MH.build.id}, source ${MH.build.source}`;
  at("kind").textContent = kind === "platform" ? "Real platform" : "SIMULATED";
  const locked = ACCEPTED.compaction === false && ACCEPTED.purge === false;
  at("locks").textContent = locked ? "Both production locks closed" : "A PRODUCTION LOCK IS OPEN";
  at("locks").className = locked ? "good" : "bad";
  at("device").value = remember("mh-device") || "";
  at("run").value = remember("mh-run") || "1";
  at("device").addEventListener("change", show);
  at("guided").append(...TESTS.filter((one) => !one.auto).map((one) => {
    const row = el("li", "");
    row.dataset.id = one.id;
    const button = el("button", `${one.id}: start or continue`);
    button.addEventListener("click", () => during(() => harness.guided(one.id, judge)));
    row.append(el("div", `${one.id} ${one.title}`), button);
    return row;
  }));
  at("again").append(...TESTS.map((one) => Object.assign(el("option", `${one.id} ${one.title}`), { value: one.id })));
  at("outside").append(...OUTSIDE.map((one) => {
    const row = el("li", "");
    row.append(el("strong", one.id), ` ${one.why}`);
    return row;
  }));

  at("open").addEventListener("click", () => during(async () => {
    const device = at("device").value;
    if (!device) return "Choose the device first.";
    if (!claude) return "There is no platform storage here.";
    if (!locked) return "A production maintenance lock is open. Nothing may run.";
    say("Checking the storage. This can take a minute.");
    remember("mh-device", device);
    remember("mh-run", at("run").value);
    harness = createHarness({ claude, page: window, browserStorage: local, run: at("run").value, device, load, build: MH.build.id, kind, say, ask, online: () => navigator.onLine, onChange: show, ...settings });
    await harness.preflight();
    ready = true;
    return "Ready.";
  }));
  at("auto").addEventListener("click", () => during(() => harness.automatic(judge)));
  at("assist").addEventListener("click", () => during(() => harness.assist()));
  at("stop").addEventListener("click", () => { harness.stop(); say("Stopping at the next safe point."); });
  at("refresh").addEventListener("click", () => during(async () => "Results read."));
  at("plan").addEventListener("click", () => during(async () => {
    const id = at("again").value;
    if (AUTO.includes(id)) return harness.automatic(judge, { ids: [id] });
    const { attempts } = await harness.plan([id]);
    return `${id} has a new attempt: ${attempts[id]}.`;
  }));
  at("copy").addEventListener("click", async () => {
    const box = at("report");
    await during(async () => "Reading the results.");
    box.value = last ? report() : "";
    box.hidden = false;
    try {
      await navigator.clipboard.writeText(box.value);
      say("The report is copied.");
    } catch {
      box.focus();
      box.select();
      say("The report is selected below. Copy it yourself.");
    }
  });
  show();
})();
