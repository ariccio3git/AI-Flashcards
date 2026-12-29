// Save status, Retry, Export and recovery, interrupted saves and held work (Q-52, Q-65).
// Storage, devices and browser storage are SIMULATED: nothing here shows what a real
// platform does. The screens: save-status.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createRecovery } = require("../src/storage/recovery.js");
const { openClaudePlatform } = require("../src/platform/claude.js");
const { saveView, SLOW } = require("../src/ui/save-model.js");
const { createPlatform } = require("./support/platform.js");
const fail = (code) => Object.assign(new Error(code), { code });
const {
  card, deck, tick, world, pair, confirmed, retried, fresh, statusOf, start, totals, neverOverwritten,
} = require("./support/world.js");

test.afterEach(neverOverwritten);

const browser = () => {
  const map = new Map();
  return {
    map, get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: (key) => { map.delete(key); },
  };
};
const kept = (storage) => ({ recovery: createRecovery({ storage, scope: "user1" }) });
const PREFIX = "flashcards.unsaved.user1.";
const copy = (value) => JSON.parse(JSON.stringify(value));
// An answer that storage refuses for good, so that it stays to be exported.
async function refused(env, device, cardId = "c1") {
  env.server.fail({ op: "set", code: "quota_exceeded", times: Infinity });
  assert.equal(await device.ws.recordAssessment("s1", cardId, { rating: "good" }).saved, "failed");
}

test("what the app says follows what storage confirmed", () => {
  const status = (more) => ({ unsaved: 0, failures: [], retrying: 0, waitingMs: 0, reachable: true, ...more });
  const level = (more, extra) => saveView({ access: "ready", persistent: true, status: status(more), ...extra }).level;
  assert.equal(level({}), "confirmed");
  assert.equal(level({ unsaved: 1, waitingMs: SLOW - 1 }), "pending");
  assert.equal(level({ unsaved: 1, waitingMs: SLOW }), "delayed");
  assert.equal(level({ unsaved: 1, retrying: 1 }), "delayed");
  assert.equal(level({ unsaved: 1, reachable: false }), "delayed");
  assert.equal(level({ reachable: false }), "unavailable");
  assert.equal(level({ unsaved: 2, retrying: 1, failures: [{ code: "quota_exceeded" }] }), "failed");
  assert.equal(level({ unsaved: 1 }, { access: "revoked" }), "unavailable");
  assert.equal(level({}, { access: "read_only" }), "unavailable");
  assert.equal(level({}, { access: "unreachable", persistent: null, status: null }), "unavailable");
  for (const extra of [{ persistent: false }, { access: "visitor" }, { access: "loading" }]) assert.equal(level({}, extra), "none");
  // Only a confirmed state uses the word "saved" as done.
  for (const more of [{ unsaved: 1 }, { unsaved: 1, retrying: 1 }, { unsaved: 1, failures: [{}] }, { reachable: false }]) {
    assert.doesNotMatch(saveView({ access: "ready", persistent: true, status: status(more) }).text, /all changes saved|^saved/i);
  }
});

test("held work is never counted as saved, at any level", () => {
  const status = (more) => ({ unsaved: 0, failures: [], retrying: 0, waitingMs: 0, reachable: true, held: 1, ...more });
  const view = (more) => saveView({ access: "ready", persistent: true, status: status(more) });
  assert.doesNotMatch(view({}).text, /all changes saved/i);
  for (const more of [{}, { unsaved: 1 }, { unsaved: 1, retrying: 1 }, { unsaved: 1, failures: [{}] }, { reachable: false }]) {
    assert.match(view(more).text, /Unsent work from earlier/);
  }
  assert.equal(view({}).short, "Saved; older work unsent");
  assert.match(view({ unsaved: 1 }).short, /keep app open/);
});

test("a write stored although its answer was lost is not confirmed, and is repeated without counting twice", async () => {
  const env = await pair();
  const { a, server } = env;
  await start(a, "s1");
  server.fail({ op: "set", applied: true });
  const result = a.ws.recordAssessment("s1", "c1", { rating: "good" });
  await tick();
  assert.equal(a.ws.status().unsaved, 1, "a failed answer is no proof of either");
  assert.equal(totals(await fresh(env)).answered, 1, "it is stored all the same");
  const before = server.paths().length;
  await retried(a, result);
  assert.equal(server.paths().length, before, "the same path again");
  assert.equal(totals(await fresh(env)).answered, 1);
});

test("Retry and an import of the same work use the original ids: nothing is counted twice", async () => {
  const env = await pair();
  const { a, server } = env;
  await start(a, "s1");
  await refused(env, a);
  const file = copy(a.ws.exportUnsaved());
  server.heal();
  a.ws.retry();
  await a.ws.flush();
  assert.equal(a.ws.status().unsaved, 0);
  const paths = server.paths();
  const b = await env.device();
  const again = b.ws.importUnsaved(file);
  assert.equal(again.added, 0, "already stored");
  await confirmed(again);
  assert.deepEqual(server.paths(), paths);
  assert.equal(totals(await fresh(env)).answered, 1);
});

test("an export made before waiting work was combined adds nothing twice", async () => {
  const env = await pair(Array.from({ length: 10 }, (_, i) => card("n" + i)));
  const { a, server } = env;
  await start(a, "s1");
  a.link.hold();
  const results = Array.from({ length: 10 }, (_, i) => a.ws.recordAssessment("s1", "n" + i, { rating: "good" }));
  const early = copy(a.ws.exportUnsaved());
  assert.equal(early.entries.length, 10);
  assert.equal(a.ws.importUnsaved(early).added, 0, "waiting here already");
  a.link.release();
  for (const result of results) await confirmed(result);
  assert.ok(server.paths().length < 14, "some were combined");
  const b = await env.device();
  await confirmed(b.ws.importUnsaved(early));
  assert.equal(totals(await fresh(env)).answered, 10);
});

test("a write that arrives after its export was added elsewhere counts once, beside another device's study", async () => {
  const env = await pair();
  const { a, b, server } = env;
  await start(a, "s1");
  await b.ws.sync();
  server.fail({ op: "set", late: true });
  a.ws.recordAssessment("s1", "c1", { rating: "good" });
  await tick();
  const file = copy(a.ws.exportUnsaved());
  await confirmed(b.ws.recordAssessment("s1", "c2", { rating: "hard" }));
  await confirmed(b.ws.importUnsaved(file));
  server.deliverLate();
  assert.equal(totals(await fresh(env)).answered, 2);
});

test("an interrupted deck creation is completed from its export", async () => {
  const env = world();
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck({ deckId: "first" }))); // the workspace's id is stored
  env.server.fail({ op: "set", path: "app/content/", times: Infinity });
  a.ws.createDeck(deck());
  await tick();
  const file = copy(a.ws.exportUnsaved()); // then the app is closed
  env.server.heal();
  const b = await env.device();
  assert.equal(statusOf(b.ws), "unfinished");
  await confirmed(b.ws.importUnsaved(file));
  assert.equal(statusOf(await fresh(env)), "ready");
});

test("work of a workspace that never stored its id is added only on confirmation", async () => {
  const env = world();
  const a = await env.device();
  a.link.offline();
  a.ws.createDeck(deck());
  const file = copy(a.ws.exportUnsaved());
  const b = await env.device();
  assert.equal(b.ws.importUnsaved(file).code, "unknown_origin");
  assert.deepEqual([b.ws.list(), env.server.paths()], [[], []], "nothing before the choice");
  await confirmed(b.ws.importUnsaved(file, { confirmed: true }));
  assert.equal(statusOf(await fresh(env)), "ready");
});

test("held work stays apart: never sent by itself, exported whole, discarded only as shown", async () => {
  const storage = browser();
  const env = world();
  const a = await env.device(kept(storage));
  a.link.offline();
  a.ws.createDeck(deck()); // never reaches storage, so it cannot be shown to belong anywhere
  const [first] = storage.map.keys();
  const strange = JSON.parse(storage.map.get(first));
  const newer = { ...strange, path: "app/content/d9~x-1", doc: { schemaVersion: 99, deckId: "d9" } };
  storage.map.set(PREFIX + newer.path, JSON.stringify(newer));
  storage.map.set(PREFIX + "app/content/d8~x-2", "{broken");

  const b = await env.device(kept(storage));
  await b.ws.sync();
  assert.deepEqual(env.server.paths(), [], "nothing is sent");
  const found = b.ws.heldWork();
  assert.deepEqual([found.recoverable, found.other, found.cards, b.ws.status().held], [3, 2, 3, 5]);
  assert.deepEqual(b.ws.exportUnsaved().entries, [], "not mixed with this visit's work");
  const file = b.ws.exportHeld();
  assert.deepEqual([file.entries.length, file.other.length, file.unreadable.map((one) => one.raw)], [3, 1, ["{broken"]]);
  assert.equal(storage.map.size, 5, "exporting discards nothing");

  await confirmed(b.ws.keepHeld(found.eligible));
  assert.equal(statusOf(await fresh(env)), "ready");
  assert.equal(b.ws.status().held, 2, "what cannot be used stays");
  const shown = b.ws.heldWork().paths;
  storage.map.set(PREFIX + "app/content/d7~x-3", "{found since");
  await b.ws.sync();
  b.ws.discardHeld(shown);
  assert.deepEqual([b.ws.status().held, storage.map.size], [1, 1], "only what was shown is removed");
});

test("only the reviewed entries are recovered, also after a reload", async () => {
  const storage = browser();
  const env = world();
  const a = await env.device(kept(storage));
  a.link.offline();
  a.ws.createDeck(deck()); // held at the next launch
  const b = await env.device(kept(storage));
  const reviewed = b.ws.heldWork();
  assert.equal(b.ws.keepHeld().code, "not_confirmed", "nothing without saying what");

  // The first launch is still open somewhere and leaves more, under the same workspace.
  a.ws.createDeck(deck({ deckId: "d2", name: "Unseen" }));
  await confirmed(b.ws.keepHeld(reviewed.eligible));
  const unseen = () => [...storage.map.values()].filter((text) => text.includes("Unseen")).length;
  for (const device of [b, await env.device(kept(storage))]) {
    await device.ws.sync();
    assert.ok(device.ws.status().held > 0, "still held");
    assert.deepEqual(device.ws.list().map((one) => one.deckId), ["d1"]);
  }
  assert.ok(unseen() > 0);
  assert.ok(!env.server.paths().some((path) => JSON.stringify(env.server.peek(path)).includes("Unseen")), "never sent");
});

test("listeners hear when held work changes, also if nothing stored did", async () => {
  const storage = browser();
  const env = await pair();
  const a = await env.device(kept(storage));
  let heard = 0;
  a.ws.subscribe(() => { heard += 1; });
  await a.ws.sync();
  assert.equal(heard, 0);
  storage.map.set(PREFIX + "app/content/d1~x-1", "{broken");
  await a.ws.sync();
  assert.deepEqual([heard, a.ws.status().held], [1, 1]);
  storage.map.clear();
  await a.ws.sync();
  assert.deepEqual([heard, a.ws.status().held], [2, 0]);
});

test("held work from an export can be added again", async () => {
  const storage = browser();
  const env = world();
  const a = await env.device(kept(storage));
  a.link.offline();
  a.ws.createDeck(deck());
  const b = await env.device(kept(storage));
  const file = copy(b.ws.exportHeld());
  b.ws.discardHeld();
  await confirmed(b.ws.importUnsaved(file, { confirmed: true }));
  assert.equal(statusOf(await fresh(env)), "ready");
});

test("a workspace that only a newer app may change still offers its unsent work for export", async () => {
  const storage = browser();
  const env = await pair();
  const a = await env.device(kept(storage));
  a.link.offline();
  a.ws.renameDeck("d1", "Capitals");
  env.server.seed("app/content/d1~z-1", { schemaVersion: 99, deckId: "d1", k: "z" });
  const b = await env.device(kept(storage));
  assert.equal(b.ws.status().state, "read_only");
  assert.equal(b.ws.exportHeld().entries.length, 1);
  assert.equal(b.ws.keepHeld(b.ws.heldWork().eligible).code, "read_only");
  assert.equal(storage.map.size, 1);
});

test("the status says when storage stops answering, and when it answers again", async () => {
  const env = await pair();
  const { a } = env;
  const seen = [];
  a.ws.subscribe(() => seen.push(a.ws.status().reachable));
  a.link.offline();
  await a.ws.sync();
  a.link.online();
  await a.ws.sync();
  await a.ws.sync();
  assert.deepEqual(seen, [false, true]);
});

test("Claude: a file is offered through downloads, and a refusal is passed on", async () => {
  const sim = createPlatform();
  const saved = [];
  let answer = null;
  const downloads = { save: async (file) => { if (answer) throw fail(answer); saved.push(file); return { status: "saved" }; } };
  const platform = await openClaudePlatform({ claude: sim.page("u1", { downloads }).claude });
  assert.equal(platform.can("saveFiles"), true);
  await platform.saveFile("a.json", "{}");
  assert.deepEqual(saved, [{ filename: "a.json", data: "{}" }]);
  for (const [code, expected] of [["declined", "declined"], ["host_unavailable", "failed"], ["rate_limited", "failed"]]) {
    answer = code;
    await assert.rejects(platform.saveFile("a.json", "{}"), { code: expected });
  }
  const without = await openClaudePlatform({ claude: sim.page("u1").claude });
  assert.deepEqual([without.saveFile, without.capabilities.saveFiles], [null, "unavailable"]);
});
