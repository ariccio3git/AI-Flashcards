// Every single change of a file of exported decks (DCK-04, IE-06 of docs/import-export.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../src/core/documents.js");
const { EXPORT, OLDER, KINDS, read, refused, sealed } = require("./support/transfer.js");
const { mutations } = require("./support/mutations.js");

test("IE-06 every accidental change of an export is refused, also of a card text", () => {
  const file = JSON.parse(EXPORT);
  let number = 0;
  for (const [at, change, copy] of mutations(file)) {
    number += 1;
    const result = read(copy);
    // Without its format or version it is another kind of file.
    assert.ok(!result.ok && (["format", "formatVersion", "parts"].includes(at[0]) || result.code === "damaged"), `${at.join(".")} ${change}: ${result.code}`);
  }
  assert.ok(number > 4000);
  // One character of the text at a time, all through the file.
  const compact = JSON.stringify(file);
  for (let at = 0; at < compact.length; at += 13) {
    const next = compact[at] === "7" ? "8" : "7";
    assert.equal(read(compact.slice(0, at) + next + compact.slice(at + 1)).ok, false, `character ${at}`);
  }
  refused(EXPORT.replace("Mira Oldacre", "Mira Oldacer"), "damaged", /changed or damaged after it was made/);
});

const older = JSON.parse(OLDER);
delete older.counts;
for (const [name, file] of [["an older copy", older], ["an export with a new checksum", JSON.parse(EXPORT)]]) {
  test(`IE-06 one changed value in ${name}: never an error, and noticed or impossible to know`, () => {
    // What an accepted change may be about. Everything else has to be refused.
    const UNKNOWABLE = [
      /^(appVersion|exportId|complete)$/ /* with a new checksum */, /^(content|control)(\.|$)/,
      /^progress\.packed\.strings\./, // the same id under another name, everywhere
      /^progress\.sessions\.\w+\.(start\.(scope|date|at)|pos|ended|answers\.\w+\.[\w-]+\.selected)(\.|$)/,
      /^progress\.sessions(\.\w+)?$/, /^progress(\.k)?$/, /^progress\.cards\.\w+\.[\w-]+\.prev\./, /^progress\.packed$/, // one lost document, without counts
    ];
    let number = 0;
    let through = 0;
    for (const [at, change, copy] of mutations(file)) {
      if (at[0] === "checksum") continue;
      number += 1;
      const result = read(file.format ? sealed(copy) : copy);
      if (!result.ok) {
        assert.ok(["invalid", "incomplete", "newer_version", "unsupported"].includes(result.code) && result.problems.length, `${at.join(".")} ${change}`);
        continue;
      }
      through += 1;
      const place = at[0] === "parts" ? [file.parts[at[1]].kind, ...at.slice(2)] : at[0] === "documents" ? [file.documents[at[1]][0].split("/")[1], ...at.slice(2 + (at.length > 2))] : at;
      const gaps = result.decks.some((deck) => Object.values(deck.gaps).some(Boolean));
      if (!gaps && !place.join(".").startsWith("progress.packed.data")) assert.ok(UNKNOWABLE.some((known) => known.test(place.join("."))), `not noticed: ${place.join(".")} ${change}`);
      // Whatever gets through is a deck that the workspace can read.
      for (const deck of result.decks) for (const kind of KINDS) assert.deepEqual(D.sanitize(kind, deck[kind], deck.deckId).problems, []);
    }
    assert.ok(number > 4000 && through < number / 10, `${through} of ${number} accepted`);
  });
}
