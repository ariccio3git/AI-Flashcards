// Puts the harness and the production files it tests into one page, index.html.
//   node feasibility/stage-c-harness/build.js           writes index.html
//   node feasibility/stage-c-harness/build.js --check   only says whether it is up to date
// The production files are copied unchanged. Only for this harness: the application
// has no build step (D-03).
"use strict";
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(__dirname, "index.html");
// In load order (docs/engine.md, docs/storage.md). private-test.js is left out on
// purpose: it is what can switch maintenance on.
const PRODUCTION = ["core/dates", "core/scheduler", "core/cards", "core/session", "core/documents", "core/resolve", "core/archive",
  "platform/browser", "storage/outbox", "storage/maintenance", "storage/workspace", "storage/artifact-adapter"].map((name) => `src/${name}.js`);
const HARNESS = ["time-reference.js", "simulated-cases.js", "td03.js", "pv10.js", "page.js"];

const read = (file) => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const sha = (text) => crypto.createHash("sha256").update(text).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();

function build() {
  if (git("status", "--porcelain", "--", "src")) throw new Error("src/ has uncommitted changes: the page must test a committed version.");
  const template = read(path.join(__dirname, "page.html"));
  const production = PRODUCTION.map((name) => [name, read(path.join(ROOT, name))]);
  const harness = HARNESS.map((name) => [name, read(path.join(__dirname, name))]);
  for (const [name, text] of [...production, ...harness]) {
    if (/<\/script|<!--/i.test(text)) throw new Error(`${name} contains text that would end or confuse a script element.`);
  }
  const info = {
    id: sha([template, ...production.flat(), ...harness.flat()].join("\n")).slice(0, 12),
    source: git("log", "-1", "--format=%h", "--", "src"), // the last commit that changed src/
    adapter: sha(production.find(([name]) => name.endsWith("artifact-adapter.js"))[1]),
  };
  const script = ([name, text]) => `<script data-file="${name}">\n${text}</script>`;
  const scripts = [...production.map(script), `<script>(window.StageC = {}).build = ${JSON.stringify(info)};</script>`, ...harness.map(script)].join("\n");
  const [before, after, ...more] = template.split("<!-- SCRIPTS -->");
  if (after === undefined || more.length) throw new Error("page.html needs one place for the scripts.");
  return { html: before + scripts + after, info };
}

if (require.main === module) {
  const { html, info } = build();
  const current = fs.existsSync(OUT) && read(OUT) === html;
  if (process.argv.includes("--check")) {
    console.log(current ? "index.html is up to date" : "index.html is OUT OF DATE");
    process.exitCode = current ? 0 : 1;
  } else fs.writeFileSync(OUT, html);
  console.log(`build ${info.id}, source ${info.source}, ${Buffer.byteLength(html)} bytes, SHA-256 ${sha(html)}`);
}

module.exports = { build, PRODUCTION, HARNESS, OUT, read, sha };
