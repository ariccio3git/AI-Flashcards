// Runs the application page in headless Microsoft Edge over the DevTools protocol, without
// dependencies. The page is served from src/ on this computer only. Each scenario has its
// own start file; everything else is what a deployment would ship.
"use strict";
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "..", "src");
const EDGE = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find((p) => p && fs.existsSync(p));
const SIMULATED_AI = path.join(__dirname, "..", "..", "dev", "simulated-ai.js");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// A stand-in for the platform as a page script (window.standIn). Served as stand-in.js,
// or given to open() as something that is there before the page's own scripts.
const STAND_IN = `(() => { const module = {}; const Buffer = { byteLength: (text) => new TextEncoder().encode(text).length };\n${fs.readFileSync(path.join(__dirname, "platform.js"), "utf8")}\nwindow.standIn = module.exports; })();`;

// scenarios: { name: { start, scripts, headers, root } }: the text of start.js, script
// addresses loaded before it, extra response headers, and a folder other than src/.
// "own" uses the real start file.
async function serve(scenarios) {
  const server = http.createServer((request, response) => {
    const [, name, ...rest] = new URL(request.url, "http://x").pathname.split("/");
    const file = rest.join("/") || "index.html";
    const scenario = scenarios[name];
    const send = (type, body) => { response.writeHead(200, { "content-type": `${type}; charset=utf-8`, ...scenario.headers }); response.end(body); };
    if (!scenario) { response.writeHead(name === "favicon.ico" ? 204 : 404); return response.end(); }
    if (file === "start.js" && scenario.start) return send(TYPES[".js"], scenario.start);
    if (file === "stand-in.js") return send(TYPES[".js"], STAND_IN);
    if (file === "simulated-ai.js") return send(TYPES[".js"], fs.readFileSync(SIMULATED_AI, "utf8"));
    const root = scenario.root || SRC;
    const full = path.join(root, file);
    if (!full.startsWith(root) || !fs.existsSync(full)) { response.writeHead(404); return response.end(); }
    let body = fs.readFileSync(full, "utf8");
    if (file === "index.html") {
      const extra = (scenario.scripts || []).map((src) => `<script src="${src}"></script>\n`).join("");
      body = body.replace('<script src="start.js">', `${extra}<script src="start.js">`);
    }
    send(TYPES[path.extname(full)], body);
  });
  await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  return { address: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-app-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  let port;
  for (let i = 0; i < 300 && !port; i++) {
    await sleep(50);
    if (fs.existsSync(portFile)) [port] = fs.readFileSync(portFile, "utf8").split("\n");
  }
  assert.ok(port, "browser did not start");

  async function connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const pending = new Map();
    const problems = [];
    let count = 0;
    socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.id) return pending.get(msg.id)(msg);
      if (msg.method === "Runtime.exceptionThrown") problems.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") problems.push(msg.params.entry.text);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      pending.set(++count, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
      socket.send(JSON.stringify({ id: count, method, params }));
    });
    return { send, problems, close: () => socket.close() };
  }

  // first: a script that runs in the page before its own ones.
  async function open(url, { first = "" } = {}) {
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    const tab = await connect(target.webSocketDebuggerUrl);
    const { send } = tab;
    const run = async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description || exceptionDetails.text}\nin ${expression}`);
      return result.value;
    };
    const waitFor = async (expression) => {
      for (let i = 0; i < 100; i++) {
        if (await run(expression).catch(() => false)) return;
        await sleep(50);
      }
      assert.fail(`timed out waiting for ${expression}\npage: ${await run("document.body.innerText")}`);
    };
    // Finders used by the tests: `one` by selector, `named` by what a control is called.
    const HELPERS = `
      window.one = (selector) => document.querySelector(selector);
      window.seen = (e) => !!e && e.getClientRects().length > 0;
      window.nameOf = (e) => (e.getAttribute("aria-label") || (e.labels && [...e.labels].map((l) => l.innerText).join(" ")) || e.innerText || "").replace(/\\s+/g, " ").trim();
      window.named = (name) => { const scope = one("dialog[open]") || document; return [...scope.querySelectorAll("a, button, input, select, textarea, summary")].find((e) => seen(e) && nameOf(e) === name); };`;
    await send("Page.addScriptToEvaluateOnNewDocument", { source: HELPERS + first });
    await send("Runtime.enable");
    await send("Log.enable");
    await send("Page.enable");
    await send("Emulation.setFocusEmulationEnabled", { enabled: true }); // several pages at once
    await send("Page.navigate", { url });
    const has = (text) => waitFor(`document.body.innerText.includes(${JSON.stringify(text)})`);
    const quote = JSON.stringify;
    return {
      ...tab, run, waitFor, has,
      hasNot: (text) => waitFor(`!document.body.innerText.includes(${quote(text)})`),
      click: async (name) => { await waitFor(`!!named(${quote(name)})`); await run(`{ const e = named(${quote(name)}); e.focus(); e.click(); }`); },
      type: async (name, text) => {
        await waitFor(`!!named(${quote(name)})`);
        await run(`{ const e = named(${quote(name)}); e.focus(); e.select(); }`);
        if (text) await send("Input.insertText", { text });
        else await run(`{ const e = document.activeElement; e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); }`);
      },
      value: (name) => run(`named(${quote(name)}).value`),
      key: async (key, code, more = {}) => {
        await send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: code, ...more });
        await send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code });
      },
      // Picks files in a file field, as the browser's own dialog would.
      pick: async (selector, ...paths) => {
        const { root } = await send("DOM.getDocument");
        const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector });
        await send("DOM.setFileInputFiles", { nodeId, files: paths });
      },
      go: (hash) => run(`location.hash = ${quote(hash)}`),
      size: (width, height = 900) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 }),
      scheme: (value) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] }),
      shot: async (name) => {
        if (!process.env.SCREENSHOT_DIR) return;
        const { data } = await send("Page.captureScreenshot");
        fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `${name}.png`), Buffer.from(data, "base64"));
      },
      reload: () => send("Page.reload"),
    };
  }

  // Asks our own instance to shut down, so that its child processes exit too.
  async function close() {
    const exited = new Promise((resolve) => { child.once("exit", resolve); });
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const browser = await connect(webSocketDebuggerUrl);
    browser.send("Browser.close").catch(() => {});
    await Promise.race([exited, sleep(5000)]);
    if (child.exitCode === null) child.kill();
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Edge can hold a file briefly */ }
  }
  return { open, close };
}

module.exports = { EDGE, STAND_IN, serve, launch, sleep };
