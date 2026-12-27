// Puts index.html together: the production files unchanged from a commit, the guard and
// the evidence store of the maintenance harness unchanged, and this diagnosis.
//   node feasibility/td11-harness/build.js           builds
//   node feasibility/td11-harness/build.js --check   compares index.html with its sources
"use strict";
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { PRODUCTION, commitOf, changedSince } = require("../maintenance-harness/build.js");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(__dirname, "index.html");
const HARNESS = ["../maintenance-harness/guard.js", "../maintenance-harness/evidence.js", "judge.js", "diagnosis.js", "page.js"];
const LOCKED = "const ACCEPTED = Object.freeze({ compaction: false, purge: false });";

const lf = (text) => text.replaceAll("\r\n", "\n");
const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
const own = (name) => [name, lf(fs.readFileSync(path.join(__dirname, name), "utf8"))];

function build(commit = git("log", "-1", "--format=%H", "--", "src").trim()) {
  const production = PRODUCTION.map((name) => [name, lf(git("show", `${commit}:${name}`))]);
  if (production.find(([name]) => name.endsWith("maintenance.js"))[1].split(LOCKED).length !== 2) throw new Error("A production maintenance lock is not closed. No page is built.");
  const first = own("browser.js");
  const harness = HARNESS.map(own);
  const [, template] = own("page.html");
  for (const [name, text] of [first, ...production, ...harness]) if (/<\/script|<!--/i.test(text)) throw new Error(`${name} cannot stand in a page.`);
  const info = { id: sha(JSON.stringify([commit, template, first, production, harness])).slice(0, 12), source: commit.slice(0, 7), commit };
  const script = ([name, text]) => `<script data-file="${name}">\n${text}</script>`;
  // browser.js comes first: it looks at the browser's storage before anything else runs.
  const scripts = [script(first), ...production.map(script), `<script>TD11.build = ${JSON.stringify(info)};</script>`, ...harness.map(script)].join("\n");
  const [before, after, ...more] = template.split("<!-- SCRIPTS -->");
  if (after === undefined || more.length) throw new Error("page.html needs one place for the scripts.");
  return { html: before + scripts + after, info, production };
}

if (require.main === module) {
  const check = process.argv.includes("--check");
  const { html, info } = build(check ? commitOf(fs.readFileSync(OUT, "utf8")) : undefined);
  if (check) {
    const same = lf(fs.readFileSync(OUT, "utf8")) === html;
    console.log(same ? "index.html matches its sources" : "index.html does NOT match its sources");
    process.exitCode = same ? 0 : 1;
  } else fs.writeFileSync(OUT, html);
  const changed = changedSince(info.commit);
  if (changed.length) console.log(`Note: the working folder differs from ${info.source} in ${changed.join(", ")}`);
  console.log(`build ${info.id}, source ${info.source}, ${Buffer.byteLength(html)} bytes, SHA-256 ${sha(html)}`);
}

module.exports = { build, OUT };
