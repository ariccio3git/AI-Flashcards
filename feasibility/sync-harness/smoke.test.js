// Checks the harness page in headless Microsoft Edge. The `claude` object below is a
// SIMULATION written for this test: passing proves the page's own logic only, and
// nothing about real Artifact storage.
// Run: node --test feasibility/sync-harness/smoke.test.js (not part of npm test).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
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
const PAGE = pathToFileURL(path.join(__dirname, "index.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in the page. Records every write path in window.writes.
function simulation(mode) {
  const store = new Map();
  window.writes = [];
  const snap = (p) => ({
    id: p.split("/").pop(),
    exists: store.has(p),
    data: () => (store.has(p) ? JSON.parse(store.get(p)) : undefined),
    metadata: { fromCache: false, hasPendingWrites: false },
  });
  const doc = (p) => ({
    get: async () => snap(p),
    set: async (data) => {
      if (mode === "failing") throw Object.assign(new Error("no path " + p), { code: "unavailable" });
      store.set(p, JSON.stringify(data));
      window.writes.push(p);
    },
    update: async (data) => { window.writes.push(p); store.set(p, JSON.stringify({ ...JSON.parse(store.get(p)), ...data })); },
    delete: async () => { window.writes.push(p); store.delete(p); },
    acquire: async () => ({ acquired: true, version: 1, expiresAt: new Date(Date.now() + 1000).toISOString(), holder: "x" }),
    onSnapshot: (next) => { next(snap(p)); return () => {}; },
  });
  const collection = (p) => {
    const query = {
      doc: (name) => doc(p + "/" + name),
      limit: () => query,
      get: async () => {
        const docs = [...store.keys()].filter((k) => k.startsWith(p + "/")).map(snap);
        return { docs, size: docs.length, metadata: { fromCache: false, hasPendingWrites: false } };
      },
      onSnapshot: (next) => { next({ docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }); return () => {}; },
    };
    return query;
  };
  const api = { db: { doc, collection }, user: { id: async () => "u_SECRETID" } };
  window.claude = { use: async (name) => (mode === "absent" ? null : api[name]) };
}

async function withPage(t, mode, body) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "harness-edge-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run",
    "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  let port;
  for (let i = 0; i < 200 && !port; i++) {
    await sleep(50);
    if (fs.existsSync(portFile)) port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  }
  assert.ok(port, "browser did not start");
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  const problems = [];
  let id = 0;
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) pending.get(msg.id)(msg);
    else if (msg.method === "Runtime.exceptionThrown") problems.push(msg.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, (msg) => (msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  const run = async (expression) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true })).result.value;
  const waitFor = async (expression) => {
    for (let i = 0; i < 100; i++) {
      if (await run(expression)) return;
      await sleep(50);
    }
    assert.fail("timed out waiting for " + expression);
  };
  const page = {
    send, run, waitFor,
    click: (elementId) => run(`document.getElementById('${elementId}').click()`),
    text: (elementId) => run(`document.getElementById('${elementId}').textContent`),
    waitText: (elementId, part) => waitFor(`document.getElementById('${elementId}').textContent.includes(${JSON.stringify(part)})`),
  };
  try {
    await send("Runtime.enable");
    await send("Page.enable");
    await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${simulation})(${JSON.stringify(mode)})` });
    await send("Page.navigate", { url: PAGE });
    await sleep(200);
    await waitFor("document.readyState === 'complete' && document.getElementById('cap').textContent !== 'Waiting…'");
    await body(page);
    assert.deepEqual(problems, []);
  } finally {
    socket.close();
    const exited = new Promise((resolve) => child.once("exit", resolve));
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const browser = new WebSocket(webSocketDebuggerUrl);
    await new Promise((resolve) => { browser.onopen = resolve; });
    browser.send(JSON.stringify({ id: 1, method: "Browser.close" }));
    await Promise.race([exited, sleep(5000)]);
    if (child.exitCode === null) child.kill();
    await sleep(500);
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (error) {
      t.diagnostic("temporary profile not removed: " + error.code);
    }
  }
}

const options = { skip: !EDGE && "Microsoft Edge not found", timeout: 90000 };

test("harness with simulated storage", options, (t) => withPage(t, "ok", async (page) => {
  assert.equal(await page.run("writes.length"), 0, "loading writes nothing");

  await page.click("p-write");
  await page.waitText("last", "confirmed");
  await page.click("p-read");
  await page.waitText("p-out", "fromCache=false");

  await page.click("s-start");
  await page.waitText("s-state", "card 1 of 10");
  for (let i = 1; i <= 10; i++) {
    await page.click("s-answer");
    await page.waitText("s-state", `${i} answered`);
    await page.waitFor("!document.getElementById('s-answer').disabled");
  }
  await page.waitText("s-state", "unfinished, past the last card");
  await page.click("s-complete");
  await page.waitText("s-state", "COMPLETED");

  await page.click("l-acquire");
  await page.waitText("l-out", "acquired=true");
  await page.click("c-reset");
  await page.waitText("last", "reset shared: confirmed");
  await page.click("c-load");
  await page.waitText("c-out", "Copy loaded");
  await page.run("document.querySelector('[data-write=\"update a\"]').click()");
  await page.waitText("c-out", "update A: confirmed");
  await page.run("document.querySelector('[data-watch=\"items\"]').click()");
  await page.waitText("w-out", "watch items");
  await page.click("z-write");
  await page.waitText("g-out", "ACCEPTED");
  await page.click("z-check");
  await page.waitText("g-out", "intact");

  const paths = await page.run("writes");
  assert.ok(paths.every((p) => p.startsWith("data/users/u_SECRETID/synctest/")), "writes stay in synctest");

  await page.click("x-run");
  await page.waitText("x-out", "Tick the box");
  assert.equal(await page.run("writes.length"), paths.length, "no delete without confirmation");
  await page.click("x-confirm");
  await page.click("x-run");
  await page.waitText("x-out", "0 failures");

  await page.click("copy");
  await page.waitFor("document.getElementById('report').value !== ''");
  const report = await page.run("document.getElementById('report').value + document.body.textContent");
  assert.ok(!report.includes("u_SECRETID"), "the user id is never shown");
  assert.match(report, /1\. Same data on both devices: Not Tested/);

  for (const width of [375, 390, 1280]) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 });
    await page.run("document.querySelectorAll('details').forEach((d) => d.open = true)");
    assert.ok(await page.run("document.documentElement.scrollWidth <= innerWidth"), width + " px has no sideways scroll");
    if (process.env.SCREENSHOT_DIR) {
      const shot = await page.send("Page.captureScreenshot", { captureBeyondViewport: true });
      fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `harness-${width}.png`), Buffer.from(shot.data, "base64"));
    }
  }
}));

test("harness reports errors and hides the user id in them", options, (t) => withPage(t, "failing", async (page) => {
  await page.click("p-write");
  await page.waitText("p-out", "write failed: unavailable");
  assert.ok((await page.text("p-out")).includes("<uid>"));
  assert.ok(!(await page.run("document.body.textContent")).includes("u_SECRETID"));
}));

test("harness without storage says so and offers no storage actions", options, (t) => withPage(t, "absent", async (page) => {
  await page.waitText("last", "Unavailable");
  assert.equal(await page.run("[...document.querySelectorAll('[data-need]')].every((b) => b.disabled)"), true);
}));
