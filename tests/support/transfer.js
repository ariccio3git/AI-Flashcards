// Shared by the tests of the file of exported decks: the samples, and ways to change them.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const D = require("../../src/core/documents.js");
const A = require("../../src/core/archive.js");
const T = require("../../src/core/transfer.js");
const { ABOUT } = require("./library.js");

const sample = (name) => fs.readFileSync(path.join(__dirname, "..", "fixtures", "transfer", `${name}.json`), "utf8");
const EXPORT = sample("export-v1");
const OLDER = sample("older-copy");
const KINDS = ["control", "content", "progress"];
const plain = (value) => JSON.parse(JSON.stringify(value));
const read = (file) => T.readFile(typeof file === "string" ? file : JSON.stringify(file));
const accepted = (file) => {
  const result = read(file);
  assert.equal(result.ok, true, `${result.code}: ${result.problems}`);
  return result;
};
function refused(file, code, reason = /./) {
  const result = read(file);
  assert.deepEqual([result.ok, result.code, Object.keys(result).sort()], [false, code, ["code", "ok", "problems"]], JSON.stringify(result.problems));
  assert.ok(result.problems.length && result.problems.length <= T.LIMITS.problems);
  assert.match(result.problems.join("\n"), reason);
}
// An export with the checksum that belongs to what it now holds, as someone who edits a
// file on purpose can make it. So everything behind the checksum is still tested.
const sealed = (file) => ({ ...file, checksum: T.checksumOf(file) });
// A copy of the sample after `change`.
const changed = (change, text = EXPORT) => { const file = JSON.parse(text); change(file); return text === EXPORT ? sealed(file) : file; };
const part = (file, deckId, kind) => file.parts.find((one) => one.deckId === deckId && one.kind === kind);
// The same for the study history of one deck, encoded again as the app would.
const restudied = (deckId, change) => changed((file) => {
  const one = part(file, deckId, "progress");
  const facts = plain(A.unpack(one.packed));
  change(facts);
  one.packed = A.pack(facts);
});
const make = (decks, about = {}) => T.makeFile({ ...ABOUT, ...about, decks });
const facts = (deck) => D.canonical(KINDS.map((kind) => { const { schemaVersion, ...rest } = deck[kind]; return rest; }));

module.exports = { EXPORT, OLDER, KINDS, plain, read, accepted, refused, sealed, changed, part, restudied, make, facts };
