// Shared by the browser tests of import and export (DCK-04): the application on the
// SIMULATED Claude platform of support/platform.js, with files, faults and little room.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { serve, launch, sleep } = require("./edge.js");

// window.reject: { path, code, applied }: writes to a path that starts so fail; applied:
// they are stored all the same. window.stall: writes get no answer until release().
// window.room: limits of the workspace, set before the page starts.
const start = (uid, downloads) => `
  const sim = window.sim = standIn.createPlatform();
  const KEY = "sim" + location.pathname;
  for (const [key, value] of JSON.parse(localStorage.getItem(KEY) || "[]")) sim.docs.set(key, value);
  addEventListener("pagehide", () => localStorage.setItem(KEY, JSON.stringify([...sim.docs])));
  window.stalled = []; window.release = () => { window.stall = false; stalled.splice(0).forEach((go) => go()); };
  window.files = []; window.writes = [];
  const downloads = { save: async (file) => { if (window.answer) throw sim.fail(window.answer); files.push(file); return { status: "saved" }; } };
  const page = sim.page(${JSON.stringify(uid)}, { downloads: ${downloads ? "downloads" : "null"}, before: async ({ name, path }) => {
    await new Promise((resolve) => { setTimeout(resolve, 3); });
    if (window.off) throw sim.fail(window.off);
    if (name !== "set") return;
    const at = path.slice(path.indexOf("app/"));
    if (window.reject && at.startsWith(window.reject.path)) throw sim.fail(window.reject.code);
    if (window.stall) await new Promise((resolve) => { stalled.push(resolve); });
    writes.push(at);
  } });
  const make = Flashcards.workspace.createWorkspace;
  const room = JSON.parse(localStorage.getItem("room") || "null");
  if (room) Flashcards.workspace.createWorkspace = (options) => make({ ...options, capacity: room });
  window.app = Flashcards.app.startApp({ development: true, today: () => "2027-03-20", openPlatform: () => Flashcards.claudePlatform.openClaudePlatform({ claude: page.claude, page: window, browserStorage: localStorage }) });`;
const scripts = ["storage/artifact-adapter.js", "platform/claude.js", "stand-in.js"];
const SCENARIOS = {
  source: { start: start("u_one", true), scripts },
  target: { start: start("u_two", true), scripts },
  nofiles: { start: start("u_one", false), scripts },
  memory: { start: 'window.app = Flashcards.app.startApp({ development: true, today: () => "2027-03-20", openPlatform: async () => Flashcards.memoryPlatform.openMemoryPlatform() });' },
};

const FIXTURES = path.join(__dirname, "..", "fixtures", "transfer");
const EXPORT = path.join(FIXTURES, "export-v1.json");
const OLDER = path.join(FIXTURES, "older-copy.json");

// What the tests of one file share. done(): closes everything.
async function open(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-transfer-"));
  const site = await serve(SCENARIOS);
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  const first = "addEventListener('beforeunload', (e) => { if (window.quiet) e.stopImmediatePropagation(); });";
  const ready = "document.readyState === 'complete' && !window.quiet && !!one('main h1') && (!window.sim || app.workspace()?.status().state === 'ready')";

  async function visit(scenario) {
    const page = await browser.open(`${site.address}/${scenario}/index.html`, { first });
    await page.waitFor(ready);
    const reload = async () => {
      await page.run("window.quiet = true");
      await page.reload();
      await sleep(200);
      await page.waitFor(ready);
    };
    return Object.assign(page, {
      reopen: reload,
      // An empty workspace, with these limits if any.
      async clean(room = null) {
        await page.run(`sim.docs.clear(); localStorage.clear(); ${room ? `localStorage.setItem("room", ${JSON.stringify(JSON.stringify(room))})` : ""}`);
        await reload();
        await page.size(1280);
        await page.go("#transfer");
        await page.has("Move decks to another copy of the app");
      },
      file: (text, name = "file.json") => { const at = path.join(folder, name); fs.writeFileSync(at, text); return at; },
      choose: async (file) => { await page.waitFor("!!one('[data-key=transfer-file]')"); await page.pick("[data-key=transfer-file]", file); },
      // A real press at the middle of a control, which hits whatever lies on top there.
      // click() of the shared helpers calls the control itself and can't notice a cover.
      async press(name) {
        await page.waitFor(`!!named(${JSON.stringify(name)})`);
        const at = await page.run(`(() => { const e = named(${JSON.stringify(name)}); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
        for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
      },
      // The export dialog, up to the file it saves.
      async saved() {
        const before = await page.run("files.length");
        await page.click("Export as a file");
        await page.waitFor(`files.length > ${before}`);
        return page.run("files.at(-1)");
      },
      confirm: async (n) => { await page.click(`Import ${n} deck${n === 1 ? "" : "s"}…`); await page.has("Nothing of it is visible before all of it is stored."); await page.click("Import"); },
      decks: () => page.run("app.workspace().list().map((deck) => [deck.name, deck.status]).sort()"),
      // Everything a user can see, without where it came from.
      shown: () => page.run("app.workspace().list().map((d) => d.deckId).sort().map((id) => { const { imports, unsavedChanges, ...deck } = app.workspace().get(id); return JSON.stringify([deck, app.workspace().history(id), app.workspace().activeSession(id)]); })"),
      flush: () => page.run("app.workspace().flush().then(() => true)"),
    });
  }
  const steps = (scenario) => (name, body) => t.test(name, async () => {
    const page = await visit(scenario);
    if (scenario !== "memory") await page.clean();
    await body(page);
    assert.deepEqual(page.problems, []);
    await page.run("window.quiet = true; localStorage.clear()");
    page.close();
  });
  return { visit, steps };
}

module.exports = { open, EXPORT, OLDER };
