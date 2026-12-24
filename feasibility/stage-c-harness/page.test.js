// The built page in headless Microsoft Edge. The platform is SIMULATED (the stand-in of
// tests/support/platform.js plus leases), so passing shows what the page does and nothing
// about real Artifact storage. Controls are found by role and accessible name, as a
// person or a screen reader finds them, and clicked with the mouse.
//   node --test "feasibility/stage-c-harness/*.test.js"    (not part of npm test)
// Set SCREENSHOT_DIR to keep pictures of the layout.
"use strict";
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const EDGE = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && fs.existsSync(p));
const FILE = path.join(__dirname, "index.html");
// Windows may give the drive in lower case; the browser always reports it in upper case.
const LOCAL = pathToFileURL(FILE).href.replace(/^file:\/\/\/[a-z]:/, (start) => `file:///${start.at(-2).toUpperCase()}:`);
const HOSTED = "https://harness.test/"; // answered by this test, never by a network
const STAND_IN = fs.readFileSync(path.join(__dirname, "../../tests/support/platform.js"), "utf8");
const UID = "u_SECRETID";
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Runs in the page before its own scripts. Stored documents and the pretended clock
// survive a reload, as they would on the real platform and the real device.
function simulate(source, uid, mode) {
  if (window.top !== window || !/^(file|https):$/.test(location.protocol)) return;
  const kept = JSON.parse(localStorage.getItem("sim") || "{}");
  const sim = window.sim = { off: kept.off || 0, docs: null, calls: null, hidden: false, follow: false };
  const real = Date.now.bind(Date);
  Date.now = () => real() + sim.off; // the device clock; the platform keeps the real one
  sim.keep = () => localStorage.setItem("sim", JSON.stringify({ off: sim.off, docs: sim.docs ? [...sim.docs] : [], leases: sim.leases ? [...sim.leases] : [] }));
  sim.setClock = (ms) => { sim.off = ms; sim.keep(); };
  Object.defineProperty(document, "visibilityState", { get: () => (sim.hidden ? "hidden" : "visible") });
  sim.hide = (yes) => { sim.hidden = yes; document.dispatchEvent(new Event("visibilitychange")); };
  if (mode === "absent") return;

  const module = {};
  const Buffer = { byteLength: (text) => new TextEncoder().encode(text).length };
  new Function("module", "Buffer", source)(module, Buffer);
  const platform = module.exports.createPlatform();
  for (const [key, value] of kept.docs || []) platform.docs.set(key, value);
  Object.assign(sim, { docs: platform.docs, calls: platform.calls, leases: new Map(kept.leases || []) });
  const online = () => new Promise((resolve) => { if (navigator.onLine) resolve(); else addEventListener("online", resolve, { once: true }); });
  const { claude, state } = platform.page(mode === "signed-out" ? null : uid, { before: async ({ name }) => {
    if (navigator.onLine) return;
    if (name === "set") await online();
    else throw platform.fail("unavailable");
  } });
  if (mode === "cached") state.cached = true;
  window.claude = { use: async (name) => {
    const api = await claude.use(name);
    if (name !== "db" || !api || mode === "no-leases") return api;
    return { ...api, doc: (where) => ({ ...api.doc(where), async acquire({ holder, ttlMs, data }) {
      platform.calls.push(`acquire ${where}`);
      await new Promise((resolve) => { setTimeout(resolve, sim.slow || 15); });
      if (!navigator.onLine) throw platform.fail("unavailable");
      const version = (sim.leases.get(where) || 0) + 1;
      sim.leases.set(where, version);
      platform.docs.set(where, JSON.stringify(data));
      const expiresAt = new Date((sim.follow ? Date.now() : real()) + ttlMs).toISOString();
      await new Promise((resolve) => { setTimeout(resolve, 15); });
      return { acquired: true, version, expiresAt, holder };
    } }) };
  } };
  addEventListener("pagehide", sim.keep);
}

async function withPage(t, { url = HOSTED, mode = "good" }, body) {
  assert.ok(EDGE, "Microsoft Edge is needed");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "stage-c-edge-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
    `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  let port;
  for (let i = 0; i < 300 && !port; i++) {
    await sleep(50);
    if (fs.existsSync(portFile)) [port] = fs.readFileSync(portFile, "utf8").split("\n");
  }
  assert.ok(port, "browser did not start");
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  const problems = [];
  const requests = [];
  let count = 0;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++count, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
    socket.send(JSON.stringify({ id: count, method, params }));
  });
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) return pending.get(msg.id)(msg);
    if (msg.method === "Runtime.exceptionThrown") problems.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === "Fetch.requestPaused") {
      const { requestId, request } = msg.params;
      requests.push(request.url);
      if (request.url === HOSTED) send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html; charset=utf-8" }], body: fs.readFileSync(FILE).toString("base64") });
      else if (request.url.startsWith("file:")) send("Fetch.continueRequest", { requestId });
      else send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
    }
    return undefined;
  };
  const run = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    assert.ok(!exceptionDetails, `${expression}: ${exceptionDetails && exceptionDetails.exception?.description}`);
    return result.value;
  };
  const waitFor = async (expression, seconds = 30) => {
    for (let i = 0; i < seconds * 20; i++) {
      if (await run(expression).catch(() => false)) return;
      await sleep(50);
    }
    assert.fail(`timed out waiting for ${expression}; the page says: ${await run("document.getElementById('last').textContent")}`);
  };
  // Exactly one shown control must have this role and this name.
  const find = async (role, name) => {
    let shown = [];
    for (let i = 0; i < 40 && !shown.length; i++) { // a section or a dialog can still be opening
      if (i) await sleep(50);
      const { root } = await send("DOM.getDocument", { depth: 0 });
      const { nodes } = await send("Accessibility.queryAXTree", { nodeId: root.nodeId, role, accessibleName: name });
      shown = nodes.filter((node) => !node.ignored);
    }
    assert.equal(shown.length, 1, `one ${role} named “${name}”`);
    const { object } = await send("DOM.resolveNode", { backendNodeId: shown[0].backendDOMNodeId });
    return object.objectId;
  };
  const on = async (objectId, code) => (await send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function () { ${code} }`, returnByValue: true })).result.value;
  const click = async (role, name) => {
    const { x, y, hit, disabled } = await on(await find(role, name), `
      this.scrollIntoView({ block: "center" });
      const r = this.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      return { x, y, hit: this.contains(document.elementFromPoint(x, y)), disabled: !!this.disabled };`);
    assert.ok(hit, `“${name}” can be reached with the mouse`);
    assert.ok(!disabled, `“${name}” is enabled`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  };
  const loaded = () => waitFor("document.readyState === 'complete' && document.getElementById('locks')?.className === 'good' && !window.leaving");
  const page = {
    send, run, waitFor, find, on, click, loaded, requests,
    last: () => run("document.getElementById('last').textContent"),
    idle: (seconds = 60) => waitFor("document.getElementById('stop').disabled && !document.getElementById('last').textContent.endsWith('running…')", seconds),
    press: async (name, { ask = false, seconds } = {}) => {
      await click("button", name);
      if (ask) await click("button", "Yes, run it");
      await sleep(50);
      await page.idle(seconds);
      return page.last();
    },
    go: (section) => click("link", section),
    open: async (id) => {
      const name = await run(`[...document.querySelectorAll("summary")].find((s) => s.textContent.startsWith("${id} ")).textContent`);
      await click("DisclosureTriangle", name);
    },
    choose: async (name, value) => on(await find("combobox", name), `this.value = ${JSON.stringify(value)}; this.dispatchEvent(new Event("change"));`),
    reload: async () => {
      await run("window.leaving = true");
      await send("Page.reload");
      await loaded();
    },
    ready: async (device = "laptop") => {
      await page.go("Setup");
      if (device) await page.choose("Device", device);
      return page.press("Check readiness");
    },
    result: (id) => run(`[...document.querySelectorAll("summary")].find((s) => s.textContent.startsWith("${id} ")).textContent.split(": ").pop()`),
    results: () => run(`[...document.querySelectorAll("summary")].map((s) => s.textContent.split(": ").pop())`),
    checks: (id) => run(`[...[...document.querySelectorAll("details")].find((d) => d.firstChild.textContent.startsWith("${id} ")).querySelectorAll(".checks li")].map((li) => li.textContent)`),
    // Radios of closed cases are not in the accessibility tree, so a case has to be open.
    mark: async (id, value) => on(await page.radio(id, value), "if (this.disabled) throw new Error('disabled'); this.click(); return this.checked;"),
    radio: async (id, value) => {
      const { root } = await send("DOM.getDocument", { depth: 0 });
      const group = (await send("Accessibility.queryAXTree", { nodeId: root.nodeId, role: "group", accessibleName: `${id} result` })).nodes.filter((n) => !n.ignored);
      assert.equal(group.length, 1, `${id} result`);
      const found = (await send("Accessibility.queryAXTree", { backendNodeId: group[0].backendDOMNodeId, role: "radio", accessibleName: value })).nodes.filter((n) => !n.ignored);
      assert.equal(found.length, 1, value);
      return (await send("DOM.resolveNode", { backendNodeId: found[0].backendDOMNodeId })).object.objectId;
    },
    canPass: async (id) => !(await on(await page.radio(id, "Pass"), "return this.disabled;")),
    report: async (title) => {
      await click("button", `Copy the ${title} report`);
      await waitFor(`document.getElementById("last").textContent.match(/report copied|is selected/)`);
      return on(await find("textbox", `${title} report`), "return this.value;");
    },
  };
  try {
    for (const name of ["Runtime", "Page", "DOM", "Accessibility", "Network"]) await send(`${name}.enable`);
    await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${simulate})(${JSON.stringify(STAND_IN)}, ${JSON.stringify(UID)}, ${JSON.stringify(mode)})` });
    await send("Page.navigate", { url });
    await loaded();
    await body(page);
    assert.deepEqual(problems, [], "no script errors");
    // The browser itself asks for the icon.
    assert.ok(requests.every((one) => one === url || one === `${HOSTED}favicon.ico`), `nothing else was requested: ${requests.join(", ")}`);
    const ids = await run(`[...document.querySelectorAll("[id]")].map((e) => e.id)`);
    assert.equal(new Set(ids).size, ids.length, "no id is used twice");
    assert.ok(!(await run("document.documentElement.innerText")).includes(UID), "the user id is not shown");
    assert.ok(!(await run(`JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== "sim"))`)).includes(UID), "the user id is not kept");
  } finally {
    socket.close();
    const exited = new Promise((resolve) => { child.once("exit", resolve); });
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const browser = new WebSocket(webSocketDebuggerUrl);
    await new Promise((resolve) => { browser.onopen = resolve; });
    browser.send(JSON.stringify({ id: 1, method: "Browser.close" }));
    await Promise.race([exited, sleep(5000)]);
    if (child.exitCode === null) child.kill();
    await sleep(300);
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (error) {
      t.diagnostic(`temporary profile not removed: ${error.code}`);
    }
  }
}

// Each test has a browser and a profile of its own, so some can run at the same time.
describe("the page", { concurrency: 4 }, () => {
test("loading touches no storage, shows the locks, and everything is Not Tested", (t) => withPage(t, {}, async (page) => {
  assert.deepEqual(await page.run("sim.calls"), []);
  assert.equal(await page.run("document.getElementById('locks').textContent"), "Destructive maintenance disabled");
  assert.deepEqual(await page.run(`[...document.querySelectorAll("#maintenance li b")].map((b) => b.textContent)`), ["met", "met", "met"]);
  assert.ok((await page.results()).length === 15 && (await page.results()).every((r) => r === "Not Tested"));
  assert.match(await page.run("document.getElementById('build').textContent"), /^[0-9a-f]{12}$/);
  for (const [name, id] of [["TD-03", "td03"], ["PV-10", "pv10"], ["Setup", "setup"]]) {
    await page.go(name);
    await page.waitFor(`!document.getElementById("${id}").hidden`);
    assert.equal(await page.run(`[...document.querySelectorAll("main > section")].filter((s) => !s.hidden).length`), 1);
  }
  // Without readiness, only the simulated cases can be started.
  assert.deepEqual(await page.run(`[...document.querySelectorAll("details .row button")].filter((b) => !b.disabled).map((b) => b.textContent)`), ["Run the simulated cases"]);
}));

for (const [title, mode, device, both] of [
  ["no device is chosen", "good", "", true], ["the platform offers nothing", "absent", "laptop", true], ["nobody is signed in", "signed-out", "laptop", true],
  ["storage answers from a cache", "cached", "laptop", true], ["only leases are missing", "no-leases", "laptop", false],
]) {
  test(`readiness: ${title}`, (t) => withPage(t, { mode }, async (page) => {
    const said = await page.ready(device);
    assert.match(said, both ? /not ready: a shared check failed, so both tests stay Not Tested/ : /TD-03 NO, PV-10 yes/);
    assert.ok((await page.results()).every((r) => r === "Not Tested"));
    const enabled = await page.run(`["td03", "pv10"].map((id) => [...document.querySelectorAll("#" + id + "-cases .row button")].filter((b) => !b.disabled).length)`);
    assert.deepEqual(enabled, both ? [1, 0] : [1, 16]);
    if (mode !== "absent") assert.ok(!(await page.run("sim.calls")).some((call) => /^(set|delete|acquire)/.test(call)), "checking writes nothing");
  }));
}

test("a local rehearsal can never pass a platform test, but can pass TR-S", (t) => withPage(t, { url: LOCAL }, async (page) => {
  assert.equal(await page.run("document.getElementById('where').textContent"), "LOCAL REHEARSAL");
  assert.match(await page.ready(), /TD-03 yes, PV-10 yes/);
  await page.go("TD-03");
  await page.open("TR-01");
  await page.press("Take baseline readings");
  await page.reload();
  await page.ready("");
  await page.go("TD-03");
  await page.open("TR-01");
  await page.click("checkbox", "Automatic date and time is on for this device");
  await page.press("Take baseline readings");
  assert.ok((await page.checks("TR-01")).every((c) => c.startsWith("met")), "the checks are met all the same");
  assert.equal(await page.canPass("TR-01"), false);
  await page.open("TR-01");
  await page.open("TR-S");
  assert.equal(await page.press("Run the simulated cases"), "23 of 23 simulated cases met.");
  assert.equal(await page.canPass("TR-S"), true);
  await page.mark("TR-S", "Pass");
  assert.deepEqual((await page.results()).filter((r) => r === "Pass").length, 1);
  const report = await page.report("TD-03");
  assert.match(report, /LOCAL REHEARSAL: not platform evidence/);
  assert.match(report, /TR-01 [^\n]+: Not Tested/);
  await page.go("PV-10");
  await page.open("PV10-02");
  await page.press("Save and read one document");
  assert.ok((await page.checks("PV10-02")).every((c) => c.startsWith("met")));
  assert.equal(await page.canPass("PV10-02"), false);
}));

test("hosted: results need evidence, and TD-03 and PV-10 stay apart", (t) => withPage(t, {}, async (page) => {
  await page.ready();
  await page.go("TD-03");
  await page.open("TR-01");
  assert.equal(await page.canPass("TR-01"), false);
  await page.press("Take baseline readings");
  assert.equal(await page.canPass("TR-01"), false, "one page load is not enough");
  await page.reload();
  await page.ready("");
  await page.go("TD-03");
  await page.open("TR-01");
  await page.press("Take baseline readings");
  assert.equal(await page.canPass("TR-01"), false, "automatic time is not confirmed yet");
  await page.click("checkbox", "Automatic date and time is on for this device");
  assert.equal(await page.canPass("TR-01"), true);
  await page.mark("TR-01", "Pass");
  assert.equal(await page.result("TR-01"), "Pass");
  assert.equal((await page.results()).filter((r) => r !== "Not Tested").length, 1, "nothing else changed");
  assert.ok((await page.run("sim.calls")).every((call) => !/^(set|query|delete)/.test(call)), "TD-03 uses leases only");

  await page.go("PV-10");
  for (const [id, label, ask] of [["PV10-01", "Open the adapter twice"], ["PV10-02", "Save and read one document"], ["PV10-03", "Write and list 205 documents", true], ["PV10-04", "Provoke safe errors"], ["PV10-05", "Study a made-up deck"]]) {
    await page.open(id);
    await page.press(label, { ask });
    assert.deepEqual((await page.checks(id)).filter((c) => !c.startsWith("met")), [], id);
    assert.equal(await page.canPass(id), true, id);
    assert.equal(await page.result(id), "Not Tested", "only the tester marks a result");
    await page.open(id);
  }
  await page.open("PV10-02");
  await page.mark("PV10-02", "Fail");

  const paths = await page.run("[...sim.docs.keys()]");
  assert.ok(paths.every((p) => p.startsWith(`data/users/${UID}/stage-c-td03/clocks/clock-`) || p.startsWith(`data/users/${UID}/private-test/pv10-1/app/`)), "only the two test areas");
  assert.ok(!(await page.run("sim.calls")).some((call) => call.startsWith("delete")), "nothing was removed");

  const pv = await page.report("PV-10");
  assert.match(pv, /PV10-02 [^\n]+: Fail/);
  assert.match(pv, /Says nothing about TD-03, PV-11 to PV-16, E17 or E18/);
  assert.equal(pv.match(/^PV10-G\d [^\n]+: Not Tested\./gm).length, 6);
  assert.ok(!/TR-0\d|clock-/.test(pv), "no TD-03 results in it");
  await page.go("TD-03");
  const td = await page.report("TD-03");
  for (const part of [/TR-01 [^\n]+: Pass \[confirmed/, /RAW EVIDENCE/, /CALCULATED \(assumes/, /"expiresAt":"/, /Maintenance: Compaction is locked: yes; Permanent deletion is locked: yes/]) assert.match(td, part);
  assert.ok(!/PV10-\d/.test(td), "no PV-10 results in it");
  assert.ok(!(td + pv).includes(UID));

  // A later reading that breaks the criteria takes the pass back.
  await page.run("sim.setClock(9000)");
  await page.press("Take baseline readings");
  assert.equal(await page.result("TR-01"), "Not Tested");
  assert.equal(await page.canPass("TR-01"), false);

  // Starting one over leaves the other, and all stored documents, alone.
  await page.run("sim.setClock(0)");
  await page.click("button", "Start TD-03 over on this device");
  await page.run("window.leaving = true");
  await page.click("button", "Yes, run it");
  await page.loaded();
  assert.equal(await page.result("PV10-02"), "Fail");
  assert.equal(await page.result("TR-01"), "Not Tested");
  assert.ok((await page.run("[...sim.docs.keys()].length")) >= paths.length, "no document was removed");
}));

test("hosted: wrong clock, reload, clock put right, and return from the background", (t) => withPage(t, {}, async (page) => {
  const state = () => page.run("document.getElementById('ref-state').textContent");
  await page.ready();
  await page.go("TD-03");
  await page.press("Take one reading");
  assert.match(await state(), /^Current/);
  await page.open("TR-02");
  await page.press("I am about to change the clock");
  await page.run("sim.hide(true); sim.setClock(20 * 60000); sim.hide(false)");
  await page.waitFor(`document.getElementById("ref-state").textContent.startsWith("Suspended")`);
  assert.match(await page.run("document.getElementById('ref-difference').textContent"), /Not known/);
  await page.press("Take 5 readings with the wrong clock");
  assert.match(await page.run("document.getElementById('ref-difference').textContent"), /^1(199|200)\.\d+ s ahead$/);
  await page.reload();
  assert.match(await state(), /No reference yet/, "a reload keeps no reference");
  await page.ready("");
  await page.go("TD-03");
  await page.open("TR-02");
  await page.press("Take 5 readings with the wrong clock");
  await page.click("checkbox", "The iPhone showed a difference within 5 s at the same moment");
  assert.equal(await page.canPass("TR-02"), true, (await page.checks("TR-02")).join("\n"));
  await page.press("I am about to change the clock");
  await page.run("sim.setClock(0)"); // seen by the page's own ticking, without hiding
  await page.waitFor(`document.getElementById("ref-state").textContent.startsWith("Suspended")`, 5);
  await page.open("TR-02");
  await page.open("TR-03");
  await page.press("Take a reading after the interruption");
  assert.match(await state(), /^Current/);
  assert.equal(await page.canPass("TR-03"), false, "the laptop still has to sleep");
  assert.ok((await page.checks("TR-03")).some((c) => c.startsWith("open")));
  assert.ok(!(await page.checks("TR-03")).some((c) => c.startsWith("NOT MET")), (await page.checks("TR-03")).join("\n"));

  await page.go("PV-10");
  await page.open("PV10-10");
  await page.press("Start watching for the return");
  await page.run("sim.hide(true); sim.hide(false)");
  await page.press("Stop watching for the return");
  await page.run("sim.hide(true); sim.hide(false)");
  assert.deepEqual((await page.checks("PV10-10")).filter((c) => !c.startsWith("met")), []);
}));

test("hosted: a platform that follows the device clock fails TR-02 on the page", (t) => withPage(t, {}, async (page) => {
  await page.ready();
  await page.run("sim.follow = true");
  await page.go("TD-03");
  await page.press("Take one reading");
  await page.open("TR-02");
  await page.press("I am about to change the clock");
  await page.run("sim.setClock(20 * 60000)");
  await page.press("Take 5 readings with the wrong clock");
  assert.ok((await page.checks("TR-02")).some((c) => c.startsWith("NOT MET")));
  assert.equal(await page.canPass("TR-02"), false);
}));

test("hosted: offline and back, in both tests", (t) => withPage(t, {}, async (page) => {
  const offline = (yes) => page.send("Network.emulateNetworkConditions", { offline: yes, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    .then(() => page.waitFor(`navigator.onLine === ${!yes}`));
  await page.ready("iphone");
  await page.go("TD-03");
  await page.press("Take one reading");
  await page.open("TR-04");
  await offline(true);
  assert.match(await page.press("Connection is off: take a reading"), /not used: error:unavailable, offline/);
  assert.match(await page.run("document.getElementById('ref-last').textContent"), /^Not used/);
  await offline(false);
  await page.press("Connection is back: take a reading");
  assert.equal(await page.canPass("TR-04"), true, (await page.checks("TR-04")).join("\n"));

  await page.go("PV-10");
  await page.open("PV10-08");
  await offline(true);
  await page.press("Read and save while offline");
  await offline(false);
  await page.press("Check after reconnecting");
  assert.deepEqual((await page.checks("PV10-08")).filter((c) => !c.startsWith("met")), []);
}));

test("a new run has its own PV-10 results, and leaves TD-03 alone", (t) => withPage(t, {}, async (page) => {
  await page.ready();
  await page.go("PV-10");
  await page.open("PV10-02");
  await page.press("Save and read one document");
  await page.mark("PV10-02", "Pass");
  await page.go("TD-03");
  await page.open("TR-S");
  await page.press("Run the simulated cases");
  await page.mark("TR-S", "Pass");
  for (const [run, expected] of [["2", "Not Tested"], ["1", "Pass"]]) {
    await page.go("Setup");
    const box = await page.find("combobox", "Run, same on both devices");
    await page.run("window.leaving = true");
    await page.on(box, `this.value = "${run}"; this.dispatchEvent(new Event("change"));`);
    await page.loaded();
    assert.equal(await page.result("PV10-02"), expected, `run ${run}`);
    assert.equal(await page.result("TR-S"), "Pass");
  }
}));

test("controls: cancelling runs nothing, and a running test can be stopped", (t) => withPage(t, {}, async (page) => {
  await page.ready();
  await page.go("PV-10");
  await page.open("PV10-09");
  await page.click("button", "Create and remove one document");
  await page.click("button", "Cancel");
  await sleep(200);
  assert.ok(!(await page.run("sim.calls")).some((call) => /^(set|delete)/.test(call)));
  await page.press("Create and remove one document", { ask: true });
  const deleted = (await page.run("sim.calls")).filter((call) => call.startsWith("delete"));
  assert.ok(deleted.length > 0 && deleted.every((call) => call.includes("/private-test/pv10-1/app/live/")));
  await page.go("TD-03");
  await page.open("TR-01");
  await page.run("sim.slow = 1500");
  await page.click("button", "Take baseline readings");
  await page.go("Setup");
  assert.equal(await page.press("Stop the running test"), "Take baseline readings: stopped");
  const taken = (await page.run("sim.calls")).filter((call) => call.startsWith("acquire")).length;
  assert.ok(taken >= 1 && taken < 7, `${taken} of 7 readings were taken`);
  await page.go("TD-03");
  const comment = await page.find("textbox", "TR-01 comment");
  await page.on(comment, "this.value = 'seen'; this.dispatchEvent(new Event('input'));");
  assert.match(await page.report("TD-03"), /TR-01 [^\n]+ - seen/);
}));

test("layout: no sideways scrolling and large enough targets on phone and desktop", (t) => withPage(t, {}, async (page) => {
  await page.ready();
  await page.go("TD-03");
  await page.press("Take one reading");
  await page.run(`document.querySelectorAll("details").forEach((d) => { d.open = true; })`);
  await page.click("button", "Take baseline readings");
  await sleep(100);
  await page.idle();
  for (const scheme of ["light", "dark"]) {
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    for (const width of [360, 390, 1280]) {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: false });
      for (const [name, id] of [["Setup", "setup"], ["TD-03", "td03"], ["PV-10", "pv10"]]) {
        await page.go(name);
        assert.ok(await page.run("document.documentElement.scrollWidth <= innerWidth"), `${name} at ${width}`);
        const small = await page.run(`[...document.querySelectorAll("#${id} button, #${id} select, #${id} summary, #${id} label.check, nav a")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent)`);
        assert.deepEqual(small, [], `${name} at ${width}`);
        if (process.env.SCREENSHOT_DIR) {
          const { cssContentSize } = await page.send("Page.getLayoutMetrics");
          const { data } = await page.send("Page.captureScreenshot", { captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(cssContentSize.height, 2600), scale: 1 } });
          fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `${id}-${width}-${scheme}.png`), Buffer.from(data, "base64"));
        }
      }
    }
  }
}));
});
