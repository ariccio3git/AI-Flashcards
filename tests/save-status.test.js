// Save status, Retry, Export, recovery and held work on the screen (Q-52, Q-65). The
// platform, its failures and file downloads are SIMULATED (support/platform.js): this
// shows what the app does if the platform behaves as documented, not how it behaves.
// Set SCREENSHOT_DIR to keep pictures.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EDGE, serve, launch, sleep } = require("./support/edge.js");

// window.reject: a code every write fails with. window.stall: writes get no answer
// until release(). window.answer: what the viewer does with an offered file.
const start = (downloads) => `
  const sim = window.sim = standIn.createPlatform();
  for (const [key, value] of JSON.parse(localStorage.getItem("sim" + location.pathname) || "[]")) sim.docs.set(key, value);
  addEventListener("pagehide", () => localStorage.setItem("sim" + location.pathname, JSON.stringify([...sim.docs])));
  window.stalled = []; window.release = () => { window.stall = false; stalled.splice(0).forEach((go) => go()); };
  window.files = [];
  const downloads = { save: async (file) => { if (window.answer) throw sim.fail(window.answer); files.push(file); return { status: "saved" }; } };
  const page = sim.page("u_sim", { downloads: ${downloads ? "downloads" : "null"}, before: async ({ name }) => {
    await new Promise((resolve) => { setTimeout(resolve, 10); });
    if (name !== "set") return;
    if (window.reject) throw sim.fail(window.reject);
    if (window.stall) await new Promise((resolve) => { stalled.push(resolve); });
  } });
  window.app = Flashcards.app.startApp({ development: true, today: () => "2027-03-05", openPlatform: () => Flashcards.claudePlatform.openClaudePlatform({ claude: page.claude, page: window, browserStorage: localStorage }) });`;
const scripts = ["storage/artifact-adapter.js", "platform/claude.js", "stand-in.js"];
const SCENARIOS = { files: { start: start(true), scripts }, nofiles: { start: start(false), scripts } };

const bar = "one('#savebar').innerText";
const flush = "app.workspace().flush().then(() => true)";
const unsaved = "app.workspace().status().unsaved";
const CARD = { id: "c1", front: "Capital of France?", back: "Paris" };
const seed = `app.workspace().createDeck({ deckId: "d1", name: "Geography", cards: ${JSON.stringify([CARD, { id: "c2", front: "Capital of Italy?", back: "Rome" }])} }).ok`;
// Whether closing the page would be questioned.
const questioned = "(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; })()";

test("the save status in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 120000 }, async (t) => {
  const site = await serve(SCENARIOS);
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); });
  // quiet: lets a test reload without the browser's own question.
  const first = "addEventListener('beforeunload', (e) => { if (window.quiet) e.stopImmediatePropagation(); });";
  const step = (name, scenario, body) => t.test(name, async () => {
    const page = await browser.open(`${site.address}/${scenario}/index.html`, { first });
    await page.waitFor("document.readyState === 'complete' && !!one('main h1, main .empty')");
    await page.run("localStorage.clear()");
    await page.size(1280);
    await page.waitFor(`${bar}.includes("All changes saved")`);
    await body(page);
    assert.deepEqual(page.problems, []);
    await page.run("window.quiet = true; localStorage.clear()");
    page.close();
  });
  const reload = async (page) => {
    await page.run("window.quiet = true");
    await page.reload();
    await sleep(300);
    await page.waitFor("document.readyState === 'complete' && !window.quiet && !!one('main h1, main .empty')");
  };

  await step("a change is called saved only after storage confirmed it; a refused write warns, and Retry sends it", "files", async (page) => {
    assert.equal(await page.run(questioned), false);
    await page.run(`window.reject = "unavailable"; ${seed}`);
    await page.waitFor(`${bar}.includes("aren't confirmed as saved yet")`);
    assert.doesNotMatch(await page.run("document.body.innerText"), /All changes saved/);
    assert.equal(await page.run(questioned), true, "closing now is questioned");
    await page.shot("save-delayed");
    await page.run("window.reject = null");
    await page.click("Retry");
    await page.waitFor(`${bar}.includes("All changes saved")`);
    assert.equal(await page.run(questioned), false);
    await page.shot("save-confirmed");
  });

  await step("a save without an answer is pending, then delayed, and study goes on meanwhile", "files", async (page) => {
    await page.run(seed);
    await page.run(flush);
    await page.go("#study");
    await page.click("Study deck Geography");
    await page.click("Start studying");
    await page.waitFor("document.body.classList.contains('studying')");
    await page.waitFor("one('.save-short')?.innerText.includes('Saved')");
    await page.run("window.stall = true");
    await page.key(" ", 32);
    await page.key("2", 50);
    await page.waitFor("one('.save-short')?.innerText.includes('Saving…')");
    assert.equal(await page.run("one('[data-part=save]')?.innerText || ''"), "", "nothing covers the session yet");
    await page.key(" ", 32);
    await page.waitFor("one('.flashcard .label').innerText === 'Answer'"); // the screen does not wait
    await sleep(10500);
    await page.waitFor("one('[data-part=save]')?.innerText.includes(\"aren't confirmed\")");
    assert.match(await page.run("one('.save-short').innerText"), /Not confirmed/);
    await page.shot("save-study-delayed");
    await page.run("release()");
    await page.waitFor("one('.save-short').innerText.includes('Saved')");
    assert.equal(await page.run("app.workspace().history('d1').totals.answered"), 1);
  });

  await step("what storage refuses can be exported as a file; declining saves nothing; the file puts it back", "files", async (page) => {
    await page.run(flush);
    await page.run(`window.reject = "quota_exceeded"; ${seed}`);
    await page.waitFor(`${bar}.includes("Saving failed for some changes. Your storage is full.")`);
    await page.click("Save status");
    await page.run("window.answer = 'declined'");
    await page.click("Export as a file");
    await page.has("No file was saved.");
    await page.run("window.answer = null");
    await page.click("Export as a file");
    await page.has("Check that it is there before you close the app.");
    await page.shot("save-dialog");
    const file = await page.run("files[0]");
    assert.equal(file.filename, "flashcards-unsaved-2027-03-05.json");
    assert.ok(JSON.parse(file.data).entries.length >= 2);
    // The app is closed with the work unsaved, and even the copies are gone, as seen on a phone.
    await page.run("window.quiet = true; localStorage.clear()");
    await reload(page);
    await page.waitFor(`${bar}.includes("All changes saved")`);
    assert.equal(await page.run("app.workspace().list().length"), 0);
    await page.click("Save status");
    const paste = async (text) => {
      await page.run(`one('[data-key=import-text]').value = ${JSON.stringify(text)}`);
      await page.click("Add pasted work");
    };
    await paste("not an export");
    await page.has("This isn't an export of unsaved work.");
    await paste(file.data);
    await page.has("had not been saved"); // the first save of this workspace never arrived
    await page.click("Add it here");
    await page.has("The work was added.");
    await page.run(flush);
    await page.waitFor("app.workspace().get('d1')?.status === 'ready'");
    await paste(file.data);
    await page.has("Nothing to add");
  });

  await step("without file downloads the export is text that can be copied", "nofiles", async (page) => {
    await page.run(`window.reject = "unavailable"; ${seed}`);
    await page.click("Save status");
    assert.equal(await page.run("!!named('Export as a file')"), false);
    await page.click("Show as text");
    await page.waitFor("one('dialog textarea[readonly]').value.includes('ai-flashcards-unsaved')");
    await page.click("Copy the text");
    await page.waitFor("/Copied|copy it yourself/.test(one('dialog').innerText)");
    await page.run("window.reject = null");
    await page.click("Retry");
    await page.waitFor("one('dialog').innerText.includes('All changes saved')");
    await page.has("There is nothing to export.");
  });

  await step("unsent work from an earlier visit is announced, can wait, be recovered or be discarded (Q-52)", "files", async (page) => {
    // A first visit whose writes never reach storage.
    const leave = async () => {
      await page.run(`window.reject = "unavailable"; ${seed}`);
      await reload(page);
      await page.waitFor(`${bar}.includes("Unsent work was found")`);
    };
    await leave();
    assert.equal(await page.run("sim.docs.size"), 0, "nothing is sent by itself");
    await page.shot("held-notice");
    await page.click("Decide later");
    await page.waitFor(`!${bar}.includes("Unsent work was found")`);
    assert.equal(await page.run("app.workspace().status().held > 0"), true);
    // Put off is not saved: the line still says so.
    assert.match(await page.run(bar), /Unsent work from earlier is still on this device/);
    assert.doesNotMatch(await page.run("document.body.innerText"), /All changes saved/);
    await page.shot("held-put-off");
    await reload(page);
    await page.click("Review");
    await page.has("It holds 2 cards that can be recovered.");
    await page.shot("held-dialog");
    await page.click("Export as a file");
    await page.has("Check that it is there");
    assert.equal(await page.run("app.workspace().status().held > 0"), true, "exporting discards nothing");
    await page.click("Discard…");
    await page.has("can't be brought back");
    await page.click("Cancel");
    assert.equal(await page.run("app.workspace().status().held > 0"), true);
    await page.click("Review");
    await page.click("Recover");
    await page.run(flush);
    await page.waitFor("app.workspace().get('d1')?.status === 'ready'");
    await page.waitFor(`${bar}.includes("All changes saved") && !${bar}.includes("Unsent work")`);
    // And the other way: discarded, nothing is sent.
    await page.run("window.quiet = true; sim.docs.clear(); localStorage.clear()");
    await reload(page);
    await page.run("sim.docs.clear()");
    await leave();
    await page.click("Review");
    await page.click("Discard…");
    await page.click("Discard");
    await page.waitFor(`!${bar}.includes("Unsent work")`);
    assert.deepEqual(await page.run("[app.workspace().status().held, sim.docs.size]"), [0, 0]);
  });

  await step("work found while the review is open is announced, and Recover leaves it alone", "files", async (page) => {
    await page.run(`window.reject = "unavailable"; ${seed}`);
    await reload(page);
    await page.click("Review");
    await page.has("It holds 2 cards that can be recovered.");
    // A copy that was not there at the review, under the same earlier workspace.
    await page.run(`{ const key = Object.keys(localStorage).find((k) => k.startsWith("flashcards.unsaved.") && k.includes("app/content/"));
      const entry = JSON.parse(localStorage.getItem(key));
      entry.path = "app/content/d9~late-1"; entry.doc.deckId = "d9"; entry.doc.k = "late";
      localStorage.setItem(key.slice(0, key.indexOf("app/content/")) + entry.path, JSON.stringify(entry)); }`);
    await page.run("app.workspace().sync().then(() => true)");
    await page.has("It isn't included: close this and review again.");
    await page.click("Recover");
    await page.run(flush);
    await page.waitFor(`${bar}.includes("Unsent work was found")`);
    assert.deepEqual(await page.run("app.workspace().list().map((d) => d.deckId)"), ["d1"]);
    assert.equal(await page.run("[...sim.docs.keys()].some((key) => key.includes('d9~'))"), false, "never sent");
  });

  await step("in a session an unfinished save warns at once, and nothing moves (phone, upright and sideways)", "files", async (page) => {
    await page.run(seed);
    await page.run(flush);
    for (const [width, height] of [[360, 740], [844, 390], [667, 375]]) {
      await page.size(width, height);
      await page.go("#study");
      await page.click("Study deck Geography");
      await page.click(await page.run("!!named('End it and start')") ? "End it and start" : "Start studying");
      await page.waitFor("document.body.classList.contains('studying') && one('.save-short')?.innerText === 'Saved'");
      const places = () => page.run("JSON.stringify(['.study-top', '.flashcard', '[data-key=prev]', '[data-key=finish]'].map((s) => { const r = one(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }))");
      const saved = await places();
      await page.run("window.stall = true");
      await page.key(" ", 32);
      await page.key("2", 50);
      await page.waitFor("one('.save-short').innerText === 'Saving… keep app open'");
      assert.equal(await page.run("seen(one('.save-short')) && one('.save-short').classList.contains('warn-text')"), true);
      assert.equal(await places(), saved, `nothing moved at ${width} by ${height}`);
      assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth"), true);
      await page.shot(`save-study-pending-${width}`);
      await page.run("release()");
      await page.waitFor("one('.save-short').innerText === 'Saved'");
      await page.go("#decks");
    }
  });

  await step("on the results the save status and the appearance button never share a place, and each takes its own click (DEF-04)", "files", async (page) => {
    await page.run(seed);
    await page.run(flush);
    await page.go("#study");
    await page.click("Study deck Geography");
    await page.click("Start studying");
    await page.waitFor("document.body.classList.contains('studying')");
    for (let i = 0; i < 2; i++) { await page.key(" ", 32); await page.key("2", 50); await sleep(400); }
    await page.click("Finish session");
    await page.has("Session complete");
    const press = async (selector) => {
      const [x, y] = await page.run(`(() => { const r = one(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    };
    const look = async (state, controls) => {
      const wrong = [];
      for (const [width, height] of [[320, 640], [360, 740], [393, 852], [767, 900], [768, 900], [844, 390], [1023, 768], [1280, 900], [1920, 1080]]) {
        await page.size(width, height);
        await page.run("scrollTo(0, 0)");
        // Everything the status says, and every point of a control near its edges.
        const found = await page.run(`(() => {
          const box = (e) => e.getBoundingClientRect(), a = box(one("#appearance")), bad = [];
          for (const e of document.querySelectorAll("[data-part=save] p, [data-part=save] button")) {
            const b = box(e);
            if (b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom) bad.push("overlap: " + e.innerText);
          }
          for (const e of [one("#appearance"), ...document.querySelectorAll("[data-part=save] button")]) {
            const b = box(e);
            if (b.width < 44 || b.height < 44 || b.left < 0 || b.right > innerWidth) bad.push("not in view: " + nameOf(e));
            for (const x of [b.left + 6, (b.left + b.right) / 2, b.right - 6]) if (!e.contains(document.elementFromPoint(x, (b.top + b.bottom) / 2))) bad.push("covered: " + nameOf(e));
          }
          if (document.documentElement.scrollWidth > innerWidth) bad.push("sideways scroll");
          return [bad, document.querySelectorAll("[data-part=save] button").length];
        })()`);
        assert.equal(found[1], controls);
        if (found[0].length) wrong.push(`${width}x${height}: ${[...new Set(found[0])].join(", ")}`);
        await page.shot(`results-${state}-${width}`);
      }
      assert.deepEqual(wrong, [], state);
    };
    await page.waitFor("one('[data-part=save]').innerText.includes('All changes saved')");
    await look("saved", 1);
    for (const width of [360, 1280]) {
      await page.size(width, 800);
      const icon = await page.run("one('#appearance').dataset.icon");
      await press("#appearance");
      await page.waitFor(`one('#appearance').dataset.icon !== "${icon}"`);
      assert.equal(await page.run("!!one('dialog[open]')"), false, "only the appearance changed");
      await press("[data-key=save-details-results]");
      await page.waitFor("!!one('dialog[open]')");
      assert.notEqual(await page.run("one('#appearance').dataset.icon"), icon, "only the dialog opened");
      await page.key("Escape", 27);
      await page.waitFor("!one('dialog[open]')");
    }
    await page.run(`window.reject = "unavailable"; app.workspace().renameDeck("d1", "Atlas")`);
    await page.waitFor("one('[data-part=save]').innerText.includes(\"aren't confirmed\")");
    await look("warning", 2);
    await page.run("window.reject = null");
    await page.run(flush);
  });

  await step("the status fits a phone, in both appearances", "files", async (page) => {
    await page.run(`window.reject = "unavailable"; ${seed}`);
    await page.waitFor(`${bar}.includes("aren't confirmed")`);
    for (const scheme of ["light", "dark"]) {
      await page.scheme(scheme);
      for (const width of [360, 768, 1280]) {
        await page.size(width, 740);
        assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth"), true, `no sideways scroll at ${width}`);
        assert.equal(await page.run("[...document.querySelectorAll('#savebar button')].every((b) => b.getBoundingClientRect().height >= 44)"), true);
      }
      await page.size(360, 740);
      await page.shot(`save-phone-${scheme}`);
    }
    await page.run("window.reject = null");
    await page.run(flush);
  });
});
