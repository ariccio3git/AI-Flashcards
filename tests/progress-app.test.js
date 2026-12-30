// The Progress page in a real browser (PRG-02, PRG-05 to PRG-07): states, date range,
// charts by keyboard and pointer, synchronization and layout. Simulated storage, so nothing
// here shows how a real platform or phone behaves. Set SCREENSHOT_DIR to keep pictures.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EDGE, serve, launch } = require("./support/edge.js");

const TODAY = "2027-03-05";
const MEMORY = `
  window.platform = Flashcards.memoryPlatform.openMemoryPlatform();
  window.app = Flashcards.app.startApp({ development: true, openPlatform: async () => platform, today: () => "${TODAY}" });`;
const claude = (uid) => `
  const sim = window.sim = standIn.createPlatform();
  const page = sim.page(${JSON.stringify(uid)}, { before: async () => { if (window.off) throw sim.fail(window.off); } });
  window.app = Flashcards.app.startApp({ development: true, openPlatform: () => Flashcards.claudePlatform.openClaudePlatform({ claude: page.claude, page: window, browserStorage: localStorage }) });`;
const CLAUDE_FILES = ["storage/artifact-adapter.js", "platform/claude.js", "stand-in.js"];
// Two decks that were never studied. The second one's progress is gone before the app reads.
const UNREADABLE_PROGRESS = `
  (async () => {
    const platform = window.platform = Flashcards.memoryPlatform.openMemoryPlatform();
    const writer = Flashcards.workspace.createWorkspace({ adapter: platform.storage, today: () => "${TODAY}" });
    await writer.load();
    writer.createDeck({ deckId: "d1", name: "Readable", cards: [{ id: "c1", front: "a", back: "b" }] });
    writer.createDeck({ deckId: "d2", name: "Broken", cards: [{ id: "c1", front: "a", back: "b" }] });
    await writer.flush();
    for (const [id] of await platform.storage.list("app/progress")) if (id.startsWith("d2~") || (window.both && id.startsWith("d1~"))) await platform.storage.delete("app/progress/" + id);
    window.app = Flashcards.app.startApp({ development: true, openPlatform: async () => platform, today: () => "${TODAY}" });
  })();`;
const mastery = "one('[data-part=mastery]').innerText.replace(/\\s+/g, ' ')";
const warnings = "one('[data-part=gaps]').innerText.replace(/\\s+/g, ' ')";

// Made-up study, written by another device on the same storage, on the dates given.
const SEED = `window.seed = async () => {
  let date = "${TODAY}";
  const other = window.other = Flashcards.workspace.createWorkspace({ adapter: platform.storage, today: () => date });
  await other.load();
  const cards = (n) => Array.from({ length: n }, (_, i) => ({ id: "c" + i, front: "Question " + i, back: "Answer " + i }));
  const study = (deckId, on, ratings) => {
    date = on;
    const id = other.newId();
    other.startSession(deckId, { id, mode: "classic", endCurrent: true });
    ratings.forEach((rating, i) => other.recordAssessment(id, "c" + i, { rating }));
    other.completeSession(id);
  };
  other.createDeck({ deckId: "bio", name: "Cell biology and a very long name that has to wrap on a narrow phone screen", cards: cards(5) });
  other.createDeck({ deckId: "his", name: "History", cards: cards(4) });
  other.createDeck({ deckId: "old", name: "Old deck", cards: cards(2) });
  study("bio", "2027-01-10", ["good", "good"]);
  study("bio", "2027-02-10", ["good", "again", "good"]);
  study("bio", "${TODAY}", ["good", "good", "hard", "again"]);
  study("his", "2027-03-02", ["again"]);
  study("old", "2027-03-04", ["easy", "easy"]);
  other.deleteDeck("old");
  date = "${TODAY}";
  await other.flush();
  return true;
};`;

const tiles = "[...document.querySelectorAll('.tile')].map((e) => e.innerText.replace(/\\s+/g, ' '))";
const history = "[...document.querySelectorAll('[data-part=history] tbody tr')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())";
const tip = (key) => `one('[data-key=plot-${key}] .tip').innerText`;
const columns = (selector) => `getComputedStyle(one(${JSON.stringify(selector)})).gridTemplateColumns.split(' ').length`;

test("the Progress page in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 120000 }, async (t) => {
  const site = await serve({
    memory: { start: SEED + MEMORY },
    partly: { start: UNREADABLE_PROGRESS },
    wholly: { start: `window.both = true; ${UNREADABLE_PROGRESS}` },
    signedout: { start: claude(null), scripts: CLAUDE_FILES },
    unreadable: { start: `window.off = "unavailable"; ${claude("u_sim")}`, scripts: CLAUDE_FILES },
  });
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); });
  const step = (name, scenario, body, allowed = []) => t.test(name, async () => {
    const page = await browser.open(`${site.address}/${scenario}/index.html#progress`);
    await page.waitFor("document.readyState === 'complete' && !!one('main h1')");
    await page.size(1280);
    await body(page);
    assert.deepEqual(page.problems.filter((problem) => !allowed.some((ok) => problem.includes(ok))), []);
    page.close();
  });
  const seeded = async (page) => {
    await page.has("No study sessions yet");
    await page.run("seed()");
    await page.waitFor("!!one('.tile')");
  };

  await step("without study there is nothing to filter, and sample study stays out (PRG-06, Q-14)", "memory", async (page) => {
    await page.has("No study sessions yet");
    assert.equal(await page.run("document.querySelectorAll('input[name=range], .tile, .duo').length"), 0, "no deck of one's own, so no counts");
    await page.go("#decks");
    await page.click("Study deck Solar system");
    await page.click("Start studying");
    await page.click("Question Which planet is closest to the Sun? Select to reveal the answer").catch(() => page.run("one('.flashcard').click()"));
    await page.waitFor("!!one('.btn.rate')");
    await new Promise((resolve) => { setTimeout(resolve, 400); });
    await page.run("one('.btn.rate.good').click()");
    await page.go("#progress");
    await page.has("No study sessions yet");
  });

  await step("decks that were never studied show their mastery and due counts, with an empty history", "memory", async (page) => {
    await page.has("No study sessions yet");
    await page.run(`app.workspace().createDeck({ deckId: "d1", name: "Fresh", cards: [{ id: "c1", front: "a", back: "b" }, { id: "c2", front: "c", back: "d" }] })`);
    await page.has("Card mastery");
    await page.has("No study sessions yet");
    assert.match(await page.run(mastery), /New 2 \(100%\).*Learning 0.*Mastered 0.*0 cards due today\..*Fresh 0 of 2 mastered · 0 due Recall, last 30 days: –/);
    await page.shot("progress-unstudied");
    assert.equal(await page.run("document.querySelectorAll('input[name=range], .tile, [data-part=charts] *, [data-part=history] *, [data-part=gaps] *').length"), 0);
  });

  await step("unreadable progress is warned about without any study, beside the counts that can be read", "partly", async (page) => {
    await page.has("No study history to show");
    assert.match(await page.run(warnings), /Learning progress of “Broken” can't be read/);
    assert.match(await page.run(mastery), /New 1 \(100%\).*Readable 0 of 1 mastered/);
    assert.equal(await page.run("document.body.innerText.includes('No study sessions yet')"), false);
  });

  await step("when nothing can be counted, the figures are not available rather than zero", "wholly", async (page) => {
    await page.has("No study history to show");
    assert.match(await page.run(warnings), /“Readable”.*“Broken”|“Broken”.*“Readable”/);
    await page.size(390, 844);
    await page.shot("progress-unreadable");
    assert.match(await page.run(mastery), /Card mastery .*Not available.*By deck .*Not available/);
    assert.doesNotMatch(await page.run(mastery), /\d+ of \d+|cards? due|New \d/);
  });

  await step("visitors are told that nothing is recorded", "signedout", async (page) => {
    await page.has("Progress is kept in your own copy");
    assert.equal(await page.run("document.querySelectorAll('.tile').length"), 0);
  });

  await step("a workspace that can't be reached is not shown as empty", "unreadable", async (page) => {
    await page.has("Your progress can't be loaded");
    assert.equal(await page.run("document.body.innerText.includes('No study sessions yet')"), false);
    await page.run("window.off = null");
    await page.click("Try again");
    await page.has("No study sessions yet");
  });

  await step("work from another device appears by itself; the range changes period figures only (PRG-07)", "memory", async (page) => {
    await seeded(page);
    assert.deepEqual(await page.run(tiles), [
      "Study sessions 4 Last 30 days", "Cards reviewed 10 Last 30 days", "Successful recall 70% 7 of 10 · last 30 days", "Cards mastered 1 of 9 · as of today",
    ]);
    assert.equal(await page.run("named('30 days').checked"), true);
    await page.click("7 days");
    await page.waitFor("one('.tile').innerText.includes('Last 7 days')");
    assert.deepEqual(await page.run(tiles), [
      "Study sessions 3 Last 7 days", "Cards reviewed 7 Last 7 days", "Successful recall 71% 5 of 7 · last 7 days", "Cards mastered 1 of 9 · as of today",
    ]);
    assert.equal(await page.run("document.activeElement.value"), "7", "the filter keeps the focus");
    assert.equal(await page.run("document.querySelectorAll('[data-key=plot-reviewed] .column').length"), 7);
    assert.equal(await page.run("one('#live').innerText"), "Showing the last 7 days");
    await page.click("90 days");
    await page.waitFor("one('.tile').innerText.includes('Last 90 days')");
    assert.deepEqual((await page.run(tiles)).slice(0, 2), ["Study sessions 5 Last 90 days", "Cards reviewed 12 Last 90 days"]);
    assert.equal(await page.run("document.querySelectorAll('[data-key=plot-reviewed] .column').length"), 13);
    await page.run("seed = null; other.load()");
    // Another answer from the other device, without any action here.
    await page.run("(async () => { const id = other.newId(); other.startSession('his', { id, mode: 'reverse' }); other.recordAssessment(id, 'c1', { rating: 'good' }); await other.flush(); })()");
    await page.waitFor("one('.tile:nth-child(2) dd').innerText.startsWith('13')");
  });

  await step("history names deck, mode and recall; a deleted deck stays there and leaves the current counts (PRG-05, Q-23)", "memory", async (page) => {
    await seeded(page);
    const rows = await page.run(history);
    assert.equal(rows.length, 4);
    assert.match(rows[0], /^5 Mar 2027 Cell biology .* Classic 4 75%$/);
    assert.equal(rows[1], "4 Mar 2027 Old deck (deleted) Classic 2 100%");
    assert.equal(rows[2], "2 Mar 2027 History Classic 1 0%");
    const decks = await page.run("[...document.querySelectorAll('.deck-bars > li')].map((e) => e.innerText.replace(/\\s+/g, ' '))");
    assert.equal(decks.length, 2, "the deleted deck is not among the decks");
    assert.match(decks.join("|"), /History 0 of 4 mastered · 1 due Recall, last 30 days: 0% \(0 of 1\)/);
    await page.has("cards due today.");
    await page.click("History");
    await page.has("4 cards");
  });

  await step("each chart is one tab stop, read with the arrow keys or by pointing anywhere in it (UX-02)", "memory", async (page) => {
    await seeded(page);
    await page.click("7 days");
    assert.equal(await page.run("document.querySelectorAll('[data-part=charts] [tabindex]').length"), 2);
    await page.run("one('[data-key=plot-reviewed]').focus()");
    assert.equal(await page.run(tip("reviewed")), "5 Mar 2027: 4 cards reviewed", "today first");
    await page.key("ArrowLeft", 37);
    assert.equal(await page.run(tip("reviewed")), "4 Mar 2027: 2 cards reviewed");
    await page.key("Home", 36);
    assert.equal(await page.run(tip("reviewed")), "27 Feb 2027: 0 cards reviewed");
    await page.key("Escape", 27);
    assert.equal(await page.run(tip("reviewed")), "");
    await page.run("one('[data-key=plot-recall]').focus()");
    assert.equal(await page.run(tip("recall")), "5 Mar 2027: 75% recall (3 of 4)");
    await page.key("ArrowLeft", 37);
    assert.equal(await page.run(tip("recall")), "4 Mar 2027: 100% recall (2 of 2)", "days without study have no point");
    // The line and its points lie over the plot, and only there.
    assert.deepEqual(await page.run(`(() => {
      const plot = one("[data-key=plot-recall]"), lines = plot.querySelector(".lines"), r = plot.getBoundingClientRect();
      const same = (e) => { const b = e.getBoundingClientRect(); return Math.abs(b.left - r.left) <= 1 && Math.abs(b.top - r.top) <= 1 && Math.abs(b.width - r.width) <= 2 && Math.abs(b.height - r.height) <= 2; };
      const dots = [...lines.querySelectorAll(".dot")].map((e) => { const b = e.getBoundingClientRect(); return b.left >= r.left - 8 && b.right <= r.right + 8 && b.top >= r.top - 8 && b.bottom <= r.bottom + 8 && getComputedStyle(e).display === "block"; });
      return [document.querySelectorAll(".lines").length, getComputedStyle(lines).position, same(lines), same(lines.querySelector("svg")), dots.length > 0 && dots.every(Boolean)];
    })()`), [1, "absolute", true, true, true]);
    const at = await page.run("(() => { const b = one('[data-key=plot-reviewed]').getBoundingClientRect(); return { x: b.left + 2, y: b.top + b.height / 2 }; })()");
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
    await page.waitFor(`${tip("reviewed")} === "27 Feb 2027: 0 cards reviewed"`);
    await page.click("Show the chart figures as a table");
    assert.equal(await page.run("document.querySelectorAll('.figures tbody tr').length"), 7);
  });

  await step("fits a phone upright and sideways, a tablet and a desktop without scrolling sideways (UX-01)", "memory", async (page) => {
    await seeded(page);
    for (const [width, height, tileColumns, duoColumns] of [[360, 800, 2, 1], [390, 844, 2, 1], [844, 390, 2, 1], [768, 1024, 2, 1], [1280, 900, 4, 2]]) {
      await page.size(width, height);
      await page.waitFor(`innerWidth === ${width}`);
      assert.deepEqual(await page.run(`[${columns(".tiles")}, ${columns(".duo")}]`), [tileColumns, duoColumns], `columns at ${width}`);
      assert.equal(await page.run("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), true, `no sideways scrolling at ${width}`);
      // The tooltip at either end of a chart stays on the screen.
      await page.run("one('[data-key=plot-reviewed]').focus()");
      assert.equal(await page.run("(() => { const b = one('.tip:not(:empty)').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })()"), true, `tooltip at ${width}`);
      const small = await page.run("[...document.querySelectorAll('[data-part=head] label, summary, [data-part=charts] [tabindex]')].filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.outerHTML.slice(0, 80))");
      assert.deepEqual(small, [], `touch targets at ${width}`);
      await page.run("document.activeElement.blur(); scrollTo(0, 0)");
      await page.shot(`progress-${width}`);
      for (const [name, key] of [["mastery", "mastery"], ["history", "history"]]) {
        await page.run(`one('[data-part=${key}]').scrollIntoView()`);
        await page.shot(`progress-${width}-${name}`);
      }
    }
    await page.size(1280);
    await page.scheme("light");
    await page.run("scrollTo(0, 0)");
    await page.run("one('[data-key=plot-recall]').focus()");
    await page.shot("progress-light");
  });
});
