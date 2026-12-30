// Storage and synchronisation. Every device here shares one in-memory store with
// injected failures and delays: this tests the algorithm, not the real platform.
// Dates, clock times and ids are fixed by each test.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const D = require("../src/core/documents.js");

const {
  WRONG, card, deck, tick, world, pair, confirmed, retried, sync, fresh, cardOf, statusOf, start, rate, totals, option, visible, neverOverwritten,
} = require("./support/world.js");

test.afterEach(neverOverwritten);

/* ---------- storage and synchronisation ---------- */

test("PLT-06 PLT-09 a saved deck appears on another device and both directions synchronise", async () => {
  const { a, b, server } = await pair();
  assert.equal(statusOf(b.ws), "ready");
  assert.deepEqual(cardOf(b.ws).distractors, WRONG);
  await confirmed(b.ws.addCard("d1", card("c4")));
  await confirmed(a.ws.renameDeck("d1", "Capitals"));
  await sync(a, b);
  for (const ws of [a.ws, b.ws]) {
    assert.equal(ws.get("d1").name, "Capitals");
    assert.deepEqual(ws.get("d1").cards.map((c) => c.id), ["c1", "c2", "c3", "c4"]);
  }
  assert.ok(server.paths().every((p) => /^app\/((content|progress)\/d1|control\/)~[a-z0-9]{10}-[a-z0-9]+$/.test(p)), server.paths().join());
});

test("D-06 every change is a new document; none is ever written again", async () => {
  const { a, b, server } = await pair();
  await confirmed(b.ws.editCard("d1", "c2", { back: "Rome" }));
  await start(b, "s1");
  await rate(b, "s1", "c1");
  await sync(a);
  await confirmed(a.ws.renameDeck("d1", "Capitals"));
  const paths = server.writes.map((w) => w.path);
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.every((p) => server.peek(p).k.startsWith("000000~")));
  assert.equal(new Set(paths.map((p) => server.peek(p).k)).size, paths.length, "sort keys are unique");
});

test("independent concurrent changes all survive and devices converge", async () => {
  const { a, b, device } = await pair();
  a.link.offline();
  b.link.offline();
  const results = [
    a.ws.editCard("d1", "c1", { back: "Rome" }),
    a.ws.annotateCard("d1", "c2", { flag: "check" }),
    b.ws.editCard("d1", "c2", { distractors: ["Metz", "Nice", "Lille"] }),
    b.ws.renameDeck("d1", "Capitals"),
    b.ws.addCard("d1", card("c4")),
  ];
  assert.equal(a.ws.status().unsaved > 0, true, "pending changes are not presented as saved");
  a.link.online();
  b.link.online();
  for (const result of results) assert.equal(await result.saved, "confirmed");
  await sync(a, b);
  const c = await device();
  assert.deepEqual(visible(a.ws), visible(b.ws));
  assert.deepEqual(visible(a.ws), visible(c.ws));
  assert.equal(cardOf(c.ws, "c1").back, "Rome");
  assert.equal(cardOf(c.ws, "c2").flag, "check");
  assert.deepEqual(cardOf(c.ws, "c2").distractors, ["Metz", "Nice", "Lille"]);
  assert.equal(c.ws.get("d1").name, "Capitals");
  assert.equal(c.ws.get("d1").cards.length, 4);
});

test("F1 an out-of-date instance cannot erase newer saves", async () => {
  const env = await pair();
  const { a, b } = env;
  await confirmed(a.ws.editCard("d1", "c1", { back: "Rome" }));
  await start(a, "s1");
  await rate(a, "s1", "c2");
  // b has not synchronised since before all of that.
  await confirmed(b.ws.editCard("d1", "c3", { back: "Oslo" }));
  await confirmed(b.ws.renameDeck("d1", "Capitals"));
  const ws = await fresh(env);
  assert.equal(cardOf(ws, "c1").back, "Rome");
  assert.equal(cardOf(ws, "c3").back, "Oslo");
  assert.ok(cardOf(ws, "c2").state);
  assert.equal(totals(ws).answered, 1);
});

test("conflicting question or answer edits are both kept until the user chooses", async () => {
  const env = await pair();
  const { a, b } = env;
  a.link.hold();
  b.link.hold();
  const one = a.ws.editCard("d1", "c1", { back: "Rome" });
  const two = b.ws.editCard("d1", "c1", { front: "Capital of Norway?", back: "Oslo" });
  a.link.release();
  b.link.release();
  await confirmed(one);
  await confirmed(two);
  await sync(a, b);
  const { conflict } = cardOf(a.ws);
  assert.equal(conflict.kind, "text");
  assert.deepEqual(conflict.choices.map((c) => c.back).sort(), ["Oslo", "Rome"]);
  assert.deepEqual(cardOf(b.ws).conflict, conflict);
  assert.equal(a.ws.editCard("d1", "c1", { back: "x" }).code, "conflict");
  assert.equal(a.ws.startSession("d1", { id: "s1", mode: "classic", cardIds: ["c1"] }).code, "no_usable_cards");
  await confirmed(a.ws.resolveCard("d1", "c1", conflict.choices.find((c) => c.back === "Oslo").id));
  const ws = await fresh(env);
  assert.equal(cardOf(ws).conflict, null);
  assert.equal(cardOf(ws).back, "Oslo");
});

test("an edit and a deletion of the same card conflict instead of losing the edit", async () => {
  const env = await pair();
  const { a, b } = env;
  await confirmed(a.ws.deleteCard("d1", "c1"));
  await confirmed(b.ws.editCard("d1", "c1", { back: "Rome" }));
  const ws = await fresh(env);
  const { conflict } = cardOf(ws);
  assert.equal(conflict.choices.filter((c) => c.deleted).length, 1);
  assert.equal(conflict.choices.find((c) => !c.deleted).back, "Rome");
  await confirmed(ws.resolveCard("d1", "c1", conflict.choices.find((c) => c.deleted).id));
  assert.equal(cardOf(await fresh(env)), undefined);
});

test("merging gives the same result in any order, however often a document is read", async () => {
  const env = await pair();
  const { a, b, server } = env;
  await start(a, "s1");
  await rate(a, "s1", "c1", "again");
  await confirmed(b.ws.editCard("d1", "c2", { back: "Rome" }));
  await confirmed(b.ws.deleteCard("d1", "c3"));
  const stored = server.paths().filter((p) => p.includes("/d1~")).map((p) => [p, server.peek(p)]);
  const merged = (list) => list.reduce((out, [p, doc]) => {
    const kind = p.split("/")[1];
    const { k, ...facts } = D.sanitize(kind, doc, "d1").doc;
    D.absorb(out[kind], facts);
    return out;
  }, { content: D.emptyDoc("d1"), progress: D.emptyDoc("d1") });
  const settled = (out) => ({ ...out, content: D.prune(out.content) });
  const sorted = (value) => JSON.stringify(value, (k, v) => (v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
  const expected = sorted(settled(merged(stored)));
  for (let turn = 0; turn < stored.length; turn++) {
    const rotated = [...stored.slice(turn), ...stored.slice(0, turn)];
    assert.equal(sorted(settled(merged(rotated))), expected);
    assert.equal(sorted(settled(merged([...rotated.reverse(), ...stored]))), expected);
  }
});

/* ---------- failures, lost replies and delayed writes ---------- */

test("a save whose reply was lost is not counted twice", async () => {
  const env = await pair();
  const { a, server } = env;
  await start(a, "s1");
  server.fail({ op: "set", applied: true });
  await retried(a, a.ws.recordAssessment("s1", "c1", { rating: "good" }));
  const paths = server.writes.map((w) => w.path);
  assert.equal(paths.at(-1), paths.at(-2), "repeated under the same identity");
  assert.equal(a.ws.recordAssessment("s1", "c1", { rating: "again" }).status, "duplicate");
  const ws = await fresh(env);
  assert.deepEqual(totals(ws), { sessions: 1, answered: 1, correct: 1 });
});

test("F1 a failed write that arrives later cannot replace anything written since", async () => {
  const env = await pair();
  const { a, server } = env;
  await start(a, "s1");
  server.fail({ op: "set", late: true });
  await retried(a, a.ws.recordAssessment("s1", "c1", { rating: "good" }));
  await rate(a, "s1", "c2");
  const before = visible(await fresh(env));
  server.deliverLate(); // the first attempt arrives after newer writes
  assert.deepEqual(visible(await fresh(env)), before);
  assert.deepEqual(totals(a.ws), { sessions: 1, answered: 2, correct: 2 });
});

test("a long-delayed write from an earlier instance on the same device changes nothing newer", async () => {
  const env = await pair();
  const { a } = env;
  await start(a, "s1");
  a.link.hold();
  const delayed = a.ws.recordAssessment("s1", "c1", { rating: "easy" });
  await tick();
  // The app is reopened: a new instance carries on while the old write is queued.
  const later = await env.device({ date: "2027-03-06" });
  await confirmed(later.ws.editCard("d1", "c2", { back: "Rome" }));
  await rate(later, "s1", "c3");
  a.link.release();
  await confirmed(delayed);
  const ws = await fresh(env);
  assert.equal(cardOf(ws, "c2").back, "Rome");
  assert.equal(totals(ws).answered, 2);
  assert.ok(cardOf(ws, "c1").state && cardOf(ws, "c3").state);
});

test("changes made offline stay pending, are kept, and merge on reconnection", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1");
  await sync(b);
  b.link.offline();
  const offline = b.ws.recordAssessment("s1", "c2", { rating: "hard" });
  let outcome = "pending";
  offline.saved.then((value) => { outcome = value; });
  await rate(a, "s1", "c1");
  await b.ws.sync();
  await tick();
  assert.equal(outcome, "pending");
  assert.ok(cardOf(b.ws, "c2").state, "the unsaved answer is still shown");
  b.link.online();
  assert.equal(await offline.saved, "confirmed");
  assert.deepEqual(totals(await fresh(env)), { sessions: 1, answered: 2, correct: 2 });
});

test("F6 F8 a stuck save blocks neither loading nor other decks, and retry saves it once", async () => {
  const env = await pair();
  const { a, b, server } = env;
  await start(a, "s1");
  server.fail({ op: "set", path: "app/progress/d1", code: "quota_exceeded", times: Infinity });
  const stuck = a.ws.recordAssessment("s1", "c1", { rating: "good" });
  assert.equal(await stuck.saved, "failed");
  assert.deepEqual(a.ws.status().failures, [{ deckId: "d1", code: "quota_exceeded" }]);
  assert.equal(a.ws.status().usage.level, "full");
  assert.equal(a.ws.createDeck(deck({ deckId: "d2" })).code, "storage_reserved");
  await confirmed(b.ws.editCard("d1", "c2", { back: "Rome" }));
  await a.ws.load();
  assert.equal(cardOf(a.ws, "c2").back, "Rome");
  assert.ok(cardOf(a.ws, "c1").state, "the unsaved answer survives the reload");
  server.heal();
  a.ws.retry();
  assert.equal((await a.ws.flush()).unsaved, 0);
  assert.equal(a.ws.status().usage.level, "ok");
  await confirmed(a.ws.createDeck(deck({ deckId: "d2" })));
  assert.equal(totals(await fresh(env)).answered, 1);
});

test("a deck's content is sent only after its progress is saved, and its name last", async () => {
  const env = world();
  const a = await env.device();
  env.server.fail({ op: "set", path: "app/progress/" });
  const cards = Array.from({ length: 200 }, (_, i) => card("n" + i, { back: "x".repeat(480), distractors: ["a".repeat(100), "b".repeat(100), "c"] }));
  const created = a.ws.createDeck(deck({ cards }));
  assert.equal(created.ok, true);
  await tick();
  assert.equal(env.server.paths().filter((p) => p.includes("content")).length, 0);
  await a.wait();
  await confirmed(created);
  const order = env.server.writes.map((w) => w.path).filter((p) => p.includes("/d1~"));
  assert.ok(order[0].includes("progress"));
  assert.ok(env.server.peek(order.at(-1)).name);
});

test("F6 a load overlapping a deck creation never reports lost content", async () => {
  const env = world();
  const a = await env.device();
  const b = await env.device();
  const list = b.link.list;
  b.link.list = async (collection) => {
    const found = await list(collection);
    if (collection === "app/content") await confirmed(a.ws.createDeck(deck())); // between b's two reads
    return found;
  };
  await b.ws.sync();
  assert.equal(statusOf(b.ws), "unfinished");
  b.link.list = list;
  await b.ws.sync();
  assert.equal(statusOf(b.ws), "ready");
});

test("temporary failures repeat by themselves; others wait for the user; revoked access stops all writing", async () => {
  for (const code of ["unavailable", "resource_exhausted", "something new", "quota_exceeded", "invalid_argument", "revoked"]) {
    const { a, server } = await pair();
    const passing = ["unavailable", "resource_exhausted", "something new"].includes(code);
    server.fail({ op: "set", code, times: passing ? 3 : 1 });
    const result = a.ws.renameDeck("d1", "Capitals");
    await tick();
    assert.equal(a.ws.status().retrying, passing ? 1 : 0, code);
    for (let i = 0; i < 3; i++) await a.wait();
    assert.equal(await result.saved, passing ? "confirmed" : "failed", code);
    assert.equal(a.ws.status().state, code === "revoked" ? "revoked" : "ready");
    a.ws.retry();
    assert.equal((await a.ws.flush()).unsaved, code === "revoked" ? 1 : 0, code);
    assert.equal(a.ws.get("d1").name, "Capitals");
    if (code === "revoked") assert.equal(await a.ws.renameDeck("d1", "Cities").saved, "failed");
  }
});

test("a failed read fails the first load and nothing is assumed empty", async () => {
  const env = await pair();
  for (const path of ["app/control", "app/content", "app/progress"]) {
    env.server.fail({ op: "list", path });
    const d = await env.device();
    assert.equal(d.ws.status().state, "load_failed");
    assert.equal(statusOf(d.ws) === "ready", false);
    assert.equal(d.ws.createDeck(deck({ deckId: "d2" })).code, "not_ready");
    await d.ws.sync();
    assert.equal(statusOf(d.ws), "ready");
  }
});

test("D-06 a deck creation interrupted at any write is never shown as damaged, and F3 cannot occur", async () => {
  for (const [after, expected] of [[0, undefined], [1, undefined], [2, "unfinished"], [3, "ready"]]) {
    const env = world();
    const a = await env.device();
    env.server.fail({ op: "set", after, times: Infinity });
    a.ws.createDeck(deck()); // the workspace's mark, progress, then content
    for (let i = 0; i < 4; i++) await tick();
    env.server.heal(); // the page closed here
    assert.equal(statusOf(await fresh(env)), expected, `after ${after} writes`);
  }
  // A meaning change is one write: there is no half-reset state.
  const { a, server } = await pair();
  await start(a, "s1");
  await rate(a, "s1", "c1");
  server.writes.length = 0;
  await confirmed(a.ws.editCard("d1", "c1", { back: "Rome" }, "substantive"));
  assert.equal(server.writes.length, 1);
});

test("a day of heavy study is split into documents within the platform limit", async () => {
  const env = world();
  const a = await env.device();
  const cards = Array.from({ length: 200 }, (_, i) => card("n" + i, { distractors: undefined }));
  await confirmed(a.ws.createDeck(deck({ cards })));
  for (let s = 0; s < 4; s++) {
    await start(a, "session-" + s, "classic", { endCurrent: true });
    for (const c of cards) a.ws.recordAssessment("session-" + s, c.id, { rating: "good" });
    await a.ws.flush();
  }
  assert.equal(a.ws.status().unsaved, 0);
  const progress = env.server.paths().filter((p) => p.startsWith("app/progress/"));
  assert.ok(progress.length > 1, "more than one document was needed");
  assert.ok(env.server.paths().every((p) => D.byteSize(env.server.peek(p)) <= D.LIMITS.documentBytes));
  assert.equal(totals(await fresh(env)).answered, 800);
});

test("several cards join a deck in one document, or none does", async () => {
  const { a, b } = await pair();
  const before = a.ws.get("d1").cards.length;
  const documents = a.link.paths ? a.link.paths().length : null;
  await confirmed(a.ws.addCards("d1", [{ ...card("n1"), confidence: "low", excerpt: "From the notes" }, card("n2"), card("n3")]));
  if (documents !== null) assert.equal(a.link.paths().length, documents + 1);
  await sync(b);
  assert.deepEqual(b.ws.get("d1").cards.slice(before).map((one) => one.id), ["n1", "n2", "n3"], "in the given order");
  assert.deepEqual([b.ws.get("d1").cards[before].confidence, b.ws.get("d1").cards[before].excerpt], ["low", "From the notes"]);
  for (const [cards, code] of [
    [[card("n4"), card("n1")], "card_id_used"], [[card("n4"), card("n4")], "card_id_used"], [[card("n4"), { id: "n5", front: "", back: "x" }], "invalid"],
    [Array.from({ length: 200 }, (_, i) => card(`m${i}`)), "limit_cards"],
  ]) assert.equal(a.ws.addCards("d1", cards).code, code);
  assert.equal(a.ws.addCards("gone", [card("n4")]).code, "unknown_deck");
  assert.equal(a.ws.get("d1").cards.length, before + 3, "a refusal changes nothing");
});

test("repeated editing does not use up the deck's size limit", async () => {
  const { a } = await pair();
  for (let i = 0; i < 700; i++) {
    assert.equal(a.ws.editCard("d1", "c1", { back: `${i} ${"x".repeat(480)}` }).ok, true, `edit ${i}`);
  }
  await a.ws.flush();
  assert.equal(a.ws.status().unsaved, 0);
  assert.equal(a.ws.editCard("d1", "c2", { back: "Rome" }).ok, true);
});

/* ---------- card versions and pending ratings ---------- */

async function answered() {
  const env = await pair();
  await start(env.a, "s1", "choice");
  await confirmed(env.a.ws.recordAssessment("s1", "c1", { selected: option(env.a, "s1", "c1") }));
  await sync(env.b);
  return env;
}

test("DEF-03 a content change on any device closes a pending rating for good", async () => {
  const changes = {
    "edit and restore": (ws) => [
      ws.editCard("d1", "c1", { back: "Rome", distractors: WRONG, distractorsReviewed: true }, "cosmetic"),
      ws.editCard("d1", "c1", { back: "Paris", distractors: WRONG, distractorsReviewed: true }, "cosmetic"),
    ],
    "distractors and restore": (ws) => [
      ws.editCard("d1", "c1", { distractors: ["Metz", "Nice", "Lille"] }),
      ws.editCard("d1", "c1", { distractors: WRONG }),
    ],
    "identical regeneration": (ws) => [ws.regenerateCard("d1", "c1", card("c1"))],
    deletion: (ws) => [ws.deleteCard("d1", "c1")],
  };
  for (const [name, change] of Object.entries(changes)) {
    const env = await answered();
    assert.equal(env.b.ws.session("s1").cards[0].answer.canRate, true);
    for (const result of change(env.b.ws)) await confirmed(result);
    await sync(env.a);
    for (const ws of [env.a.ws, env.b.ws, await fresh(env)]) {
      assert.equal(ws.session("s1").cards[0].answer.canRate, false, name);
      assert.equal(ws.rateAnswer("s1", "c1", "easy").status, "rejected", name);
    }
  }
});

test("Q-36 identical-text regeneration gets a new revision, so earlier progress does not apply", async () => {
  const env = await answered();
  const before = cardOf(env.a.ws);
  await confirmed(env.a.ws.regenerateCard("d1", "c1", card("c1")));
  const after = cardOf(await fresh(env));
  assert.notEqual(after.version, before.version);
  assert.notEqual(after.revision, before.revision);
  assert.equal(after.state, null);
});

test("Q-30 distractor-only changes keep progress; notes keep the pending rating", async () => {
  const env = await answered();
  const before = cardOf(env.a.ws);
  await confirmed(env.a.ws.annotateCard("d1", "c1", { report: "Check this" }));
  assert.equal(env.a.ws.session("s1").cards[0].answer.canRate, true);
  await confirmed(env.a.ws.editCard("d1", "c1", { distractors: ["Metz", "Nice", "Lille"] }));
  const after = cardOf(env.a.ws);
  assert.deepEqual([after.revision, after.state], [before.revision, before.state]);
  assert.notEqual(after.version, before.version);
});

test("progress earned on old content does not move to new content learned elsewhere", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1");
  await rate(a, "s1", "c1", "easy");
  // b has not seen that progress and is therefore not asked "cosmetic or substantive".
  await confirmed(b.ws.editCard("d1", "c1", { back: "Rome" }));
  assert.equal(cardOf(await fresh(env)).state, null);
});

/* ---------- sessions ---------- */

test("STU-06 a session started on one device continues on another from where it stopped", async () => {
  const env = await pair(["c1", "c2", "c3", "c4", "c5"].map((id) => card(id)));
  const { a, b } = env;
  await start(a, "s1", "choice");
  const orders = (ws) => ws.session("s1").cards.map((c) => c.options);
  for (const [i, id] of ["c1", "c2", "c3"].entries()) {
    await confirmed(a.ws.recordAssessment("s1", id, { selected: option(a, "s1", id, id !== "c2") }));
    await confirmed(a.ws.moveTo("s1", i + 1));
  }
  await sync(b);
  const resumed = b.ws.activeSession("d1");
  assert.deepEqual([resumed.id, resumed.mode, resumed.date, resumed.position, resumed.answered, resumed.correct],
    ["s1", "choice", "2027-03-05", 3, 3, 2]);
  assert.deepEqual(resumed.cards.map((c) => c.cardId), ["c1", "c2", "c3", "c4", "c5"]);
  assert.deepEqual(orders(b.ws), orders(a.ws));
  assert.equal(resumed.cards[1].answer.selected, a.ws.session("s1").cards[1].answer.selected);
  assert.equal(resumed.cards[0].answer.canRate, true);
  await confirmed(b.ws.recordAssessment("s1", "c4", { selected: option(b, "s1", "c4") }));
  await confirmed(b.ws.moveTo("s1", 4));
  await confirmed(b.ws.rateAnswer("s1", "c1", "easy"));
  await sync(a);
  assert.equal(a.ws.session("s1").position, 4);
  assert.equal(a.ws.session("s1").cards[0].answer.rating, "easy");
  assert.equal(a.ws.rateAnswer("s1", "c1", "again").status, "rejected", "the first rating is final");
  assert.equal(a.ws.recordAssessment("s1", "c4", { selected: 0 }).status, "duplicate");
  assert.deepEqual(totals(a.ws), { sessions: 1, answered: 4, correct: 3 });
});

test("an out-of-date position does not move the session back", async () => {
  const { a, b } = await pair();
  await start(a, "s1");
  await sync(b);
  await confirmed(a.ws.moveTo("s1", 1));
  await confirmed(a.ws.moveTo("s1", 2));
  await confirmed(b.ws.moveTo("s1", 1));
  await sync(a, b);
  assert.deepEqual([a.ws.session("s1").position, b.ws.session("s1").position], [2, 2]);
});

test("a deck has one unfinished session; a new one must end it deliberately", async () => {
  const { a, b } = await pair();
  await start(a, "s1");
  await rate(a, "s1", "c1");
  await sync(b);
  const refused = b.ws.startSession("d1", { id: "s2", mode: "classic" });
  assert.deepEqual([refused.code, refused.sessionId], ["session_open", "s1"]);
  await start(b, "s2", "classic", { endCurrent: true });
  await sync(a);
  assert.equal(a.ws.activeSession("d1").id, "s2");
  assert.equal(a.ws.session("s1").status, "ended");
  assert.equal(totals(a.ws).answered, 1);
});

test("of two sessions started apart, the one with more answered cards goes on and the other is set aside", async () => {
  const env = await pair();
  const { a, b } = env;
  b.link.offline();
  b.clock.skew = -500000; // clocks do not matter
  const work = [b.ws.startSession("d1", { id: "sb", mode: "classic" })];
  for (const id of ["c1", "c2"]) work.push(b.ws.recordAssessment("sb", id, { rating: "good" }));
  await start(a, "sa");
  await rate(a, "sa", "c2");
  b.link.online();
  for (const result of work) await confirmed(result);
  await sync(a, b);
  for (const ws of [a.ws, b.ws, await fresh(env)]) {
    assert.equal(ws.activeSession("d1").id, "sb");
    assert.equal(ws.session("sa").status, "set_aside");
    assert.equal(ws.recordAssessment("sa", "c3", { rating: "good" }).status, "rejected");
    assert.deepEqual(totals(ws), { sessions: 2, answered: 3, correct: 3 });
  }
  // Finishing one does not take the other away, and nothing ended comes back.
  await confirmed(a.ws.completeSession("sb"));
  const ws = await fresh(env);
  assert.equal(ws.activeSession("d1").id, "sa");
  await confirmed(ws.endSession("sa"));
  assert.equal((await fresh(env)).activeSession("d1"), null);
});

test("Q-47 the less favourable of two assessments stands, whatever was saved first or the clocks say", async () => {
  for (const [first, second, stands] of [["again", "easy", "again"], ["easy", "again", "again"], ["easy", "hard", "hard"], ["good", "easy", "good"]]) {
    for (const skew of [-500000, 500000]) {
      const env = await pair();
      const { a, b } = env;
      await start(a, "s1");
      await sync(b);
      b.link.offline();
      b.clock.skew = skew;
      const late = b.ws.recordAssessment("s1", "c1", { rating: second });
      await rate(a, "s1", "c1", first);
      b.link.online();
      await confirmed(late);
      await sync(a, b);
      for (const ws of [a.ws, b.ws, await fresh(env)]) {
        assert.equal(ws.session("s1").cards[0].answer.rating, stands);
        assert.deepEqual(totals(ws), { sessions: 1, answered: 1, correct: stands === "again" ? 0 : 1 });
        assert.equal(cardOf(ws).state.due, stands === "again" ? "2027-03-05" : "2027-03-06");
      }
    }
  }
});

test("reaching or answering the last card does not complete a session; completion is deliberate", async () => {
  const env = await pair();
  const { a } = env;
  await start(a, "s1");
  for (const id of ["c1", "c2", "c3"]) await rate(a, "s1", id);
  await confirmed(a.ws.moveTo("s1", 2));
  assert.equal((await fresh(env)).activeSession("d1").status, "open");
  await confirmed(a.ws.completeSession("s1"));
  const ws = await fresh(env);
  assert.equal(ws.session("s1").status, "completed");
  assert.equal(ws.history("d1").sessions[0].status, "completed");
});

test("ending early keeps the assessments and is recorded differently; skips record nothing", async () => {
  const env = await pair();
  const { a } = env;
  await start(a, "s1");
  await confirmed(a.ws.moveTo("s1", 1)); // c1 skipped
  await rate(a, "s1", "c2", "again");
  await confirmed(a.ws.endSession("s1"));
  const ws = await fresh(env);
  assert.equal(ws.session("s1").status, "ended");
  assert.deepEqual(totals(ws), { sessions: 1, answered: 1, correct: 0 });
  assert.equal(cardOf(ws, "c1").state, null);
});

test("a stale device cannot resurrect a completed session, but its assessment still counts", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1");
  await sync(b);
  b.link.offline();
  const late = b.ws.recordAssessment("s1", "c2", { rating: "good" });
  const moved = b.ws.moveTo("s1", 2);
  await rate(a, "s1", "c1");
  await confirmed(a.ws.completeSession("s1"));
  b.link.online();
  await confirmed(late);
  await confirmed(moved);
  for (const ws of [await fresh(env), a.ws, b.ws]) {
    await ws.sync();
    assert.equal(ws.session("s1").status, "completed");
    assert.equal(ws.activeSession("d1"), null);
    assert.equal(totals(ws).answered, 2);
  }
});

test("a paused session keeps a changed card with its new content and drops a deleted one", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1", "choice");
  await confirmed(b.ws.editCard("d1", "c1", { back: "Rome", distractors: WRONG, distractorsReviewed: true }));
  await confirmed(b.ws.deleteCard("d1", "c2"));
  await confirmed(b.ws.editCard("d1", "c3", { front: "New question?" }));
  await sync(a);
  const [one, two, three] = a.ws.session("s1").cards;
  assert.ok(one.options.includes("Rome"));
  assert.equal(two.unavailable, "deleted");
  assert.equal(three.unavailable, "no_distractors");
});

test("Q-19 Q-20 multiple-choice answers keep the approved scheduling and recall", async () => {
  const env = await pair();
  const { a } = env;
  await start(a, "s1", "choice");
  await confirmed(a.ws.recordAssessment("s1", "c1", { selected: option(a, "s1", "c1", false) }));
  await confirmed(a.ws.recordAssessment("s1", "c2", { selected: option(a, "s1", "c2") }));
  await confirmed(a.ws.rateAnswer("s1", "c2", "again"));
  assert.equal(a.ws.rateAnswer("s1", "c1", "good").status, "rejected");
  assert.equal(cardOf(a.ws, "c1").state.due, "2027-03-05");
  assert.equal(cardOf(a.ws, "c2").state.lapse, "2027-03-05");
  assert.deepEqual(totals(a.ws), { sessions: 1, answered: 2, correct: 1 });
});

test("a session started after an earlier one was completed elsewhere is not superseded", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1");
  await rate(a, "s1", "c1");
  await confirmed(a.ws.completeSession("s1"));
  // b has not synchronised since before s1 existed.
  await start(b, "s2");
  const ws = await fresh(env);
  assert.equal(ws.activeSession("d1").id, "s2");
  assert.equal(ws.session("s1").status, "completed");
});

test("Q-47 of two ratings of one answer, the less favourable stands", async () => {
  const env = await answered();
  const { a, b } = env;
  b.link.offline();
  const second = b.ws.rateAnswer("s1", "c1", "again");
  await confirmed(a.ws.rateAnswer("s1", "c1", "easy"));
  b.link.online();
  await confirmed(second);
  const ws = await fresh(env);
  assert.equal(ws.session("s1").cards[0].answer.rating, "again");
  assert.equal(cardOf(ws).state.lapse, "2027-03-05");
  assert.deepEqual(totals(ws), { sessions: 1, answered: 1, correct: 1 }, "Q-20 still a successful recall");
});

test("Q-47 multiple choice: wrong before correct, rated before unrated, on one count", async () => {
  // [device a, device b] -> [success, rating]. null is a correct answer left unrated.
  for (const [one, two, success, rating] of [["wrong", null, false, "again"], [null, "easy", true, "easy"], ["good", null, true, "good"], ["hard", "easy", true, "hard"], ["wrong", "again", false, "again"]]) {
    for (const flip of [false, true]) {
      const env = await pair();
      const { a, b } = env;
      await start(a, "s1", "choice");
      await sync(b);
      b.link.offline();
      const work = [];
      for (const [d, plan] of [[a, flip ? two : one], [b, flip ? one : two]]) {
        work.push(d.ws.recordAssessment("s1", "c1", { selected: option(d, "s1", "c1", plan !== "wrong") }));
        if (plan && plan !== "wrong") work.push(d.ws.rateAnswer("s1", "c1", plan));
      }
      b.link.online();
      for (const result of work) await confirmed(result);
      const ws = await fresh(env);
      const { answer } = ws.session("s1").cards[0];
      assert.deepEqual([answer.success, answer.rating], [success, rating]);
      assert.deepEqual(totals(ws), { sessions: 1, answered: 1, correct: success ? 1 : 0 });
    }
  }
});

test("conflicting distractors hold back multiple choice only; conflicting names are reported", async () => {
  const env = await pair();
  const { a, b } = env;
  await confirmed(a.ws.editCard("d1", "c1", { distractors: ["Metz", "Nice", "Lille"] }));
  await confirmed(b.ws.editCard("d1", "c1", { distractors: ["Brest", "Nice", "Lille"] }));
  await confirmed(a.ws.renameDeck("d1", "Capitals"));
  await confirmed(b.ws.renameDeck("d1", "Cities"));
  await sync(a);
  assert.equal(cardOf(a.ws).conflict.kind, "distractors");
  assert.equal(cardOf(a.ws).distractors, undefined);
  assert.deepEqual([a.ws.get("d1").name, ...a.ws.get("d1").otherNames].sort(), ["Capitals", "Cities"]);
  assert.equal(a.ws.startSession("d1", { id: "s0", mode: "choice", cardIds: ["c1"] }).code, "no_usable_cards");
  await start(a, "s1", "classic", { cardIds: ["c1"] });
  await rate(a, "s1", "c1");
  await confirmed(a.ws.editCard("d1", "c1", { distractors: ["Metz", "Brest", "Lille"] }));
  const card1 = cardOf(await fresh(env));
  assert.equal(card1.conflict, null);
  assert.ok(card1.state, "progress is kept");
});

/* ---------- reconciliation across sessions ---------- */

// Two devices assess the same card without seeing each other.
async function apart({ first, second }) {
  const env = await pair();
  const { a, b } = env;
  b.link.offline();
  const results = [];
  for (const [d, id, plan] of [[a, "sa", first], [b, "sb", second]]) {
    d.clock.date = plan.date;
    results.push(d.ws.startSession("d1", { id, mode: "classic" }));
    results.push(d.ws.recordAssessment(id, "c1", { rating: plan.rating }));
  }
  b.link.online();
  for (const result of results) await confirmed(result);
  return fresh(env);
}

test("PRG-04 the later assessment date moves the schedule; the save time does not matter", async () => {
  const later = { date: "2027-03-06", rating: "good" };
  const earlier = { date: "2027-03-05", rating: "good" };
  // The same two assessments, saved in either order, end in the same state.
  for (const [first, second] of [[earlier, later], [later, earlier]]) {
    const ws = await apart({ first, second });
    assert.deepEqual(cardOf(ws).state, { step: 1, due: "2027-03-09", last: "2027-03-06", from: "2027-03-05", good: "2027-03-06" });
    assert.equal(totals(ws).answered, 2);
  }
});

test("an older assessment arriving late adds history without moving the schedule back", async () => {
  const ws = await apart({ first: { date: "2027-03-10", rating: "again" }, second: { date: "2027-03-05", rating: "easy" } });
  assert.equal(cardOf(ws).state.last, "2027-03-10");
  assert.equal(cardOf(ws).state.lapse, "2027-03-10");
  assert.equal(totals(ws).answered, 2);
});

test("on one day the sooner due date, then the unmastered result, is kept", async () => {
  for (const [one, two] of [["easy", "again"], ["again", "easy"]]) {
    const ws = await apart({ first: { date: "2027-03-05", rating: one }, second: { date: "2027-03-05", rating: two } });
    assert.equal(cardOf(ws).state.due, "2027-03-05");
    assert.equal(cardOf(ws).state.step, 0);
    assert.equal(totals(ws).answered, 2);
  }
});

test("PRG-03 two same-day assessments on two devices do not create mastery", async () => {
  const ws = await apart({ first: { date: "2027-03-05", rating: "good" }, second: { date: "2027-03-05", rating: "good" } });
  const { state } = cardOf(ws);
  assert.equal(state.from, state.good);
});

/* ---------- deletion ---------- */

test("Q-23 F2 F9 a deleted deck stays deleted, keeps its history and its last name", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(a, "s1");
  await confirmed(a.ws.renameDeck("d1", "Capitals"));
  await sync(b);
  b.link.offline();
  const stale = b.ws.recordAssessment("s1", "c1", { rating: "good" });
  await confirmed(a.ws.deleteDeck("d1"));
  b.link.online();
  await confirmed(stale);
  for (const ws of [await fresh(env), a.ws, b.ws]) {
    await ws.sync();
    assert.equal(statusOf(ws), "deleted");
    assert.equal(ws.list()[0].name, "Capitals");
    assert.equal(ws.activeSession("d1"), null);
    assert.equal(totals(ws).answered, 1);
    assert.equal(ws.createDeck(deck()).code, "deck_id_used");
    assert.equal(ws.addCard("d1", card("c9")).code, "deleted");
    assert.equal(ws.startSession("d1", { id: "s2", mode: "classic" }).code, "deleted");
  }
});

test("a deck with cards or edits the deletion never saw asks again instead of losing them", async () => {
  for (const change of [(ws) => ws.addCard("d1", card("c4")), (ws) => ws.editCard("d1", "c1", { back: "Rome" })]) {
    for (const choice of ["delete again", "keep"]) {
      const env = await pair();
      const { a, b } = env;
      await confirmed(change(b.ws));
      await confirmed(a.ws.deleteDeck("d1")); // a had not seen b's change
      const ws = await fresh(env);
      assert.equal(statusOf(ws), "deletion_conflict");
      assert.equal(ws.startSession("d1", { id: "s1", mode: "classic" }).code, "deletion_conflict");
      await confirmed(choice === "keep" ? await ws.keepDeck("d1") : ws.deleteDeck("d1"));
      const after = await fresh(env);
      assert.equal(statusOf(after), choice === "keep" ? "ready" : "deleted");
      if (choice === "keep") assert.ok(after.get("d1").cards.length >= 3, "the whole deck returns");
    }
  }
});

test("a deleted card stays deleted: stale study cannot return it and its id is not reused", async () => {
  const env = await pair();
  const { a, b } = env;
  await start(b, "s1");
  b.link.offline();
  const stale = b.ws.recordAssessment("s1", "c1", { rating: "good" });
  await sync(a);
  await confirmed(a.ws.deleteCard("d1", "c1"));
  b.link.online();
  await confirmed(stale);
  const ws = await fresh(env);
  assert.equal(cardOf(ws), undefined);
  assert.equal(ws.addCard("d1", card("c1")).code, "card_id_used");
  assert.equal(totals(ws).answered, 1);
});

/* ---------- recovery ---------- */

// Damages the stored progress documents with `damage(doc)`.
function corrupt(server, kind, damage) {
  for (const p of server.paths().filter((x) => x.startsWith(`app/${kind}/d1~`))) {
    const doc = server.peek(p);
    damage(doc);
    server.seed(p, doc);
  }
}

test("Q-38 one damaged entry holds only its card; other progress and history are kept", async () => {
  const env = await pair();
  const { a, server } = env;
  await start(a, "s1");
  await rate(a, "s1", "c1");
  await rate(a, "s1", "c2");
  corrupt(server, "progress", (doc) => {
    for (const record of Object.values(doc.cards?.c1 || {})) record.state.step = 99;
  });
  const bad = server.paths().map((p) => [p, server.peek(p)]);
  const d = await env.device();
  assert.equal(statusOf(d.ws), "ready");
  assert.equal(cardOf(d.ws, "c1").progressDamaged, true);
  assert.ok(cardOf(d.ws, "c2").state);
  assert.equal(totals(d.ws).answered, 2);
  assert.ok(d.ws.get("d1").problems.length);
  assert.equal(d.ws.startSession("d1", { id: "s2", mode: "classic", cardIds: ["c1"], endCurrent: true }).code, "no_usable_cards");
  assert.equal(d.ws.resetProgress("d1").code, "not_confirmed");
  await confirmed(d.ws.resetProgress("d1", { confirmed: true }));
  for (const [p, doc] of bad) assert.deepEqual(server.peek(p), doc, "originals are left as found");
  const after = await fresh(env);
  assert.equal(cardOf(after, "c1").progressDamaged, false);
  assert.ok(cardOf(after, "c2").state);
  assert.equal(totals(after).answered, 2);
});

test("D-06 missing or wholly unreadable progress suspends study until the user resets", async () => {
  for (const damage of ["missing", "unreadable"]) {
    const env = await pair();
    for (const p of env.server.paths().filter((x) => x.startsWith("app/progress/"))) {
      if (damage === "missing") await env.server.delete(p);
      else env.server.seed(p, "not a document");
    }
    const ws = await fresh(env);
    const expected = damage === "missing" ? "progress_missing" : "progress_damaged";
    assert.equal(statusOf(ws), expected);
    assert.equal(ws.get("d1").cards.length, 3);
    assert.equal(ws.startSession("d1", { id: "s1", mode: "classic" }).code, expected);
    assert.equal(ws.resetProgress("d1").code, "not_confirmed");
    await confirmed(ws.resetProgress("d1", { confirmed: true }));
    assert.equal(statusOf(await fresh(env)), "ready");
  }
});

test("lost or unreadable content keeps history, and a damaged deck does not affect another", async () => {
  for (const damage of ["missing", "unreadable"]) {
    const env = await pair();
    const { a, server } = env;
    await start(a, "s1");
    await rate(a, "s1", "c1");
    await confirmed(a.ws.createDeck(deck({ deckId: "d2" })));
    for (const p of server.paths().filter((x) => x.startsWith("app/content/d1~"))) {
      if (damage === "missing") await server.delete(p);
      else server.seed(p, "not a document");
    }
    const ws = await fresh(env);
    const expected = damage === "missing" ? "content_missing" : "content_damaged";
    assert.equal(statusOf(ws), expected);
    assert.equal(statusOf(ws, "d2"), "ready");
    assert.equal(totals(ws).answered, 1);
    if (damage === "unreadable") assert.equal(ws.deleteDeck("d1").code, expected);
    await confirmed(ws.deleteDeck("d1", { discardDamaged: true }));
    assert.equal(totals(await fresh(env)).answered, 1);
  }
});

test("a document from a newer app version makes the workspace read-only", async () => {
  const env = await pair();
  const first = env.server.paths().find((p) => p.includes("/d1~"));
  env.server.seed(first, { ...env.server.peek(first), schemaVersion: 2 });
  env.server.writes.length = 0;
  const ws = await fresh(env);
  assert.equal(ws.status().state, "read_only");
  assert.equal(ws.renameDeck("d1", "x").code, "read_only");
  assert.equal(ws.createDeck(deck({ deckId: "d2" })).code, "read_only");
  assert.deepEqual(env.server.writes, []);
});

/* ---------- retention and limits ---------- */

test("Q-24 a wrong device date removes no history; views keep 200 sessions and daily rows", async () => {
  const env = await pair();
  const { a } = env;
  for (let i = 0; i < 205; i++) {
    a.clock.date = i < 5 ? "2027-01-01" : "2027-03-05";
    await start(a, "s" + i, "classic", { endCurrent: true });
    await rate(a, "s" + i, "c1");
  }
  a.clock.date = "2031-01-01"; // far wrong
  await start(a, "future", "classic", { endCurrent: true });
  await rate(a, "future", "c1");
  const history = (await fresh(env, { date: "2031-01-01" })).history("d1");
  assert.equal(history.sessions.length, 200);
  assert.equal(history.days.reduce((n, day) => n + day.sessions, 0), 6);
  assert.deepEqual(history.days.map((day) => day.date).sort(), ["2027-01-01", "2027-03-05"]);
  assert.deepEqual(history.totals, { sessions: 206, answered: 206, correct: 206 });
});

test("Q-37 over-long fields are refused, never shortened", async () => {
  const { a } = await pair();
  const long = (n) => "😀".repeat(n); // one code point, two UTF-16 units each
  assert.equal(a.ws.renameDeck("d1", long(81)).code, "invalid");
  await confirmed(a.ws.renameDeck("d1", long(80)));
  for (const [field, max] of [["front", 300], ["back", 500], ["excerpt", 300]]) {
    assert.equal(a.ws.addCard("d1", card("x1", { [field]: long(max + 1) })).code, "invalid", field);
  }
  assert.equal(a.ws.addCard("d1", card("x1", { distractors: [long(501), "b", "c"] })).code, "invalid");
  assert.equal(a.ws.annotateCard("d1", "c1", { report: { reason: long(301) } }).code, "invalid");
  assert.equal(a.ws.addCard("d1", card("x".repeat(65))).code, "invalid");
  assert.equal(a.ws.createDeck(deck({ deckId: "a/b" })).code, "invalid");
  assert.equal(a.ws.get("d1").cards.length, 3);
});

test("Q-24 card, size and deck limits refuse the change and write nothing", async () => {
  const { a, server } = await pair();
  server.writes.length = 0;
  const many = (n, extra) => Array.from({ length: n }, (_, i) => card("n" + i, extra));
  assert.equal(a.ws.createDeck(deck({ deckId: "d2", cards: many(201) })).code, "limit_cards");
  assert.equal(a.ws.createDeck(deck({ deckId: "d2", cards: many(200, { back: "語".repeat(500) }) })).code, "limit_size");
  assert.deepEqual(server.writes, []);
  for (let i = 2; i <= 200; i++) assert.equal(a.ws.createDeck(deck({ deckId: "d" + i })).ok, true);
  assert.equal(a.ws.createDeck(deck({ deckId: "d201" })).code, "limit_decks");
  await a.ws.flush();
});

test("cards added apart may exceed the limit; all are kept and no more can be added", async () => {
  const env = await pair(Array.from({ length: 199 }, (_, i) => card("n" + i)));
  const { a, b } = env;
  await confirmed(a.ws.addCard("d1", card("extra-a")));
  await confirmed(b.ws.addCard("d1", card("extra-b")));
  const ws = await fresh(env);
  assert.equal(ws.get("d1").cards.length, 201);
  assert.equal(ws.addCard("d1", card("one-more")).code, "limit_cards");
});

/* ---------- interface contract ---------- */

test("subscribed devices are updated without a manual refresh", async () => {
  const { a, b } = await pair();
  let changes = 0;
  b.ws.subscribe(() => { changes += 1; });
  const stop = b.ws.watch();
  await start(a, "s1");
  await rate(a, "s1", "c1");
  assert.ok(changes > 0);
  assert.equal(b.ws.activeSession("d1").answered, 1);
  stop();
  await confirmed(a.ws.renameDeck("d1", "Capitals"));
  assert.equal(b.ws.get("d1").name, "Geography");
});

test("callers receive copies, and ids that match object property names are stored", async () => {
  const env = world();
  const a = await env.device({ reservedDeckIds: ["sample-solar"] });
  const input = deck({ cards: [card("__proto__"), card("constructor")] });
  await confirmed(a.ws.createDeck(input));
  input.cards[0].back = "changed outside";
  a.ws.get("d1").cards[0].back = "changed outside";
  assert.equal(a.ws.get("d1").cards[0].back, "Paris");
  await start(a, "constructor", "choice");
  for (const id of ["__proto__", "constructor"]) {
    await confirmed(a.ws.recordAssessment("constructor", id, { selected: option(a, "constructor", id) }));
    await confirmed(a.ws.rateAnswer("constructor", id, "good"));
  }
  const ws = await fresh(env);
  assert.deepEqual(ws.get("d1").cards.map((c) => [c.id, !!c.state]), [["__proto__", true], ["constructor", true]]);
  assert.equal(a.ws.createDeck(deck({ deckId: "sample-solar" })).code, "deck_id_used", "D-02 samples are never stored");
});

test("D-03 the storage files load as plain browser scripts", () => {
  const page = vm.createContext({});
  for (const file of ["core/dates", "core/scheduler", "core/cards", "core/session", "core/documents", "core/resolve", "core/archive", "core/samples", "core/sha256", "core/transfer", "core/import-area", "platform/browser",
    "storage/memory-adapter", "storage/recovery", "storage/outbox", "storage/maintenance", "storage/transfers", "storage/artifact-adapter", "storage/workspace", "storage/private-test"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src", file + ".js"), "utf8"), page);
  }
  assert.equal(vm.runInContext("typeof Flashcards.workspace.createWorkspace", page), "function");
});

test("listeners hear that an empty workspace has loaded, also after a failed first read", async () => {
  const { server, device } = world();
  const seen = [];
  server.fail({ op: "list" });
  const { ws } = await device();
  assert.equal(ws.status().state, "load_failed");
  ws.subscribe(() => seen.push(ws.status().state));
  await ws.sync();
  assert.deepEqual(seen, ["ready"]);
  await ws.sync();
  assert.deepEqual(seen, ["ready"], "nothing new, nothing announced");
});
