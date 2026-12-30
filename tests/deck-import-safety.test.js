// Import of decks when something goes wrong or happens meanwhile (DCK-04, step 2): IE-04,
// IE-10 and IE-11 of docs/import-export.md. Made-up content; devices and storage are
// simulated: nothing here shows how a real platform behaves.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createMemoryAdapter } = require("../src/storage/memory-adapter.js");
const T = require("../src/core/transfer.js");
const { createRecovery } = require("../src/storage/recovery.js");
const { card, deck, world, pair, confirmed, fresh, sync, totals, cardOf, neverOverwritten } = require("./support/world.js");
const { library } = require("./support/library.js");
const { AREA, plain, shown, exported, planned, offered, add, added, rest, parts, records, deletes, study } = require("./support/imports.js");

test.afterEach(neverOverwritten);

const EAGER = { maintenance: { compaction: true }, capacity: { warn: 0 } };

// A workspace with an earlier state of deck "d1" and a deck of its own, and a file that
// updates the first, and adds a deck and a deleted deck.
async function prepared() {
  const source = await pair();
  const old = await exported(source.a.ws);
  await study(source.a, "d1", "s1", { c1: "good", c2: "again" });
  await confirmed(source.a.ws.editCard("d1", "c3", { back: "Rome" }, "cosmetic"));
  await confirmed(source.a.ws.createDeck(deck({ deckId: "d2", name: "Rivers" })));
  await study(source.a, "d2", "s2", { c1: "easy" });
  await confirmed(source.a.ws.createDeck(deck({ deckId: "d3", name: "Gone" })));
  await confirmed(source.a.ws.deleteDeck("d3"));
  const text = await exported(source.a.ws);
  const make = async () => {
    const env = world(500);
    const a = await env.device();
    await added(a.ws, old);
    await confirmed(a.ws.createDeck(deck({ deckId: "own", name: "Own" })));
    await study(a, "own", "os1", { c1: "good" });
    return { ...env, a, before: shown(a.ws) };
  };
  const whole = await make();
  const earlier = whole.server.paths().length;
  await added(whole.a.ws, text);
  return { make, text, after: shown(whole.a.ws), total: whole.server.paths().length - earlier }; // writes, with the record
}

/* ---------- interrupted (IE-04) ---------- */

for (const [what, fault] of Object.entries({
  "nothing more arrives": { times: Infinity },
  "the write arrives but its answer is lost, and nothing more": { times: Infinity, applied: true },
  "the write arrives much later": { times: Infinity, late: true },
})) {
  test(`IE-04 stopped at every write, when ${what}: nothing is visible, and the same file completes it on another device`, async () => {
    const { make, text, after, total } = await prepared();
    for (let step = 0; step < total; step++) {
      const { server, device, a, before } = await make();
      const known = server.paths();
      server.fail({ op: "set", path: AREA, after: step, ...fault });
      let ended = null;
      add(a.ws, text).then((result) => { ended = result; }); // this page is closed in the middle
      await rest();
      const news = server.paths().filter((path) => !known.includes(path));
      const arrived = records(server).length > 1;
      const others = await fresh({ device });
      assert.deepEqual(shown(others), arrived ? after : before, `step ${step}`);
      if (!arrived) assert.deepEqual(shown(a.ws), before, `step ${step}, on the first device`);
      assert.equal(others.status().imports.unfinished.documents, arrived ? 0 : news.length);
      if (!fault.applied) assert.equal(news.length, Math.min(step, total - 1), `step ${step}`);
      if (step === total - 1 && !fault.applied) assert.equal(ended.code, "interrupted");

      server.heal();
      const start = server.writes.length;
      await added(others, text);
      assert.deepEqual(shown(others), after, `step ${step}, completed`);
      assert.equal(server.writes.length - start, total - news.length, "only what was missing");
      server.deliverLate();
      for (const ws of [others, await fresh({ device })]) { await ws.sync(); assert.deepEqual(shown(ws), after, `step ${step}, late writes`); }
      assert.deepEqual(deletes(server), []);
      assert.equal(records(server).length, 2);
    }
  });
}

test("IE-04 a short failure is repeated by the save queue; a lost answer to the last step is recognised", async () => {
  const { make, text, after, total } = await prepared();
  for (let step = 0; step < total - 1; step++) for (const applied of [false, true]) {
    const { server, a } = await make();
    server.fail({ op: "set", path: AREA, after: step, applied });
    const result = add(a.ws, text);
    await rest();
    await a.wait();
    assert.equal((await result).ok, true);
    assert.deepEqual(shown(a.ws), after);
  }
  const { server, a } = await make();
  server.fail({ op: "set", path: `${AREA}~`, applied: true });
  await added(a.ws, text);
  assert.deepEqual(shown(a.ws), after);
});

test("IE-04 a file continued on another day gives the same parts and never changes a document", async () => {
  const { make, text, after } = await prepared();
  const { server, a, device } = await make();
  server.fail({ op: "set", path: `${AREA}~`, late: true });
  assert.equal((await add(a.ws, text)).code, "interrupted");
  const stored = parts(server);
  const b = await device({ date: "2027-03-06" });
  await added(b.ws, text);
  server.deliverLate(); // the first record arrives as well: another day, another document
  assert.deepEqual([parts(server), records(server).length], [stored, 3]);
  const ws = await fresh({ device });
  assert.deepEqual(shown(ws), after);
  assert.deepEqual(ws.get("d2").imports.map((one) => one.imported), ["2027-03-06", "2027-03-05"]);
});

test("IE-04 full storage, lost access, a stop by the user and a second import at once: a reason, and no trace in the saves of the user's own work", async () => {
  const { make, text, after, total } = await prepared();
  const full = await make();
  full.server.fail({ op: "set", path: AREA, after: 1, code: "quota_exceeded", times: Infinity });
  assert.equal((await add(full.a.ws, text)).code, "storage_full");
  const { unsaved, failures, usage, imports } = full.a.ws.status();
  assert.deepEqual([unsaved, failures, usage.level, imports.running], [0, [], "ok", null], "a small save may still fit");
  await confirmed(full.a.ws.renameDeck("own", "Still saving"));

  const lost = await make();
  lost.server.fail({ op: "set", path: AREA, after: 1, code: "revoked", times: Infinity });
  assert.equal((await add(lost.a.ws, text)).code, "revoked");
  assert.equal(lost.a.ws.exportUnsaved().entries.length, 0);

  const { a, server } = await make();
  const plan = await planned(a.ws, text);
  a.link.hold();
  const first = a.ws.importDecks(plan, { decks: offered(plan) });
  await rest();
  const { waitingMs, ...running } = plain(a.ws.status().imports.running);
  assert.deepEqual([running, waitingMs >= 0], [{ saved: 0, total: total - 1, stopping: false, retrying: false }, true]);
  assert.deepEqual([a.ws.status().unsaved, a.ws.exportUnsaved().entries], [0, []], "the file is the copy");
  assert.equal((await a.ws.importDecks(plan, { decks: offered(plan) })).code, "busy");
  a.ws.stopImport();
  assert.equal((await first).code, "stopped");
  a.link.release();
  await rest();
  assert.equal(records(server).length, 1);
  await added(a.ws, text);
  assert.deepEqual(shown(a.ws), after);
  a.ws.stopImport(); // nothing to stop
});

test("IE-04 an import leaves nothing in the browser's storage, and study goes on while it waits", async () => {
  const { make, text } = await prepared();
  const { server, device } = await make();
  const map = new Map();
  const storage = { get length() { return map.size; }, key: (i) => [...map.keys()][i], getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) };
  const a = await device({ recovery: createRecovery({ storage, scope: "u" }) });
  // Only the parts wait for an answer.
  const set = a.link.set;
  const gates = [];
  a.link.set = async (path, doc) => { if (path.startsWith(AREA)) await new Promise((open) => gates.push(open)); return set(path, doc); };
  const result = add(a.ws, text);
  await rest();
  assert.equal(gates.length, 2, "a few at a time");
  assert.equal(map.size, 0);
  await study(a, "own", "os2", { c1: "good", c2: "hard" });
  await confirmed(a.ws.renameDeck("own", "Meanwhile"));
  while (gates.length) { gates.splice(0).forEach((open) => open()); await rest(); }
  assert.equal((await result).ok, true);
  assert.equal(map.size, 0);
  const ws = await fresh({ device });
  assert.deepEqual([ws.get("own").name, ws.history("own").totals.answered, ws.get("d2").name], ["Meanwhile", 3, "Rivers"]);
  assert.deepEqual(server.overwrites, []);
});

/* ---------- meanwhile on another device (IE-11) ---------- */

// Runs `work` just before the importing device's `at`-th write. Returns the result.
async function meanwhile(env, text, at, work) {
  const set = env.a.link.set;
  let writes = 0;
  env.a.link.set = async (path, doc) => { if (path.startsWith(AREA) && writes++ === at) await work(); return set(path, doc); };
  return add(env.a.ws, text);
}

test("IE-11 another device, open or reading at any step, sees an import whole or not at all", async () => {
  const { make, text, after, total } = await prepared();
  for (let step = 0; step < total; step++) {
    const env = await make();
    const b = await env.device();
    const states = new Set([JSON.stringify(env.before), JSON.stringify(after)]);
    let seen = 0;
    b.ws.subscribe(() => { seen += 1; assert.ok(states.has(JSON.stringify(shown(b.ws))), `step ${step}: a part of it`); });
    const stop = b.ws.watch();
    const result = await meanwhile(env, text, step, async () => { await b.ws.sync(); assert.deepEqual(shown(await fresh(env)), env.before); });
    assert.equal(result.ok, true);
    await rest();
    stop();
    assert.ok(seen > 0);
    assert.deepEqual(shown(b.ws), after, "without being asked");
  }
});

test("IE-11 a notification alone shows nothing: its record may come before the parts, or never be stored", async () => {
  const { make, text } = await prepared();
  const env = await make();
  env.server.fail({ op: "set", path: `${AREA}~`, late: true });
  assert.equal((await add(env.a.ws, text)).code, "interrupted");
  const link = env.server.device();
  let notify = null;
  const b = await env.device({ adapter: { ...link, subscribe: (collection, change) => { if (`${collection}/` === AREA) notify = change; return () => {}; } } });
  const stop = b.ws.watch();
  await rest();
  const parts_ = parts(env.server).map((path) => path.slice(AREA.length));
  notify("~early", { schemaVersion: 1, deckId: "", k: "000000~early", parts: parts_, imported: "2027-03-05", exported: null, source: "export" });
  for (const id of parts_) notify(id, env.server.peek(AREA + id));
  await rest();
  assert.deepEqual(shown(b.ws), env.before);
  env.server.deliverLate(); // now it is stored
  for (const path of records(env.server)) notify(path.slice(AREA.length), env.server.peek(path));
  await rest();
  stop();
  assert.deepEqual(shown(b.ws), shown(await fresh(env)));
  assert.equal(b.ws.get("d2").name, "Rivers");
});

test("IE-11 study, edits and compaction on two devices, at every step of an import, lose and double nothing", async () => {
  const { make, text, total } = await prepared();
  for (let step = 0; step < total; step++) {
    const env = await make();
    const b = await env.device(EAGER);
    const c = await env.device(EAGER);
    await study(b, "d1", "bs0", { c1: "hard" });
    const result = await meanwhile(env, text, step, async () => {
      await study(b, "d1", "bs1", { c1: "good", c3: "easy" });
      await confirmed(b.ws.renameDeck("own", "Renamed"));
      const both = await Promise.all([b.ws.compact({ groups: 9 }), c.ws.compact({ groups: 9 })]);
      assert.ok(both.every((one) => one.ok) && both[0].removed > 0);
      await confirmed(b.ws.addCard("own", card("c4")));
    });
    assert.equal(result.ok, true, `step ${step}: ${JSON.stringify(result)}`);
    for (const d of [b, c]) { await d.ws.sync(); await d.ws.compact({ groups: 9 }); }
    await study(b, "d2", "bs2", { c2: "good" }); // later work on an imported deck is compacted as usual
    await confirmed(b.ws.completeSession("bs2"));
    await b.ws.compact({ groups: 9 });
    const expected = shown(await fresh(env));
    for (const d of [env.a, b, c]) { await d.ws.sync(); assert.deepEqual(shown(d.ws), expected, `step ${step}`); }
    const ws = await fresh(env);
    assert.deepEqual([totals(ws), ws.history("d2").totals.answered, ws.get("own").name, ws.get("own").cards.length].map(plain),
      [{ sessions: 3, answered: 5, correct: 4 }, 2, "Renamed", 4], `step ${step}`);
    assert.ok(deletes(env.server).every((path) => !path.startsWith(AREA)));
  }
});

test("IE-11 two devices import the same file at once, or two files of one deck: once, and the same", async () => {
  const { make, text, after } = await prepared();
  const env = await make();
  const b = await env.device();
  const results = await Promise.all([add(env.a.ws, text), add(b.ws, text)]);
  assert.ok(results.some((one) => one.ok));
  for (const one of results) assert.ok(one.ok || one.code === "changed", JSON.stringify(one));
  assert.equal(records(env.server).length, 2);
  for (const ws of [env.a.ws, b.ws, await fresh(env)]) { await ws.sync(); assert.deepEqual(shown(ws), after); }

  const source = await pair();
  await study(source.a, "d1", "s1", { c1: "good" });
  const files = [await exported(source.a.ws)];
  await study(source.b, "d1", "s2", { c2: "again" });
  await source.a.ws.sync();
  files.push(await exported(source.a.ws));
  const other = world(500);
  const [c, d] = [await other.device(), await other.device()];
  await Promise.all([add(c.ws, files[0]), add(d.ws, files[1])]);
  await sync(c, d);
  for (const ws of [c.ws, d.ws]) await added(ws, files[1]);
  for (const ws of [c.ws, d.ws, await fresh(other)]) { await ws.sync(); assert.deepEqual(shown(ws), shown(source.a.ws)); }
});

test("IE-05 IE-11 if the preview is no longer true at the last step, nothing is added and the new one is returned", async () => {
  const { make, text, total } = await prepared();
  for (const step of [0, total - 2]) {
    const env = await make();
    const b = await env.device();
    const result = await meanwhile(env, text, step, () => confirmed(b.ws.editCard("d1", "c3", { back: "Oslo" }, "cosmetic")));
    assert.equal(result.code, "changed", `step ${step}`);
    assert.equal(result.plan.decks.find((d) => d.deckId === "d1").cards.conflicts, 1);
    assert.equal(cardOf(env.a.ws, "c3").back, "Oslo");
    assert.equal(records(env.server).length, 1);
    // The user saw the new preview and agrees.
    assert.equal((await env.a.ws.importDecks(result.plan, { decks: offered(result.plan) })).ok, true);
    assert.equal(cardOf(await fresh(env), "c3").conflict.choices.length, 2);
  }
  // Also when the change was made before the import began, after the preview.
  const env = await make();
  const plan = await planned(env.a.ws, text);
  await confirmed((await env.device()).ws.deleteDeck("d1"));
  const writes = env.server.writes.length;
  const refused = await env.a.ws.importDecks(plan, { decks: offered(plan) });
  assert.deepEqual([refused.code, refused.plan.decks[0].refusal, env.server.writes.length], ["changed", "deleted_here", writes]);
});

test("IE-05 IE-11 a deck deleted elsewhere in the last moment is not brought back: the user decides", async () => {
  const { make, text, total } = await prepared();
  const env = await make();
  const b = await env.device();
  const result = await meanwhile(env, text, total - 1, () => confirmed(b.ws.deleteDeck("d1"))); // after the last check
  assert.equal(result.ok, true);
  const ws = await fresh(env);
  assert.equal(ws.list().find((d) => d.deckId === "d1").status, "deletion_conflict");
  assert.equal(ws.get("d2").name, "Rivers");
  assert.equal((await ws.keepDeck("d1")).ok, true);
  assert.deepEqual([cardOf(ws, "c3").back, totals(ws).answered], ["Rome", 2]);
});

test("IE-04 storage that stops answering, or a newer app, ends an import before it becomes visible", async () => {
  const { make, text, total } = await prepared();
  const offline = await make();
  const result = await meanwhile(offline, text, total - 2, async () => { offline.server.fail({ op: "list", times: Infinity }); });
  assert.equal(result.code, "not_ready");
  offline.server.heal();
  assert.deepEqual(shown(await fresh(offline)), offline.before);
  await added(offline.a.ws, text);

  const newer = await make();
  const stopped = await meanwhile(newer, text, 1, async () => {
    newer.server.seed("app/content/x~zz-1", { schemaVersion: 2, deckId: "x", k: "000000~zz-1" });
    await newer.a.ws.sync();
  });
  assert.equal(stopped.ok, false);
  assert.equal(records(newer.server).length, 1);
  assert.equal(newer.a.ws.status().imports.running, null);
});

/* ---------- going back and forward (IE-10) ---------- */

// What a build from before this feature does: it never asks for the import area. That the
// real one behaves like this was checked once (docs/validation.md).
const older = (env, options = {}) => {
  const link = env.server.device();
  return env.device({ adapter: { ...link,
    list: async (collection) => (`${collection}/` === AREA ? [] : link.list(collection)),
    subscribe: (collection, change) => (`${collection}/` === AREA ? () => {} : link.subscribe(collection, change)) }, imports: false, ...options });
};

test("IE-10 an older build leaves imports untouched and other decks unchanged; study and a deletion made there keep every card", async () => {
  const { make, text, after } = await prepared();
  const env = await make();
  await added(env.a.ws, text);
  const area = parts(env.server).concat(records(env.server)).map((path) => [path, env.server.peek(path)]);
  const old = await older(env, EAGER);
  assert.deepEqual(shown(old.ws).filter(({ entry }) => entry.status === "ready"), env.before.filter(({ entry }) => entry.deckId === "own"));
  await old.ws.compact({ groups: 9 });
  assert.deepEqual(shown(await fresh(env)), after, "back in the newer build: complete");

  // Studied in the newer build, then shown as history without content, and deleted there.
  await study(env.a, "d2", "s3", { c2: "good", c3: "good" });
  await old.ws.sync();
  assert.equal(old.ws.list().find((d) => d.deckId === "d2").status, "content_missing");
  assert.equal(old.ws.history("d2").totals.answered, 2, "the session is complete without the import area");
  await confirmed(old.ws.deleteDeck("d2"));
  await old.ws.compact({ groups: 9 });
  const ws = await fresh(env);
  assert.deepEqual([ws.list().find((d) => d.deckId === "d2").status, ws.get("d2").cards.length], ["deletion_conflict", 3]);
  assert.equal((await ws.keepDeck("d2")).ok, true);
  assert.equal(ws.history("d2").totals.answered, 3);
  assert.deepEqual(area.map(([path]) => [path, env.server.peek(path)]), area);
});

test("IE-10 an imported session that goes on is stored with its start, so an older build counts its new answers", async () => {
  const source = await pair();
  await study(source.a, "d1", "s1", { c1: "good" });
  const env = world(500);
  const a = await env.device();
  await added(a.ws, await exported(source.a.ws));
  await confirmed(a.ws.recordAssessment("s1", "c2", { rating: "good" }));
  await confirmed(a.ws.recordAssessment("s1", "c3", { rating: "again" }));
  assert.equal((await older(env)).ws.history("d1").totals.answered, 2);
  const starts = env.server.paths().filter((path) => path.startsWith("app/progress/")).filter((path) => env.server.peek(path).sessions?.s1?.start);
  assert.equal(starts.length, 1, "once is enough");
  assert.equal(totals(await fresh(env)).answered, 3);
});

test("IE-11 parts that are gone are not taken for moved: facts in ordinary documents are read as ever, but an export says that parts are missing", async () => {
  // As settling would leave it without a mark of its own (docs/import-export.md
  // "Settling"). It is not built, so nothing can know that these parts were moved.
  const { make, text, after } = await prepared();
  const env = await make();
  await added(env.a.ws, text);
  const next = createMemoryAdapter();
  const moved = new Set();
  for (const path of env.server.paths()) {
    const doc = env.server.peek(path);
    if (!doc.kind) next.seed(path, doc);
    else {
      const { kind, ...rest_ } = doc;
      next.seed(path.replace("app/import/", `app/${kind}/`), rest_);
      moved.add(path);
    }
  }
  const open = async () => { const { ws } = await env.device({ adapter: next.device() }); return ws; };
  assert.deepEqual(shown(await open()), after);
  for (const path of moved) next.seed(path, env.server.peek(path));
  assert.deepEqual(shown(await open()), after);

  // Moved while a device reads: the area is read before the documents its facts move to.
  for (let at = 0; at < 8; at++) {
    const third = createMemoryAdapter();
    env.server.paths().forEach((path) => third.seed(path, env.server.peek(path)));
    const link = third.device();
    let calls = 0;
    const adapter = { ...link, list: async (collection) => {
      if (calls++ === at) {
        next.paths().filter((path) => !path.startsWith(AREA)).forEach((path) => third.seed(path, next.peek(path)));
        for (const path of moved) await third.delete(path);
      }
      return link.list(collection);
    } };
    const { ws } = await env.device({ adapter });
    if (at < 4) assert.deepEqual(shown(ws), after, `list ${at}`);
    else {
      const asked = await ws.exportDecks();
      assert.deepEqual([asked.code, asked.leftOut.map(({ deckId, reason }) => `${deckId} ${reason}`)], ["partial", ["d1 incomplete", "d2 incomplete", "d3 incomplete"]], `list ${at}, during an export`);
    }
  }
});

test("IE-04 every order of finishing two unfinished imports of the same library ends the same", async () => {
  const source = await fresh(await library());
  const files = [await exported(source, { deckIds: ["tides", "bells"] }), await exported(source, { deckIds: ["tides", "harbour", "ropes"] })];
  for (const order of [[0, 1], [1, 0]]) {
    const env = world(900);
    const { ws } = await env.device();
    env.server.fail({ op: "set", path: `${AREA}~`, times: 2 });
    for (const i of order) assert.equal((await add(ws, files[i])).code, "interrupted");
    assert.deepEqual([ws.list(), ws.status().imports.unfinished.decks.length], [[], 4]);
    for (const i of order) await added(ws, files[i]);
    assert.deepEqual(shown(await fresh(env)), shown(source));
    assert.equal(ws.status().imports.unfinished.documents, 0);
  }
});
