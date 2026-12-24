// Deck deletion, recovery and explicit permanent deletion (Q-44). All simulated.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const D = require("../src/core/documents.js");
const {
  card, deck, tick, pair, confirmed, sync, fresh, statusOf, start, rate, totals, neverOverwritten,
} = require("./support/world.js");

test.afterEach(neverOverwritten);

const FOREVER = { maintenance: { purge: true, compaction: true } };
const YES = { confirmed: true };
const keeper = (env, options = {}) => env.device({ ...FOREVER, ...options });
const erase = async (env, choices = YES) => (await keeper(env)).ws.deleteForever("d1", choices);
const marksOf = (server) => server.paths().filter((p) => p.startsWith("app/control/d1~"));
const contentOf = (server) => server.paths().filter((p) => p.startsWith("app/content/d1~"));

async function deletedDeck() {
  const env = await pair();
  await start(env.a, "s1");
  await rate(env.a, "s1", "c1");
  await sync(env.b);
  await confirmed(env.a.ws.deleteDeck("d1"));
  return env;
}

test("a deleted deck is hidden at once and can be brought back whole", async () => {
  const env = await deletedDeck();
  await sync(env.b);
  assert.equal(statusOf(env.b.ws), "deleted");
  await confirmed(await env.b.ws.keepDeck("d1"));
  const ws = await fresh(env);
  assert.equal(statusOf(ws), "ready");
  assert.equal(ws.get("d1").cards.length, 3);
  assert.equal(ws.activeSession("d1").id, "s1");
});

test("nothing is ever deleted for good by itself, whatever the device date says", async () => {
  const env = await deletedDeck();
  const count = contentOf(env.server).length;
  const d = await keeper(env, { date: "2040-01-01", maintenance: { purge: true, compaction: true, automatic: true } });
  d.ws.watch();
  await d.wait();
  assert.equal((await d.ws.sweep()).removed, 0);
  assert.equal(contentOf(env.server).length, count);
  const ws = await fresh(env, { date: "2040-01-01" });
  assert.equal(statusOf(ws), "deleted");
  await confirmed(await ws.keepDeck("d1"));
  assert.equal(ws.get("d1").cards.length, 3);
});

test("deleting for good needs a deleted deck, a confirmation and the switch", async () => {
  const env = await pair();
  assert.equal((await erase(env)).code, "ready");
  await confirmed(env.a.ws.deleteDeck("d1"));
  assert.equal((await erase(env, {})).code, "not_confirmed");
  const off = await env.device();
  assert.equal(off.ws.status().canDeleteForever, false);
  assert.equal((await off.ws.deleteForever("d1", YES)).code, "disabled");
  assert.equal(statusOf(await fresh(env)), "deleted");
  assert.equal(marksOf(env.server).length, 1);
});

test("deleting for good removes the cards, keeps history and name, and is final", async () => {
  const env = await deletedDeck();
  const d = await keeper(env);
  assert.equal(d.ws.status().canDeleteForever, true);
  const result = await d.ws.deleteForever("d1", YES);
  assert.deepEqual([result.ok, result.complete], [true, true]);
  assert.deepEqual(contentOf(env.server), []);
  for (const ws of [d.ws, await fresh(env)]) {
    assert.deepEqual([statusOf(ws), ws.list()[0].name], ["purged", "Geography"]);
    assert.deepEqual(ws.get("d1").cards, []);
    assert.equal(totals(ws).answered, 1);
    assert.equal((await ws.keepDeck("d1")).code, "purged");
    assert.equal((await ws.deleteForever("d1", YES)).code, "purged");
    assert.equal(ws.createDeck(deck()).code, "deck_id_used");
  }
  // No card text is left anywhere.
  assert.ok(!env.server.paths().some((p) => JSON.stringify(env.server.peek(p)).includes("Paris")));
});

test("the mark is stored and read back before anything is removed, and stands alone", async () => {
  const env = await deletedDeck();
  const d = await keeper(env);
  const from = env.server.writes.length;
  await d.ws.deleteForever("d1", YES);
  const [first, second, ...rest] = env.server.writes.slice(from);
  for (const w of [first, second]) assert.ok(w.op === "set" && w.path.startsWith("app/control/d1~"));
  const [mark, begun] = [first, second].map((w) => env.server.peek(w.path));
  assert.ok(mark.purged && !mark.begun && !mark.deletions && begun.begun);
  assert.ok(rest.length && rest.every((w) => w.op === "delete" && w.path.startsWith("app/content/d1~")));
  // Even if every other mark is lost, the deck stays deleted and keeps its name.
  for (const path of marksOf(env.server)) if (path !== second.path) await env.server.delete(path);
  const ws = await fresh(env);
  assert.deepEqual([statusOf(ws), ws.list()[0].name], ["purged", "Geography"]);
});

test("if the mark is refused, lost or cannot be read back, no content is removed", async () => {
  const cases = [
    (d) => { d.link.set = async () => { throw Object.assign(new Error("x"), { code: "unavailable" }); }; },
    (d) => { d.link.set = async () => {}; }, // confirmed, but not there
    (d) => { // stored damaged
      const { list } = d.link;
      d.link.list = async (c) => (await list(c)).map(([id, doc]) => [id, doc.purged ? { ...doc, purged: { x: "damaged" } } : doc]);
    },
    (d) => { // the second fact, that removal has begun, is refused
      const { set } = d.link;
      d.link.set = async (path, doc) => { if (doc.begun) throw Object.assign(new Error("x"), { code: "unavailable" }); return set(path, doc); };
    },
    (d) => { // or confirmed, but not there
      const { set } = d.link;
      d.link.set = async (path, doc) => (doc.begun ? undefined : set(path, doc));
    },
    (d) => { // cannot be read afterwards
      const { set } = d.link;
      d.link.set = async (...args) => { await set(...args); d.link.list = async () => { throw new Error("offline"); }; };
    },
  ];
  for (const [i, breakIt] of cases.entries()) {
    const env = await deletedDeck();
    const count = contentOf(env.server).length;
    const d = await keeper(env);
    breakIt(d);
    assert.equal((await d.ws.deleteForever("d1", YES)).code, "interrupted", `case ${i}`);
    assert.equal(contentOf(env.server).length, count);
  }
});

test("without a fresh answer from storage nothing is deleted for good, then or later", async () => {
  const env = await deletedDeck();
  const d = await keeper(env);
  d.link.offline();
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "not_ready");
  assert.equal(d.ws.status().unsaved, 0, "the request is not queued");
  d.link.online();
  await sync(d);
  assert.equal(statusOf(await fresh(env)), "deleted");
});

test("a change the user has not seen stops it until the deletion is confirmed again", async () => {
  const env = await pair();
  const { a, b } = env;
  b.link.offline();
  const unseen = b.ws.addCard("d1", card("c9"));
  await confirmed(a.ws.deleteDeck("d1"));
  const d = await keeper(env); // shows the deck as deleted
  b.link.online();
  await confirmed(unseen);
  assert.equal(statusOf(d.ws), "deleted", "d has not heard of the new card");
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "deletion_conflict");
  assert.ok(d.ws.list()[0].unseen > 0);
  assert.equal(d.ws.get("d1").cards.length, 4, "what changed can be shown");
  assert.equal(marksOf(env.server).length, 1);
  await confirmed(d.ws.deleteDeck("d1"));
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
  assert.deepEqual(contentOf(env.server), []);
});

test("a deck restored elsewhere meanwhile is not deleted for good", async () => {
  const env = await deletedDeck();
  const d = await keeper(env);
  await sync(env.b);
  await confirmed(await env.b.ws.keepDeck("d1"));
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "ready");
  assert.equal(statusOf(await fresh(env)), "ready");
});

test("a deletion or restoration that is not saved yet comes first", async () => {
  const env = await pair();
  const d = await keeper(env);
  env.server.fail({ op: "set", times: Infinity });
  d.ws.deleteDeck("d1");
  await tick();
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "not_saved");
  env.server.heal();
  d.ws.retry();
  await d.ws.flush();
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
});

test("two devices deleting for good at once, or while compacting, agree and lose nothing else", async () => {
  const env = await deletedDeck();
  await confirmed(env.a.ws.createDeck(deck({ deckId: "d2" })));
  const [x, y, z] = [await keeper(env), await keeper(env), await keeper(env, { capacity: { warn: 0 } })];
  const results = await Promise.all([x.ws.deleteForever("d1", YES), y.ws.deleteForever("d1", YES), z.ws.compact({ groups: 9 }), z.ws.deleteForever("d1", YES)]);
  for (const r of results) assert.ok(r.ok || ["purged", "interrupted"].includes(r.code), JSON.stringify(r));
  await (await keeper(env)).ws.sweep();
  const ws = await fresh(env);
  assert.deepEqual([statusOf(ws), statusOf(ws, "d2")], ["purged", "ready"]);
  assert.equal(ws.get("d2").cards.length, 3);
  assert.equal(totals(ws).answered, 1);
  assert.deepEqual(contentOf(env.server), []);
});

test("late content of a permanently deleted deck stays hidden and is swept; late study still counts", async () => {
  const env = await deletedDeck();
  const { b } = env;
  b.link.offline(); // it saw the deck, not its deletion
  await erase(env);
  const edit = b.ws.addCard("d1", card("c9"));
  const answer = b.ws.recordAssessment("s1", "c2", { rating: "good" });
  b.link.online();
  await confirmed(edit);
  await confirmed(answer);
  assert.equal(contentOf(env.server).length, 1);
  const ws = await fresh(env);
  assert.equal(statusOf(ws), "purged");
  assert.deepEqual(ws.get("d1").cards, []);
  assert.equal(totals(ws).answered, 2);
  assert.equal((await ws.sweep()).code, "disabled");
  assert.equal((await (await keeper(env)).ws.sweep()).removed, 1);
  assert.deepEqual(contentOf(env.server), []);
  await sync(b);
  assert.equal(statusOf(b.ws), "purged");
});

test("sweeping trusts only marks that are stored", async () => {
  const env = await deletedDeck();
  const d = await keeper(env);
  const { list } = d.link;
  // The first reading reports a mark that storage does not hold afterwards.
  let reads = 0;
  d.link.list = async (c) => {
    const found = await list(c);
    return c === "app/control" && reads++ === 0 ? [...found, ["d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", purged: { p: { for: Object.keys(found[0][1].deletions) } } }]] : found;
  };
  assert.deepEqual(await d.ws.sweep(), { ok: true, removed: 0 });
  assert.equal(statusOf(d.ws), "purge_pending");
  assert.ok(reads > 1);
  assert.ok(contentOf(env.server).length > 0);
  assert.equal(statusOf(await fresh(env)), "deleted");
});

test("an interrupted permanent deletion is finished later and never brings the deck back", async () => {
  for (let after = 0; after < 3; after++) {
    const env = await deletedDeck();
    await confirmed(env.b.ws.editCard("d1", "c1", { back: "Rome" }, "cosmetic")); // b has not seen the deletion
    await confirmed((await env.device()).ws.deleteDeck("d1"));
    env.server.fail({ op: "delete", after, times: 9 });
    const result = await erase(env);
    assert.deepEqual([result.ok, result.complete], [true, after >= 2]);
    assert.equal(statusOf(await fresh(env)), "purged");
    env.server.heal();
    assert.equal((await (await keeper(env)).ws.sweep()).ok, true);
    assert.deepEqual(contentOf(env.server), []);
    assert.equal(statusOf(await fresh(env)), "purged");
  }
});

test("a mark whose reply was lost still counts, once", async () => {
  const env = await deletedDeck();
  const d = await keeper(env);
  env.server.fail({ op: "set", applied: true });
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "interrupted");
  assert.equal(statusOf(await fresh(env)), "purge_pending", "hidden, and nothing removed yet");
  assert.ok(contentOf(env.server).length > 0);
  // Deleting again, or the next upkeep, finishes it.
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
  assert.deepEqual(contentOf(env.server), []);
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "purged");
});

test("a stale device cannot restore a permanently deleted deck by compacting or by keeping it", async () => {
  const env = await deletedDeck();
  const stale = await env.device({ maintenance: { compaction: true }, capacity: { warn: 0 } });
  stale.link.offline();
  await erase(env);
  assert.equal((await stale.ws.keepDeck("d1")).code, "not_ready"); // pressed while offline
  assert.equal(stale.ws.status().unsaved, 0, "the request is not queued");
  stale.link.online();
  assert.equal((await stale.ws.keepDeck("d1")).code, "purged");
  assert.equal(statusOf(await fresh(env)), "purged");
  await stale.ws.compact({ groups: 9 });
  assert.equal(statusOf(await fresh(env)), "purged");
});

test("history goes only when the user asks: with the deletion, or afterwards", async () => {
  for (const together of [true, false]) {
    const env = await deletedDeck();
    // While the deck can be restored, its history cannot be taken away.
    assert.equal(env.a.ws.removeHistory("d1", YES).code, "deleted");
    await erase(env, together ? { confirmed: true, removeHistory: true } : YES);
    if (!together) {
      const d = await keeper(env);
      assert.equal(totals(d.ws).answered, 1);
      assert.equal(d.ws.removeHistory("d1").code, "not_confirmed");
      assert.equal((await fresh(env)).removeHistory("d1", YES).code, "disabled");
      await confirmed(d.ws.removeHistory("d1", YES));
      await d.ws.sweep();
    }
    assert.deepEqual(totals(await fresh(env)), { sessions: 0, answered: 0, correct: 0 });
    assert.deepEqual(env.server.paths().filter((p) => p.startsWith("app/progress/d1~")), []);
    // The marks that remain are small.
    assert.ok(marksOf(env.server).reduce((n, p) => n + D.byteSize(env.server.peek(p)), 0) < 1500);
  }
});

test("a ready deck's history cannot be removed", async () => {
  const { a } = await pair();
  assert.equal(a.ws.removeHistory("d1", YES).code, "ready");
});
