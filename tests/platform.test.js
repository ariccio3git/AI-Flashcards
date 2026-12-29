// The platform interface, and what must not change for people with stored work.
// Simulated: nothing here ran on a platform.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const { describePlatform, CAPABILITIES, STATES, AI_ERRORS } = require("../src/platform/platform.js");
const { openClaudePlatform } = require("../src/platform/claude.js");
const { openMemoryPlatform } = require("../src/platform/memory.js");
const { scopeOf, onResume } = require("../src/platform/browser.js");
const { createArtifactAdapter } = require("../src/storage/artifact-adapter.js");
const { createWorkspace } = require("../src/storage/workspace.js");
const { createPlatform } = require("./support/platform.js");
const { fakeWindow } = require("./support/adapter-envs.js");
const { deck, confirmed, tick } = require("./support/world.js");

const every = (state) => Object.fromEntries(CAPABILITIES.map((name) => [name, state]));
function fakeStorage() {
  const held = new Map();
  return {
    held, get length() { return held.size; }, key: (i) => [...held.keys()][i] ?? null,
    getItem: (key) => held.get(key) ?? null, setItem: (key, text) => { held.set(key, text); }, removeItem: (key) => { held.delete(key); },
  };
}
let seed = 104729;
let time = 0;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const launch = async (platform, options) => {
  const ws = createWorkspace({
    adapter: platform.storage, recovery: platform.recovery, today: () => "2027-03-05", now: () => ++time, random, delay: () => {}, ...options,
  });
  await ws.load();
  return ws;
};

test("a platform states every capability, and a wrong or forgotten one is refused", () => {
  const good = { name: "x", capabilities: every("not_built") };
  assert.equal(describePlatform(good).can("ai"), false);
  assert.throws(() => describePlatform({ ...good, name: "" }), TypeError);
  assert.throws(() => describePlatform({ ...good, capabilities: { ...every("not_built"), ai: undefined } }), /"ai"/);
  assert.throws(() => describePlatform({ ...good, capabilities: { ...every("not_built"), ai: true } }), /"ai"/);
  assert.throws(() => describePlatform({ ...good, capabilities: { ...every("not_built"), print: "available" } }), /print/);
  assert.throws(() => describePlatform({ ...good, capabilities: { ...every("not_built"), sync: "available" } }), /storage/);
  assert.throws(() => describePlatform(good).can("AI"), TypeError, "a typing mistake is not a missing capability");
  assert.throws(() => { describePlatform(good).capabilities.ai = "available"; }, TypeError);
});

test("not built, unsupported and unavailable are told apart, and only available counts as usable", () => {
  for (const state of STATES) {
    const one = describePlatform({ name: "x", storage: {}, capabilities: { ...every("not_built"), ai: state }, ai: state === "available" ? { ask() {} } : null });
    assert.equal(one.capabilities.ai, state);
    assert.equal(one.can("ai"), state === "available");
  }
  assert.throws(() => describePlatform({ name: "x", capabilities: { ...every("not_built"), ai: "available" } }), /AI/, "nothing to ask");
  assert.throws(() => describePlatform({ name: "x", capabilities: every("not_built"), ai: { ask() {} } }), /AI/, "forgotten");
  assert.equal(openMemoryPlatform().capabilities.ai, "unsupported");
  assert.equal(openMemoryPlatform({ ai: { ask() {} } }).can("ai"), true, "a simulated AI for tests");
  assert.equal(openMemoryPlatform().capabilities.saveFiles, "not_built");
});

test("Claude with a personal area: storage, recovery, sync and files; no AI where Claude offers none", async () => {
  const platform = await openClaudePlatform({ claude: createPlatform().page("user-1").claude, browserStorage: fakeStorage() });
  assert.deepEqual(platform.capabilities, {
    identity: "available", persistence: "available", sync: "available", ai: "unavailable", readFiles: "available", saveFiles: "unavailable",
  });
  assert.ok(platform.storage && platform.recovery);
  assert.equal(platform.storage.disposable, false);
  const ws = await launch(platform);
  await confirmed(ws.createDeck(deck()));
  assert.equal((await launch(platform)).get("d1").name, "Geography");
});

test("Claude without a personal area says so; a failure is not mistaken for it", async () => {
  const platform = await openClaudePlatform({ claude: createPlatform().page(null).claude, browserStorage: fakeStorage() });
  assert.deepEqual([platform.storage, platform.recovery], [null, null]);
  for (const name of ["identity", "persistence", "sync"]) assert.equal(platform.capabilities[name], "unavailable");
  assert.equal(platform.capabilities.ai, "unavailable");
  await assert.rejects(openClaudePlatform({ claude: { use: async () => { throw new Error("no answer"); } } }), /no answer/);
});

test("asking Claude: a fresh answer, progress, cancelling, and every documented error as one of ours", async () => {
  const calls = [];
  let answer;
  const sample = { json: async (prompt, options) => { calls.push([prompt, options]); return answer(options); } };
  const { ai, capabilities } = await openClaudePlatform({ claude: createPlatform().page("user-1", { sample }).claude });
  assert.equal(capabilities.ai, "available");
  const seen = [];
  const { signal } = new AbortController();
  answer = ({ onText }) => { onText({ text: "{", delta: "{" }); return { cards: [] }; };
  assert.deepEqual(await ai.ask("Hello", { signal, onText: (text) => seen.push(text) }), { cards: [] });
  assert.deepEqual([calls[0][0], calls[0][1].cache, calls[0][1].signal, seen], ["Hello", false, signal, ["{"]]);
  assert.equal("webSearch" in calls[0][1] || "tools" in calls[0][1], false, "untrusted text gets no tools and no search");
  // The error codes of runtime contract 0.2.113.
  for (const [code, ours, more] of [
    ["cancelled", "cancelled"], ["not_granted", "not_allowed"], ["session_expired", "signed_out"], ["rate_limited", "busy"],
    ["rate_limited", "limit_reached", { reason: "usage_limit" }], ["refused", "refused"], ["prompt_too_large", "too_long"], ["invalid_json", "unreadable"],
    ["empty_completion", "unreadable"], ["sampling_disabled", "unavailable"], ["not_declared", "unavailable"], ["capability_disabled", "unavailable"],
    ["capability_removed", "unavailable"], ["upstream_error", "failed"], ["something_new", "failed"],
  ]) {
    answer = () => { throw { code, message: "x", text: "part", ...more }; };
    await assert.rejects(ai.ask("Hello"), (error) => { assert.deepEqual([error.code, error.text], [ours, "part"], code); assert.ok(AI_ERRORS.includes(error.code)); return true; });
  }
});

test("Claude that cannot be asked never keeps the user from their decks", async () => {
  const { claude } = createPlatform().page("user-1");
  const platform = await openClaudePlatform({ claude: { use: (name) => { if (name === "sample") throw new Error("broken"); return claude.use(name); } } });
  assert.deepEqual([platform.can("persistence"), platform.can("ai"), platform.ai], [true, false, null]);
});

test("the memory platform works and does not claim to keep anything", async () => {
  const platform = openMemoryPlatform();
  assert.equal(platform.can("persistence"), false);
  await confirmed((await launch(platform)).createDeck(deck()));
  assert.equal((await launch(platform)).list().length, 1);
  assert.deepEqual((await launch(openMemoryPlatform())).list(), []);
});

// Recorded from the code before the function was moved (commit 1600fe0).
const SCOPES = [
  ["user-1", null, "1w2hrw4972feq"], ["user-2", null, "1wwgkz1972fer"], ["user-1", "run-1", "1qqv4nbxl8o7v"], ["Zoë-学生-🎓", null, "1f3isepjmx99n"],
  ["a", null, "1r9wi7g3t3a"], ["3f2c9a7e-0000-4000-8000-0123456789ab", null, "96jkcd1fhacah"],
];
test("user storage identifiers are the same as before", async () => {
  for (const [uid, testArea, scope] of SCOPES) {
    const { claude } = createPlatform().page(uid);
    assert.equal((await createArtifactAdapter({ claude, testArea })).scope, scope);
    if (testArea === null) {
      assert.equal(scopeOf(uid), scope);
      assert.equal((await openClaudePlatform({ claude })).storage.scope, scope);
    }
  }
});

test("unsaved work already in the browser is found under its old name and saved", async () => {
  const backend = createPlatform();
  const browserStorage = fakeStorage();
  let refuse = false;
  const before = ({ name }) => { if (refuse && name === "set") throw Object.assign(new Error(), { code: "unavailable" }); };
  const open = (uid = "user-1") => openClaudePlatform({ claude: backend.page(uid, { before }).claude, browserStorage });
  const ws = await launch(await open());
  await confirmed(ws.createDeck(deck()));
  refuse = true;
  ws.renameDeck("d1", "Capitals");
  await tick();
  const names = [...browserStorage.held.keys()];
  assert.ok(names.length > 0 && names.every((name) => name.startsWith("flashcards.unsaved.1w2hrw4972feq.app/content/d1~")), String(names));
  refuse = false;
  assert.deepEqual((await open("user-2")).recovery.entries(), [], "not for another user");
  const later = await open();
  assert.equal(later.recovery.entries().length, names.length);
  const again = await launch(later);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(again.get("d1").name, "Capitals");
  assert.equal(browserStorage.held.size, 0, "confirmed, so the copy is gone");
  assert.equal((await launch(await open())).get("d1").name, "Capitals");
});

test("Q-49 no platform opens the maintenance lock for stored user data", async () => {
  const backend = createPlatform();
  const platform = await openClaudePlatform({ claude: backend.page("user-1").claude, testArea: "run-1", disposable: true });
  assert.equal(platform.storage.disposable, false, "a test area cannot be asked for here");
  const ws = await launch(platform, { maintenance: { compaction: true, purge: true, automatic: true }, capacity: { warn: 0 } });
  await confirmed(ws.createDeck(deck()));
  await confirmed(ws.deleteDeck("d1"));
  const count = backend.docs.size;
  for (const result of [await ws.compact(), await ws.sweep(), await ws.deleteForever("d1", { confirmed: true })]) assert.equal(result.code, "disabled");
  assert.equal(backend.docs.size, count);
  assert.ok(![...backend.calls].some((call) => call.startsWith("delete")));
  assert.match(fs.readFileSync(path.join(__dirname, "../src/storage/maintenance.js"), "utf8"),
    /const ACCEPTED = Object\.freeze\(\{ compaction: false, purge: false \}\);/);
});

test("the shared helper reports the return to the app, and nothing where there is no page", () => {
  const page = fakeWindow();
  let calls = 0;
  const stop = onResume(page, () => { calls += 1; });
  page.document.visibilityState = "hidden";
  page.document.send("visibilitychange");
  assert.equal(calls, 0);
  page.document.visibilityState = "visible";
  page.document.send("visibilitychange");
  page.send("online");
  page.send("pageshow");
  assert.equal(calls, 3);
  stop();
  page.send("online");
  page.document.send("visibilitychange");
  assert.equal(calls, 3);
  assert.doesNotThrow(() => onResume(null, () => {})());
});

test("D-03 the platform files load as plain browser scripts, in the documented order", () => {
  const page = vm.createContext({ TextEncoder });
  for (const file of ["core/dates", "core/scheduler", "core/cards", "core/session", "core/documents", "platform/browser", "platform/platform", "storage/memory-adapter", "storage/recovery", "storage/artifact-adapter",
    "platform/claude", "platform/memory"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src", `${file}.js`), "utf8"), page);
  }
  assert.equal(vm.runInContext("typeof Flashcards.claudePlatform.openClaudePlatform", page), "function");
  assert.equal(vm.runInContext('Flashcards.memoryPlatform.openMemoryPlatform().can("sync")', page), false);
});
