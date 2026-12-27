// What the deck screens show (src/ui/model.js), without a browser. DCK-01, DCK-02, DCK-05, Q-50.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { deckView, library, arrange, nameProblem, cardProblem, refusal } = require("../src/ui/model.js");
const { world, pair, confirmed, deck, card, start, rate, sync, neverOverwritten } = require("./support/world.js");

const TODAY = "2027-03-05";

test("a deck shows card states, due counts and the last study date", async () => {
  const { a } = await pair();
  const before = deckView(a.ws, "d1", TODAY);
  assert.deepEqual({ ...before.progress }, { mastered: 0, learning: 0, new: 3, due: 0, next: null, last: null });
  await start(a, "s1");
  await rate(a, "s1", "c1", "good");
  await rate(a, "s1", "c2", "again");
  const after = deckView(a.ws, "d1", TODAY).progress;
  assert.deepEqual([after.learning, after.new, after.due, after.next, after.last], [2, 1, 1, TODAY, TODAY]);
  assert.equal(deckView(a.ws, "d1", "2027-03-06").progress.due, 2, "a new day changes what is due");
  neverOverwritten();
});

test("missing or damaged progress is never shown as zero progress", async () => {
  const env = world();
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck()));
  for (const path of env.server.paths().filter((path) => path.startsWith("app/progress/"))) await env.server.delete(path);
  const b = await env.device();
  assert.equal(deckView(b.ws, "d1", TODAY).status, "progress_missing");
  assert.equal(deckView(b.ws, "d1", TODAY).progress, null);
  assert.equal(library(b.ws, TODAY).own[0].count, 3, "the cards are still counted");
});

test("deleted decks leave the list, with their card count, and changes made since are counted", async () => {
  const { a, b } = await pair();
  b.link.offline();
  b.ws.addCard("d1", card("c4"));
  await confirmed(a.ws.deleteDeck("d1"));
  const gone = library(a.ws, TODAY);
  assert.deepEqual([gone.own.length, gone.deleted.length], [0, 1]);
  assert.deepEqual([gone.deleted[0].name, gone.deleted[0].count, gone.deleted[0].date, gone.deleted[0].status], ["Geography", 3, TODAY, "deleted"]);
  b.link.online();
  await b.ws.flush();
  await sync(a);
  assert.equal(library(a.ws, TODAY).deleted[0].status, "deletion_conflict");
  assert.ok(library(a.ws, TODAY).deleted[0].unseen > 0);
});

test("a deck whose cards cannot be read is listed apart", async () => {
  const env = world();
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck()));
  await start(a, "s1");
  await rate(a, "s1", "c1");
  for (const path of env.server.paths().filter((path) => path.startsWith("app/content/"))) await env.server.delete(path);
  const b = await env.device();
  const seen = library(b.ws, TODAY);
  assert.deepEqual([seen.own.length, seen.unreadable.map((one) => one.status)], [0, ["content_missing"]]);
});

test("search ignores case and composed or decomposed letters; sorting works in both groups", () => {
  const one = (name, count, due, last, created = "2027-01-01") => ({ name, count, created, progress: { due, last } });
  const decks = [one("Zoology", 5, 0, "2027-02-01"), one("Año nuevo", 9, 4, null, "2027-03-01"), one("Biology", 7, 2, "2027-02-20")];
  const names = (filter) => arrange(decks, filter).map((deck) => deck.name);
  assert.deepEqual(names({ search: " AN\u0303O " }), ["Año nuevo"]);
  assert.deepEqual(names({ search: "ano" }), [], "accents count");
  assert.deepEqual(names({ search: "x" }), []);
  assert.deepEqual(names({}), ["Año nuevo", "Biology", "Zoology"]);
  assert.deepEqual(names({ sort: "name" }), ["Año nuevo", "Biology", "Zoology"]);
  assert.deepEqual(names({ sort: "cards" }), ["Año nuevo", "Biology", "Zoology"]);
  assert.deepEqual(names({ sort: "due" }), ["Año nuevo", "Biology", "Zoology"]);
  const samples = [{ name: "B", count: 1 }, { name: "A", count: 2 }];
  assert.deepEqual(["recent", "due", "name", "cards"].map((sort) => arrange(samples, { sort }).map((deck) => deck.name).join("")), ["BA", "BA", "AB", "AB"]);
});

test("typed text is checked and never shortened", () => {
  const options = ["Lyon", "Nice", "Lille"];
  const field = (draft) => cardProblem({ front: "Q", back: "Paris", options, ...draft })?.field ?? null;
  assert.equal(field({}), null);
  assert.equal(field({ options: ["", "", ""] }), null);
  assert.equal(field({ front: "" }), "front");
  assert.equal(field({ back: "" }), "back");
  assert.equal(field({ options: ["Lyon", "", "Lille"] }), "option-1");
  assert.equal(field({ options: ["Lyon", "Nice", "Lyon"] }), "option-2");
  assert.equal(field({ options: ["Paris", "Nice", "Lyon"] }), "option-0");
  assert.equal(field({ back: "MW", options: ["mW", "kW", "GW"] }), null, "capitals can carry meaning");
  assert.equal(field({ back: "C", options: ["C++", "C#", "D"] }), null);
  assert.equal(field({ front: "😀".repeat(300) }), null, "characters, not code units");
  assert.equal(field({ front: "😀".repeat(301) }), "front");
  assert.equal(field({ back: "x".repeat(501) }), "back");
  assert.equal(nameProblem("x".repeat(80)), null);
  assert.match(nameProblem("x".repeat(81)), /81 characters/);
  assert.ok(nameProblem(""));
});

test("every refusal has words of its own", () => {
  const workspace = fs.readFileSync(path.join(__dirname, "../src/storage/workspace.js"), "utf8");
  const codes = ["limit_cards", "limit_size", "limit_decks", "storage_restricted", "storage_reserved", "not_ready", "read_only", "conflict", "unknown_card", "unknown_deck"];
  for (const code of codes) {
    assert.ok(workspace.includes(`"${code}"`), `${code} still exists`);
    assert.doesNotMatch(refusal({ code }), /isn't possible|_/, code);
  }
  assert.match(refusal({ code: "deleted" }), /deleted or restored/);
  assert.match(refusal({ code: "invalid", problems: ["front is longer."] }), /front is longer/);
});

// UX-02: 4.5:1 for text, 3:1 for control borders and card states (WCAG 2.2 AA).
test("the approved colours have enough contrast in both appearances", () => {
  const css = fs.readFileSync(path.join(__dirname, "../src/ui/styles.css"), "utf8");
  const blocks = [...css.matchAll(/color-scheme: (light|dark);([^}]*)\}/g)].map(([, name, body]) => [name, Object.fromEntries([...body.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))]);
  assert.equal(blocks.length, 3);
  assert.deepEqual(blocks[1], blocks[2], "both dark blocks are the same");
  const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [name, c] of blocks) {
    for (const [text, back] of [["ink", "bg"], ["ink", "surface"], ["ink", "sunken"], ["muted", "bg"], ["muted", "surface"], ["muted", "sunken"], ["accent", "surface"], ["accent", "bg"], ["accent", "accent-soft"],
      ["accent-ink", "accent"], ["danger", "surface"], ["danger", "sunken"], ["warn-text", "surface"], ["warn-text", "bg"], ["bg", "ink"]]) assert.ok(ratio(c[text], c[back]) >= 4.5, `${name}: ${text} on ${back} ${ratio(c[text], c[back]).toFixed(2)}`);
    for (const back of ["bg", "surface"]) assert.ok(ratio(c["line-strong"], c[back]) >= 3, `${name}: borders on ${back} ${ratio(c["line-strong"], c[back]).toFixed(2)}`);
  }
});
