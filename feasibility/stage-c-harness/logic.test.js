// The harness logic in Node, without a page. Everything here is SIMULATED: the platform
// is a stand-in, so passing shows what our code does and nothing about the platform.
//   node --test "feasibility/stage-c-harness/*.test.js"    (not part of npm test)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const T = require("./time-reference.js");
const { CASES, runAll } = require("./simulated-cases.js");
const { createTd03 } = require("./td03.js");
const { createPv10, REQUIRED, GAPS } = require("./pv10.js");
const { build, RECORDED, PRODUCTION, HARNESS, OUT, read, sha } = require("./build.js");
const { createPlatform } = require("../../tests/support/platform.js");
const contract = require("../../tests/support/adapter-contract.js");
const { ACCEPTED } = require("../../src/storage/maintenance.js");

const MINUTE = 60000;
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve)); };
const memory = (value = null) => ({ value, load() { return this.value && JSON.parse(JSON.stringify(this.value)); }, save(v) { this.value = JSON.parse(JSON.stringify(v)); } });

/* ---------- TR-S ---------- */

for (const { id, title, run } of CASES) test(`TR-S ${id}: ${title}`, run);

/* ---------- TD-03 module ---------- */

// A device on a platform whose leases can be slow, refused, broken or held back. Time
// moves only when a test moves it.
function device({ off = 0, store = memory(), platform = { now: Date.UTC(2027, 2, 5, 12), docs: new Map() }, load = "aaaaaa", id = "laptop" } = {}) {
  const state = { off, mono: 5000, online: true, visible: true, delayMs: 100, held: null, answer: null };
  const timers = [];
  const pass = async (ms, { stops = false } = {}) => {
    const end = platform.now + ms;
    for (;;) {
      const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      const step = (next ? next.at : end) - platform.now;
      platform.now += step;
      if (!stops) state.mono += step;
      if (!next) break;
      timers.splice(timers.indexOf(next), 1);
      next.go();
      await flush();
    }
    await flush();
  };
  const delay = (ms) => new Promise((resolve) => timers.push({ at: platform.now + ms, go: resolve }));
  const db = { doc(where) {
    if (where.split("/").length % 2) throw new TypeError("odd number of segments");
    return { async acquire({ holder, ttlMs, data }) {
      if (state.held) await state.held;
      await delay(state.delayMs / 2);
      if (!state.online) throw Object.assign(new Error("offline"), { code: "unavailable" });
      const lease = platform.docs.get(where);
      const reply = { acquired: true, version: (lease ? lease.version : 0) + 1, expiresAt: new Date(platform.now + ttlMs).toISOString(), holder };
      platform.docs.set(where, { version: reply.version, data });
      await delay(state.delayMs / 2);
      return state.answer ? state.answer(reply) : reply;
    } };
  } };
  const lines = [];
  const td = createTd03({
    db, uid: "u_SECRET", client: load, device: () => id, build: "test", mono: () => state.mono, wall: () => platform.now + state.off, delay,
    status: () => ({ online: state.online, visible: state.visible }), store, redact: (text) => text.replaceAll("u_SECRET", "<user>"), log: (text) => lines.push(text),
  });
  // Runs work while time passes, as a page would, looking at the clocks every second.
  const during = async (work, seconds = 60) => {
    let done = false;
    const running = work.finally(() => { done = true; });
    for (let i = 0; i < seconds * 10 && !done; i++) { await pass(100); td.tracker.tick(); }
    assert.ok(done, "finished in time");
    return running;
  };
  return { td, state, platform, store, lines, pass, during };
}
const states = (finding) => Object.fromEntries(finding.checks.map((c) => [c.text, c.state]));

test("TD-03 a reading keeps what was observed apart from what is calculated", async () => {
  const d = device({ off: 7000 });
  const { raw, calc } = await d.during(d.td.take("baseline"));
  assert.ok(calc.accepted, calc.reasons.join());
  for (const key of ["requestedMs", "reply", "error", "timedOut", "monoStart", "monoEnd", "wallStart", "wallEnd", "onlineStart", "onlineEnd", "visibleStart", "visibleEnd"]) assert.ok(key in raw, key);
  assert.equal(typeof raw.reply.expiresAt, "string");
  for (const key of Object.keys(calc)) assert.ok(!(key in raw), `${key} is calculated, not observed`);
  assert.ok(Object.isFrozen(raw) && Object.isFrozen(raw.reply));
  assert.ok(Math.abs(calc.differenceMs - 7000) <= calc.uncertaintyMs);
});

test("TD-03 writes only clock documents of its own, one for each reading, and hides the user", async () => {
  const d = device();
  await d.during(d.td.baseline());
  const paths = [...d.platform.docs.keys()];
  assert.equal(paths.length, 6, "the renewal uses the document of the long lease again");
  for (const where of paths) assert.match(where, /^data\/users\/u_SECRET\/stage-c-td03\/clocks\/clock-aaaaaa-\d$/);
  assert.equal(d.td.readings.length, 7);
  assert.ok(!JSON.stringify([d.store.value, d.lines]).includes("u_SECRET"));
  d.state.answer = () => { throw Object.assign(new Error("no path data/users/u_SECRET/x"), { code: "unavailable" }); };
  await d.during(d.td.take("baseline"));
  assert.ok(!JSON.stringify([d.store.value, d.lines]).includes("u_SECRET"));
  await assert.rejects(d.td.take("something"), /unknown purpose/);
});

test("TD-03 a renewal is information and never becomes the reference", async () => {
  const d = device();
  // A platform that would keep the old expiry when a lease is renewed.
  let long = null;
  d.state.answer = (reply) => { if (reply.version > 1) return { ...reply, expiresAt: long }; long = reply.expiresAt; return reply; };
  await d.during(d.td.baseline());
  const renewal = d.td.readings.at(-1);
  assert.equal(renewal.purpose, "renewal");
  assert.ok(Math.abs(renewal.calc.differenceMs) > 5 * MINUTE, "misleading by itself");
  assert.notEqual(d.td.tracker.current().reading, renewal.raw.id);
  assert.ok(Math.abs(d.td.tracker.current().reference - d.platform.now) < 200);
  assert.equal(states(T.interruptions(d.td.readings, d.td.events, []))["No jump went unnoticed"], "yes");
});

test("TR-01 needs both page loads and both lease lengths, and evidence survives the reload", async () => {
  const d = device({ off: 300 });
  await d.during(d.td.baseline());
  assert.equal(T.baseline(d.td.readings, { automaticTime: true }).met, false, "one load is not enough");
  const again = device({ off: 300, store: d.store, platform: d.platform, load: "bbbbbb" });
  assert.equal(again.td.readings.length, 7);
  await again.during(again.td.baseline());
  assert.equal(T.baseline(again.td.readings, { automaticTime: true }).met, true);
  assert.equal(T.baseline(again.td.readings).met, false, "automatic time has to be confirmed");
  const wrong = device({ off: 6000 });
  await wrong.during(wrong.td.baseline());
  assert.equal(T.baseline(wrong.td.readings, { automaticTime: true }).failed, true, "6 s off");
});

test("TR-01 fails if the lease length has an influence", async () => {
  const d = device();
  d.state.answer = (reply) => (reply.version === 1 ? { ...reply, expiresAt: new Date(Math.min(Date.parse(reply.expiresAt), d.platform.now + 30000)).toISOString() } : reply);
  await d.during(d.td.baseline());
  assert.equal(T.baseline(d.td.readings, { automaticTime: true }).failed, true);
});

async function wrongClock(follows) {
  const d = device();
  if (follows) d.state.answer = (reply) => ({ ...reply, expiresAt: new Date(Date.parse(reply.expiresAt) + d.state.off).toISOString() });
  await d.during(d.td.take("interruption"));
  assert.ok(d.td.tracker.mark("clock"));
  d.state.visible = false; // the settings cover the page
  d.td.tracker.suspend("page_hidden");
  await d.pass(40000);
  d.state.off = 20 * MINUTE;
  d.state.visible = true;
  assert.equal(d.td.tracker.current().reference, null, "not relied on");
  await d.during(d.td.several("wrong-clock", 5));
  const before = T.independence(d.td.readings, d.td.events, { witness: true });
  const again = device({ store: d.store, platform: d.platform, off: 20 * MINUTE, load: "bbbbbb" });
  again.state.answer = d.state.answer;
  await again.during(again.td.several("wrong-clock", 5));
  return { d, again, before, after: T.independence(again.td.readings, again.td.events, { witness: true }) };
}
test("TR-02 a platform with its own clock meets the criteria, but only after the reload too", async () => {
  const { before, after, again } = await wrongClock(false);
  assert.equal(before.failed || before.met, false, "open");
  assert.equal(after.met, true, JSON.stringify(after.checks));
  assert.equal(T.independence(again.td.readings, again.td.events).met, false, "the witness has to be confirmed");
  // Putting the clock right is TR-03's clock change on the laptop.
  await again.during(again.td.take("interruption"));
  again.td.tracker.mark("clock");
  again.state.off = 0;
  again.td.tracker.tick();
  const { calc } = await again.during(again.td.take("interruption"));
  assert.ok(Math.abs(calc.differenceMs) < 200);
  assert.equal(T.interruptions(again.td.readings, again.td.events, ["clock"]).met, true);
  assert.equal(T.independence(again.td.readings, again.td.events, { witness: true }).met, true, "and TR-02 still stands");
});
test("TR-02 a platform that uses the device's clock fails", async () => {
  const { before, after } = await wrongClock(true);
  assert.equal(before.failed && after.failed, true, JSON.stringify(after.checks));
});

test("TR-03 sleep counts from 5 minutes, and a lag of the monotonic clock is measured", async () => {
  for (const [minutes, met] of [[10, true], [3, false]]) {
    const d = device({ id: "iphone" });
    await d.during(d.td.take("interruption"));
    await d.during(d.td.take("interruption"));
    assert.ok(d.td.tracker.mark("sleep"));
    d.state.visible = false;
    d.td.tracker.suspend("page_hidden");
    await d.pass(minutes * MINUTE, { stops: true });
    d.state.visible = true;
    assert.equal(d.td.tracker.state(), "suspended");
    assert.equal(d.td.tracker.mark("sleep"), false, "needs a current reference");
    await d.during(d.td.take("interruption"));
    assert.equal(T.interruptions(d.td.readings, d.td.events, ["sleep"]).met, met, `${minutes} minutes`);
    assert.ok(Math.abs(d.td.events[0].recovered.lagMs - minutes * MINUTE) < 200);
  }
});

test("TR-03 a jump nobody noticed fails", () => {
  const reading = (id, differenceMs) => ({ raw: { id }, calc: { accepted: true, differenceMs, uncertaintyMs: 50, reasons: [] }, purpose: "interruption", load: "a" });
  assert.equal(T.interruptions([reading("1", 0), reading("2", 20 * MINUTE)], [], []).failed, true);
  assert.equal(T.interruptions([reading("1", 0), reading("2", 20 * MINUTE)], [{ recovered: { reading: "2" } }], []).failed, false);
});

test("TR-04 offline gives no reference; an answer that comes late is kept and never used", async () => {
  const d = device();
  await d.during(d.td.take("interruption"));
  let release;
  d.state.held = new Promise((resolve) => { release = resolve; });
  d.state.online = false;
  const attempt = await d.during(d.td.take("offline"));
  assert.deepEqual(attempt.calc.reasons, ["no_answer_in_time", "offline"]);
  assert.equal(attempt.calc.differenceMs, null, "nothing is said about the device clock");
  await d.pass(30000);
  d.state.online = true;
  d.td.tracker.interrupt();
  d.state.held = null;
  const before = d.td.tracker.epoch();
  release();
  await flush();
  await d.pass(1000);
  assert.ok(attempt.raw.lateReply.reply.expiresAt, "kept");
  assert.equal(attempt.calc.accepted, false);
  assert.equal(d.td.tracker.epoch(), before);
  assert.equal(T.offline(d.td.readings).met, false, "a new reading is still needed");
  await d.during(d.td.take("reconnected"));
  assert.equal(T.offline(d.td.readings).met, true, JSON.stringify(T.offline(d.td.readings).checks));
  assert.ok(d.store.value.readings[1].raw.lateReply, "saved as evidence");
});

test("TR-04 a request that fails at once offline is an error, not a time; an accepted one fails the test", async () => {
  const d = device();
  d.state.online = false;
  const { calc } = await d.during(d.td.take("offline"));
  assert.deepEqual(calc.reasons, ["error:unavailable", "offline"]);
  assert.deepEqual(d.td.tracker.current(), { reference: null, why: "none" });
  d.state.online = true;
  await d.during(d.td.take("offline")); // the connection was not off
  assert.equal(T.offline(d.td.readings).failed, true);
});

/* ---------- PV-10 module, with the production adapter on the stand-in ---------- */

function harness(platform, { uid = "user-1", client = "aaaaaa", device: name = "laptop", before, store = memory(), wrap = (claude) => claude, run = "1" } = {}) {
  const opened = platform.page(uid, { before });
  const listeners = new Map();
  const page = {
    addEventListener: (n, f) => listeners.set(n, f), removeEventListener: (n) => listeners.delete(n),
    document: { visibilityState: "visible", addEventListener: (n, f) => listeners.set(n, f), removeEventListener: (n) => listeners.delete(n) },
  };
  const pv = createPv10({
    claude: wrap(opened.claude), page, run, client, device: () => name, store, wait: 200,
    delay: (ms) => new Promise((resolve) => { setTimeout(resolve, Math.min(ms, 200)); }), redact: (text) => text.replaceAll(uid, "<user>"),
  });
  return { pv, store, state: opened.state, back: () => listeners.get("visibilitychange")?.() };
}
const notMet = (pv, id) => pv.finding(id).checks.filter((c) => c.state !== "yes").map((c) => `${c.text}: ${c.state} ${c.detail}`);

test("PV-10 the cases for one device are met on a platform that does what it documents", async () => {
  const platform = createPlatform();
  const { pv } = harness(platform);
  for (const [id, work] of [["PV10-01", pv.opening], ["PV10-02", pv.basics], ["PV10-03", pv.paging], ["PV10-04", pv.errors], ["PV10-05", pv.production]]) {
    assert.equal(pv.finding(id).met, false, `${id} starts open`);
    await work();
    assert.deepEqual(notMet(pv, id), [], id);
    await work(); // again, on the same data
    assert.equal(pv.finding(id).met, true, `${id} can be repeated`);
  }
  assert.ok([...platform.docs.keys()].every((p) => /^data\/users\/user-1\/private-test\/pv10-1\/app\/[a-z0-9-]+\/[^/]+$/.test(p)));
  assert.ok(!platform.calls.some((call) => call.startsWith("delete")), "nothing was deleted");
});

test("PV-10 two devices: reading, subscription, removal", async () => {
  const platform = createPlatform();
  const a = harness(platform).pv;
  const b = harness(platform, { client: "bbbbbb", device: "iphone" }).pv;
  await a.leave();
  await a.find();
  assert.equal(a.finding("PV10-06").met, false, "nothing from the other device yet");
  await b.leave();
  await a.find();
  assert.deepEqual(notMet(a, "PV10-06"), []);

  await b.addLive();
  await a.listen();
  assert.equal(a.finding("PV10-07").met, false, "what was there before is not news");
  await b.addLive();
  await a.addLive();
  await b.removal();
  a.stopListening();
  await a.afterStopping();
  assert.equal(a.finding("PV10-07").met, false, "silence means nothing until something was added");
  await b.addLive();
  await a.afterStopping();
  assert.deepEqual(notMet(a, "PV10-07"), []);

  assert.equal(b.finding("PV10-09").met || a.finding("PV10-09").met, false, "each device did one half");
  await b.listen();
  await a.removal();
  assert.deepEqual(notMet(a, "PV10-09"), []);
  assert.deepEqual(notMet(b, "PV10-09"), []);
  const deleted = platform.calls.filter((call) => call.startsWith("delete"));
  assert.ok(deleted.length === 4 && deleted.every((call) => call.includes("/private-test/pv10-1/app/live/")), "only what the test had just created");
});

test("PV-10 offline and return", async () => {
  let off = null;
  const platform = createPlatform();
  const h = harness(platform, { before: ({ name }) => {
    if (!off) return undefined;
    if (name === "set") return off.wait; // stays pending, as was observed
    throw platform.fail("unavailable");
  } });
  await h.pv.open();
  await assert.rejects(h.pv.reconnected(), /offline step first/);
  off = {};
  off.wait = new Promise((resolve) => { off.release = resolve; });
  await h.pv.offline(false);
  assert.equal(h.pv.finding("PV10-08").met, false);
  const { release } = off;
  off = null;
  release();
  await h.pv.reconnected();
  assert.deepEqual(notMet(h.pv, "PV10-08"), []);

  await h.pv.watchReturn();
  h.back();
  h.pv.stopReturn();
  assert.equal(h.pv.finding("PV10-10").met, false);
  h.pv.shown();
  assert.deepEqual(notMet(h.pv, "PV10-10"), []);
});

test("PV-10 a cached answer offline is a failure of the case", async () => {
  const platform = createPlatform();
  const h = harness(platform);
  await h.pv.open();
  await h.pv.offline(false); // everything answers and the save is confirmed
  assert.equal(h.pv.finding("PV10-08").failed, true);
  await h.pv.offline(true);
  assert.equal(h.pv.finding("PV10-08").checks[0].state, "open", "the browser says online");
});

// The checks must be able to fail: a platform with one fault each.
const doc = (claude, change) => ({ use: async (name) => {
  const real = await claude.use(name);
  return name !== "db" ? real : { ...real, ...change(real) };
} });
const queries = (real, alter) => {
  const wrap = (q) => ({ ...q, where: (...x) => wrap(q.where(...x)), orderBy: (...x) => wrap(q.orderBy(...x)), limit: (n) => wrap({ ...q.limit(n), n }), get: async () => alter(await q.get(), q.n) });
  return { collection: (where) => ({ ...wrap(real.collection(where)), doc: real.collection(where).doc }) };
};
for (const [title, id, step, change] of [
  ["changes text", "PV10-02", "basics", (real) => ({ doc: (p) => ({ ...real.doc(p), set: (d) => real.doc(p).set({ ...d, text: String(d.text).normalize("NFD") }) }) })],
  ["merges instead of replacing", "PV10-02", "basics", (real) => ({ doc: (p) => ({ ...real.doc(p), set: async (d) => real.doc(p).set({ ...((await real.doc(p).get()).data() || {}), ...d }) }) })],
  ["loses a document from a full page", "PV10-03", "paging", (real) => queries(real, (r, n) => (r.docs.length === n && n > 1 ? { ...r, docs: [...r.docs.slice(0, 7), ...r.docs.slice(8), r.docs.at(-1)] } : r))],
  ["ignores the order", "PV10-03", "paging", (real) => queries(real, (r) => ({ ...r, docs: r.docs.slice().reverse() }))],
  ["accepts documents that are too large", "PV10-04", "errors", (real) => ({ doc: (p) => ({ ...real.doc(p), set: async (d) => { if (!p.endsWith("too-large")) return real.doc(p).set(d); return undefined; } }) })],
  ["answers a refused query with an empty list", "PV10-04", "errors", (real) => queries(real, (r) => r) && { collection: (w) => { const make = (q) => ({ ...q, orderBy: () => make(q), where: () => make(q), limit: () => ({ get: async () => ({ docs: [], metadata: { fromCache: false } }) }) }); return make(real.collection(w)); } }],
  ["loses what the workspace saved", "PV10-05", "production", (real) => ({ doc: (p) => ({ ...real.doc(p), set: async (d) => (p.includes("/progress/") ? undefined : real.doc(p).set(d)) }) })],
]) {
  test(`PV-10 notices a platform that ${title}`, async () => {
    const { pv } = harness(createPlatform(), { wrap: (claude) => doc(claude, change) });
    await pv[step]().catch(() => {});
    assert.equal(pv.finding(id).met, false);
    assert.equal(pv.finding(id).failed, true, JSON.stringify(pv.finding(id).checks));
  });
}

test("PV-10 a case that breaks off is not met, and a repeat clears that", async () => {
  let broken = false;
  const platform = createPlatform();
  const { pv } = harness(platform, { before: () => { if (broken) throw platform.fail("unavailable"); } });
  await pv.basics();
  assert.equal(pv.finding("PV10-02").met, true);
  broken = true;
  await assert.rejects(pv.basics());
  assert.equal(pv.finding("PV10-02").failed, true, "earlier evidence does not stand");
  broken = false;
  await pv.basics();
  assert.equal(pv.finding("PV10-02").met, true);
});

test("PV-10 refuses to start anywhere but in a test area, and each run has its own", async () => {
  const platform = createPlatform();
  for (const run of ["1", "2"]) await harness(platform, { run }).pv.leave();
  assert.deepEqual([...new Set([...platform.docs.keys()].map((p) => p.split("/")[4]))].sort(), ["pv10-1", "pv10-2"]);
  await assert.rejects(harness(platform, { run: "../app" }).pv.open(), TypeError);
  await assert.rejects(harness(platform, { uid: null }).pv.open());
});

/* ---------- scope, isolation and locks ---------- */

// Contract cases added after the accepted run of 2026-12-24, which therefore says nothing
// about them. The page and its evidence stay as they were.
const ADDED_SINCE = ["visible"];

test("every contract case of that time is tested, or listed as a gap with its reason", () => {
  const page = read(path.join(__dirname, "page.js"));
  const named = [...page.matchAll(/contract: "([^"]+)"/g)].flatMap((m) => m[1].split(", "));
  const gaps = GAPS.flatMap((gap) => gap.contract.split(", "));
  assert.deepEqual(contract.CASES.map((c) => c.id).filter((id) => !named.includes(id) && !gaps.includes(id)), ADDED_SINCE);
  assert.deepEqual([...named, ...gaps].filter((id) => !contract.CASES.some((c) => c.id === id)), []);
  assert.deepEqual([...page.matchAll(/id: "(PV10-\d\d)"/g)].map((m) => m[1]), Object.keys(REQUIRED));
  assert.ok(GAPS.every((gap) => gap.why.length > 20));
});

test("TD-03 and PV-10 share no code, no data and no storage area", async () => {
  const [td, pv] = ["td03.js", "pv10.js"].map((name) => read(path.join(__dirname, name)));
  assert.ok(!/pv10|createArtifactAdapter|private-test/i.test(td.replace(/\/\/.*/g, "")));
  assert.ok(!/td03|timeReference|time-reference|acquire/i.test(pv.replace(/\/\/.*/g, "")));
  const platform = createPlatform();
  await harness(platform).pv.basics();
  const d = device();
  await d.during(d.td.take("baseline"));
  const area = (where) => where.split("/").slice(0, 4).join("/");
  assert.ok(![...platform.docs.keys()].map(area).some((a) => [...d.platform.docs.keys()].map(area).includes(a)));
  assert.ok(![...platform.docs.keys(), ...d.platform.docs.keys()].some((p) => p.split("/")[3] === "app"), "never the app's own data");
});

test("both maintenance locks are off, and the harness cannot switch maintenance on for real storage", () => {
  assert.deepEqual({ ...ACCEPTED }, { compaction: false, purge: false });
  assert.ok(!PRODUCTION.some((name) => name.includes("private-test")));
  const code = Object.fromEntries(HARNESS.map((name) => [name, read(path.join(__dirname, name)).replace(/\/\/.*/g, "")]));
  assert.ok(!/maintenance\s*:|openPrivateTest|deleteForever|ACCEPTED/.test(code["pv10.js"] + code["td03.js"]));
  assert.equal(code["page.js"].match(/maintenance\s*:/g).length, 1, "only for the stand-in without storage");
  assert.match(code["page.js"], /disposable: false \},\s+today: [^\n]+maintenance: \{/);
});

// The page is evidence for an accepted run. It must stay as it was, not follow src/.
test("index.html is the validated page, byte for byte", () => {
  assert.equal(sha(fs.readFileSync(OUT)), RECORDED.sha256, "the validated page was changed");
  const records = read(path.join(__dirname, "..", "..", "docs", "validation.md"));
  assert.ok(records.includes(`| SHA-256, local \`index.html\` | \`${RECORDED.sha256}\` |`), "as recorded");
  assert.ok(records.includes(`| Build | \`${RECORDED.id}\`, from production source \`${RECORDED.source}\` |`), "as recorded");
});

test("index.html holds the production files of its recorded commit and this harness, byte for byte", () => {
  const { html, info, production } = build();
  assert.ok(fs.readFileSync(OUT).equals(Buffer.from(html)), "the harness files or the recorded commit differ from the page");
  assert.equal(production.length, PRODUCTION.length);
  for (const [name, text] of production) assert.ok(html.includes(`<script data-file="${name}">\n${text}</script>`), name);
  assert.deepEqual(info, { id: RECORDED.id, source: RECORDED.source, adapter: RECORDED.adapter });
  assert.ok(RECORDED.commit.startsWith(RECORDED.source));
  assert.ok(html.startsWith("<!DOCTYPE html>"));
  assert.ok(!/<(script|link|img)[^>]+(src|href)=/i.test(html), "nothing is loaded from elsewhere");
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(html), "no network requests");
  assert.ok(fs.statSync(OUT).size < 1024 * 1024);
});
