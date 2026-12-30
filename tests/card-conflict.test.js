// Choosing between the versions of a card that was changed differently on two devices
// (Q-51, IE-14): what is kept until then, and what a choice does to wrong answers, learning
// progress, history and other devices. Storage and devices are simulated. The screen:
// app.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { WRONG, card, pair, world, confirmed, sync, fresh, cardOf, start, rate, totals, visible, neverOverwritten } = require("./support/world.js");
const { exported, added, plain } = require("./support/imports.js");
const { versionsOf } = require("../src/ui/model.js");

test.afterEach(neverOverwritten);

const pick = (ws, what) => cardOf(ws).conflict.choices.find((choice) => (what === "deleted" ? choice.deleted : choice.back === what));
const choose = (ws, what) => ws.resolveCard("d1", "c1", pick(ws, what).id);
const OTHERS = ["Metz", "Tours", "Brest"];
// Both devices change c1 before they hear of each other.
async function apart(a, b, first, second) {
  for (const device of [a, b]) device.link.hold();
  const results = [...first(a.ws), ...second(b.ws)];
  for (const device of [a, b]) device.link.release();
  for (const result of results) await confirmed(result);
  await sync(a, b);
}
const edit = (ws, back, kind = "cosmetic", more = {}) => ws.editCard("d1", "c1", { back, ...more }, kind);

test("Q-51 until the user decides, every version stays: over a reload, compaction, an export, and with nothing written", async () => {
  const env = await pair();
  const { a, b, server } = env;
  await apart(a, b, (ws) => [edit(ws, "Rome")], (ws) => [edit(ws, "Oslo")]);
  const before = plain(cardOf(a.ws).conflict);
  assert.deepEqual(before.choices.map((choice) => choice.back).sort(), ["Oslo", "Rome"]);
  const writes = server.writes.length;
  await sync(a, b);
  assert.equal(server.writes.length, writes, "waiting writes nothing");
  // The rest of the deck is studied meanwhile, also on the other device.
  await start(b, "s1");
  assert.deepEqual(b.ws.session("s1").cards.map((item) => item.cardId), ["c2", "c3"]);
  await rate(b, "s1", "c2");
  const upkeep = await env.device({ maintenance: { compaction: true }, capacity: { warn: 0 } });
  assert.equal((await upkeep.ws.compact({ groups: 9 })).ok, true);
  const text = await exported(await fresh(env));
  const elsewhere = await world(500).device();
  await added(elsewhere.ws, text);
  for (const ws of [await fresh(env), elsewhere.ws]) assert.deepEqual(plain(cardOf(ws).conflict), before);
  await confirmed(choose(elsewhere.ws, "Oslo"));
  assert.deepEqual([cardOf(elsewhere.ws).back, cardOf(elsewhere.ws).conflict], ["Oslo", null]);
});

test("Q-51 small corrections on both sides: either version keeps the progress; history stays; the card can be studied again", async () => {
  for (const kept of ["Rome", "Oslo"]) {
    const env = await pair();
    const { a, b } = env;
    await start(a, "s1");
    await rate(a, "s1", "c1");
    await b.ws.sync();
    const { state } = cardOf(a.ws);
    await apart(a, b, (ws) => [edit(ws, "Rome")], (ws) => [edit(ws, "Oslo")]);
    assert.ok(cardOf(a.ws).conflict.choices.every((choice) => !choice.startsAgain));
    await confirmed(choose(b.ws, kept));
    await sync(a);
    for (const ws of [a.ws, b.ws, await fresh(env)]) {
      const now = cardOf(ws);
      assert.deepEqual([now.back, now.conflict, now.state], [kept, null, state]);
      assert.equal(totals(ws).answered, 1);
    }
    assert.deepEqual(visible(a.ws), visible(b.ws));
    await start(a, "s2", "classic", { cardIds: ["c1"], endCurrent: true });
    await rate(a, "s2", "c1");
  }
});

// What a device can have done with the card before it hears of the other one. c: a small
// correction, s: a new meaning, x: deleted. Each device studies the card after its edits.
const PATHS = ["c", "s", "sc", "cs", "ss", "x", "sx"];
test("Q-51 progress never moves to a version with another meaning, whatever both devices did before; what can be known is kept", async () => {
  let [kept, renewed] = [0, 0];
  for (const earlier of ["", "s"]) for (const first of PATHS) for (const second of PATHS) for (const side of [0, 1]) {
    const label = `${earlier || "-"}: ${first} and ${second}, side ${side}`;
    if (first.endsWith("x") && second.endsWith("x")) continue; // no conflict
    const env = await pair();
    const devices = [env.a, env.b];
    const studied = []; // { meaning, date }
    const now = [{ meaning: "0", back: "Paris" }, { meaning: "0", back: "Paris" }];
    let day = 5;
    const study = async (i, id) => {
      const date = `2027-03-${String(++day).padStart(2, "0")}`;
      devices[i].clock.date = date;
      assert.equal(devices[i].ws.startSession("d1", { id, mode: "classic", endCurrent: true }).ok, true, label);
      assert.equal(devices[i].ws.recordAssessment(id, "c1", { rating: "good" }).status, "recorded", label);
      studied.push({ meaning: now[i].meaning, date });
    };
    if (earlier) {
      await confirmed(edit(env.a.ws, "Bern", "substantive"));
      for (const one of now) Object.assign(one, { meaning: "e", back: "Bern" });
    }
    await study(0, "s0");
    await env.a.ws.flush();
    await sync(env.b);
    devices.forEach((device) => device.link.hold());
    for (const [i, path] of [first, second].entries()) {
      for (const [n, step] of [...path].entries()) {
        const back = `${i ? "Oslo" : "Rome"} ${n}`;
        const result = step === "x" ? devices[i].ws.deleteCard("d1", "c1") : edit(devices[i].ws, back, step === "s" ? "substantive" : "cosmetic");
        assert.equal(result.ok, true, label);
        now[i] = { meaning: step === "s" ? `${i}${n}` : now[i].meaning, back: step === "x" ? "deleted" : back };
        if (step !== "x") await study(i, `t${i}${n}`);
      }
    }
    devices.forEach((device) => device.link.release());
    for (const { ws } of devices) await ws.flush();
    await sync(...devices);
    const { ws } = env.a;
    const answered = totals(ws).answered;
    const chosen = pick(ws, now[side].back);
    const warned = !!chosen.startsAgain;
    const shownBefore = cardOf(ws).state;
    await confirmed(choose(ws, now[side].back));
    await sync(env.b);
    for (const seen of [ws, env.b.ws, await fresh(env)]) {
      assert.equal(totals(seen).answered, answered, `${label}: history`);
      const found = cardOf(seen);
      if (chosen.deleted) { assert.equal(found, undefined, label); continue; }
      assert.deepEqual([found.back, found.conflict], [now[side].back, null], label);
      const own = studied.filter((one) => one.meaning === now[side].meaning).map((one) => one.date);
      if (found.state) assert.ok(own.includes(found.state.last), `${label}: progress of another meaning`);
      // The screen says so beforehand, and only then.
      assert.equal(warned, !!shownBefore && !found.state, `${label}: said before`);
    }
    if (chosen.deleted) continue;
    const state = cardOf(ws).state;
    if (state) kept += 1; else renewed += 1;
    // Certain: the card never had another meaning, or this version is the change of meaning itself.
    if (!earlier && [first, second].every((path) => !path.includes("s"))) assert.ok(state, label);
    if ([first, second][side] === "s" && !/s/.test([first, second][1 - side])) assert.ok(state, label);
  }
  assert.ok(kept > 10 && renewed > 10, `${kept} kept, ${renewed} renewed`);
});

test("Q-51 progress that arrives after the choice does not move to the chosen version either", async () => {
  const env = await pair();
  const { a, b } = env;
  await confirmed(edit(b.ws, "Oslo", "substantive"));
  b.link.offline();
  b.ws.startSession("d1", { id: "s1", mode: "classic" });
  b.ws.recordAssessment("s1", "c1", { rating: "easy" });
  await confirmed(edit(a.ws, "Rome"));
  await sync(a);
  assert.equal(pick(a.ws, "Rome").startsAgain, undefined, "no progress is known here yet");
  await confirmed(choose(a.ws, "Rome"));
  b.link.online();
  await b.ws.flush();
  await b.wait();
  await b.ws.flush();
  await sync(a, b);
  for (const { ws } of [a, b]) assert.deepEqual([cardOf(ws).back, cardOf(ws).state, totals(ws).answered], ["Rome", null, 1]);
});

test("Q-51 the wrong answers of the chosen version come with it, and never those of another", async () => {
  for (const [kept, list] of [["Rome", OTHERS], ["Oslo", undefined]]) {
    const { a, b } = await pair();
    await apart(a, b, (ws) => [edit(ws, "Rome", "cosmetic", { distractors: OTHERS, distractorsReviewed: true })], (ws) => [edit(ws, "Oslo")]);
    await confirmed(choose(a.ws, kept));
    await sync(b);
    for (const { ws } of [a, b]) assert.deepEqual(plain(cardOf(ws).distractors ?? null), list ?? null);
  }
});

test("Q-51 devices that agree on the text but not on its wrong answers: each is a version of its own, settled in one step", async () => {
  const env = await pair();
  const c = await env.device();
  const { a, b } = env;
  for (const device of [a, b, c]) device.link.hold();
  const work = [
    edit(a.ws, "Rome", "cosmetic", { distractors: OTHERS, distractorsReviewed: true }),
    edit(b.ws, "Rome", "cosmetic", { distractors: WRONG, distractorsReviewed: true }),
    edit(c.ws, "Oslo"),
  ];
  for (const device of [a, b, c]) device.link.release();
  for (const result of work) await confirmed(result);
  await sync(a, b, c);
  const { choices } = cardOf(c.ws).conflict;
  assert.deepEqual(plain(choices.map(({ back, distractors }) => [back, distractors])).sort(), [["Oslo", null], ["Rome", WRONG], ["Rome", OTHERS]].sort());
  assert.equal(new Set(choices.map((choice) => choice.id)).size, 3);
  const wanted = choices.find(({ distractors }) => distractors?.[0] === OTHERS[0]);
  await confirmed(c.ws.resolveCard("d1", "c1", wanted.id));
  await sync(a, b);
  for (const ws of [a.ws, b.ws, c.ws, await fresh(env)]) {
    const { back, conflict, distractors } = cardOf(ws);
    assert.deepEqual([back, conflict, plain(distractors)], ["Rome", null, OTHERS]);
  }
});

test("Q-51 the same question and answer with different wrong answers: either list can be kept, also none; progress is not touched", async () => {
  for (const [first, second] of [[OTHERS, ["Metz", "Tours", "Dijon"]], [OTHERS, null], [[...WRONG].reverse(), OTHERS]]) for (const side of [0, 1]) {
    const env = await pair();
    const { a, b } = env;
    await start(a, "s1");
    await rate(a, "s1", "c1");
    await b.ws.sync();
    const { state } = cardOf(a.ws);
    const change = (list) => (ws) => [ws.editCard("d1", "c1", { distractors: list, distractorsReviewed: true })];
    await apart(a, b, change(first), change(second));
    const { conflict } = cardOf(a.ws);
    assert.equal(conflict.kind, "distractors");
    const { versions, differ, same } = versionsOf(cardOf(a.ws));
    assert.deepEqual([differ, same], [["wrong answers"], ["question", "answer"]]);
    assert.deepEqual(versions.map(({ front, back }) => [front, back]), Array(2).fill(["Question c1?", "Paris"]));
    const list = [first, second][side];
    await confirmed(b.ws.resolveCard("d1", "c1", conflict.choices.find((choice) => JSON.stringify(choice.distractors) === JSON.stringify(list)).id));
    await sync(a);
    for (const ws of [a.ws, b.ws, await fresh(env)]) assert.deepEqual(plain([cardOf(ws).distractors ?? null, cardOf(ws).conflict, cardOf(ws).state]), plain([list, null, state]));
  }
});

test("Q-51 what differs is named: any of question, answer and wrong answers, and nothing beside a deletion", () => {
  const version = (id, front, back, distractors) => ({ id, front, back, distractors });
  const named = (...choices) => { const { differ, same } = versionsOf({ front: "Q", back: "A", conflict: { kind: "text", choices } }); return [differ, same]; };
  assert.deepEqual(named(version("a", "Q", "A", WRONG), version("b", "Q ", "A", WRONG)), [["question"], ["answer", "wrong answers"]]);
  assert.deepEqual(named(version("a", "Q", "A", WRONG), version("b", "Q", "B", null)), [["answer", "wrong answers"], ["question"]]);
  assert.deepEqual(named(version("a", "Q", "A", WRONG), version("b", "Q", "A", OTHERS), version("c", "R", "A", null)), [["question", "wrong answers"], ["answer"]]);
  assert.deepEqual(named(version("a", "Q", "A", WRONG), { id: "b", deleted: true }), [[], []]);
});

test("Q-51 choices on two devices at once: the same one settles it, different ones stay a conflict with nothing lost", async () => {
  for (const [first, second] of [["Rome", "Rome"], ["Rome", "Oslo"], ["Rome", "deleted"]]) {
    const env = await pair();
    const { a, b } = env;
    await apart(a, b, (ws) => [edit(ws, "Rome")], (ws) => [second === "deleted" ? ws.deleteCard("d1", "c1") : edit(ws, "Oslo")]);
    await apart(a, b, (ws) => [choose(ws, first)], (ws) => [choose(ws, second)]);
    for (const ws of [a.ws, b.ws, await fresh(env)]) {
      const { back, conflict } = cardOf(ws);
      if (first === second) assert.deepEqual([back, conflict], ["Rome", null]);
      else assert.deepEqual(conflict.choices.map((choice) => (choice.deleted ? "deleted" : choice.back)).sort(), [first, second].sort());
    }
    assert.deepEqual(visible(a.ws), visible(b.ws));
  }
});

test("Q-51 an unfinished session: the card leaves it during the conflict and is back after the choice; a pending rating stays closed", async () => {
  const { a, b } = await pair();
  await start(a, "s1", "choice");
  const right = a.ws.session("s1").cards.find((item) => item.cardId === "c2").options.indexOf("Paris");
  await confirmed(a.ws.recordAssessment("s1", "c2", { selected: right }));
  await sync(b);
  const both = (back) => (ws) => ["c1", "c2"].map((id) => ws.editCard("d1", id, { back, distractors: WRONG, distractorsReviewed: true }, "cosmetic"));
  await apart(a, b, both("Rome"), both("Oslo"));
  const item = (id) => a.ws.session("s1").cards.find((one) => one.cardId === id);
  assert.equal(item("c1").unavailable, "conflict");
  for (const id of ["c1", "c2"]) await confirmed(a.ws.resolveCard("d1", id, cardOf(a.ws, id).conflict.choices[0].id));
  assert.deepEqual([item("c1").unavailable, item("c1").options.length], [null, 4]);
  assert.deepEqual([item("c2").answer.success, item("c2").answer.canRate, item("c2").answer.cardChanged], [true, false, true]);
  assert.equal(a.ws.session("s1").answered, 1);
});

test("Q-51 the space for upkeep and deletion stays free: with full storage a text can't be chosen, the deletion can", async () => {
  const env = await pair();
  const { a, b } = env;
  await apart(a, b, (ws) => [edit(ws, "Rome")], (ws) => [ws.deleteCard("d1", "c1")]);
  const { ws } = await env.device({ capacity: { documents: env.server.paths().length } });
  const writes = env.server.writes.length;
  assert.equal(choose(ws, "Rome").code, "storage_reserved");
  assert.equal(ws.resolveCard("d1", "c1", "gone").code, "unknown_choice");
  assert.equal(env.server.writes.length, writes);
  assert.equal(cardOf(ws).conflict.choices.length, 2);
  await confirmed(choose(ws, "deleted"));
  assert.equal(cardOf(await fresh(env)), undefined);
  assert.equal(ws.addCard("d1", card("c1")).ok, false, "its id is never used again");
});
