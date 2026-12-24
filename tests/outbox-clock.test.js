// When unsaved work is sent again, and how the device's clocks affect it (TD-10).
// Clocks, timers and platform answers are simulated and run by each test: this checks
// our rules, not a real device or platform.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createRecovery } = require("../src/storage/recovery.js");
const { card, deck, tick, world, confirmed, fresh, totals, neverOverwritten } = require("./support/world.js");

test.afterEach(neverOverwritten);

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const CARDS = Array.from({ length: 20 }, (_, i) => "n" + i);
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };

// A device with one saved deck and a started session. Its wall clock can be changed;
// its running time only goes forward and stands still during sleep, as do its timers.
async function setup(options = {}, env = world()) {
  const clock = { wall: Date.UTC(2027, 2, 5, 12), ran: 5000 };
  let timers = [];
  const d = await env.device({
    now: () => clock.wall, elapsed: () => clock.ran,
    delay: (work, ms) => { timers.push({ at: clock.ran + ms, work }); }, ...options,
  });
  const store = d.link.set;
  const sent = []; // every attempt: path, text, time, and the test's control of its answer
  let answer = "store";
  d.link.set = (path, doc) => {
    const one = { path, text: JSON.stringify(doc), at: clock.ran };
    sent.push(one);
    if (answer === "store") return store(path, doc);
    if (answer !== "none") return Promise.reject(Object.assign(new Error(answer), { code: answer }));
    return new Promise((resolve, reject) => {
      one.arrive = () => store(path, doc).then(resolve, reject); // stored and answered
      one.arriveSilently = () => store(path, doc); // stored, the answer is lost
      one.refuse = (code) => reject(Object.assign(new Error(code), { code }));
    });
  };
  let resume = null;
  d.link.onResume = (callback) => { resume = callback; return () => { resume = null; }; };
  const device = {
    ...d, env, clock, sent,
    platform: (mode) => { answer = mode; }, // "store", "none" (no answer) or an error code
    setClock: (ms) => { clock.wall += ms; },
    sleep: (ms) => { clock.wall += ms; },
    // Awake: both clocks run, and timers fire when they are due.
    async pass(ms) {
      const end = clock.ran + ms;
      for (;;) {
        const next = timers.filter((one) => one.at <= end).sort((a, b) => a.at - b.at)[0];
        const to = next ? Math.max(next.at, clock.ran) : end;
        clock.wall += to - clock.ran;
        clock.ran = to;
        if (!next) return settle();
        timers = timers.filter((one) => one !== next);
        next.work();
        await settle();
      }
    },
    async sync() { await d.ws.sync(); await settle(); },
    async resume() { await resume(); await settle(); },
    timers: () => timers.length,
    answers: (n, from = 0) => CARDS.slice(from, from + n).map((id) => d.ws.recordAssessment("s1", id, { rating: "good" })),
  };
  if (!options.recovery || !env.server.paths().length) {
    await confirmed(d.ws.createDeck(deck({ cards: CARDS.map((id) => card(id)) })));
    await confirmed(d.ws.startSession("d1", { id: "s1", mode: "classic" }));
  }
  sent.length = 0;
  return device;
}

// Everything is confirmed, each path held one text, and each assessment counts once.
async function savedOnce(d, results, count = results.length) {
  assert.equal(d.ws.status().unsaved, 0, "work is still waiting");
  for (const result of results) await confirmed(result);
  sameContent(d);
  assert.equal(totals(await fresh(d.env)).answered, count);
}
function sameContent(d) {
  const texts = new Map();
  for (const { path, text } of d.sent) {
    assert.equal(texts.get(path) ?? text, text, "a repeat has the same content");
    texts.set(path, text);
  }
}
const paths = (d) => d.sent.map((one) => one.path);

/* ---------- the defect: a clock set back ---------- */

test("defect: one unanswered write is repeated although the clock was set back", async () => {
  const d = await setup();
  d.platform("none");
  const work = d.answers(1);
  d.setClock(-20 * MINUTE);
  await d.pass(31 * SECOND);
  d.platform("store");
  await d.sync();
  assert.deepEqual(paths(d), [d.sent[0].path, d.sent[0].path]);
  await savedOnce(d, work);
});

test("defect: four unanswered writes do not hold up all saving after the clock was set back", async () => {
  const d = await setup();
  d.platform("none");
  const work = d.answers(7);
  assert.equal(d.sent.length, 4);
  d.setClock(-20 * MINUTE);
  await d.pass(31 * SECOND);
  d.platform("store");
  await d.sync();
  await savedOnce(d, work);
});

test("defect: a clock set back after a rate limit does not hold up all saving", async () => {
  const d = await setup();
  d.platform("resource_exhausted");
  const work = d.answers(1);
  await settle();
  d.platform("none");
  await d.pass(SECOND); // repeated after its delay, now without an answer
  assert.equal(d.sent.length, 2);
  work.push(...d.answers(3, 1));
  assert.equal(d.sent.length, 2, "one at a time after a rate limit");
  d.setClock(-20 * MINUTE);
  await d.pass(31 * SECOND);
  d.platform("store");
  await d.sync();
  await savedOnce(d, work);
});

test("defect: Retry works after the clock was set back", async () => {
  const d = await setup();
  d.platform("none");
  const work = d.answers(5);
  d.setClock(-20 * MINUTE);
  await d.pass(31 * SECOND);
  d.platform("store");
  d.ws.retry();
  await settle();
  await savedOnce(d, work);
});

test("defect: waitingMs is the time that passed, whatever happens to the clock", async () => {
  const d = await setup();
  assert.equal(d.ws.status().waitingMs, 0);
  d.platform("none");
  d.answers(1);
  await d.pass(4 * SECOND);
  for (const change of [0, -20 * MINUTE, 3 * HOUR, -48 * HOUR]) {
    d.setClock(change);
    assert.equal(d.ws.status().waitingMs, 4 * SECOND);
  }
  await d.pass(3 * SECOND);
  d.answers(1, 1);
  assert.equal(d.ws.status().waitingMs, 7 * SECOND, "the oldest counts");
});

/* ---------- unanswered writes ---------- */

test("with an unchanged clock a write is repeated after 30 s, not before", async () => {
  const d = await setup();
  d.platform("none");
  const work = d.answers(1);
  await d.pass(29 * SECOND);
  await d.sync();
  d.ws.retry();
  assert.equal(d.sent.length, 1);
  assert.equal(d.ws.status().unsaved, 1);
  await d.pass(2 * SECOND);
  d.platform("store");
  await d.sync();
  assert.equal(d.sent.length, 2);
  await savedOnce(d, work);
});

test("a clock set forward repeats once, early and harmlessly; more changes do not add up", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(4);
  d.setClock(HOUR);
  await d.resume();
  assert.equal(d.sent.length, 8);
  for (let i = 0; i < 10; i++) {
    d.setClock(i % 2 ? HOUR : -HOUR);
    await d.resume();
    d.setClock(HOUR);
    await d.resume();
    d.ws.retry();
  }
  assert.equal(d.sent.length, 8, "one early repeat for each write");
  d.platform("store");
  await d.pass(31 * SECOND);
  await savedOnce(d, work);
});

test("after sleep, when running time stood still, returning to the app repeats at once, and only once", async () => {
  for (const count of [1, 4]) {
    const d = await setup();
    d.ws.watch();
    d.platform("none");
    const work = d.answers(count);
    await d.pass(2 * SECOND);
    d.sleep(11 * MINUTE);
    await Promise.all([d.resume(), d.resume(), d.resume()]); // several events for one return
    for (let i = 0; i < 10; i++) await d.resume();
    assert.equal(d.sent.length, count * 2);
    d.platform("store");
    await d.pass(31 * SECOND);
    await savedOnce(d, work);
  }
});

test("sleep hidden by a clock set back delays the repeat by 30 s of use at most, without any event", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(5);
  await d.pass(2 * SECOND);
  d.sleep(11 * MINUTE);
  d.setClock(-11 * MINUTE);
  await d.resume();
  assert.equal(d.sent.length, 4, "neither clock shows that time has passed");
  d.platform("store");
  await d.pass(30 * SECOND);
  await savedOnce(d, work);
});

test("while the app stays open an unanswered write is repeated by itself, also after a clock change", async () => {
  for (const change of [0, -20 * MINUTE, HOUR]) {
    const d = await setup();
    const stop = d.ws.watch();
    d.platform("none");
    const work = d.answers(6);
    d.setClock(change);
    d.platform("store");
    await d.pass(31 * SECOND);
    await savedOnce(d, work);
    await d.pass(10 * MINUTE);
    assert.equal(d.timers(), 0, "nothing keeps running when all is saved");
    stop();
  }
});

test("automatic repeats without an answer become rarer, never exceed four, and start afresh once saved", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(9);
  await d.pass(HOUR);
  const times = [...new Set(d.sent.map((one) => one.at))];
  const gaps = times.slice(1).map((at, i) => at - times[i]);
  assert.deepEqual(gaps.slice(0, 5).map((ms) => ms / SECOND), [30, 60, 120, 240, 300]);
  assert.ok(gaps.every((ms) => ms <= 5 * MINUTE), gaps.join());
  for (const at of times) assert.equal(d.sent.filter((one) => one.at === at).length, 4);
  assert.equal(new Set(paths(d)).size, 4, "the other work waits its turn");
  d.platform("store");
  await d.pass(5 * MINUTE);
  await savedOnce(d, work);
  d.platform("none");
  const more = d.answers(1, 9);
  d.platform("store");
  await d.pass(30 * SECOND);
  await savedOnce(d, [...work, ...more]);
});

test("offline, nothing is repeated until storage answers again", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(4);
  d.env.server.fail({ op: "list", times: Infinity });
  await d.pass(20 * MINUTE);
  assert.equal(d.sent.length, 4);
  d.env.server.heal();
  d.platform("store");
  await d.resume();
  await savedOnce(d, work);
});

test("a read that never ends does not hold up the repeats", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(1);
  d.link.list = () => new Promise(() => {});
  d.ws.sync();
  d.platform("store");
  await d.pass(31 * SECOND);
  await savedOnce(d, work);
});

test("closing the view ends the automatic repeats", async () => {
  const d = await setup();
  const stop = d.ws.watch();
  d.platform("none");
  d.answers(1);
  stop();
  await d.pass(HOUR);
  assert.deepEqual([d.sent.length, d.timers()], [1, 0]);
});

/* ---------- failed and rate-limited writes ---------- */

test("no return to the app, synchronisation or clock change shortens the wait after a rate limit", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("resource_exhausted");
  const work = d.answers(1);
  await settle();
  for (let i = 0; i < 5; i++) await d.pass(MINUTE); // the wait is now 30 to 60 s
  const before = d.sent.length;
  const { at } = d.sent.at(-1);
  await d.pass(Math.max(0, at + SECOND - d.clock.ran));
  const seen = d.sent.length;
  for (const change of [0, HOUR, -2 * HOUR, 5 * HOUR]) {
    d.setClock(change);
    await d.resume();
    await d.sync();
  }
  d.sleep(HOUR);
  await d.resume();
  assert.equal(d.sent.length, seen);
  assert.ok(seen >= before);
  assert.equal(d.ws.status().retrying, 1);
  d.platform("store");
  await d.pass(MINUTE); // its own timer still runs
  assert.equal(d.sent.length, seen + 1);
  await savedOnce(d, work);
});

test("after a rate limit unanswered writes are repeated one at a time", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(4);
  d.sent[0].refuse("resource_exhausted");
  await settle();
  await d.pass(SECOND); // the refused write waits for its turn: three are on their way
  assert.equal(d.sent.length, 4);
  d.setClock(-20 * MINUTE);
  await d.pass(29 * SECOND);
  assert.equal(d.sent.length, 5, "one, not four");
  d.platform("store");
  await d.pass(2 * MINUTE);
  await savedOnce(d, work);
});

test("Retry repeats a rate-limited write now, once, and a delay from before does not cut the next one short", async () => {
  for (const code of ["resource_exhausted", "unavailable"]) {
    const d = await setup();
    d.platform(code);
    const work = d.answers(1);
    await settle();
    for (let i = 0; i < 6; i++) { d.ws.retry(); await settle(); }
    assert.equal(d.sent.length, 7); // the delay is now 30 s or more, the first ones 1 to 32 s
    await d.pass(29 * SECOND);
    assert.equal(d.sent.length, 7);
    d.platform("store");
    await d.pass(31 * SECOND);
    assert.equal(d.sent.length, 8);
    await savedOnce(d, work);
  }
});

test("a write that failed otherwise is repeated on return, but not for each of many returns", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("unavailable");
  const work = d.answers(1);
  await settle();
  for (let i = 0; i < 20; i++) await d.resume();
  assert.equal(d.sent.length, 2);
  d.platform("store");
  await d.pass(3 * SECOND); // its own delay still applies
  await savedOnce(d, work);
});

test("until a write succeeds after a rate limit, no clock change or return repeats anything early", async () => {
  for (const next of ["none", "unavailable"]) { // how the attempt after the delay ends
    const d = await setup();
    d.ws.watch();
    d.platform("resource_exhausted");
    const work = d.answers(1);
    await d.pass(20 * SECOND);
    d.platform(next);
    const before = d.sent.length;
    while (d.sent.length === before) await d.pass(SECOND / 10);
    for (const change of [HOUR, -2 * HOUR, 5 * HOUR]) {
      d.setClock(change);
      await d.resume();
      await d.sync();
    }
    d.sleep(HOUR);
    await d.resume();
    assert.equal(d.sent.length, before + 1, next);
    d.platform("store");
    await d.pass(MINUTE);
    await savedOnce(d, work);
    // A success ends the restraint: the next write may be repeated early after sleep.
    d.platform("none");
    work.push(...d.answers(1, 1));
    d.sleep(HOUR);
    d.platform("store");
    await d.resume();
    await savedOnce(d, work);
  }
});

test("a late success of a write sent before a rate limit does not end the restraint", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(12);
  d.sent[0].refuse("resource_exhausted");
  await settle();
  d.sent[1].arrive();
  d.sent[2].arrive();
  d.sent[3].arrive();
  await settle();
  assert.equal(d.sent.length, 5, "still one at a time");
  d.setClock(HOUR);
  await d.resume();
  assert.equal(d.sent.length, 5, "and nothing early");
  d.platform("store");
  d.sent[4].arrive();
  await d.pass(MINUTE);
  await savedOnce(d, work);
});

test("what failed for good, or was withdrawn, is never repeated by itself", async () => {
  for (const code of ["quota_exceeded", "invalid_argument", "transform_error", "revoked"]) {
    const d = await setup();
    d.ws.watch();
    d.platform(code);
    const [result] = d.answers(1);
    assert.equal(await result.saved, "failed");
    d.platform("store");
    for (const change of [0, HOUR, -2 * HOUR]) {
      d.setClock(change);
      await d.resume();
      await d.pass(10 * MINUTE);
    }
    assert.equal(d.sent.length, 1, code);
    assert.deepEqual([d.ws.status().unsaved, d.ws.status().failures.length], [1, 1], "still reported as unsaved");
  }
});

/* ---------- four places in the outbox, not four requests at the platform ---------- */

test("requests that never get an answer add up at the platform, but slowly", async () => {
  const d = await setup();
  d.ws.watch();
  d.platform("none");
  const work = d.answers(9);
  const after = [];
  for (const minutes of [1, 9, 50]) { // 1, 10 and 60 minutes in all
    await d.pass(minutes * MINUTE);
    after.push(d.sent.length);
  }
  assert.deepEqual(after, [8, 20, 60]);
  assert.equal(new Set(paths(d)).size, 4);
  // All of them arrive after all, together with a new attempt.
  d.platform("store");
  for (const one of d.sent.slice()) one.arrive();
  await d.pass(5 * MINUTE);
  await savedOnce(d, work);
});

/* ---------- all rules together ---------- */

// Random clock changes, sleep, returns, synchronisation and answers, also late ones.
// The same seed gives the same run. Retry is left out: it is the user's own choice.
async function randomRun(seed) {
  let state = seed * 7919 + 1;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const d = await setup();
  d.ws.watch();
  const real = d.link.set;
  const open = new Set(); // unanswered attempts
  const last = new Map(); // path -> its latest attempt
  const saved = new Set();
  let limited = 0; // the number of the present limit; 0 once a write sent after it succeeded
  let limits = 0;
  let limitedFrom = 0;
  const broken = []; // collected, because the outbox would take an error here for a failed write
  const must = (met, rule) => { if (!met) broken.push(rule); };
  const ended = (one, code) => {
    open.delete(one);
    if (!code) {
      saved.add(one.path);
      if (d.sent.indexOf(one) >= limitedFrom) limited = 0;
    }
    if (!code || saved.has(one.path)) return;
    if (last.get(one.path) !== one) return; // repeated since
    one.failed = d.clock.ran;
    one.code = code;
    one.limited = limited; // a repeat granted before this limit may still wait for its turn
    if (code === "resource_exhausted") [limited, limitedFrom] = [limited || ++limits, d.sent.length];
  };
  d.link.set = (path, doc) => {
    const before = last.get(path);
    must(!saved.has(path), "a confirmed write is not sent again");
    const answer = real(path, doc);
    const one = d.sent.at(-1);
    one.tries = before ? before.tries + (before.code ? 1 : 0) : 0;
    if (before) {
      const wait = Math.min(60000, 1000 * 2 ** (one.tries - 1)) / 2; // the shortest delay
      if (before.code === "resource_exhausted") must(one.at - before.failed >= wait, "the delay after a rate limit is kept");
      else if (limited && before.code && before.limited === limited) must(one.at - before.failed >= wait, "no early repeat after a failure while limited");
      else if (limited && !before.code && before.limited === limited) must(one.at - before.at >= 30 * SECOND, "no early repeat without an answer while limited");
    }
    one.limited = limited;
    last.set(path, one);
    if (one.arrive) open.add(one);
    answer.then(() => ended(one), (error) => ended(one, error.code));
    return answer;
  };
  const work = [];
  for (let step = 0; step < 60; step++) {
    d.platform(pick(["store", "none", "none", "none", "unavailable", "resource_exhausted"]));
    const act = pick(["study", "back", "forward", "sleep", "resume", "resume", "sync", "pass", "pass", "late", "refuse"]);
    if (act === "study" && work.length < CARDS.length) work.push(...d.answers(1, work.length));
    if (act === "back") d.setClock(-random() * 2 * HOUR);
    if (act === "forward") d.setClock(random() * 2 * HOUR);
    if (act === "sleep") d.sleep(random() * HOUR);
    if (act === "resume") for (let i = 0; i < 3; i++) await d.resume();
    if (act === "sync") await d.sync();
    if (act === "pass") await d.pass(random() * 40 * SECOND);
    const one = open.size ? pick([...open]) : null;
    if (one && act === "late") one.arrive();
    if (one && act === "refuse") one.refuse(pick(["unavailable", "resource_exhausted"]));
    await settle();
    assert.deepEqual(broken, [], `seed ${seed}`);
    const { unsaved, waitingMs } = d.ws.status();
    assert.ok(waitingMs >= 0 && waitingMs <= d.clock.ran - 5000);
    assert.ok([...last.keys()].filter((path) => !saved.has(path)).length <= unsaved, "unconfirmed work is reported as unsaved");
  }
  // At most two attempts without an answer in 30 s of running time: one due, one early.
  for (const path of last.keys()) {
    const times = d.sent.filter((one) => one.path === path && !one.code).map((one) => one.at);
    times.forEach((at, i) => assert.ok(i < 3 || at - times[i - 3] >= 30 * SECOND, `seed ${seed}: too many repeats`));
  }
  d.platform("store");
  await d.pass(10 * MINUTE);
  assert.deepEqual(broken, [], `seed ${seed}`);
  await savedOnce(d, work);
}

test("random clock changes, sleep, returns and answers break none of the rules", async () => {
  // For a longer search: RANDOM_RUNS, and RANDOM_FROM to share it between processes.
  const from = Number(process.env.RANDOM_FROM || 1);
  const runs = Number(process.env.RANDOM_RUNS || 60);
  for (let seed = from; seed < from + runs; seed++) await randomRun(seed);
});

/* ---------- late answers ---------- */

test("late answers of either attempt confirm once and disturb nothing", async () => {
  const late = [
    ["success of the first", (a, b) => { a.arrive(); }],
    ["success of both", (a, b) => { a.arrive(); b.arrive(); }],
    ["the second before the first", (a, b) => { b.arrive(); a.arrive(); }],
    ["success, then failure", (a, b) => { a.arrive(); b.refuse("unavailable"); }],
    ["success, then a rate limit", (a, b) => { b.arrive(); a.refuse("resource_exhausted"); }],
  ];
  for (const [name, answer] of late) {
    const d = await setup();
    d.platform("none");
    const work = d.answers(1);
    await d.pass(31 * SECOND);
    await d.sync();
    assert.equal(d.sent.length, 2, name);
    answer(...d.sent);
    await settle();
    d.platform("store");
    await savedOnce(d, work);
    await confirmed(d.answers(1, 1)[0]);
    await d.pass(5 * MINUTE);
    assert.equal(d.sent.length, 3, "nothing is sent again: " + name);
  }
});

test("a late failure of the first attempt says nothing about the second", async () => {
  for (const code of ["unavailable", "resource_exhausted", "quota_exceeded"]) {
    const d = await setup();
    d.platform("none");
    const work = d.answers(1);
    await d.pass(31 * SECOND);
    await d.sync();
    d.sent[0].refuse(code);
    await settle();
    assert.deepEqual([d.ws.status().saving, d.ws.status().retrying, d.ws.status().failures], [1, 0, []]);
    d.sent[1].arrive();
    await settle();
    await savedOnce(d, work);
  }
});

test("work is not reported as stored before it is confirmed, although it arrived", async () => {
  const d = await setup();
  d.platform("none");
  const [result] = d.answers(1);
  let outcome = "pending";
  result.saved.then((value) => { outcome = value; });
  d.sent[0].arriveSilently();
  d.setClock(-20 * MINUTE);
  await d.pass(20 * SECOND);
  assert.deepEqual([outcome, d.ws.status().unsaved], ["pending", 1]);
  await d.pass(11 * SECOND);
  d.platform("store");
  await d.sync();
  assert.equal(outcome, "confirmed");
  await savedOnce(d, [result]);
  assert.equal(d.env.server.writes.filter((one) => one.path === d.sent[0].path).length, 2, "stored twice, counted once");
});

/* ---------- the copy on this device ---------- */

test("work from an earlier launch is sent under its own path, although the clock was set back", async () => {
  const map = new Map();
  const storage = {
    get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: (key) => { map.delete(key); },
  };
  const recovery = createRecovery({ storage, scope: "user1" });
  const first = await setup({ recovery });
  first.platform("none");
  first.answers(3);
  assert.equal(map.size, 3);
  first.sent[0].arriveSilently(); // this one was stored, the app never heard

  const second = await setup({ recovery, now: () => Date.UTC(2026, 0, 1) }, first.env);
  await settle();
  assert.equal(second.ws.status().unsaved, 0);
  assert.equal(second.ws.status().waitingMs, 0);
  assert.equal(map.size, 0);
  assert.equal(totals(await fresh(first.env)).answered, 3);
  assert.equal(first.env.server.paths().filter((path) => first.sent.some((one) => one.path === path)).length, 3);
});
