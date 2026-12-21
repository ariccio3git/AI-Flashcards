// Drives the prototype in headless Microsoft Edge over the DevTools protocol.
// No dependencies. The `claude` object used here is a SIMULATION written for
// these tests: passing proves the page's handling, not the platform's behaviour.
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
const PAGE = pathToFileURL(path.join(__dirname, "..", "prototype", "index.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in the page. `mode` selects which outcome the stand-in produces.
function simulation(mode) {
  const good = { cards: [1, 2, 3].map((n) => ({ front: "Sim Q" + n, back: "Sim A" + n })) };
  const fail = (code) => Promise.reject({ code });
  const api = {
    sample: {
      json: () => (mode === "invalid" ? Promise.resolve({ cards: [] })
        : mode === "denied" ? fail("not_granted") : Promise.resolve(good)),
    },
    user: { id: () => Promise.resolve("u_sim") },
    db: {
      doc: (p) => ({
        set: (data) => (mode === "denied" ? fail("invalid_argument")
          : Promise.resolve(localStorage.setItem("sim:" + p, JSON.stringify(data)))),
        get: () => {
          const raw = localStorage.getItem("sim:" + p);
          return Promise.resolve({ exists: raw !== null, data: () => JSON.parse(raw) });
        },
      }),
    },
    downloads: { save: () => (mode === "denied" ? fail("declined") : Promise.resolve({ status: "saved" })) },
  };
  window.claude = { use: (name) => Promise.resolve(mode === "absent" ? null : api[name]) };
}

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-edge-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run",
    "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  let port;
  for (let i = 0; i < 200 && !port; i++) {
    await sleep(50);
    if (fs.existsSync(portFile)) port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  }
  assert.ok(port, "browser did not start");
  return { child, profile, port };
}

// Asks our own headless instance to shut down, so its child processes exit too.
async function closeBrowser({ child, port }) {
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.send(JSON.stringify({ id: 1, method: "Browser.close" }));
  await Promise.race([exited, sleep(5000)]);
  if (child.exitCode === null) child.kill();
  await sleep(500);
}

async function openTab(port, simulate) {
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
  const ready = () => waitFor("document.readyState === 'complete' && !document.body.textContent.includes('Checking…')");
  await send("Runtime.enable");
  await send("Page.enable");
  if (simulate) await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${simulation})(${JSON.stringify(simulate)})` });
  await send("Page.navigate", { url: PAGE });
  await sleep(100);
  await ready();
  return {
    send, run, waitFor, problems,
    click: (elementId) => run(`document.getElementById('${elementId}').click()`),
    text: (elementId) => run(`document.getElementById('${elementId}').textContent`),
    disabled: (elementId) => run(`document.getElementById('${elementId}').disabled`),
    reload: async () => { await send("Page.reload"); await sleep(200); await ready(); },
    close: () => socket.close(),
  };
}

test("prototype in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 90000 }, async (t) => {
  const browser = await launch();
  t.after(async () => {
    await closeBrowser(browser);
    try {
      fs.rmSync(browser.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (error) {
      t.diagnostic("temporary profile not removed: " + error.code); // Edge can hold a file briefly
    }
  });
  const step = async (name, simulate, body) => t.test(name, async () => {
    const page = await openTab(browser.port, simulate);
    await page.run("localStorage.clear()");
    await body(page);
    assert.deepEqual(page.problems, []);
    page.close();
  });

  await step("native: without Claude, AI, Claude storage and download are off", null, async (page) => {
    for (const elementId of ["generate", "db-save", "db-load", "download"]) assert.equal(await page.disabled(elementId), true, elementId);
    assert.match(await page.text("gen-status"), /not available/);
  });

  await step("native: sample deck flips and moves", null, async (page) => {
    await page.click("sample-deck");
    const front = await page.text("card");
    await page.click("card");
    assert.notEqual(await page.text("card"), front);
    assert.match(await page.text("position"), /1 of 3 · back/);
    await page.click("next");
    assert.match(await page.text("position"), /2 of 3 · front/);
  });

  await step("native: browser storage survives a reload", null, async (page) => {
    await page.click("sample-deck");
    const front = await page.text("card");
    await page.click("local-save");
    await page.reload();
    assert.equal(await page.text("card"), "No cards yet.");
    await page.click("local-load");
    assert.equal(await page.text("card"), front);
  });

  await step("native: clipboard attempt reports an outcome", null, async (page) => {
    await page.click("sample-deck");
    await page.click("copy");
    await page.waitFor("document.getElementById('export-status').textContent !== ''");
    t.diagnostic("clipboard on file://: " + (await page.text("export-status")));
  });

  await step("native: no sideways scroll at 360, 768 and 1280 px", null, async (page) => {
    await page.click("sample-deck");
    for (const width of [360, 768, 1280]) {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
      assert.ok(await page.run("document.documentElement.scrollWidth <= innerWidth"), width + " px");
      if (process.env.SCREENSHOT_DIR) {
        const shot = await page.send("Page.captureScreenshot", { captureBeyondViewport: true });
        fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `proto-${width}.png`), Buffer.from(shot.data, "base64"));
      }
    }
  });

  await step("simulated: generate, then save and reload from storage", "ok", async (page) => {
    await page.run("document.getElementById('topic').value = 'tides'");
    await page.click("generate");
    await page.waitFor("document.getElementById('card').textContent === 'Sim Q1'");
    await page.click("db-save");
    await page.waitFor("document.getElementById('db-status').textContent.startsWith('Saved')");
    await page.reload();
    await page.click("db-load");
    await page.waitFor("document.getElementById('card').textContent === 'Sim Q1'");
    await page.click("download");
    await page.waitFor("document.getElementById('export-status').textContent.includes('handed')");
  });

  await step("simulated: an invalid reply shows an error and no cards", "invalid", async (page) => {
    await page.run("document.getElementById('topic').value = 'tides'");
    await page.click("generate");
    await page.waitFor("document.getElementById('gen-status').textContent.includes('rejected')");
    assert.equal(await page.text("card"), "No cards yet.");
  });

  await step("simulated: refusals are shown, not hidden", "denied", async (page) => {
    await page.run("document.getElementById('topic').value = 'tides'");
    await page.click("generate");
    await page.waitFor("document.getElementById('gen-status').textContent.includes('not_granted')");
    await page.click("sample-deck");
    await page.click("db-save");
    await page.waitFor("document.getElementById('db-status').textContent.includes('invalid_argument')");
    await page.click("download");
    await page.waitFor("document.getElementById('export-status').textContent.includes('declined')");
  });

  await step("simulated: capabilities resolving null are reported as unavailable", "absent", async (page) => {
    assert.equal(await page.disabled("generate"), true);
    assert.match(await page.text("db-status"), /not available/);
  });
});
