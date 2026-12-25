// The built page in headless Microsoft Edge, used through its buttons. The platform is
// SIMULATED (tests/support/platform.js), and the other device is a second harness in the
// same window. Passing says nothing about real Artifact storage.
//   node --test "feasibility/maintenance-harness/*.test.js"    (not part of npm test)
// Set SCREENSHOT_DIR to keep pictures of the layout.
"use strict";
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { build, commitOf, OUT } = require("./build.js");

const EDGE = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find((p) => p && fs.existsSync(p));
const LOCAL = pathToFileURL(OUT).href;
const HOSTED = "https://harness.test/"; // answered by this test, never by a network
const STAND_IN = fs.readFileSync(path.join(__dirname, "../../tests/support/platform.js"), "utf8");
const UID = "u_SECRETID";
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Runs in the page before its own scripts. What is stored survives a reload.
function simulate(source, uid, mode) {
  if (window.top !== window || !/^(file|https):$/.test(location.protocol)) return;
  const sim = window.sim = { calls: [] };
  if (mode === "absent") return;
  const module = {};
  new Function("module", "Buffer", source)(module, { byteLength: (text) => new TextEncoder().encode(text).length });
  const platform = module.exports.createPlatform();
  for (const [key, value] of JSON.parse(localStorage.getItem("sim") || "[]")) platform.docs.set(key, value);
  if (mode === "used") platform.docs.set(`data/users/${uid}/app/content/d1~x`, "{}");
  Object.assign(sim, { docs: platform.docs, calls: platform.calls });
  addEventListener("pagehide", () => localStorage.setItem("sim", JSON.stringify([...platform.docs])));
  const online = () => new Promise((resolve) => { if (navigator.onLine) resolve(); else addEventListener("online", resolve, { once: true }); });
  const simulated = { speed: 60, rounds: 4, library: { decks: 3, cards: 4, least: 1 } };
  const { claude } = platform.page(mode === "signed-out" ? null : uid, { before: async ({ name }) => {
    if (navigator.onLine) return;
    if (name !== "set") throw platform.fail("unavailable");
    await online();
    // Leaving the page ends the pretended offline state for a moment. A closed app gets no answer.
    if (window.leaving) await new Promise(() => {});
  } });
  window.claude = { ...claude, ...(mode === "unmarked" ? {} : { simulated }) };
  // The other device: the same code, in this window.
  sim.other = async (device, work) => {
    const harness = MH.scenarios.createHarness({ claude: platform.page(uid).claude, run: "1", device, load: Math.random().toString(36).slice(2, 8).padEnd(6, "0"), build: MH.build.id, kind: "simulated", ...simulated });
    await harness.preflight();
    sim.end = (work === "assist" ? harness.assist() : harness.automatic(MH.judge.judge, work ? { ids: work } : {})).catch((error) => error.message);
    return true;
  };
}

async function withPage(t, { url = HOSTED, mode = "good" }, body) {
  assert.ok(EDGE, "Microsoft Edge is needed");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "maintenance-edge-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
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
      if (request.url === HOSTED) send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html; charset=utf-8" }], body: fs.readFileSync(OUT).toString("base64") });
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
  const now = () => run("document.getElementById('now').textContent");
  const waitFor = async (expression, seconds = 20) => {
    for (let i = 0; i < seconds * 20; i++) {
      if (await run(expression).catch(() => false)) return;
      await sleep(50);
    }
    assert.fail(`timed out waiting for ${expression}; the page says: ${await now()}`);
  };
  // Exactly one shown control must have this role and this name.
  const find = async (role, name) => {
    let shown = [];
    for (let i = 0; i < 40 && !shown.length; i++) {
      if (i) await sleep(50);
      const { root } = await send("DOM.getDocument", { depth: 0 });
      shown = (await send("Accessibility.queryAXTree", { nodeId: root.nodeId, role, accessibleName: name })).nodes.filter((node) => !node.ignored);
    }
    assert.equal(shown.length, 1, `one ${role} named “${name}”; the page says: ${await now()}`);
    return (await send("DOM.resolveNode", { backendNodeId: shown[0].backendDOMNodeId })).object.objectId;
  };
  const on = async (objectId, code) => (await send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function () { ${code} }`, returnByValue: true })).result.value;
  const click = async (name) => {
    const { x, y, hit, disabled } = await on(await find("button", name), `
      this.scrollIntoView({ block: "center" });
      const r = this.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      return { x, y, hit: this.contains(document.elementFromPoint(x, y)), disabled: this.disabled };`);
    assert.ok(hit, `“${name}” can be reached with the mouse`);
    assert.ok(!disabled, `“${name}” is enabled`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  };
  const loaded = () => waitFor("document.readyState === 'complete' && document.getElementById('locks')?.className === 'good' && !window.leaving");
  const page = {
    run, waitFor, click, now, find, on,
    says: (start, seconds) => waitFor(`document.getElementById("now").textContent.startsWith(${JSON.stringify(start)})`, seconds),
    choose: async (name, value) => on(await find("combobox", name), `this.value = ${JSON.stringify(value)}; this.dispatchEvent(new Event("change"));`),
    start: async (device) => { await page.choose("Device", device); await click("Check and start"); await page.says("Ready."); },
    // As near as this test gets to closing the app: the page and all its code are gone.
    reload: async () => { await run("window.leaving = true"); await send("Page.reload"); await loaded(); },
    offline: async (yes) => { await send("Network.emulateNetworkConditions", { offline: yes, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await waitFor(`navigator.onLine === ${!yes}`); },
    result: (id) => run(`[...document.querySelectorAll("#results li")].find((li) => li.textContent.includes(" ${id} ")).textContent`),
    picture: async (name) => {
      if (!process.env.SCREENSHOT_DIR) return;
      const { data } = await send("Page.captureScreenshot", { captureBeyondViewport: true });
      fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `${name}.png`), Buffer.from(data, "base64"));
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
    assert.ok(requests.every((one) => one === HOSTED || one.startsWith("file:") || one === `${HOSTED}favicon.ico`), `nothing else was requested: ${requests.join(", ")}`);
    const ids = await run(`[...document.querySelectorAll("[id]")].map((e) => e.id)`);
    assert.equal(new Set(ids).size, ids.length, "no id is used twice");
    assert.ok((await run("document.documentElement.scrollWidth")) <= 390, "nothing is wider than a phone");
    assert.ok(!(await run("document.documentElement.innerText + document.getElementById('report').value")).includes(UID), "the user id is not shown");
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

test("index.html is built from its sources and a commit whose locks are closed", () => {
  const page = fs.readFileSync(OUT, "utf8").replaceAll("\r\n", "\n");
  const commit = commitOf(page);
  assert.equal(page, build(commit).html);
  execFileSync("git", ["merge-base", "--is-ancestor", commit, "HEAD"], { cwd: __dirname });
  assert.ok(!page.includes(UID) && !/https?:\/\/(?!localhost)/.test(page), "no address in the page");
});

describe("the page", { concurrency: 3 }, () => {
  test("loading touches no storage and offers nothing before the check", (t) => withPage(t, {}, async (page) => {
    assert.deepEqual(await page.run("sim.calls"), []);
    assert.equal(await page.run("document.getElementById('locks').textContent"), "Both production locks closed");
    assert.equal(await page.run("document.getElementById('kind').textContent"), "SIMULATED");
    assert.deepEqual(await page.run(`[...document.querySelectorAll("button")].filter((b) => !b.disabled).map((b) => b.textContent)`), ["Check and start"]);
    await page.click("Check and start");
    await page.says("Choose the device first.");
    assert.deepEqual(await page.run("sim.calls"), []);
  }));
  test("opened from a file, everything is called simulated", (t) => withPage(t, { url: LOCAL, mode: "unmarked" }, async (page) => {
    assert.equal(await page.run("document.getElementById('kind').textContent"), "SIMULATED");
  }));
  test("only a hosted page on an unmarked platform is called real", (t) => withPage(t, { mode: "unmarked" }, async (page) => {
    assert.equal(await page.run("document.getElementById('kind').textContent"), "Real platform");
    await page.start("laptop");
    assert.equal(await page.run(`JSON.parse([...sim.docs.values()].at(-1)).kind`), "platform");
  }));
  for (const [mode, text] of [["absent", "There is no platform storage here."], ["signed-out", "There is no personal storage here."], ["used", "This Artifact already holds other data."]]) {
    test(`refused, with a reason: ${mode}`, (t) => withPage(t, { mode }, async (page) => {
      await page.choose("Device", "laptop");
      await page.click("Check and start");
      await page.says(text);
      assert.ok(await page.run("document.getElementById('auto').disabled && !sim.calls.some((call) => /^(set|delete)/.test(call))"));
    }));
  }
  test("laptop: all automatic tests, results and report", (t) => withPage(t, {}, async (page) => {
    await page.start("laptop");
    await page.run(`sim.other("iphone")`);
    await page.click("Run the automatic tests");
    await page.says("Running A");
    assert.ok(await page.run("document.getElementById('plan').disabled && !document.getElementById('stop').disabled"));
    await page.says("All automatic tests have run.", 45);
    await page.waitFor(`document.querySelectorAll("#results li").length === ${14}`);
    for (let i = 1; i <= 8; i++) assert.match(await page.result(`A${i}`), /^Pass \(simulated\)/);
    assert.match(await page.result("H1"), /^Not Tested \(simulated\)/);
    assert.equal(await page.run("document.getElementById('kept').textContent"), "All records are stored on the platform.");
    await page.click("Copy the report");
    await page.says("The report is");
    const report = await page.run("document.getElementById('report').value");
    assert.match(report, /SIMULATED\. Says nothing about the real platform\.[^]*Pass 8, Fail 0, Not Tested 6[^]*PV-16 stage 6 Not Tested/);
    await page.picture("laptop");
  }));
  const guided = async (page, id, steps) => {
    await page.start("iphone");
    await page.run(`sim.other("laptop", ["A1"])`);
    await page.click("Join the automatic tests");
    await page.says("All automatic tests have run.");
    await page.run(`sim.end.then(() => sim.other("laptop", "assist"))`);
    await page.click(`${id}: start or continue`);
    await steps();
    await page.says(`${id} has ended`);
    await page.run("sim.end = 0; new Promise((r) => setTimeout(r, 800))"); // the laptop's last look
    await page.click("Read the results");
    await page.says("Results read.");
    assert.match(await page.result(id), /^Pass \(simulated\)/);
  };
  const reopen = async (page, id) => {
    await page.reload();
    await page.start("iphone");
    await page.run(`sim.other("laptop", "assist")`);
    await page.click(`${id}: start or continue`);
  };
  test("iPhone: H1 over four page loads", (t) => withPage(t, {}, (page) => guided(page, "H1", async () => {
    for (let i = 0; i < 3; i++) {
      await page.says("Close the app completely now");
      if (i === 0) await page.picture("iphone");
      await reopen(page, "H1");
      await page.click("I closed the app completely");
    }
  })));
  test("iPhone: H3 with the browser's own storage and connection", (t) => withPage(t, {}, (page) => guided(page, "H3", async () => {
    await page.says("Turn Airplane mode on");
    await page.offline(true);
    await page.says("5 answers are recorded offline");
    assert.ok((await page.run(`Object.keys(localStorage).filter((key) => key.startsWith("flashcards.unsaved.")).length`)) >= 1);
    await page.reload();
    await page.offline(false);
    await page.start("iphone");
    await page.run(`sim.other("laptop", "assist")`);
    await page.click("H3: start or continue");
    await page.click("Yes");
    await page.click("I closed the app completely, in Airplane mode");
    await page.click("It did not");
  })));
});
