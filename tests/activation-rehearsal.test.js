// What the package would do if the owner approved automatic compaction for Claude (Q-49,
// docs/storage.md "Activation"). The change below is made only in a temporary copy, on
// SIMULATED storage: the repository and every package that build.js makes stay locked, and
// nothing here shows how the real platform behaves.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { build, write } = require("../deploy/claude/build.js");
const { createArtifactAdapter } = require("../src/storage/artifact-adapter.js");
const { createWorkspace } = require("../src/storage/workspace.js");
const { createPlatform } = require("./support/platform.js");
const { EDGE, STAND_IN, serve, launch, sleep } = require("./support/edge.js");
const { confirmed } = require("./support/world.js");

// The whole change to the app's own files. Permanent deletion gets neither the approval
// nor the switch.
const ACTIVATION = {
  "storage/artifact-adapter.js": ["{ compaction: false, purge: false }", "{ compaction: true, purge: false }"],
  "ui/app.js": ["appVersion: VERSION, reservedDeckIds: SAMPLE_IDS,", "appVersion: VERSION, reservedDeckIds: SAMPLE_IDS, maintenance: { compaction: true, automatic: true },"],
};
function activated() {
  const made = build();
  for (const [name, [from, to]] of Object.entries(ACTIVATION)) {
    const text = made.files.get(name);
    assert.equal(text.split(from).length, 2, name);
    made.files.set(name, text.replace(from, () => to));
  }
  return made;
}

const open = async (docs, uid, today) => {
  const sim = createPlatform();
  for (const [key, value] of docs) sim.docs.set(key, value);
  const ws = createWorkspace({ adapter: await createArtifactAdapter({ claude: sim.page(uid).claude }), today: () => today, appVersion: "0.1.0" });
  await ws.load();
  return { ws, docs: sim.docs };
};
// Everything a user can see, read by today's locked code.
const facts = async (docs, uid) => {
  const { ws } = await open(docs, uid, "2026-12-29");
  return JSON.parse(JSON.stringify(["tide", "salt", "gone"].map((id) => [ws.get(id), ws.history(id), ws.activeSession(id)])));
};

test("activation rehearsal: the app compacts ordinary user data by itself, loses nothing, and deletes no deck", { skip: !EDGE && "Microsoft Edge not found", timeout: 90000 }, async (t) => {
  assert.throws(() => { const files = activated().files; build((name) => files.get(name.replace(/^src\//, "")) ?? fs.readFileSync(path.join(__dirname, "..", name), "utf8")); }, /No package/, "build.js still refuses this change");

  // Two weeks of study, saved by the locked app: a finished and an open session, a deleted deck.
  const uid = "u_sim";
  let { ws, docs } = await open([], uid, "2026-12-10");
  const cards = (deck) => Array.from({ length: 30 }, (_, i) => ({ id: `c${i + 1}`, front: `${deck} question ${i + 1}?`, back: `Answer ${i + 1}`, distractors: ["One", "Two", "Three"] }));
  for (const [deckId, name] of [["tide", "Tide tables"], ["salt", "Salt pans"], ["gone", "Deleted deck"]]) await confirmed(ws.createDeck({ deckId, name, cards: cards(name) }));
  const study = async (deckId, id, count) => {
    await confirmed(ws.startSession(deckId, { id, mode: "classic" }));
    for (let i = 0; i < count; i++) await confirmed(ws.recordAssessment(id, `c${i + 1}`, { rating: ["good", "again", "easy", "hard"][i % 4] }));
  };
  await study("tide", "s1", 30);
  await confirmed(ws.completeSession("s1"));
  await study("gone", "s2", 25);
  await confirmed(ws.deleteDeck("gone"));
  ({ ws, docs } = await open(docs, uid, "2026-12-24"));
  await study("tide", "s3", 12);
  await study("salt", "s4", 22);
  const before = await facts(docs, uid);
  const seeded = [...docs];

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-activation-"));
  for (const [name, made] of [["locked", build()], ["open", activated()]]) write(made, path.join(folder, name));
  const site = await serve({ locked: { root: path.join(folder, "locked") }, open: { root: path.join(folder, "open") } });
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); fs.rmSync(folder, { recursive: true, force: true }); });

  // Upkeep waits 30 to 90 seconds; here the long timers run at once.
  const viewer = `${STAND_IN}
    { const later = window.setTimeout; window.setTimeout = (work, ms, ...more) => later(work, ms >= 30000 ? 50 : ms, ...more); }
    { const sim = window.sim = standIn.createPlatform();
      for (const [key, value] of ${JSON.stringify(seeded)}) sim.docs.set(key, value);
      window.claude = Object.freeze({ use: sim.page(${JSON.stringify(uid)}).claude.use }); }`;
  const visit = async (name) => {
    const page = await browser.open(`${site.address}/${name}/index.html`, { first: viewer });
    await page.size(1280);
    await page.has("Tide tables");
    return page;
  };

  const locked = await visit("locked");
  await sleep(1500);
  assert.equal(await locked.run("sim.docs.size"), seeded.length, "the package as it is compacts nothing");
  assert.equal(await locked.run("sim.calls.some((call) => call.startsWith('delete'))"), false);
  locked.close();

  const page = await visit("open");
  await page.waitFor(`sim.docs.size < ${seeded.length - 60}`);
  await page.waitFor("(() => { const n = sim.docs.size; const same = window.last === n; window.last = n; return same; })()");
  await sleep(300);
  await page.has("All changes saved");
  assert.deepEqual(page.problems, []);
  const after = await page.run("[...sim.docs]");
  assert.deepEqual(await facts(after, uid), before, "the same decks, schedules, history and open session, read by the locked app");
  assert.ok(after.every(([key]) => key.startsWith(`data/users/${uid}/app/`)), "only the user's own area");
  const { ws: later } = await open(after, uid, "2026-12-29");
  assert.equal(later.status().canDeleteForever, false);
  assert.equal((await later.keepDeck("gone")).ok, true, "a deleted deck can still be restored");
  assert.equal(later.get("gone").cards.length, 30);
  if (process.env.REHEARSAL_FILE) fs.writeFileSync(process.env.REHEARSAL_FILE, JSON.stringify({ uid, seeded, after, before }));
  t.diagnostic(`${seeded.length} documents before, ${after.length} after`);
  page.close();
});
