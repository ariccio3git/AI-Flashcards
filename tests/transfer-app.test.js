// Import and export on the screen (DCK-04, PLT-11, IE-01, IE-05 to IE-07, IE-13): the file,
// the preview, the confirmation, older copies. Platform, storage and downloads are
// SIMULATED (support/transfer-app.js). Interruptions, room and layout:
// transfer-recovery.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { EDGE } = require("./support/edge.js");
const { open, EXPORT, OLDER } = require("./support/transfer-app.js");

const CARDS = '[{ id: "c1", front: "Capital of France?", back: "Paris", distractors: ["Lyon", "Nice", "Lille"] }, { id: "c2", front: "Capital of Italy?", back: "Rome" }]';
const seed = (id = "d1", name = "Geography") => `app.workspace().createDeck({ deckId: "${id}", name: "${name}", cards: ${CARDS} }).ok`;
const study = (session, card = "c1") => `(app.workspace().startSession("d1", { id: "${session}", mode: "classic", endCurrent: true }), app.workspace().recordAssessment("${session}", "${card}", { rating: "good" }).status)`;
const box = (id) => `one('[data-key="choose-${id}"]')`;
const panel = "one('[data-step]').innerText";

test("import and export in a real browser", { skip: !EDGE && "Microsoft Edge not found", timeout: 120000 }, async (t) => {
  const { visit, steps } = await open(t);
  const step = steps("target");

  await step("the whole library goes from one copy to another, and everything is the same there (IE-01)", async (page) => {
    // The sample library: conflicts, an unfinished session, notes, a deleted deck.
    const from = await visit("source");
    await from.clean();
    await from.run(`(async () => { const text = ${JSON.stringify(fs.readFileSync(EXPORT, "utf8"))}; const { plan } = await app.workspace().planImport(text); await app.workspace().importDecks(plan, { decks: plan.decks.map((d) => d.deckId) }); })()`);
    await from.go("#decks");
    await from.click("Import or export");
    await from.click("Export the whole library");
    await from.has("The export is ready: 4 decks,");
    await from.has("Deleted decks are included");
    await from.has("keep it private");
    assert.equal(await from.run("document.activeElement.innerText"), "Export as a file");
    // Declining saves nothing, and the export is still there.
    await from.run("window.answer = 'declined'");
    await from.click("Export as a file");
    await from.has("No file was saved.");
    await from.run("window.answer = null");
    const { filename, data } = await from.saved();
    assert.equal(filename, "flashcards-library-2027-03-20.json");
    await from.shot("export-ready");

    assert.deepEqual(await page.decks(), []);
    await page.choose(page.file(data));
    await page.has("Choose the decks to import");
    await page.has("It arrives under Deleted decks");
    await page.shot("import-preview");
    await page.click("Import 4 decks…");
    await page.has("Added to Deleted decks:");
    assert.match(await page.run("one('dialog').innerText"), /Added:\s+Ship's bells\s+Harbour lights\s+Tide words, revised\s+Added to Deleted decks:\s+Rope knots/);
    await page.click("Import");
    await page.has("The import is finished. 3 decks added, 1 deck added to Deleted decks. It is stored completely.");
    await page.has("Some cards have different versions.");
    assert.deepEqual(await page.shown(), await from.shown());
    await page.shot("import-done");
    await page.click("Tide words, revised");
    await page.has("Imported on 20 Mar 2027. Learning progress from before came with it.");
    await page.click("Compare versions");
    await page.has("Which version do you want to keep?");
    // It survives a reload, and the same file has nothing more to offer.
    await page.reopen();
    assert.deepEqual(await page.shown(), await from.shown());
    await page.go("#transfer");
    await page.choose(page.file(data));
    await page.has("There is nothing to import.");
    await page.has("Nothing new: everything in it is already here.");
    from.close();
  });

  await step("one deck is exported from its menu, with a name of its own; without files the text can be copied", async (page) => {
    await page.run(`${seed()}; ${seed("d2", "Knots")}`);
    await page.go("#decks");
    await page.click("Manage Geography");
    await page.click("Export");
    await page.has("The export is ready: 1 deck, 2 cards, 0 sessions, 0 answers.");
    const { filename, data } = await page.saved();
    assert.equal(filename, "flashcards-geography-2027-03-20.json");
    assert.deepEqual(JSON.parse(data).parts.map((part) => part.deckId).filter((id) => id !== "d1"), []);
    await page.click("Close");
    await page.waitFor("!one('dialog').open");
    // The file of decks is recognised where unsaved work is expected, and the other way round.
    await page.click("Save status");
    await page.run(`one('[data-key=import-text]').value = ${JSON.stringify(data)}`);
    await page.click("Add pasted work");
    await page.has("This is an export of decks. Import it under My Decks");
    await page.click("Close");
    const other = await visit("nofiles");
    await other.clean();
    await other.run(seed());
    await other.click("Export the whole library");
    await other.has("The export is ready");
    assert.equal(await other.run("!!named('Export as a file')"), false);
    await other.click("Show as text");
    assert.equal(JSON.parse(await other.value("Exported text")).format, "ai-flashcards");
    other.close();
  });

  await step("a partial export names what is missing, makes no file before the user agrees, and says so again at the import (IE-07)", async (page) => {
    await page.run(`${seed()}; ${seed("d2", "Knots")}`);
    await page.flush();
    // One deck's stored cards are damaged.
    await page.run(`[...sim.docs.keys()].filter((key) => key.includes("app/content/d2~")).forEach((key) => { const doc = JSON.parse(sim.docs.get(key)); doc.cards.c1.text = 5; sim.docs.set(key, JSON.stringify(doc)); })`);
    await page.reopen();
    await page.go("#transfer");
    await page.click("Export the whole library");
    await page.has("This export would not be complete. No file was made yet.");
    await page.has("Knots: part of it can't be read.");
    assert.equal(await page.run("!!named('Export as a file')"), false);
    await page.shot("export-partial");
    await page.click("Export without this deck");
    await page.has("The export is ready, but not complete: 1 deck,");
    await page.has("This is a partial export.");
    const { data } = await page.saved();
    await page.click("Close");
    // Alone, the damaged deck can't be exported, and the reason is given.
    const target = await visit("source");
    await target.clean();
    await target.choose(target.file(data));
    await target.has("This is a partial export. Left out when it was made:");
    await target.has("Knots: part of it can't be read.");
    await target.click("Import 1 deck…");
    await target.has("The file is a partial export: something was left out when it was made.");
    target.close();
  });

  await step("an export says when this device's own work isn't confirmed (IE-07)", async (page) => {
    await page.run(seed());
    await page.flush();
    await page.run('window.reject = { path: "app/content", code: "quota_exceeded" }; app.workspace().editCard("d1", "c1", { back: "Lutetia" }).ok');
    await page.has("Saving failed for some changes.");
    await page.click("Export the whole library");
    await page.has("1 change on this device isn't confirmed as saved and would be missing.");
    await page.click("Export without 1 unconfirmed change");
    await page.has("The export is ready, but not complete");
    const { data } = await page.saved();
    assert.equal(JSON.parse(data).complete, false);
    assert.doesNotMatch(data, /Lutetia/);
    await page.run("window.reject = null; app.workspace().retry()");
    await page.flush();
  });

  await step("a deck that is here changes only if chosen and confirmed; conflicts are announced and can be settled (IE-05)", async (page) => {
    await page.run(seed());
    await page.flush();
    await page.click("Export the whole library");
    await page.has("The export is ready");
    const { data: old } = await page.saved();
    await page.click("Close");
    // The source goes on: study, a new card, and other wrong answers for the same text.
    const from = await visit("source");
    await from.clean();
    await from.choose(from.file(old));
    await from.has("New here: 2 cards");
    await from.confirm(1);
    await from.has("The import is finished.");
    await from.run(`${study("s1")}; app.workspace().addCard("d1", { id: "c3", front: "Capital of Norway?", back: "Oslo" }); app.workspace().editCard("d1", "c1", { distractors: ["Metz", "Tours", "Brest"], distractorsReviewed: true }).ok`);
    await from.flush();
    await from.click("Export the whole library");
    await from.has("The export is ready");
    const { data } = await from.saved();
    from.close();

    await page.run('app.workspace().editCard("d1", "c1", { distractors: ["Dijon", "Nantes", "Reims"], distractorsReviewed: true }).ok');
    await page.flush();
    const before = await page.shown();
    await page.choose(page.file(data));
    await page.has("Already here. This would change: 1 new answer, 1 new session, 1 card added.");
    await page.has("1 card was changed differently here and in the file. Every version is kept");
    assert.equal(await page.run(`${box("d1")}.checked`), false, "off until the user turns it on");
    await page.click("Import…");
    await page.has("No deck is chosen.");
    // It can be exported first, without losing the preview.
    await page.click("Export this deck first Geography");
    await page.has("The export is ready: 1 deck");
    await page.click("Close");
    await page.run(`${box("d1")}.click()`);
    await page.click("Import 1 deck…");
    await page.has("An update can't be undone.");
    await page.has("For 1 card you will have to choose between versions.");
    await page.shot("import-confirm");
    await page.click("Cancel");
    assert.deepEqual(await page.shown(), before, "nothing before the confirmation");
    // Study in the meantime doesn't make the preview wrong, and is kept.
    await page.run(study("s9", "c2"));
    await page.flush();
    await page.confirm(1);
    await page.has("The import is finished. 1 deck updated.");
    await page.click("Geography");
    await page.has("Left out of multiple choice until you choose which version to keep.");
    await page.click("Compare versions");
    await page.has("Different: wrong answers. The same in every version: question and answer.");
    for (const text of ["Metz", "Dijon"]) await page.has(text);
    await page.shot("conflict-wrong-answers");
    await page.run("[...document.querySelectorAll('dialog .choice')].find((e) => e.innerText.includes('Metz')).click()");
    await page.click("Keep this version");
    await page.waitFor("app.workspace().get('d1').cards[0].distractors?.[0] === 'Metz'");
    assert.equal(await page.run("app.workspace().history('d1').totals.answered"), 2);
  });

  await step("a deck that is deleted here has to be restored first, then the file is checked again; an overtaken preview is shown anew (IE-05)", async (page) => {
    // The other copy has the same deck, and changed one card.
    await page.run(seed());
    await page.flush();
    await page.click("Export the whole library");
    const { data: old } = await page.saved();
    await page.click("Close");
    const from = await visit("source");
    await from.clean();
    await from.choose(from.file(old));
    await from.confirm(1);
    await from.has("The import is finished.");
    await from.run('app.workspace().editCard("d1", "c1", { back: "Theirs" }, "cosmetic").ok');
    await from.flush();
    await from.click("Export the whole library");
    const { data } = await from.saved();
    from.close();

    await page.run('app.workspace().deleteDeck("d1").ok');
    await page.flush();
    await page.choose(page.file(data));
    await page.has("There is nothing to import.");
    await page.has("This deck is deleted here. Restore it under Deleted decks first, then check the file again.");
    assert.deepEqual(await page.decks(), [["Geography", "deleted"]]);
    await page.click("Deleted decks");
    await page.click("Restore Geography");
    await page.has("is back in My Decks.");
    await page.go("#transfer");
    await page.click("Check the file again");
    await page.has("This would change: 1 card changed.");
    await page.run(`${box("d1")}.click()`);
    // Now the same card is changed here too: no longer what the preview says.
    await page.run('app.workspace().editCard("d1", "c1", { back: "Mine" }, "cosmetic").ok');
    await page.flush();
    const before = await page.shown();
    await page.confirm(1);
    await page.has("Something changed here since this preview. Nothing was imported.");
    await page.has("1 card was changed differently here and in the file.");
    assert.deepEqual(await page.shown(), before);
    assert.equal(await page.run(`${box("d1")}.checked`), true, "the choice stays, and has to be confirmed again");
    await page.confirm(1);
    await page.has("Some cards have different versions.");
    assert.deepEqual(await page.run("app.workspace().get('d1').cards[0].conflict.choices.map((one) => one.back).sort()"), ["Mine", "Theirs"]);
  });

  await step("decks that are not offered stay in their list, and cover nothing: every control answers a real press (E-03)", async (page) => {
    await page.run(seed());
    await page.flush();
    await page.click("Export the whole library");
    const { data: known } = await page.saved();
    await page.click("Close");
    // The other copy has the same deck and one more: one refused, one offered.
    const other = await visit("source");
    await other.clean();
    await other.choose(other.file(known));
    await other.confirm(1);
    await other.has("The import is finished.");
    await other.run(seed("d2", "Knots"));
    await other.flush();
    await other.click("Export the whole library");
    const { data: more } = await other.saved();
    other.close();

    const inPlace = async (label) => {
      assert.deepEqual(await page.run(`[...document.querySelectorAll(".transfer-list > li")].flatMap((row) => {
        const [r, list] = [row, row.closest("section")].map((e) => e.getBoundingClientRect());
        return [...row.querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return seen(e) && !e.matches(".sr") && (b.top < r.top - 1 || b.bottom > r.bottom + 1 || b.left < list.left || b.right > list.right); }).map((e) => e.className + ": " + e.innerText);
      })`), [], `${label}: inside its own row`);
      assert.deepEqual(await page.run(`[...document.querySelectorAll("a, button, input, summary")].filter((e) => seen(e) && !e.matches(".skip") && e.checkVisibility({ contentVisibilityAuto: true })).filter((e) => {
        e.scrollIntoView({ block: "center" });
        const r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !(top && (e.contains(top) || top.contains(e) && top.matches("label")));
      }).map((e) => nameOf(e) || e.outerHTML)`), [], `${label}: covered controls`);
      await page.run("scrollTo(0, 0)");
    };
    for (const width of [1280, 360]) {
      await page.size(width);
      await page.choose(page.file(known));
      await page.has("There is nothing to import.");
      await page.shot(`refused-${width}`);
      // First what the owner did: away by the navigation, back, and away by the link above.
      for (const [name, hash] of [["Progress", "#progress"], ["Study", "#study"], ["My Decks", "#decks"]]) {
        await page.press(name);
        await page.waitFor(`location.hash === "${hash}"`);
        await page.go("#transfer");
        await page.has("There is nothing to import.");
      }
      await inPlace(`nothing to import at ${width}`);
      await page.press("Choose another file");
      await page.has("Choose an export of decks");

      await page.choose(page.file(more));
      await page.has("Not offered");
      await inPlace(`one deck refused at ${width}`);
      const { x, y } = await page.run(`(() => { const e = ${box("d2")}; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      await page.waitFor("!!named('Import…')"); // no longer chosen, and drawn: the button beside Cancel is narrower now
      await page.press("Cancel");
      await page.has("Choose an export of decks");
    }
    // After a reload the same file again gives the same page, and it still answers.
    await page.choose(page.file(known));
    await page.has("There is nothing to import.");
    await page.reopen();
    await page.has("Choose an export of decks");
    await page.choose(page.file(known));
    await page.has("There is nothing to import.");
    await page.press("My Decks");
    await page.waitFor('location.hash === "#decks"');
  });

  await step("files that can't be used are refused with the reason, and change nothing (IE-06)", async (page) => {
    const text = fs.readFileSync(EXPORT, "utf8");
    const writes = await page.run("writes.length");
    for (const [content, said] of [
      ["no file at all", "This file can't be read."], ['{"a":1}', "This isn't an export of decks."], [text.slice(0, 2000), "This file can't be read."],
      [text.replace("Green", "Grey"), "This file was changed or damaged after it was made."], [text.replace('"formatVersion": 1', '"formatVersion": 2'), "This file was made by a newer version of the app."],
      ['{"format":"ai-flashcards-unsaved","entries":[]}', "This file holds unsaved work, not decks."],
    ]) {
      await page.choose(page.file(content));
      await page.has(said);
      await page.has("Nothing was imported.");
    }
    await page.click("Open Save status");
    await page.has("Add work from an export");
    await page.click("Close");
    assert.equal(await page.run("writes.length"), writes);
    // Pasted text works like a file. Text from a file is never markup.
    await page.click("Paste the text instead");
    await page.run(`one('[data-key=transfer-text]').value = ${JSON.stringify(text)}`);
    await page.click("Check the text");
    await page.has("Choose the decks to import");
    await page.click("Cancel");
    await page.has("Choose an export of decks");
  });

  await step("an older copy: the instructions, then the user has to compare figures and cards before anything is written (IE-13)", async (page) => {
    await page.click("Import from an older version of AI Flashcards");
    await page.has("Start a new chat with Claude in the account the old copy belongs to.");
    assert.match(await page.value("Message to send"), /^This is my own artifact: \[link\]\. Read its saved data without changing.*"counts": \{…\}\}.*say why and stop\.$/s);
    await page.shot("older-copy-instructions");
    const writes = await page.run("writes.length");
    await page.choose(page.file(fs.readFileSync(OLDER, "utf8")));
    await page.has("Compare every deck with the old copy.");
    await page.has("with usable wrong answers. Recall:");
    // The figures are those the old copy shows.
    const { cards, history } = await page.run(`(async () => { const { plan } = await app.workspace().planImport(${JSON.stringify(fs.readFileSync(OLDER, "utf8"))}); const { figures } = plan.decks.find((deck) => deck.deckId === "harbour"); return { cards: figures.cards, history: figures }; })()`);
    assert.match(await page.run(panel), new RegExp(`Harbour lights\\s+New here: ${cards} cards, ${history.sessions} sessions, ${history.answers} answers\\.`));
    await page.click("Show its cards Harbour lights");
    await page.waitFor(`document.querySelectorAll('.compare li').length === ${cards}`);
    await page.has("¿Cuántos faros hay? 灯台はいくつ?");
    await page.has("Wrong answers: “Red”, “White”, “Amber”");
    await page.shot("older-copy-compare");
    await page.click("Import 4 decks…");
    await page.has("Compare the decks with the old copy first.");
    assert.equal(await page.run("one('dialog').open"), false);
    await page.run("one('[data-key=compared]').click()");
    await page.waitFor("one('[data-key=compared]').checked");
    // Another choice of decks has to be compared again.
    await page.run(`${box("bells")}.click()`);
    await page.waitFor("!one('[data-key=compared]').checked");
    await page.run("one('[data-key=compared]').click()");
    assert.equal(await page.run("writes.length"), writes, "nothing is written before");
    await page.confirm(3);
    await page.has("The import is finished.");
    await page.has("Keep the old copy until you have looked at the decks here.");
    await page.go("#deck-harbour");
    await page.has("Moved here from an older copy on 20 Mar 2027.");
  });

  await steps("memory")("without older copies on the platform, nobody is told about them; import and export still work", async (page) => {
    await page.go("#transfer");
    await page.has("Export the whole library");
    assert.doesNotMatch(await page.run("document.body.innerText"), /older (copy|version)|Claude/);
    await page.run(seed());
    await page.click("Export the whole library");
    await page.click("Show as text");
    assert.equal(JSON.parse(await page.value("Exported text")).counts.decks, 1);
  });
});
