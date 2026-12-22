// Smoke tests for the DESIGN PROTOTYPE (not part of `npm test`).
//   node --test design-prototype/smoke.test.js
// Set SCREENSHOTS=1 to also write images to design-prototype/screenshots/.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const Mock = require("./data.js");

const EDGE = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && fs.existsSync(p));
const PAGE = pathToFileURL(path.join(__dirname, "index.html")).href;
const SHOTS = path.join(__dirname, "screenshots");
const WIDTHS = [360, 375, 390, 768, 1440, 1920];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("mock metrics reconcile", () => {
  const decks = Mock.ownDecks();
  const history = Mock.history();
  for (const range of [7, 30, 90]) {
    const m = Mock.metrics(decks, history, range);
    const total = (list, key) => list.reduce((n, x) => n + x[key], 0);
    assert.equal(total(m.buckets, "answered"), m.answered);
    assert.equal(total(m.buckets, "sessions"), m.sessions);
    assert.equal(total(m.buckets, "correct"), m.correct);
    assert.equal(total(m.history, "answered"), m.answered);
    assert.equal(m.mastered + m.learning + m.new, m.total);
    for (const key of ["total", "mastered", "due"]) assert.equal(total(m.byDeck, key), m[key]);
  }
  assert.equal(Mock.metrics(decks, history, 90).sessions, history.length);
  for (const s of history) {
    const deck = decks.find((d) => d.id === s.deckId);
    assert.ok(s.correct <= s.answered && s.answered <= deck.cards.filter((c) => c.state !== "new").length, s.date);
    assert.ok(s.date >= deck.created, "session before deck existed " + s.date);
  }
});

test("mock cards have complete, distinct, question-specific options", () => {
  const decks = Mock.ownDecks().concat(Mock.sampleDecks());
  const cards = decks.flatMap((d) => d.cards);
  assert.equal(cards.length, 62);
  for (const card of cards) {
    assert.ok(Mock.validChoices(card), card.front);
    const options = Mock.choiceOptions(card);
    assert.equal(options.length, 4);
    assert.equal(new Set(options).size, 4, card.front);
    assert.equal(options.filter((o) => o === card.back).length, 1, card.front);
  }
  for (const [front, back, wrong] of Mock.GENERATED) assert.ok(Mock.validChoices({ front, back, distractors: wrong }), front);
  // length must not give the answer away
  const uniquely = (pick) => cards.filter((c) => c.distractors.every((w) => pick(c.back.length, w.length))).length / cards.length;
  assert.ok(uniquely((a, b) => a > b) <= 0.35, "correct answer is too often the longest");
  assert.ok(uniquely((a, b) => a < b) <= 0.35, "correct answer is too often the shortest");
});

test("invalid or incomplete option sets are rejected", () => {
  const card = (distractors, back = "1789.") => ({ front: "Q", back, distractors });
  const bad = [
    card(undefined), card([]), card(["1776.", "1793."]), card(["1776.", "1793.", "1799.", "1804."]),
    card(["1776.", "1793.", ""]), card(["1776.", "1793.", "  ?  "]), card(["1776.", "1793.", null]),
    card(["1776.", "1793.", "1793."]), card(["1776.", "1793.", " 1793 "]), card(["1776.", "1793.", "1789"]),
    card(["Paris", "PARIS!", "Lyon"], "Nice"), card(["a", "b", "c"], ""),
  ];
  for (const value of bad) {
    assert.equal(Mock.validChoices(value), false, JSON.stringify(value));
    assert.equal(Mock.choiceOptions(value), null);
  }
});

test("the correct option has no favoured position", () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const seen = [0, 0, 0, 0];
  const card = { back: "right", distractors: ["a", "b", "c"] };
  for (let i = 0; i < 4000; i++) seen[Mock.choiceOptions(card, random).indexOf("right")]++;
  for (const n of seen) assert.ok(n > 900 && n < 1100, String(seen));
});

test("simulated scheduling follows the approved rules (docs/learning-model.md)", () => {
  const day = (n) => Mock.addDays(Mock.TODAY, n);
  const first = Mock.schedule(Mock.fresh(), "again", day(0));
  assert.equal(first.dueDate, day(0), "a new card rated Again stays due today");
  assert.equal(Mock.schedule(first, "good", day(0)).dueDate, day(1), "same-day success after a lapse restarts at 1 day");
  const good = Mock.schedule(Mock.fresh(), "good", day(0));
  assert.deepEqual([good.step, good.dueDate, good.state], [0, day(1), "learning"]);
  assert.equal(Mock.schedule(Mock.fresh(), "easy", day(0)).dueDate, day(3));
  const second = Mock.schedule(good, "good", day(1));
  assert.deepEqual([second.step, second.dueDate, second.state], [1, day(4), "mastered"]);
  const early = Mock.schedule(second, "good", day(2));
  assert.deepEqual([early.step, early.dueDate, early.good], [1, day(4), day(2)], "early success counts but does not reschedule");
  const hard = Mock.schedule(second, "hard", day(4));
  assert.deepEqual([hard.step, hard.state], [1, "learning"]);
  const unrated = Mock.schedule(second, "unrated", day(4));
  assert.deepEqual([unrated.step, unrated.dueDate, unrated.state], [1, day(7), "mastered"], "schedules as Hard, mastery unchanged");
  const lapsed = Mock.schedule(second, "again", day(2));
  assert.deepEqual([lapsed.step, lapsed.dueDate, lapsed.state], [0, day(2), "learning"]);
});

test("option comparison keeps accents, symbols and non-Latin text", () => {
  const ok = (back, distractors) => Mock.validChoices({ back, distractors });
  assert.ok(ok("año", ["ano", "anó", "aňo"]));
  assert.ok(ok("C++", ["C", "C#", "F#"]));
  assert.ok(ok("東京。", ["京都。", "大阪。", "名古屋。"]));
  assert.ok(ok("\u00e9", ["e", "è", "ê"]));
  assert.equal(ok("\u00e9", ["e\u0301", "è", "ê"]), false, "composed and decomposed forms are the same text");
  assert.equal(ok("Tokyo.", ["tokyo", "Kyoto.", "Osaka."]), false);
});

test("design prototype in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: process.env.SCREENSHOTS ? 1500000 : 540000 }, async (t) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-design-"));
  const child = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", "--no-first-run",
    "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  let port;
  for (let i = 0; i < 200 && !port; i++) {
    await sleep(50);
    if (fs.existsSync(portFile)) port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  }
  assert.ok(port, "browser did not start");

  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  const problems = [];
  let id = 0;
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) pending.get(msg.id)(msg);
    else if (msg.method === "Runtime.exceptionThrown") problems.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") problems.push("console.error");
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, (msg) => (msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });

  t.after(async () => {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    send("Browser.close").catch(() => {});
    await Promise.race([exited, sleep(5000)]);
    if (child.exitCode === null) child.kill();
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { t.diagnostic("profile kept: " + e.code); }
  });

  const run = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description + "\n" + expression);
    return result.result.value;
  };
  const waitFor = async (expression) => {
    for (let i = 0; i < 80; i++) {
      if (await run(expression)) return;
      await sleep(50);
    }
    assert.fail("timed out waiting for " + expression);
  };
  const click = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const text = (selector = "main") => run(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  const set = (selector, value, event = "change") => run(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
    el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })()`);
  const go = async (hash) => { await run(`location.hash = ${JSON.stringify(hash)}`); await sleep(80); };
  const key = async (k) => { await run(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true }))`); await sleep(20); };
  const appearance = (theme) => run(`(() => { const b = document.getElementById("theme-toggle");
    if ((b.dataset.icon === "sun") !== ${theme === "dark"}) b.click(); })()`);
  const systemScheme = async (value) => {
    await send("Emulation.setEmulatedMedia", { features: value ? [{ name: "prefers-color-scheme", value }] : [] });
    await sleep(80);
  };
  const persona = async (who) => { await set("#persona", who); await sleep(80); };
  const size = (width) => send("Emulation.setDeviceMetricsOverride", { width, height: width < 768 ? 812 : 900, deviceScaleFactor: 1, mobile: width < 768 });

  // Every visible control is at least 44px tall (inline text links excepted), and nothing scrolls sideways.
  const audit = () => run(`(() => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth) out.push("sideways scroll " + document.documentElement.scrollWidth);
    const scope = document.querySelector("dialog[open]") || document.querySelector(".shell");
    for (const el of scope.querySelectorAll("button, .btn, nav a, select, input:not([type=radio]), textarea, summary, label > input[type=radio]")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.height < 43.5) out.push("short " + (el.id || el.textContent.trim() || el.tagName) + " " + r.height);
      if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push("off screen " + (el.id || el.textContent.trim()));
    }
    // controls must not cover one another (sticky or fixed bars excepted)
    const controls = [...scope.querySelectorAll("button, .btn, input:not([type=radio]):not([type=range]), textarea, select")]
      .filter((el) => el.checkVisibility() && el.getBoundingClientRect().width && !el.closest("nav, [hidden], .save-bar"));
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.contains(b) || b.contains(a)) continue;
      const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) {
        out.push("overlap " + (a.id || a.textContent.trim()) + " / " + (b.id || b.textContent.trim()));
      }
    }
    // text must not be cut off inside its box
    for (const el of scope.querySelectorAll("h1, h2, h3, p, .btn, button, label, td, th, legend, summary")) {
      if (el.closest(".sr, .table-wrap, [hidden]") || el.matches(".sr, .segmented legend") || el.clientWidth <= 1 || !el.checkVisibility()) continue;
      if (el.scrollWidth > el.clientWidth + 1) out.push("clipped " + (el.id || el.textContent.trim().slice(0, 30)));
    }
    return out;
  })()`);

  await send("Runtime.enable");
  await send("Page.enable");
  await size(1440);
  await send("Page.navigate", { url: PAGE });
  await waitFor("document.readyState === 'complete' && !!document.querySelector('.deck')");
  const reload = async () => { await send("Page.reload"); await sleep(150); await waitFor("document.readyState === 'complete' && !!document.querySelector('.deck, .panel, .empty')"); };

  await t.test("appearance follows the system until toggled, for this launch only", async () => {
    const state = () => run(`(() => { const b = document.getElementById("theme-toggle");
      const shown = [...b.querySelectorAll("svg")].filter((s) => getComputedStyle(s).display !== "none").map((s) => s.getAttribute("class"));
      return [shown.join(), b.getAttribute("aria-label"), getComputedStyle(document.body).backgroundColor,
        document.documentElement.dataset.theme || "system"]; })()`);
    const light = (chosen) => ["moon", "Switch to dark appearance", "rgb(244, 245, 247)", chosen];
    const dark = (chosen) => ["sun", "Switch to light appearance", "rgb(16, 18, 22)", chosen];
    assert.equal(await run("document.querySelectorAll('#theme, .appearance').length"), 0);
    await systemScheme("light");
    await reload();
    assert.deepEqual(await state(), light("system"));
    await systemScheme("dark");
    assert.deepEqual(await state(), dark("system"));
    await click("#theme-toggle");
    assert.deepEqual(await state(), light("light"));
    await systemScheme("light");
    await systemScheme("dark");
    assert.deepEqual(await state(), light("light"), "override must survive system changes");
    await go("progress");
    assert.deepEqual(await state(), light("light"), "override must survive navigation");
    await click("#theme-toggle");
    assert.deepEqual(await state(), dark("dark"));
    await systemScheme("light");
    await reload();
    assert.deepEqual(await state(), light("system"), "a new launch follows the system");
    // same corner of the header on desktop and mobile
    for (const width of [1440, 390]) {
      await size(width);
      assert.ok(await run(`(() => { const b = document.getElementById("theme-toggle").getBoundingClientRect();
        const h = document.querySelector(".sidebar").getBoundingClientRect();
        return b.top - h.top >= 0 && b.top - h.top <= 24 && h.right - b.right <= 20 && b.width >= 44 && b.height >= 44; })()`), "position at " + width);
    }
    await size(1440);
    await systemScheme(null);
    await go("decks");
  });

  await t.test("landing page depends on who is viewing", async () => {
    assert.equal(await text("main h1"), "My Decks");
    await persona("new");
    assert.equal(await text("main h1"), "Generate");
    await persona("anon");
    assert.equal(await text("main h1"), "Sample decks");
    assert.equal(await run("document.querySelectorAll('.deck').length"), 3);
    await go("generate");
    assert.match(await text(), /needs your own copy/);
    await persona("returning");
  });

  await t.test("generate, review, edit, save and study", async () => {
    await persona("new");
    assert.equal(await run("document.getElementById('generate').disabled"), true);
    await set("#material", "Cells", "input");
    await set("#count", "20", "input");
    await click("#generate");
    assert.match(await text(), /Writing 20 cards/);
    await waitFor("!!document.querySelector('.draft')");
    assert.match(await text(), /You asked for 20 cards and got 12/);
    await set("#front-g0", "Edited front", "input");
    await click("[data-action='draft-remove'][data-id='g1']");
    await click("#gen-save");
    await waitFor("/11 cards added/.test(document.querySelector('main').textContent)");
    await click("[data-action='study']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.getElementById('flashcard')");
    assert.match(await text("#flashcard .text"), /Edited front/);
  });

  await t.test("material limit and failed generation", async () => {
    await persona("returning");
    await go("generate");
    await click("#source-material");
    await set("#material", "x".repeat(20001), "input");
    assert.equal(await run("document.getElementById('generate').disabled"), true);
    await set("#material", "Some notes", "input");
    await set("#outcome", "limit");
    await click("#generate");
    await waitFor("!!document.querySelector('.note.error')");
    assert.match(await text(), /usage limit/);
    assert.equal(await run("document.getElementById('material').value"), "Some notes");
    await set("#outcome", "ok");
  });

  await t.test("study with the keyboard, pause, resume and finish", async () => {
    await reload();
    await go("decks");
    await click("[data-action='study'][data-id='frv']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.getElementById('flashcard')");
    assert.equal(await run("getComputedStyle(document.querySelector('.sidebar')).display"), "none");
    await key(" ");
    assert.match(await text("#flashcard .label"), /Answer/);
    await key("3");
    assert.match(await text(), /2 of 12/);
    await key("Escape");
    await sleep(100);
    assert.match(await text(".resume"), /card 2 of 12/);
    await click(".resume a");
    await sleep(100);
    for (let i = 1; i < 12; i++) { await key(" "); await key(i === 1 ? "1" : "4"); }
    assert.match(await text(), /Session complete/);
    assert.match(await text(), /92%/);
    await go("progress");
    assert.match(await text(".tiles"), /Cards reviewed\d+/);
    const m = Mock.metrics(Mock.ownDecks(), Mock.history(), 30);
    assert.match(await text(".tiles"), new RegExp("Study sessions" + (m.sessions + 1)));
    assert.match(await text(".tiles"), new RegExp("Cards reviewed" + (m.answered + 12)));
  });

  await t.test("multiple choice has four options, one correct; reverse shows the back first", async () => {
    await go("decks");
    await click("[data-action='study'][data-id='bio']");
    await click("dialog input[value='choice']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.querySelector('.choice')");
    assert.equal(await run("document.querySelectorAll('.choice').length"), 4);
    await run("[...document.querySelectorAll('.choice')].find((b) => b.textContent.includes('ATP, the')).click()");
    assert.equal(await run("document.querySelectorAll('.choice.right').length"), 1);
    await key("g");
    assert.match(await text(), /2 of 16/);
    await click("[data-action='exit']");
    await sleep(100);
    await click("[data-action='study'][data-id='pbi']");
    await click("dialog input[value='reverse']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.getElementById('flashcard')");
    assert.match(await text("#flashcard .text"), /DAX calculation/);
  });

  await t.test("ending a paused session keeps the cards already rated", async () => {
    await reload();
    await go("decks");
    await click("[data-action='study'][data-id='bio']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.getElementById('flashcard')");
    await key(" ");
    await key("3");
    await click("[data-action='exit']");
    await sleep(100);
    await click("[data-action='session-discard']");
    await go("progress");
    const m = Mock.metrics(Mock.ownDecks(), Mock.history(), 30);
    assert.match(await text(".tiles"), new RegExp("Study sessions" + (m.sessions + 1)));
    assert.match(await text(".tiles"), new RegExp("Cards reviewed" + (m.answered + 1)));
  });

  await t.test("multiple choice uses the card's own options and leaves out cards without any", async () => {
    await reload();
    await go("deck-frv");
    await click("[data-action='card-add']");
    await set("#edit-front", "Added by hand", "input");
    await set("#edit-back", "No options", "input");
    await click("dialog [data-action='card-save']");
    await click("main [data-action='study']");
    assert.match(await text("#choice-note"), /12 of 13 cards/);
    await click("dialog input[value='choice']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.querySelector('.choice')");
    assert.match(await text(".study-top"), /1 of 12/);
    const shown = await run("[...document.querySelectorAll('.choice')].map((b) => b.textContent.replace(/^\\d\\s+/, '')).sort()");
    assert.deepEqual(shown, ["1776.", "1789.", "1793.", "1799."]);

    // editing a card's text drops options written for the old text
    await reload();
    await go("deck-s-solar");
    await go("deck-pbi");
    await click("[data-action='card-menu']");
    await click("dialog [data-action='card-edit']");
    await set("#edit-back", "A different answer", "input");
    await set("#edit-back", "A different answer");
    await click("dialog [data-action='card-save']");
    await click("dialog [data-action='edit-keep']");
    await click("main [data-action='study']");
    assert.match(await text("#choice-note"), /9 of 10 cards/);
    await click("dialog [data-action='close']");

    // a deck with no options offers no multiple choice
    await go("decks");
    await click("[data-action='deck-new']");
    await set("#name-input", "Empty", "input");
    await click("dialog [data-action='deck-name-save']");
    await sleep(80);
    await click("[data-action='card-add']");
    await set("#edit-front", "Q", "input");
    await set("#edit-back", "A", "input");
    await click("dialog [data-action='card-save']");
    await click("main [data-action='study']");
    assert.equal(await run("document.querySelector('dialog input[value=choice]').disabled"), true);
    assert.match(await text("#choice-note"), /isn't available/);
    await click("dialog [data-action='close']");
    await go("decks");
  });

  const startChoice = async (deck) => {
    await reload();
    await go("decks");
    await click(`[data-action='study'][data-id='${deck}']`);
    await click("dialog input[value='choice']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.querySelector('.choice')");
  };
  // edits a card from its deck page while the session is paused, then resumes
  const editWhilePaused = async (deck, cardId, answer) => {
    await click("[data-action='exit']");
    await sleep(100);
    await go("deck-" + deck);
    await click(`[data-action='card-menu'][data-id='${cardId}']`);
    await click("dialog [data-action='card-edit']");
    await set("#edit-back", answer, "input");
    await set("#edit-back", answer);
    await click("dialog [data-action='card-save']");
    await run("document.querySelector(\"dialog[open] [data-action='edit-keep']\")?.click()");
    await go("study-session");
  };

  await t.test("DEF-01: editing the shown card of a paused multiple-choice session leaves a valid question", async () => {
    await startChoice("bio");
    await editWhilePaused("bio", "bio-0", "Adenosine triphosphate.");
    await run("document.querySelector('.choice').click()");
    assert.equal(await run("document.querySelectorAll('.choice.right').length"), 1, "no option is marked correct");
  });

  await t.test("DEF-01: editing a not-yet-shown card of a paused multiple-choice session does not break it", async () => {
    await startChoice("bio");
    await editWhilePaused("bio", "bio-1", "In the nucleus.");
    await click("[data-action='next']");
    await sleep(60);
    assert.deepEqual(problems.splice(0), [], "the next question threw");
    assert.equal(await run("document.querySelectorAll('.choice').length"), 4);
  });

  await t.test("DEF-02: an answer cannot be changed with Skip and Previous", async () => {
    await startChoice("frv");
    await run("[...document.querySelectorAll('.choice')].find((b) => !b.textContent.includes('1789')).click()");
    await click("[data-action='next']");
    await click("[data-action='prev']");
    assert.equal(await run("document.querySelectorAll('.choice:not(:disabled)').length"), 0, "the question can be answered again");
    assert.equal(await run("document.querySelectorAll('.choice.wrong').length"), 1, "the first answer is not shown");
  });

  const tileValue = async (label) => Number((await text(".tiles")).match(new RegExp(label + "(\\d+)"))[1]);
  const open = async (hash = "decks", who = "returning") => {
    await reload();
    await set("#savemode", "ok");
    await set("#outcome", "ok");
    await persona(who);
    await go(hash);
  };
  const toast = () => text("#toast");
  const shows = (selector, pattern) => waitFor(`${pattern}.test(document.querySelector(${JSON.stringify(selector)}).textContent)`);

  await t.test("the first rating is final and is counted once", async () => {
    await open();
    await click("[data-action='study'][data-id='frv']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.getElementById('flashcard')");
    await key(" ");
    await key("1");
    await click("[data-action='prev']");
    assert.equal(await run("document.querySelectorAll('.rate:not(:disabled)').length"), 0);
    assert.equal(await run("document.querySelector('.rate[aria-pressed=true]').dataset.rating"), "again");
    assert.equal(await text(".study-nav [data-action='next']"), "Next");
    await click("#flashcard");
    await key("4");
    assert.match(await text(), /1 of 12/, "a second rating must not advance or count");
    await click("[data-action='exit']");
    await sleep(100);
    await go("progress");
    const m = Mock.metrics(Mock.ownDecks(), Mock.history(), 30);
    assert.equal(await tileValue("Cards reviewed"), m.answered + 1);
    assert.equal(await tileValue("Study sessions"), m.sessions + 1);
  });

  await t.test("a correct choice can be rated once; an unrated answer still counts", async () => {
    await startChoice("bio");
    await run("[...document.querySelectorAll('.choice')].find((b) => b.textContent.includes('ATP, the')).click()");
    await click("[data-action='next']");
    await click("[data-action='prev']");
    assert.equal(await run("document.querySelectorAll('.rate:not(:disabled)').length"), 4);
    await click(".rate.good");
    await click("[data-action='prev']");
    assert.equal(await run("document.querySelectorAll('.rate:not(:disabled)').length"), 0);
    await click("[data-action='exit']");
    await sleep(100);
    await go("progress");
    assert.equal(await tileValue("Cards reviewed"), Mock.metrics(Mock.ownDecks(), Mock.history(), 30).answered + 1);
  });

  await t.test("a card changed after answering keeps its recorded view and cannot be rated", async () => {
    await startChoice("bio");
    await run("[...document.querySelectorAll('.choice')].find((b) => b.textContent.includes('ATP, the')).click()");
    await editWhilePaused("bio", "bio-0", "Adenosine triphosphate.");
    assert.match(await text(), /ATP, the/, "the answered question shows what was answered");
    assert.equal(await run("document.querySelectorAll('.rate:not(:disabled)').length"), 0);
    assert.match(await text(), /can't be rated/);
  });

  await t.test("search covers personal and sample decks, for visitors too", async () => {
    await open();
    await set("#search", "Solar", "input");
    assert.match(await text("#deck-results"), /Solar system/);
    assert.doesNotMatch(await text("#deck-results"), /No decks match/);
    assert.equal(await run("document.querySelectorAll('#own-decks .deck').length"), 0);
    await set("#search", "o", "input");
    assert.ok(await run("document.querySelectorAll('#own-decks .deck').length > 0 && document.querySelectorAll('#sample-decks .deck').length > 0"));
    await set("#sort", "name");
    const names = (group) => run(`[...document.querySelectorAll('#${group} h3')].map((h) => h.textContent)`);
    for (const group of ["own-decks", "sample-decks"]) assert.deepEqual(await names(group), (await names(group)).slice().sort((a, b) => a.localeCompare(b)));
    await open("decks", "anon");
    await set("#search", "Solar", "input");
    assert.equal(await run("document.querySelectorAll('.deck').length"), 1);
    await set("#search", "zzz", "input");
    assert.match(await text("#deck-results"), /No decks match/);
  });

  const editCard = async (cardId) => {
    await click(`[data-action='card-menu'][data-id='${cardId}']`);
    await click("dialog [data-action='card-edit']");
  };
  const options = () => run("[0, 1, 2].map((n) => document.getElementById('edit-d' + n).value)");
  const cardRow = (n = 1) => text(`.card-list li:nth-child(${n})`);

  await t.test("answer options: validation, mock generation, and keep or reset after a text edit", async () => {
    await open("deck-bio");
    await editCard("bio-0");
    const original = await options();
    await set("#edit-d2", "", "input");
    await click("dialog [data-action='card-save']");
    assert.match(await text("#edit-error"), /all three/);
    await set("#edit-d2", original[0], "input");
    await click("dialog [data-action='card-save']");
    assert.match(await text("#edit-error"), /differ/);
    await set("#edit-d2", original[2], "input");
    await click("dialog [data-action='close']");

    // changing the question clears the old options; undoing the change restores them
    await editCard("bio-0");
    await set("#edit-front", "Changed?");
    assert.deepEqual(await options(), ["", "", ""]);
    await set("#edit-front", "What does the mitochondrion produce?");
    assert.deepEqual(await options(), original);
    await set("#edit-front", "What does a mitochondrion make?");
    await click("dialog [data-action='options-generate']");
    await waitFor("document.getElementById('edit-d0').value !== ''");
    assert.match(await text("#edit-note"), /not from AI/);
    await click("dialog [data-action='card-save']");
    assert.match(await text("dialog"), /What kind of change/);
    await click("dialog [data-action='edit-back']");
    assert.equal(await run("document.getElementById('edit-front').value"), "What does a mitochondrion make?");
    await click("dialog [data-action='card-save']");
    await click("dialog [data-action='edit-keep']");
    assert.match(await cardRow(), /Mastered.*Multiple choice: ready/);

    await editCard("bio-0");
    await set("#edit-back", "Something else entirely.");
    await click("dialog [data-action='card-save']");
    await click("dialog [data-action='edit-reset']");
    assert.match(await cardRow(), /New.*Not studied yet.*not ready/);

    // a generation failure leaves the card text alone
    await set("#outcome", "limit");
    await editCard("bio-1");
    await click("dialog [data-action='options-generate']");
    await waitFor("!document.getElementById('edit-error').hidden");
    assert.match(await text("#edit-error"), /usage limit/);
    await click("dialog [data-action='close']");
    await set("#outcome", "ok");

    await click("[data-action='card-menu'][data-id='bio-1']");
    await click("dialog [data-action='card-regen']");
    assert.match(await text("dialog"), /resets this card's progress/);
    await click("dialog [data-action='card-regen-accept']");
    assert.match(await cardRow(2), /Not studied yet.*not ready/);
  });

  await t.test("review: editing text clears options and partial options block saving", async () => {
    await open("generate", "new");
    await set("#material", "Cells", "input");
    await click("#generate");
    await waitFor("!!document.querySelector('.draft')");
    await set("#front-g0", "Different question", "input");
    await set("#front-g0", "Different question");
    assert.equal(await run("document.getElementById('opt-g0-0').value"), "");
    assert.match(await text("#status-g0"), /Not in multiple choice/);
    await click("[data-action='draft-reuse'][data-id='g0']");
    assert.match(await text("#status-g0"), /Ready/);
    await set("#opt-g1-0", "", "input");
    await click("#gen-save");
    assert.match(await text("#save-error"), /card 2/);
    await set("#opt-g1-0", "A new wrong answer", "input");
    await click("#gen-save");
    await shows("main", "/Deck saved/");
  });

  await t.test("a failed save is never reported as saved; retry and export recover it", async () => {
    await open("generate", "new");
    await set("#savemode", "failed");
    await set("#material", "Cells", "input");
    await click("#generate");
    await waitFor("!!document.querySelector('.draft')");
    await click("#gen-save");
    await shows("#banner", "/Not saved/");
    assert.match(await text(), /Deck not saved yet/);
    assert.doesNotMatch(await text() + await toast(), /Deck saved|added to My Decks/);
    await click("#banner [data-action='export-library']");
    assert.equal(await run("JSON.parse(document.getElementById('export-text').value).decks[0].cards.length"), 10);
    assert.match(await text("dialog"), /unsaved changes/);
    await click("dialog [data-action='close']");
    await click("#banner [data-action='retry-save']");
    await shows("#banner", "/Not saved/");
    await set("#savemode", "ok");
    await click("#banner [data-action='retry-save']");
    await shows("main", "/Deck saved/");
    assert.equal(await text("#banner"), "");

    await set("#savemode", "full");
    await go("decks");
    await click("#own-decks [data-action='menu']");
    await click("dialog [data-action='deck-rename']");
    await set("#name-input", "Kept in memory", "input");
    await click("dialog [data-action='deck-name-save']");
    await shows("#banner", "/storage is full/");
    assert.doesNotMatch(await toast(), /renamed/i);
    assert.match(await text("#own-decks"), /Kept in memory/);
  });

  await t.test("workspace states: loading, unavailable and lost access", async () => {
    await open();
    await set("#workspace", "loading");
    assert.match(await text(), /Loading your workspace/);
    assert.equal(await run("document.querySelectorAll('#sample-decks .deck').length"), 3);
    await go("generate");
    await set("#material", "Cells", "input");
    assert.equal(await run("document.getElementById('generate').disabled"), true);
    await set("#workspace", "slow");
    assert.match(await text(), /Can't reach your workspace yet/);
    await go("decks");
    await set("#workspace", "unavailable");
    assert.match(await text("#banner"), /can't be reached/);
    assert.match(await text(), /doesn't mean they're gone/);
    await go("progress");
    assert.match(await text(), /can't be loaded/);
    await click("#banner [data-action='workspace-retry']");
    assert.match(await text(".tiles"), /Study sessions/);
    await go("decks");
    assert.equal(await run("document.querySelectorAll('#own-decks .deck').length"), 3);

    await set("#workspace", "lost");
    await click("[data-action='study'][data-id='bio']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.getElementById('flashcard')");
    await key(" ");
    await key("3");
    await shows("#banner", "/Access to your workspace was lost/");
    assert.equal(await run("document.querySelectorAll('#banner [data-action=retry-save]').length"), 0);
    await click("#banner [data-action='export-library']");
    const file = JSON.parse(await run("document.getElementById('export-text').value"));
    assert.equal(file.decks[0].history.sessions.length, Mock.history().filter((s) => s.deckId === "bio").length + 1);
  });

  await t.test("inconsistent content and progress documents are reported and recoverable", async () => {
    await open();
    await set("#workspace", "damaged");
    assert.match(await text(".recovery"), /French Revolution: study progress is missing.*Organic chemistry/s);
    await click("[data-action='study'][data-id='frv']");
    assert.match(await text("dialog"), /Progress is missing/);
    assert.equal(await run("document.querySelectorAll('dialog [data-action=start]').length"), 0);
    await click("dialog [data-action='close']");
    await go("progress");
    assert.match(await text(), /left out of mastery and due counts/);
    assert.match(await text(), /Organic chemistry \(deleted\)/);
    const before = await tileValue("Study sessions");
    await go("decks");
    await click("[data-action='orphan-remove']");
    await click("dialog [data-action='orphan-remove-yes']");
    await click(".recovery [data-action='progress-reset']");
    await click("dialog [data-action='progress-reset-yes']");
    assert.equal(await run("document.querySelectorAll('.recovery .note').length"), 0);
    assert.match(await text("#own-decks"), /French Revolution.*next due|French Revolution.*not studied|French Revolution.*studied/s);
    await go("progress");
    assert.equal(await tileValue("Study sessions"), before, "past sessions stay counted");
  });

  const pick = async (source) => {
    await go("decks");
    await click("[data-action='import']");
    await click(`dialog [data-action='import-pick'][data-id='${source}']`);
  };

  await t.test("export and import: new decks, warnings, errors, sessions counted once", async () => {
    await open();
    await click("#own-decks [data-action='menu'][data-id='bio']");
    await click("dialog [data-action='deck-export']");
    let file = JSON.parse(await run("document.getElementById('export-text').value"));
    assert.equal(file.decks.length, 1);
    assert.ok(file.decks[0].cards.every((c) => c.progress && c.distractors.length === 3));
    assert.equal(file.removedDecksHistory, undefined);
    await click("dialog [data-action='close']");
    await click("[data-action='export-library']");
    file = JSON.parse(await run("document.getElementById('export-text').value"));
    assert.equal(file.decks.length, 3);
    assert.ok(file.removedDecksHistory);
    await click("dialog [data-action='close']");

    for (const [source, message] of [["damaged", /damaged/], ["newer", /newer version/]]) {
      await pick(source);
      assert.match(await text("#import-error"), message);
      await click("dialog [data-action='close']");
    }
    await pick("other");
    assert.match(await text("dialog"), /Chemistry basics43 ?2/);
    await click("dialog [data-action='import-commit']");
    await shows("#toast", "/Imported 1 deck/");
    await go("progress");
    const sessions = await tileValue("Study sessions");
    assert.equal(sessions, Mock.metrics(Mock.ownDecks(), Mock.history(), 30).sessions + 2);
    await pick("other");
    assert.match(await text("dialog"), /imported before.*2 past sessions.*not be counted again/s);
    assert.match(await text("dialog"), /Chemistry basics \(2\)/);
    await click("dialog [data-action='import-commit']");
    await pick("backup");
    await click("dialog [data-action='import-commit']");
    await go("progress");
    assert.equal(await tileValue("Study sessions"), sessions);
    await go("decks");
    assert.equal(await run("document.querySelectorAll('#own-decks .deck').length"), 10);
  });

  await t.test("reporting records a reason; deck page shows recall and due dates; version is visible", async () => {
    await open("deck-bio");
    await click("[data-action='card-menu'][data-id='bio-0']");
    await click("dialog [data-action='report']");
    await click("dialog [data-action='report-send']");
    assert.equal(await run("document.getElementById('report-error').hidden"), false);
    await set("#report-reason", "Mock reason: <wrong> unit", "input");
    await click("dialog [data-action='report-send']");
    assert.match(await cardRow(), /Reported: Mock reason: <wrong> unit/);
    assert.match(await text(), /Recall, last 30 days: \d+%/);
    assert.match(await text(), /Due today/);
    assert.match(await text(), /Due \d+ (Dec|Jan)/);
    assert.equal(await text("#version"), `AI Flashcards · version ${Mock.APP_VERSION} (design prototype)`);
    await go("deck-s-solar");
    await click("[data-action='study']");
    await click("dialog [data-action='start']");
    await waitFor("!!document.getElementById('flashcard')");
    await click("[data-action='report']");
    assert.match(await text("dialog"), /aren't kept/);
    await click("dialog [data-action='close']");
  });

  await t.test("progress tiles match the mock data for each range", async () => {
    await reload();
    await go("progress");
    for (const range of [7, 30, 90]) {
      await click("#range-" + range);
      const m = Mock.metrics(Mock.ownDecks(), Mock.history(), range);
      const tiles = await text(".tiles");
      for (const value of ["Study sessions" + m.sessions, "Cards reviewed" + m.answered,
        "Successful recall" + Math.round(m.recall * 100) + "%", "Cards mastered" + m.mastered]) assert.ok(tiles.includes(value), range + ": " + value);
    }
    assert.equal(await run("getComputedStyle(document.querySelector('.tiles')).gridTemplateColumns.split(' ').length"), 4);
    await size(375);
    assert.equal(await run("getComputedStyle(document.querySelector('.tiles')).gridTemplateColumns.split(' ').length"), 2);
    assert.equal(await run("getComputedStyle(document.querySelector('nav')).position"), "fixed");
    await size(1440);
  });

  await t.test("deck management: search, rename, add card, delete with confirmation", async () => {
    await go("decks");
    await set("#search", "power", "input");
    assert.equal(await run("document.querySelectorAll('#deck-results .deck').length"), 1);
    await set("#search", "zzz", "input");
    assert.match(await text("#deck-results"), /No decks match/);
    await click("[data-action='search-clear']");
    await click("[data-action='menu'][data-id='pbi']");
    await click("dialog [data-action='deck-rename']");
    await set("#name-input", "Power BI <renamed>", "input");
    await click("dialog [data-action='deck-name-save']");
    assert.match(await text("#deck-results"), /Power BI <renamed>/);
    await go("deck-pbi");
    await click("[data-action='card-add']");
    await click("dialog [data-action='card-save']");
    assert.equal(await run("document.getElementById('edit-error').hidden"), false);
    await set("#edit-front", "Q", "input");
    await set("#edit-back", "A", "input");
    await click("dialog [data-action='card-save']");
    assert.match(await text(), /11 cards/);
    await go("decks");
    await click("[data-action='menu'][data-id='pbi']");
    await click("dialog [data-action='deck-delete']");
    await click("dialog [data-action='deck-delete-yes']");
    await sleep(60);
    assert.equal(await run("document.querySelectorAll('#own-decks .deck').length"), 2);
  });

  // every new or changed screen, by name
  const SCENES = {
    "decks-search": async () => { await set("#search", "so", "input"); },
    "deck-detail": async () => { await go("deck-bio"); },
    "card-editor": async () => { await go("deck-bio"); await editCard("bio-0"); },
    "card-editor-stale": async () => { await go("deck-bio"); await editCard("bio-0"); await set("#edit-front", "What does a mitochondrion make?"); },
    "change-kind": async () => {
      await go("deck-bio");
      await editCard("bio-0");
      await set("#edit-front", "What does a mitochondrion make?");
      await click("dialog [data-action='card-save']");
    },
    "report": async () => { await go("deck-bio"); await click("[data-action='card-menu'][data-id='bio-0']"); await click("dialog [data-action='report']"); },
    "review-options": async () => {
      await go("generate");
      await set("#material", "Cell biology", "input");
      await click("#generate");
      await waitFor("!!document.querySelector('.draft')");
      await click("#options-g0 summary");
    },
    "save-failed": async () => {
      await set("#savemode", "failed");
      await click("#own-decks [data-action='menu']");
      await click("dialog [data-action='deck-rename']");
      await click("dialog [data-action='deck-name-save']");
      await shows("#banner", "/Not saved/");
    },
    "storage-full": async () => {
      await set("#savemode", "full");
      await click("#own-decks [data-action='menu']");
      await click("dialog [data-action='deck-rename']");
      await click("dialog [data-action='deck-name-save']");
      await shows("#banner", "/storage is full/");
    },
    "saving": async () => {
      await click("#own-decks [data-action='menu']");
      await click("dialog [data-action='deck-rename']");
      await click("dialog [data-action='deck-name-save']");
    },
    "loading": async () => { await set("#workspace", "loading"); },
    "slow": async () => { await set("#workspace", "slow"); },
    "unavailable": async () => { await set("#workspace", "unavailable"); },
    "access-lost": async () => { await set("#workspace", "lost"); },
    "damaged": async () => { await set("#workspace", "damaged"); },
    "damaged-progress": async () => { await set("#workspace", "damaged"); await go("progress"); },
    "export-library": async () => { await click("[data-action='export-library']"); },
    "import-choose": async () => { await click("[data-action='import']"); },
    "import-error": async () => { await pick("damaged"); },
    "import-duplicate": async () => { await pick("other"); await click("dialog [data-action='import-commit']"); await pick("other"); },
    "answered-again": async () => {
      await click("[data-action='study'][data-id='bio']");
      await click("dialog [data-action='start']");
      await waitFor("!!document.getElementById('flashcard')");
      await key(" ");
      await key("3");
      await click("[data-action='prev']");
    },
  };

  await t.test("layout of new screens: both themes, 360, 390, 768 and 1440", async () => {
    const failures = [];
    for (const theme of ["light", "dark"]) {
      for (const width of [360, 390, 768, 1440]) {
        for (const [name, scene] of Object.entries(SCENES)) {
          await size(width);
          await open();
          await appearance(theme);
          await scene();
          for (const problem of await audit()) failures.push(`${theme} ${width} ${name}: ${problem}`);
        }
      }
    }
    await size(1440);
    await reload();
    assert.deepEqual([...new Set(failures)], []);
  });

  await t.test("layout: no sideways scroll or small targets, both themes, every width", async () => {
    await reload();
    const failures = [];
    for (const theme of ["light", "dark"]) {
      await appearance(theme);
      for (const width of WIDTHS) {
        await size(width);
        for (const who of ["returning", "new", "anon"]) {
          await persona(who);
          for (const hash of ["generate", "decks", "study", "progress", who === "anon" ? "deck-s-solar" : "deck-bio"]) {
            await go(hash);
            for (const problem of await audit()) failures.push(`${theme} ${width} ${who} ${hash}: ${problem}`);
          }
        }
        await persona("returning");
        await click("[data-action='study'][data-id='bio']");
        for (const problem of await audit()) failures.push(`${theme} ${width} mode dialog: ${problem}`);
        await click("dialog [data-action='start']");
        await sleep(100);
        await key(" ");
        for (const problem of await audit()) failures.push(`${theme} ${width} session: ${problem}`);
        await go("generate");
        await set("#material", "Cells", "input");
        await click("#generate");
        await waitFor("!!document.querySelector('.draft')");
        for (const problem of await audit()) failures.push(`${theme} ${width} preview: ${problem}`);
      }
    }
    await reload(); // back to the system appearance
    assert.deepEqual([...new Set(failures)], []);
  });

  await t.test("text contrast is at least 4.5:1 in both themes", async () => {
    const pairs = [["ink", "bg"], ["ink", "surface"], ["muted", "bg"], ["muted", "surface"], ["muted", "sunken"],
      ["accent", "surface"], ["accent", "accent-soft"], ["accent", "bg"], ["accent-ink", "accent"], ["danger", "surface"], ["ink", "accent-soft"]];
    for (const scheme of ["light", "dark"]) {
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
      const low = await run(`(() => {
        const css = getComputedStyle(document.documentElement);
        const lum = (name) => { const h = css.getPropertyValue("--" + name).trim().slice(1);
          const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
          return .2126 * r + .7152 * g + .0722 * b; };
        return ${JSON.stringify(pairs)}.map(([a, b]) => { const x = lum(a), y = lum(b);
          return [a, b, (Math.max(x, y) + .05) / (Math.min(x, y) + .05)]; }).filter((p) => !(p[2] >= 4.5));
      })()`);
      assert.deepEqual(low, [], scheme);
    }
    await send("Emulation.setEmulatedMedia", { features: [] });
  });

  await t.test("screenshots", { skip: !process.env.SCREENSHOTS && "set SCREENSHOTS=1" }, async () => {
    fs.mkdirSync(SHOTS, { recursive: true });
    const shot = async (name, full = true) => {
      await sleep(120);
      await run("document.activeElement.blur(); document.getElementById('toast').textContent = ''");
      // Grow the viewport to the page height so the fixed bottom bar sits at the end.
      const width = await run("innerWidth");
      const height = width < 768 ? 812 : 900;
      if (full) {
        const tall = await run("document.documentElement.scrollHeight");
        await send("Emulation.setDeviceMetricsOverride", { width, height: Math.max(height, tall), deviceScaleFactor: 1, mobile: width < 768 });
        await sleep(100);
      }
      const image = await send("Page.captureScreenshot", {});
      fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(image.data, "base64"));
      await size(width);
    };
    await reload();
    for (const [device, width] of [["desktop", 1440], ["mobile", 390]]) {
      for (const theme of ["light", "dark"]) {
        await size(width);
        await appearance(theme);
        await persona("returning");
        for (const hash of ["generate", "decks", "study", "progress"]) {
          await go(hash);
          await shot(`${device}-${theme}-${hash}`);
        }
        if (device === "mobile") {
          // the screen as a phone shows it, scrolled to the end, with the fixed bar
          await run("scrollTo(0, document.documentElement.scrollHeight)");
          assert.ok(await run("[...document.querySelectorAll('nav a')].every((a) => { const r = a.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('a') === a; })"), "bottom navigation is covered");
          await shot(`mobile-${theme}-progress-viewport`, false);
          await run("scrollTo(0, 0)");
        }
      }
      await appearance("light");
      await go("decks");
      await click("[data-action='study'][data-id='bio']");
      await click("dialog [data-action='start']");
      await sleep(100);
      await key(" ");
      await shot(`${device}-light-session`);
      await go("generate");
      await set("#material", "Cell biology", "input");
      await click("#generate");
      await waitFor("!!document.querySelector('.draft')");
      await shot(`${device}-light-preview`, false);
      await reload();
    }
    for (const [device, width] of [["desktop", 1440], ["mobile", 390]]) {
      for (const theme of ["light", "dark"]) {
        for (const [deck, name] of [["frv", "revolution"], ["s-capitals", "capitals"]]) {
          await reload();
          await size(width);
          await appearance(theme);
          await persona("returning");
          await click(`[data-action='study'][data-id='${deck}']`);
          await click("dialog input[value='choice']");
          await click("dialog [data-action='start']");
          await waitFor("!!document.querySelector('.choice')");
          await shot(`mc-${device}-${theme}-${name}`, false);
          if (theme === "light" && deck === "frv") {
            await click(".choice");
            await shot(`mc-${device}-${theme}-${name}-answered`, false);
          }
        }
      }
    }
    for (const [device, width] of [["desktop", 1440], ["mobile", 390]]) {
      for (const theme of ["light", "dark"]) {
        for (const [name, scene] of Object.entries(SCENES)) {
          await size(width);
          await open();
          await appearance(theme);
          await scene();
          // dialogs are photographed as the screen shows them
          await shot(`new-${device}-${theme}-${name}`, !(await run("!!document.querySelector('dialog[open]')")));
        }
      }
    }
    await reload();
    await size(768);
    await appearance("light");
    await persona("returning");
    for (const hash of ["generate", "decks", "study", "progress"]) {
      await go(hash);
      await shot(`tablet-light-${hash}`);
    }
    await reload(); // back to the system appearance
  });

  assert.deepEqual(problems, []);
});
