// Compaction and the exact encoding of history. Devices and storage are simulated.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const D = require("../src/core/documents.js");
const A = require("../src/core/archive.js");
const {
  WRONG, card, deck, tick, world, pair, confirmed, sync, fresh, start, rate, totals, option, visible, cardOf, neverOverwritten,
} = require("./support/world.js");

test.afterEach(neverOverwritten);

// Merges any two or more small documents, instead of waiting for twenty.
const EAGER = { maintenance: { compaction: true }, capacity: { warn: 0 } };
const seeded = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const deckPaths = (server) => server.paths().filter((p) => p.includes("/d1~"));

test("the encoding of history is exact, for any value and any key", () => {
  const same = (value) => assert.equal(D.canonical(A.unpack(JSON.parse(JSON.stringify(A.pack(value))))), D.canonical(value));
  same({});
  same({ a: 1.5, b: [true, false, null, "", "é😀", { q: "1", z: -3 }], c: { q: "1", z: -3 }, d: {}, e: [], f: "a", g: "aa" });
  same(JSON.parse('{"__proto__":{"constructor":{"x":1}},"toString":["__proto__"]}'));
  const random = seeded(7);
  const make = (depth) => {
    const kind = Math.floor(random() * (depth ? 6 : 4));
    if (kind === 0) return Math.floor(random() * 9) - 4;
    if (kind === 1) return ["x", "xy", "2027-03-05", "é", ""][Math.floor(random() * 5)];
    if (kind === 2) return [null, true, false][Math.floor(random() * 3)];
    if (kind === 3) return random();
    if (kind === 4) return Array.from({ length: Math.floor(random() * 4) }, () => make(depth - 1));
    return Object.fromEntries(Array.from({ length: Math.floor(random() * 5) }, () => ["k" + Math.floor(random() * 6), make(depth - 1)]));
  };
  for (let i = 0; i < 500; i++) same({ root: make(5) });
});

test("a damaged checkpoint is reported, never read as empty or partly", async () => {
  const env = await pair();
  await start(env.a, "s1");
  await rate(env.a, "s1", "c1");
  await confirmed(env.a.ws.moveTo("s1", 1));
  assert.ok((await (await fresh(env, EAGER)).compact({ groups: 9 })).removed);
  const path = env.server.paths().find((p) => env.server.peek(p).packed);
  const doc = env.server.peek(path);
  doc.packed.strings.length = 2;
  env.server.seed(path, doc);
  const ws = await fresh(env, EAGER);
  assert.equal(ws.list()[0].status, "progress_damaged");
  await ws.compact({ groups: 9 });
  assert.deepEqual(env.server.peek(path), doc, "left as found");
});

/* ---------- histories ---------- */

// Three devices study, rate, edit, delete and restore, sometimes offline, with wrong
// clocks and dates. Returns every document they stored.
async function randomHistory(seed) {
  const random = seeded(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const env = world();
  const devices = [];
  for (let i = 0; i < 3; i++) devices.push(await env.device());
  await confirmed(devices[0].ws.createDeck(deck()));
  await sync(...devices);
  devices.forEach((d) => { d.clock.skew = Math.floor(random() * 1e6) - 5e5; });
  for (let step = 0; step < 45; step++) {
    const d = pick(devices);
    const { ws } = d;
    d.clock.date = "2027-03-" + String(5 + Math.floor(step / 9) + Math.floor(random() * 2)).padStart(2, "0");
    const active = ws.activeSession("d1");
    const id = pick(["c1", "c2", "c3"]);
    const act = random();
    if (act < 0.1) d.link.offline();
    else if (act < 0.25) { d.link.online(); await tick(); await ws.sync(); }
    else if (act < 0.3) ws.editCard("d1", id, { back: pick(["Paris", "Rome"]), distractors: WRONG, distractorsReviewed: true }, pick(["cosmetic", "substantive"]));
    else if (act < 0.32) ws.deleteDeck("d1");
    else if (act < 0.34) await ws.keepDeck("d1");
    else if (!active || act < 0.4) ws.startSession("d1", { id: "s" + step, mode: pick(["classic", "choice"]), endCurrent: true });
    else if (act < 0.45) ws[pick(["completeSession", "endSession"])](active.id);
    else if (act < 0.55) ws.moveTo(active.id, Math.floor(random() * active.cards.length));
    else if (act < 0.7) ws.rateAnswer(active.id, id, pick(["again", "hard", "good", "easy"]));
    else ws.recordAssessment(active.id, id, active.mode === "choice" ? { selected: Math.floor(random() * 4) } : { rating: pick(["again", "hard", "good", "easy"]) });
    await tick();
  }
  devices.forEach((d) => d.link.online());
  for (const d of devices) await d.ws.flush();
  return env;
}

// A store holding only the given documents.
async function storeWith(env, paths) {
  const next = world(1000);
  for (const p of paths) next.server.seed(p, env.server.peek(p));
  return next;
}

for (const half of [0, 1, 2, 3]) {
  test(`compacted history gives the same analytics, schedule and sessions, also when old and new facts arrive afterwards (${half + 1}/4)`, async () => {
    let conflicts = 0;
    for (let seed = 1 + half; seed <= 60; seed += 4) {
      const env = await randomHistory(seed);
      const paths = deckPaths(env.server);
      const expected = visible(await fresh(env));
      const random = seeded(seed * 31);
      // Some documents are still on their way while the others are compacted, twice.
      const late = paths.filter(() => random() < 0.3);
      const early = paths.filter((p) => !late.includes(p));
      const other = await storeWith(env, early);
      const before = visible(await fresh(other));
      for (let run = 0; run < 2; run++) assert.equal((await (await fresh(other, EAGER)).compact({ groups: 9 })).ok, true, `seed ${seed}`);
      assert.deepEqual(visible(await fresh(other)), before, `seed ${seed}: compaction changed something`);
      for (const p of paths) if (late.includes(p) || random() < 0.3) other.server.seed(p, env.server.peek(p));
      assert.deepEqual(visible(await fresh(other)), expected, `seed ${seed}: late facts were not resolved as before`);
      await (await fresh(other, EAGER)).compact({ groups: 9 });
      assert.deepEqual(visible(await fresh(other)), expected, `seed ${seed}: second compaction`);
      const progress = paths.filter((p) => p.includes("progress")).reduce((all, p) => D.absorb(all, env.server.peek(p)), {});
      conflicts += Object.values(progress.sessions || {}).flatMap((s) => Object.values(s.answers || {})).filter((a) => Object.keys(a).length > 1).length;
    }
    assert.ok(conflicts > 0, "the histories include conflicting assessments");
  });
}

test("a conflicting answer that arrives after compaction still corrects history and the schedule", async () => {
  const results = [];
  for (const compacting of [false, true]) {
    const env = await pair();
    const { a, b } = env;
    await start(a, "s1");
    await sync(b);
    b.link.offline();
    const late = b.ws.recordAssessment("s1", "c1", { rating: "again" });
    await rate(a, "s1", "c1", "easy");
    await confirmed(a.ws.completeSession("s1"));
    a.clock.date = "2027-03-09";
    await start(a, "s2");
    await rate(a, "s2", "c1", "good");
    if (compacting) assert.ok((await (await fresh(env, EAGER)).compact({ groups: 9 })).removed > 3);
    b.link.online();
    await confirmed(late);
    results.push(visible(await fresh(env)));
  }
  assert.deepEqual(results[1], results[0]);
  assert.deepEqual(results[1].history.totals, { sessions: 2, answered: 2, correct: 1 });
  assert.equal(results[1].deck.cards[0].state.step, 1);
});

/* ---------- interruption and concurrency ---------- */

async function studied() {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1", "choice");
  await confirmed(a.ws.recordAssessment("s1", "c1", { selected: option(a, "s1", "c1") }));
  await sync(b);
  await confirmed(b.ws.editCard("d1", "c2", { back: "Rome" }));
  await confirmed(b.ws.deleteCard("d1", "c3"));
  return env;
}

test("compaction is off unless enabled, and then only merges enough documents", async () => {
  const env = await studied();
  assert.equal((await env.a.ws.compact()).code, "disabled");
  assert.equal((await env.a.ws.sweep()).code, "disabled");
  const ws = await fresh(env, { maintenance: { compaction: true } });
  assert.equal((await ws.compact()).removed, 0, "too few documents to be worth it");
  assert.equal(env.server.writes.some((w) => w.op === "delete"), false);
});

test("compaction stopped at any step loses nothing and is finished later", async () => {
  for (const code of ["unavailable", "page closed"]) {
    for (let step = 0; ; step++) {
      const env = await studied();
      const before = visible(await fresh(env));
      const d = await env.device(EAGER);
      let count = 0;
      for (const op of ["get", "set", "delete"]) {
        const real = d.link[op];
        d.link[op] = (...args) => (count++ < step ? real(...args)
          : code === "unavailable" ? Promise.reject(Object.assign(new Error(code), { code })) : new Promise(() => {}));
      }
      const run = d.ws.compact({ groups: 9 });
      const result = await Promise.race([run, (async () => { for (let i = 0; i < 60; i++) await tick(); return null; })()]);
      assert.deepEqual(visible(await fresh(env)), before, `${code} at step ${step}`);
      if (result && result.ok) break;
      const again = await fresh(env, EAGER);
      assert.equal((await again.compact({ groups: 9 })).ok, true);
      assert.deepEqual(visible(await fresh(env)), before);
      assert.ok(deckPaths(env.server).length <= 4);
      assert.ok(step < 60);
    }
  }
});

test("devices compacting at the same time, in any order of steps, lose nothing", async () => {
  let overlapped = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const random = seeded(seed * 101);
    const env = await studied();
    const before = visible(await fresh(env));
    const old = deckPaths(env.server).map((p) => [p, env.server.peek(p)]);
    const steps = [];
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const d = await env.device(EAGER);
      for (const op of ["list", "get", "set", "delete"]) {
        const real = d.link[op];
        d.link[op] = (...args) => new Promise((resolve, reject) => steps.push({ i, go: () => real(...args).then(resolve, reject) }));
      }
      runs.push((async () => { await d.ws.compact({ groups: 9 }); await d.ws.compact({ groups: 9 }); })().then(() => { runs[i].over = true; }));
    }
    let stopped = -1;
    const order = [];
    for (let idle = 0; idle < 3;) {
      await tick();
      const able = steps.filter((s) => s.i !== stopped);
      if (!able.length) { idle += 1; continue; }
      idle = 0;
      const step = able[Math.floor(random() * able.length)];
      steps.splice(steps.indexOf(step), 1);
      order.push(step.i);
      step.go();
      if (stopped < 0 && random() < 0.01) stopped = step.i; // one app is closed
      if (random() < 0.03) { const [p, doc] = old[Math.floor(random() * old.length)]; env.server.seed(p, doc); } // an old write appears again
      if (random() < 0.05) assert.deepEqual(visible(await fresh(env)), before, `seed ${seed} during`);
    }
    if (new Set(order.slice(5, 25)).size === 3) overlapped += 1;
    assert.deepEqual(visible(await fresh(env)), before, `seed ${seed}`);
  }
  assert.ok(overlapped > 200, "the runs really overlapped");
});

test("a source is kept if the checkpoint does not come back as written", async () => {
  for (const wrong of [(doc) => { delete doc.packed; delete doc.cards; }, (doc) => { doc.k += "x"; }, () => "missing"]) {
    const env = await studied();
    const count = deckPaths(env.server).length;
    const d = await env.device(EAGER);
    const get = d.link.get;
    d.link.get = async (path) => {
      const doc = await get(path);
      if (!doc || doc.k.startsWith("000000~")) return doc;
      return wrong(doc) === "missing" ? undefined : doc;
    };
    assert.equal((await d.ws.compact({ groups: 9 })).code, "interrupted");
    assert.equal(env.server.writes.some((w) => w.op === "delete"), false);
    assert.ok(deckPaths(env.server).length >= count);
  }
});

test("a source found damaged only when it is read again is left as it is", async () => {
  const env = await studied();
  const d = await env.device(EAGER);
  const get = d.link.get;
  let target;
  d.link.get = async (path) => {
    const doc = await get(path);
    if (path.includes("progress") && doc.k.startsWith("000000~") && doc.sessions && (target ||= path) === path) doc.sessions.s1.pos = { bad: 1 };
    return doc;
  };
  assert.ok((await d.ws.compact({ groups: 9 })).removed > 0);
  assert.ok(target && env.server.paths().includes(target));
});

test("compaction leaves damaged documents, newer documents and waiting work alone", async () => {
  const env = await studied();
  const [target] = deckPaths(env.server).filter((p) => p.includes("content"));
  const doc = env.server.peek(target);
  doc.cards.c1.text.set["bad-0"] = { front: 5 };
  env.server.seed(target, doc);
  await (await fresh(env, EAGER)).compact({ groups: 9 });
  assert.deepEqual(env.server.peek(target), doc);

  const d = await env.device(EAGER);
  d.link.hold();
  d.ws.renameDeck("d1", "Capitals");
  assert.equal((await d.ws.compact()).code, "not_ready");

  env.server.seed("app/content/d1~zz-1", { schemaVersion: 2, deckId: "d1", k: "000000~zz-1" });
  assert.equal((await (await fresh(env, EAGER)).compact()).code, "not_ready");
});

test("checkpoints stay within 200 KiB, are split where needed, and full ones are not rewritten", async () => {
  const env = world();
  const many = Array.from({ length: 200 }, (_, i) => card("n" + i, { back: "x".repeat(300) + i, distractors: undefined }));
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck({ cards: many })));
  for (let s = 0; s < 14; s++) {
    a.clock.date = "2027-04-" + String(s + 1).padStart(2, "0");
    await start(a, "session-" + s, "classic", { endCurrent: true });
    for (const c of many) a.ws.recordAssessment("session-" + s, c.id, { rating: ["again", "good", "easy"][(s + c.id.length) % 3] });
    await a.ws.flush();
  }
  const before = visible(await fresh(env));
  const raw = env.server.paths().filter((p) => p.includes("progress")).reduce((n, p) => n + D.byteSize(env.server.peek(p)), 0);
  for (let i = 0; i < 4; i++) await (await fresh(env, EAGER)).compact({ groups: 9 });
  const paths = env.server.paths().filter((p) => p.includes("progress"));
  const sizes = paths.map((p) => D.byteSize(env.server.peek(p)));
  assert.ok(env.server.paths().every((p) => D.byteSize(env.server.peek(p)) <= 200 * 1024), sizes.join());
  assert.ok(paths.length > 1, "needed more than one checkpoint");
  assert.deepEqual(visible(await fresh(env)), before);
  const packed = sizes.reduce((x, y) => x + y, 0);
  assert.ok(packed < raw / 3, `${packed} of ${raw}`);
  console.log(`simulated: ${Math.round(raw / 2800)} bytes per assessment stored as saved, ${Math.round(packed / 2800)} in checkpoints`);
});

test("a wrong device date destroys nothing: 200 detailed sessions and 400 study dates are views", async () => {
  const env = await pair();
  const { a } = env;
  for (let i = 0; i < 230; i++) {
    a.clock.date = i % 50 === 7 ? "2031-01-01" : new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    a.ws.startSession("d1", { id: "s" + i, mode: "classic", endCurrent: true });
    a.ws.recordAssessment("s" + i, "c1", { rating: "good" });
  }
  await a.ws.flush();
  const before = visible(await fresh(env));
  for (let i = 0; i < 3; i++) await (await fresh(env, { ...EAGER, date: "2035-01-01" })).compact({ groups: 9 });
  const after = await fresh(env);
  assert.deepEqual(visible(after), before);
  assert.equal(after.history("d1").sessions.length, 200);
  assert.equal(totals(after).sessions, 230);
  assert.ok(cardOf(after).state);
});
