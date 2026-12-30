// What the import and export screens say (src/ui/transfer-model.js), without a browser.
// DCK-04, IE-05, IE-07, IE-09. The figures come from the application's own workspace.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../src/ui/transfer-model.js");
const { saveView, SLOW } = require("../src/ui/save-model.js");
const { world, pair, deck, card, confirmed, fresh, neverOverwritten } = require("./support/world.js");
const { exported, planned, add, added, study } = require("./support/imports.js");

test.afterEach(neverOverwritten);

const status = (level, share = 0.5, documents = 0) => ({ usage: { level, share }, imports: { unfinished: { documents, decks: [] } } });

test("IE-09 text about room speaks of the import, and says that cards can be added by hand exactly while they can", async () => {
  const source = await world(700).device();
  await confirmed(source.ws.createDeck(deck()));
  const text = await exported(source.ws);
  const env = world(500);
  await confirmed((await env.device()).ws.createDeck(deck({ deckId: "own", name: "Own" })));
  const used = env.server.paths().length;
  for (const [share, hand] of [[0.7, true], [0.79, true], [0.85, true], [0.92, false], [0.97, false]]) {
    const ws = await fresh(env, { capacity: { documents: used / share } });
    const result = await add(ws, text);
    assert.equal(result.code, "storage_restricted", String(share));
    const said = M.importProblem(result, ws.status());
    assert.match(said.title, /for this import/);
    assert.equal(/You can still create decks and add cards yourself/.test(said.text), hand, `${share}: ${said.text}`);
    assert.doesNotMatch(said.text, /can't be added|no decks or cards/i);
    assert.match(said.text, /leave 20% of it free/);
    assert.equal(/Choose fewer/.test(said.text), share < 0.8, "fewer decks only help below the limit");
    // The sentence is true.
    const own = ws.addCard("own", card(`x${Math.round(share * 100)}`));
    assert.equal(own.ok, hand);
    if (own.ok) {
      await confirmed(own);
      await env.server.delete(env.server.paths().at(-1)); // the same room for the next one
    }
    assert.equal(ws.status().imports.unfinished.documents, 0);
  }
});

test("IE-09 the other limits of imports have words of their own, none of which stops work by hand", () => {
  for (const code of ["limit_unfinished_imports", "limit_imports"]) for (const waiting of [0, 3]) {
    const said = M.importProblem({ code }, status("ok", 0.1, waiting));
    assert.match(said.text, /You can still create decks and add cards yourself/);
    assert.match(said.text, /Nothing was imported/);
  }
  assert.match(M.importProblem({ code: "limit_unfinished_imports" }, status("ok", 0.1, 0)).title, /too much for one import/);
  assert.match(M.importProblem({ code: "limit_unfinished_imports" }, status("ok", 0.1, 5)).title, /not finished/);
  assert.match(M.importProblem({ code: "storage_restricted", begun: true, share: 0.965, limit: 0.96 }, status("restricted", 0.95, 5)).title, /finish this import/);
  assert.match(M.importProblem({ code: "storage_restricted" }, status("full")).title, /Your storage is full/);
});

test("every way in which an export, a file or an import can fail has words of its own, and an import that can go on says how", () => {
  const texts = new Set();
  const own = (said, code) => {
    assert.ok(said.title && !/undefined|null|NaN/.test(said.title + said.text), code);
    assert.ok(!texts.has(said.title + said.text), `${code} says the same as another`);
    texts.add(said.title + said.text);
  };
  for (const code of ["changing", "not_ready", "read_only", "unknown_deck", "nothing_to_export", "too_large", "something_new"]) own(M.exportProblem({ code }), code);
  for (const code of ["too_large", "unreadable", "unsupported", "unsaved_work", "newer_version", "damaged", "incomplete", "invalid", "not_ready", "disabled", "something_new"]) {
    const said = M.fileProblem({ code });
    own(said, code);
    assert.match(said.text, /Nothing was imported/);
  }
  for (const code of ["changed", "not_compared", "storage_full", "not_saved", "not_ready", "stopped", "interrupted", "revoked", "import_damaged", "busy", "limit_decks", "too_large", "altered", "something_new"]) own(M.importProblem({ code }, status("ok", 0.1, 2)), code);
  for (const code of ["storage_full", "not_saved", "not_ready", "stopped", "interrupted"]) assert.ok(M.importProblem({ code }, status("ok")).again, code);
  assert.doesNotMatch(M.importProblem({ code: "interrupted" }, status("ok")).text, /Nothing was imported|unchanged/, "not certain, so it isn't claimed");
  for (const code of ["damaged", "undecided", "incomplete", "contradictory", "too_large", "deleted_for_good"]) assert.notEqual(M.reasonOf(code), M.reasonOf("other"));
  for (const code of ["constructor", "__proto__", "toString"]) assert.equal(M.reasonOf(code), M.reasonOf("other"), "a code from a file is only looked up");
});

test("IE-05 the preview says what each deck would change; only new decks are chosen at first", async () => {
  const source = await pair();
  const old = await exported(source.a.ws);
  const env = world(500);
  const { ws } = await env.device();
  let plan = await planned(ws, old);
  assert.deepEqual(M.preselected(plan), ["d1"]);
  assert.deepEqual(M.deckLines(plan.decks[0]), { kind: "add", lines: ["New here: 3 cards, 0 sessions, 0 answers."], warnings: [], conflicts: 0 });
  await added(ws, old);
  plan = await planned(ws, old);
  assert.deepEqual([M.preselected(plan), M.deckLines(plan.decks[0]).kind], [[], "none"]);

  await confirmed(ws.editCard("d1", "c1", { front: "Mine?" }, "cosmetic"));
  await confirmed(source.a.ws.editCard("d1", "c1", { front: "Theirs?" }, "cosmetic"));
  await confirmed(source.a.ws.deleteCard("d1", "c2"));
  await confirmed(source.a.ws.addCard("d1", card("c4")));
  await study(source.a, "d1", "s1", { c3: "good" });
  await confirmed(source.a.ws.renameDeck("d1", "Capitals"));
  plan = await planned(ws, await exported(source.a.ws));
  const { kind, lines, warnings, conflicts } = M.deckLines(plan.decks[0], { unfinished: true });
  assert.deepEqual([kind, conflicts, M.preselected(plan)], ["update", 1, []]);
  assert.deepEqual(lines, ["Already here. This would change: 1 new answer, 1 new session, 1 card added, 1 card deleted.", "Its name would become “Capitals”."]);
  assert.match(warnings[0], /1 card was changed differently here and in the file\. Every version is kept/);
  assert.match(warnings[1], /was not finished/);

  await confirmed(ws.deleteDeck("d1"));
  plan = await planned(ws, await exported(source.a.ws));
  assert.match(M.deckLines(plan.decks[0]).lines[0], /Restore it under Deleted decks first/);
});

test("the save status never calls everything saved while an import is under way, and says when it waits", () => {
  const view = (running, more = {}) => saveView({ access: "ready", persistent: true, status: { unsaved: 0, failures: [], retrying: 0, waitingMs: 0, reachable: true, held: 0, imports: { running }, ...more } });
  const running = { saved: 3, total: 12, stopping: false, retrying: false, waitingMs: 0 };
  assert.equal(view(null).text, "All changes saved");
  assert.deepEqual([view(running).level, view(running).text], ["pending", "Importing… 3 of 12 parts stored. Keep the app open."]);
  for (const slow of [{ retrying: true }, { waitingMs: SLOW }]) {
    const found = view({ ...running, ...slow });
    assert.deepEqual([found.level, found.retry, found.attention], ["delayed", true, true]);
  }
  assert.equal(view(running, { unsaved: 1 }).text, "Saving… Keep the app open.", "the user's own work comes first");
  assert.equal(view(running, { failures: [{ code: "quota_exceeded" }] }).level, "failed");
  assert.equal(M.runningText({ ...running, saved: 0, total: 0 }, SLOW), "Checking once more…");
  assert.match(M.runningText({ ...running, saved: 12 }, SLOW), /All parts are stored\. Checking/);
  assert.match(M.runningText({ ...running, waitingMs: SLOW }, SLOW), /isn't answering/);
  assert.equal(M.runningText({ ...running, stopping: true }, SLOW), "Stopping…");
});

test("a file gets a plain name, whatever the deck is called", () => {
  for (const [name, wanted] of [[null, "library"], ["Tide words, revised", "tide-words-revised"], ["../../x<y>", "x-y"], ["日本語", "deck"], ["", "deck"], ["É".repeat(80), "e".repeat(1)]]) {
    const made = M.fileName(name);
    assert.match(made, /^flashcards-[a-z0-9-]{1,40}$/);
    if (wanted !== "e") assert.equal(made, `flashcards-${wanted}`);
  }
});
