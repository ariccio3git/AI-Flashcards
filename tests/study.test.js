// Studying in a real browser (STU-01 to STU-06, PRG-01, PRG-02, Q-31, Q-39): sample and
// personal decks, the three modes, pausing, finishing, results and layout. Storage is
// simulated, so nothing here shows how a real platform saves. Set SCREENSHOT_DIR to keep
// pictures.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EDGE, serve, launch, sleep } = require("./support/edge.js");

// The source of the card order (STU-07). These values leave the deck order as it is, so
// that the steps know which card comes next; a step that is about the order sets its own.
const DECK_ORDER = `window.random = () => 0.999999;`;
const MEMORY = `
  ${DECK_ORDER}
  window.day = "2027-03-05";
  window.platform = Flashcards.memoryPlatform.openMemoryPlatform();
  window.app = Flashcards.app.startApp({ development: true, openPlatform: async () => platform, today: () => window.day, random: () => window.random() });`;
// The pretended platform's documents survive a reload.
const SIGNED = (uid) => `
  ${DECK_ORDER}
  const sim = window.sim = standIn.createPlatform();
  for (const [key, value] of JSON.parse(localStorage.getItem("sim" + location.pathname) || "[]")) sim.docs.set(key, value);
  addEventListener("pagehide", () => localStorage.setItem("sim" + location.pathname, JSON.stringify([...sim.docs])));
  const page = sim.page(${JSON.stringify(uid)}, { before: async () => { if (window.off) throw sim.fail(window.off); } });
  window.app = Flashcards.app.startApp({ development: true, random: () => window.random(), today: () => "2027-03-05", openPlatform: () => Flashcards.claudePlatform.openClaudePlatform({ claude: page.claude, page: window, browserStorage: localStorage }) });`;
const FILES = ["storage/artifact-adapter.js", "platform/claude.js", "stand-in.js"];
const SCENARIOS = {
  memory: { start: MEMORY },
  signedin: { start: SIGNED("u_sim"), scripts: FILES },
  signedout: { start: SIGNED(null), scripts: FILES },
};

const card = (id, front, back, ...distractors) => ({ id, front, back, ...(distractors.length ? { distractors } : {}) });
const CARDS = [
  card("c1", "Capital of France?", "Paris", "Lyon", "Nice", "Lille"),
  card("c2", "Capital of Italy?", "Rome", "Milan", "Turin", "Naples"),
  card("c3", "Capital of Spain?", "Madrid", "Seville", "Valencia", "Bilbao"),
];
const seed = (cards = CARDS, id = "d1", name = "Geography") => `app.workspace().createDeck({ deckId: "${id}", name: "${name}", cards: ${JSON.stringify(cards)} }).ok`;
const text = "one('.flashcard .text').innerText";
const counter = "one('.study-top p').innerText";
const session = (deck = "d1") => `app.workspace().activeSession("${deck}")`;
const stored = (id) => `(app.workspace().get("d1").cards.find((c) => c.id === "${id}").state)`;
const active = "document.activeElement.dataset.key";
const press = async (page, key) => {
  const codes = { " ": 32, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowRight: 39 };
  await page.key(key, codes[key] ?? key.toUpperCase().charCodeAt(0), key === "Enter" ? { text: "\r" } : key.length === 1 ? { text: key } : {});
};
// Selects a mode and a scope in the open dialog, then starts.
const begin = async (page, mode = "Classic", scope, label = "Start studying") => {
  await page.waitFor("one('dialog').open");
  await page.run(`[...one('dialog').querySelectorAll('label.choice')].find((l) => l.innerText.startsWith(${JSON.stringify(mode)})).querySelector('input').click()`);
  if (scope) await page.run(`[...one('dialog').querySelectorAll('label.choice')].find((l) => l.innerText.startsWith(${JSON.stringify(scope)})).querySelector('input').click()`);
  await page.click(label);
  await page.waitFor("location.hash === '#study-session' && !!one('.study-top')");
};
// Chooses the right or a wrong option of the card on screen.
const choose = async (page, answers, right = true) => {
  const front = await page.run("one('.flashcard .text').innerText");
  const back = answers.find((one) => one.front === front).back;
  await page.run(`[...document.querySelectorAll('.quiz-option')].find((b) => (b.querySelector('.option-text').textContent === ${JSON.stringify(back)}) === ${right}).click()`);
  return { front, back };
};

test("studying in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 240000 }, async (t) => {
  const site = await serve(SCENARIOS);
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); });
  const step = (name, scenario, body) => t.test(name, async () => {
    const page = await browser.open(`${site.address}/${scenario}/index.html`);
    await page.waitFor("document.readyState === 'complete' && !!one('main h1, main .empty')");
    await page.size(1280);
    await body(page);
    assert.deepEqual(page.problems, []);
    page.close();
  });

  await step("Classic by keyboard: reveal, rate, finish, results, missed cards again (STU-01, STU-04, Q-31, Q-39)", "memory", async (page) => {
    await page.run(seed());
    await page.click("Study deck Geography");
    await begin(page);
    assert.equal(await page.run(counter), "1 of 3 · 2 left");
    assert.equal(await page.run(active), "flashcard", "the card has the focus");
    assert.equal(await page.run("getComputedStyle(one('#nav')).display"), "none", "no navigation during a session");
    assert.equal(await page.run("!!one('.ratings')"), false, "no rating before the answer is shown");
    const below = () => page.run("one('[data-key=next]').getBoundingClientRect().top");
    const place = await below();
    await press(page, "3");
    assert.equal(await page.run(`${session()}.answered`), 0);

    await press(page, " ");
    await page.waitFor(`${text} === "Paris"`);
    assert.equal(await below(), place, "the buttons below don't move when the ratings appear");
    assert.equal(await page.run(active), "flashcard");
    await press(page, "Enter");
    await page.waitFor(`${text} === "Capital of France?"`);
    await press(page, "Enter");
    assert.deepEqual(await page.run("[...document.querySelectorAll('.rate')].map((b) => `${b.getAttribute('aria-label')} ${b.querySelector('kbd').textContent}`)"), ["Easy 1", "Good 2", "Hard 3", "Again 4"]);
    await page.has("Keys: Space reveal · 1 Easy, 2 Good, 3 Hard, 4 Again");
    await press(page, "4"); // Again
    await page.waitFor(`${text} === "Capital of Italy?"`);
    assert.equal(await page.run(counter), "2 of 3 · 1 left · 0% recalled");
    assert.equal(await page.run(`${stored("c1")}.due`), "2027-03-05");

    // The first rating is final.
    await press(page, "ArrowLeft");
    await page.waitFor(`${text} === "Capital of France?"`);
    await page.has("Rating recorded. The first rating is final.");
    assert.equal(await page.run("[...document.querySelectorAll('.rate')].every((b) => b.disabled)"), true);
    assert.equal(await page.run("one('.rate[aria-pressed=true]').getAttribute('aria-label')"), "Again");
    await press(page, "1");
    assert.equal(await page.run(`${stored("c1")}.step + ${stored("c1")}.due`), "02027-03-05");
    await press(page, "ArrowRight");

    await page.run("one('.flashcard').click()");
    await page.click("Good");
    await page.waitFor(`${text} === "Capital of Spain?"`);
    // The last card never finishes the session, whatever is done on it.
    await press(page, " ");
    await press(page, "1"); // Easy
    await page.has("That was the last card. Finish the session when you're ready.");
    await press(page, "ArrowRight");
    assert.equal(await page.run("location.hash + " + counter), "#study-session3 of 3 · 0 left · 67% recalled");
    assert.equal(await page.run(`${session()}.status`), "open");
    assert.equal(await page.run(active), "finish");
    assert.equal(await page.run(`${stored("c3")}.step`), 1, "Easy on a new card");

    await page.click("Finish session");
    await page.has("Session complete");
    await page.has("successful recall · 2 of 3 answers");
    assert.equal(await page.run("one('.summary-score').innerText"), "67%");
    assert.equal(await page.run("[...document.querySelectorAll('.summary dd')].map((e) => e.innerText).join()"), "1,1,0,1");
    assert.equal(await page.run(session()), null);
    assert.doesNotMatch(await page.run("document.body.innerText"), /\bsaved to\b|safe/i);

    assert.equal(await page.run("!!named('Study this deck again')"), true);
    await page.click("Study 1 missed again");
    await page.waitFor(`${counter} === "1 of 1 · 0 left"`);
    assert.equal(await page.run(text), "Capital of France?");
    assert.equal(await page.run(`${session()}.scope`), "missed");
    await press(page, " ");
    await press(page, "2"); // Good
    await page.click("Finish session");
    await page.has("successful recall · 1 of 1 answer");
    assert.equal(await page.run("!!named('Study 1 missed again')"), false);
    assert.equal(await page.run(`${stored("c1")}.due`), "2027-03-06", "rule 2: a repeat on the same day");
    await page.click("Done");
    await page.go("#deck-d1");
    await page.has("Successful recall: 75% (3 of 4 assessments)");
    assert.equal(await page.run("app.workspace().history('d1').totals.sessions"), 2);
  });

  await step("Reverse shows the answer first and feeds the same card state (STU-03)", "memory", async (page) => {
    await page.run(seed());
    await page.go("#deck-d1");
    await page.click("Study deck");
    await begin(page, "Reverse");
    assert.equal(await page.run(text), "Paris");
    await page.run("one('.flashcard').click()");
    await page.waitFor(`${text} === "Capital of France?"`);
    assert.equal(await page.run("one('.flashcard .asked').innerText"), "Paris");
    await page.click("Hard");
    await page.waitFor(`${text} === "Rome"`);
    assert.equal(await page.run(`${stored("c1")}.due`), "2027-03-06");
  });

  await step("Multiple choice: the choice is recorded at once, a wrong one as Again, rating is optional (STU-02)", "memory", async (page) => {
    await page.run(seed([...CARDS, card("c4", "No options?", "None")]));
    await page.click("Study deck Geography");
    await page.has("Multiple choice will use 3 of 4 cards.");
    await begin(page, "Multiple choice");
    assert.equal(await page.run(counter), "1 of 3 · 2 left");
    assert.equal(await page.run(active), "question", "no option is chosen by pressing Enter");
    const options = () => page.run("[...document.querySelectorAll('.quiz-option')].map((b) => b.querySelector('.option-text').textContent)");
    const first = await options();
    assert.deepEqual([...first].sort(), ["Lille", "Lyon", "Nice", "Paris"]);

    await choose(page, CARDS, false);
    await page.has("Not quite. Recorded as Again.");
    assert.equal(await page.run("!!one('.ratings')"), false);
    assert.equal(await page.run("/✓\\s*Paris/.test(one('.quiz-option.right').innerText) && !!one('.quiz-option.wrong')"), true);
    assert.equal(await page.run(active), "continue");
    assert.equal(await page.run(`${session()}.cards[0].answer.rating`), "again");
    await press(page, "4"); // neither choosing again nor rating
    await press(page, "g");
    assert.equal(await page.run(`${session()}.cards[0].answer.rating + ${stored("c1")}.step`), "again0");
    await page.click("Continue");

    await page.waitFor(`${text} === "Capital of Italy?"`);
    await choose(page, CARDS);
    await page.has("Correct. Answer recorded. Rate it if you like.");
    assert.equal(await page.run(`${session()}.cards[1].answer.rating`), null);
    assert.equal(await page.run(`${stored("c2")}.due`), "2027-03-06", "unrated schedules as Hard");
    await page.click("Easy");
    await page.waitFor(`${text} === "Capital of Spain?"`);
    assert.equal(await page.run(`${stored("c2")}.step`), 1);

    await press(page, "ArrowLeft");
    await page.has("Correct. Your rating is final.");
    assert.equal(await page.run("[...document.querySelectorAll('.rate')].every((b) => b.disabled)"), true);
    await press(page, "ArrowLeft");
    assert.deepEqual(await options(), first, "the order holds");
    await press(page, "ArrowRight");
    await press(page, "ArrowRight");

    // By key, left unrated, on the last card.
    await page.waitFor(`${text} === "Capital of Spain?"`);
    const third = await options();
    await press(page, String(third.indexOf("Madrid") + 1));
    await page.has("Correct. Answer recorded.");
    assert.equal(await page.run(active), "finish");
    await page.click("Finish session");
    await page.has("successful recall · 2 of 3 answers · 1 not rated");
    await page.click("Study 1 missed again");
    await page.waitFor(`${text} === "Capital of France?"`);
    assert.equal(await page.run(`${session()}.mode + ${session()}.cards.length`), "choice1");
  });

  await step("exit pauses; resume keeps place, answers and order; ending and finishing ask first (STU-06, Q-39)", "memory", async (page) => {
    await page.run(seed());
    await page.click("Study deck Geography");
    await begin(page, "Multiple choice");
    await choose(page, CARDS);
    await page.click("Good");
    await page.click("Skip");
    await page.waitFor(`${text} === "Capital of Spain?"`);
    const order = await page.run("[...document.querySelectorAll('.option-text')].map((e) => e.textContent).join()");
    await press(page, "Escape");
    await page.has("Geography · Multiple choice is paused at card 3 of 3.");
    await page.go("#decks");
    await page.has("is paused at card 3 of 3");
    await page.click("Resume");
    await page.waitFor(`${text} === "Capital of Spain?"`);
    assert.equal(await page.run("[...document.querySelectorAll('.option-text')].map((e) => e.textContent).join()"), order);
    await page.run("history.back()"); // the browser's Back only pauses too
    await page.has("is paused at card 3 of 3");

    // Choosing the deck again offers the paused session before replacing it.
    await page.go("#study");
    await page.click("Study deck Geography");
    await page.has("A session of this deck is paused.");
    await page.click("Resume it");
    await page.waitFor(`location.hash === "#study-session" && ${text} === "Capital of Spain?"`);

    await page.click("Finish session");
    await page.has("2 cards have no answer and will count as skipped.");
    await page.click("Cancel");
    assert.equal(await page.run(`${session()}.status`), "open");
    await page.click("End session");
    await page.has("can't be resumed. The answers you gave are kept.");
    await page.click("End session");
    await page.has("successful recall · 1 of 1 answer · 2 of 3 cards skipped");
    assert.equal(await page.run("one('h1').innerText"), "Session ended");
    assert.equal(await page.run("!!named('Study 1 missed again')"), false);
    assert.equal(await page.run("app.workspace().history('d1').sessions[0].status"), "ended");

    // Starting anew ends the paused one.
    await page.click("Study this deck again");
    await begin(page);
    await page.go("#study");
    await page.click("Study deck Geography");
    const before = await page.run(`${session()}.id`);
    await begin(page, "Reverse", null, "End it and start");
    assert.equal(await page.run(`app.workspace().session("${before}").status + ${session()}.mode`), "endedreverse");
    // Ending one without answers from the list leaves nothing to report.
    await page.go("#study");
    await page.click("End session");
    await page.click("End session");
    await page.has("Session ended.");
    assert.equal(await page.run("location.hash + !!named('Resume')"), "#studyfalse");
  });

  await step("due today takes only the due cards; a new day changes it", "memory", async (page) => {
    await page.run(seed());
    await page.run(`{ const ws = app.workspace(); ws.startSession("d1", { id: "s1", mode: "classic" }); ws.recordAssessment("s1", "c2", { rating: "good" }); ws.completeSession("s1"); }`);
    await page.click("Study deck Geography");
    await page.has("Due today (0)");
    assert.equal(await page.run("[...one('dialog').querySelectorAll('[name=scope]')][1].disabled"), true);
    await page.click("Cancel");
    await page.run("window.day = '2027-03-06'");
    await page.go("#study");
    await page.has("1 due today");
    await page.click("Study deck Geography");
    await begin(page, "Classic", "Due today");
    assert.equal(await page.run(`${counter} + ${text}`), "1 of 1 · 0 leftCapital of Italy?");
  });

  await step("every new session asks its cards in a shuffled order, in every mode and scope, and keeps it (STU-07, STU-06)", "memory", async (page) => {
    // With this source three cards come second, third, first, and two come turned round.
    const SHUFFLE = "window.random = () => 0";
    const asked = () => page.run(`${session()}.cards.map((c) => c.cardId).join()`);
    const front = () => page.run(text);
    await page.run(seed());
    await page.run(SHUFFLE);
    for (const mode of ["Classic", "Reverse", "Multiple choice"]) {
      await page.go("#study");
      const paused = await page.run(`!!${session()}`);
      await page.click("Study deck Geography");
      await begin(page, mode, null, paused ? "End it and start" : "Start studying");
      assert.equal(await asked(), "c2,c3,c1", mode);
      assert.equal(await front(), mode === "Reverse" ? "Rome" : "Capital of Italy?", "the first card of that order is shown");
    }

    // Paused and resumed, with a source that would give another order now.
    await page.click("Skip");
    await page.waitFor(`${text} === "Capital of Spain?"`);
    const options = () => page.run("[...document.querySelectorAll('.option-text')].map((e) => e.textContent).join()");
    const answers = await options();
    await page.run("window.random = () => 0.999999");
    await press(page, "Escape");
    await page.click("Resume");
    await page.waitFor(`${text} === "Capital of Spain?"`);
    assert.equal(await asked(), "c2,c3,c1");
    assert.equal(await options(), answers);
    await press(page, "ArrowLeft");
    assert.equal(await front(), "Capital of Italy?");

    // Due today, and then the missed cards.
    await page.run(`{ const ws = app.workspace(); ws.endSession(${session()}.id); ws.startSession("d1", { id: "s1", mode: "classic", cardIds: ["c1", "c3"] }); ws.recordAssessment("s1", "c1", { rating: "good" }); ws.recordAssessment("s1", "c3", { rating: "good" }); ws.completeSession("s1"); window.day = "2027-03-06"; }`);
    await page.run(SHUFFLE);
    await page.go("#decks");
    await page.click("Study deck Geography");
    await begin(page, "Classic", "Due today");
    assert.equal(await asked(), "c3,c1");
    assert.equal(await front(), "Capital of Spain?");
    for (const key of ["4", "4"]) {
      await press(page, " ");
      await press(page, key);
    }
    await page.click("Finish session");
    await page.click("Study 2 missed again");
    await page.waitFor("!!one('.study-top')");
    assert.equal(await asked(), "c1,c3", "shuffled again from the order they were missed in");
    assert.equal(await front(), "Capital of France?");
  });

  await step("changes made elsewhere reach an open session", "memory", async (page) => {
    await page.run(seed());
    await page.click("Study deck Geography");
    await begin(page);
    await press(page, " ");
    await page.run(`app.workspace().editCard("d1", "c1", { front: "French capital?" })`);
    await page.waitFor(`${text} === "French capital?"`); // shown from the question again
    await page.run(`app.workspace().deleteCard("d1", "c1")`);
    await page.waitFor(`${text} === "Capital of Italy?"`);
    await page.has("1 card left this session");
    assert.equal(await page.run(counter), "1 of 2 · 1 left");
    await page.run(`app.workspace().endSession(${session()}.id)`);
    await page.has("This session was ended.");
    await page.click("Back to Study");
    await page.click("Study deck Geography");
    await begin(page);
    await page.run(`app.workspace().deleteDeck("d1")`);
    await page.has("This session was ended.");
  });

  await step("sample decks can be studied without an account, and nothing about them is stored (UX-04, D-02)", "signedout", async (page) => {
    await page.run("localStorage.clear()");
    await page.click("Study deck World capitals");
    await begin(page, "Multiple choice");
    assert.equal(await page.run(counter), "1 of 15 · 14 left");
    await page.run("[...document.querySelectorAll('.quiz-option')][0].click()");
    await page.has("Sample deck: your answers are kept only until you close or reload the app.");
    await press(page, "Escape");
    await page.has("World capitals · Multiple choice is paused");
    await page.click("Resume");
    await page.click("Finish session");
    await page.click("Finish session");
    await page.has("Session complete");
    assert.equal(await page.run("sim.docs.size + Object.keys(localStorage).filter((k) => !k.startsWith('sim')).length"), 0);
  });

  await step("signed in: a personal session is there after a reload, and samples stay out of the workspace", "signedin", async (page) => {
    await page.run("localStorage.clear()");
    await page.waitFor("!!named('New deck')");
    await page.run(seed());
    await page.go("#study");
    await page.click("Study deck Solar system");
    await begin(page);
    await press(page, " ");
    await press(page, "2");
    await page.go("#study");
    await page.click("Study deck Geography");
    await begin(page);
    await press(page, " ");
    await press(page, "2");
    assert.doesNotMatch(await page.run("document.body.innerText"), /Development version|Nothing is saved|kept only until/); // UI-4
    await page.run("app.workspace().flush().then(() => true)");
    await page.reload();
    await sleep(200);
    await page.has("Geography · Classic is paused at card 2 of 3.");
    assert.equal(await page.run("document.body.innerText.includes('Solar system · ')"), false, "a sample session ends with the page");
    await page.click("Resume");
    await page.waitFor(`${text} === "Capital of Italy?"`);
    assert.equal(await page.run(counter), "2 of 3 · 1 left · 100% recalled · Saved");
    assert.equal(await page.run("[...sim.docs.values()].some((v) => v.includes('sample-') || v.includes('Olympus'))"), false);
    // Offline, answers are still taken and never called saved.
    await page.run("window.off = 'unavailable'");
    await press(page, " ");
    await press(page, "2");
    await page.waitFor(`${text} === "Capital of Spain?"`);
    assert.ok(await page.run("app.workspace().status().unsaved") > 0);
    await page.run("window.off = null");
    // Access withdrawn during the session.
    await page.run("window.off = 'revoked'; app.workspace().sync()");
    await page.has("Access to your workspace was lost.");
  });

  const MORE = [...CARDS, card("c4", "Capital of Peru?", "Lima", "Quito", "Bogota", "Sucre"), card("c5", "Capital of Chile?", "Santiago", "Cusco", "Salta", "Potosi")];
  const marks = "[...document.querySelectorAll('.segment')].map((e) => [...e.classList].filter((c) => c !== 'segment' && c !== 'current').join()).join(' ')";
  const tally = "[...document.querySelectorAll('.rating-key li')].map((e) => e.innerText).join(', ')";
  // What a screen reader is given: the text of each card's segment in the accessibility tree.
  const spoken = async (page) => (await page.send("Accessibility.getFullAXTree")).nodes
    .filter((node) => !node.ignored && node.role?.value === "StaticText" && /^Card \d+: /.test(node.name?.value)).map((node) => node.name.value);
  const current = "[...document.querySelectorAll('.segment')].map((e) => e.getAttribute('aria-current') || '-').join('')";

  await step("session progress: a thin segment per card in the colour of its rating, counted in words; skipped stay neutral (UI-7)", "memory", async (page) => {
    await page.run(seed(MORE));
    await page.click("Study deck Geography");
    await begin(page);
    assert.equal(await page.run(marks), "open open open open open");
    assert.deepEqual(await spoken(page), [1, 2, 3, 4, 5].map((n) => `Card ${n}: not answered`));
    for (const key of ["1", "2", "3", "4"]) {
      await press(page, " ");
      await press(page, key);
    }
    await page.waitFor(`${counter}.startsWith("5 of 5")`);
    assert.equal(await page.run(marks), "easy good hard again open");
    assert.equal(await page.run(tally), "Easy 1, Good 1, Hard 1, Again 1");
    assert.deepEqual(await spoken(page), ["Card 1: Easy", "Card 2: Good", "Card 3: Hard", "Card 4: Again", "Card 5: not answered"]);
    assert.equal(await page.run(current), "----step");
    assert.equal(await page.run("[...document.querySelectorAll('.segment .sr')].every((e) => e.getBoundingClientRect().width <= 1)"), true, "nothing more to see");
    const seen = await page.run("[...document.querySelectorAll('.segment')].map((e) => ({ color: getComputedStyle(e.querySelector('i')).backgroundColor, height: e.querySelector('i').offsetHeight, text: e.innerText.replace(/Card .*/, '') }))");
    assert.equal(new Set(seen.map((one) => one.color)).size, 5, "four ratings and neutral");
    assert.deepEqual(seen.map((one) => one.height), [4, 4, 4, 4, 4], "all the same, and thin");
    assert.deepEqual(seen.map((one) => one.text), ["", "", "", "", ""], "no letters");
    await press(page, " ");
    await page.waitFor("!!one('.ratings')");
    const tokens = await page.run("['easy', 'good', 'hard', 'again'].map((name) => getComputedStyle(one(`.rate.${name}`)).borderTopColor)");
    assert.deepEqual(seen.slice(0, 4).map((one) => one.color), tokens, "as on the buttons");

    // Multiple choice: a correct answer that was not rated is neutral, a wrong one is Again.
    await page.go("#study");
    await page.click("Study deck Geography");
    await begin(page, "Multiple choice", null, "End it and start");
    await choose(page, MORE);
    await page.has("Rate it if you like.");
    assert.equal(await page.run(marks), "unrated open open open open");
    await page.click("Next");
    await page.click("Skip");
    await choose(page, MORE, false);
    await page.has("Recorded as Again.");
    assert.equal(await page.run(marks), "unrated open again open open");
    assert.deepEqual(await spoken(page), ["Card 1: answered, not rated", "Card 2: not answered", "Card 3: Again", "Card 4: not answered", "Card 5: not answered"]);
    assert.equal(await page.run(tally), "Easy 0, Good 0, Hard 0, Again 1");
    await page.has("Keys: 1–4 choose · E Easy, G Good, H Hard, A Again");
  });

  await step("Multiple choice is rated with E, G, H and A, whatever the order of the buttons (UI-8)", "memory", async (page) => {
    await page.run(seed(MORE));
    await page.click("Study deck Geography");
    await begin(page, "Multiple choice");
    assert.equal(await page.run("!!one('.ratings')"), false);
    const rated = [];
    for (const [i, key] of ["e", "g", "h", "a"].entries()) {
      await choose(page, MORE);
      await page.has("Rate it if you like.");
      assert.deepEqual(await page.run("[...document.querySelectorAll('.rate kbd')].map((k) => k.textContent)"), ["E", "G", "H", "A"]);
      await press(page, key);
      await page.waitFor(`${counter}.startsWith("${i + 2} of 5")`);
      rated.push(await page.run(`${session()}.cards[${i}].answer.rating`));
    }
    assert.deepEqual(rated, ["easy", "good", "hard", "again"]);
  });

  await step("the second tap of a double tap rates nothing and reveals nothing (UI-3)", "memory", async (page) => {
    await page.run(seed());
    await page.click("Study deck Geography");
    await begin(page);
    const tap = (selector) => page.run(`one('${selector}').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))`);
    await tap(".flashcard");
    await page.waitFor(`${text} === "Paris"`);
    await tap(".rate.easy");
    assert.equal(await page.run(`${session()}.answered`), 0, "too soon to be meant");
    await sleep(450);
    await tap(".rate.easy");
    await page.waitFor(`${text} === "Capital of Italy?"`);
    await tap(".flashcard");
    assert.equal(await page.run(text), "Capital of Italy?", "the next card is not revealed by the same double tap");
    await sleep(450);
    await tap(".flashcard");
    await page.waitFor(`${text} === "Rome"`);
  });

  await step("portrait and landscape: a session fits the screen and the buttons stay put (UI-3)", "memory", async (page) => {
    await page.run(seed(MORE));
    const bottom = () => page.run("Math.round(one('[data-key=next]').getBoundingClientRect().top) + ' ' + Math.round(one('[data-key=finish]').getBoundingClientRect().top)");
    // Anything below the fold, or a part of the screen drawn over another.
    const fits = async (label) => {
      const found = await page.run(`(() => {
        const overflow = [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight];
        const boxes = [...document.querySelectorAll("main button, #appearance, .segments, .rating-key, .study-foot, .quiz-status, div.flashcard, .study-top h1")].filter(seen).filter((e) => !e.closest("button.flashcard .flashcard")).map((e) => [e.className || e.tagName, e.getBoundingClientRect()]);
        const over = [];
        boxes.forEach(([a, r], i) => boxes.slice(i + 1).forEach(([b, s]) => { if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1) over.push(a + " / " + b); }));
        return { overflow, over };
      })()`);
      assert.deepEqual(found, { overflow: [0, 0], over: [] }, label);
    };
    for (const [width, height] of [[390, 750], [360, 700], [932, 430], [844, 390], [667, 375], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.size(width, height);
      for (const mode of ["Classic", "Multiple choice"]) {
        const label = `${mode} at ${width}x${height}`;
        await page.go("#study");
        await page.click("Study deck Geography");
        await begin(page, mode, null, await page.run(`${session()} ? "End it and start" : "Start studying"`));
        await fits(label);
        await page.shot(`fit-${mode[0]}-${width}x${height}-question`);
        const place = await bottom();
        const options = () => page.run("[...document.querySelectorAll('.quiz-option')].map((e) => Math.round(e.getBoundingClientRect().top)).join()");
        const before = await options();
        if (mode === "Classic") await page.run("one('.flashcard').click()");
        else await choose(page, MORE);
        await page.waitFor("!!one('.ratings')");
        await fits(`${label}, answered`);
        await page.shot(`fit-${mode[0]}-${width}x${height}-answered`);
        assert.equal(await bottom(), place, `${label}: the buttons at the bottom don't move`);
        assert.equal(await options(), before, `${label}: the options don't move`);
      }
    }
  });

  // The top edge of each, rounded: one value means one row.
  const rows = (page, selector) => page.run(`[...new Set([...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => Math.round(e.getBoundingClientRect().top)))]`);
  const NAV = "[data-part=nav] button";

  await step("phone landscape: one column, with answers, ratings and buttons each in one row (UI-3)", "memory", async (page) => {
    await page.run(seed(MORE));
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    const insets = { top: 0, bottom: 21, left: 47, right: 47 };
    for (const [width, height, safe] of [[844, 390, false], [932, 430, true], [667, 375, false], [568, 320, false], [844, 340, true]]) {
      await page.size(width, height);
      await page.send("Emulation.setSafeAreaInsetsOverride", { insets: safe ? insets : {} });
      for (const mode of ["Classic", "Multiple choice"]) {
        const label = `${mode} at ${width}x${height}`;
        await page.go("#study");
        await page.click("Study deck Geography");
        await begin(page, mode, null, await page.run(`${session()} ? "End it and start" : "Start studying"`));
        if (mode === "Classic") await page.run("one('.flashcard').click()");
        else await choose(page, MORE);
        await page.waitFor("!!one('.ratings')");
        const top = (selector) => page.run(`Math.round(one(${JSON.stringify(selector)}).getBoundingClientRect().top)`);
        const order = [await top(".flashcard"), ...mode === "Classic" ? [] : [await top(".quiz")], await top(".ratings"), await top("[data-part=nav]")];
        assert.deepEqual(order, [...order].sort((a, b) => a - b), `${label}: question, answers, ratings, buttons`);
        assert.equal(await page.run("one('.flashcard').getBoundingClientRect().width > 0.85 * one('main').getBoundingClientRect().width"), true, `${label}: the question takes the width`);
        if (mode !== "Classic") assert.equal((await rows(page, ".quiz-option")).length, 1, `${label}: four answers in one row`);
        assert.equal((await rows(page, ".rate")).length, 1, `${label}: ratings in one row`);
        // The narrowest, oldest size may wrap the buttons.
        if (width >= 667) assert.equal((await rows(page, NAV)).length, 1, `${label}: buttons in one row`);
        assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth"), true, `${label}: sideways scroll`);
        const outside = await page.run(`[...document.querySelectorAll("main button, #appearance, .flashcard, .segments")].filter(seen).filter((e) => !e.closest("button.flashcard .flashcard")).map((e) => e.getBoundingClientRect()).filter((r) => r.left < ${safe ? insets.left : 0} - 0.5 || r.right > innerWidth - ${safe ? insets.right : 0} + 0.5).length`);
        assert.equal(outside, 0, `${label}: inside the safe area`);
        assert.equal(await page.run("[...document.querySelectorAll('main button, #appearance')].filter(seen).every((e) => e.getBoundingClientRect().height >= 43.5)"), true, `${label}: 44 px`);
        // Short cards fit the whole screen wherever it is about as tall as an iPhone's.
        if (height >= 375) assert.ok(await page.run("document.documentElement.scrollHeight - innerHeight") <= 0, `${label}: nothing to scroll`);
        await page.shot(`land-${mode[0]}-${width}x${height}`);
      }
    }
    // Long answers: two columns, so that they stay readable.
    await page.run(seed([card("c1", "Which?", "A long right answer ".repeat(4), "A long wrong answer ".repeat(4), "Another long wrong answer ".repeat(3), "One more long wrong answer ".repeat(3))], "d2", "Long"));
    await page.size(844, 390);
    await page.go("#study");
    await page.click("Study deck Long");
    await begin(page, "Multiple choice");
    assert.equal((await rows(page, ".quiz-option")).length, 2);
    await page.shot("land-long-844x390");
  });

  await step("phone landscape: the Mode and Cards dialog fits without scrolling, inside the safe areas (UI-14)", "memory", async (page) => {
    // One card has no wrong answers, so the dialog also says how many multiple choice uses.
    await page.run(seed([...CARDS, card("c4", "Capital of Peru?", "Lima")]));
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    const measure = () => page.run(`(() => { const d = one('dialog'), r = d.getBoundingClientRect(); return {
      hidden: d.scrollHeight - d.clientHeight, top: r.top, bottom: innerHeight - r.bottom, left: r.left, right: innerWidth - r.right,
      small: [...d.querySelectorAll('button, label.choice')].filter(seen).filter((e) => { const b = e.getBoundingClientRect(); return b.height < 43.5 || b.width < 43.5; }).length,
      rows: [...d.querySelectorAll('.choices')].map((f) => new Set([...f.querySelectorAll('label.choice')].map((e) => Math.round(e.getBoundingClientRect().top))).size),
    }; })()`);
    const open = async (width, height, insets) => {
      await page.size(width, height);
      await page.send("Emulation.setSafeAreaInsetsOverride", { insets });
      await page.go("#study");
      await page.click("Study deck Geography");
      await page.waitFor("one('dialog').open");
    };
    const home = { top: 0, bottom: 21, left: 47, right: 47 };
    const sizes = [[844, 390, {}], [844, 390, home], [932, 430, home], [667, 375, {}], [844, 340, home], [568, 320, {}]];
    for (const paused of [false, true]) {
      for (const [width, height, insets] of sizes) {
        const label = `${width}x${height}${insets.bottom ? " with insets" : ""}${paused ? ", a session paused" : ""}`;
        await open(width, height, insets);
        const found = await measure();
        assert.equal(found.small, 0, `${label}: 44 px`);
        assert.deepEqual(found.rows, [1, 1], `${label}: each group in one row`);
        for (const side of ["top", "bottom", "left", "right"]) assert.ok(found[side] >= (insets[side] || 0) - 0.5, `${label}: ${side} ${found[side]}`);
        assert.ok(found.hidden <= 0, `${label}: scrolls by ${found.hidden}`);
        await page.shot(`dialog-${width}x${height}${insets.bottom ? "-insets" : ""}${paused ? "-paused" : ""}`);
        await page.click("Cancel");
      }
      if (!paused) {
        await open(844, 390, {});
        await begin(page);
        await press(page, "Escape");
        await page.has("Choose a deck");
      }
    }
    // Where it does not fit, the last button can still be reached.
    await open(568, 240, {});
    assert.ok((await measure()).hidden > 0);
    await page.run("one('dialog button[type=submit]').scrollIntoView({ block: 'nearest' })");
    assert.equal(await page.run("(() => { const b = one('dialog button[type=submit]').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; })()"), true);
  });

  await step("a tablet gives a session its screen; a desktop window of the same size does not (UI-3)", "memory", async (page) => {
    await page.run(seed(MORE));
    const room = () => page.run("[Math.round(one('main').getBoundingClientRect().width), Math.round(one('main').getBoundingClientRect().height)].join('x')");
    await page.size(1180, 1000);
    await page.click("Study deck Geography");
    await begin(page, "Multiple choice");
    assert.equal(await room(), "820x832", "the desktop layout is as it was");
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    assert.equal(await page.run("matchMedia('(pointer: coarse)').matches"), true);
    assert.equal(await room(), "1100x1000", "a tablet uses its screen");
    await page.shot("tablet-1180x1000");
    for (const [width, height, expected] of [[1024, 1366, "1024x1366"], [768, 1024, "768x1024"], [1180, 820, "1100x820"], [390, 750, "390x750"]]) {
      await page.size(width, height);
      assert.equal(await room(), expected, `${width}x${height}`);
      assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth"), true);
    }
    await page.size(1024, 768);
    await page.shot("tablet-1024x768");
  });

  await step("the appearance button is at the top during a session, and switching it changes nothing else (UX-05)", "memory", async (page) => {
    await page.scheme("light");
    await page.run(seed());
    for (const [width, height] of [[1280, 900], [390, 750], [844, 390]]) {
      await page.size(width, height);
      await page.go("#study");
      await page.click("Study deck Geography");
      await begin(page, "Classic", null, await page.run(`${session()} ? "End it and start" : "Start studying"`));
      const at = await page.run("(() => { const b = one('#appearance').getBoundingClientRect(), m = one('main').getBoundingClientRect(); return { top: b.top, seen: b.width >= 44 && b.height >= 44, inside: b.right <= m.right && b.left > m.left + m.width / 2 }; })()");
      assert.ok(at.seen && at.inside && at.top <= 16, `${width}: ${JSON.stringify(at)}`);
      await press(page, " ");
      await page.waitFor("!!one('.ratings')");
      await press(page, "1");
      await page.waitFor(`${counter}.startsWith("2 of 3")`);
      await press(page, " ");
      const state = () => page.run(`[${session()}.id, ${session()}.answered, ${counter}, ${text}, document.querySelectorAll('.segment.easy').length].join('|')`);
      const before = await state();
      const card = await page.run("window.card = one('.flashcard'); true");
      assert.ok(card);
      const dark = width === 1280 ? "dark" : null;
      await page.run("one('#appearance').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))");
      await page.waitFor(`document.documentElement.dataset.theme !== undefined && ${active} === "flashcard"`);
      assert.equal(await state(), before, "the session is as it was");
      assert.equal(await page.run("window.card === one('.flashcard')"), true, "and was not drawn again");
      await press(page, "2");
      await page.waitFor(`${counter}.startsWith("3 of 3")`);
      assert.equal(await page.run(`${session()}.answered`), 2, "the keys go on working");
      if (dark) assert.equal(await page.run("document.documentElement.dataset.theme"), dark);
    }
    await page.click("Finish session");
    await page.click("Finish session");
    await page.has("Session complete");
    assert.equal(await page.run("!!one('#appearance').offsetWidth"), true, "on the results too");
  });

  await step("layout: no sideways scroll, 44 px controls with names, in both appearances (UX-01, UX-02)", "memory", async (page) => {
    const long = "Donaudampfschifffahrtsgesellschaft".repeat(8);
    await page.run(seed([card("c1", long, `${long} a`, `${long} b`, `${long} c`, `${long} d`), ...CARDS.slice(1)], "d1", long.slice(0, 80)));
    const check = async (label) => {
      assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth"), true, `${label}: sideways scroll`);
      const wrong = await page.run(`[...(one("dialog[open]") || document).querySelectorAll("a, button, input:not([type=radio]), label.choice")].filter(seen).filter((e) => !e.matches(".skip"))
        .filter((e) => { const r = e.getBoundingClientRect(); return !nameOf(e) || r.height < 43.5 || r.width < 43.5 || r.left < -0.5 || r.right > innerWidth + 0.5; }).map((e) => nameOf(e).slice(0, 30) + " " + JSON.stringify(e.getBoundingClientRect()))`);
      assert.deepEqual(wrong, [], label);
    };
    const snap = async (name, width, scheme) => { await check(`${name} at ${width} ${scheme}`); await page.shot(`study-${name}-${width}-${scheme}`); };
    for (const scheme of ["light", "dark"]) {
      await page.scheme(scheme);
      for (const [width, height] of [[360, 740], [768, 900], [1280, 900], [844, 390], [667, 375]]) {
        await page.size(width, height);
        await page.go("#study");
        await page.has("Choose a deck");
        await snap("list", width, scheme);
        await page.click("Study deck World capitals");
        await page.waitFor("one('dialog').open");
        await snap("dialog", width, scheme);
        await begin(page, "Classic");
        await snap("question", width, scheme);
        await page.run("one('.flashcard').click()");
        await snap("rating", width, scheme);
        await page.click("Good");
        await page.go("#study");
        await snap("paused", width, scheme);
        await page.click("Study deck World capitals");
        await begin(page, "Multiple choice", null, "End it and start");
        await snap("choice", width, scheme);
        await page.run("[...document.querySelectorAll('.quiz-option')][1].click()");
        await snap("answered", width, scheme);
        await page.click("Finish session");
        await snap("confirm", width, scheme);
        await page.click("Finish session");
        await page.has("Session complete");
        await snap("results", width, scheme);
        // A long name and long options.
        await page.go("#study");
        await page.click(`Study deck ${long.slice(0, 80)}`);
        await begin(page, "Multiple choice", null, await page.run(`${session()} ? "End it and start" : "Start studying"`));
        await snap("long", width, scheme);
        await press(page, "Escape");
        await page.has("Choose a deck");
      }
    }
  });
});
