// Saving, local recovery of unsaved work, and capacity. Everything is simulated.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const D = require("../src/core/documents.js");
const { createRecovery } = require("../src/storage/recovery.js");
const {
  card, deck, tick, world, pair, confirmed, retried, sync, fresh, statusOf, start, rate, totals, visible, cardOf, neverOverwritten,
} = require("./support/world.js");

test.afterEach(neverOverwritten);

/* ---------- regressions found in the architecture review ---------- */

test("a stuck save does not hold up what other devices saved, nor the screen", async () => {
  const env = await pair();
  const { a, b } = env;
  b.link.hold();
  const stuck = b.ws.renameDeck("d1", "Capitals");
  await confirmed(a.ws.addCard("d1", card("c4")));
  let updates = 0;
  b.ws.subscribe(() => { updates += 1; });
  await b.ws.sync(); // resolves although the write has no answer
  assert.ok(updates > 0);
  assert.equal(b.ws.get("d1").cards.length, 4);
  assert.equal(b.ws.status().saving, 1);
  b.link.release();
  await confirmed(stuck);
});

test("a wrong clock cannot take away a session started after another was completed", async () => {
  for (const skew of [0, -3600000, 3600000]) {
    const env = await pair();
    const { a, b } = env;
    b.clock.skew = skew;
    await start(a, "laptop");
    await rate(a, "laptop", "c1");
    await confirmed(a.ws.completeSession("laptop"));
    b.link.offline();
    const work = [b.ws.startSession("d1", { id: "phone", mode: "classic" })];
    b.link.online();
    for (const result of work) await confirmed(result);
    assert.equal((await fresh(env)).activeSession("d1").id, "phone");
  }
});

test("an assessment is one small write and reads nothing", async () => {
  const env = await pair(Array.from({ length: 200 }, (_, i) => card("n" + i)));
  const { a, server } = env;
  await start(a, "s1", "choice");
  let reads = 0;
  for (const op of ["list", "get"]) {
    const real = a.link[op];
    a.link[op] = (...args) => { reads += 1; return real(...args); };
  }
  for (let i = 0; i < 20; i++) {
    server.writes.length = 0;
    await confirmed(a.ws.recordAssessment("s1", "n" + i, { selected: 0 }));
    assert.equal(server.writes.length, 1);
    assert.ok(D.byteSize(server.peek(server.writes[0].path)) < 1000);
  }
  assert.equal(reads, 0);
});

test("an answer never reaches storage without the session it belongs to", async () => {
  const env = await pair();
  const { a, server } = env;
  server.fail({ op: "set", path: "app/progress/" }); // the start does not arrive
  const begun = a.ws.startSession("d1", { id: "s1", mode: "classic" });
  await confirmed(a.ws.recordAssessment("s1", "c1", { rating: "good" }));
  const other = await fresh(env);
  assert.equal(other.activeSession("d1").answered, 1);
  await a.wait();
  await confirmed(begun);
});

/* ---------- queue ---------- */

test("each save is sent at once, at most four together, and the rest are combined", async () => {
  const env = await pair(Array.from({ length: 30 }, (_, i) => card("n" + i)));
  const { a, server } = env;
  await start(a, "s1");
  a.link.offline();
  server.writes.length = 0;
  const work = Array.from({ length: 30 }, (_, i) => a.ws.recordAssessment("s1", "n" + i, { rating: "good" }));
  assert.equal(a.link.waiting(), 4);
  assert.equal(a.ws.activeSession("d1").answered, 30, "study goes on");
  assert.deepEqual([a.ws.status().unsaved, a.ws.status().saving], [30, 30]);
  a.link.online();
  for (const result of work) await confirmed(result);
  assert.equal(server.writes.length, 5);
  assert.equal(totals(await fresh(env)).answered, 30);
});

test("repeats wait longer each time, keep their identity, and a rate limit sends one at a time", async () => {
  const env = world();
  const waits = [];
  const timers = [];
  const a = await env.device({ delay: (work, ms) => { waits.push(ms); timers.push(work); } });
  await confirmed(a.ws.createDeck(deck()));
  const paths = [];
  const real = a.link.set;
  let failing = true;
  a.link.set = (path, doc) => {
    paths.push(path);
    return failing ? Promise.reject(Object.assign(new Error(), { code: "resource_exhausted" })) : real(path, doc);
  };
  const result = a.ws.renameDeck("d1", "Capitals");
  for (let i = 0; i < 9; i++) { await tick(); timers.splice(0).forEach((work) => work()); }
  await tick();
  assert.equal(new Set(paths).size, 1);
  assert.ok(waits[0] >= 500 && waits[0] <= 1000);
  assert.ok(waits.every((ms, i) => ms <= 60000 && (i < 1 || i > 5 || ms > waits[i - 1] / 1.01)), waits.join());
  a.link.set = (path, doc) => { paths.push(path); return new Promise(() => {}); };
  timers.splice(0).forEach((work) => work());
  a.ws.annotateCard("d1", "c1", { report: "x" });
  assert.equal(new Set(paths).size, 1, "only one at a time after a rate limit");
  failing = false;
  assert.equal(a.ws.status().unsaved, 2);
  assert.equal(result.ok, true);
});

test("a write without an answer is sent again after a while, harmlessly", async () => {
  const env = await pair();
  const { a, server } = env;
  await start(a, "s1");
  const real = a.link.set;
  a.link.set = async (path, doc) => { await real(path, doc); return new Promise(() => {}); }; // stored, never answered
  const result = a.ws.recordAssessment("s1", "c1", { rating: "good" });
  await tick();
  a.link.set = real;
  await sync(a);
  assert.equal(a.ws.status().unsaved, 1, "not yet");
  a.clock.skew = 31000;
  await sync(a);
  await confirmed(result);
  assert.equal(server.writes.at(-1).path, server.writes.at(-2).path);
  assert.equal(totals(await fresh(env)).answered, 1);
});

test("calls to synchronise share reads, and an outdated answer cannot undo newer changes", async () => {
  const env = await pair();
  const { a, b } = env;
  const real = a.link.list;
  let calls = 0;
  const gates = [];
  a.link.list = async (collection) => {
    calls += 1;
    const old = await real(collection);
    await new Promise((resolve) => gates.push(resolve));
    return old;
  };
  const runs = [a.ws.sync(), a.ws.sync(), a.ws.sync()];
  await tick();
  await confirmed(a.ws.renameDeck("d1", "Capitals")); // saved while the old answer is on its way
  await confirmed(b.ws.addCard("d1", card("c4")));
  for (let i = 0; i < 20; i++) { gates.splice(0).forEach((open) => open()); await tick(); }
  await Promise.all(runs);
  assert.equal(calls, 8, "two reads of four collections");
  assert.equal(a.ws.get("d1").name, "Capitals");
  assert.equal(a.ws.get("d1").cards.length, 4);
  assert.equal(a.ws.status().usage.documents, env.server.paths().length);
});

test("returning to the app or the network refreshes; a failed refresh repeats; repeated notifications change nothing", async () => {
  const env = await pair();
  const { a, b } = env;
  let resume;
  let left = false;
  let notify;
  let end;
  b.link.onResume = (callback) => { resume = callback; return () => { left = true; }; };
  const real = b.link.subscribe;
  b.link.subscribe = (collection, onChange, onEnd) => {
    if (collection === "app/progress") [notify, end] = [onChange, onEnd];
    return () => {};
  };
  const stop = b.ws.watch();
  await start(a, "s1");
  await rate(a, "s1", "c1");
  await resume();
  assert.equal(b.ws.activeSession("d1").answered, 1);
  // The same documents again, as cached or repeated notifications, and removals.
  const before = visible(b.ws);
  let updates = 0;
  b.ws.subscribe(() => { updates += 1; });
  for (const path of env.server.paths().filter((p) => p.includes("progress"))) {
    const id = path.split("/")[2];
    notify(id, env.server.peek(path));
    notify(id, undefined);
    notify(id, env.server.peek(path));
  }
  assert.equal(updates, 0);
  assert.deepEqual(visible(b.ws), before);
  // A failed refresh is repeated by a timer; an ended subscription is renewed.
  await rate(a, "s1", "c2");
  env.server.fail({ op: "list" });
  await resume();
  assert.equal(b.ws.activeSession("d1").answered, 1);
  await b.wait();
  assert.equal(b.ws.activeSession("d1").answered, 2);
  b.link.subscribe = real;
  end("unavailable");
  await b.wait();
  await rate(a, "s1", "c3");
  assert.equal(b.ws.activeSession("d1").answered, 3);
  stop();
  assert.equal(left, true);
});

/* ---------- unsaved work on this device ---------- */

// Browser storage. quota: characters it can hold.
function browser(quota = Infinity) {
  const map = new Map();
  return {
    map,
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem(key, value) {
      const used = [...map].reduce((n, [k, v]) => n + (k === key ? 0 : v.length), 0);
      if (used + value.length > quota) throw new Error("QuotaExceededError");
      map.set(key, value);
    },
    removeItem: (key) => { map.delete(key); },
  };
}
const kept = (storage, scope = "user1") => ({ recovery: createRecovery({ storage, scope }) });

test("work left unsaved when the app closed is sent at the next launch, once", async () => {
  const storage = browser();
  const env = world();
  const a = await env.device(kept(storage));
  await confirmed(a.ws.createDeck(deck()));
  await start(a, "s1");
  assert.equal(storage.map.size, 0, "nothing stays after confirmation");
  a.link.offline();
  const ids = ["c1", "c2", "c3"];
  for (const id of ids) a.ws.recordAssessment("s1", id, { rating: "good" });
  a.ws.moveTo("s1", 1);
  a.ws.moveTo("s1", 2);
  assert.equal(a.ws.status().recoverable, a.ws.status().unsaved);
  // Closed here. The same browser opens the app again, twice at once.
  const [one, two] = [await env.device(kept(storage)), await env.device(kept(storage))];
  await one.ws.flush();
  await two.ws.flush();
  assert.equal(storage.map.size, 0);
  const seen = visible(await fresh(env));
  assert.deepEqual([seen.session.answered, seen.session.position, seen.history.totals.answered], [3, 2, 3]);
  // The old instance's writes arrive after all, also after compaction.
  const tidy = await env.device({ maintenance: { compaction: true }, capacity: { warn: 0 } });
  await tidy.ws.compact({ groups: 9 });
  a.link.online();
  await tick();
  assert.deepEqual(visible(await fresh(env)), seen);
});

test("a combined save replaces the copies of its parts without a gap", async () => {
  const storage = browser();
  const env = world();
  const a = await env.device(kept(storage));
  await confirmed(a.ws.createDeck(deck({ cards: Array.from({ length: 12 }, (_, i) => card("n" + i)) })));
  await start(a, "s1");
  const answers = () => new Set([...storage.map.values()].flatMap((text) => Object.values(JSON.parse(text).doc.sessions || {}).flatMap((s) => Object.keys(s.answers || {})))).size;
  a.link.hold();
  for (let i = 0; i < 12; i++) a.ws.recordAssessment("s1", "n" + i, { rating: "good" });
  assert.equal(answers(), 12);
  const real = storage.removeItem;
  let least = 12;
  storage.removeItem = (key) => { if (!storage.map.has(key)) return; real(key); if (!env.server.writes.some((w) => key.endsWith(w.path))) least = Math.min(least, answers()); };
  a.link.release();
  await a.ws.flush();
  assert.ok(least >= 8, "only confirmed answers left the device");
  assert.equal(storage.map.size, 0);
});

test("unsaved work never reaches another user or another copy of the app", async () => {
  const storage = browser();
  const env = world();
  const a = await env.device(kept(storage));
  await confirmed(a.ws.createDeck(deck()));
  a.link.offline();
  a.ws.renameDeck("d1", "Capitals");

  const otherUser = await env.device(kept(storage, "user2"));
  assert.deepEqual([otherUser.ws.status().held, otherUser.ws.status().unsaved], [0, 0]);

  const otherCopy = world(500);
  const c = await otherCopy.device(kept(storage));
  assert.equal(c.ws.status().held, 1, "reported, not sent");
  await confirmed(c.ws.createDeck(deck({ deckId: "mine" })));
  await c.ws.sync();
  assert.deepEqual(c.ws.list().map((d) => d.deckId), ["mine"]);
  assert.equal(storage.map.size, 1);
  // It is still there for its own workspace.
  const back = await env.device(kept(storage));
  await back.ws.flush();
  assert.equal(back.ws.get("d1").name, "Capitals");
  assert.equal(storage.map.size, 0);
});

test("a first deck that never reached storage waits for the user's choice", async () => {
  for (const choice of ["keep", "discard"]) {
    const storage = browser();
    const env = world();
    const a = await env.device(kept(storage));
    a.link.offline();
    a.ws.createDeck(deck());
    const b = await env.device(kept(storage));
    assert.ok(b.ws.status().held > 0);
    assert.deepEqual(b.ws.list(), []);
    if (choice === "keep") {
      await confirmed(b.ws.keepHeld(b.ws.heldWork().eligible));
      assert.equal(statusOf(await fresh(env)), "ready");
    } else {
      b.ws.discardHeld();
      assert.deepEqual(env.server.paths(), []);
    }
    assert.equal(b.ws.status().held, 0);
    assert.equal(storage.map.size, 0);
  }
});

test("missing, full or broken browser storage never disturbs saving, and is not reported as protection", async () => {
  const throwing = new Proxy({}, { get() { throw new Error("SecurityError"); } });
  for (const storage of [null, throwing, browser(0)]) {
    const env = world();
    const a = await env.device(kept(storage));
    await confirmed(a.ws.createDeck(deck()));
    a.link.hold();
    const result = a.ws.renameDeck("d1", "Capitals");
    assert.deepEqual([a.ws.status().unsaved, a.ws.status().recoverable], [1, 0]);
    a.link.release();
    await confirmed(result);
  }
  const storage = browser();
  storage.map.set("flashcards.unsaved.user1.app/content/d1~x-1", "{broken");
  const env = world();
  const d = await env.device(kept(storage));
  assert.equal(d.ws.status().state, "ready");
});

test("unsaved card text of a purged deck is dropped from the device; unsaved study is kept", async () => {
  const storage = browser();
  const env = world();
  const a = await env.device(kept(storage));
  await confirmed(a.ws.createDeck(deck()));
  await start(a, "s1");
  a.link.offline();
  a.ws.editCard("d1", "c1", { back: "Private text" });
  a.ws.recordAssessment("s1", "c2", { rating: "good" });
  const other = await env.device();
  await confirmed(other.ws.deleteDeck("d1"));
  const d = await env.device({ maintenance: { purge: true } });
  assert.equal((await d.ws.deleteForever("d1", { confirmed: true })).ok, true);
  const b = await env.device(kept(storage));
  await b.ws.flush();
  assert.ok(![...storage.map.values()].join().includes("Private text"));
  assert.ok(!env.server.paths().some((p) => JSON.stringify(env.server.peek(p)).includes("Private text")));
  assert.equal(totals(await fresh(env)).answered, 1);
});

test("unsaved work can be exported and put back in the same workspace, any number of times", async () => {
  const env = await pair();
  const { a } = env;
  await start(a, "s1");
  env.server.fail({ op: "set", code: "quota_exceeded", times: Infinity });
  assert.equal(await a.ws.recordAssessment("s1", "c1", { rating: "good" }).saved, "failed");
  const file = JSON.parse(JSON.stringify(a.ws.exportUnsaved()));
  assert.equal(file.entries.length, 1);
  env.server.heal();
  const d = await env.device();
  await confirmed(d.ws.importUnsaved(file));
  await confirmed(d.ws.importUnsaved(file));
  assert.equal(totals(await fresh(env)).answered, 1);
  const elsewhere = await world(500).device();
  assert.equal(elsewhere.ws.importUnsaved(file).code, "other_workspace");
  for (const damage of [null, {}, { ...file, entries: [{ path: "../x", doc: {} }] }, { ...file, entries: [{ ...file.entries[0], path: "app/progress/d9~a-1" }] }]) {
    assert.equal(d.ws.importUnsaved(damage).code, "invalid");
  }
});

/* ---------- capacity ---------- */

test("new decks stop first, then study; ending, deleting and upkeep still fit", async () => {
  const env = await pair();
  await start(env.a, "s1");
  await rate(env.a, "s1", "c1");
  const now = env.server.paths().length;
  const at = async (share, more = {}) => env.device({ capacity: { documents: now / share }, ...more });
  const level = async (share) => (await at(share)).ws.status().usage.level;
  assert.deepEqual([await level(0.5), await level(0.81), await level(0.91), await level(0.97)], ["ok", "warning", "restricted", "reserved"]);

  const restricted = await at(0.91);
  assert.equal(restricted.ws.createDeck(deck({ deckId: "d2" })).code, "storage_restricted");
  assert.equal(restricted.ws.addCard("d1", card("c9")).code, "storage_restricted");
  await rate(restricted, "s1", "c2");

  const reserved = await at(0.97, { maintenance: { compaction: true } });
  const refused = reserved.ws.recordAssessment("s1", "c3", { rating: "good" });
  assert.deepEqual([refused.status, refused.code], ["rejected", "storage_reserved"]);
  assert.equal(reserved.ws.startSession("d1", { id: "s2", mode: "classic", endCurrent: true }).code, "storage_reserved");
  assert.equal(reserved.ws.editCard("d1", "c2", { back: "Rome" }, "cosmetic").code, "storage_reserved");
  await confirmed(reserved.ws.endSession("s1"));
  await confirmed(reserved.ws.deleteDeck("d1"));
  await confirmed(await reserved.ws.keepDeck("d1"));
  assert.ok((await reserved.ws.compact({ groups: 9 })).removed > 0);
  assert.equal(reserved.ws.status().usage.level, "ok", "compaction made room");
  assert.equal(reserved.ws.editCard("d1", "c2", { back: "Rome" }, "cosmetic").ok, true);
});

test("study cannot use up the reserve one answer at a time", async () => {
  const env = await pair(Array.from({ length: 60 }, (_, i) => card("n" + i)));
  const d = await env.device({ capacity: { documents: 50 } });
  await start(d, "s1");
  let refused = 0;
  for (let i = 0; i < 60; i++) {
    const result = d.ws.recordAssessment("s1", "n" + i, { rating: "good" });
    if (result.status === "recorded") await confirmed(result);
    else refused += 1;
  }
  assert.ok(refused > 0);
  assert.ok(env.server.paths().length <= 48);
});

test("the estimate counts bytes as well, and waiting work", async () => {
  const env = await pair();
  const { a, server } = env;
  const bytes = server.paths().reduce((n, p) => n + D.byteSize(server.peek(p)), 0);
  assert.equal(a.ws.status().usage.bytes, bytes);
  assert.equal((await env.device({ capacity: { bytes: bytes / 0.97 } })).ws.status().usage.level, "reserved");
  a.link.hold();
  a.ws.addCard("d1", card("c9"));
  assert.ok(a.ws.status().usage.bytes > bytes);
  assert.equal(a.ws.status().usage.documents, server.paths().length + 1);
  assert.ok(cardOf(a.ws, "c9"));
  a.link.release();
  await a.ws.flush();
});

test("a save refused for lack of space succeeds after retry once there is room", async () => {
  const env = await pair();
  const { a, server } = env;
  server.fail({ op: "set", code: "quota_exceeded" });
  const result = a.ws.renameDeck("d1", "Capitals");
  assert.equal(await result.saved, "failed");
  assert.equal(a.ws.status().usage.level, "full");
  await a.ws.sync();
  assert.equal(a.ws.status().failures.length, 1, "not repeated by itself");
  a.ws.retry();
  await a.ws.flush();
  assert.equal((await fresh(env)).get("d1").name, "Capitals");
  server.fail({ op: "set" });
  await retried(a, a.ws.renameDeck("d1", "Cities"));
});
