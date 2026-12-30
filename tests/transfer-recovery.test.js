// Imports on the screen when something goes wrong, and the layout of the pages (DCK-04,
// IE-04, IE-09, UX-01, UX-02): progress, save status, stopping, closing, lost answers,
// little room. SIMULATED platform (support/transfer-app.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EDGE } = require("./support/edge.js");
const { open, EXPORT, OLDER } = require("./support/transfer-app.js");

const bar = "one('#savebar').innerText";
const questioned = "(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; })()";
const parts = "[...sim.docs.keys()].filter((key) => /app\\/import\\/[^~]/.test(key)).length";
const seed = 'app.workspace().createDeck({ deckId: "own", name: "Own", cards: [{ id: "c1", front: "Q", back: "A" }] }).ok';

test("interrupted imports in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 120000 }, async (t) => {
  const { steps } = await open(t);
  const step = steps("target");

  await step("progress and save status follow what is stored; the app can be used meanwhile, and closing it is questioned (IE-04)", async (page) => {
    await page.run(seed);
    await page.flush();
    await page.choose(EXPORT);
    await page.has("Choose the decks to import");
    await page.run("window.stall = true");
    await page.confirm(4);
    await page.waitFor("/^Importing\\. 0 of \\d+ parts stored\\.$/m.test(one('[data-step]').innerText)");
    await page.waitFor(`${bar}.includes("Importing… 0 of")`);
    assert.doesNotMatch(await page.run("document.body.innerText"), /All changes saved/);
    assert.equal(await page.run(questioned), true);
    // One by one.
    const total = Number(await page.run("/0 of (\\d+)/.exec(one('[data-step]').innerText)[1]"));
    await page.run("stalled.shift()()");
    await page.waitFor(`${bar}.includes("Importing… 1 of ${total} parts stored. Keep the app open.")`);
    assert.deepEqual(await page.run("[one('progress').value, one('progress').max]"), [1, total]);
    await page.shot("import-running");
    // Elsewhere: nothing of it is visible, and it is said where it is.
    await page.go("#decks");
    await page.has("An import is running.");
    assert.deepEqual(await page.decks(), [["Own", "ready"]]);
    await page.run("release()");
    await page.waitFor("app.workspace().list().length === 5");
    await page.has("The import is finished.");
    await page.waitFor(`${bar}.includes("All changes saved")`);
    await page.hasNot("An import is running.");
    assert.equal(await page.run(questioned), false);
    await page.click("Import or export");
    await page.has("3 decks added, 1 deck added to Deleted decks");
  });

  await step("an import can be stopped and continued; nothing of it is visible before it is complete (IE-04)", async (page) => {
    await page.run(seed);
    await page.flush();
    await page.choose(EXPORT);
    await page.has("Choose the decks to import");
    await page.run("window.stall = true");
    await page.confirm(4);
    await page.waitFor("stalled.length === 2");
    await page.run("stalled.shift()()");
    await page.waitFor(`${bar}.includes("1 of")`);
    await page.click("Stop");
    await page.has("The import was stopped.");
    await page.has("The same file continues where it stopped.");
    await page.run("release()");
    assert.deepEqual(await page.decks(), [["Own", "ready"]]);
    await page.waitFor(`${bar}.includes("All changes saved")`);
    await page.shot("import-stopped");
    await page.click("Continue the import");
    await page.has("The import is finished.");
    assert.equal((await page.decks()).length, 5);
  });

  await step("the app is closed during an import: a notice says so, and the same file finishes it (IE-04)", async (page) => {
    await page.choose(EXPORT);
    await page.has("Choose the decks to import");
    await page.run("window.stall = true");
    await page.confirm(4);
    for (let n = 1; n <= 3; n++) {
      await page.waitFor("stalled.length > 0");
      await page.run("stalled.shift()()");
      await page.waitFor(`${parts} === ${n}`);
    }
    await page.reopen();
    await page.go("#decks");
    await page.has("An import was not finished.");
    await page.has("No decks yet");
    await page.shot("import-unfinished");
    const writes = await page.run("writes.length");
    await page.click("Finish the import");
    await page.has("Choose the same file again to finish it.");
    await page.choose(EXPORT);
    await page.has("An import of this deck was not finished. Choose it to finish that import");
    const stored = await page.run(parts);
    await page.confirm(4);
    await page.has("The import is finished.");
    assert.equal(await page.run("writes.slice(" + writes + ").filter((at) => /^app\\/import\\/[^~]/.test(at)).length"), await page.run(parts) - stored, "only what was missing is written");
    await page.hasNot("An import was not finished.");
  });

  await step("a finished import of which a part is missing: hidden, said, named by an export, and the same file completes it (IE-04, IE-07)", async (page) => {
    await page.run(seed);
    await page.choose(EXPORT);
    await page.confirm(4);
    await page.has("The import is finished.");
    const whole = await page.shown();
    const key = await page.run("[...sim.docs].find(([key, text]) => key.includes('app/import/harbour~') && JSON.parse(text).kind === 'progress')[0]");
    await page.run(`sim.docs.delete(${JSON.stringify(key)})`);
    await page.reopen();
    await page.go("#decks");
    await page.has("An import was not finished. What was stored of 4 decks is hidden");
    assert.deepEqual(await page.decks(), [["Own", "ready"]]);
    await page.click("Import or export");
    await page.click("Export the whole library");
    await page.has("This export would not be complete.");
    await page.has("Export without these decks");
    await page.click("Close");
    await page.choose(EXPORT);
    await page.confirm(4);
    await page.has("The import is finished.");
    assert.equal(await page.run(`sim.docs.has(${JSON.stringify(key)})`), true);
    assert.deepEqual(await page.shown(), whole);
    await page.hasNot("An import was not finished.");
  });

  await step("a save that fails, a storage that doesn't answer, and a lost last answer are told apart (IE-04)", async (page) => {
    await page.choose(EXPORT);
    await page.has("Choose the decks to import");
    await page.run('window.reject = { path: "app/import/harbour", code: "quota_exceeded" }');
    await page.confirm(4);
    await page.has("Your storage is full, so the import wasn't finished.");
    assert.deepEqual(await page.decks(), []);
    // Repeated by itself, and said meanwhile.
    await page.run('window.reject = { path: "app/import/harbour", code: "unavailable" }');
    await page.click("Try again");
    await page.has("Your storage isn't answering; the app keeps trying.");
    await page.waitFor(`${bar}.includes("The import is waiting for your storage.")`);
    await page.shot("import-waiting");
    // Then the last step fails: not certain, never called done or undone.
    await page.run('window.reject = { path: "app/import/~", code: "unavailable" }; app.workspace().retry()');
    await page.has("It isn't certain whether the import was finished.");
    assert.deepEqual(await page.decks(), []);
    await page.run("window.reject = null");
    await page.click("Check again");
    await page.has("The import is finished. 3 decks added, 1 deck added to Deleted decks.");
  });

  await step("without a connection nothing starts, and the same preview goes on later", async (page) => {
    await page.choose(EXPORT);
    await page.has("Choose the decks to import");
    await page.run("window.off = 'unavailable'");
    await page.confirm(4);
    await page.has("Your workspace can't be reached right now.");
    await page.run("window.off = null");
    await page.click("Continue the import");
    await page.has("The import is finished.");
  });

  await step("too little room for an import is said before the first write, and cards can still be added by hand (IE-09)", async (page) => {
    await page.run(seed);
    await page.flush();
    const used = await page.run("sim.docs.size");
    await page.run(`localStorage.setItem("room", ${JSON.stringify(JSON.stringify({ documents: Math.ceil(used / 0.75) }))})`);
    await page.reopen();
    await page.go("#transfer");
    const writes = await page.run("writes.length");
    await page.choose(EXPORT);
    await page.has("Choose the decks to import");
    await page.confirm(4);
    await page.has("There isn't enough room for this import.");
    await page.has("imports have to leave 20% of it free. Nothing was imported. Choose fewer decks. You can still create decks and add cards yourself.");
    assert.equal(await page.run("writes.length"), writes);
    await page.shot("import-no-room");
    await page.go("#deck-own");
    await page.click("Add card");
    await page.type("Question", "By hand");
    await page.type("Answer", "Yes");
    await page.click("Add card");
    await page.has("Card added.");
    await page.flush();
    assert.equal(await page.run("app.workspace().get('own').cards.length"), 2);
  });

  await step("layout: every state on phone, tablet and desktop, light and dark; keyboard only (UX-01, UX-02)", async (page) => {
    await page.run(seed);
    await page.flush();
    const check = async (label) => {
      assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth && (!one('dialog').open || one('dialog').scrollWidth <= one('dialog').clientWidth)"), true, `${label}: sideways scroll`);
      assert.deepEqual(await page.run(`[...(one("dialog[open]") || document).querySelectorAll("a, button, input:not([type=radio]):not([type=checkbox]), .choice, select, textarea, summary")].filter(seen)
        .filter((e) => !e.matches(".skip") && e.checkVisibility({ contentVisibilityAuto: true })) // not what a closed <details> hides
        .filter((e) => { const r = e.getBoundingClientRect(); return !(nameOf(e) || e.type === "file") || r.height < 43.5 || r.width < 43.5 || r.left < -0.5 || r.right > innerWidth + 0.5; }).map((e) => (nameOf(e) || e.outerHTML).slice(0, 60))`), [], label);
    };
    const sizes = async (name) => {
      for (const scheme of ["light", "dark"]) for (const [width, height] of [[360, 740], [768, 900], [1280, 900]]) {
        await page.scheme(scheme);
        await page.size(width, height);
        await check(`${name} at ${width} ${scheme}`);
        await page.shot(`transfer-${name}-${width}-${scheme}`);
      }
    };
    await page.click("Import from an older version of AI Flashcards");
    await sizes("start");
    await page.click("Export the whole library");
    await page.has("The export is ready");
    await page.click("Show as text");
    await sizes("export");
    await page.key("Escape", 27);
    await page.waitFor("!one('dialog').open");
    assert.equal(await page.run("document.activeElement.innerText"), "Export the whole library", "the focus is back");
    await page.choose(OLDER);
    await page.has("Compare every deck with the old copy.");
    await page.click("Show its cards Harbour lights");
    await sizes("older");
    await page.click("Cancel");
    await page.choose(EXPORT);
    await page.has("Choose the decks to import");
    await sizes("preview");
    await page.size(1280);
    // The keyboard: choose with Space, confirm with Enter.
    await page.run("one('[data-key=choose-bells]').focus()");
    await page.key(" ", 32, { text: " " });
    await page.waitFor("!!named('Import 3 decks…')");
    assert.equal(await page.run("document.activeElement.dataset.key"), "choose-bells", "the focus stays");
    await page.run("named('Import 3 decks…').focus()");
    await page.key("Enter", 13, { text: "\r" });
    await page.waitFor("one('dialog').open");
    await sizes("confirm");
    await page.run("window.stall = true; named('Import').focus()");
    await page.key("Enter", 13, { text: "\r" });
    await page.waitFor("!!one('progress') && stalled.length > 0");
    await sizes("running");
    await page.run("release()");
    await page.has("The import is finished.");
    await sizes("done");
  });
});
