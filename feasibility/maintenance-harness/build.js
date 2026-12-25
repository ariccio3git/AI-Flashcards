// Puts index.html together: one page with the production files, unchanged, and this
// harness. The production files come from a commit, never from the working folder, so
// that the page can be traced to accepted code.
//   node feasibility/maintenance-harness/build.js           builds from the last commit
//   node feasibility/maintenance-harness/build.js --check   compares index.html with a new
//                                                           build from the commit it names
"use strict";
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(__dirname, "index.html");
// In load order (docs/engine.md, docs/storage.md).
const PRODUCTION = ["core/dates", "core/scheduler", "core/cards", "core/session", "core/documents", "core/resolve", "core/archive",
  "platform/browser", "storage/recovery", "storage/outbox", "storage/maintenance", "storage/workspace", "storage/artifact-adapter", "storage/private-test"].map((name) => `src/${name}.js`);
const HARNESS = ["guard.js", "evidence.js", "judge.js", "scenarios.js", "page.js"];

const lf = (text) => text.replaceAll("\r\n", "\n");
const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
const LOCKED = "const ACCEPTED = Object.freeze({ compaction: false, purge: false });";

function build(commit = git("log", "-1", "--format=%H", "--", "src").trim()) {
  const production = PRODUCTION.map((name) => [name, lf(git("show", `${commit}:${name}`))]);
  if (production.find(([name]) => name.endsWith("maintenance.js"))[1].split(LOCKED).length !== 2) throw new Error("A production maintenance lock is not closed. No page is built.");
  const harness = HARNESS.map((name) => [name, lf(fs.readFileSync(path.join(__dirname, name), "utf8"))]);
  const template = lf(fs.readFileSync(path.join(__dirname, "page.html"), "utf8"));
  for (const [name, text] of [...production, ...harness]) if (/<\/script|<!--/i.test(text)) throw new Error(`${name} cannot stand in a page.`);
  const info = { id: sha(JSON.stringify([commit, template, production, harness])).slice(0, 12), source: commit.slice(0, 7), commit };
  const script = ([name, text]) => `<script data-file="${name}">\n${text}</script>`;
  const scripts = [...production.map(script), `<script>(window.MH = {}).build = ${JSON.stringify(info)};</script>`, ...harness.map(script)].join("\n");
  const [before, after, ...more] = template.split("<!-- SCRIPTS -->");
  if (after === undefined || more.length) throw new Error("page.html needs one place for the scripts.");
  return { html: before + scripts + after, info, production };
}
const commitOf = (html) => /"commit":"([0-9a-f]{40})"/.exec(html)?.[1];
// Production files that differ from the commit the page was built from.
const changedSince = (commit) => PRODUCTION.filter((name) => lf(fs.readFileSync(path.join(ROOT, name), "utf8")) !== lf(git("show", `${commit}:${name}`)));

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

module.exports = { build, commitOf, changedSince, OUT, PRODUCTION, HARNESS };
