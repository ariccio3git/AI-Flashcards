// Makes the rollback package: exactly the app of build.js, with new imports switched off.
// Decks imported earlier are still read, studied and exported (docs/import-export.md,
// "Rollback"). All checks of build.js apply. It publishes nothing.
//   node deploy/claude/rollback.js   writes dist/claude-rollback/ and dist/claude-rollback.json
"use strict";
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { build, write } = require("./build.js");

const ROOT = path.join(__dirname, "..", "..");
const APP = "src/ui/app.js";
const AFTER = "maintenance: { compaction: true, automatic: true },";
const OFF = " imports: false,";

function rollback(read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8")) {
  return build((name) => {
    const text = read(name);
    if (name !== APP) return text;
    if (text.split(AFTER).length !== 2 || /\bimports: (?:true|false)\b/.test(text)) throw new Error(`No package: ${APP} is not as expected.`);
    return text.replace(AFTER, () => AFTER + OFF);
  });
}

if (require.main === module) {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
  if (git("status", "--porcelain", "--", "src", "deploy") !== "") throw new Error("No package: src/ or deploy/ has changes that are not committed.");
  if (process.argv.length !== 2) throw new Error("No package: there are no options.");
  const { build: id, commit, files } = write(rollback(), path.join(ROOT, "dist", "claude-rollback"), git("rev-parse", "HEAD"));
  console.log(`ROLLBACK build ${id} from commit ${commit.slice(0, 7)}: ${files.length} files, new imports switched off, in dist/claude-rollback/\nNothing was published.`);
}

module.exports = { rollback };
