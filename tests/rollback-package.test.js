// The rollback package (deploy/claude/rollback.js), and going back to it and forward again
// with both packages as built (DCK-04, IE-10). The platform is SIMULATED: this shows that
// the packages understand each other's data, not that a real Artifact can be rolled back.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { build, write } = require("../deploy/claude/build.js");
const { rollback } = require("../deploy/claude/rollback.js");
const { EDGE, STAND_IN, serve, launch } = require("./support/edge.js");
const { EXPORT } = require("./support/transfer-app.js");

const read = (name) => fs.readFileSync(path.join(__dirname, "..", name), "utf8");

test("IE-10 the rollback package is the app with new imports switched off, and nothing else", () => {
  const [app, back] = [build(), rollback()];
  assert.deepEqual([...back.files.keys()], [...app.files.keys()]);
  assert.deepEqual([...app.files.keys()].filter((name) => back.files.get(name) !== app.files.get(name)), ["ui/app.js", "start.js"]);
  assert.equal(back.files.get("ui/app.js").replace(" imports: false,", ""), app.files.get("ui/app.js"));
  assert.equal(back.files.get("start.js").replace(back.id, app.id), app.files.get("start.js"));
  assert.deepEqual([back.title, back.capabilities], [app.title, app.capabilities]);
  assert.notEqual(back.id, app.id);
  assert.doesNotMatch(app.files.get("ui/app.js"), /\bimports: (true|false)\b/, "the app itself imports");
});

test("the rollback package keeps every check of the app's package", () => {
  const planted = (file, from, to) => (name) => (name === file ? read(name).replace(from, () => to) : read(name));
  assert.throws(() => rollback(planted("src/storage/artifact-adapter.js", "compaction: true, purge: false", "compaction: true, purge: true")), /maintenance lock/);
  assert.throws(() => rollback(planted("deploy/claude/start.js", "openPlatform() {", "development: true, openPlatform() {")), /development only/);
  assert.throws(() => rollback(planted("src/ui/app.js", "maintenance: { compaction: true, automatic: true },", "")), /No package/);
  assert.throws(() => rollback(planted("src/ui/app.js", "automatic: true },", "automatic: true }, imports: true,")), /not as expected/);
});

// The simulated platform keeps its documents over a reload, for all packages alike. The
// running app is kept as window.app, without a change to the packages.
const viewer = `${STAND_IN}
  { const sim = window.sim = standIn.createPlatform();
    for (const [key, value] of JSON.parse(localStorage.getItem("sim") || "[]")) sim.docs.set(key, value);
    addEventListener("pagehide", () => localStorage.setItem("sim", JSON.stringify([...sim.docs])));
    window.claude = Object.freeze({ use: sim.page("u_one", { before: ({ name, path }) => { if (window.cut && name === "set" && path.includes(window.cut)) throw sim.fail("quota_exceeded"); } }).claude.use }); }
  { let held; Object.defineProperty(window, "Flashcards", { configurable: true, get: () => held, set(value) { held = value; let one; Object.defineProperty(value, "app", { configurable: true, get: () => one, set({ startApp, ...rest }) { one = { ...rest, startApp: (options) => (window.app = startApp(options)) }; } }); } }); }`;
const shown = "app.workspace().list().map((d) => d.deckId).sort().map((id) => { const { imports, ...deck } = app.workspace().get(id); return JSON.stringify([deck, app.workspace().history(id), app.workspace().activeSession(id)]); })";

test("IE-10 in a browser: import, back to the rollback package, study there, and forward again", { skip: !EDGE && "Microsoft Edge not found", timeout: 60000 }, async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-rollback-"));
  const roots = { app: path.join(folder, "app"), back: path.join(folder, "back") };
  const ids = { app: write(build(), roots.app).build, back: write(rollback(), roots.back).build };
  const site = await serve({ app: { root: roots.app }, back: { root: roots.back } });
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  // One page that goes from package to package, as an open Artifact does with a new version.
  const page = await browser.open(`${site.address}/app/index.html`, { first: viewer });
  const ready = async (name) => { await page.waitFor(`document.body?.innerText.includes(${JSON.stringify(`Build ${ids[name]}`)}) && window.app?.workspace()?.status().state === 'ready'`); };
  const move = async (name) => { await page.run(`location.href = "/${name}/index.html"`); await ready(name); };
  const pick = async (count) => {
    await page.go("#transfer");
    await page.waitFor("!!one('[data-key=transfer-file]')");
    await page.pick("[data-key=transfer-file]", EXPORT);
    await page.click(`Import ${count} decks…`);
    await page.has("Import 4 decks?");
    await page.click("Import");
  };
  await ready("app");
  await page.size(1280);

  // Cut short, then back: nothing of it shows, and it is not offered to finish it there.
  await page.run("window.cut = 'app/import/harbour'");
  await pick(4);
  await page.has("Your storage is full, so the import wasn't finished.");
  await move("back");
  await page.go("#decks");
  await page.has("An import was not finished.");
  await page.has("It can't be finished now, because importing is switched off in this version.");
  assert.equal(await page.run("!!named('Finish the import')"), false);
  await page.click("Import or export");
  await page.has("Importing is switched off in this version.");
  await page.shot("rollback-page");
  assert.equal(await page.run("!!one('[data-key=transfer-file]') || !!one('[data-key=older-copy]')"), false);
  assert.equal(await page.run("app.workspace().list().length"), 0);

  // Forward: the same file finishes it.
  await move("app");
  await pick(4);
  await page.has("The import is finished.");
  const imported = await page.run(shown);
  assert.equal(imported.length, 4);

  // Back with a finished import: all of it is there, can be studied and exported.
  await move("back");
  assert.deepEqual(await page.run(shown), imported);
  await page.run("app.workspace().startSession('harbour', { id: 'later', mode: 'classic', endCurrent: true }); app.workspace().recordAssessment('later', app.workspace().get('harbour').cards[0].id, { rating: 'good' })");
  await page.run("app.workspace().flush().then(() => true)");
  await page.go("#transfer");
  await page.click("Export the whole library");
  await page.has("The export is ready: 4 decks,");
  const studied = await page.run(shown);
  assert.notDeepEqual(studied, imported);
  await move("app");
  assert.deepEqual(await page.run(shown), studied);
  assert.deepEqual(page.problems, []);
});
