// R4: restoring, deleting for good, upkeep and changes at once, in every order that
// matters for two devices and in random orders for three (docs/storage.md "Restore
// against permanent deletion"). All simulated. SEEDS=n runs more random histories.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const D = require("../src/core/documents.js");
const R = require("../src/core/resolve.js");
const { card, tick, pair, confirmed, sync, fresh, statusOf, neverOverwritten } = require("./support/world.js");

const YES = { confirmed: true };
const KEEPER = { maintenance: { purge: true, compaction: true } };
const failure = () => Object.assign(new Error("x"), { code: "unavailable" });

// Watches what storage ever held. Violations are collected, because an error thrown
// inside a write would only look like a failed write.
function witness(server) {
  const ever = { control: {}, content: {} };
  const wrong = new Set();
  const seenAtMark = new Map(); // mark -> the content stored when it arrived
  // Whether the deletion had seen a newer version of this value, not yet stored then.
  const made = {}; // every content fact, stored or not
  const outdated = (id, seen) => Object.values(D.absorb(made, D.copy(ever.content)).cards).flatMap((facts) => Object.values(facts))
    .some(({ set = {}, gone = {} }) => id in set && id in gone && Object.keys(set).some((other) => seen.includes(other)));
  const givenUp = [];
  const note = (ws) => { for (const { path, doc } of ws.exportUnsaved().entries) if (path.startsWith("app/content/d1~")) D.absorb(made, D.copy(doc)); };
  const known = (path) => D.copy(server.peek(path));
  const union = (kind) => server.paths().filter((p) => p.startsWith(`app/${kind}/d1~`)).reduce((all, p) => D.absorb(all, known(p)), {});
  for (const kind of ["control", "content"]) for (const path of server.paths().filter((p) => p.startsWith(`app/${kind}/d1~`))) D.absorb(ever[kind], known(path));
  server.subscribe("app/control", (id, doc) => {
    if (!doc || !id.startsWith("d1~")) return;
    D.absorb(ever.control, D.copy(doc));
    const { begun = {}, purged = {}, restored = {}, deletions = {} } = ever.control;
    for (const mark of Object.keys(purged)) if (!seenAtMark.has(mark)) seenAtMark.set(mark, R.contentIds(union("content")));
    for (const mark of Object.keys(begun)) {
      if (purged[mark].for.some((g) => restored[g])) wrong.add("one deletion is both restored and removed");
      if (Object.keys(doc.begun || {}).length && !doc.restored) {
        const seen = purged[mark].for.flatMap((g) => Object.keys(deletions[g].seen));
        for (const one of seenAtMark.get(mark)) if (!seen.includes(one)) givenUp.push([one, seen]);
      }
    }
  });
  server.subscribe("app/content", (id, doc) => { if (doc && id.startsWith("d1~")) D.absorb(ever.content, D.copy(doc)); });
  const plain = (facts) => { const rest = { ...facts }; delete rest.k; return D.canonical(D.prune(D.copy(rest))); };
  return {
    note,
    has: (fact) => Object.keys(ever.control[fact] || {}).length > 0,
    // Unless removal has begun, storage still holds every content fact it ever held.
    check(label) {
      if (givenUp.some(([one, seen]) => !outdated(one, seen))) wrong.add("content nobody had seen was given up");
      if (!this.has("begun") && plain(union("content")) !== plain(ever.content)) wrong.add("cards were removed without a decision");
      assert.deepEqual([...wrong], [], label);
    },
  };
}

// Every request of the device waits until the scheduler lets it run.
function stepwise(d, queue, fault = () => null) {
  for (const op of ["get", "list", "set", "delete"]) {
    const call = d.link[op];
    d.link[op] = (...args) => new Promise((resolve, reject) => {
      queue.push({ d, about: args[0], run() {
        const how = op === "set" || op === "delete" ? fault(d, ...args) : null;
        if (!how) call(...args).then(resolve, reject);
        else {
          if (how === "lost") call(...args);
          if (how === "late") queue.late.push(() => call(...args));
          reject(failure());
        }
      } });
    });
  }
}

/* ---------- two devices, every order ---------- */

const FACTS = ["kept", "restored", "purged", "begun"];
const factOf = (path, doc) => (!path.startsWith("app/control/") || !doc ? null : doc.begun ? "begun" : FACTS.find((fact) => doc[fact]));
const FAULTS = [null, ...FACTS.flatMap((fact) => ["refused", "lost", "late"].map((how) => ({ fact, how })))];

// Runs one order. `path`: which device goes next, where both could. Returns the number
// of choices there were at each step.
async function runOrder(fault, path, ends) {
  const env = await pair();
  await confirmed(env.a.ws.deleteDeck("d1"));
  await sync(env.b);
  const d = await env.device(KEEPER);
  const watching = witness(env.server);
  const queue = Object.assign([], { late: [] });
  const faulty = (_, where, doc) => (fault && factOf(where, doc) === fault.fact ? fault.how : null);
  for (const one of [env.b, d]) stepwise(one, queue, faulty);
  const results = {};
  env.b.ws.keepDeck("d1").then((r) => { results.keep = r; });
  d.ws.deleteForever("d1", YES).then((r) => { results.erase = r; });
  const choices = [];
  for (await tick(); queue.length; await tick()) {
    // Neither device writes content or progress that the other could miss, so only
    // the order of requests about the marks matters. The rest runs at once.
    const free = queue.find((q) => !q.about.startsWith("app/control"));
    const open = free ? [free] : [env.b, d].map((one) => queue.find((q) => q.d === one)).filter(Boolean);
    const pick = open.length > 1 ? (path[choices.length] || 0) : 0;
    if (open.length > 1) choices.push(open.length);
    queue.splice(queue.indexOf(open[pick]), 1);
    open[pick].run();
  }
  const label = JSON.stringify({ fault, path: path.join("") });
  assert.ok(results.keep && results.erase, label);
  const before = statusOf(await fresh(env));
  for (const arrive of queue.late) await arrive();
  watching.check(label);
  assert.ok(!(results.keep.ok && results.erase.ok), label);
  if (results.keep.ok) assert.ok(watching.has("restored"), label);
  if (results.erase.ok) assert.ok(watching.has("begun"), label);
  // Another device finishes what can be finished, and the answers stay true.
  const last = await env.device(KEEPER);
  last.ws.watch();
  await tick();
  await last.ws.sweep();
  const end = statusOf(await fresh(env));
  watching.check(label);
  assert.ok(["ready", "deleted", "purged", "unresolved"].includes(end), `${label}: ${end}`);
  if (results.keep.ok) assert.equal(end, "ready", label);
  if (results.erase.ok) assert.equal(end, "purged", label);
  if (before === "ready" || before === "purged") assert.equal(end, before, label);
  const cards = (await fresh(env)).get("d1").cards.length;
  assert.equal(cards, end === "purged" ? 0 : 3, label);
  ends.set(end, (ends.get(end) || 0) + 1);
  neverOverwritten();
  return choices;
}

for (const [i, faults] of [FAULTS.slice(0, 1), FAULTS.slice(1, 7), FAULTS.slice(7)].entries()) {
  test(`R4 one restoration against one permanent deletion: every order${["", ", with a fault in restoring", ", with a fault in deleting"][i]}`, async (t) => {
    const ends = new Map();
    let runs = 0;
    for (const fault of faults) { // depth first
      for (let path = []; path;) {
        const choices = await runOrder(fault, path, ends);
        runs += 1;
        path = choices.map((_, k) => path[k] || 0);
        while (path.at(-1) === 1) path.pop();
        if (path.length) path[path.length - 1] = 1;
        else path = null;
      }
    }
    t.diagnostic(`${runs} orders ended ${JSON.stringify(Object.fromEntries(ends))}`);
    for (const end of ["ready", "purged", "unresolved"]) assert.ok(ends.get(end) > 0, `never ended ${end}`);
  });
}

/* ---------- three devices, random orders ---------- */

const seeded = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// Reads in pages of two by sort key, as an adapter may; other requests run in between.
function paged(d, server, queue) {
  d.link.list = async (collection) => {
    const found = [];
    for (let last = ""; ;) {
      const page = await new Promise((resolve, reject) => {
        queue.push({ d, about: collection, run() {
          if (queue.faults > 0 && queue.random() < 0.03) return reject(failure());
          return resolve(server.paths().filter((p) => p.startsWith(collection + "/")).map((p) => [p.slice(collection.length + 1), server.peek(p)])
            .filter(([, doc]) => doc.k > last).sort((a, b) => (a[1].k < b[1].k ? -1 : 1)).slice(0, 2));
        } });
      });
      found.push(...page);
      if (page.length < 2) return found;
      last = page.at(-1)[1].k;
    }
  };
}

async function randomHistory(seed, reached) {
  const random = seeded(seed * 7907);
  for (let i = 0; i < 5; i++) random();
  const env = await pair();
  const devices = [];
  for (let i = 0; i < 3; i++) devices.push(await env.device({ ...KEEPER, capacity: { warn: 0 } }));
  const watching = witness(env.server);
  const queue = Object.assign([], { late: [], faults: 1, random });
  const fault = () => {
    if (!queue.faults || random() > 0.12) return null;
    return ["refused", "lost", "late"][Math.floor(random() * 3)];
  };
  for (const d of devices) {
    stepwise(d, queue, fault);
    paged(d, env.server, queue);
  }
  const answers = [];
  const act = (d, step) => {
    const { ws } = d;
    const keep = () => ws.keepDeck("d1").then((r) => { answers.push(["keep", r]); });
    const erase = () => ws.deleteForever("d1", { confirmed: true, removeHistory: random() < 0.3 }).then((r) => { answers.push(["erase", r]); });
    const acts = [[3, () => ws.deleteDeck("d1")], [4, keep], [3, erase], [1, () => ws.sweep()], [1, () => ws.compact({ groups: 9 })], [2, () => ws.sync()],
      [0.5, () => ws.addCard("d1", card("n" + step))], [0.5, () => ws.editCard("d1", "c1", { back: "Rome " + step }, "cosmetic")],
      [0.3, () => ws.recoverDeck("d1")], [1, () => d.wait()], [1, () => { for (const arrive of queue.late.splice(0)) arrive(); }]];
    let at = random() * acts.reduce((sum, [weight]) => sum + weight, 0);
    acts.find(([weight]) => (at -= weight) < 0)[1]();
    watching.note(ws);
  };
  const step = async () => {
    if (queue.length) queue.splice(Math.floor(random() * queue.length), 1)[0].run();
    await tick();
  };
  for (let i = 0; i < 160; i++) {
    if (random() < 0.12) act(devices[Math.floor(random() * 3)], i);
    await step();
  }
  // Everything comes through, in any order; then all devices look again.
  queue.faults = 0;
  for (let round = 0; round < 6; round++) {
    for (const d of devices) { d.ws.retry(); d.wait(); }
    for (const arrive of queue.late.splice(0)) await arrive();
    do await step(); while (queue.length);
  }
  const label = `seed ${seed}`;
  watching.check(label);
  for (const [what, result] of answers) if (result.ok) assert.ok(watching.has(what === "keep" ? "restored" : "begun"), label);
  const last = await env.device(KEEPER);
  last.ws.watch();
  await tick();
  await last.ws.sweep();
  watching.check(label);
  const done = Promise.all(devices.map((d) => d.ws.sync()));
  do await step(); while (queue.length);
  await done;
  const end = statusOf(await fresh(env));
  for (const { ws } of [...devices, last]) assert.equal(statusOf(ws), end, `${label}: devices disagree`);
  assert.ok(["ready", "deleted", "deletion_conflict", "purged", "unresolved"].includes(end), `${label}: ${end}`);
  assert.equal(end === "purged", watching.has("begun"), label);
  neverOverwritten();
  for (const one of [end, ...answers.map(([what, r]) => `${what}: ${r.ok ? "ok" : r.code}`)]) reached.set(one, (reached.get(one) || 0) + 1);
}

test("R4 three devices with random faults, paged reads and compaction: nothing is both restored and removed", async (t) => {
  const reached = new Map();
  const from = Number(process.env.FROM) || 1;
  const count = Number(process.env.SEEDS) || 300;
  for (let seed = from; seed < from + count; seed++) await randomHistory(seed, reached);
  t.diagnostic(JSON.stringify(Object.fromEntries([...reached].sort())));
  for (const one of ["ready", "deleted", "purged", "unresolved", "keep: ok", "erase: ok", "keep: unresolved", "keep: purged"]) assert.ok(reached.get(one) > 0, `never reached ${one}`);
});
