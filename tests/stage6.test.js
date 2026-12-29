// The stage 6 test build (deploy/claude/test-build/) run whole, on two simulated devices
// and a stand-in for the platform, with every wait shortened. SIMULATED: this shows that
// the test does what it says and notices faults. It is no evidence about the platform.
"use strict";
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createStage6, fence, STEPS } = require("../deploy/claude/test-build/stage6.js");
const W = require("../deploy/claude/test-build/workload.js");
const I = require("../deploy/claude/test-build/integrity.js");
const { judge } = require("../deploy/claude/test-build/report.js");
const A = require("../src/core/archive.js");
const { openClaudePlatform } = require("../src/platform/claude.js");
const { createWorkspace } = require("../src/storage/workspace.js");
const { createMemoryAdapter } = require("../src/storage/memory-adapter.js");
const { saveView } = require("../src/ui/save-model.js");
const { createPlatform } = require("./support/platform.js");
const { fakeWindow } = require("./support/adapter-envs.js");

const USER = "data/users/user-1/";
const PACE = 0.002;
const nap = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const until = async (ready, what, ms = 25000) => {
  for (const from = Date.now(); Date.now() - from < ms; await nap(5)) { const found = await ready(); if (found) return found; }
  assert.fail(`timed out: ${typeof what === "function" ? what() : what}`);
};
function browserStorage() {
  const held = new Map();
  return { held, get length() { return held.size; }, key: (i) => [...held.keys()][i] ?? null, getItem: (key) => held.get(key) ?? null, setItem: (key, text) => { held.set(key, String(text)); }, removeItem: (key) => { held.delete(key); } };
}

// One open page of the app with the test in it. answers: the tester's choices, by the
// start of the title. A strong sheet means force-close: it is left standing unless answered.
function openPage(platform, { storage = browserStorage(), answers = {}, before = () => {}, build = "b1", bar = null, uid = "user-1", sample = null } = {}) {
  const page = { storage, asked: [], said: [], report: null, verdict: null, dead: false, force: null };
  const never = new Promise(() => {});
  const { claude } = platform.page(uid, { sample, before: async (call) => { if (page.dead) await never; await before(call, page); if (page.dead) await never; } });
  const ui = {
    status: (text) => page.said.push(text), dismiss() {},
    ask: (given) => {
      page.asked.push(given);
      const key = Object.keys(answers).find((title) => given.title.includes(title));
      if (key) return Promise.resolve(answers[key]);
      if (given.strong) { page.force = given; return never; }
      return never;
    },
    report: (text, verdict) => { page.report = text; page.verdict = verdict; },
  };
  const window = fakeWindow();
  page.window = window;
  const status = () => (page.ws ? saveView({ access: page.ws.status().state, persistent: true, status: page.ws.status() }).text : null);
  const engine = page.engine = createStage6({ claude, page: window, browserStorage: storage, build, ui, bar: () => (bar ? bar(status()) : status()), about: "simulated", pace: PACE,
    timer: (work, ms) => setTimeout(() => { if (!page.dead) work(); }, ms) });
  const looks = setInterval(() => (page.dead ? clearInterval(looks) : engine.lookAtStatus()), 5);
  page.close = () => { page.dead = true; clearInterval(looks); };
  pages.add(page);
  // As ui/app.js and start.js do it.
  page.opened = (async () => {
    page.platform = await engine.openPlatform(openClaudePlatform, { claude, page: window, browserStorage: storage });
    page.ws = engine.openWorkspace(createWorkspace, { adapter: page.platform.storage, recovery: page.platform.recovery, today: () => "2026-12-29", appVersion: "0.1.0", reservedDeckIds: [] });
    page.ws.watch();
  })();
  page.opened.catch(() => {});
  return page;
}
// Whatever happens in a test, no page goes on after it.
const pages = new Set();
test.after(() => pages.forEach((page) => page.close()));
const START = { "Automatic compaction test": "start" };
const SECOND = { "is in progress": "second" };
const halfway = (page) => until(() => page.force, () => `force-close, last: ${page.said.at(-1)} ${JSON.stringify(page.asked.at(-1))}`);
const finished = (page) => until(() => page.report, () => `report, last: ${page.said.slice(-3)} ${JSON.stringify(page.asked.at(-1))}`);
const evidenceOf = (platform, n = 1) => Object.fromEntries([...platform.docs].filter(([path]) => path.startsWith(`${USER}private-test/s6-${n}-evidence/`)).map(([path, text]) => [path.split("/").pop(), JSON.parse(text)]));
const inRun = (platform, kind = "") => [...platform.docs.keys()].filter((path) => path.startsWith(`${USER}private-test/s6-1/app/${kind}`));

// A stored document of a deck that holds an answer.
const withAnswer = (docs, deckId) => [...docs].find(([path, text]) => path.includes(`/s6-1/app/progress/${deckId}~`) && text.includes('"answers"'))[0];

// The whole test as the owner would do it: start, join, and one force-close on each.
async function whole(platform, { first = {}, second = {} } = {}) {
  const a = openPage(platform, { answers: START, ...first });
  await halfway(a);
  a.close();
  const a2 = openPage(platform, { storage: a.storage, ...first });
  await until(() => evidenceOf(platform)["reopened~first"], "opened again");
  const b = openPage(platform, { answers: SECOND, ...second });
  await halfway(b);
  b.close();
  const b2 = openPage(platform, { storage: b.storage, ...second });
  await Promise.all([finished(a2), finished(b2)]);
  [a2, b2].forEach((page) => page.close());
  return { a, a2, b, b2 };
}

describe("stage 6, simulated", { concurrency: 4 }, () => {
  test("a whole run with two devices passes, with two presses and two force-closes", async () => {
    const platform = createPlatform();
    // What was there before: the user's own data, an earlier test, and another run's name.
    const strangers = [[`${USER}app/content/d~1`, "1"], [`${USER}app/progress/d~2`, "2"], [`${USER}private-test/mh-1-a1-1/app/content/d~1`, "3"], ["tasks/t1", "4"]];
    for (const [path, value] of strangers) platform.docs.set(path, `{"k":"${value}"}`);
    const asked = [];
    const sample = { json: async (...given) => { asked.push(given); } };
    const { a, a2, b, b2 } = await whole(platform, { first: { sample }, second: { sample } });
    assert.equal(a2.verdict, "Pass", a2.report);
    assert.equal(b2.verdict, "Pass", b2.report);
    for (const [path, value] of strangers) assert.equal(platform.docs.get(path), `{"k":"${value}"}`, path);
    assert.ok(platform.calls.every((call) => call.split(" ")[1].startsWith(`${USER}private-test/s6-`)), "nothing outside the test areas was even asked for");
    assert.deepEqual(asked, [], "no AI");
    assert.deepEqual([a, a2, b, b2].map((page) => page.asked.length), [2, 0, 2, 0], "start or join, and force-close: nothing else is asked");

    const evidence = evidenceOf(platform);
    for (const [device, names] of Object.entries(STEPS)) for (const name of names) assert.equal(evidence[`result-${name}~${device}`].outcome, "Pass", name);
    // Compaction by the app itself: after the production wait, and with real removals.
    const runs = Object.values(evidence).flatMap((one) => one.runs || []);
    assert.ok(runs.length >= 7 && runs.every((one) => one.waited >= 30000 && one.waited <= 90000), JSON.stringify(runs));
    const { "check-automatic-before~first": before, "check-automatic-after~first": after } = evidence;
    assert.ok(after.documents < before.documents / 2, `${before.documents} ${after.documents}`);
    assert.deepEqual(after.prints, before.prints);
    assert.deepEqual(after.facts, before.facts);
    // The interruptions were in the middle, and both devices really overlapped.
    for (const device of ["first", "second"]) {
      const reached = evidence[`reached~${device}`];
      assert.equal(reached.removed.length, 3);
      assert.ok(reached.checkpoints.length > 0 && evidence[`reopened~${device}`].page !== reached.page);
      assert.equal(evidence[`ran-1~${device}`].saw, true);
    }
    assert.ok(evidence["result-overlap~first"].rounds[0].common > 20, JSON.stringify(evidence["result-overlap~first"].rounds));
    for (const letter of ["a", "b"]) assert.ok(evidence[`studied-${letter}`].answers >= 8);
    // Every original is kept, and no permanent deletion was ever asked for.
    const originals = [...platform.docs.keys()].filter((path) => path.includes("/s6-1-originals/"));
    assert.ok(originals.length > inRun(platform).length);
    assert.ok(!platform.calls.some((call) => call.startsWith("delete ") && !call.includes("/s6-1/app/")));
    assert.ok(![...platform.docs.values()].some((text) => /"(purged|begun)"/.test(text)));
    for (const part of ["# Stage 6 report: Pass", "force-close | begun", "both had verified checkpoints", "0 times", "never called saved", "closes no validation item"]) assert.ok(a2.report.includes(part), part);
    if (process.env.SHOW_REPORT) console.log(a2.report);
  });

  test("the switches: off outside the steps that need them, and permanent deletion cannot be switched on", async () => {
    const page = openPage(createPlatform(), { answers: START });
    const { switches } = page.engine;
    assert.deepEqual({ ...switches }, { compaction: false, automatic: false, purge: false });
    assert.throws(() => { switches.purge = true; }, TypeError);
    assert.throws(() => Object.defineProperty(switches, "purge", { value: true }), TypeError);
    assert.throws(() => { switches.other = true; }, TypeError);
    await until(() => switches.automatic && switches.compaction, "switched on");
    assert.equal(switches.purge, false);
    assert.equal(page.ws.status().canDeleteForever, false);
    await halfway(page);
    page.close();
  });

  test("without the disposable area nothing starts, and the ordinary storage is never used instead", async () => {
    // Signed out; the platform fails; a claim that is not exactly the test area's.
    const out = openPage(createPlatform(), { uid: null, answers: START });
    await assert.rejects(out.opened, /no personal storage/);
    const platform = createPlatform();
    const failing = openPage(platform, { answers: START, before: ({ name, path }) => { if (name === "set" && path.includes("s6-runs")) throw Object.assign(new Error("no"), { code: "not_granted" }); } });
    await assert.rejects(failing.opened);
    assert.equal(failing.engine.state().run, null);
    assert.deepEqual([...platform.docs.keys()], []);
    for (const page of [out, failing]) {
      assert.equal(page.platform, undefined, "the app gets no platform, so it shows that it can't be reached");
      page.close();
    }
  });

  test("the fence refuses every path outside this test before the platform is asked", async () => {
    const platform = createPlatform();
    const db = await fence(platform.page("user-1").claude).use("db");
    for (const path of [`${USER}app/content/d~1`, `${USER}private-test/mh-1-a1-1/app/content/d~1`, "data/users/other/private-test/s6-1/app/content/d", `${USER}private-test/s6-1/../../app/content/d`, "tasks/t1", null]) {
      assert.throws(() => db.doc(path), TypeError, String(path));
      assert.throws(() => db.collection(path), TypeError, String(path));
    }
    assert.deepEqual(platform.calls, []);
    assert.equal(await fence(platform.page(null).claude).use("db"), null);
  });

  test("only the workspace on the test area gets the switches", async () => {
    const page = openPage(createPlatform(), { answers: START });
    await page.opened;
    const given = [];
    page.engine.openWorkspace((options) => { given.push(options); return {}; }, { adapter: createMemoryAdapter(), today: () => "2026-12-29" });
    assert.equal("maintenance" in given[0], false);
    assert.equal(page.platform.storage.disposable, true);
    assert.deepEqual([page.platform.ai, page.platform.can("ai")], [null, false]);
    await assert.rejects(page.platform.storage.delete("app/content/unknown~1"), /no copy/, "nothing goes without its copy");
    page.close();
  });

  test("copies of unsaved work are kept apart from those of the app", async () => {
    const platform = createPlatform();
    const storage = browserStorage();
    const ordinary = await openClaudePlatform({ claude: platform.page("user-1").claude, browserStorage: storage });
    ordinary.recovery.save({ path: "app/content/d1~x", doc: { deckId: "d1" }, workspace: "w" });
    const kept = [...storage.held];
    let hold = false;
    const page = openPage(platform, { storage, answers: START, before: async ({ name, path }) => { if (hold && name === "set" && path.includes("/s6-1/app/")) await new Promise(() => {}); } });
    await page.opened;
    hold = true;
    await until(() => [...storage.held.keys()].some((key) => key.startsWith(`flashcards.unsaved.${page.platform.storage.scope}.`)), "a copy");
    assert.notEqual(page.platform.storage.scope, ordinary.storage.scope);
    assert.deepEqual(page.platform.recovery.entries().filter(({ path }) => path === "app/content/d1~x"), []);
    page.close();
    for (const [key, text] of kept) assert.equal(storage.held.get(key), text);
  });

  // Faults planted in what is stored, while everything is at rest and before the app compacts.
  const FAULTS = {
    "a stored document vanishes": (docs) => docs.delete(withAnswer(docs, "s6-salt")),
    "one rating is different": (docs) => {
      const [path, text] = [...docs].find(([at, body]) => at.includes("/s6-1/app/progress/s6-tide~") && body.includes('"rating":"good"'));
      docs.set(path, text.replace('"rating":"good"', '"rating":"easy"'));
    },
    "one schedule is a day off": (docs) => {
      const [path, text] = [...docs].find(([at, body]) => at.includes("/s6-1/app/progress/s6-tide~") && /"step":\d/.test(body));
      docs.set(path, text.replace(/"step":(\d)/, (_, step) => `"step":${(Number(step) + 1) % 5}`));
    },
    "a card text is different": (docs) => {
      const [path, text] = [...docs].find(([at, body]) => at.includes("/s6-1/app/content/s6-salt~") && body.includes("answer 3"));
      docs.set(path, text.replace("answer 3", "answer 4"));
    },
    "a document is damaged": (docs) => {
      const [path, text] = [...docs].find(([at]) => at.includes("/s6-1/app/progress/s6-tide~"));
      docs.set(path, JSON.stringify({ ...JSON.parse(text), schemaVersion: "?" }));
    },
  };
  for (const [what, plant] of Object.entries(FAULTS)) {
    test(`stops, removes nothing more and keeps all data when ${what}`, async () => {
      const platform = createPlatform();
      let left = null;
      const page = openPage(platform, {
        answers: START, before: ({ name, path }) => {
          if (left || name !== "set" || !path.endsWith("/work-base-r1")) return;
          plant(platform.docs);
          left = inRun(platform).length;
        },
      });
      await finished(page);
      assert.equal(page.verdict, "Fail", page.report);
      assert.match(page.report, /STOPPED: keep all data[\s\S]*A learning fact is lost or changed/);
      assert.equal(inRun(platform).length, left, "nothing was removed");
      assert.ok(!platform.calls.some((call) => call.startsWith("delete ")));
      assert.deepEqual({ ...page.engine.switches }, { compaction: false, automatic: false, purge: false });
      page.close();
      // It stays stopped after opening the app again, and shows its report.
      const again = openPage(platform, { storage: page.storage, answers: { "was stopped": "view" } });
      await finished(again);
      assert.equal(again.verdict, "Fail");
      assert.equal(inRun(platform).length, left);
      await assert.rejects(again.platform.storage.set("app/content/d~1", { k: "000000~x" }), /over/);
      again.close();
    });
  }

  test("a fact lost during compaction stops the run before the next step", async () => {
    const platform = createPlatform();
    let planted = false;
    const page = openPage(platform, {
      answers: START, before: ({ name }) => {
        if (planted || name !== "delete") return;
        planted = true;
        // A checkpoint that was verified loses one answer afterwards.
        const [at, text] = [...platform.docs].find(([one, body]) => one.includes("/s6-1/app/progress/") && /"k":"00000[1-9]/.test(body));
        const doc = JSON.parse(text);
        const facts = JSON.stringify(A.unpack(doc.packed));
        assert.ok(facts.includes('"rating":"good"'));
        platform.docs.set(at, JSON.stringify({ ...doc, packed: A.pack(JSON.parse(facts.replace('"rating":"good"', '"rating":"hard"'))) }));
      },
    });
    await finished(page);
    assert.equal(page.verdict, "Fail");
    const evidence = evidenceOf(platform);
    assert.equal(evidence.halt.reason.includes("automatic-after"), true, evidence.halt.reason);
    assert.equal(evidence["reached~first"], undefined);
    page.close();
  });

  test("a stop on one device stops the other", async () => {
    const platform = createPlatform();
    const a = openPage(platform, { answers: { ...START, "Force-close": "skip" } });
    await until(() => evidenceOf(platform)["result-interrupt-first~first"], "first part");
    let planted = false;
    const b = openPage(platform, { answers: SECOND, before: ({ name, path }) => {
      if (planted || name !== "query" || !path.includes("/s6-1/app/progress")) return;
      planted = true;
      platform.docs.delete(withAnswer(platform.docs, "s6-reef"));
    } });
    await Promise.all([finished(a), finished(b)]);
    assert.deepEqual([a.verdict, b.verdict], ["Fail", "Fail"]);
    [a, b].forEach((page) => page.close());
  });

  test("calling something saved that has no confirmation is a Fail", async () => {
    const platform = createPlatform();
    let slow = 0;
    const page = openPage(platform, { answers: START, bar: () => "All changes saved", before: async ({ name, path }) => { if (name === "set" && path.includes("/s6-1/app/progress/s6-drift") && !slow++) await nap(1300); } });
    await until(() => evidenceOf(platform)["result-prepare~first"], "first step");
    const { outcome, checks } = evidenceOf(platform)["result-prepare~first"];
    assert.equal(outcome, "Fail");
    assert.deepEqual(checks.filter((one) => !one.ok).map((one) => one.name), ["never called saved without a confirmation"]);
    page.close();
  });

  test("a skipped force-close and a missing second device are Incomplete, never a Pass", async () => {
    const platform = createPlatform();
    const page = openPage(platform, { answers: { ...START, "Force-close": "skip" } });
    await until(() => page.said.at(-1)?.includes("second device"), "waits for the second device");
    assert.equal(evidenceOf(platform)["result-interrupt-first~first"].outcome, "Not Tested");
    await page.engine.abandon();
    await finished(page);
    assert.equal(page.verdict, "Incomplete");
    assert.match(page.report, /Ended early/);
    page.close();
    // A new run gets its own areas; the old one stays as it is.
    const before = [...platform.docs].filter(([path]) => path.includes("/s6-1"));
    const next = openPage(platform, { storage: page.storage, answers: { "was stopped": "start" } });
    await until(() => evidenceOf(platform, 2)["result-prepare~first"], "second run");
    next.close();
    assert.equal(next.engine.state().run.name, "s6-2");
    for (const [path, text] of before) assert.equal(platform.docs.get(path), text, path);
  });

  test("a page closed anywhere goes on where it was, without doing work twice", async () => {
    // Closed at every so many requests, again and again, until the second device is needed.
    for (const every of [97, 263]) {
      const platform = createPlatform();
      const storage = browserStorage();
      let pages = 0;
      for (; pages < 60; pages++) {
        let left = every + pages * 11;
        const page = openPage(platform, { storage, answers: { ...START, "is in progress": "first" }, before: (_, self) => { if (--left <= 0) self.close(); } });
        const state = await until(() => (page.force ? "force" : page.dead ? "closed" : page.report ? "over" : evidenceOf(platform)["result-interrupt-first~first"] ? "done" : null), `page ${pages}`);
        page.close();
        assert.notEqual(state, "over", page.report);
        if (state === "done") break;
      }
      const evidence = evidenceOf(platform);
      assert.ok(pages > 1 && pages < 60, `${pages} pages`);
      assert.equal(evidence.halt, undefined, JSON.stringify(evidence.halt));
      assert.ok(Object.entries(evidence).filter(([id]) => id.startsWith("check-")).every(([, one]) => one.ok));
      assert.ok(["Pass", "Not Tested"].includes(evidence["result-interrupt-first~first"].outcome));
    }
  });

  test("a run made by another build is not continued", async () => {
    const platform = createPlatform();
    const page = openPage(platform, { answers: START });
    await page.opened;
    page.close();
    const other = openPage(platform, { storage: page.storage, build: "b2" });
    await until(() => other.asked.length, "asked");
    assert.match(other.asked[0].title, /another build/);
    assert.deepEqual(other.asked[0].choices.map((one) => one.id), ["view", "start"]);
    other.close();
  });
});

describe("the parts", () => {
  const make = async () => {
    const [server, clock] = [createMemoryAdapter(), { date: null }];
    const ws = createWorkspace({ adapter: server, today: () => clock.date || "2026-12-29", appVersion: "x", delay: () => {}, maintenance: { compaction: true } });
    await ws.load();
    return { server, clock, ws };
  };

  test("the workload is the same every time, goes through the real workspace, and can be repeated safely", async () => {
    const [a, b] = [await make(), await make()];
    for (const { ws, clock } of [a, b]) for (const name of W.NAMES) assert.ok(await W.perform(ws, W.unitId(name), "2026-12-29", clock) > 10, name);
    const [one, two] = [a, b].map(({ ws }) => I.snapshot(ws, "2026-12-29"));
    assert.deepEqual(I.repeatable(one), I.repeatable(two));
    const stored = a.server.paths().length;
    for (const name of W.NAMES.slice(0, 1)) assert.equal(await W.perform(a.ws, W.unitId(name), "2026-12-29", a.clock), 0);
    assert.equal(a.server.paths().length, stored);
    // It covers what is compared: every mastery status, all modes, edits, deleted, restored, open.
    const statuses = Object.values(one.mastery).flatMap((deck) => Object.values(deck).map((card) => card.status));
    for (const status of ["new", "learning", "mastered"]) assert.ok(statuses.includes(status), status);
    assert.deepEqual(new Set(Object.values(one.history).flatMap((deck) => deck.sessions.map((row) => row.mode))), new Set(["classic", "reverse", "choice"]));
    assert.equal(one.decks.find((deck) => deck.deckId === "s6-drift").status, "deleted");
    assert.equal(one.sessions["s6-reef"].answered, 4);
    assert.ok(one.analytics[90].period.answered > one.analytics[7].period.answered);
    // Every deck change is only what the plan says: enough loose documents to compact.
    assert.ok((await a.ws.compact({ groups: 9 })).removed > 100);
    assert.deepEqual(I.snapshot(await I.viewOf(await I.readAll(a.server), "2026-12-29"), "2026-12-29"), one, "the same after compaction");
  });

  test("every area of the comparison notices its own change", async () => {
    const { ws, clock } = await make();
    await W.perform(ws, "base-r1", "2026-12-29", clock);
    const before = I.snapshot(ws, "2026-12-29");
    await W.perform(ws, "live-a-r1", "2026-12-29", clock);
    await ws.moveTo("base-reef-open", 5).saved;
    const after = I.snapshot(ws, "2026-12-29");
    for (const area of ["schedules", "mastery", "history", "analytics", "sessions"]) assert.ok(I.differences(before[area], after[area]).length, area);
    await ws.editCard("s6-tide", "c1", { front: "Other?" }, "cosmetic").saved;
    await ws.renameDeck("s6-tide", "Other").saved;
    const last = I.snapshot(ws, "2026-12-29");
    for (const area of ["decks", "cards"]) assert.ok(I.differences(after[area], last[area]).length, area);
    assert.deepEqual(I.differences(last, last), []);
    assert.equal(I.differences({ a: 1, b: { c: 2 } }, { b: { c: 3, d: 4 } }).join("; "), "lost: a = 1; changed: b › c: 2 → 3; not expected: b › d = 4");
  });

  test("the verdict is Pass only if every step of both devices passed", () => {
    const all = Object.fromEntries(Object.entries(STEPS).flatMap(([device, names]) => names.map((name) => [`result-${name}~${device}`, { outcome: "Pass" }])));
    assert.equal(judge(all, STEPS), "Pass");
    for (const id of Object.keys(all)) {
      assert.equal(judge({ ...all, [id]: { outcome: "Fail" } }, STEPS), "Fail");
      assert.equal(judge({ ...all, [id]: { outcome: "Not Tested" } }, STEPS), "Incomplete");
      assert.equal(judge({ ...all, [id]: undefined }, STEPS), "Incomplete");
    }
    assert.equal(judge({ ...all, halt: { reason: "x" } }, STEPS), "Fail");
    assert.equal(judge({ halt: { reason: "x", kind: "abandoned" } }, STEPS), "Incomplete");
  });
});
