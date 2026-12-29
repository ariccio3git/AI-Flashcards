// The stage 6 test build as it is packaged, in Microsoft Edge: two pages of one platform
// with the policy of an Artifact, the sheets a tester sees, and the report. The platform is
// SIMULATED and the app's long waits are shortened, so this is no evidence about Claude.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { build, write } = require("../deploy/claude/build.js");
const { EDGE, STAND_IN, serve, launch } = require("./support/edge.js");

const HEADERS = { "content-security-policy": "sandbox allow-scripts allow-same-origin allow-forms; default-src 'none'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src data: blob:; connect-src 'none'" };
// Both pages share what is stored through the browser: this page's writes go to
// localStorage, and every read looks there first. Waits of 100 ms or more are cut to 1/40,
// also the 250 ms between two looks at the save status and the 575 ms that a save takes, as
// measured on the platform (docs/sync-feasibility.md E24).
const viewer = `
  ${STAND_IN}
  { const sim = window.sim = standIn.createPlatform();
    const KEY = "sim ";
    const pull = () => { const there = new Set(); for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key.startsWith(KEY)) { there.add(key.slice(4)); sim.docs.set(key.slice(4), localStorage.getItem(key)); } } for (const path of [...sim.docs.keys()]) if (!there.has(path)) sim.docs.delete(path); };
    const page = sim.page("u_sim", { before: pull, sample: { json: async () => { window.aiAsked = true; } } });
    const use = async (name) => {
      const found = await page.claude.use(name);
      if (name !== "db" || !found) return found;
      return { collection: found.collection, doc: (path) => { const doc = found.doc(path); return { get: doc.get, set: async (data) => { await new Promise((resolve) => { setTimeout(resolve, 575); }); await doc.set(data); localStorage.setItem(KEY + path, JSON.stringify(data)); }, delete: async () => { await doc.delete(); localStorage.removeItem(KEY + path); } }; } };
    };
    window.claude = Object.freeze({ use });
    const real = window.setTimeout; window.setTimeout = (work, ms = 0, ...more) => real(work, ms >= 100 ? ms / 40 : ms, ...more);
    const every = window.setInterval; window.setInterval = (work, ms = 0, ...more) => every(work, ms >= 100 ? ms / 40 : ms, ...more); }`;
// Roles are kept by browser, and here both devices are one browser.
const device = (name) => `${viewer}
  { const { getItem, setItem } = Storage.prototype; const own = (key) => (String(key).startsWith("flashcards") ? "${name} " + key : key);
    Storage.prototype.getItem = function (key) { return getItem.call(this, own(key)); }; Storage.prototype.setItem = function (key, value) { return setItem.call(this, own(key), value); }; }`;

test("the packaged stage 6 build in a browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 90000 }, async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-stage6-"));
  const { build: id } = write(build(undefined, { test: "stage6" }), path.join(folder, "stage6"));
  const site = await serve({ artifact: { root: path.join(folder, "stage6"), headers: HEADERS } });
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  const open = async (name) => { const page = await browser.open(`${site.address}/artifact/index.html`, { first: device(name) }); await page.size(name === "phone" ? 393 : 1280, 852); return page; };
  const wait = async (page, expression, what) => { for (let i = 0; i < 400; i++) { if (await page.run(expression).catch(() => false)) return; await new Promise((resolve) => { setTimeout(resolve, 100); }); } assert.fail(`${what}: ${await page.run("document.body.innerText")}`); };
  const FORCE = "one('#stage6-title')?.innerText === 'Force-close the app now'";
  const DONE = "(one('#stage6-title')?.innerText || '').startsWith('Finished')";

  let laptop = await open("laptop");
  await laptop.has("Automatic compaction test");
  await laptop.shot("stage6-start");
  assert.equal(await laptop.run("sim.docs.size"), 0, "nothing before Start");
  await laptop.click("Start (this is the first device)");
  await laptop.waitFor("one('#stage6-status').innerText.includes('run 1 · first device')");
  assert.equal(await laptop.run("one('.shell').inert"), true, "the app can be seen, not used");
  await wait(laptop, FORCE, "force-close on the first device");
  assert.ok(await laptop.run("document.body.innerText.includes('Tide tables')"), "the app itself shows the made-up decks");
  await laptop.shot("stage6-force-close");
  assert.deepEqual(laptop.problems, []);
  laptop.close();

  laptop = await open("laptop");
  await laptop.waitFor("one('#stage6-status').innerText.includes('first device')");
  assert.equal(await laptop.run("!!one('#stage6-sheet')"), false, "goes on by itself");
  let phone = await open("phone");
  await phone.has("Run 1 is in progress");
  await phone.click("This is the second device");
  await wait(phone, FORCE, "force-close on the second device");
  await phone.shot("stage6-phone");
  phone.close();
  phone = await open("phone");
  await Promise.all([wait(laptop, DONE, "report on the laptop"), wait(phone, DONE, "report on the phone")]);

  for (const page of [laptop, phone]) {
    const text = await page.run("one('#stage6-text').value");
    assert.match(text, /^# Stage 6 report: Pass/, text);
    assert.ok(text.includes(`Build ${id}.`), text.slice(0, 400));
    assert.ok(/looks, status on screen in [1-9]/.test(text), "the real save status was watched");
    assert.equal((text.match(/^(first|second) \| [a-z-]+ \| \d+ \| \d+ \| \d+ \| yes$/gm) || []).length, 9, `enough in every step that saves: ${text}`);
    assert.equal((text.match(/closed during compaction: [1-9]\d* looks/g) || []).length, 2, "what the closed pages showed is in the report");
    if (process.env.SHOW_REPORT) console.log(text);
    assert.equal(await page.run("window.aiAsked"), undefined);
    assert.ok(await page.run("[...sim.docs.keys()].every((path) => path.startsWith('data/users/u_sim/private-test/s6-'))"));
    assert.ok(await page.run("document.documentElement.scrollWidth <= innerWidth"), "fits the screen");
    assert.deepEqual(page.problems, []);
  }
  await phone.shot("stage6-report");
  await laptop.click("Copy the report");
  await laptop.waitFor("/Copied|Copying isn't allowed/.test(one('#stage6-sheet').innerText)");
  await laptop.click("Close");
  await laptop.click("Report");
  await laptop.has("Finished: Pass");
  assert.equal(await laptop.run("Flashcards.app && [...document.querySelectorAll('.shell')].every((part) => part.inert)"), true);
});
