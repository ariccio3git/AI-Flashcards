// The explanations of the mastery states (UI-15) in a real browser: every legend, by
// mouse, click, tap and keyboard, without moving anything. Storage is simulated. Set
// SCREENSHOT_DIR to keep pictures.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EDGE, serve, launch, sleep } = require("./support/edge.js");

const MEMORY = `
  window.platform = Flashcards.memoryPlatform.openMemoryPlatform();
  window.app = Flashcards.app.startApp({ development: true, openPlatform: async () => platform, today: () => "2027-03-05" });`;

const card = (id) => ({ id, front: `Question ${id}?`, back: `Answer ${id}` });
const SEED = `app.workspace().createDeck({ deckId: "d1", name: "Geography", cards: ${JSON.stringify([card("c1"), card("c2"), card("c3")])} }).ok`;

const MEANINGS = [
  "This card has not been assessed yet.",
  "This card has been assessed but has not yet met the mastery criteria.",
  "Rated Good or Easy twice consecutively on different days. A Hard or Again rating returns it to Learning.",
];
// Where a legend is, and the address of each page that has one.
const LEGENDS = [["My Decks", "#decks", ".mastery-key"], ["a deck", "#deck-d1", ".deck-progress"], ["Progress", "#progress", "[data-part=mastery]"]];

test("mastery legend explanations in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 240000 }, async (t) => {
  const site = await serve({ memory: { start: MEMORY } });
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); });
  const step = (name, body) => t.test(name, async () => {
    const page = await browser.open(`${site.address}/memory/index.html`);
    await page.waitFor("document.readyState === 'complete' && !!one('main h1, main .empty')");
    await page.size(1280);
    await page.run(SEED);
    await body(page);
    assert.deepEqual(page.problems, []);
    page.close();
  });

  const open = "[...document.querySelectorAll('[role=tooltip]')].filter((e) => !e.hidden).map((e) => e.innerText).join('|')";
  const term = (n) => `document.querySelectorAll('.legend .term')[${n}]`;
  const visit = async (page, hash) => {
    await page.go(hash);
    await page.waitFor(`location.hash === ${JSON.stringify(hash)} && document.querySelectorAll('.legend .term').length === 3`);
  };
  const middle = (page, expression) => page.run(`{ const e = ${expression}; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); JSON.parse(JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 })) }`);
  const mouse = async (page, expression, press = false) => {
    const at = await middle(page, expression);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
    if (press) for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  };
  const away = (page) => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
  const tap = async (page, expression) => {
    const at = await middle(page, expression);
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(100);
  };
  // What the page looks like apart from the explanation: every box that must not move.
  const boxes = "JSON.stringify([...document.querySelectorAll('.legend li, .meter, .meter i, .deck, .panel')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height].map(Math.round); }))";

  await step("every legend item has its explanation, for screen readers too, and looks as before", async (page) => {
    for (const [label, hash, place] of LEGENDS) {
      await visit(page, hash);
      assert.equal(await page.run(`[...document.querySelectorAll('${place} .legend .term')].map((e) => e.innerText.split(' ')[0]).join()`), "New,Learning,Mastered", label);
      assert.deepEqual(await page.run("[...document.querySelectorAll('.legend .term')].map((e) => document.getElementById(e.getAttribute('aria-describedby')).textContent)"), MEANINGS, label);
      const { nodes } = await page.send("Accessibility.getFullAXTree");
      const buttons = nodes.filter((node) => !node.ignored && node.role?.value === "button" && /^(New|Learning|Mastered)( \d.*)?$/.test(node.name?.value));
      assert.deepEqual(buttons.map((node) => node.description?.value), MEANINGS, label);
      assert.equal(await page.run(open), "", "nothing is open unasked");
      // Plain text to look at, in a line of the usual height; the button around it is larger.
      assert.deepEqual(await page.run(`[...document.querySelectorAll('.legend .term')].map((e) => { const s = getComputedStyle(e), li = e.parentElement, l = getComputedStyle(li);
        return [s.borderTopWidth, s.backgroundColor, s.fontSize === l.fontSize && s.color === l.color, Math.abs(li.getBoundingClientRect().height - 1.5 * parseFloat(l.fontSize)) < 1, e.getBoundingClientRect().height >= 43.5].join(); })`),
      Array(3).fill("0px,rgba(0, 0, 0, 0),true,true,true"), label);
    }
    assert.deepEqual(await page.run("[...document.querySelectorAll('[data-part=mastery] .legend .term')].map((e) => e.innerText)"), ["New 3 (100%)", "Learning 0 (0%)", "Mastered 0 (0%)"]);
  });

  await step("mouse: shown on hover, kept by a click, one at a time, and nothing moves", async (page) => {
    for (const [label, hash] of LEGENDS) {
      await visit(page, hash);
      await middle(page, term(0));
      const before = await page.run(boxes);
      await mouse(page, term(2));
      assert.equal(await page.run(open), MEANINGS[2], `${label}: hover`);
      assert.equal(await page.run(boxes), before, `${label}: nothing moves`);
      await mouse(page, "one('[role=tooltip]:not([hidden]) > span')"); // the pointer may go onto it
      assert.equal(await page.run(open), MEANINGS[2], `${label}: it can be pointed at`);
      await away(page);
      assert.equal(await page.run(open), "", `${label}: gone with the pointer`);
      await mouse(page, term(0), true);
      await away(page);
      assert.equal(await page.run(open), MEANINGS[0], `${label}: a click keeps it`);
      await mouse(page, term(1), true);
      assert.equal(await page.run(open), MEANINGS[1], `${label}: one at a time`);
      await mouse(page, term(1), true);
      assert.equal(await page.run(open), "", `${label}: a second click closes`);
      await mouse(page, term(1), true);
      await mouse(page, "one('main h1')", true);
      assert.equal(await page.run(open), "", `${label}: a click elsewhere closes`);
      await mouse(page, term(0));
      await page.key("Escape", 27);
      assert.equal(await page.run(open), "", `${label}: Escape closes, also when only hovered`);
    }
  });

  await step("keyboard: shown on focus, closed by Escape or by moving on, opened again by Enter", async (page) => {
    for (const [label, hash] of LEGENDS) {
      await visit(page, hash);
      await page.run(`{ const all = [...document.querySelectorAll('a, button, input, select, summary, [tabindex]')]; all[all.indexOf(${term(0)}) - 1].focus(); }`);
      for (const n of [0, 1, 2]) {
        await page.key("Tab", 9);
        assert.equal(await page.run(`document.activeElement === ${term(n)}`), true, `${label}: reached by Tab`);
        assert.equal(await page.run(open), MEANINGS[n], `${label}: shown`);
      }
      assert.equal(await page.run("getComputedStyle(document.activeElement.firstElementChild).outlineStyle"), "solid", "the focus shows");
      await page.key("Escape", 27);
      assert.equal(await page.run(open), "", `${label}: Escape`);
      await page.key("Enter", 13, { text: "\r" });
      assert.equal(await page.run(open), MEANINGS[2], `${label}: Enter`);
      await page.key("Tab", 9);
      assert.equal(await page.run(open), "", `${label}: closed on moving on`);
    }
  });

  await step("where a legend wraps, the text of each item still belongs to that item", async (page) => {
    for (const width of [320, 360, 390, 1280]) {
      await page.size(width, 740);
      for (const [label, hash] of LEGENDS) {
        await visit(page, hash);
        // Both ends and the middle of the text, near its top and its bottom.
        assert.deepEqual(await page.run(`[...document.querySelectorAll('.legend .term')].flatMap((e) => { e.scrollIntoView({ block: "center" });
          const r = e.firstElementChild.getBoundingClientRect();
          return [r.left + 1, r.x + r.width / 2, r.right - 1].flatMap((x) => [r.top + 1, r.bottom - 1].map((y) => document.elementFromPoint(x, y)?.closest(".term") === e)); }).filter((hit) => !hit)`), [], `${label} at ${width}`);
      }
    }
  });

  await step("phone: shown on a tap, closed by a second tap or a tap elsewhere, and always inside the screen", async (page) => {
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    // Every item on the usual phone width; then the longest explanation on the narrowest
    // width and sideways. Kept short because headless Edge can take seconds over a tap.
    for (const [width, height, items] of [[390, 740, [0, 1, 2]], [360, 740, [2]], [844, 390, [2]]]) {
      await page.size(width, height);
      for (const [label, hash] of LEGENDS) {
        await visit(page, hash);
        for (const n of items) {
          await tap(page, term(n));
          assert.equal(await page.run(open), MEANINGS[n], `${label} at ${width}: tap`);
          assert.equal(await page.run("(() => { const r = one('[role=tooltip]:not([hidden]) > span').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; })()"), true, `${label} at ${width}: inside`);
          if (width === 390 && n === 2) await page.shot(`legend-${hash.slice(1)}`);
          if (width === 390) {
            await tap(page, term(n));
            assert.equal(await page.run(open), "", `${label}: a second tap closes`);
            await tap(page, term(n));
          }
          await tap(page, "one('main h1')");
          assert.equal(await page.run(open), "", `${label} at ${width}: a tap elsewhere closes`);
        }
      }
    }
    await page.scheme("dark");
    await visit(page, "#progress");
    await tap(page, term(2));
    await page.shot("legend-dark");
  });
});
