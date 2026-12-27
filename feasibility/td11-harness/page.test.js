// The built page in headless Microsoft Edge, with its real browser storage and real page
// loads. The platform is SIMULATED (tests/support/platform.js). A real force-close of the
// Claude app cannot be tested here: emptying the storage between two loads stands in for it.
// Set SCREENSHOT_DIR to keep pictures of the layout.
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { build, OUT } = require("./build.js");
const { commitOf } = require("../maintenance-harness/build.js");

const EDGE = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find((p) => p && fs.existsSync(p));
const HOSTED = "https://harness.test/"; // answered by this test, never by a network
const STAND_IN = fs.readFileSync(path.join(__dirname, "../../tests/support/platform.js"), "utf8");
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Runs before the page's own scripts. The pretended platform's documents survive a page load
// under a key of their own, which stays when the test empties the browser's storage.
function simulate(source, uid) {
  if (window.top !== window || location.protocol !== "https:") return;
  const module = {};
  new Function("module", "Buffer", source)(module, { byteLength: (text) => new TextEncoder().encode(text).length });
  const platform = module.exports.createPlatform();
  for (const [key, value] of JSON.parse(localStorage.getItem("sim") || "[]")) platform.docs.set(key, value);
  window.sim = { docs: platform.docs, calls: platform.calls };
  addEventListener("pagehide", () => { localStorage.setItem("sim", JSON.stringify([...platform.docs])); });
  const { claude } = platform.page(uid, { before: async ({ name }) => {
    if (navigator.onLine) return;
    if (name !== "set") throw platform.fail("unavailable");
    await new Promise(() => {});
  } });
  window.claude = { ...claude, simulated: { speed: 60 } };
}

async function withPage(t, body) {
  assert.ok(EDGE, "Microsoft Edge is needed");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "td11-edge-"));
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
  const [problems, requests] = [[], []];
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
      if (request.url === HOSTED) send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html; charset=utf-8" }], body: fs.readFileSync(OUT).toString("base64") });
      else {
        requests.push(request.url);
        send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
      }
    }
    return undefined;
  };
  const run = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    assert.ok(!exceptionDetails, `${expression}: ${exceptionDetails && exceptionDetails.exception?.description}`);
    return result.value;
  };
  const waitFor = async (expression, seconds = 20) => {
    for (let i = 0; i < seconds * 20; i++) {
      if (await run(expression).catch(() => false)) return;
      await sleep(50);
    }
    assert.fail(`timed out waiting for ${expression}; the page says: ${await run("document.getElementById('now').textContent")}`);
  };
  const says = (start, seconds) => waitFor(`document.getElementById("now").textContent.startsWith(${JSON.stringify(start)})`, seconds);
  // A shown, enabled button with this text, pressed where a person would press it.
  const click = async (name) => {
    const found = `[...document.querySelectorAll("button")].filter((one) => one.textContent === ${JSON.stringify(name)} && one.offsetParent && !one.disabled)`;
    await waitFor(`${found}.length === 1`);
    const { x, y, hit } = await run(`(() => { const one = ${found}[0]; one.scrollIntoView({ block: "center" }); const r = one.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, hit: one.contains(document.elementFromPoint(x, y)) }; })()`);
    assert.ok(hit, `“${name}” can be reached with the mouse`);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  };
  const page = {
    run, waitFor, says, click, send, requests,
    start: async () => { await run(`document.getElementById("place").value = "app"`); await click("Check and start"); await says("Ready."); },
    offline: (on) => send("Network.emulateNetworkConditions", { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
    // As near as this test gets to closing the app. lose: the browser keeps nothing.
    reopen: async ({ lose = false } = {}) => {
      await run("window.old = true");
      if (lose) await run(`Object.keys(localStorage).filter((key) => key !== "sim").forEach((key) => localStorage.removeItem(key)); sessionStorage.clear(); indexedDB.deleteDatabase("td11"); 1`);
      await send("Page.reload");
      await waitFor("!window.old && document.readyState === 'complete' && document.getElementById('locks').className === 'good'");
    },
    picture: async (name) => {
      if (!process.env.SCREENSHOT_DIR) return;
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `${name}.png`), Buffer.from(data, "base64"));
    },
  };
  t.after(async () => {
    const gone = new Promise((resolve) => { child.once("exit", resolve); });
    await send("Browser.close").catch(() => {});
    await Promise.race([gone, sleep(5000)]);
    socket.close();
    for (let i = 0; i < 20; i++) { try { fs.rmSync(profile, { recursive: true, force: true }); return; } catch { await sleep(200); } }
  });
  for (const domain of ["Runtime", "Page", "Network"]) await send(`${domain}.enable`);
  await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${simulate})(${JSON.stringify(STAND_IN)}, "u_SECRETID")` });
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: HOSTED });
  await waitFor("document.readyState === 'complete' && document.getElementById('locks')?.className === 'good'");
  await body(page);
  assert.deepEqual(problems, [], "no script errors");
  assert.deepEqual(requests.filter((url) => !url.endsWith("/favicon.ico")), [], "nothing is loaded from elsewhere");
}

test("index.html matches its sources, and holds the committed production files unchanged", () => {
  const html = fs.readFileSync(OUT, "utf8").replaceAll("\r\n", "\n");
  const { html: again, production } = build(commitOf(html));
  assert.equal(html, again);
  for (const [name, text] of production) assert.ok(html.includes(`<script data-file="${name}">\n${text}</script>`), name);
  assert.ok(html.indexOf('data-file="browser.js"') < html.indexOf("data-file=\"src/"), "the storage is looked at first");
});

test("reload, then a lost storage, then offline with a code: through the page's buttons", { timeout: 180000 }, (t) => withPage(t, async (page) => {
  assert.equal(await page.run("sim.calls.length + localStorage.length"), 0, "loading touches nothing");
  await page.picture("start");
  await page.start();

  // L1: a real reload, real localStorage and IndexedDB.
  await page.click("L1: start or continue");
  await page.says("The copies are recorded on the platform. Press Reload.");
  await page.run("window.old = true");
  await page.click("Reload");
  await page.waitFor("!window.old && document.readyState === 'complete'");
  await page.start();
  await page.click("L1: start or continue");
  await page.click("I reloaded it");
  await page.says("L1 is finished.");
  await page.waitFor(`document.getElementById("results").textContent.includes("Pass L1")`);
  const step = (name) => page.run(`JSON.parse([...sim.docs].find(([key]) => key.includes("sig-${name}-"))[1]).data`);
  const { armed, reopened } = { armed: await step("L1-1-armed"), reopened: await step("L1-1-reopened") };
  assert.deepEqual([armed.made, armed.kept, armed.marks, reopened.atLoad.length, reopened.marks, reopened.navigation], [5, 5, { local: true, session: true, indexedDb: true }, 5, { local: true, session: true, indexedDb: true }, "reload"]);

  // L2: nothing is left in the browser, and the evidence still shows what there was.
  await page.click("L2: start or continue");
  await page.says("The copies are recorded on the platform. Close the app");
  await page.reopen({ lose: true });
  await page.start();
  await page.click("L2: start or continue");
  await page.click("I closed the app completely");
  await page.click("It did not");
  await page.says("L2 is finished.");
  await page.waitFor(`/lost by a force-close, without any offline work\\. A reload keeps them/.test(document.getElementById("results").textContent)`);

  // L3: offline by the browser's own word, and the code typed after reopening.
  await page.click("L3: start or continue");
  await page.says("Turn Airplane mode on");
  await page.offline(true);
  await page.says("Take a screenshot of this code");
  const code = await page.run(`document.getElementById("code").textContent`);
  assert.match(code, /^5554070-\d{3}$/);
  await page.picture("code");
  await page.offline(false);
  await page.reopen();
  await page.start();
  await page.click("L3: start or continue");
  await page.says("Type the code", 30);
  await page.run(`document.getElementById("typed").value = "1234567-000"`);
  await page.click("Use this code");
  await page.says("This code does not fit");
  await page.run(`document.getElementById("typed").value = ${JSON.stringify(code)}`);
  await page.click("Use this code");
  await page.click("I closed the app completely");
  await page.click("Yes, and I declined");
  await page.says("L3 is finished.");

  await page.click("Copy the report");
  await page.says("The report is");
  const text = await page.run(`document.getElementById("report").value`);
  assert.match(text, /SIMULATED/);
  assert.match(text, /L2 Fail[^]*L3 Pass[^]*L5 Not Tested[^]*RECORDS/);
  assert.ok(!text.includes("u_SECRETID"));
  const records = JSON.parse(text.slice(text.indexOf("RECORDS") + 8));
  assert.ok(records[0].records.length >= 12, "the report holds the records themselves");
  assert.ok(await page.run("document.documentElement.scrollWidth <= innerWidth"), "fits a 360 px screen");
  await page.picture("results");
}));
