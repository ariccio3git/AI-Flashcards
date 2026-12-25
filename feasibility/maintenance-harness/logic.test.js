// The harness in simulation: that it runs whole, that its data stays apart, and above all
// that it notices faults and never says Pass without evidence. Nothing here says
// anything about the real platform.
//   node --test "feasibility/maintenance-harness/*.test.js"    (not part of npm test)
"use strict";
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createPlatform } = require("../../tests/support/platform.js");
const { ACCEPTED } = require("../../src/storage/maintenance.js");
const { createGuard, newBudget } = require("./guard.js");
const { createEvidence, gaps } = require("./evidence.js");
const { TESTS, OUTSIDE, judge, label } = require("./judge.js");
const { AUTO } = require("./scenarios.js");
const { createWorld, UID, wait } = require("./simulate.js");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");

const BASE = `data/users/${UID}`;
const why = (one) => `${one.id} ${one.result}: ${one.why}`;
const is = (one, result, part = "") => { assert.equal(one.result, result, why(one)); assert.ok(one.why.includes(part), why(one)); };

test("both production locks are closed", () => assert.deepEqual({ ...ACCEPTED }, { compaction: false, purge: false }));

/* ---------- whole runs ---------- */

describe("whole runs", { concurrency: 4 }, () => {
  // Anything that is not the harness's own, and what may happen to it: nothing.
  const strangers = [[`data/users/other/app/content/d~1`, "1"], ["tasks/t1", "2"], [`${BASE}/notes/n1`, "3"], [`${BASE}/private-test/another/app/content/d~2`, "4"]];
  function watchWrites(world) {
    for (const [path, value] of strangers) world.platform.docs.set(path, JSON.stringify({ value }));
    const wrong = [];
    world.platform.listeners.add((type, path) => {
      const test = /^private-test\/mh-1-[a-z]\d-\d+(-[li])?\/app\/(content|progress|control)\/[^/]+$/.test(path.slice(BASE.length + 1));
      const evidence = path.startsWith(`${BASE}/mh-evidence/1/`);
      if (!path.startsWith(`${BASE}/`) || !(test || (evidence && type === "added"))) wrong.push(`${type} ${path}`);
    });
    return () => {
      assert.deepEqual(wrong, [], "only this harness's own documents; evidence is only ever added");
      for (const [path, value] of strangers) assert.equal(world.platform.docs.get(path), JSON.stringify({ value }), path);
    };
  }

  test("all automatic tests run by themselves on two devices", async () => {
    const world = createWorld({ rounds: 20 });
    const unchanged = watchWrites(world);
    const { ends, of, records } = await world.automatic();
    for (const id of AUTO) is(of[id], "Pass");
    assert.deepEqual(ends, Array(2).fill("All automatic tests have run."));
    for (const { id, auto } of TESTS) if (!auto) is(of[id], "Not Tested", "not run");
    assert.ok(Object.values(of).every((one) => label(one).endsWith("(simulated)")), "never shown as real evidence");
    assert.deepEqual(gaps(records), []);
    unchanged();
    assert.ok(!JSON.stringify(records).includes(UID), "no user id in the evidence");
    assert.ok([...world.platform.docs.keys()].some((path) => path.includes("/mh-1-a5-1/")), "test areas are left as they are");
  });

  const people = [["H1", ["iphone"]], ["H2", ["iphone"]], ["H3", ["iphone"]], ["H4", ["laptop", "iphone"]], ["H5", ["laptop"]], ["H6", ["iphone"], { hours: 9 }]];
  for (const delivers of [false, true]) {
    for (const [id, devices, options] of people) {
      if (delivers && !["H3", "H6"].includes(id)) continue;
      test(`${id} with a person who follows the page${delivers ? ", offline saves arrive after the app was closed" : ""}`, async () => {
        const world = createWorld({ delivers });
        const unchanged = watchWrites(world);
        await world.automatic({ ids: ["A1"] });
        const helper = await world.helping();
        for (const device of devices) assert.match(await world.guided(device, id, options), /has ended/);
        await wait(1500);
        helper.close();
        is((await world.results()).of[id], "Pass");
        unchanged();
      });
    }
  }

  test("a library of real size is written, loaded and compared", async () => {
    const world = createWorld({ library: { decks: 52, cards: 68, least: 10e6 } });
    const { of, records } = await world.automatic({ ids: ["A7"] });
    is(of.A7, "Pass");
    assert.match(records.find((one) => one.key === "size").detail, /^1\d\.\d MB/);
  });
});

/* ---------- faults ---------- */

const inside = (path, part) => path.includes("/private-test/mh-") && path.includes(part);
describe("a faulty platform makes a test fail", { concurrency: 4 }, () => {
  const once = (match) => { let done = false; return (call) => { if (done || !match(call)) return false; done = true; return true; }; };
  const cases = [
    ["a confirmed answer was never stored", "A2", "visible", { loses: once(({ path, data, device }) => device === "iphone" && inside(path, "app/progress/") && data.sessions) }],
    ["compaction removes a document that was never merged", "A3", "same", { fault(call, world) {
      if (call.name === "delete" && inside(call.path, "app/progress/")) for (const [path, text] of world.platform.docs) if (inside(path, "app/progress/") && JSON.parse(text).packed) world.platform.docs.delete(path);
    } }],
    ["answers vanish while both devices compact", "A4", "nothing-lost", { fault(call, world) {
      if (call.name !== "delete" || !inside(call.path, "app/progress/")) return;
      for (const [path, text] of world.platform.docs) if (inside(path, "app/progress/") && JSON.parse(text).packed) world.platform.docs.delete(path);
    } }],
    ["the deletion of a card's text takes the history with it", "A5", "history", { fault(call, world) {
      if (call.name === "delete") for (const path of [...world.platform.docs.keys()]) if (inside(path, "app/progress/")) world.platform.docs.delete(path);
    } }],
    ["one device does not see the other's confirmed deletion marks", "A6", "visible", { misses: ({ path, device }, id) => device === "iphone" && inside(path, "app/control") && /^r\d~/.test(id) && seen.has(id) }],
    ["a restore that is reported although its cards are gone", "A6", "cards-whole", { fault(call, world) {
      if (call.name === "set" && inside(call.path, "app/control/r3~") && call.device === "iphone") for (const path of [...world.platform.docs.keys()]) if (inside(path, "app/content/r3~")) world.platform.docs.delete(path);
    } }],
    ["a list leaves one deck of the library out", "A7", "loaded", { misses: ({ path, device }, id) => device === "iphone" && inside(path, "app/content") && id.startsWith("d2~") }],
    ["a save is lost although the platform confirmed it", "A8", "counted-once", { loses: ({ path, data }) => inside(path, "app/progress/") && !!data.sessions?.s1?.answers?.c3 }],
  ];
  // Marks written by the laptop during A6: what the iPhone's lists leave out above.
  const seen = { has: (id) => seen.laptop.has(id), laptop: new Set() };
  for (const [name, id, key, faults] of cases) {
    test(`${id}: ${name}`, async () => {
      const world = createWorld();
      const { fault, ...rest } = faults;
      Object.assign(world, rest);
      if (fault) world.fault = (call) => fault(call, world);
      if (key === "visible") world.fault = ({ name: op, path, device }) => { if (op === "set" && device === "laptop" && /app\/control\/r\d~/.test(path) && world.begun) seen.laptop.add(path.split("/").pop()); if (op === "set" && path.includes("sig-A6-1-made")) world.begun = true; };
      const { of, ends } = await world.automatic({ ids: [id, "A1"] });
      is(of[id], "Fail", key);
      assert.ok(ends.every((end) => end.startsWith("Stopped after a failed check")), ends.join(" | "));
      is(of.A1, "Not Tested", "not run"); // nothing runs after a failure
    });
  }
});

describe("a person or a device that does not do its part is no Pass, and no Fail", { concurrency: 4 }, () => {
  const run = async (id, device, options, setUp = () => {}) => {
    const world = createWorld();
    await world.automatic({ ids: ["A1"] });
    const helper = await world.helping();
    await setUp(world);
    await world.guided(device, id, options);
    await wait(1200);
    helper.close();
    return (await world.results()).of[id];
  };
  test("H1: the page was only reloaded", async () => is(await run("H1", "iphone", { answers: { "How did you leave": 1 } }), "Not Tested", "compact-closed"));
  test("H3: the app was left in another way", async () => is(await run("H3", "iphone", { answers: { "How did you leave": 1 } }), "Not Tested", "closed"));
  test("H3: the person cannot say what the page said", async () => is(await run("H3", "iphone", { answers: { "Before you closed": 1 } }), "Not Tested", "offline"));
  test("H3: Restore was accepted", async () => is(await run("H3", "iphone", { answers: { "Did the app offer": 2 } }), "Not Tested", "no-restore"));
  test("H6: only one hour", async () => is(await run("H6", "iphone", { hours: 1 }), "Not Tested", "long-break"));
  test("H2: the marker never arrives", async () => is(await run("H2", "iphone", {}, (world) => {
    world.loses = ({ path, data, device }) => device === "iphone" && inside(path, "h2-1/app/control/") && !!data.purged;
  }), "Not Tested", "arrived"));
  test("H4: the device did not sleep, the person stops", async () => {
    const world = createWorld();
    await world.automatic({ ids: ["A1"] });
    const page = world.open("laptop", { obeys: () => false });
    await page.harness.preflight();
    const end = page.harness.guided("H4", judge);
    while (!page.said.some((text) => text.startsWith("Put the laptop"))) await wait(20);
    page.harness.stop();
    await end;
    is((await world.results()).of.H4, "Not Tested", "Stopped by you");
  });
  test("the other device is not there", async () => {
    const world = createWorld();
    const page = world.open("laptop");
    await page.harness.preflight();
    const end = await page.harness.automatic(judge, { ids: ["A2"] }).catch((error) => error.message);
    page.close();
    assert.match(end, /^Stopped: /);
    is((await world.results()).of.A2, "Not Tested", "The other device did not get to");
  });
  test("a dropped connection is no failure", async () => {
    const world = createWorld();
    world.fault = ({ name, path, device }) => { if (device === "iphone" && name === "query" && inside(path, "a5-1/app/content")) throw world.platform.fail("unavailable"); };
    is((await world.automatic({ ids: ["A5"] })).of.A5, "Not Tested", "connection failed");
  });
});

describe("work kept in the browser", { concurrency: 2 }, () => {
  for (const delivers of [false, true]) {
    test(`the browser loses it, offline saves ${delivers ? "arrive as far as they were sent" : "do not arrive"}`, async () => {
      const world = createWorld({ delivers });
      await world.automatic({ ids: ["A1"] });
      const page = world.open("iphone");
      await page.harness.preflight();
      page.harness.guided("H3", judge).catch(() => {});
      await page.closing;
      page.close();
      world.devices.iphone.kept.clear();
      world.connect("iphone", true);
      await wait(30);
      await world.guided("iphone", "H3");
      const { of, records } = await world.results();
      is(of.H3, "Fail", "local-copy");
      is(of.H3, "Fail", "recovered");
      // Four saves are sent at once; the fifth never left the device.
      assert.match(records.find((one) => one.key === "recovered").detail, delivers ? /c1 had arrived anyway.*c5 lost/ : /c1 lost.*c5 lost/);
    });
  }
});

// Run 1 on the platform, build 0ab538f36f51: A4 failed on the slower iPhone only, in rounds
// 1 and 2, with every answer there. The laptop had begun the next round meanwhile.
describe("devices of unequal speed", { concurrency: 4 }, () => {
  const load = (source) => {
    const made = new Module(path.join(__dirname, "scenarios.js"));
    Object.assign(made, { filename: made.id, paths: module.paths });
    made._compile(source, made.id);
    return made.exports.createHarness;
  };
  const run = async (create, faults = () => ({})) => {
    const slow = (device) => (device === "iphone" ? 30 : 3);
    const world = createWorld({ speed: 10, latency: slow, answerDelay: slow, ...(create ? { create } : {}) });
    Object.assign(world, faults(world));
    const { of, records } = await world.automatic({ ids: ["A4"] });
    const failed = records.filter((one) => one.type === "check" && one.state === "no").map((one) => `${one.device} ${one.key} ${one.detail.slice(0, 7)}`);
    return { A4: of.A4, records, failed };
  };
  const source = fs.readFileSync(path.join(__dirname, "scenarios.js"), "utf8").replaceAll("\r\n", "\n");
  const LATE = ["iphone nothing-lost round 1", "iphone nothing-lost round 2"];

  test("the harness of run 1 fails as it did there", async () => {
    const original = execFileSync("git", ["show", "a3ed4de98acad1d1161ca79c99417ca0cef761f4:feasibility/maintenance-harness/scenarios.js"], { cwd: __dirname, encoding: "utf8", maxBuffer: 1 << 24 });
    // Its A4 made no "visible" check, so only the failures count here.
    const { failed, records } = await run(load(original));
    assert.deepEqual(failed, LATE);
    assert.deepEqual(records.filter((one) => one.key === "nothing-lost" && one.device === "iphone").map((one) => one.detail), ["round 1: 6 of 6 answers", "round 2: 12 of 12 answers", "round 3: 20 of 20 answers"]);
  });
  test("without the wait after the last look it still fails, and the records say why", async () => {
    const WAIT = "          await T.meet(`checked-${round}`);\n";
    assert.equal(source.split(WAIT).length, 2);
    const { failed, records } = await run(load(source.replace(WAIT, "")));
    assert.deepEqual(failed, LATE);
    const looks = Object.fromEntries(records.filter((one) => one.type === "look" && one.device === "iphone").map((one) => [one.moment, one]));
    assert.deepEqual([looks["before-1"].session.id, looks["after-1"].session.id], ["s1", "s2"], "the next session had begun");
    const { data } = records.find((one) => one.name === "A4-1-ready-2" && one.device === "laptop");
    assert.ok(looks["after-1"].reads.some((read) => read.ids.some((id) => data.wrote.includes(`${read.kind}/${id}`))), "and its document is among those read");
  });
  test("with the wait it passes, and every look is recorded", async () => {
    const { A4, failed, records } = await run();
    is(A4, "Pass");
    assert.deepEqual(failed, []);
    const looks = records.filter((one) => one.type === "look");
    assert.equal(looks.length, 12);
    for (const one of looks) assert.ok(one.print && one.cards === 8 && one.session.id && one.reads.length === 3 && one.reads.every((read) => read.from <= read.to), one.moment);
    assert.match(records.find((one) => one.key === "nothing-lost").detail, /^round 1: 6 of 6 answers; before \w+, 8 cards, session s1 .* answered; after \w+, 8 cards, session s1/);
  });
  test("a confirmed document that a later read lacks is named, and is told apart", async () => {
    // The laptop's answer to c3 is late in one single list: the iPhone's first after both were ready.
    let hidden = null;
    let missed = 0;
    const { A4, failed, records } = await run(null, (world) => ({
      loses: ({ path: at, data, device }) => { if (device === "laptop" && at.includes("/mh-1-a4-1/app/progress/") && data.sessions?.s1?.answers?.c3) hidden ||= at.split("/").pop(); return false; },
      misses: ({ path: at, device }, id) => device === "iphone" && id === hidden && at.endsWith("/mh-1-a4-1/app/progress")
        && world.platform.docs.has(`${BASE}/mh-evidence/1/sig-A4-1-ready-1-iphone`) && missed++ < 1,
    }));
    is(A4, "Fail", "visible");
    assert.equal(failed[0], "iphone visible round 1");
    assert.ok(records.find((one) => one.key === "visible" && one.state === "no").detail.includes(hidden));
  });

  // What is no late read must not look like one.
  const harmless = async (setUp) => {
    const world = createWorld();
    setUp(world);
    const { of, records } = await world.automatic({ ids: ["A4"] });
    assert.deepEqual(records.filter((one) => one.type === "check" && one.sort === "need" && one.state === "no").map((one) => `${one.device} ${one.key} ${one.detail}`), []);
    return { A4: of.A4, records, world };
  };
  test("device clocks that are hours apart change nothing", async () => {
    const { A4 } = await harmless((world) => { world.devices.iphone.clock = -20 * 60000; world.devices.laptop.clock = 3 * 3600000; });
    is(A4, "Pass");
  });
  for (const [step, name] of [["ready", "query"], ["looked", "set"]]) {
    test(`a device that stands still after “${step}” is Not Tested, and the other removes nothing`, async () => {
      let held = false;
      const removed = { laptop: 0, iphone: 0 };
      const { A4 } = await harmless((made) => { made.fault = async (call) => {
        if (call.name === "delete") removed[call.device] += 1;
        const where = step === "ready" ? "/mh-1-a4-1/app/" : "/mh-1-a4-1/app/progress/";
        if (held || call.device !== "iphone" || call.name !== name || !call.path.includes(where) || !made.platform.docs.has(`${BASE}/mh-evidence/1/sig-A4-1-${step}-1-iphone`)) return;
        held = true;
        await wait(5000); // the other one waits 3
      }; });
      assert.ok(held);
      is(A4, "Not Tested", "laptop: ");
      assert.equal(removed.laptop, 0);
      if (step === "ready") assert.equal(removed.iphone, 0); // after “looked” it may: both have looked
    });
  }
  test("a save the platform has not answered yet is not called confirmed", async () => {
    let stalled = 0;
    const { A4, records } = await harmless((world) => { world.fault = async ({ name, path: at }) => { if (name === "set" && at.includes("/mh-1-a4-1/app/control/~")) { stalled += 1; await wait(2500); } }; });
    assert.ok(stalled > 0);
    is(A4, "Pass");
    assert.ok(records.filter((one) => /^A4-1-ready-/.test(one.name)).every((one) => one.data.wrote.length >= 3));
  });
});

describe("running order", { concurrency: 3 }, () => {
  test("nothing runs before both the safety test and a check of the storage", async () => {
    const world = createWorld();
    const page = world.open("iphone");
    await page.harness.preflight();
    await assert.rejects(page.harness.guided("H1", judge), /safety test A1/);
    page.close();
  });
  test("an interrupted test is not continued halfway but needs a new attempt, which does not hide a failure", async () => {
    const world = createWorld();
    await world.automatic({ ids: ["A1"] });
    const first = world.open("laptop", { obeys: () => false });
    await first.harness.preflight();
    first.harness.guided("H5", judge).catch(() => {});
    while (!first.said.some((text) => text.startsWith("Turn automatic time off"))) await wait(20);
    first.close();
    await world.guided("laptop", "H5");
    is((await world.results()).of.H5, "Not Tested", "Interrupted");
    const page = world.open("laptop");
    await page.harness.preflight();
    await assert.rejects(page.harness.guided("H5", judge), /new one/);
    assert.equal((await page.harness.plan(["H5"])).attempts.H5, 2);
    page.close();
    await world.guided("laptop", "H5");
    const { of, records } = await world.results();
    is(of.H5, "Pass");
    const spoiled = records.map((one) => (one.test === "H5" && one.attempt === 1 && one.type === "stopped" ? { ...one, type: "check", key: "bounded", sort: "need", state: "no" } : one));
    assert.equal(judge(spoiled, { build: "b1", kind: "simulated" }).find((one) => one.id === "H5").result, "Fail");
  });
  test("an occupied test area is not used", async () => {
    const world = createWorld();
    world.platform.docs.set(`${BASE}/private-test/mh-1-a2-1/app/content/d9~x`, "{}");
    is((await world.automatic({ ids: ["A2"] })).of.A2, "Fail", "not empty");
    assert.equal([...world.platform.docs.keys()].filter((path) => path.includes("/private-test/")).length, 1);
  });
  test("the laptop's page may be opened again while it helps", async () => {
    const world = createWorld();
    await world.automatic({ ids: ["A1"] });
    const first = await world.helping();
    await wait(1000);
    first.close();
    let helper = await world.helping();
    // Closed whenever the iPhone waits for its person.
    const again = setInterval(async () => { if (helper.close) { const old = helper; helper = {}; old.close(); helper = await world.helping(); } }, 700);
    assert.match(await world.guided("iphone", "H1"), /has ended/);
    clearInterval(again);
    await wait(500);
    assert.match(await world.guided("iphone", "H2"), /has ended/);
    await wait(1200);
    helper.close();
    const { of } = await world.results();
    is(of.H1, "Pass");
    is(of.H2, "Pass");
  });
  for (const path of ["app/content/d1~x", "app/progress/d1~x", "app/control/~x", "stage-c-td03/clocks/laptop", "private-test/pv10-1/app/live/x"]) {
    test(`an Artifact that holds ${path.split("/").slice(0, 2).join("/")} is refused, and nothing is written`, async () => {
      const world = createWorld();
      world.platform.docs.set(`${BASE}/${path}`, "{}");
      const page = world.open("laptop");
      await assert.rejects(page.harness.preflight(), /already holds other data/);
      assert.equal(world.platform.docs.size, 1);
      assert.ok(world.platform.calls.every((call) => !/^(set|delete)/.test(call)));
    });
  }
});

/* ---------- the parts ---------- */

describe("the guard", () => {
  const AREA = "mh-1-a2-1";
  const setUp = async (options = {}) => {
    const platform = createPlatform();
    const guard = createGuard({ claude: platform.page(UID).claude, area: AREA, ...options });
    return { platform, guard, db: await guard.claude.use("db") };
  };
  const refused = async (call) => { await assert.rejects(async () => call(), { code: "invalid_argument" }); };

  test("only the exact form of a test area can be opened", () => {
    for (const area of ["", "pv10-1", "app", "mh-0-a1-1", "mh-1-a1-0", "mh-1-a1-1-x", "mh-1-a1-1/..", "MH-1-a1-1", null]) assert.throws(() => createGuard({ claude: {}, area }), TypeError, String(area));
  });
  test("no request about anything else reaches the platform", async () => {
    const { platform, guard, db } = await setUp();
    const at = `${BASE}/private-test/${AREA}/app`;
    const paths = [`${BASE}/app/content/x`, `${BASE}/mh-evidence/1/x`, `${BASE}/private-test/mh-1-a2-11/app/content/x`, `${BASE}/private-test/${AREA}-l/app/content/x`, `data/users/x/private-test/${AREA}/app/content/x`,
      `${at}/content/../control/x`, `${at}/content/x/y/z`, `${at}/other/x`, `${at}/content/`, `/${at}/content/x`, "", undefined];
    for (const path of paths) {
      await refused(() => db.doc(path));
      await refused(() => db.collection(path));
    }
    await refused(() => db.doc(`${at}/content`));
    await refused(() => db.collection(`${at}/content/x`));
    assert.deepEqual(platform.calls, []);
    assert.equal(guard.stats.refused.length, paths.length * 2 + 2);
    assert.equal(await guard.claude.use("assets"), null);
    assert.deepEqual(Object.keys(db).sort(), ["collection", "doc"]);
    assert.deepEqual(Object.keys(db.doc(`${at}/content/x`)).sort(), ["delete", "get", "set"], "no update, no lease");
  });
  test("writes, bytes and removals are limited", async () => {
    const { platform, db } = await setUp({ budget: newBudget({ writes: 3, bytes: 60, deletes: 1 }) });
    const doc = db.doc(`${BASE}/private-test/${AREA}/app/content/x`);
    await doc.set({ k: "1" });
    await refused(() => doc.set({ k: "x".repeat(100) }));
    await doc.set({ k: "2" });
    await doc.set({ k: "3" });
    await refused(() => doc.set({ k: "4" }));
    await doc.delete();
    await refused(() => doc.delete());
    assert.equal(platform.calls.length, 4);
  });
  test("it counts attempts, and a hook can hold a request or its answer", async () => {
    const seen = [];
    const { guard, db } = await setUp({ hooks: { before: async (one) => { seen.push(`before ${one.op} ${one.attempt || ""}`); }, after: async (one) => { seen.push(`after ${one.op}`); } } });
    const doc = db.doc(`${BASE}/private-test/${AREA}/app/control/x`);
    await doc.set({ k: "1" });
    await doc.set({ k: "1" });
    await doc.delete();
    assert.deepEqual(seen, ["before set 1", "after set", "before set 2", "after set", "before delete ", "after delete"]);
    assert.equal(guard.stats.sets.get("control/x"), 2);
    assert.deepEqual(guard.stats.deleted, ["control/x"]);
  });
});

describe("the evidence", () => {
  const setUp = async (before) => {
    const platform = createPlatform();
    const db = await platform.page(UID, { before }).claude.use("db");
    const make = (more = {}) => createEvidence({ db, uid: UID, run: "1", device: "laptop", load: "abc123", build: "b1", kind: "simulated", pause: () => wait(1), ...more });
    return { platform, make };
  };
  test("a record is repeated until it was read back, once", async () => {
    let failures = 4;
    const { platform, make } = await setUp(() => { if (failures-- > 0) throw Object.assign(new Error("x"), { code: "unavailable" }); });
    const evidence = make();
    const saving = evidence.add("note", { text: `seen by ${UID}` });
    assert.equal(evidence.unsaved(), 1);
    await saving;
    assert.equal(evidence.unsaved(), 0);
    assert.equal(platform.calls.filter((call) => call.startsWith("set")).length, 1);
    const [record] = await evidence.all();
    assert.deepEqual([record.text, record.kind, record.number, record.synthetic], ["seen by <user>", "simulated", 1, true]);
  });
  test("a record that was confirmed but not stored is sent again", async () => {
    const platform = createPlatform();
    const db = await platform.page(UID).claude.use("db");
    let lost = 0;
    const forgetful = { ...db, doc: (path) => ({ ...db.doc(path), set: async (data) => (lost++ ? db.doc(path).set(data) : undefined) }) };
    const evidence = createEvidence({ db: forgetful, uid: UID, run: "1", device: "laptop", load: "abc123", build: "b1", kind: "simulated", pause: () => wait(1) });
    await evidence.add("note", { text: "kept" });
    assert.equal((await evidence.all())[0]?.text, "kept");
    assert.equal(lost, 2);
  });
  test("nothing is written over, and there is no way to remove a record", async () => {
    const { platform, make } = await setUp();
    const evidence = make();
    await evidence.add("note", { text: "first" });
    await evidence.signal("step", { n: 1 });
    const before = [...platform.docs];
    await assert.rejects(make().add("note", { text: "second" }), /not replaced/);
    await assert.rejects(evidence.signal("step", { n: 2 }), /not replaced/);
    assert.deepEqual([...platform.docs], before);
    assert.ok(platform.calls.every((call) => !call.startsWith("delete")));
    assert.ok(!Object.keys(evidence).some((name) => /delete|remove|clear/.test(name)));
  });
  test("a refusal by the platform is reported, not swallowed", async () => {
    const { make } = await setUp(({ name }) => { if (name === "set") throw Object.assign(new Error("x"), { code: "quota_exceeded" }); });
    await assert.rejects(make().add("note"), { code: "quota_exceeded" });
  });
  test("more records than one page, and a missing one shows", async () => {
    const { platform, make } = await setUp();
    const evidence = make();
    for (let i = 0; i < 230; i++) evidence.add("note", { i });
    await evidence.settled();
    assert.equal((await evidence.all()).length, 230);
    platform.docs.delete(`${BASE}/mh-evidence/1/laptop-abc123-0007`);
    assert.deepEqual(gaps(await evidence.all()), [{ load: "laptop-abc123", number: 7 }]);
  });
});

describe("the results", () => {
  const as = { build: "b1", kind: "simulated" };
  // The least evidence that is a Pass for one test.
  const whole = (one, attempt = 1) => ["laptop", "iphone"].flatMap((device) => [...(one.needs[device] || []).map((key) => [key, "need"]), ...(one.if?.[device] || []).map((key) => [key, "condition"])]
    .map(([key, sort], i) => ({ ...as, type: "check", device, load: `l${attempt}`, number: i + 1, test: one.id, attempt, key, sort, state: "yes", detail: "" })));
  const of = (records, id, more = {}) => judge(records, { ...as, ...more }).find((one) => one.id === id);

  test("no evidence is Not Tested, with the reason", () => assert.ok(judge([], as).every((one) => one.result === "Not Tested" && one.why === "not run")));
  test("every single check decides: unmet is Fail, an unmet condition or a missing check is Not Tested", () => {
    for (const one of TESTS) {
      const records = whole(one);
      assert.equal(of(records, one.id).result, "Pass", one.id);
      records.forEach((record, i) => {
        const name = `${one.id} ${record.device} ${record.key}`;
        assert.equal(of(records.with(i, { ...record, state: "no" }), one.id).result, record.sort === "need" ? "Fail" : "Not Tested", name);
        // The numbers are closed up, so only the missing check can be the reason.
        const less = records.toSpliced(i, 1).map((other) => ({ ...other, number: undefined }));
        assert.equal(of(less, one.id).result, "Not Tested", name);
      });
    }
  });
  test("lost records, another build and another kind of evidence are never a Pass", () => {
    const [one] = TESTS;
    const records = whole(one);
    assert.match(of(records.map((record) => ({ ...record, number: record.number + 1 })), one.id).why, /evidence is missing/);
    assert.equal(of(records, one.id, { build: "b2" }).result, "Not Tested");
    assert.equal(of(records, one.id, { kind: "platform" }).result, "Not Tested", "simulated evidence never counts as real");
    assert.equal(label(of(records, one.id)), "Pass (simulated)");
    assert.equal(label(of(records.map((record) => ({ ...record, kind: "platform" })), one.id, { kind: "platform" })), "Pass");
  });
  test("a later attempt decides, unless an earlier one failed", () => {
    const [, one] = TESTS;
    const bad = (sort) => whole(one).map((record) => (record.sort === sort ? { ...record, state: "no" } : record));
    assert.equal(of([...bad("condition"), ...whole(one, 2)], one.id).result, "Pass");
    assert.equal(of([...bad("need"), ...whole(one, 2)], one.id).result, "Fail");
  });
  test("what the page cannot show is listed with a reason", () => assert.ok(OUTSIDE.length > 5 && OUTSIDE.every((one) => one.id && one.why)));
});
