// Local checks of the FT-1 harness (FT1-A1 to A4). They show nothing about ChatGPT itself:
// the chat is simulated here. Needs Microsoft Edge for the page checks.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { StreamableHTTPClientTransport } = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
const { checkDelivery, checkReview, optionKey } = require("./cards.js");

const card = (n, changes) => ({ front: `Question ${n}?`, back: `Answer ${n}`, distractors: [`Wrong ${n}a`, `Wrong ${n}b`, `Wrong ${n}c`], ...changes });
const delivery = (count = 8, changes = {}) => ({ topic: "The water cycle", requestedCount: count, cards: Array.from({ length: count }, (_, i) => card(i + 1)), ...changes });

/* ---------- helpers ---------- */

// Starts the server exactly as `npm start` does, with extra Node options in front.
function startServer(extra = [], env = process.env) {
  const args = require("./package.json").scripts.start.split(" ").slice(1);
  const child = spawn(process.execPath, [...extra, ...args, "0"], { cwd: __dirname, env });
  let output = "";
  return new Promise((resolve, reject) => {
    const read = (data) => {
      output += data;
      const port = /127\.0\.0\.1:(\d+)\/mcp/.exec(output);
      if (port) resolve({ child, port: Number(port[1]), url: `http://127.0.0.1:${port[1]}/mcp`, output: () => output });
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("exit", (code) => reject(new Error(`server exited with ${code}: ${output}`)));
  });
}
async function connect(url) {
  const client = new Client({ name: "ft1-test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  return client;
}
const raw = (port, { method = "POST", url = "/mcp", headers = {}, body = "" } = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: "127.0.0.1", port, method, path: url, headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers } }, (res) => {
    let text = "";
    res.on("data", (d) => { text += d; });
    res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text }));
  });
  req.on("error", reject);
  req.end(body);
});
const rpc = (method, params = {}) => JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });

/* ---------- FT1-A1: validation ---------- */

test("A1 valid cards are accepted, with any shortfall stated", () => {
  const full = checkDelivery(delivery());
  assert.deepEqual([full.ok, full.cards.length, full.missing, full.rejected.length], [true, 8, 0, 0]);
  for (const n of [5, 30]) assert.equal(checkDelivery(delivery(n)).cards.length, n);
  assert.equal(checkDelivery(delivery(8, { cards: delivery(6).cards })).missing, 2);
  assert.equal(checkDelivery(delivery(5, { cards: [card(1, { front: "é".repeat(300), back: "😀".repeat(500) })] })).ok, true);
});

test("A1 each kind of bad card is left out with its reason; good ones stay", () => {
  const bad = [
    [{ front: "  " }, /"front" must be text/], [{ back: "" }, /"back" must be text/], [{ front: 7 }, /"front" must be text/],
    [{ front: "x".repeat(301) }, /front is longer than 300/], [{ back: "x".repeat(501) }, /back is longer than 500/],
    [{ distractors: ["a", "b", "x".repeat(501)] }, /distractor is longer than 500/],
    [{ distractors: ["a", "b"] }, /exactly three/], [{ distractors: ["a", "b", "c", "d"] }, /exactly three/], [{ distractors: undefined }, /exactly three/],
    [{ distractors: ["a", " ", "c"] }, /Every wrong answer/], [{ distractors: ["a", {}, "c"] }, /Every wrong answer/],
    [{ distractors: ["Evaporation", " evaporation. ", "c"] }, /Two wrong answers are the same/],
    [{ distractors: ["answer  1", "b", "c"] }, /same as the correct answer/],
    [{ hint: "extra" }, /Unknown field "hint"/],
  ];
  for (const [change, reason] of bad) {
    const result = checkDelivery(delivery(8, { cards: [card(1, change), card(2)] }));
    assert.equal(result.cards.length, 1, JSON.stringify(change));
    assert.equal(result.rejected[0].position, 1);
    assert.match(result.rejected[0].reasons.join(" "), reason);
  }
  assert.match(checkDelivery(delivery(8, { cards: [null, "text", []] })).problems.join(" "), /No card passed.*must be an object/);
});

test("A1 a bad request is refused as a whole", () => {
  const cases = [
    [undefined, /must be an object/], [[], /must be an object/],
    [delivery(8, { topic: "" }), /"topic"/], [delivery(8, { topic: "x".repeat(81) }), /"topic"/],
    [delivery(8, { requestedCount: 4 }), /"requestedCount"/], [delivery(8, { requestedCount: 31 }), /"requestedCount"/],
    [delivery(8, { requestedCount: "8" }), /"requestedCount"/], [delivery(8, { requestedCount: 7 }), /8 cards were sent, but 7/],
    [delivery(8, { cards: [] }), /at least one/], [delivery(8, { cards: "none" }), /at least one/],
    [delivery(31), /at most 30/], [delivery(8, { path: "../secret" }), /Unknown field "path"/],
  ];
  for (const [input, reason] of cases) {
    const result = checkDelivery(input);
    assert.equal(result.ok, false);
    assert.match(result.problems.join(" "), reason);
  }
  assert.match(checkReview({ topic: "T", cards: [card(1), card(2, { back: "" })] }).problems.join(" "), /Card 2: "back"/);
});

test("A1 meaningful differences between options are kept", () => {
  for (const [a, b] of [["mW", "MW"], ["C", "C++"], ["año", "ano"], ["1.5", "15"]]) assert.notEqual(optionKey(a), optionKey(b));
  assert.equal(optionKey("caf\u00e9 noir"), optionKey("cafe\u0301  noir."));
});

/* ---------- FT1-A2, A4: the server ---------- */

test("A2 and A4 the server", async (t) => {
  // Reports any attempt to connect out or look up a name.
  const guard = path.join(__dirname, "no-outgoing.cjs");
  const canary = "sk-canary-value-that-must-not-appear";
  const server = await startServer(["--require", guard], { ...process.env, OPENAI_API_KEY: canary });
  t.after(() => server.child.kill());
  const client = await connect(server.url);
  t.after(() => client.close());
  const seen = [];

  await t.test("lists exactly two tools and one page, linked the MCP Apps way", async () => {
    const { McpUiToolMetaSchema, McpUiResourceMetaSchema, RESOURCE_MIME_TYPE } = await import("@modelcontextprotocol/ext-apps");
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name), ["review_flashcards", "submit_review"]);
    for (const tool of tools) McpUiToolMetaSchema.parse(tool._meta.ui);
    assert.equal(tools[0].annotations.readOnlyHint, true);
    assert.deepEqual(tools[1]._meta.ui.visibility, ["app"]);
    const { resources } = await client.listResources();
    assert.deepEqual(resources.map((r) => r.uri), [tools[0]._meta.ui.resourceUri]);
    const { contents } = await client.readResource({ uri: resources[0].uri });
    assert.equal(contents[0].mimeType, RESOURCE_MIME_TYPE);
    McpUiResourceMetaSchema.parse(contents[0]._meta.ui);
    seen.push(tools, contents);
  });

  await t.test("calls work, and the client's own schema check of the results passes", async () => {
    const good = await client.callTool({ name: "review_flashcards", arguments: delivery() });
    assert.equal(good.structuredContent.cards.length, 8);
    const part = await client.callTool({ name: "review_flashcards", arguments: delivery(8, { cards: [card(1), card(2, { back: "" })] }) });
    assert.match(part.content[0].text, /1 of 8.*\nCard 2 was refused/);
    const bad = await client.callTool({ name: "review_flashcards", arguments: delivery(31) });
    assert.equal(bad.isError, true);
    assert.match(bad.content[0].text, /at most 30/);
    const cards = [card(1, { back: "Edited" })];
    const done = await client.callTool({ name: "submit_review", arguments: { topic: "T", cards } });
    assert.deepEqual(done.structuredContent.received, cards);
    assert.match(done.structuredContent.code, /^[0-9a-f]{8}$/);
    seen.push(good, part, bad, done);
  });

  await t.test("nothing else is offered", async () => {
    await assert.rejects(client.callTool({ name: "toString", arguments: {} }), /Unknown tool/);
    for (const uri of ["file:///C:/Windows/win.ini", "ui://ft1/../server.js"]) await assert.rejects(client.readResource({ uri }), /Unknown resource/);
    await assert.rejects(client.listPrompts());
  });

  await t.test("HTTP requests outside the test are refused", async () => {
    const status = async (options) => (await raw(server.port, options)).status;
    const body = rpc("tools/list");
    const ok = await raw(server.port, { body });
    assert.equal(ok.status, 200);
    assert.match(ok.headers["content-type"], /^application\/json/); // not a stream
    assert.equal(ok.headers["access-control-allow-origin"], undefined);
    assert.equal(await status({ body, headers: { origin: "https://chatgpt.com" } }), 200);
    assert.equal(await status({ body, headers: { origin: "https://example.com" } }), 403);
    assert.equal(await status({ body, headers: { host: "example.com" } }), 403);
    assert.equal(await status({ url: "/server.js", method: "GET" }), 404);
    assert.equal(await status({ url: "/mcp/../package.json", method: "GET" }), 404);
    assert.equal(await status({ method: "GET" }), 405);
    assert.equal(await status({ body: "{" }), 400);
    // Chunked, so the size is not announced; and announced.
    assert.equal(await status({ body: "x".repeat(300 * 1024), headers: { "transfer-encoding": "chunked" } }), 413);
    assert.equal(await status({ headers: { "content-length": 300 * 1024 }, body: "x".repeat(300 * 1024) }).catch((e) => (e.code === "ECONNRESET" ? 413 : e.code)), 413);
    const largest = delivery(30, { cards: Array.from({ length: 30 }, () => card(1, { front: "x".repeat(300), back: "y".repeat(500), distractors: ["a", "b", "c"].map((c) => c.repeat(500)) })) });
    assert.equal((await client.callTool({ name: "review_flashcards", arguments: largest })).structuredContent.cards.length, 30);
  });

  await t.test("listens on this computer only", async () => {
    const addresses = Object.values(os.networkInterfaces()).flat().filter((a) => a.family === "IPv4" && !a.internal);
    for (const { address } of addresses) {
      await assert.rejects(new Promise((resolve, reject) => {
        const req = http.get({ host: address, port: server.port, timeout: 1500 }, resolve);
        req.on("timeout", () => req.destroy(new Error("timeout")));
        req.on("error", reject);
      }), address);
    }
  });

  await t.test("too many requests are refused", async () => {
    // Ten at a time (the server allows 50 connections), over two minutes' worth in case the clock turns.
    const seenStatus = new Set();
    for (let i = 0; i < 25; i++) for (const r of await Promise.all(Array.from({ length: 10 }, () => raw(server.port, { method: "GET" })))) seenStatus.add(r.status);
    assert.deepEqual([...seenStatus].sort(), [405, 429]);
  });

  await t.test("A4 no key is used or shown, and nothing is called", () => {
    assert.doesNotMatch(JSON.stringify(seen) + server.output(), new RegExp(canary));
    assert.doesNotMatch(server.output(), /OUTGOING/);
    assert.doesNotMatch(server.output(), /Question|Answer|Edited/); // no card text in the log
    const code = ["server.js", "cards.js", "review.html"].map((f) => fs.readFileSync(path.join(__dirname, f), "utf8")).join("\n");
    assert.doesNotMatch(code, /api[_-]?key|authorization|openai\.com\/v1|\bfetch\(|XMLHttpRequest|http\.(get|request)\(|https:\/\/api/i);
  });
});

test("A4 the guard itself notices an outgoing connection", async () => {
  const child = spawn(process.execPath, ["--require", path.join(__dirname, "no-outgoing.cjs"), "-e", "require('net').connect(9,'127.0.0.1').on('error',()=>{})"]);
  let output = "";
  child.stderr.on("data", (d) => { output += d; });
  await new Promise((resolve) => child.once("close", resolve));
  assert.match(output, /OUTGOING/);
});

/* ---------- FT1-A3: the page ---------- */

const EDGE = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find((p) => p && fs.existsSync(p));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The stand-in chat: a sandboxed frame under the page rules of the MCP Apps specification.
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'self'";
function hostPage(html) {
  const framed = html.replace("<head>", `<head><meta http-equiv="Content-Security-Policy" content="${CSP}">`);
  return `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><script>
    window.log = [];
    const frame = document.createElement("iframe");
    frame.sandbox = "allow-scripts"; frame.style.cssText = "border:0;width:100%;height:300px;display:block";
    window.toPage = (m) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...m }, "*");
    window.addEventListener("message", ({ data }) => { log.push(data); if (data.method === "ui/notifications/size-changed") frame.style.height = data.params.height + "px"; });
    frame.srcdoc = ${JSON.stringify(framed).replace(/</g, "\\u003c")};
    document.body.append(frame);
  </script>`;
}

async function browser(t) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ft1-edge-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--disable-features=IsolateSandboxedIframes", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(50);
  await sleep(50);
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  t.after(async () => {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const socket = new WebSocket(webSocketDebuggerUrl);
    await new Promise((resolve) => { socket.onopen = resolve; });
    socket.send(JSON.stringify({ id: 1, method: "Browser.close" }));
    await Promise.race([exited, sleep(5000)]);
    if (child.exitCode === null) child.kill();
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { t.diagnostic(`temporary profile not removed: ${error.code}`); }
  });
  return port;
}

async function openChat(port, address, { width, height, mobile, theme }) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  const problems = [];
  const contexts = [];
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) pending.get(m.id)(m);
    else if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.text);
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") problems.push(m.params.entry.text);
    else if (m.method === "Runtime.executionContextCreated") contexts.push(m.params.context);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression, contextId) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, contextId, returnByValue: true, awaitPromise: true, userGesture: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  const until = async (check, what) => {
    for (let i = 0; i < 100; i++) { const value = await check(); if (value) return value; await sleep(50); }
    assert.fail(`timed out waiting for ${what}`);
  };
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: mobile ? 3 : 1 });
  contexts.length = 0;
  const { frameId } = await send("Page.navigate", { url: address });
  const inner = await until(() => contexts.find((c) => c.auxData.isDefault && c.auxData.frameId !== frameId), "the page's frame");
  const host = (expression) => evaluate(expression);
  const page = (expression) => evaluate(expression, inner.id);
  const message = (method, from = 0) => until(async () => (await host(`log.slice(${from})`)).find((m) => m.method === method), method);
  const chat = {
    host, page, until, message, problems, close: () => socket.close(),
    answer: (m) => host(`toPage(${JSON.stringify(m)})`),
    text: () => page("document.body.innerText"),
    press: (name) => page(`(() => { const b = [...document.querySelectorAll("button")].find((b) => (b.ariaLabel || b.textContent) === ${JSON.stringify(name)}); if (!b || b.disabled) throw new Error("no such button"); b.click(); })()`),
    type: (index, value) => page(`(() => { const f = document.querySelectorAll("textarea")[${index}]; f.value = ${JSON.stringify(value)}; f.dispatchEvent(new Event("input", { bubbles: true })); })()`),
    shot: async (name) => { if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, name), Buffer.from((await send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64")); },
  };
  const hello = await message("ui/initialize");
  await chat.answer({ id: hello.id, result: { protocolVersion: "2026-01-26", hostInfo: { name: "stand-in", version: "1" }, hostCapabilities: { serverTools: {} }, hostContext: { theme } } });
  await message("ui/notifications/initialized");
  return chat;
}

test("A3 the review page in a simulated chat", { skip: !EDGE && "Microsoft Edge not found", timeout: 60000 }, async (t) => {
  const apps = await import("@modelcontextprotocol/ext-apps");
  const [server, port] = await Promise.all([startServer(), browser(t)]);
  t.after(() => server.child.kill());
  const client = await connect(server.url);
  t.after(() => client.close());
  const { contents } = await client.readResource({ uri: "ui://ft1/review.html" });
  const site = http.createServer((req, res) => {
    res.writeHead(req.url === "/" ? 200 : 204, { "content-type": "text/html; charset=utf-8" });
    res.end(req.url === "/" ? hostPage(contents[0].text) : "");
  });
  await new Promise((resolve) => site.listen(0, "127.0.0.1", resolve));
  t.after(() => { site.close(); site.closeAllConnections(); });
  const address = `http://127.0.0.1:${site.address().port}/`;

  const screens = [["laptop", { width: 1280, height: 800, mobile: false, theme: "light" }], ["iPhone width", { width: 390, height: 844, mobile: true, theme: "dark" }]];
  for (const [name, screen] of screens) {
    await t.test(name, async () => {
      const chat = await openChat(port, address, screen);
      assert.match(await chat.text(), /Waiting for the cards/);
      const input = delivery();
      input.cards[2].front = '<img src=x onerror="window.hacked=1"><b>bold</b>';
      await chat.answer({ method: "ui/notifications/tool-input", params: { arguments: input } });
      await chat.answer({ method: "ui/notifications/tool-result", params: await client.callTool({ name: "review_flashcards", arguments: input }) });
      await chat.until(async () => (await chat.text()).includes("8 of 8 cards"), "the cards");
      assert.equal(await chat.page('document.querySelectorAll("#cards > li").length'), 8);

      // Card text is text, never markup.
      assert.match(await chat.text(), /<b>bold<\/b>/);
      assert.equal(await chat.page('document.querySelectorAll("#cards img, #cards b").length + (window.hacked || 0)'), 0);
      await chat.shot(`${screen.width}-review.png`);

      await chat.press("Edit card 1");
      assert.equal(await chat.page('document.activeElement.tagName'), "TEXTAREA");
      await chat.shot(`${screen.width}-edit.png`);
      const layout = await chat.page(`({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        smallest: Math.min(...[...document.querySelectorAll("button, textarea")].filter((n) => n.offsetParent).map((n) => n.getBoundingClientRect().height)),
        font: parseFloat(getComputedStyle(document.querySelector("textarea")).fontSize), theme: document.documentElement.dataset.theme })`);
      assert.ok(layout.overflow <= 0, "no sideways scrolling");
      assert.ok(layout.smallest >= 44, `controls at least 44 px, found ${layout.smallest}`);
      assert.ok(layout.font >= 16, "no zoom on focus");
      assert.equal(layout.theme, screen.theme);

      // A mistake is refused by the server, explained, and can be corrected.
      await chat.type(1, "");
      await chat.press("Done card 1");
      await chat.press("Remove card 2");
      assert.match(await chat.text(), /Accept 7 cards/);
      let from = await chat.host("log.length");
      const relay = async () => {
        const call = await chat.message("tools/call", from);
        await chat.answer({ id: call.id, result: await client.callTool(call.params) });
        return call;
      };
      await chat.press("Accept 7 cards");
      await relay();
      await chat.until(async () => /Not sent[^]*Card 1: "back"/.test(await chat.text()), "the reason");
      await chat.press("Edit card 1");
      await chat.type(1, "My edited answer");
      from = await chat.host("log.length");
      await chat.press("Accept 7 cards");
      const call = await relay();
      assert.equal(call.params.name, "submit_review");
      assert.equal(call.params.arguments.cards.length, 7);
      assert.ok(!call.params.arguments.cards.some((c) => c.front === "Question 2?"));
      await chat.until(async () => (await chat.text()).includes("The server received 7 cards. Confirmation"), "the confirmation");
      assert.match(await chat.text(), /My edited answer/);
      await chat.shot(`${screen.width}-done.png`);

      // Every message the page sent follows the published MCP Apps schemas.
      const sent = await chat.host("log");
      const schemas = { "ui/initialize": apps.McpUiInitializeRequestSchema, "ui/notifications/initialized": apps.McpUiInitializedNotificationSchema, "ui/notifications/size-changed": apps.McpUiSizeChangedNotificationSchema };
      for (const m of sent) if (m.method !== "tools/call") schemas[m.method].parse(m);
      assert.ok(sent.some((m) => m.method === "ui/notifications/size-changed"));
      assert.deepEqual(chat.problems, []);
      chat.close();
    });
  }

  await t.test("a refusal, a lost connection and partly refused cards are explained", async () => {
    const chat = await openChat(port, address, screens[1][1]);
    await chat.answer({ method: "ui/notifications/tool-result", params: await client.callTool({ name: "review_flashcards", arguments: delivery(31) }) });
    await chat.until(async () => /were not accepted[^]*at most 30/.test(await chat.text()), "the refusal");
    const mixed = delivery(8, { cards: [card(1), card(2, { distractors: ["a", "b"] })] });
    await chat.answer({ method: "ui/notifications/tool-result", params: await client.callTool({ name: "review_flashcards", arguments: mixed }) });
    await chat.until(async () => /1 of 8 cards[^]*Card 2 was left out: "distractors" must hold exactly three/.test(await chat.text()), "the partial result");
    const from = await chat.host("log.length");
    await chat.press("Accept 1 card");
    const call = await chat.message("tools/call", from);
    await chat.answer({ id: call.id, error: { code: -32000, message: "Server unreachable" } });
    await chat.until(async () => /Not sent. Server unreachable/.test(await chat.text()), "the error");
    assert.equal(await chat.page('document.getElementById("accept").disabled'), false);
    chat.close();
  });
});
