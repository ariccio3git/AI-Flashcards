// Shared by the tests of deck export and import (DCK-04): files made and added by the
// application's own workspace, on simulated devices and storage.
"use strict";
const assert = require("node:assert/strict");
const { tick, confirmed } = require("./world.js");

const plain = (value) => JSON.parse(JSON.stringify(value));
const AREA = "app/import/";

// Everything a user can see of every deck, without the note that it was imported.
const shown = (ws) => plain(ws.list().map((entry) => entry.deckId).sort().map((deckId) => {
  const { imports, ...deck } = ws.get(deckId);
  return { entry: ws.list().find((one) => one.deckId === deckId), deck, history: ws.history(deckId), session: ws.activeSession(deckId) };
}));

async function exported(ws, options) {
  const made = await ws.exportDecks(options);
  assert.equal(made.ok, true, JSON.stringify(made));
  return made.text;
}
async function planned(ws, text) {
  const result = await ws.planImport(text);
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.plan;
}
const offered = (plan) => plan.decks.filter((deck) => !deck.refusal).map((deck) => deck.deckId);
// Adds everything the file has to offer. Resolves to the result, or null if that is nothing.
async function add(ws, text, options = {}) {
  const plan = await planned(ws, text);
  const decks = options.decks || offered(plan);
  return decks.length ? ws.importDecks(plan, { compared: true, ...options, decks }) : null;
}
async function added(ws, text, options) {
  const result = await add(ws, text, options);
  assert.equal(result === null || result.ok, true, JSON.stringify(result));
  return result;
}
// Lets everything that can go on go on.
const rest = async (times = 30) => { for (let i = 0; i < times; i++) await tick(); };
const parts = (server) => server.paths().filter((path) => path.startsWith(AREA) && !path.startsWith(`${AREA}~`));
const records = (server) => server.paths().filter((path) => path.startsWith(`${AREA}~`));
const writesTo = (server, prefix) => server.writes.filter(({ op, path }) => op === "set" && path.startsWith(prefix)).length;
const deletes = (server) => server.writes.filter(({ op }) => op === "delete").map(({ path }) => path);
const study = async (device, deckId, id, ratings) => {
  await confirmed(device.ws.startSession(deckId, { id, mode: "classic", endCurrent: true }));
  for (const [cardId, rating] of Object.entries(ratings)) await confirmed(device.ws.recordAssessment(id, cardId, { rating }));
};

module.exports = { AREA, plain, shown, exported, planned, offered, add, added, rest, parts, records, writesTo, deletes, study };
