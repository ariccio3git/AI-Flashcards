// Shared by the storage tests: simulated devices on one in-memory store. Dates, clock
// times, ids and timers are fixed or run by each test.
"use strict";
const assert = require("node:assert");
const { createMemoryAdapter } = require("../../src/storage/memory-adapter.js");
const { createWorkspace } = require("../../src/storage/workspace.js");

const WRONG = ["Lyon", "Nice", "Lille"];
const card = (id = "c1", extra = {}) => ({ id, front: `Question ${id}?`, back: "Paris", distractors: WRONG.slice(), ...extra });
const deck = (extra = {}) => ({ deckId: "d1", name: "Geography", cards: [card("c1"), card("c2"), card("c3")], ...extra });
const tick = () => new Promise((resolve) => setImmediate(resolve));

const servers = [];
// D-06: whatever a test does, no path ever holds two different documents.
const neverOverwritten = () => {
  for (const server of servers.splice(0)) assert.deepEqual(server.overwrites, []);
};

// first: where device numbers start, so that two worlds do not make the same ids.
function world(first = 0) {
  const server = createMemoryAdapter();
  servers.push(server);
  let seeds = first;
  let time = 1000;
  // A device is one running instance. `clock.skew` moves its clock time.
  async function device(options = {}) {
    let seed = ++seeds * 7919;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const clock = { date: options.date || "2027-03-05", skew: 0 };
    const timers = [];
    const link = server.device();
    const ws = createWorkspace({
      adapter: link, today: () => clock.date, now: () => ++time + clock.skew, random, appVersion: "1.0.0",
      delay: (work) => { timers.push(work); }, ...options,
    });
    await ws.load();
    // Runs what is waiting for a timer: repeated writes, upkeep.
    const wait = async () => { for (const work of timers.splice(0)) await work(); await tick(); };
    return { ws, link, clock, wait };
  }
  return { server, device };
}

// Two devices that both hold one saved deck.
async function pair(cards) {
  const env = world();
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck(cards ? { cards } : {})));
  const b = await env.device();
  return { ...env, a, b };
}

async function confirmed(result) {
  assert.equal(result.ok ?? ["recorded", "rated"].includes(result.status), true, JSON.stringify(result));
  assert.equal(await result.saved, "confirmed");
  return result;
}
// For a save whose first attempt fails: lets the timer run, then expects success.
async function retried(device, result) {
  await tick();
  await device.wait();
  return confirmed(result);
}
const sync = async (...devices) => { for (const d of devices) await d.ws.sync(); };
// What a new instance sees: the stored data only.
const fresh = async (env, options) => (await env.device(options)).ws;
const cardOf = (ws, id = "c1", deckId = "d1") => ws.get(deckId).cards.find((c) => c.id === id);
const statusOf = (ws, deckId = "d1") => ws.list().find((d) => d.deckId === deckId)?.status;
const start = async (d, id, mode = "classic", extra = {}) => confirmed(d.ws.startSession("d1", { id, mode, ...extra }));
const rate = async (d, sessionId, cardId, rating = "good") => confirmed(d.ws.recordAssessment(sessionId, cardId, { rating }));
const totals = (ws) => ws.history("d1").totals;
// The selected index of the right or a wrong option.
const option = (d, sessionId, cardId, right = true) => d.ws.session(sessionId).cards
  .find((c) => c.cardId === cardId).options.findIndex((text) => (text === "Paris") === right);
// Everything a user can see of a deck, for comparing devices.
const visible = (ws) => JSON.parse(JSON.stringify({ deck: ws.get("d1"), history: ws.history("d1"), session: ws.activeSession("d1") }));

module.exports = {
  WRONG, card, deck, tick, world, pair, confirmed, retried, sync, fresh, cardOf, statusOf, start, rate, totals, option, visible, neverOverwritten,
};
