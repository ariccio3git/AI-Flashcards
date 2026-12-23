// Checks the extended harness page in headless Microsoft Edge. The `claude` object
// below is a SIMULATION written for this test: passing proves the page's own logic
// only, and nothing about real Artifact storage.
// Run: node --test feasibility/sync-harness-extended/smoke.test.js (not part of npm test).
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
const ROOT = "data/users/u_SECRETID/synctest-ext/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in the page. One store, one "device". Records every write in window.writes.
function simulation(mode) {
  const store = new Map();
  const listeners = new Set();
  const versions = new Map();
  window.writes = [];
  window.store = store;
  const metadata = { fromCache: false, hasPendingWrites: false };
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const parent = (p) => p.slice(0, p.lastIndexOf("/"));
  const snap = (p) => {
    const text = store.get(p);
    return { id: p.split("/").pop(), exists: text !== undefined, data: () => (text === undefined ? undefined : JSON.parse(text)), metadata };
  };
  const changed = (p, type, before) => {
    for (const l of listeners) {
      if (l.doc === p) l.next(snap(p));
      else if (l.collection === parent(p)) {
        const size = [...store.keys()].filter((k) => parent(k) === l.collection).length;
        l.next({ size, metadata, docChanges: () => [{ type, doc: type === "removed" ? before : snap(p) }] });
      }
    }
  };
  const save = (p, data, op) => {
    const type = store.has(p) ? "modified" : "added";
    store.set(p, JSON.stringify(data));
    window.writes.push({ op, p });
    changed(p, type);
  };
  const doc = (p) => ({
    get: async () => snap(p),
    set: async (data) => {
      if (mode === "failing") throw fail("unavailable", "no path " + p);
      save(p, data, "set");
    },
    update: async (data) => {
      if (!store.has(p)) throw fail("invalid_argument", "no document");
      const merge = (a, b) => {
        for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] ? merge(a[k], v) : v;
        return a;
      };
      save(p, merge(JSON.parse(store.get(p)), data), "update");
    },
    delete: async () => {
      const before = snap(p);
      const had = store.delete(p);
      window.writes.push({ op: "delete", p });
      if (had) changed(p, "removed", before);
    },
    acquire: async ({ ttlMs, data }) => {
      const busy = versions.get(p)?.until > Date.now();
      const state = versions.get(p) || { version: 0, until: 0 };
      if (!busy) {
        state.version += 1;
        state.until = Date.now() + ttlMs;
        versions.set(p, state);
        save(p, { ...JSON.parse(store.get(p) || "{}"), ...data }, "acquire");
      }
      return { acquired: !busy, version: busy ? undefined : state.version, expiresAt: new Date(state.until).toISOString() };
    },
    onSnapshot: (next) => {
      const l = { doc: p, next };
      listeners.add(l);
      next(snap(p));
      return () => listeners.delete(l);
    },
  });
  const query = (p, filters = [], order = null, max = 1000) => ({
    doc: (id) => doc(p + "/" + id),
    where: (f, op, v) => query(p, [...filters, [f, op, v]], order, max),
    orderBy: (f) => query(p, filters, f, max),
    limit: (n) => {
      if (n > 1000) throw fail("invalid_argument", "limit too large");
      return query(p, filters, order, n);
    },
    get: async () => {
      const ops = { ">": (a, b) => a > b, ">=": (a, b) => a >= b };
      let docs = [...store.keys()].filter((k) => parent(k) === p).sort().map(snap)
        .filter((d) => filters.every(([f, op, v]) => ops[op](d.data()[f], v)));
      if (order) docs = docs.sort((a, b) => (a.data()[order] < b.data()[order] ? -1 : 1));
      docs = docs.slice(0, max);
      return { docs, size: docs.length, metadata };
    },
    onSnapshot: (next) => {
      const l = { collection: p, next };
      listeners.add(l);
      next({ size: 0, metadata, docChanges: () => [] });
      return () => listeners.delete(l);
    },
  });
  const api = { db: { doc, collection: (p) => query(p) }, user: { id: async () => "u_SECRETID" } };
  window.claude = { use: async (name) => (mode === "absent" ? null : api[name]) };
}

async function withPage(t, mode, body) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "harness-ext-edge-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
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
  const waitFor = async (expression, tries = 600) => {
    for (let i = 0; i < tries; i++) {
      if (await run(expression)) return;
      await sleep(50);
    }
    assert.fail("timed out waiting for " + expression);
  };
  const page = {
    send, run, waitFor,
    click: (elementId) => run(`document.getElementById('${elementId}').click()`),
    pick: (elementId, value) => run(`document.getElementById('${elementId}').value = ${JSON.stringify(value)}`),
    text: (elementId) => run(`document.getElementById('${elementId}').textContent`),
    waitText: (elementId, part) => waitFor(`document.getElementById('${elementId}').textContent.includes(${JSON.stringify(part)})`),
    confirm: async () => {
      await waitFor("!document.getElementById('confirm').hidden");
      await run("document.getElementById('confirm-yes').click()");
    },
    idle: () => waitFor("document.getElementById('stop').disabled"),
    writes: () => run("window.writes.length"),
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

const options = { skip: !EDGE && "Microsoft Edge not found", timeout: 240000 };

test("loading writes nothing and batches need confirmation", options, (t) => withPage(t, "ok", async (page) => {
  assert.equal(await page.writes(), 0, "loading writes nothing");
  for (const button of ["o-versions", "v-run", "v-race", "p-grow", "b-grow", "k-add", "k-compact", "r-run", "r-burst"]) {
    await page.click(button);
    await page.waitFor("!document.getElementById('confirm').hidden");
    await page.click("confirm-no");
    await page.waitFor("document.getElementById('confirm').hidden");
  }
  await page.click("c-run");
  await page.waitText("c-out", "Tick the box");
  assert.equal(await page.writes(), 0, "nothing written after cancelling");
}));

test("investigation controls with simulated storage", options, (t) => withPage(t, "ok", async (page) => {
  await page.click("o-inspect");
  await page.waitText("o-out", "stored data keys");
  await page.pick("offset", "-3600000");
  await page.click("o-claim");
  await page.waitFor("window.writes.some((w) => w.op === 'update')");
  await page.click("o-compare");
  await page.waitText("o-out", "claim granted to: unnamed/");
  await page.pick("offset", "0");

  await page.click("v-observe");
  await page.click("v-run");
  await page.confirm();
  await page.waitText("v-out", "#10: get=found, query missing=none");
  await page.idle();
  await page.click("v-reread");
  await page.waitText("v-out", "10 of 10 confirmed records found");

  await page.click("d-write");
  await page.waitText("d-out", "CONFIRMED");
  await page.click("d-check");
  await page.waitText("d-out", "1 stored");

  await page.click("p-grow");
  await page.confirm();
  await page.waitText("p-out", "20 of 20 written");
  await page.idle();
  await page.pick("p-size", "10");
  await page.click("p-read");
  await page.waitText("p-out", "20 documents in 3 page(s); duplicates 0; gaps 0; ascending true");
  await page.run(`store.delete(${JSON.stringify(ROOT + "page/p000007")})`);
  await page.click("p-read");
  await page.waitText("p-out", "gaps 1");
  await page.click("p-over");
  await page.waitText("p-out", "limit 1001 refused");

  await page.click("k-add");
  await page.confirm();
  await page.waitText("k-out", "added source 5 of 5");
  await page.idle();
  await page.pick("k-stop", "two");
  await page.click("k-compact");
  await page.confirm();
  await page.waitText("k-out", "deleted 2 of 5");
  await page.idle();
  await page.click("k-check");
  await page.waitText("k-out", "LOST: 0.");
  await page.pick("k-stop", "all");
  await page.click("k-compact");
  await page.confirm();
  await page.waitText("k-out", "deleted 4 of 4");
  await page.idle();
  await page.click("k-check");
  await page.waitText("k-out", "0 source and 1 checkpoint document(s). Ledger facts: 5. LOST: 0.");

  await page.click("h-create");
  await page.waitText("k-out", "Created");
  await page.click("h-compact");
  await page.waitText("k-out", "then deleted it");
  await page.click("h-update");
  await page.waitText("k-out", "not applied or uncertain, invalid_argument");
  await page.click("h-check");
  await page.waitText("k-out", "document: deleted");

  await page.click("x-add");
  await page.waitText("x-out", "card confirmed");
  await page.click("x-purge");
  await page.confirm();
  await page.waitText("x-out", "nothing purged");
  await page.idle();
  await page.click("x-tomb");
  await page.waitText("x-out", "deletion marker saved");
  await page.click("x-purge");
  await page.confirm();
  await page.waitText("x-out", "purged 1 of 1");
  await page.idle();
  await page.click("x-check");
  await page.waitText("x-out", "DELETED (marker present); stored card documents: 0");

  await page.click("w-start");
  await page.click("w-add");
  await page.waitText("w-out", "added s-");
  await page.click("w-update");
  await page.waitText("w-out", "modified s-");
  await page.click("w-delete");
  await page.waitText("w-out", "removed s-");

  await page.click("r-burst");
  await page.confirm();
  await page.waitText("r-out", "10 of 10 saved");
  await page.idle();

  // Every write stayed in the test namespace, and cleanup removes only that.
  assert.ok(await page.run(`writes.every((w) => w.p.startsWith(${JSON.stringify(ROOT)}))`), "writes stay in synctest-ext");
  await page.run("store.set('data/users/u_SECRETID/app/content/real', '{}')");
  await page.click("c-confirm");
  await page.click("c-run");
  await page.confirm();
  await page.waitText("c-out", "Deleted ");
  await page.idle();
  assert.deepEqual(await page.run("[...store.keys()]"), ["data/users/u_SECRETID/app/content/real"]);

  await page.click("copy");
  await page.waitFor("document.getElementById('report').value !== ''");
  const report = await page.run("document.getElementById('report').value + document.body.textContent");
  assert.ok(!report.includes("u_SECRETID"), "the user id is never shown");
  assert.match(report, /E01 What a read returns: Not Tested/);
  assert.equal(await page.run("document.querySelectorAll('input[type=radio][name^=test-]:checked').length"), 26);

  for (const width of [360, 375, 390, 1280]) {
    await page.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: width < 700 });
    await page.run("document.querySelectorAll('details').forEach((d) => d.open = true); document.getElementById('confirm').hidden = false");
    assert.ok(await page.run("document.documentElement.scrollWidth <= innerWidth"), width + " px has no sideways scroll");
    assert.deepEqual(await page.run(`[...document.querySelectorAll('button, select, input[type=text], summary, label.check')]
      .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent)`), [], width + " px touch targets");
    if (process.env.SCREENSHOT_DIR) {
      await page.run("document.querySelectorAll('details').forEach((d, i) => d.open = i === 0); document.getElementById('confirm').hidden = true; scrollTo(0, 0)");
      const shot = await page.send("Page.captureScreenshot", {});
      fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR, `harness-ext-${width}.png`), Buffer.from(shot.data, "base64"));
    }
  }
}));

test("an unanswered write is uncertain, not saved, and ids are hidden", options, (t) => withPage(t, "failing", async (page) => {
  await page.click("d-write");
  await page.waitText("d-out", "not confirmed, unavailable");
  await page.waitText("log", "UNCERTAIN");
  assert.ok(!(await page.run("document.body.textContent")).includes("u_SECRETID"));
  await page.click("v-run");
  await page.confirm();
  await page.waitText("v-out", "BATCH STOPPED at the first error");
}));

test("without storage, the page says so and offers no storage actions", options, (t) => withPage(t, "absent", async (page) => {
  await page.waitText("last", "Unavailable");
  assert.equal(await page.run("[...document.querySelectorAll('[data-need]')].every((b) => b.disabled)"), true);
}));
