// What the import and export screens say (DCK-04, PLT-11), worked out from the results of
// the workspace. Pure: no page, no clock. Meaning of every code: docs/import-export.md
// "Step 2 as built"; behaviour of the screens: "Step 4 as built".
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("../core/documents.js") : root.Flashcards.documents;
  const { recall } = node ? require("../core/session.js") : root.Flashcards.session;

  const many = (n, word) => `${n.toLocaleString("en-GB")} ${word}${n === 1 ? "" : "s"}`;
  const joined = (parts) => parts.filter(Boolean).join(", ");
  const whole = (share) => `${Math.round(share * 100)}%`;
  const said = (title, text, more = {}) => ({ title, text, ...more });

  /* ---------- export ---------- */

  // Why a deck is not in a file. The codes also come from files of other versions.
  const REASONS = {
    damaged: "part of it can't be read",
    undecided: "it was changed after it was deleted. Restore it or delete it again under Deleted decks first",
    incomplete: "part of it never reached your storage",
    contradictory: "its saved data contradicts itself",
    too_large: "it holds more cards or text than a deck may have. Delete some cards first",
    deleted_for_good: "it was deleted for good",
  };
  const reasonOf = (code) => (Object.hasOwn(REASONS, code) ? REASONS[code] : "it couldn't be exported");

  const countsOf = ({ decks, cards, sessions, answers }) => joined([many(decks, "deck"), many(cards, "card"), many(sessions, "session"), many(answers, "answer")]);

  // Why there is no file. single: whether one deck was asked for.
  function exportProblem({ code, unconfirmed = 0 }, { single = false } = {}) {
    if (code === "changing") return said("Another device is saving.", "Pause there, then try again.");
    if (code === "not_ready") return said("Your storage can't be read right now.", "An export needs everything that is stored. Try again when you are connected.");
    if (code === "read_only") return said("A newer version of the app has saved data here.", "Use that version to export.");
    if (code === "unknown_deck") return said("This deck isn't there any more.", "Nothing was exported.", { again: false });
    if (code === "nothing_to_export") {
      return unconfirmed ? said("Nothing can be exported yet.", "What you made isn't confirmed as saved. Wait until the status says that it is, then try again.")
        : said(single ? "This deck can't be exported." : "There is nothing to export.", single ? "" : "Only decks that are saved completely can be exported.", { again: false });
    }
    if (code === "too_large") {
      return single ? said("This deck is too large for a file.", "It holds more study history than one file can.", { again: false })
        : said("Your library is too large for one file.", "Export its decks one by one, each from Manage on its page. The files can be imported in any order.", { again: false });
    }
    return said("The export didn't work.", "No file was made, and nothing was changed.");
  }

  /* ---------- the file ---------- */

  // Why a file can't be used. None of these changes anything.
  const FILES = {
    too_large: ["This file is too large.", "An import takes files of up to 30 MB. Export single decks instead of the whole library."],
    unreadable: ["This file can't be read.", "It is damaged, incomplete or not an export of this app."],
    unsupported: ["This isn't an export of decks.", "Choose a file that this app made with Export."],
    unsaved_work: ["This file holds unsaved work, not decks.", "Add it under Save status."],
    newer_version: ["This file was made by a newer version of the app.", "This copy may not get that version. Import the file into a new copy of the app."],
    damaged: ["This file was changed or damaged after it was made.", "Export the decks again, or use another copy of the file."],
    incomplete: ["Something is missing in this file.", "Export the decks again. If it comes from an older copy, ask for the file once more."],
    invalid: ["This file contradicts itself.", "It was changed or damaged, so none of it can be trusted. Export the decks again."],
    not_ready: ["Your workspace can't be reached right now.", "The file is fine. Try again when you are connected.", true],
    disabled: ["Importing is switched off in this version.", "Decks imported earlier are still here."],
  };
  function fileProblem({ code }) {
    const [title, text, again = false] = FILES[code] || ["This file couldn't be checked.", "Try again.", true];
    return said(title, `${text} Nothing was imported.`, { again });
  }

  /* ---------- the preview ---------- */

  const REFUSED = {
    altered: "It can't be added: the file gives other values for cards or answers that are already here. It was changed after it was made.",
    nothing_new: "Nothing new: everything in it is already here.",
    deleted_here: "This deck is deleted here. Restore it under Deleted decks first, then check the file again.",
    limit_cards: `It can't be added: the deck would have more than ${D.LIMITS.cardsPerDeck} cards.`,
    limit_size: "It can't be added: the deck's text would take up more space than a deck may use.",
  };

  // One deck of a plan. unfinished: whether earlier parts of an import of it are waiting.
  //   { kind: "add", "update" or "none", lines, warnings, conflicts }
  function deckLines(deck, { unfinished = false, older = false } = {}) {
    const { here, deleted, refusal, cards, figures: all, gaps } = deck;
    const lines = [];
    const warnings = [];
    if (refusal) return { kind: "none", lines: [REFUSED[refusal] || "It can't be added."], warnings, conflicts: 0 };
    const kind = here === "present" ? "update" : "add";
    if (kind === "add") {
      lines.push(`New here: ${joined([many(all.cards, "card"), many(all.sessions, "session"), many(all.answers, "answer")])}.`);
      if (older) lines.push(`${many(all.withOptions, "card")} with usable wrong answers. Recall: ${all.answers ? whole(recall(all.correct, all.answers)) : "none yet"}.`);
      if (deleted) warnings.push("It was deleted where the file was made. It arrives under Deleted decks, where you can restore it.");
      if (deck.nameInUse) warnings.push("Another deck here has the same name. Both stay as they are.");
      if (cards.conflicts) warnings.push(`${many(cards.conflicts, "card")} in it ${cards.conflicts === 1 ? "has" : "have"} different versions that were never decided. You can choose after the import.`);
    } else {
      const changes = joined([
        deck.answers > 0 && many(deck.answers, "new answer"), deck.sessions > 0 && many(deck.sessions, "new session"),
        cards.added && `${many(cards.added, "card")} added`, cards.changed && `${many(cards.changed, "card")} changed`, cards.removed && `${many(cards.removed, "card")} deleted`,
      ]);
      lines.push(`Already here. ${changes ? `This would change: ${changes}.` : cards.conflicts || deck.renamedTo ? "" : "Only small details would change."}`.trim());
      if (deck.renamedTo) lines.push(`Its name would become “${deck.renamedTo}”.`);
      if (older) lines.push(`In the file: ${joined([many(all.cards, "card"), many(all.sessions, "session"), many(all.answers, "answer")])}, ${many(all.withOptions, "card")} with usable wrong answers. Recall: ${all.answers ? whole(recall(all.correct, all.answers)) : "none yet"}.`);
      if (cards.conflicts) warnings.push(`${many(cards.conflicts, "card")} ${cards.conflicts === 1 ? "was" : "were"} changed differently here and in the file. Every version is kept: you choose afterwards, and until then such a card is left out of study or of multiple choice.`);
      if (deleted) warnings.push("It was deleted where the file was made. That isn't applied here.");
    }
    if (Object.values(gaps).some(Boolean)) {
      warnings.push(older ? "The file refers to something it doesn't hold: an earlier save that never arrived, or a document that is missing. Compare this deck with special care."
        : "Some earlier changes of this deck never reached the storage it comes from. Everything that did is in the file.");
    }
    if (unfinished) warnings.push("An import of this deck was not finished. Choose it to finish that import; what is stored already is used again.");
    return { kind, lines, warnings, conflicts: cards.conflicts };
  }

  // What is chosen at first: only what adds a deck. A deck that is here changes only if
  // the user turns it on.
  const preselected = (plan) => plan.decks.filter((deck) => !deck.refusal && deck.here === "absent").map((deck) => deck.deckId);

  /* ---------- the import ---------- */

  // What to say if an import did not finish. status: workspace.status(). Text about room
  // speaks of the import only, and says that cards can be added by hand only while they can.
  //   again: whether the same file can go on now, and what that is called
  function importProblem(result, status) {
    const { usage, imports } = status;
    const open = usage.level === "ok" || usage.level === "warning";
    const byHand = open ? " You can still create decks and add cards yourself." : "";
    const hidden = "What was stored of it stays hidden, and your decks are unchanged.";
    const waiting = imports.unfinished.documents > 0;
    switch (result.code) {
      case "storage_restricted":
        if (usage.level === "full") return said("Your storage is full.", "The import needs room that isn't there. Your decks are unchanged.");
        if (result.begun) return said("There isn't enough room to finish this import.", `It would fill your storage to about ${whole(result.share)}, and the last part is kept free for upkeep. ${hidden}`);
        return said("There isn't enough room for this import.", (usage.share >= result.limit
          ? `Your storage is already filled to about ${whole(usage.share)}. Imports have to leave ${whole(1 - result.limit)} of it free, so none can be started. Nothing was imported.`
          : `It would fill your storage to about ${whole(result.share)}, and imports have to leave ${whole(1 - result.limit)} of it free. Nothing was imported. Choose fewer decks.`) + byHand);
      case "limit_unfinished_imports":
        return waiting ? said("Too much is waiting from imports that were not finished.", `Finish those first, each with its own file, or choose fewer decks. Nothing was imported.${byHand}`)
          : said("These decks are too much for one import.", `Choose fewer decks, and import the others afterwards. Nothing was imported.${byHand}`);
      case "limit_imports":
        return said("The space set aside for imports is used up.", `This version can't free it. Fewer decks may still fit. Nothing was imported.${byHand}`);
      case "limit_decks":
        return said(`You would have more than ${D.LIMITS.decks} decks.`, "Choose fewer, or delete decks you don't need first. Nothing was imported.");
      case "too_large": return said("A card in this file is too large.", "Nothing was imported.");
      case "changed": return said("Something changed here since this preview.", "Nothing was imported. Look at the new figures, then import again.");
      case "not_compared": return said("Compare the decks with the old copy first.", "Then confirm it below. Nothing was imported.");
      case "storage_full": return said("Your storage is full, so the import wasn't finished.", `${hidden} The same file finishes it once there is room.`, { again: "Try again" });
      case "not_saved": return said("Part of the import couldn't be saved.", `${hidden} The same file continues where it stopped.`, { again: "Continue the import" });
      case "not_ready": return said("Your workspace can't be reached right now.", `The import wasn't finished. ${waiting ? hidden : "Your decks are unchanged."} Continue when you are connected.`, { again: "Continue the import" });
      case "stopped": return said("The import was stopped.", `${waiting ? hidden : "Nothing was stored, and your decks are unchanged."} The same file continues where it stopped.`, { again: "Continue the import" });
      case "interrupted": return said("It isn't certain whether the import was finished.", "The last step got no clear answer. Either all of it arrives or nothing does. Check again when you are connected.", { again: "Check again" });
      case "revoked": return said("Access to your workspace was lost.", `The import wasn't finished. ${hidden} Close the app, open it again, and choose the same file.`);
      case "import_damaged": return said("This import can't be finished.", `What is stored of it doesn't match the file. Nothing was replaced, and your decks are unchanged.${byHand}`);
      case "busy": return said("Another import is still running.", "Wait until it is done.");
      default: {
        const text = REFUSED[result.code] || FILES[result.code]?.join(" ");
        return said("The import didn't start.", `${text ? `${text} ` : ""}Nothing was imported.`);
      }
    }
  }

  // The import under way, from status().imports.running.
  function runningText({ saved, total, stopping, retrying, waitingMs }, slow) {
    if (stopping) return "Stopping…";
    if (!total) return "Checking once more…";
    if (saved >= total) return "All parts are stored. Checking them before the decks appear…";
    const text = `${saved} of ${many(total, "part")} stored.`;
    return retrying || waitingMs >= slow ? `${text} Your storage isn't answering; the app keeps trying.` : text;
  }

  // Where a deck came from, for its page. imports: as in workspace.get(), latest first.
  function originText([last], shortDate) {
    if (!last) return null;
    return last.source === "older_copy" ? `Moved here from an older copy on ${shortDate(last.imported)}. Learning progress from there came with it.`
      : `Imported on ${shortDate(last.imported)}. Learning progress from before came with it.`;
  }

  // A plain name that every device takes.
  const fileName = (name) => `flashcards-${name === null ? "library" : name.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "").toLowerCase() || "deck"}`;

  const api = { many, reasonOf, countsOf, exportProblem, fileProblem, deckLines, preselected, importProblem, runningText, originText, fileName };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).transferModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
