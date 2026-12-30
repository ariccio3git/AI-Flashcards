// The application page in a real browser: shell, navigation, appearance, sample decks, My
// Decks and cards by hand (UX-01 to UX-06, DCK-01, DCK-02, DCK-05, Q-50, Q-53). Storage is
// the memory platform, or the Claude platform on the stand-in in support/platform.js, so
// nothing here shows how a real platform behaves. Set SCREENSHOT_DIR to keep pictures.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { EDGE, serve, launch, sleep } = require("./support/edge.js");

const MEMORY = `
  window.platform = Flashcards.memoryPlatform.openMemoryPlatform();
  window.app = Flashcards.app.startApp({ development: true, openPlatform: async () => platform, today: () => "2027-03-05" });`;
// The pretended platform's documents survive a reload. "off" makes every call fail.
const claude = (uid) => `
  const sim = window.sim = standIn.createPlatform();
  for (const [key, value] of JSON.parse(localStorage.getItem("sim" + location.pathname) || "[]")) sim.docs.set(key, value);
  addEventListener("pagehide", () => localStorage.setItem("sim" + location.pathname, JSON.stringify([...sim.docs])));
  const page = sim.page(${JSON.stringify(uid)}, { before: async () => { await new Promise((resolve) => { setTimeout(resolve, 15); }); if (window.off) throw sim.fail(window.off); } });
  window.app = Flashcards.app.startApp({ development: true, openPlatform: () => Flashcards.claudePlatform.openClaudePlatform({ claude: page.claude, page: window, browserStorage: localStorage }) });`;
const CLAUDE_FILES = ["storage/artifact-adapter.js", "platform/claude.js", "stand-in.js"];
const SCENARIOS = {
  own: {},
  memory: { start: MEMORY },
  signedin: { start: claude("u_sim"), scripts: CLAUDE_FILES },
  signedout: { start: claude(null), scripts: CLAUDE_FILES },
  waiting: { start: 'Flashcards.app.startApp({ development: true, slowAfter: 300, openPlatform: () => new Promise((resolve) => { window.answer = () => resolve(Flashcards.memoryPlatform.openMemoryPlatform()); }) });' },
  failing: { start: 'let tries = 0; Flashcards.app.startApp({ development: true, openPlatform: async () => { if (!tries++) throw new Error("no"); return Flashcards.memoryPlatform.openMemoryPlatform(); } });' },
  unreadable: { start: `window.off = "unavailable"; ${claude("u_sim")}`, scripts: CLAUDE_FILES },
  release: { start: claude("u_sim").replace("development: true", 'build: "abc"'), scripts: CLAUDE_FILES },
};
const PARIS = { front: "Capital of France?", back: "Paris", distractors: ["Lyon", "Nice", "Lille"] };
const seed = (cards = [PARIS], id = "d1", name = "Geography") => `app.workspace().createDeck({ deckId: "${id}", name: "${name}", cards: ${JSON.stringify(cards.map((card, i) => ({ id: `c${i + 1}`, ...card })))} }).ok`;
const rows = 'document.querySelectorAll(".card-list > li").length';
const buttons = '[...one("main").querySelectorAll("button")].map(nameOf)';
const own = '[...one("main").querySelectorAll(".deck h3")].map((e) => e.innerText)';

test("the application in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 240000 }, async (t) => {
  const site = await serve(SCENARIOS);
  const browser = await launch();
  t.after(async () => { await browser.close(); site.close(); });
  const step = (name, scenario, body, allowed = []) => t.test(name, async () => {
    const page = await browser.open(`${site.address}/${scenario}/index.html`);
    await page.waitFor("document.readyState === 'complete' && !!one('main h1, main .empty')");
    await page.size(1280);
    await body(page);
    assert.deepEqual(page.problems.filter((problem) => !allowed.some((ok) => problem.includes(ok))), []);
    page.close();
  });

  await step("the start file opens My Decks with the sample decks and says that nothing is saved (Q-53)", "own", async (page) => {
    await page.has("Nothing is saved here.");
    await page.has("No decks yet");
    assert.deepEqual(await page.run(own), ["Solar system", "World capitals", "Everyday Spanish"]);
    assert.equal(await page.run("document.title"), "My Decks · AI Flashcards");
    assert.match(await page.run("one('#version').innerText"), /^Version \d+\.\d+\.\d+ · Private development build$/);
  });

  await step("a release build says beta, and nothing about development (UI-4)", "release", async (page) => {
    await page.has("My Decks");
    assert.match(await page.run("one('#version').innerText"), /^Version \d+\.\d+\.\d+ · Beta · Build abc$/);
    assert.doesNotMatch(await page.run("document.body.innerText"), /development/i);
  });

  await step("all four sections can be reached; the unfinished ones say so", "memory", async (page) => {
    await page.click("Study");
    await page.has("Choose a deck, then how you want to be asked.");
    assert.deepEqual(await page.run("[...one('nav').querySelectorAll('a')].map((a) => a.innerText)"), ["Generate", "My Decks", "Study", "Progress"]);
    for (const [name, text] of [["Generate", "Generating cards isn't available here"], ["Progress", "No study sessions yet"]]) {
      await page.click(name);
      await page.has(text);
      assert.equal(await page.run("one('nav [aria-current=page]').innerText"), name);
      assert.equal(await page.run("document.activeElement.id"), "main", "the new page has the focus");
    }
    await page.click("Open My Decks");
    await page.has("No decks yet");
    await page.run("history.back()");
    await page.has("No study sessions yet");
    await page.go("#nothing-here");
    await page.has("No decks yet");
    await page.go("#deck-gone");
    await page.has("Deck not found");
  });

  await step("appearance follows the system until the button is used, and again after a reload (UX-05)", "memory", async (page) => {
    const now = () => page.run(LOOK);
    const LOOK = "[one('#appearance').dataset.icon, one('#appearance').getAttribute('aria-label'), getComputedStyle(document.body).backgroundColor].join('|')";
    const becomes = async (look) => { await page.waitFor(`${LOOK} === ${JSON.stringify(look)}`); };
    const LIGHT = "moon|Switch to dark appearance|rgb(244, 245, 247)";
    const DARK = "sun|Switch to light appearance|rgb(16, 18, 22)";
    await page.scheme("light");
    await becomes(LIGHT);
    await page.scheme("dark");
    await becomes(DARK);
    await page.click("Switch to light appearance");
    await becomes(LIGHT);
    await page.scheme("light");
    await page.scheme("dark");
    await sleep(100);
    assert.equal(await now(), LIGHT, "the choice stays");
    await page.click("Switch to dark appearance");
    await page.click("Switch to light appearance");
    await page.reload();
    await sleep(200);
    await page.waitFor("!!one('main h1')");
    assert.equal(await now(), DARK, "a new launch follows the system");
  });

  await step("a sample deck shows its 15 cards, read only", "memory", async (page) => {
    await page.click("World capitals");
    await page.has("15 cards · Sample deck, read only");
    assert.equal(await page.run(rows), 15);
    assert.deepEqual(await page.run(buttons), ["Study deck"], "nothing changes the cards");
    await page.click("Wrong answers");
    await page.has("Melbourne");
  });

  await step("search and sorting share a row, and one mastery legend explains the bars (UI-5, UI-6)", "memory", async (page) => {
    const row = () => page.run("Math.abs(named('Search decks').getBoundingClientRect().top - named('Sort decks').getBoundingClientRect().top) < 1");
    const legends = "[...document.querySelectorAll('.mastery-key li')].map((e) => e.innerText).join()";
    assert.equal(await page.run(legends), "", "no bar, no legend");
    await page.run(`${seed()}; ${seed([PARIS], "d2", "Animals")}`);
    await page.waitFor(`${legends} === "New,Learning,Mastered"`);
    assert.equal(await page.run("one('.mastery-key').innerText.includes('Mastery')"), false, "no title");
    // The bars run in the same order, on My Decks and on the deck page (UI-13).
    assert.equal(await page.run(`app.workspace().createDeck({ deckId: "d3", name: "Mixed", cards: ${JSON.stringify([{ id: "m1", ...PARIS }, { id: "m2", front: "b", back: "b" }, { id: "m3", front: "c", back: "c" }])} }).ok`), true);
    // A card is mastered by recalling it again on a later day.
    await page.run(`(async () => {
      const rate = (ws, id) => { const s = ws.newId(); ws.startSession("d3", { id: s, mode: "classic", scope: "all", cardIds: [id] }); ws.recordAssessment(s, id, { rating: "good" }); ws.completeSession(s); };
      rate(app.workspace(), "m2"); rate(app.workspace(), "m3");
      await app.workspace().flush();
      const later = Flashcards.workspace.createWorkspace({ adapter: platform.storage, today: () => "2027-03-09" });
      await later.load(); rate(later, "m3"); await later.flush();
      await app.workspace().sync();
    })()`);
    const bars = "[...one('.meter').children].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.className).join()";
    await page.run("location.hash = '#deck-d3'");
    await page.waitFor("!!one('.deck-progress .meter')");
    assert.equal(await page.run(bars), "new,learning,mastered");
    await page.shot("mastery-deck");
    assert.equal(await page.run("one('.meter').getAttribute('aria-label')"), "1 new, 1 learning, 1 mastered");
    assert.deepEqual(await page.run("[...document.querySelectorAll('.deck-progress .legend li')].map((e) => e.innerText.split(' ')[0])"), ["New", "Learning", "Mastered"]);
    await page.go("#decks");
    await page.waitFor("!!one('.deck .meter')");
    assert.equal(await page.run("[...document.querySelectorAll('.deck')].find((d) => d.innerText.includes('Mixed')).querySelector('.meter').children[0].className"), "new");
    await page.shot("mastery-decks");
    assert.equal(await page.run("document.querySelectorAll('.mastery-key').length"), 1);
    assert.equal(await page.run("one('.mastery-key').getBoundingClientRect().bottom < one('.deck').getBoundingClientRect().top"), true, "above the decks");
    for (const width of [360, 390, 844, 1280]) {
      await page.size(width, 740);
      assert.equal(await row(), true, `one row at ${width}`);
      assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth"), true);
    }
    await page.go("#study");
    await page.has("Choose a deck");
    assert.equal(await page.run(legends), "", "not in Study");
  });

  await step("create, rename, find, sort, delete and restore a deck (DCK-01, DCK-05, Q-50)", "memory", async (page) => {
    await page.click("Create a deck");
    await page.click("Create deck");
    await page.has("Enter a name for the deck.");
    await page.type("Deck name", "  日本語 <b>& más</b> ");
    await page.key("Enter", 13, { text: "\r" });
    await page.has("This deck has no cards");
    assert.equal(await page.run("one('h1').innerText"), "日本語 <b>& más</b>", "text stays text");
    assert.doesNotMatch(await page.run("one('#toast').innerText"), /saved/i, "nothing is called saved");

    await page.click("Manage");
    await page.click("Rename");
    assert.equal(await page.value("Deck name"), "日本語 <b>& más</b>");
    await page.type("Deck name", "Trees");
    await page.click("Rename");
    await page.waitFor("one('h1').innerText === 'Trees'");
    assert.equal(await page.run("document.activeElement.innerText"), "Manage", "focus returns to where it was");

    await page.run(seed([PARIS, PARIS], "d2", "Animals"));
    await page.click("My Decks");
    await page.waitFor(`${own}.length === 5`);
    await page.run("{ const s = named('Sort decks'); s.value = 'name'; s.dispatchEvent(new Event('change')); }");
    assert.deepEqual(await page.run(own), ["Animals", "Trees", "Everyday Spanish", "Solar system", "World capitals"]);
    await page.type("Search decks", "SOL");
    assert.deepEqual(await page.run(own), ["Solar system"], "samples are searched too");
    assert.equal(await page.run("nameOf(document.activeElement)"), "Search decks", "typing is not interrupted");
    await page.has("1 deck found");
    await page.type("Search decks", "zzz");
    await page.has("Nothing is called “zzz”.");
    await page.click("Clear search");
    await page.waitFor(`${own}.length === 5`);

    await page.click("Manage Animals");
    await page.click("Delete deck");
    await page.has("You can restore the deck from Deleted decks at any time.");
    assert.equal(await page.run("document.activeElement.innerText"), "Cancel", "the safe choice has the focus");
    await page.click("Cancel");
    assert.equal(await page.run(`${own}.length`), 5);
    await page.click("Manage Animals");
    await page.click("Delete deck");
    await page.click("Delete deck");
    await page.waitFor(`${own}.length === 4`);
    await page.click("Deleted decks (1)");
    await page.has("2 cards · deleted 5 Mar 2027");
    assert.doesNotMatch(await page.run("document.body.innerText"), /permanently/i, "permanent deletion is locked and not offered");
    await page.click("Restore Animals");
    await page.has("“Animals” is back in My Decks.");
    await page.has("No deleted decks");
    await page.go("#decks");
    await page.waitFor(`${own}.includes("Animals")`);
  });

  await step("add, edit and delete cards (DCK-02, STU-05)", "memory", async (page) => {
    await page.run(seed([]));
    await page.go("#deck-d1");
    await page.click("Add card");
    await page.click("Add card");
    await page.has("Enter the question.");
    await page.type("Question", "Capital of France?");
    await page.type("Answer", "Paris");
    await page.type("Wrong answer 1", "Lyon");
    await page.click("Add card");
    await page.has("Enter all three wrong answers, or leave all three empty.");
    await page.type("Wrong answer 2", "Lyon");
    await page.type("Wrong answer 3", "Lille");
    await page.click("Add card");
    await page.has("Each wrong answer must differ");
    await page.type("Wrong answer 2", "Nice");
    await page.click("Add card");
    await page.waitFor(`${rows} === 1`);
    await page.has("Not studied yet");
    const card = () => page.run("JSON.parse(JSON.stringify(app.workspace().get('d1').cards[0]))");
    const first = await card();
    assert.deepEqual([first.front, first.back, first.distractors], ["Capital of France?", "Paris", ["Lyon", "Nice", "Lille"]]);

    // A changed question takes the wrong answers out; they can be put back.
    await page.click("Card options: Capital of France?");
    await page.click("Edit");
    await page.type("Question", "French capital?");
    assert.equal(await page.value("Wrong answer 1"), "");
    await page.type("Question", "Capital of France?");
    assert.equal(await page.value("Wrong answer 1"), "Lyon", "undoing the change brings them back");
    await page.type("Question", "French capital?");
    await page.click("Put them back to review");
    assert.equal(await page.value("Wrong answer 3"), "Lille");
    await page.click("Save changes");
    await page.has("French capital?");
    assert.deepEqual((await card()).distractors, ["Lyon", "Nice", "Lille"]);

    await page.click("Card options: French capital?");
    await page.click("Edit");
    await page.type("Answer", "París");
    await page.click("Save changes");
    await page.has("No wrong answers: left out of multiple choice");
    assert.equal((await card()).distractors, undefined);

    await page.click("Card options: French capital?");
    await page.click("Delete card");
    await page.has("A deleted card can't be restored.");
    await page.click("Delete card");
    await page.has("This deck has no cards");
  });

  await step("an edit asks whether the meaning changed only when there is progress (Q-46)", "memory", async (page) => {
    await page.run(`{ ${seed([PARIS, { ...PARIS, front: "Second" }])}; const ws = app.workspace(); ws.startSession("d1", { id: "s1", mode: "classic" }); ws.recordAssessment("s1", "c1", { rating: "good" }); }`);
    await page.go("#deck-d1");
    await page.has("Due 6 Mar 2027");
    const state = () => page.run("app.workspace().get('d1').cards[0].state?.due ?? null");
    const edit = async (from, to) => {
      await page.click(`Card options: ${from}`);
      await page.click("Edit");
      await page.type("Question", to);
      await page.click("Save changes");
    };
    await edit("Second", "Second, changed");
    await page.has("Second, changed");
    await edit("Capital of France?", "Capital of France");
    await page.has("What kind of change is this?");
    await page.click("Save changes");
    await page.has("Choose one of the two.");
    await page.click("Back to editing");
    assert.equal(await page.value("Question"), "Capital of France");
    await page.click("Save changes");
    await page.run("one('[value=cosmetic]').click()");
    await page.click("Save changes");
    await page.has("Its progress was kept.");
    assert.equal(await state(), "2027-03-06");
    await edit("Capital of France", "Largest city of France?");
    await page.run("one('[value=substantive]').click()");
    await page.click("Save changes");
    await page.has("It starts again as new.");
    assert.equal(await state(), null);
    assert.equal(await page.run("app.workspace().history('d1').totals.answered"), 1, "past sessions stay");
  });

  await step("typed text is not lost by accident, or replaced by a change from another device", "memory", async (page) => {
    await page.run(seed());
    await page.go("#deck-d1");
    await page.click("Card options: Capital of France?");
    await page.click("Edit");
    await page.type("Question", "Mine");
    await page.key("Escape", 27);
    await page.has("Close without keeping what you typed?");
    await page.click("Keep editing");
    assert.equal(await page.value("Question"), "Mine");
    // Another device: a second workspace on the same storage.
    await page.run(`(async () => { const other = Flashcards.workspace.createWorkspace({ adapter: platform.storage, today: () => "2027-03-05" }); await other.load(); await other.editCard("d1", "c1", { front: "Theirs" }).saved; })()`);
    await page.has("Theirs");
    assert.equal(await page.value("Question"), "Mine", "the open editor is left alone");
    await page.click("Save changes");
    await page.has("changed on another device while you were editing");
    assert.equal(await page.run("app.workspace().get('d1').cards[0].front"), "Theirs");
    await page.click("Save changes");
    await page.waitFor("app.workspace().get('d1').cards[0].front === 'Mine'");
    await page.click("Card options: Mine");
    await page.click("Edit");
    await page.type("Question", "Unfinished");
    await page.click("Cancel");
    await page.click("Discard");
    await page.waitFor("!one('dialog').open");
    assert.equal(await page.run("app.workspace().get('d1').cards[0].front"), "Mine");
  });

  await step("limits are explained and nothing is shortened", "memory", async (page) => {
    await page.run(seed(Array.from({ length: 200 }, (_, i) => ({ front: `Q${i}`, back: "A" }))));
    await page.go("#deck-d1");
    await page.waitFor(`${rows} === 200`);
    await page.click("Add card");
    await page.type("Question", "x".repeat(301));
    await page.type("Answer", "A");
    await page.click("Add card");
    await page.has("The question has 301 characters. Up to 300 fit.");
    await page.type("Question", "One more");
    await page.click("Add card");
    await page.has("A deck holds up to 200 cards.");
    assert.equal(await page.value("Question"), "One more");
  });

  // Two other devices change cards of the seeded deck before they hear of each other.
  const apart = (first, second) => `(async () => { await app.workspace().flush();
    const open = async () => { const ws = Flashcards.workspace.createWorkspace({ adapter: platform.storage.device(), today: () => "2027-03-05" }); await ws.load(); return ws; };
    const [a, b] = [await open(), await open()];
    await Promise.all([...(${first})(a), ...(${second})(b)].map((result) => result.saved)); await app.workspace().sync(); })()`;
  const conflictOf = (id = "c1") => `app.workspace().get("d1").cards.find((card) => card.id === "${id}")?.conflict`;

  await step("a card changed on two devices: see both versions, decide later, then keep one (Q-51, IE-14)", "memory", async (page) => {
    await page.run(seed([PARIS, { front: "Capital of Italy?", back: "Rome" }, { front: "Capital of Norway?", back: "Oslo" }]));
    await page.run(apart('(ws) => [ws.editCard("d1", "c1", { front: "One", back: "First" }), ws.deleteCard("d1", "c2")]', '(ws) => [ws.editCard("d1", "c1", { front: "Two", back: "Second" }), ws.editCard("d1", "c2", { front: "Italy?" })]'));
    await page.has("2 cards changed differently on two devices");
    await page.go("#deck-d1");
    await page.has("Left out of study until you choose which version to keep. The rest of the deck isn't affected.");
    await page.has("Changed differently on two devices. One version is shown, all are kept.");
    // From the card's menu there is no Edit, but the comparison.
    await page.run("one('.actions button').click()");
    await page.has("Delete card");
    assert.equal(await page.run("!!named('Edit')"), false);
    await page.click("Compare versions");
    for (const text of ["Version 1", "Version 2", "One", "First", "Two", "Second"]) await page.has(text);
    assert.equal(await page.run("document.querySelectorAll('dialog input:checked').length"), 0, "nothing is chosen beforehand");
    await page.click("Keep this version");
    await page.has("Choose the version to keep.");
    // Deciding later changes nothing.
    const before = await page.run(`JSON.stringify(${conflictOf()})`);
    await page.run("one('dialog input').click()");
    await page.click("Decide later");
    await page.waitFor("!one('dialog').open");
    assert.equal(await page.run(`JSON.stringify(${conflictOf()})`), before);
    assert.equal(await page.run("app.workspace().status().unsaved"), 0);
    // The deck can be studied, without these cards.
    assert.equal(await page.run('Flashcards.studyModel.choose(Flashcards.model.deckView(app.workspace(), "d1", "2027-03-05"), "classic").join()'), "c3");

    await page.click("Compare versions of " + await page.run("one('.card-list .side').innerText"));
    await page.run("[...document.querySelectorAll('dialog .choice')].find((e) => e.innerText.includes('Second')).click()");
    await page.click("Keep this version");
    await page.has("Version kept.");
    await page.waitFor(`${conflictOf()} === null`);
    assert.deepEqual(await page.run('(({ front, back }) => [front, back])(app.workspace().get("d1").cards.find((card) => card.id === "c1"))'), ["Two", "Second"]);
    await page.has("1 card changed differently on two devices");
    // An edit against a deletion, from the notice.
    await page.click("Compare versions");
    await page.has("The card is removed from the deck. A deleted card can't be restored.");
    await page.run("[...document.querySelectorAll('dialog .choice')].find((e) => /deleted/.test(e.innerText)).click()");
    await page.click("Keep this version");
    await page.waitFor(`${rows} === 2`);
    await page.hasNot("changed differently on two devices");
    assert.equal(await page.run("document.activeElement.id"), "main", "the focus is not lost with the notice");
  });

  await step("choosing a version: a change that arrives meanwhile is never replaced unseen, and a new start is said beforehand (Q-51)", "memory", async (page) => {
    await page.run(seed());
    await page.run(apart('(ws) => [ws.editCard("d1", "c1", { front: "New meaning" }, "substantive"), ws.startSession("d1", { id: "s1", mode: "classic" }), ws.recordAssessment("s1", "c1", { rating: "good" })]', '(ws) => [ws.editCard("d1", "c1", { front: "Small fix" }, "cosmetic")]'));
    await page.go("#deck-d1");
    await page.click("Compare versions");
    const of = (text) => `[...document.querySelectorAll('dialog .choice')].find((e) => e.innerText.includes(${JSON.stringify(text)}))`;
    assert.deepEqual(await page.run(`[${of("Small fix")}, ${of("New meaning")}].map((e) => e.innerText.includes("The card starts again as new."))`), [true, false]);
    await page.run(`${of("Small fix")}.click()`);
    // Another device decides first.
    await page.run(`(async () => { const other = Flashcards.workspace.createWorkspace({ adapter: platform.storage.device(), today: () => "2027-03-05" }); await other.load(); await other.resolveCard("d1", "c1", other.get("d1").cards[0].conflict.choices.find((one) => one.front === "New meaning").id).saved; await app.workspace().sync(); })()`);
    await page.click("Keep this version");
    await page.has("This card was changed on another device. Close this and look at it again first.");
    assert.equal(await page.run("app.workspace().get('d1').cards[0].front"), "New meaning");
    await page.click("Decide later");
    await page.hasNot("Compare versions");
  });

  await step("the comparison works by keyboard and touch, on phone and desktop, with the longest texts (IE-14, UX-01, UX-02)", "memory", async (page) => {
    const long = (word, n) => word.repeat(Math.ceil(n / word.length)).slice(0, n);
    await page.run(seed([PARIS, { front: "Capital of Italy?", back: "Rome" }]));
    await page.run(apart(`(ws) => [ws.editCard("d1", "c1", { front: "${long("Donaudampfschifffahrt", 300)}", back: "${long("Wer weiss das schon? ", 500).trim()}" })]`, '(ws) => [ws.editCard("d1", "c1", { front: "Short", back: "Text" })]'));
    await page.go("#deck-d1");
    for (const scheme of ["light", "dark"]) for (const [width, height] of [[360, 740], [768, 900], [1280, 900]]) {
      await page.scheme(scheme);
      await page.size(width, height);
      await page.has("Compare versions");
      await page.shot(`conflict-deck-${width}-${scheme}`);
      await page.click("Compare versions");
      await page.has("Which version do you want to keep?");
      const wrong = await page.run(`[one("dialog"), ...document.querySelectorAll("dialog button, dialog .choice, main button")].filter(seen)
        .filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5 || r.left < -0.5 || r.right > innerWidth + 0.5; }).map((e) => nameOf(e).slice(0, 40))`);
      assert.deepEqual(wrong, [], `${width}`);
      assert.equal(await page.run("one('dialog').scrollWidth <= one('dialog').clientWidth && document.documentElement.scrollWidth <= innerWidth"), true, `${width}: sideways scroll`);
      await page.shot(`conflict-${width}-${scheme}`);
      await page.key("Escape", 27);
      await page.waitFor("!one('dialog').open");
      assert.equal(await page.run("nameOf(document.activeElement)"), "Compare versions", "the focus is back");
    }
    // Touch: a tap on the text of a version selects it.
    await page.size(360, 740);
    await page.click("Compare versions");
    await page.run("[...document.querySelectorAll('dialog .choice')].find((e) => e.innerText.includes('Short')).scrollIntoView({ block: 'center' })");
    const at = await page.run("(({ left, top, width, height }) => ({ x: left + width / 2, y: top + height / 2 }))([...document.querySelectorAll('dialog .choice .quote')].find((e) => e.innerText === 'Short').getBoundingClientRect())");
    await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitFor("one('dialog input:checked')?.closest('.choice').innerText.includes('Short')");
    await page.click("Decide later");
    // Keyboard only: open, choose with an arrow key, confirm with Enter.
    await page.size(1280);
    await page.run("[...document.querySelectorAll('main button')].find((e) => nameOf(e) === 'Compare versions').focus()");
    await page.key("Enter", 13, { text: "\r" });
    await page.waitFor("one('dialog').open");
    assert.equal(await page.run("document.activeElement.type"), "radio");
    await page.key(" ", 32, { text: " " });
    await page.key("ArrowDown", 40);
    const chosen = await page.run("one('dialog input:checked').value");
    const text = await page.run(`${conflictOf()}.choices.find((one) => one.id === ${JSON.stringify(chosen)}).front`);
    await page.key("Enter", 13, { text: "\r" });
    await page.waitFor(`${conflictOf()} === null`);
    assert.equal(await page.run("app.workspace().get('d1').cards[0].front"), text);
  });

  await step("signed in: decks are kept over a reload, and never called saved (Q-53, TD-11)", "signedin", async (page) => {
    await page.run("localStorage.clear()");
    await page.has("My Decks");
    await page.has("All changes saved");
    assert.equal(await page.run("!!one('main .note')"), false, "no standing notice (UI-4)");
    await page.click("Create a deck");
    await page.type("Deck name", "Kept");
    await page.click("Create deck");
    await page.click("Add card");
    await page.type("Question", "Q1");
    await page.type("Answer", "A1");
    await page.click("Add card");
    await page.waitFor(`${rows} === 1`);
    await page.run("app.workspace().flush().then(() => true)");
    assert.equal(await page.run("app.workspace().status().unsaved"), 0);
    await page.reload();
    await sleep(200);
    await page.has("Q1");
    await page.click("My Decks");
    await page.waitFor(`${own}[0] === "Kept"`);
    assert.equal(await page.run("[...sim.docs.keys()].every((key) => key.startsWith('data/users/u_sim/app/'))"), true);
    assert.equal(await page.run("[...sim.docs.values()].some((text) => text.includes('Olympus'))"), false, "samples are never stored");
    assert.equal(await page.run("app.workspace().status().canDeleteForever"), false, "maintenance stays locked");
    // Offline, a deck can be deleted but not restored.
    await page.run("window.off = 'unavailable'");
    await page.click("Manage Kept");
    await page.click("Delete deck");
    await page.click("Delete deck");
    await page.click("Deleted decks (1)");
    await page.click("Restore Kept");
    await page.has("Restoring needs a connection. Nothing was changed.");
    await page.run("window.off = null");
    await page.click("Restore Kept");
    await page.has("“Kept” is back in My Decks.");
    // Access withdrawn while the app is open.
    await page.run("window.off = 'revoked'; app.workspace().sync()");
    await page.has("Access to your workspace was lost.");
    await page.go("#decks");
    await page.waitFor("!named('New deck') && !named('Manage Kept')");
  });

  await step("signed out: the landing page is the sample decks, with nothing to change", "signedout", async (page) => {
    await page.has("You're viewing the sample decks.");
    assert.equal(await page.run("one('h1').innerText"), "Sample decks");
    assert.deepEqual(await page.run(buttons), ["Study deck Solar system", "Study deck World capitals", "Study deck Everyday Spanish"]);
    await page.click("Solar system");
    await page.waitFor(`${rows} === 15`);
    await page.go("#deleted");
    await page.has("You're viewing the sample decks.");
  });

  await step("while the workspace opens slowly the samples work, and nobody is told they have no decks", "waiting", async (page) => {
    await page.has("Can't reach your workspace yet.");
    assert.doesNotMatch(await page.run("document.body.innerText"), /No decks yet|viewing the sample decks/);
    await page.click("Solar system");
    await page.waitFor(`${rows} === 15`);
    await page.click("My Decks");
    await page.run("window.answer()");
    await page.has("No decks yet");
  });

  await step("a failed opening is not shown as signed out, and can be tried again", "failing", async (page) => {
    await page.has("Your workspace can't be reached.");
    assert.equal(await page.run("one('h1').innerText"), "My Decks");
    assert.doesNotMatch(await page.run("document.body.innerText"), /No decks yet|sign in/);
    await page.click("Try again");
    await page.has("No decks yet");
  });

  await step("a workspace that cannot be read is never shown as empty", "unreadable", async (page) => {
    await page.has("This doesn't mean that your decks are gone.");
    assert.doesNotMatch(await page.run("document.body.innerText"), /No decks yet/);
    await page.run("window.off = null");
    await page.click("Try again");
    await page.has("No decks yet");
  });

  await step("layout: no sideways scroll, 44 px controls, named controls, reachable bottom (UX-01, UX-02)", "memory", async (page) => {
    const long = "Donaudampfschifffahrtsgesellschaft".repeat(8);
    await page.run(`${seed([PARIS, { front: long, back: long }])}; ${seed([], "d2", long.slice(0, 80))}; app.workspace().startSession("d1", { id: "s1", mode: "classic" }); app.workspace().recordAssessment("s1", "c1", { rating: "good" }); app.workspace().createDeck({ deckId: "d3", name: "Gone", cards: [] }); app.workspace().deleteDeck("d3")`);
    const check = async (label) => {
      assert.equal(await page.run("document.documentElement.scrollWidth <= innerWidth"), true, `${label}: sideways scroll`);
      const wrong = await page.run(`[...(one("dialog[open]") || document).querySelectorAll("a, button, input:not([type=radio]), select, textarea, summary")].filter(seen).filter((e) => !e.matches(".skip"))
        .filter((e) => { const r = e.getBoundingClientRect(); return !nameOf(e) || r.height < 43.5 || r.width < 43.5 || r.left < -0.5 || r.right > innerWidth + 0.5; }).map((e) => nameOf(e).slice(0, 30) + " " + JSON.stringify(e.getBoundingClientRect()))`);
      assert.deepEqual(wrong, [], label);
    };
    for (const scheme of ["light", "dark"]) {
      await page.scheme(scheme);
      for (const width of [360, 767, 768, 1023, 1280]) {
        await page.size(width, width < 768 ? 740 : 900);
        for (const [hash, text] of [["#decks", "World capitals"], ["#deck-d1", "Paris"], ["#deck-sample-solar-system", "Olympus"], ["#deleted", "Gone"], ["#study", "Choose a deck"]]) {
          await page.go(hash);
          await page.has(text);
          await check(`${hash} at ${width} ${scheme}`);
          await page.shot(`${hash.slice(1)}-${width}-${scheme}`);
        }
        await page.go("#deck-d1");
        await page.click("Card options: Capital of France?");
        await check(`card menu at ${width}`);
        await page.click("Edit");
        await page.type("Question", "Changed");
        await check(`editor at ${width}`);
        await page.shot(`editor-${width}-${scheme}`);
        await page.click("Cancel");
        await page.click("Discard");
        await page.go("#decks");
        await page.has("Sample decks");
        // Navigation: left at 768 px and up, bottom below; the end of the page stays clear of it.
        const nav = await page.run("(({ left, bottom, width }) => ({ left, bottom, width }))(one('nav').getBoundingClientRect())");
        if (width >= 768) assert.ok(nav.width < 240, "sidebar");
        else {
          assert.ok(nav.width === width && Math.abs(nav.bottom - 740) < 1, "bottom bar");
          await page.run("window.scrollTo(0, document.body.scrollHeight)");
          assert.ok(await page.run("(() => { const text = document.createRange(); text.selectNodeContents(one('#version')); return text.getBoundingClientRect().bottom; })() <= one('nav').getBoundingClientRect().top"), "nothing is hidden behind the bar");
          await page.run("window.scrollTo(0, 0)");
        }
      }
    }
  });

  await step("the keyboard is enough: skip link, menus and closing (UX-02)", "memory", async (page) => {
    await page.run(seed());
    await page.has("Geography");
    await page.key("Tab", 9);
    assert.equal(await page.run("document.activeElement.innerText"), "Skip to content");
    await page.key("Enter", 13, { text: "\r" });
    assert.equal(await page.run("document.activeElement.id + location.hash"), "main");
    await page.run("named('Manage Geography').focus()");
    await page.key("Enter", 13, { text: "\r" });
    await page.waitFor("one('dialog').open");
    assert.equal(await page.run("document.activeElement.innerText"), "View and edit cards");
    await page.key("Escape", 27);
    await page.waitFor("!one('dialog').open");
    assert.equal(await page.run("nameOf(document.activeElement)"), "Manage Geography");
  });
});
