// Restoring and permanently deleting the same deck, with writes that arrive late
// (docs/storage.md "Restore against permanent deletion"). R1 to R11. All simulated.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const D = require("../src/core/documents.js");
const R = require("../src/core/resolve.js");
const {
  card, deck, tick, pair, confirmed, sync, fresh, cardOf, statusOf, start, rate, totals, neverOverwritten,
} = require("./support/world.js");

test.afterEach(neverOverwritten);

const YES = { confirmed: true };
const keeper = (env, options = {}) => env.device({ maintenance: { purge: true, compaction: true }, ...options });
const pathsOf = (server, kind) => server.paths().filter((p) => p.startsWith(`app/${kind}/d1~`));

async function deletedDeck() {
  const env = await pair();
  await start(env.a, "s1");
  await rate(env.a, "s1", "c1");
  await confirmed(env.a.ws.deleteDeck("d1"));
  await sync(env.b);
  return env;
}
// A permanent deletion whose mark is reported as failed and still on its way.
async function lateMark(env, choices = YES) {
  const d = await keeper(env);
  env.server.fail({ op: "set", path: "app/control/", late: true });
  assert.equal((await d.ws.deleteForever("d1", choices)).code, "interrupted");
  return d;
}

/* ---------- R1 to R3: the defect, reproduced on the version before the fix ---------- */

test("R1 a mark that arrives after the deck was restored removes nothing, saved or unsaved", async () => {
  const env = await deletedDeck();
  const { a, b, server } = env;
  await lateMark(env);
  await confirmed(await b.ws.keepDeck("d1"));
  await confirmed(b.ws.editCard("d1", "c1", { back: "Paris, France" }, "cosmetic"));
  await rate(b, "s1", "c2");
  await sync(a);
  a.link.offline();
  const unsaved = a.ws.addCard("d1", card("c9"));
  await tick();
  server.deliverLate();
  const count = pathsOf(server, "content").length;
  await (await keeper(env)).ws.sweep();
  assert.equal(pathsOf(server, "content").length, count, "nothing was removed");
  a.link.online();
  await confirmed(unsaved);
  await sync(a, b);
  for (const ws of [a.ws, b.ws, await fresh(env)]) {
    assert.equal(statusOf(ws), "ready");
    assert.equal(ws.get("d1").cards.length, 4);
    assert.equal(cardOf(ws).back, "Paris, France");
    assert.equal(totals(ws).answered, 2);
  }
});

test("R2 nor does it remove history, if that was asked for too", async () => {
  const env = await deletedDeck();
  await lateMark(env, { confirmed: true, removeHistory: true });
  await confirmed(await env.b.ws.keepDeck("d1"));
  env.server.deliverLate();
  const count = pathsOf(env.server, "progress").length;
  await (await keeper(env)).ws.sweep();
  assert.equal(pathsOf(env.server, "progress").length, count);
  const ws = await fresh(env);
  assert.deepEqual([statusOf(ws), totals(ws).answered, ws.get("d1").cards.length], ["ready", 1, 3]);
});

test("R3 a mark of an earlier deletion does not touch a later one, which can still be restored", async () => {
  const env = await deletedDeck();
  await lateMark(env);
  await confirmed(await env.b.ws.keepDeck("d1"));
  await confirmed(env.b.ws.deleteDeck("d1"));
  env.server.deliverLate();
  const count = pathsOf(env.server, "content").length;
  await (await keeper(env)).ws.sweep();
  assert.equal(pathsOf(env.server, "content").length, count);
  const ws = await fresh(env);
  assert.equal(statusOf(ws), "deleted");
  await confirmed(await ws.keepDeck("d1"));
  assert.deepEqual([statusOf(ws), ws.get("d1").cards.length], ["ready", 3]);
});

/* ---------- shared by the rest ---------- */

const EAGER = { capacity: { warn: 0 } }; // compacts from two documents on
// All stored facts of the deck in one kind, whatever documents they are in.
const factsOf = (server, kind) => {
  const all = pathsOf(server, kind).reduce((sum, path) => D.absorb(sum, D.copy(server.peek(path))), {});
  delete all.k;
  return D.canonical(all);
};
// Whether a write holds this fact: "kept", "restored", "purged" (a mark) or "begun".
const holds = (path, doc, fact) => path.startsWith("app/control/") && !!doc[fact] && !(fact === "purged" && doc.begun);
// Calls work() once, right after this device stored the fact.
function after(d, fact, work) {
  const { set } = d.link;
  d.link.set = async (path, doc) => {
    await set(path, doc);
    if (holds(path, doc, fact)) { d.link.set = set; await work(); }
  };
}
// The next write of the fact by this device fails: "refused", "lost" (it is stored, the
// reply is lost) or "late" (stored when the returned function is called).
function failing(d, fact, how) {
  const { set } = d.link;
  let arrive = null;
  d.link.set = async (path, doc) => {
    if (!holds(path, doc, fact)) return set(path, doc);
    d.link.set = set;
    if (how === "lost") await set(path, doc);
    else arrive = () => set(path, doc);
    throw Object.assign(new Error("x"), { code: "unavailable" });
  };
  return () => arrive();
}
// Both requests are stored and neither side could decide.
async function unresolvedDeck() {
  const env = await deletedDeck();
  await lateMark(env);
  after(env.b, "kept", () => env.server.deliverLate());
  assert.equal((await env.b.ws.keepDeck("d1")).code, "unresolved");
  return env;
}
// Nothing removes or restores the deck any more, whoever looks at it.
async function untouched(env, status, facts) {
  const d = await keeper(env, EAGER);
  d.ws.watch();
  await tick();
  assert.equal((await d.ws.sweep()).removed, 0);
  assert.equal((await d.ws.compact({ groups: 9 })).ok, true);
  for (const ws of [d.ws, await fresh(env)]) assert.equal(statusOf(ws), status);
  assert.equal(factsOf(env.server, "content"), facts);
}

/* ---------- R5: stopping anywhere ---------- */

// The device stops for good at its nth request, which storage still carries out or not.
function stopAt(d, n, carriedOut) {
  const count = { calls: 0 };
  for (const op of ["get", "list", "set", "delete"]) {
    const call = d.link[op];
    d.link[op] = (...args) => {
      count.calls += 1;
      if (count.calls < n) return call(...args);
      if (count.calls === n && carriedOut) call(...args);
      return new Promise(() => {});
    };
  }
  return count;
}

test("R5 a restoration that stops at any step is finished by another device, or changed nothing", async () => {
  const ends = new Set();
  let steps = Infinity;
  for (let n = 1; n <= steps; n++) {
    for (const carriedOut of [false, true]) {
      const env = await deletedDeck();
      const facts = factsOf(env.server, "content");
      const count = stopAt(env.b, n, carriedOut);
      let result = null;
      env.b.ws.keepDeck("d1").then((r) => { result = r; });
      await tick();
      if (result) { steps = 0; assert.ok(result.ok && count.calls < n); break; }
      const asked = env.server.paths().some((p) => env.server.peek(p).kept);
      const d = await keeper(env);
      d.ws.watch();
      await tick();
      assert.equal(statusOf(d.ws), asked ? "ready" : "deleted", `step ${n}`);
      assert.equal(factsOf(env.server, "content"), facts);
      ends.add(statusOf(d.ws));
    }
  }
  assert.deepEqual([...ends].sort(), ["deleted", "ready"]);
});

test("R5 a permanent deletion that stops at any step is finished by another device, or changed nothing", async () => {
  const ends = new Set();
  let steps = Infinity;
  for (let n = 1; n <= steps; n++) {
    for (const carriedOut of [false, true]) {
      const env = await deletedDeck();
      const facts = factsOf(env.server, "content");
      const stopped = await keeper(env);
      stopAt(stopped, n, carriedOut);
      let result = null;
      stopped.ws.deleteForever("d1", YES).then((r) => { result = r; });
      await tick();
      if (result) { steps = 0; assert.ok(result.ok && result.complete); break; }
      const has = (fact) => env.server.paths().some((p) => env.server.peek(p)[fact]);
      const seen = statusOf(await fresh(env));
      assert.equal(seen, has("begun") ? "purged" : has("purged") ? "purge_pending" : "deleted", `step ${n}`);
      if (!has("begun")) assert.equal(factsOf(env.server, "content"), facts, "nothing is removed before that is recorded");
      ends.add(seen);
      // The user may also turn to another device: restoring is refused once it was marked.
      const other = await fresh(env);
      const kept = await other.keepDeck("d1");
      assert.equal(kept.ok ? "deleted" : kept.code, seen);
      await (await keeper(env)).ws.sweep();
      assert.equal(statusOf(await fresh(env)), seen === "deleted" ? "ready" : "purged");
      assert.equal(pathsOf(env.server, "content").length === 0, seen !== "deleted");
    }
  }
  assert.deepEqual([...ends].sort(), ["deleted", "purge_pending", "purged"]);
});

/* ---------- R6: devices that were away ---------- */

test("R6 restoring on a device that was away works before the deletion is final, and is refused after", async () => {
  const env = await deletedDeck();
  env.b.link.offline();
  assert.equal((await env.b.ws.keepDeck("d1")).code, "not_ready");
  assert.equal(statusOf(env.b.ws), "deleted");
  assert.equal(env.b.ws.status().unsaved, 0, "nothing waits to be sent later");
  env.b.link.online();
  await confirmed(await env.b.ws.keepDeck("d1"));
  assert.equal(statusOf(env.b.ws), "ready");

  for (const [when, status] of [["marked", "purge_pending"], ["removed", "purged"]]) {
    const other = await deletedDeck();
    const facts = factsOf(other.server, "content");
    other.b.link.offline();
    const d = await keeper(other);
    if (when === "marked") failing(d, "begun", "refused");
    await d.ws.deleteForever("d1", YES);
    other.b.link.online();
    assert.equal((await other.b.ws.keepDeck("d1")).code, status);
    assert.equal(statusOf(other.b.ws), status);
    if (when === "marked") assert.equal(factsOf(other.server, "content"), facts);
  }
});

test("R6 a deletion taken back at once is restored, even if the deletion itself arrives later", async () => {
  const env = await pair();
  env.server.fail({ op: "set" });
  const deletion = env.a.ws.deleteDeck("d1");
  await tick();
  await confirmed(await env.a.ws.keepDeck("d1"));
  assert.equal(statusOf(env.a.ws), "ready");
  env.a.ws.retry();
  await confirmed(deletion);
  assert.equal(statusOf(await fresh(env)), "ready");
});

/* ---------- R7: each fact late, or its reply lost ---------- */

test("R7 a late or unconfirmed request to restore cannot undo a permanent deletion, nor block it unnoticed", async () => {
  for (const how of ["late", "lost"]) {
    const env = await deletedDeck();
    const arrive = failing(env.b, "kept", how);
    assert.equal((await env.b.ws.keepDeck("d1")).code, "interrupted");
    const d = await keeper(env);
    const result = await d.ws.deleteForever("d1", YES);
    if (how === "lost") { // stored: the deck is on its way back
      assert.equal(result.code, "restoring");
      d.ws.watch();
      await tick();
      assert.equal(statusOf(d.ws), "ready");
      continue;
    }
    assert.equal(result.ok, true);
    await arrive();
    const ws = await fresh(env);
    ws.watch();
    await tick();
    assert.equal(statusOf(ws), "purged");
  }
});

test("R7 a restoration settled late, or without a reply, holds", async () => {
  for (const how of ["late", "lost"]) {
    const env = await deletedDeck();
    const facts = factsOf(env.server, "content");
    const arrive = failing(env.b, "restored", how);
    assert.equal((await env.b.ws.keepDeck("d1")).code, "interrupted");
    // Until it is settled nobody can delete the deck for good.
    const d = await keeper(env);
    assert.equal((await d.ws.deleteForever("d1", YES)).code, how === "late" ? "restoring" : "ready");
    if (how === "late") await arrive();
    await untouched(env, "ready", facts);
    // Deleting it again is a new deletion.
    await sync(d);
    await confirmed(d.ws.deleteDeck("d1"));
    assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
    assert.equal(statusOf(await fresh(env)), "purged");
  }
});

test("R7 the start of the removal, late or without a reply, never meets a restored deck", async () => {
  for (const how of ["late", "lost"]) {
    const env = await deletedDeck();
    const d = await keeper(env);
    const arrive = failing(d, "begun", how);
    assert.equal((await d.ws.deleteForever("d1", YES)).code, "interrupted");
    assert.ok(pathsOf(env.server, "content").length > 0);
    assert.equal((await env.b.ws.keepDeck("d1")).code, how === "late" ? "purge_pending" : "purged");
    if (how === "late") await arrive();
    await sync(env.b);
    assert.equal((await env.b.ws.keepDeck("d1")).code, "purged");
    await (await keeper(env)).ws.sweep();
    assert.deepEqual(pathsOf(env.server, "content"), []);
  }
});

test("R7 a late mark on a deck that is still deleted is finished only after the same checks", async () => {
  const env = await deletedDeck();
  await lateMark(env);
  env.server.deliverLate();
  assert.equal(statusOf(await fresh(env)), "purge_pending");
  const d = await keeper(env);
  assert.ok((await d.ws.sweep()).removed > 0);
  assert.equal(statusOf(await fresh(env)), "purged");
});

/* ---------- R8: changes nobody has seen ---------- */

test("R8 a change that arrives before the removal begins stops it", async () => {
  const env = await deletedDeck();
  const c = await env.device();
  await confirmed(await c.ws.keepDeck("d1"));
  await sync(env.b);
  env.b.link.offline();
  const unseen = env.b.ws.addCard("d1", card("c9"));
  await confirmed(c.ws.deleteDeck("d1"));
  const d = await keeper(env);
  after(d, "purged", async () => { env.b.link.online(); await confirmed(unseen); });
  const result = await d.ws.deleteForever("d1", YES);
  assert.equal(result.code, "unresolved");
  assert.ok(d.ws.list()[0].unseen > 0);
  assert.equal(d.ws.get("d1").cards.length, 4, "what changed can be shown");
  await untouched(env, "unresolved", factsOf(env.server, "content"));
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true, "the user saw it and confirmed again");
  assert.deepEqual(pathsOf(env.server, "content"), []);
});

test("R8 a change saved after the removal began does not bring the deck back", async () => {
  const env = await pair();
  await confirmed(env.a.ws.deleteDeck("d1"));
  const d = await keeper(env);
  let edit;
  after(d, "begun", async () => { edit = await confirmed(env.b.ws.addCard("d1", card("c9"))); });
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
  assert.ok(edit);
  assert.equal(statusOf(await fresh(env)), "purged");
  await (await keeper(env)).ws.sweep();
  assert.deepEqual(pathsOf(env.server, "content"), []);
});

/* ---------- R9: conflicts that need the user ---------- */

test("R9 an unresolved deck keeps everything until the user deletes it again", async () => {
  const env = await unresolvedDeck();
  const facts = factsOf(env.server, "content");
  await untouched(env, "unresolved", facts);
  assert.equal((await env.b.ws.keepDeck("d1")).code, "unresolved");
  assert.equal(env.b.ws.addCard("d1", card("c9")).code, "unresolved");
  assert.equal(env.b.ws.deleteDeck("d1").code, "unresolved");
  assert.equal((await env.b.ws.deleteForever("d1")).code, "not_confirmed");
  await untouched(env, "unresolved", facts);

  // A device that showed the deck as merely deleted has to ask the user again.
  const env2 = await deletedDeck();
  const d2 = await keeper(env2);
  await lateMark(env2);
  after(env2.b, "kept", () => env2.server.deliverLate());
  await env2.b.ws.keepDeck("d1");
  const before = env2.server.writes.length;
  assert.equal((await d2.ws.deleteForever("d1", YES)).code, "unresolved");
  assert.equal(env2.server.writes.length, before, "nothing was written");
  assert.equal((await d2.ws.deleteForever("d1", YES)).ok, true);
  assert.deepEqual(pathsOf(env2.server, "content"), []);
  assert.equal(totals(await fresh(env2)).answered, 1, "history stays");
});

test("R9 the renewed deletion is stored apart from its mark, and either may arrive late", async () => {
  const env = await unresolvedDeck();
  const facts = factsOf(env.server, "content");
  const d = await keeper(env);
  const from = env.server.writes.length;
  const arrive = failing(d, "purged", "late");
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "interrupted");
  const [stored, ...more] = env.server.writes.slice(from).map((w) => env.server.peek(w.path));
  assert.ok(stored.deletions && !stored.purged && !more.length);
  await untouched(env, "unresolved", facts);
  await arrive();
  assert.equal(statusOf(await fresh(env)), "purge_pending");
  await (await keeper(env)).ws.sweep();
  assert.equal(statusOf(await fresh(env)), "purged");
});

test("R9 the cards of an unresolved deck can be recovered as a new deck; the old one does not change", async () => {
  const env = await pair();
  // An open conflict and a removed card go along.
  env.b.link.offline();
  const theirs = env.b.ws.editCard("d1", "c1", { back: "Rome" }, "cosmetic");
  await confirmed(env.a.ws.editCard("d1", "c1", { back: "Paris!" }, "cosmetic"));
  await confirmed(env.a.ws.deleteCard("d1", "c2"));
  env.b.link.online();
  await confirmed(theirs);
  await sync(env.a, env.b);
  await start(env.a, "s1");
  await confirmed(env.a.ws.deleteDeck("d1"));
  await sync(env.b);
  await lateMark(env);
  after(env.b, "kept", () => env.server.deliverLate());
  assert.equal((await env.b.ws.keepDeck("d1")).code, "unresolved");

  const { ws } = env.b;
  const facts = ["control", "content", "progress"].map((kind) => factsOf(env.server, kind));
  env.b.link.offline();
  assert.equal((await ws.recoverDeck("d1")).code, "not_ready");
  env.b.link.online();
  assert.equal((await ws.recoverDeck("d1", { name: " " })).code, "invalid");
  const from = env.server.writes.length;
  const result = await confirmed(await ws.recoverDeck("d1"));
  assert.equal(result.complete, true);
  assert.deepEqual(result.problems, []);
  assert.ok(env.server.writes.slice(from).every((w) => w.op === "set" && w.path.split("/")[2].startsWith(result.deckId + "~")));
  assert.deepEqual(["control", "content", "progress"].map((kind) => factsOf(env.server, kind)), facts);

  const again = await ws.recoverDeck("d1");
  assert.deepEqual([again.ok, again.already, again.deckId], [true, true, result.deckId]);
  const other = await env.device();
  assert.equal((await other.ws.recoverDeck("d1")).deckId, result.deckId, "also on another device");

  const old = other.ws.get("d1");
  const copy = other.ws.get(result.deckId);
  assert.deepEqual([copy.status, copy.name], ["ready", "Geography (recovered)"]);
  assert.deepEqual(copy.cards.map((c) => [c.id, c.front, c.back, c.distractors, c.conflict]), old.cards.map((c) => [c.id, c.front, c.back, c.distractors, c.conflict]));
  assert.ok(copy.cards.length === 2 && copy.cards[0].conflict);
  assert.ok(copy.cards.every((c) => c.state === null), "mastery starts again");
  // The copy is a deck of its own: it outlives the old one.
  await confirmed(other.ws.addCard(result.deckId, card("c9")));
  const d = await keeper(env);
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
  const last = await fresh(env);
  assert.deepEqual([statusOf(last), statusOf(last, result.deckId), last.get(result.deckId).cards.length], ["purged", "ready", 3]);
  assert.equal((await last.recoverDeck("d1")).code, "purged");
});

test("R9 recovery is offered only where a deletion cannot be settled, and says if cards may be missing", async () => {
  const env = await deletedDeck();
  assert.equal((await env.b.ws.recoverDeck("d1")).code, "deleted");
  assert.equal((await env.b.ws.recoverDeck("nope")).code, "unknown_deck");
  // A deletion that was marked but never finished can still be copied, not once it began.
  await lateMark(env);
  env.server.deliverLate();
  await sync(env.b);
  await confirmed(await env.b.ws.recoverDeck("d1", { name: "Mine" }));
  assert.equal(env.b.ws.list().find((d) => d.name === "Mine").status, "ready");

  // It begins between reading the cards and deciding.
  const env2 = await deletedDeck();
  await lateMark(env2);
  env2.server.deliverLate();
  await sync(env2.b);
  const d = await keeper(env2);
  const { list } = env2.b.link;
  env2.b.link.list = async (collection) => {
    const found = await list(collection);
    if (collection === "app/content") await d.ws.sweep();
    return found;
  };
  assert.equal((await env2.b.ws.recoverDeck("d1")).code, "purged");
  assert.equal((await fresh(env2)).list().length, 1);
});

test("R9 a long name is not cut, and the deck limit and space limits hold", async () => {
  const env = await unresolvedDeck();
  const name = "x".repeat(D.LENGTHS.name);
  const full = await env.device({ capacity: { documents: 1 } });
  assert.equal((await full.ws.recoverDeck("d1")).code, "storage_reserved");
  const result = await confirmed(await env.b.ws.recoverDeck("d1", { name }));
  assert.equal(env.b.ws.get(result.deckId).name, name);
  assert.equal((await env.b.ws.recoverDeck("d1", { name: name + "x" })).code, "invalid");

  const many = await unresolvedDeck();
  // The hidden deck itself does not count.
  for (let i = 0; i < D.LIMITS.decks; i++) await confirmed(many.b.ws.createDeck(deck({ deckId: "x" + i, cards: [] })));
  assert.equal((await many.b.ws.recoverDeck("d1")).code, "limit_decks");
});

/* ---------- R10: reads that overlap with writes and compaction ---------- */

// Reads the collection in pages of `size` in sort-key order, as an adapter may, and
// calls between(n) after page n.
function paged(d, server, size, between) {
  d.link.list = async (collection) => {
    const found = [];
    for (let last = "", n = 1; ; n++) {
      const page = server.paths().filter((p) => p.startsWith(collection + "/")).map((p) => [p, server.peek(p)])
        .filter(([, doc]) => doc.k > last).sort((a, b) => (a[1].k < b[1].k ? -1 : 1)).slice(0, size);
      found.push(...page.map(([p, doc]) => [p.slice(collection.length + 1), doc]));
      if (page.length < size) return found;
      last = page.at(-1)[1].k;
      await between(n, collection);
    }
  };
}

test("R10 a mark that is stored while the restoring device reads is missed safely", async () => {
  // Wherever the mark sorts, it is either seen, or sees the request to restore.
  const seen = new Set();
  for (let devices = 0; devices < 24; devices++) {
    const env = await deletedDeck();
    for (let i = 0; i < devices; i++) await env.device(); // changes the ids that follow
    const facts = factsOf(env.server, "content");
    const d = await keeper(env);
    // The mark was decided on before the request was stored, and is stored during the read.
    const { set } = d.link;
    let store = null;
    d.link.set = (path, doc) => (holds(path, doc, "purged") ? new Promise((resolve) => { store = () => resolve(set(path, doc)); }) : set(path, doc));
    const deletion = d.ws.deleteForever("d1", YES);
    await tick();
    after(env.b, "kept", () => paged(env.b, env.server, 1, async (n, collection) => {
      if (collection === "app/control" && n === 1 + (devices % 3) && store) { store(); store = null; await tick(); }
    }));
    const restored = await env.b.ws.keepDeck("d1");
    assert.equal(store, null, "the mark was stored during a read");
    assert.equal((await deletion).ok, false, "after the request, so it cannot win");
    const ws = await fresh(env);
    assert.equal(statusOf(ws), restored.ok ? "ready" : "unresolved");
    assert.equal(factsOf(env.server, "content"), facts);
    seen.add(restored.ok);
  }
  assert.deepEqual([...seen].sort(), [false, true], "both happened");
});

test("R10 marks merged into a checkpoint during a read are still found", async () => {
  for (const by of ["restore", "erase"]) {
    const env = await deletedDeck();
    // Several deletions and restorations, so that there is something to compact.
    for (let i = 0; i < 3; i++) {
      await confirmed(await env.b.ws.keepDeck("d1"));
      await confirmed(env.b.ws.deleteDeck("d1"));
    }
    const facts = factsOf(env.server, "content");
    const compactor = await env.device({ maintenance: { compaction: true }, ...EAGER });
    const d = await keeper(env);
    let compacted = 0;
    const between = async (n, collection) => {
      if (collection !== "app/control" || compacted) return;
      compacted = -1;
      compacted = (await compactor.ws.compact({ groups: 9 })).removed;
    };
    paged(d, env.server, 2, between);
    const result = by === "restore" ? await d.ws.keepDeck("d1") : await d.ws.deleteForever("d1", YES);
    assert.ok(compacted > 0, "it was compacted meanwhile");
    assert.equal(result.ok, true);
    assert.equal(statusOf(await fresh(env)), by === "restore" ? "ready" : "purged");
    if (by === "restore") assert.equal(factsOf(env.server, "content").length > 0 && statusOf(d.ws), "ready");
    else assert.notEqual(facts, factsOf(env.server, "content"));
  }
});

/* ---------- R11: storage that breaks its contract ---------- */

test("R11 if storage hides a confirmed write, both sides may win; it is noticed, reported and nothing more is removed", async () => {
  const env = await deletedDeck();
  const facts = factsOf(env.server, "content");
  const d = await keeper(env);
  // The deleting device decides on reads without the other's request, which is stored.
  let hiding = false;
  const { list } = d.link;
  d.link.list = async (c) => (await list(c)).filter(([, doc]) => !(hiding && (doc.kept || doc.restored)));
  const { set } = d.link;
  d.link.set = async (path, doc) => {
    if (doc.purged && !doc.begun) { // restored before the mark is stored
      await confirmed(await env.b.ws.keepDeck("d1"));
    }
    await set(path, doc);
    hiding = !doc.begun;
  };
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "deletion_damaged");
  await untouched(env, "deletion_damaged", facts);
  await sync(env.b);
  assert.equal((await env.b.ws.keepDeck("d1")).code, "deletion_damaged");
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "deletion_damaged");
  const result = await confirmed(await env.b.ws.recoverDeck("d1"));
  assert.equal(result.complete, false, "cards may have been removed before it was noticed");
  assert.equal(env.b.ws.get(result.deckId).cards.length, 3);
});

/* ---------- unreadable or outdated marks ---------- */

test("unreadable marks decide nothing: no restoration, no removal, but the cards can be recovered", async () => {
  for (const purged of [{ m: "damaged" }, { m: 1 }, { m: { for: [] } }, { m: { for: "x" } }, { m: { for: ["g"], history: 2 } }]) {
    const env = await deletedDeck();
    const facts = factsOf(env.server, "content");
    // 1 is what a mark looked like before it named its deletions.
    env.server.seed("app/control/d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", purged });
    const d = await keeper(env);
    assert.equal(statusOf(d.ws), "unresolved");
    const before = env.server.writes.length;
    const refused = await d.ws.deleteForever("d1", YES);
    assert.equal(refused.code, "unresolved");
    assert.ok(refused.problems.length, "says that marks are damaged");
    assert.equal((await d.ws.keepDeck("d1")).code, "unresolved");
    assert.equal(env.server.writes.length, before);
    await untouched(env, "unresolved", facts);
    await confirmed(await d.ws.recoverDeck("d1"));
  }
  // On a deck that is not deleted they have no effect.
  const env = await pair();
  env.server.seed("app/control/d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", purged: { m: 1 }, begun: { m: 0 } });
  await untouched(env, "ready", factsOf(env.server, "content"));
});

test("marks that become unreadable while a decision is being made stop it", async () => {
  const spoil = (env) => env.server.seed("app/control/d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", kept: "damaged" });
  const env = await deletedDeck();
  const facts = factsOf(env.server, "content");
  after(env.b, "kept", () => spoil(env));
  assert.equal((await env.b.ws.keepDeck("d1")).code, "unresolved");
  await untouched(env, "unresolved", facts);

  for (const fact of ["purged", "begun"]) {
    const env2 = await deletedDeck();
    const d = await keeper(env2);
    after(d, fact, () => spoil(env2));
    assert.equal((await d.ws.deleteForever("d1", YES)).ok, false);
    assert.equal((await (await keeper(env2)).ws.sweep()).removed, 0);
    assert.equal(factsOf(env2.server, "content"), facts);
  }
});

test("a content document nobody could read counts as a change the user has not seen", async () => {
  const env = await deletedDeck();
  env.server.seed("app/content/d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", cards: "damaged" });
  const d = await keeper(env);
  assert.equal(statusOf(d.ws), "deletion_conflict");
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "deletion_conflict");
  await confirmed(d.ws.deleteDeck("d1"));
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
  assert.deepEqual(pathsOf(env.server, "content"), []);
});

/* ---------- repeated and partial work ---------- */

test("repeated presses change nothing more, one after another or at once", async () => {
  const env = await deletedDeck();
  const facts = factsOf(env.server, "content");
  const results = await Promise.all([env.a, env.b, env.a].map((d) => d.ws.keepDeck("d1")));
  assert.ok(results.some((r) => r.ok));
  for (const r of results) assert.ok(r.ok || r.code === "ready", JSON.stringify(r));
  assert.equal((await env.a.ws.keepDeck("d1")).code, "ready");
  await untouched(env, "ready", facts);

  await sync(env.a);
  await confirmed(env.a.ws.deleteDeck("d1"));
  const d = await keeper(env);
  const deletions = await Promise.all([1, 2, 3].map(() => d.ws.deleteForever("d1", YES)));
  assert.deepEqual(deletions.map((r) => (r.ok ? "ok" : r.code)), ["ok", "purged", "purged"]);
});

test("a partly removed deck cannot be restored or copied; the removal is finished", async () => {
  const env = await deletedDeck();
  await confirmed(await env.b.ws.keepDeck("d1"));
  for (let i = 0; i < 4; i++) await confirmed(env.b.ws.addCard("d1", card("n" + i)));
  await confirmed(env.b.ws.deleteDeck("d1"));
  const count = pathsOf(env.server, "content").length;
  const d = await keeper(env);
  env.server.fail({ op: "delete", after: 2, times: Infinity });
  const result = await d.ws.deleteForever("d1", YES);
  assert.deepEqual([result.ok, result.complete], [true, false]);
  assert.equal(pathsOf(env.server, "content").length, count - 2);
  await sync(env.a);
  assert.equal((await env.a.ws.keepDeck("d1")).code, "purged");
  assert.equal((await env.a.ws.recoverDeck("d1")).code, "purged");
  env.server.heal();
  await (await keeper(env)).ws.sweep();
  assert.deepEqual(pathsOf(env.server, "content"), []);
});

/* ---------- compaction ---------- */

test("compaction keeps every record that settles a deletion or restoration", async () => {
  const env = await deletedDeck();
  await lateMark(env);
  await confirmed(await env.b.ws.keepDeck("d1"));
  await confirmed(env.b.ws.deleteDeck("d1"));
  const before = factsOf(env.server, "control");
  const d = await keeper(env, EAGER);
  assert.ok((await d.ws.compact({ groups: 9 })).removed > 0);
  assert.equal(pathsOf(env.server, "control").length, 1);
  assert.equal(factsOf(env.server, "control"), before, "what the deletions had seen included");
  // The old mark arrives only now, and is still void.
  env.server.deliverLate();
  assert.equal(statusOf(await fresh(env)), "deleted");
  await confirmed(await env.a.ws.keepDeck("d1"));
  await (await keeper(env, EAGER)).ws.compact({ groups: 9 });
  assert.equal(statusOf(await fresh(env)), "ready");
});

test("an unsettled deck's documents are left as they are, also the damaged and contradictory ones", async () => {
  const pending = async () => {
    const env = await deletedDeck();
    await lateMark(env);
    env.server.deliverLate();
    return env;
  };
  const restoring = async () => {
    const env = await deletedDeck();
    failing(env.b, "restored", "refused");
    await env.b.ws.keepDeck("d1");
    return env;
  };
  for (const [make, status] of [[unresolvedDeck, "unresolved"], [pending, "purge_pending"], [restoring, "restoring"]]) {
    const env = await make();
    const before = env.server.paths().filter((p) => p.includes("/d1~"));
    const d = await env.device({ maintenance: { compaction: true }, ...EAGER });
    assert.equal(statusOf(d.ws), status);
    await d.ws.compact({ groups: 9 });
    assert.deepEqual(env.server.paths().filter((p) => p.includes("/d1~")), before, status);
  }
});

/* ---------- the rules, fact by fact ---------- */

test("where a deletion stands follows from the facts alone", () => {
  const record = (seen = {}) => ({ date: "2027-03-05", name: "G", seen });
  const content = { cards: { c1: { text: { set: { t1: { front: "Q", back: "A" } } } } } };
  const t1 = { t1: 1 };
  const [g, h] = [{ g: record(t1) }, { h: record(t1) }];
  const m = { m: { for: ["g"] } };
  const cases = [
    [null, {}],
    [null, { purged: m }], // a mark without its deletion
    ["deleted", { deletions: g }],
    ["deletion_conflict", { deletions: { g: record() } }],
    ["restoring", { deletions: g, kept: { g: 1 } }],
    [null, { deletions: g, kept: { g: 1 }, restored: { g: 1 } }],
    ["deleted", { deletions: { ...g, ...h }, kept: { g: 1 }, restored: { g: 1 } }],
    ["deleted", { deletions: { ...g, ...h }, kept: { g: 1 }, restored: { g: 1 }, purged: m }],
    ["purge_pending", { deletions: g, purged: m }],
    ["unresolved", { deletions: { g: record() }, purged: m }],
    ["unresolved", { deletions: g, kept: { g: 1 }, purged: m }],
    // A mark that also names a restored or an unknown deletion.
    ["deleted", { deletions: { ...g, ...h }, restored: { g: 1 }, purged: { m: { for: ["g", "h"] } } }],
    ["unresolved", { deletions: g, purged: { m: { for: ["g", "x"] } } }],
    // Another deletion of the deck is being restored: the user decides, once.
    ["unresolved", { deletions: { ...g, ...h }, kept: { h: 1 }, purged: m }],
    ["purge_pending", { deletions: { g: record({ ...t1, h: 1 }), ...h }, kept: { h: 1 }, purged: m }],
    ["purged", { deletions: g, purged: m, begun: { m: 1 } }],
    ["purged", { deletions: g, kept: { g: 1 }, purged: m, begun: { m: 1 } }], // the request came too late
    ["deletion_damaged", { deletions: g, purged: m, begun: { m: 1 }, restored: { g: 1 } }],
    ["deletion_damaged", { deletions: g, begun: { m: 1 } }],
    ["deletion_damaged", { deletions: g, purged: { m: null }, begun: { m: 1 } }],
  ];
  for (const [state, control] of cases) assert.equal(R.deletion(content, control)?.state ?? null, state, JSON.stringify(control));
  // With unreadable marks nothing that is open is certain, and nothing else changes.
  for (const [state, control] of cases) {
    const expected = [null, "purged", "deletion_damaged"].includes(state) ? state : "unresolved";
    assert.equal(R.deletion(content, control, { damaged: true })?.state ?? null, expected, JSON.stringify(control));
  }
  assert.equal(R.removable(content, { deletions: g, restored: { g: 1 } }, m.m), false, "restored, though the request is missing");
  assert.equal(R.historyGone({ purged: { m: { for: ["g"], history: true } } }), false, "a mark alone decides nothing");
  assert.equal(R.historyGone({ purged: { m: { for: ["g"], history: true } }, begun: { m: 1 } }), true);
});

/* ---------- the reads that decide ---------- */

test("a request to restore that storage does not hold settles nothing", async () => {
  const env = await deletedDeck();
  const { set } = env.b.link;
  env.b.link.set = async (path, doc) => (doc.kept ? undefined : set(path, doc)); // confirmed, but not there
  assert.equal((await env.b.ws.keepDeck("d1")).code, "interrupted");
  assert.ok(!env.server.paths().some((p) => env.server.peek(p).restored));
  assert.equal(statusOf(await fresh(env)), "deleted");
});

// Calls work() just before the nth reading of the marks by this device.
function beforeRead(d, nth, work) {
  const { list } = d.link;
  let count = 0;
  d.link.list = async (collection) => {
    if (collection === "app/control" && ++count === nth) await work();
    return list(collection);
  };
}

test("removal does not begin if the last reading shows a request to restore or an unreadable mark", async () => {
  const put = (env, facts) => env.server.seed("app/control/d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", ...facts });
  for (const [kept, expected] of [[(ids) => Object.fromEntries(ids.map((id) => [id, 1])), "unresolved"], [() => "damaged", "unresolved"]]) {
    const env = await deletedDeck();
    const facts = factsOf(env.server, "content");
    const [deletion] = pathsOf(env.server, "control").map((p) => env.server.peek(p).deletions).filter(Boolean);
    const d = await keeper(env);
    beforeRead(d, 3, () => put(env, { kept: kept(Object.keys(deletion)) })); // before the mark, after it, and then
    assert.equal((await d.ws.deleteForever("d1", YES)).code, expected);
    await untouched(env, expected, facts);
  }
});

for (const nth of [1, 2]) test(`a request to restore that is only just being stored is not settled on the same reading (${nth})`, async () => {
  const env = await deletedDeck();
  const [g] = pathsOf(env.server, "control").flatMap((p) => Object.keys(env.server.peek(p).deletions || {}));
  const seed = (id, facts) => env.server.seed(`app/control/d1~${id}`, { schemaVersion: 1, deckId: "d1", k: `000000~${id}`, ...facts });
  const d = await keeper(env);
  const c = await env.device();
  const { list } = c.link;
  let hear = null;
  c.link.subscribe = (collection, change) => { if (collection === "app/control") hear = change; return () => {}; };
  c.ws.watch();
  await tick();
  // It hears of the request before storage holds it, and a mark is stored meanwhile.
  hear("d1~y-1", { schemaVersion: 1, deckId: "d1", k: "000000~y-1", kept: { [g]: 1 } });
  assert.equal(statusOf(c.ws), "restoring");
  let reads = 0;
  c.link.list = async (collection) => {
    if (collection !== "app/control" || ++reads !== nth) return list(collection);
    seed("a-1", { purged: { m: { for: [g] } } }); // this read is already past it
    seed("y-1", { kept: { [g]: 1 } });
    return (await list(collection)).filter(([id]) => id !== "d1~a-1");
  };
  c.ws.watch();
  await tick();
  assert.ok(!env.server.paths().some((p) => env.server.peek(p).restored));
  if (nth === 1) assert.equal((await d.ws.deleteForever("d1", YES)).code, "unresolved");
  else assert.equal(reads, 1, "storage does not hold the request, so there is nothing to settle");
});

test("a device that stays open finishes a restoration when the app is used again", async () => {
  const env = await deletedDeck();
  const c = await env.device();
  let resume = null;
  c.link.onResume = (callback) => { resume = callback; return () => {}; };
  c.ws.watch();
  failing(env.b, "restored", "refused");
  assert.equal((await env.b.ws.keepDeck("d1")).code, "interrupted");
  await resume();
  await tick();
  assert.equal(statusOf(await fresh(env)), "ready");
});

test("restoring one of two deletions made apart says that the deck is still deleted", async () => {
  const env = await pair();
  env.b.link.offline();
  const other = env.b.ws.deleteDeck("d1");
  await confirmed(env.a.ws.deleteDeck("d1"));
  after(env.a, "kept", async () => { env.b.link.online(); await confirmed(other); });
  assert.equal((await env.a.ws.keepDeck("d1")).code, "deleted");
  assert.equal(statusOf(env.a.ws), "deleted");
  await confirmed(await env.a.ws.keepDeck("d1"));
  assert.equal(statusOf(await fresh(env)), "ready");
});

test("a new confirmation is asked for if more changed since an unresolved deck was shown", async () => {
  const env = await pair();
  await confirmed(env.a.ws.deleteDeck("d1"));
  const c = await env.device();
  await confirmed(await c.ws.keepDeck("d1"));
  await sync(env.a);
  env.a.link.offline();
  const unseen = env.a.ws.addCard("d1", card("c9"));
  await confirmed(c.ws.deleteDeck("d1"));
  const late = await keeper(env);
  const arrive = failing(late, "purged", "late");
  await late.ws.deleteForever("d1", YES);
  await arrive();
  const ids = pathsOf(env.server, "control").flatMap((p) => Object.keys(env.server.peek(p).deletions || {}));
  env.server.seed("app/control/d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", kept: Object.fromEntries(ids.map((id) => [id, 1])) });
  const d = await keeper(env);
  assert.equal(statusOf(d.ws), "unresolved");
  env.a.link.online();
  await confirmed(unseen);
  const before = env.server.writes.length;
  assert.equal((await d.ws.deleteForever("d1", YES)).code, "deletion_conflict");
  assert.equal(env.server.writes.length, before, "nothing was written");
  assert.equal((await d.ws.deleteForever("d1", YES)).ok, true);
});

test("recovery leaves damaged entries behind and says so", async () => {
  const env = await unresolvedDeck();
  env.server.seed("app/content/d1~x-1", { schemaVersion: 1, deckId: "d1", k: "000000~x-1", cards: { c1: { excerpt: { set: { e1: null } }, add: { a1: "x" } }, c8: { text: { set: { t1: { front: 1 } } } } } });
  const { ws } = await keeper(env);
  const result = await confirmed(await ws.recoverDeck("d1"));
  assert.equal(result.complete, false);
  assert.ok(result.problems.length);
  const copy = (await fresh(env)).get(result.deckId);
  assert.deepEqual([copy.status, copy.problems, copy.cards.length], ["ready", [], 3]);
});
