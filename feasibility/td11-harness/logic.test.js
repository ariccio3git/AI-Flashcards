// The diagnosis on a pretended platform: does it tell the possible causes of TD-11 apart?
// SIMULATED. Passing says nothing about the real platform or about TD-11 itself.
//   node --test "feasibility/td11-harness/*.test.js"    (not part of npm test)
"use strict";
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createWorld, UID, openPrivateTest } = require("./simulate.js");
const { toCode, fromCode, createDiagnosis } = require("./diagnosis.js");
const { look, answersIn, COPY } = require("./browser.js");

const closed = (how) => how !== "reload";
const accept = { restore: "accepted" };
const causeOf = async (id, faults, options) => {
  const world = createWorld(faults);
  await world.run(id, options);
  const { of, text } = await world.results();
  return { ...of[id], text, world };
};

describe("causes in the browser", () => {
  test("everything kept: all five tests pass and TD-11 is not reproduced", async () => {
    const world = createWorld();
    for (const [id, options] of [["L1"], ["L2"], ["L3"], ["L4", accept], ["L5", { ...accept, hours: 9 }]]) await world.run(id, options);
    const { tests, text, records } = await world.results();
    assert.deepEqual(tests.map((one) => [one.id, one.result, one.cause]), ["L1", "L2", "L3", "L4", "L5"].map((id) => [id, "Pass", "kept"]));
    assert.match(text, /not reproduced/);
    assert.match(text, /TD-11 stays open/);
    // Declined: the answers came from the app's copy. Accepted: 4 through the platform,
    // the 5th was never handed over, because the app sends 4 at once.
    const { L2, L3, L4 } = Object.fromEntries(tests.map((one) => [one.id, one.attempts[0]]));
    assert.deepEqual([L2, L3, L4].map((one) => [one.armed.handed, one.byPlatform.length, one.byCopy.length]), [[0, 0, 5], [4, 0, 5], [4, 4, 1]]);
    assert.ok(!JSON.stringify(records).includes(UID), "no user id in the evidence");
    assert.ok(records.every((one) => one.synthetic === true && one.kind === "simulated"));
  });
  test("a force-close empties the browser: found online, with the copies proven", async () => {
    const world = createWorld({ leaving: (how, stores) => { if (closed(how)) Object.values(stores).forEach((one) => one.clear()); } });
    await world.run("L1");
    await world.run("L2");
    await world.run("L4", accept);
    const { of, text } = await world.results();
    assert.deepEqual([of.L1.result, of.L2.result, of.L2.cause, of.L4.result], ["Pass", "Fail", "all browser storage", "Fail"]);
    assert.equal(of.L2.attempts[0].armed.kept, 5);
    assert.match(text, /lost by a force-close, without any offline work\. A reload keeps them/);
    assert.match(of.L4.why, /^4 of 5 came back: 4 through the platform, 0 from the app's copy/);
  });
  test("storage does not even outlive a reload", async () => {
    const found = await causeOf("L1", { leaving: (how, stores) => { stores.local.clear(); stores.indexedDb.clear(); } });
    assert.deepEqual([found.result, found.cause], ["Fail", "all browser storage"]);
    assert.match(found.text, /do not even outlive a reload/);
  });
  test("a new origin at each opening", async () => {
    const found = await causeOf("L2", { leaving: (how, stores, world) => { Object.values(stores).forEach((one) => one.clear()); world.origin = "o2"; } });
    assert.equal(found.cause, "new origin");
  });
  test("only localStorage is emptied", async () => assert.equal((await causeOf("L2", { leaving: (how, stores) => stores.local.clear() })).cause, "only localStorage"));
  test("lost only offline: the force-close itself is ruled out", async () => {
    const world = createWorld({ leaving: (how, stores) => { if (how === "offline") Object.values(stores).forEach((one) => one.clear()); } });
    await world.run("L2");
    await world.run("L3");
    assert.match((await world.results()).text, /lost in L3\. A force-close online keeps them/);
  });
  test("the browser refuses to store", async () => {
    const wrap = (storage) => ({ get length() { return storage.length; }, key: storage.key, getItem: storage.getItem, removeItem: storage.removeItem, setItem() { throw Object.assign(new Error("full"), { name: "QuotaExceededError" }); } });
    for (const id of ["L2", "L3"]) assert.equal((await causeOf(id, { wrap })).cause, "refused", id);
  });
});

describe("causes in the app or the platform", () => {
  test("the app makes no copies: not blamed on the browser", async () => {
    for (const id of ["L2", "L3"]) {
      const found = await causeOf(id, { app: (options) => openPrivateTest({ ...options, storage: null }) });
      assert.deepEqual([found.result, found.cause], ["Fail", "not made"], id);
      assert.match(found.text, /points to the application code/);
    }
  });
  test("the copies go, the page's own mark stays", async () => {
    const leaving = (how, { local }) => { for (const key of [...local.keys()]) if (key.startsWith(COPY)) local.delete(key); };
    assert.equal((await causeOf("L2", { leaving })).cause, "only the copies");
  });
  test("the copies are there and the app does not use them", async () => {
    let opened = 0;
    const app = (options) => openPrivateTest(++opened > 1 ? { ...options, storage: null } : options);
    assert.equal((await causeOf("L2", { app })).cause, "not used by the app");
  });
  test("a platform that calls an offline save confirmed makes the app drop its copy", async () => {
    const found = await causeOf("L3", { offline: "confirms" });
    assert.deepEqual([found.result, found.cause], ["Fail", "confirmed too early"]);
  });
  test("a platform that refuses offline saves: all five are tried, the copies bring them back", async () => {
    const found = await causeOf("L3", { offline: "refuses" });
    assert.deepEqual([found.result, found.attempts[0].armed.handed, found.byPlatform.length], ["Pass", 5, 0]);
  });
});

describe("what does not count, and safety", () => {
  test("a test that did not take place is Not Tested, with the reason", async () => {
    for (const [id, options, why] of [
      ["L2", { left: "In another" }, /left in another way/], ["L3", accept, /Restore was accepted/], ["L4", {}, /Restore was declined/],
      ["L4", { restore: "none" }, /not offered/], ["L5", { ...accept, hours: 2 }, /only 2 hours/], ["L3", { code: "" }, /no valid code/], ["L3", { code: "5554070-000" }, /no valid code/],
    ]) {
      const found = await causeOf(id, {}, options);
      assert.equal(found.result, "Not Tested", `${id} ${JSON.stringify(options)}`);
      assert.match(found.why, why);
      assert.match(found.text, /No finding yet/);
    }
  });
  test("a repeat uses a new area and never hides a Fail", async () => {
    let lose = true;
    const world = createWorld({ leaving: (how, stores) => { if (lose) stores.local.clear(); } });
    await world.run("L2");
    lose = false;
    await world.run("L2");
    const { of } = await world.results();
    assert.deepEqual([of.L2.result, of.L2.attempts.map((one) => one.result)], ["Fail", ["Fail", "Pass"]]);
  });
  test("one test at a time, and never finished in the page that began it", async () => {
    const world = createWorld();
    const page = world.open({});
    await page.diagnosis.preflight();
    await Promise.race([page.left, page.diagnosis.test("L2")]);
    assert.match(await page.diagnosis.test("L2"), /has begun in this page/);
    assert.match(await page.diagnosis.test("L3"), /L2 is not finished/);
  });
  test("places keep separate records, and any device reads all of them", async () => {
    const world = createWorld();
    await world.run("L2");
    await world.run("L2", { place: "laptop" });
    const { all } = await world.results();
    assert.deepEqual(all.map((one) => [one.place, one.tests[1].attempts.length]), [["app", 1], ["laptop", 1]]);
    assert.match(all[1].tests[1].why, /Answers read by this device: 5 \(recorded there: 5\)/);
    assert.doesNotMatch(all[0].tests[1].why, /read by this device/);
  });
  test("the evidence outlives the loss of all browser storage", async () => {
    const world = createWorld({ leaving: (how, stores) => Object.values(stores).forEach((one) => one.clear()) });
    await world.run("L2");
    Object.values(world.stores).forEach((one) => one.clear());
    const { of } = await world.results("app");
    assert.deepEqual([of.L2.attempts[0].armed.made, of.L2.attempts[0].reopened.atLoad.length], [5, 0]);
  });
  test("nothing is written outside the test areas and the evidence, and nothing is removed", async () => {
    const world = createWorld();
    await world.run("L3");
    for (const path of world.platform.docs.keys()) assert.match(path, /^data\/users\/u_SECRETID\/(mh-evidence\/1|private-test\/mh-1-l3-1\/app\/(control|content|progress))\/[^/]+$/);
    assert.ok(!world.platform.calls.some((call) => call.startsWith("delete")));
  });
  test("an Artifact with other data, or with another build's records, is refused", async () => {
    for (const path of ["app/content/d1~x", "stage-c-td03/clocks/x", "mh-evidence/2/x"]) {
      const world = createWorld();
      world.platform.docs.set(`data/users/${UID}/${path}`, JSON.stringify({ k: "x", build: "other" }));
      await assert.rejects(world.open({}).diagnosis.preflight(), /already holds other data/);
      assert.ok(!world.platform.calls.some((call) => call.startsWith("set")), "nothing written");
    }
  });
  test("a code holds what was seen; one wrong digit is noticed", () => {
    const seen = { answers: 5, made: 5, kept: 4, handed: 4, confirmed: 0, marks: { local: true, session: false, indexedDb: true }, refused: false, removed: true };
    const code = toCode("mh-1-l3-1", "abc123", seen);
    assert.deepEqual(fromCode("mh-1-l3-1", "abc123", ` ${code.replace("-", " ")}`), { ...seen, by: "code" });
    let missed = 0;
    for (let i = 0; i < 7; i++) for (let d = 0; d < 10; d++) if (String(d) !== code[i] && fromCode("mh-1-l3-1", "abc123", code.slice(0, i) + d + code.slice(i + 1))) missed += 1;
    assert.ok(missed <= 1, `${missed} of 63 wrong digits not noticed`);
    assert.equal(fromCode("mh-1-l3-2", "abc123", code), null, "a code belongs to one attempt");
  });
  test("unreadable storage is told apart from empty storage", () => {
    assert.equal(look(() => { throw Object.assign(new Error("no"), { name: "SecurityError" }); }).error, "SecurityError");
    assert.equal(look(() => null).state, "none");
    assert.deepEqual(answersIn({ copies: [[`${COPY}me.a`, "{"], [`${COPY}other.b`, '{"doc":{"sessions":{"s1":{"answers":{"c1":1}}}}}']] }, "me"), []);
  });
});
