// The page around the two tests: setup, controls, results, logs and reports. It judges
// nothing itself. Feasibility test code, not part of the application.
(function () {
  "use strict";

  const { timeReference: T, td03: { createTd03 }, pv10: { createPv10, GAPS }, simulated } = window.StageC;
  const { createWorkspace } = window.Flashcards.workspace;
  const BUILD = window.StageC.build;
  const $ = (id) => document.getElementById(id);
  const make = (tag, props = {}, ...children) => {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
  };

  // Anything but a published page is a rehearsal: its marks never count as results.
  const HOSTED = location.protocol === "https:" && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
  const CLIENT = Array.from({ length: 6 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("");
  const mono = () => performance.now();
  const wall = () => Date.now();
  const delay = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const status = () => ({ online: navigator.onLine !== false, visible: document.visibilityState !== "hidden" });

  /* ---------- kept in this browser, for each test apart ---------- */

  let browserStorage = true;
  const box = (name) => {
    const key = `stage-c-harness.${name}`;
    return {
      load() {
        try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
      },
      save(value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch { browserStorage = false; }
      },
    };
  };
  const setup = box("setup");
  const chosen = { device: "", run: "1", ...setup.load() };
  // Results of another build are not results of this one, and a new run of PV-10 starts
  // with new data, so with new results.
  const kept = Object.fromEntries(["td03", "pv10"].map((name) => {
    const [marks, evidence, lines] = ["marks", "evidence", "log"].map((part) => box(`${BUILD.id}.${name}${name === "pv10" ? `.run${chosen.run}` : ""}.${part}`));
    return [name, { marks, evidence, lines, results: marks.load() || {}, log: lines.load() || [] }];
  }));

  /* ---------- log and messages ---------- */

  let uid = null;
  const redact = (text) => (uid ? String(text).split(uid).join("<user>") : String(text));
  // The device time can be wrong on purpose, so the monotonic time is there too.
  const stamp = (text) => `${new Date(wall()).toISOString()} +${(mono() / 1000).toFixed(3)} s ${CLIENT} ${redact(text)}`;
  function log(name, text) {
    for (const one of name === "shared" ? ["td03", "pv10"] : [name]) {
      const { log: lines, lines: store } = kept[one];
      lines.push(stamp(name === "shared" ? `[shared] ${text}` : text));
      if (lines.length > 800) lines.shift();
      store.save(lines);
      const view = $(`${one}-log`);
      if (view) view.textContent = lines.slice(-40).reverse().join("\n");
    }
  }
  function say(text, kind = "") {
    $("last").textContent = redact(text);
    $("last").className = kind;
  }

  /* ---------- running one thing at a time ---------- */

  const ready = { td03: false, pv10: false };
  let busy = false;
  let stopping = false;
  const stopped = () => stopping;
  let td = null;
  let pv = null;

  async function run(label, name, work) {
    if (busy) return;
    busy = true;
    stopping = false;
    refresh();
    say(`${label}: running…`, "warn");
    try {
      const text = await work();
      say(text || `${label}: ${stopping ? "stopped" : "done"}`, stopping ? "warn" : "good");
    } catch (error) {
      say(`${label}: ${error.message}`, "bad");
      log(name, `${label}: ${error.message}`);
    } finally {
      busy = false;
      refresh();
    }
  }

  function ask(text) {
    $("ask-text").textContent = text;
    $("ask").showModal();
    return new Promise((resolve) => {
      const done = (yes) => () => { $("ask").onclose = null; $("ask").close(); resolve(yes); };
      $("ask-yes").onclick = done(true);
      $("ask-no").onclick = done(false);
      $("ask").onclose = () => resolve(false);
    });
  }

  /* ---------- the tests ---------- */

  const take = (purpose) => async () => {
    const { calc } = await td.take(purpose);
    return calc.accepted ? "Reading accepted." : `Reading not used: ${calc.reasons.join(", ")}.`;
  };
  const mark = (kind, next) => async () => {
    if (!td.tracker.mark(kind)) throw new Error("take a reading first; there is no current reference");
    log("td03", `marked: about to ${kind === "clock" ? "change the clock" : "sleep"}`);
    return next;
  };
  const confirmed = (id) => !!(kept.td03.results[id] && kept.td03.results[id].confirmed);
  const only = (...purposes) => td.readings.filter((r) => purposes.includes(r.purpose)).length;

  // needs: what has to be there first. pass, fail, not: the criteria.
  const TESTS = {
    td03: [
      {
        id: "TR-01", title: "Baseline on both devices", device: "Laptop and iPhone, each by itself",
        needs: "Automatic date and time on. Readiness checked.",
        steps: ["Take baseline readings: 5 leases of 1 second, 1 of 10 minutes, and 1 renewal for information.", "Reload the page, check readiness again, and take baseline readings once more.", "Do the same on the other device."],
        expected: "All readings are accepted and within 5 s of the device clock, for both lease lengths.",
        pass: "Every accepted reading is within 5 s, before and after the reload.", fail: "An accepted reading is off by more than 5 s, or the platform's time runs backwards.", not: "Fewer than 5 short and 1 long reading accepted in either load, or the clock is not on automatic time.",
        confirm: "Automatic date and time is on for this device",
        actions: [{ label: "Take baseline readings", primary: true, work: () => td.baseline(stopped) }],
        finding: () => T.baseline(td.readings, { automaticTime: confirmed("TR-01") }),
      },
      {
        id: "TR-02", title: "Wrong device clock", device: "Laptop. The iPhone, on automatic time, is the witness",
        needs: "TR-01 passed on both. Save other work on the laptop first. Changing the clock needs its own approval.",
        steps: ["Laptop: take one reading. Then press “I am about to change the clock”.", "Turn off automatic time and set the clock about 20 minutes ahead. Do not reload and do not let the laptop sleep.", "Back here, take 5 readings with the wrong clock.", "iPhone: take one reading now and check that its difference is within 5 s.", "Laptop: reload, check readiness, and take 5 readings with the wrong clock again.", "Go on with TR-03 to put the clock right."],
        expected: "The readings keep the right time. The device is shown as about 20 minutes ahead, also after the reload.",
        pass: "All accepted readings give the right time, before and after the reload.", fail: "Readings follow the device clock, or run backwards.", not: "The page or the sign-in does not work with the wrong clock, or the clock was not really changed.",
        confirm: "The iPhone showed a difference within 5 s at the same moment",
        actions: [
          { label: "I am about to change the clock", work: mark("clock", "Change the clock now, then come back to this page.") },
          { label: "Take 5 readings with the wrong clock", primary: true, work: () => td.several("wrong-clock", 5, stopped) },
        ],
        finding: () => T.independence(td.readings, td.events, { witness: confirmed("TR-02") }),
      },
      {
        id: "TR-03", title: "Clock change, sleep and return", device: "Laptop: clock and sleep. iPhone: sleep only",
        needs: "TR-01 passed. On the laptop, directly after TR-02.",
        steps: ["Laptop: press “I am about to change the clock” in TR-02 again, turn automatic time back on and choose Sync now. Come back and take a reading after the interruption. The difference must be within 5 s again.", "Take one reading, press “I am about to lock or sleep”, and lock the iPhone or put the laptop to sleep for 10 minutes.", "Come back. The state must be Suspended. Take a reading after the interruption."],
        expected: "Every interruption suspends the reference by itself. Only a new reading restores it.",
        pass: "Each interruption suspended the reference, and a new reading replaced it.", fail: "A jump went unnoticed, or an old reference was shown as current.", not: "The device did not really sleep, or the page was reloaded by the system.",
        actions: [
          { label: "I am about to lock or sleep", work: mark("sleep", "Lock or sleep the device now, for 10 minutes.") },
          { label: "Take a reading after the interruption", primary: true, work: take("interruption") },
        ],
        finding: () => T.interruptions(td.readings, td.events, chosen.device === "iphone" ? ["sleep"] : ["clock", "sleep"]),
      },
      {
        id: "TR-04", title: "Offline and back", device: "Laptop and iPhone, each by itself",
        needs: "TR-01 passed. Automatic time on.",
        steps: ["Take one reading. Then turn on airplane mode, or turn off Wi-Fi and mobile data.", "Press “Connection is off: take a reading” and wait a minute.", "Reconnect, wait until other pages load, and press “Connection is back: take a reading”."],
        expected: "Offline: no reference is available, and nothing is said about the device clock. A late answer is not used. After reconnecting a reading is accepted.",
        pass: "No reading was accepted offline or from a late answer, and one was afterwards.", fail: "A reading was accepted while the connection was off.", not: "The connection was not really off.",
        actions: [
          { label: "Connection is off: take a reading", work: take("offline") },
          { label: "Connection is back: take a reading", primary: true, work: take("reconnected") },
        ],
        finding: () => T.offline(td.readings),
      },
      {
        id: "TR-S", title: "Simulated arithmetic and failures", device: "Any device", local: true,
        needs: "Nothing. It uses made-up clocks and answers, and no storage.",
        steps: ["Run the simulated cases."],
        expected: `All ${simulated.CASES.length} cases are met in this browser.`,
        pass: "All cases met.", fail: "A case is not met.", not: "Not run in this browser. A pass is simulated evidence only.",
        actions: [{ label: "Run the simulated cases", primary: true, always: true, work: async () => {
          const cases = simulated.runAll();
          change("td03", "TR-S", { cases });
          const met = cases.filter((c) => c.ok).length;
          log("td03", `TR-S (simulated): ${met} of ${cases.length} cases met`);
          return `${met} of ${cases.length} simulated cases met.`;
        } }],
        finding: () => {
          const { cases } = kept.td03.results["TR-S"] || {};
          return T.finding(cases ? cases.map((c) => T.check(`${c.id} ${c.title}`, c.ok, c.problem)) : [T.check("The simulated cases were run in this browser", "open")]);
        },
      },
    ],
    pv10: [
      {
        id: "PV10-01", title: "Opening", contract: "disposable, scope", device: "One device, better both", needs: "Readiness checked.",
        steps: ["Open the adapter twice."], expected: "A test area, and a stable scope that does not show the user id.",
        actions: [{ label: "Open the adapter twice", primary: true, work: () => pv.opening() }],
      },
      {
        id: "PV10-02", title: "Saving and reading one document", contract: "missing, round-trip, copies, repeat, whole", device: "One device, better both", needs: "PV10-01.",
        steps: ["Save and read one document."], expected: "It comes back unchanged. Repeating changes nothing. A write replaces the whole document.",
        actions: [{ label: "Save and read one document", primary: true, work: () => pv.basics() }],
      },
      {
        id: "PV10-03", title: "Paging", contract: "complete", device: "One device, better both", needs: "PV10-02. Writes 205 small documents.",
        steps: ["Write and list 205 documents. It stops at exactly one full page first."], expected: "Every document is listed once, with pages of 200 and of 50, in the order of the sort key.",
        actions: [{ label: "Write and list 205 documents", primary: true, ask: "This writes 205 small made-up documents into PV-10's own test area. Run it?", work: () => pv.paging(stopped, (n, all) => say(`Paging: ${n} of ${all} written`, "warn")) }],
      },
      {
        id: "PV10-04", title: "Size and error codes", contract: "size, errors", device: "One device", needs: "PV10-02.",
        steps: ["Provoke the errors that can be caused safely."], expected: "200 KiB is kept whole. A larger document, a wrong path and a refused query fail as invalid_argument.",
        actions: [{ label: "Provoke safe errors", primary: true, work: () => pv.errors() }],
      },
      {
        id: "PV10-05", title: "The production write path", contract: "write-once", device: "One device", needs: "PV10-02.",
        steps: ["Study a made-up deck of 3 cards through the production workspace, and load it in a second one."], expected: "Every document is written once with its own sort key, and the second workspace shows the same deck and history.",
        actions: [{ label: "Study a made-up deck", primary: true, work: () => pv.production() }],
      },
      {
        id: "PV10-06", title: "Reading what the other device saved", contract: "round-trip, parallel", device: "Both, same run", needs: "PV10-02 on both.",
        steps: ["Leave a document on each device.", "Then look for the other device's document on each."], expected: "Each device lists the other's document unchanged.",
        actions: [{ label: "Leave a document", work: () => pv.leave() }, { label: "Look for the other device's document", primary: true, work: () => pv.find() }],
      },
      {
        id: "PV10-07", title: "Subscription", contract: "changes", device: "Both, same run; then swap roles", needs: "PV10-06.",
        steps: ["This device: start listening.", "Other device: add a live document. It must appear here within a minute.", "This device: stop listening.", "Other device: add another live document.", "This device: check after stopping."], expected: "The first is reported unchanged, the second is not reported.",
        actions: [
          { label: "Start listening", primary: true, work: () => pv.listen() }, { label: "Add a live document", work: () => pv.addLive() },
          { label: "Stop listening", work: () => pv.stopListening() }, { label: "Check after stopping", work: () => pv.afterStopping() },
        ],
      },
      {
        id: "PV10-08", title: "Offline: nothing cached or unconfirmed counts as stored", contract: "cached, pending", device: "Laptop and iPhone, each by itself", needs: "PV10-06 on this device. Do not reload during the test.",
        steps: ["Turn the connection off. Press “Read and save while offline”. It can take 2 minutes.", "Reconnect, wait until other pages load, and press “Check after reconnecting”."], expected: "Offline, reading and listing fail as unavailable and the save is not confirmed. Afterwards the save's answer is true.",
        actions: [{ label: "Read and save while offline", primary: true, work: () => pv.offline(status().online) }, { label: "Check after reconnecting", work: () => pv.reconnected() }],
      },
      {
        id: "PV10-09", title: "Removing one document", contract: "delete, changes", device: "Both, same run; then swap roles", needs: "PV10-07: the other device is listening. The owner has approved this removal for the run.",
        steps: ["Other device: start listening (PV10-07).", "This device: create and remove one document.", "Swap roles."], expected: "It is gone, removing it twice succeeds, and the listening device hears of it.",
        actions: [{ label: "Create and remove one document", primary: true, ask: "This creates one made-up document in PV-10's own test area and removes that same document. Nothing else is removed. Run it?", work: () => pv.removal() }],
      },
      {
        id: "PV10-10", title: "Return to the app", contract: "resume", device: "Laptop and iPhone, each by itself", needs: "PV10-01.",
        steps: ["Start watching for the return. Go to another app or tab for a few seconds and come back.", "Stop watching. Go away and come back once more."], expected: "The first return is reported, the second is not.",
        actions: [{ label: "Start watching for the return", primary: true, work: () => pv.watchReturn() }, { label: "Stop watching for the return", work: () => pv.stopReturn() }],
      },
    ],
  };
  for (const test of TESTS.pv10) {
    Object.assign(test, {
      pass: "Every check below is met.", fail: "A check is not met although the connection and the steps were in order.", not: "Not run to the end, or disturbed by the connection.",
      finding: () => pv.finding(test.id),
    });
  }

  /* ---------- results ---------- */

  const findingOf = (name, test) => (name === "pv10" && !pv) || (name === "td03" && !td && !test.local)
    ? { met: false, failed: false, checks: [] } : test.finding();
  const mayPass = (test, found) => found.met && (HOSTED || !!test.local);
  const resultOf = (name, id) => (kept[name].results[id] || {}).result || "Not Tested";
  function change(name, id, values) {
    kept[name].results[id] = { ...kept[name].results[id], ...values };
    kept[name].marks.save(kept[name].results);
  }

  const views = [];
  const WORD = { yes: ["met", "good"], no: ["NOT MET", "bad"], open: ["open", "muted"] };
  const list = (target, checks) => {
    const text = JSON.stringify(checks);
    if (target.dataset.shown === text) return; // keeps a text selection alive
    target.dataset.shown = text;
    target.replaceChildren(...checks.map((c) => make("li", {},
      make("b", { className: WORD[c.state][1], textContent: WORD[c.state][0] }), redact(c.text), c.detail ? make("span", { className: "muted", textContent: ` ${redact(c.detail)}` }) : "")));
  };

  function build(name, test) {
    const panel = make("details", { open: false });
    const heading = make("summary");
    const steps = make("ol", {}, ...test.steps.map((text) => make("li", { textContent: text })));
    const facts = make("dl", {}, ...[["Device", test.device], ["Needs", test.needs], ["Expected", test.expected], ["Pass", test.pass], ["Fail", test.fail], ["Not Tested", test.not], ...(test.contract ? [["Contract", test.contract]] : [])]
      .flatMap(([key, value]) => [make("dt", { textContent: key }), make("dd", { textContent: value })]));
    const buttons = test.actions.map((action) => {
      const button = make("button", { type: "button", textContent: action.label, className: action.primary ? "primary" : "" });
      button.addEventListener("click", async () => {
        if (busy || (action.ask && !(await ask(action.ask)))) return;
        run(action.label, name, action.work);
      });
      return [button, action];
    });
    const checks = make("ul", { className: "checks" });
    const legend = make("legend", { textContent: `${test.id} result` });
    const radios = ["Pass", "Fail", "Not Tested"].map((value) => {
      const radio = make("input", { type: "radio", name: `result-${test.id}`, value });
      radio.addEventListener("change", () => {
        change(name, test.id, { result: value });
        log(name, `${test.id} marked ${value}${HOSTED || test.local ? "" : " in a local rehearsal, which does not count"}`);
        refresh();
      });
      return radio;
    });
    const why = make("p", { className: "muted" });
    const comment = make("textarea", { value: (kept[name].results[test.id] || {}).comment || "" });
    comment.setAttribute("aria-label", `${test.id} comment`);
    comment.placeholder = "What you saw. No names or personal details.";
    comment.addEventListener("input", () => change(name, test.id, { comment: comment.value }));
    const confirm = test.confirm ? make("input", { type: "checkbox", checked: confirmed(test.id) }) : null;
    if (confirm) confirm.addEventListener("change", () => { change(name, test.id, { confirmed: confirm.checked }); refresh(); });
    panel.append(heading, facts, make("h3", { textContent: "Steps" }), steps, make("div", { className: "row" }, ...buttons.map(([b]) => b)),
      ...(confirm ? [make("label", { className: "check" }, confirm, test.confirm)] : []),
      make("h3", { textContent: "What was recorded on this device" }), checks,
      make("fieldset", {}, legend, ...radios.map((radio) => make("label", { className: "check" }, radio, radio.value))), why, comment);
    $(`${name}-cases`).append(panel);

    views.push(() => {
      const found = findingOf(name, test);
      // A pass needs evidence for as long as it stands.
      if (resultOf(name, test.id) === "Pass" && ready[name] && !mayPass(test, found) && !busy) {
        change(name, test.id, { result: "Not Tested" });
        log(name, `${test.id}: the pass was taken back, because the recorded checks no longer meet it`);
      }
      const result = resultOf(name, test.id);
      heading.textContent = `${test.id} ${test.title}: ${result}`;
      list(checks, found.checks.length ? found.checks : [T.check("Nothing recorded yet", "open")]);
      for (const radio of radios) {
        radio.checked = radio.value === result;
        radio.disabled = busy || (radio.value === "Pass" && !mayPass(test, found));
      }
      why.textContent = mayPass(test, found) ? "The recorded checks meet the criteria. You decide."
        : found.failed ? "A recorded check is not met, so Pass is not available."
          : !HOSTED && !test.local ? "Local rehearsal: Pass is not available. This test stays Not Tested until it runs in the published page."
            : "Pass becomes available when every check is met.";
      for (const [button, action] of buttons) button.disabled = busy || !(action.always || ready[name]);
    });
  }

  function reportPanel(name, title) {
    const text = make("textarea", { className: "report", readOnly: true, hidden: true });
    text.setAttribute("aria-label", `${title} report`);
    const copy = make("button", { type: "button", className: "primary", textContent: `Copy the ${title} report` });
    copy.addEventListener("click", async () => {
      text.value = report(name, title);
      text.hidden = false;
      try {
        await navigator.clipboard.writeText(text.value);
        say(`${title} report copied.`, "good");
      } catch {
        text.select();
        say("Copying was blocked. The report is selected; copy it by hand.", "bad");
      }
    });
    const clear = make("button", { type: "button", textContent: `Start ${title} over on this device` });
    clear.addEventListener("click", async () => {
      if (busy || !(await ask(`This clears the ${title} results, evidence and log kept in this browser. Copy the report first. Stored test documents and the other test are not touched. Clear them?`))) return;
      kept[name].results = {};
      kept[name].marks.save({});
      kept[name].log.length = 0;
      if (name === "td03" && td) td.forget();
      else if (name === "pv10" && pv) pv.forget();
      else kept[name].evidence.save(null);
      log(name, "started over");
      location.reload();
    });
    views.push(() => { clear.disabled = busy; });
    $(`${name}-report-panel`).append(make("h3", { textContent: `${title} results and log` }), make("div", { className: "row" }, copy, clear), text,
      make("pre", { id: `${name}-log`, textContent: kept[name].log.slice(-40).reverse().join("\n") }));
  }

  function report(name, title) {
    const lines = [
      `Stage C harness report: ${title} only`,
      `Build ${BUILD.id}; production source ${BUILD.source}; adapter SHA-256 ${BUILD.adapter}`,
      HOSTED ? "Ran in a published page." : "LOCAL REHEARSAL: not platform evidence. Every platform test is Not Tested.",
      `Device ${chosen.device || "not chosen"}; run ${chosen.run}; page ${CLIENT}; ${new Date(wall()).toISOString()} by the device clock`,
      `Browser: ${navigator.userAgent}`,
      `Maintenance: ${locks().map((c) => `${c.text}: ${c.state}`).join("; ")}`,
      name === "td03" ? "Says nothing about PV-10." : "Says nothing about TD-03, PV-11 to PV-16, E17 or E18.",
      "",
      "RESULTS (marked by the tester)",
      ...TESTS[name].map((test) => {
        const { comment, confirmed: yes } = kept[name].results[test.id] || {};
        return `${test.id} ${test.title}: ${resultOf(name, test.id)}${test.confirm ? ` [${yes ? "confirmed" : "not confirmed"}: ${test.confirm}]` : ""}${comment ? ` - ${comment.replace(/\s+/g, " ")}` : ""}`;
      }),
      ...(name === "pv10" ? GAPS.map((gap) => `${gap.id} ${gap.title}: Not Tested. ${gap.why}`) : []),
      "",
      "RECORDED CHECKS (worked out by the page)",
      ...TESTS[name].flatMap((test) => findingOf(name, test).checks.map((c) => `${test.id} ${WORD[c.state][0]}: ${c.text}${c.detail ? ` (${c.detail})` : ""}`)),
    ];
    if (name === "td03") {
      const all = td ? td.readings : (kept.td03.evidence.load() || {}).readings || [];
      const events = td ? td.events : (kept.td03.evidence.load() || {}).events || [];
      lines.push("", "RAW EVIDENCE (as observed, one reading a line)", ...all.map((r) => JSON.stringify({ purpose: r.purpose, load: r.load, raw: r.raw })),
        "", "CALCULATED (assumes that expiry = platform time + lease length)", ...all.map((r) => JSON.stringify({ id: r.raw.id, ...r.calc })),
        "", "INTERRUPTIONS", ...events.map((e) => JSON.stringify(e)));
    }
    return redact([...lines, "", "LOG", ...kept[name].log].join("\n"));
  }

  /* ---------- readiness and locks ---------- */

  // The production code refuses compaction and permanent deletion on anything that is
  // not test storage, whatever is switched on. Shown with a stand-in that has none.
  let lockChecks = null;
  async function tryLocks() {
    let calls = 0;
    const none = () => { calls += 1; throw new Error("the stand-in has no storage"); };
    const ws = createWorkspace({
      adapter: { get: none, set: none, delete: none, list: none, disposable: false },
      today: () => "2027-03-05", appVersion: "stage-c-harness", maintenance: { compaction: true, purge: true, automatic: true },
    });
    const { ACCEPTED } = window.Flashcards.maintenance;
    const [compact, sweep] = [await ws.compact(), await ws.sweep()];
    lockChecks = [
      T.check("Compaction is locked", ACCEPTED.compaction === false && compact.code === "disabled", compact.code),
      T.check("Permanent deletion is locked", ACCEPTED.purge === false && sweep.code === "disabled" && ws.status().canDeleteForever === false, sweep.code),
      T.check("Nothing was called to find out", calls === 0),
    ];
  }
  const locks = () => lockChecks || [T.check("Not checked yet", "open")];
  const locked = () => locks().every((c) => c.state === "yes");

  let gate = [];
  async function checkReadiness() {
    ready.td03 = ready.pv10 = false;
    gate = [];
    const add = (text, ok, detail) => { gate.push(T.check(text, ok, detail)); return ok; };
    const within = (work, ms) => Promise.race([work, delay(ms).then(() => { throw new Error(`no answer in ${ms / 1000} s`); })]);

    let shared = add("Shared: a device is chosen", !!chosen.device);
    shared = add("Shared: compaction and permanent deletion are locked", locked()) && shared;
    let db = null;
    try {
      const use = (what) => (window.claude && window.claude.use ? window.claude.use(what) : null);
      const [store, user] = await within(Promise.all([use("db"), use("user")]), 90000);
      uid = store && user ? await within(user.id(), 30000) : null;
      db = uid ? store : null;
      shared = add("Shared: personal storage is available", !!db, db ? "" : "the platform offers none in this view") && shared;
      if (db) {
        const { metadata } = await within(db.doc(`data/users/${uid}/stage-c-gate`).get(), 30000);
        shared = add("Shared: storage itself answers a read", !!metadata && metadata.fromCache === false) && shared;
      }
    } catch (error) {
      shared = add("Shared: personal storage is available and answers", false, redact(error.message || error.code || error));
    }
    if (shared) {
      if (!td) {
        td = createTd03({
          db, uid, client: CLIENT, device: () => chosen.device, build: BUILD.id, mono, wall, delay, status, redact,
          store: kept.td03.evidence, onChange: refresh, log: (text) => log("td03", text),
        });
      }
      const lease = typeof db.doc(`data/users/${uid}/stage-c-gate`).acquire === "function";
      ready.td03 = add("TD-03 only: leases are offered", lease);
      if (!pv) {
        pv = createPv10({
          claude: window.claude, page: window, run: chosen.run, client: CLIENT, device: () => chosen.device, delay, redact,
          store: kept.pv10.evidence, onChange: refresh, log: (text) => log("pv10", text),
        });
      }
      try {
        await within(pv.open(), 90000);
        ready.pv10 = add("PV-10 only: the production adapter opens its test area", true, pv.testArea);
      } catch (error) {
        add("PV-10 only: the production adapter opens its test area", false, redact(error.message));
      }
    }
    kept.td03.marks.save(kept.td03.results);
    gate.push(T.check(`This browser keeps evidence across a reload${browserStorage ? "" : ": NO. Copy the reports before every reload, and mark TR-01 and TR-02 Not Tested"}`, browserStorage ? "yes" : "open"));
    gate.push(T.check(HOSTED ? "This is the published page" : "Local rehearsal, not the published page: platform tests stay Not Tested", HOSTED ? "yes" : "open"));
    for (const c of gate) log("shared", `readiness: ${WORD[c.state][0]}: ${c.text}${c.detail ? ` (${c.detail})` : ""}`);
    if (!shared) throw new Error("not ready: a shared check failed, so both tests stay Not Tested");
    return `Ready: TD-03 ${ready.td03 ? "yes" : "NO"}, PV-10 ${ready.pv10 ? "yes" : "NO"}.`;
  }

  /* ---------- keeping the view up to date ---------- */

  const signed = (ms) => `${Math.abs(ms / 1000).toFixed(3)} s ${ms >= 0 ? "ahead" : "behind"}`;
  function clock() {
    const now = status();
    $("ref-device").textContent = new Date(wall()).toISOString();
    $("ref-status").textContent = `${now.online ? "online" : "offline"}, page ${now.visible ? "visible" : "hidden"}`;
    const current = td ? td.tracker.current() : { reference: null, why: "none" };
    const latest = td && td.readings.at(-1);
    if (current.reference !== null) {
      $("ref-state").textContent = `Current, from a reading ${Math.round(current.ageMs / 1000)} s ago, ± ${Math.ceil(current.uncertaintyMs)} ms`;
      $("ref-time").textContent = new Date(current.reference).toISOString();
      $("ref-difference").textContent = signed(wall() - current.reference);
    } else {
      $("ref-state").textContent = current.why === "suspended" ? "Suspended: take a new reading before relying on it" : "No reference yet";
      $("ref-time").textContent = "Not available";
      $("ref-difference").textContent = "Not known. This does not mean that the clock is wrong";
    }
    $("ref-last").textContent = !latest ? "None" : latest.calc.accepted ? `Accepted, device ${signed(latest.calc.differenceMs)}` : `Not used: ${latest.calc.reasons.join(", ")}`;
  }

  function refresh() {
    $("locks").textContent = locked() ? "Destructive maintenance disabled" : "MAINTENANCE LOCK NOT CONFIRMED";
    $("locks").className = locked() ? "good" : "bad";
    $("ready").disabled = busy;
    $("stop").disabled = !busy || stopping;
    $("device").disabled = $("run").disabled = busy;
    list($("gate"), gate.length ? gate : [T.check("Not checked since this page was loaded", "open")]);
    list($("maintenance"), locks());
    for (const view of views) view();
    clock();
  }

  function show() {
    const wanted = ["setup", "td03", "pv10"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "setup";
    for (const name of ["setup", "td03", "pv10"]) $(name).hidden = name !== wanted;
    for (const link of document.querySelectorAll("nav a")) {
      if (link.hash === `#${wanted}`) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    scrollTo(0, 0);
  }

  /* ---------- start: reads nothing from storage and writes nothing to it ---------- */

  $("build").textContent = BUILD.id;
  $("where").textContent = HOSTED ? "Published page" : "LOCAL REHEARSAL";
  $("where").className = HOSTED ? "" : "warn";
  $("adapter-version").textContent = `src/storage/artifact-adapter.js at ${BUILD.source}, SHA-256 ${BUILD.adapter}`;
  const reference = { id: "One reading", actions: [{ label: "Take one reading", work: take("interruption") }] };
  const single = make("button", { type: "button", textContent: reference.actions[0].label });
  single.addEventListener("click", () => run(reference.actions[0].label, "td03", reference.actions[0].work));
  views.push(() => { single.disabled = busy || !ready.td03; });
  $("ref-last").closest(".panel").append(make("div", { className: "row" }, single));
  for (const name of ["td03", "pv10"]) for (const test of TESTS[name]) build(name, test);
  reportPanel("td03", "TD-03");
  reportPanel("pv10", "PV-10");
  $("gaps").append(...GAPS.map((gap) => make("li", {}, make("strong", { textContent: `${gap.id}: Not Tested. ` }), `${gap.title}. ${gap.why}`)));

  $("device").value = chosen.device;
  $("run").value = chosen.run;
  $("device").addEventListener("change", () => {
    chosen.device = $("device").value;
    setup.save(chosen);
    ready.td03 = ready.pv10 = false; // the check is asked for again
    gate = [];
    refresh();
  });
  $("run").addEventListener("change", () => {
    chosen.run = $("run").value;
    setup.save(chosen);
    location.reload();
  });
  $("ready").addEventListener("click", () => run("Readiness", "shared", checkReadiness));
  $("stop").addEventListener("click", () => { stopping = true; refresh(); });
  addEventListener("hashchange", show);

  let hidden = false;
  const interrupt = (why) => { if (td) td.tracker.suspend(why); };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hidden = true;
      interrupt("page_hidden");
      return;
    }
    if (hidden && pv) pv.shown();
    hidden = false;
    refresh();
  });
  for (const name of ["freeze", "resume"]) document.addEventListener(name, () => interrupt("page_frozen"));
  addEventListener("pageshow", (event) => { if (event.persisted) interrupt("page_frozen"); });
  for (const name of ["online", "offline"]) {
    addEventListener(name, () => {
      if (td) td.tracker.interrupt(); // answers already on their way no longer count
      log("shared", `the browser reports ${name}`);
      refresh();
    });
  }
  // Fresh for every look: a change of the clock must be noticed within a second.
  setInterval(clock, 1000);

  refresh();
  show();
  tryLocks().then(refresh);
})();
