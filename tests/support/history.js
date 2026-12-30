// Random but repeatable study on three simulated devices.
"use strict";
const { WRONG, deck, tick, world, confirmed, sync } = require("./world.js");

const seeded = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// Three devices study, rate, edit, delete and restore, sometimes offline, with wrong
// clocks and dates. Returns every document they stored.
async function randomHistory(seed) {
  const random = seeded(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const env = world();
  const devices = [];
  for (let i = 0; i < 3; i++) devices.push(await env.device());
  await confirmed(devices[0].ws.createDeck(deck()));
  await sync(...devices);
  devices.forEach((d) => { d.clock.skew = Math.floor(random() * 1e6) - 5e5; });
  for (let step = 0; step < 45; step++) {
    const d = pick(devices);
    const { ws } = d;
    d.clock.date = "2027-03-" + String(5 + Math.floor(step / 9) + Math.floor(random() * 2)).padStart(2, "0");
    const active = ws.activeSession("d1");
    const id = pick(["c1", "c2", "c3"]);
    const act = random();
    if (act < 0.1) d.link.offline();
    else if (act < 0.25) { d.link.online(); await tick(); await ws.sync(); }
    else if (act < 0.3) ws.editCard("d1", id, { back: pick(["Paris", "Rome"]), distractors: WRONG, distractorsReviewed: true }, pick(["cosmetic", "substantive"]));
    else if (act < 0.32) ws.deleteDeck("d1");
    else if (act < 0.34) await ws.keepDeck("d1");
    else if (!active || act < 0.4) ws.startSession("d1", { id: "s" + step, mode: pick(["classic", "choice"]), endCurrent: true });
    else if (act < 0.45) ws[pick(["completeSession", "endSession"])](active.id);
    else if (act < 0.55) ws.moveTo(active.id, Math.floor(random() * active.cards.length));
    else if (act < 0.7) ws.rateAnswer(active.id, id, pick(["again", "hard", "good", "easy"]));
    else ws.recordAssessment(active.id, id, active.mode === "choice" ? { selected: Math.floor(random() * 4) } : { rating: pick(["again", "hard", "good", "easy"]) });
    await tick();
  }
  devices.forEach((d) => d.link.online());
  for (const d of devices) await d.ws.flush();
  return env;
}

module.exports = { seeded, randomHistory };
