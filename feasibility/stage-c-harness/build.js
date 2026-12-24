// Verifies index.html, the page that was validated in Stage C. It is kept as evidence
// and is never written again; this file could once write it, and now only compares.
//   node feasibility/stage-c-harness/build.js     says whether the page is unchanged
// The page is put together again from the production files of the commit it was built
// from, taken from git, so later changes in src/ do not matter. A new page to test
// newer code needs a folder and records of its own.
"use strict";
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(__dirname, "index.html");
// As recorded for the accepted run: docs/validation.md "Stage C". Never update these to
// make a check pass.
const RECORDED = Object.freeze({
  commit: "e32a85891d4f34852e077456bbf4138f4809a5ad",
  source: "e32a858",
  id: "0764b4efaf40",
  adapter: "cdf0a743adf2e202ebcba50322873fed58bb0dfd0fcca8464675b0727dd7c646",
  sha256: "a72b9cc7fc407fd69a94dc69e2e9fd673f585022d1074430976ad3b1788f76aa",
});
// In load order (docs/engine.md, docs/storage.md). private-test.js is left out on
// purpose: it is what can switch maintenance on.
const PRODUCTION = ["core/dates", "core/scheduler", "core/cards", "core/session", "core/documents", "core/resolve", "core/archive",
  "platform/browser", "storage/outbox", "storage/maintenance", "storage/workspace", "storage/artifact-adapter"].map((name) => `src/${name}.js`);
const HARNESS = ["time-reference.js", "simulated-cases.js", "td03.js", "pv10.js", "page.js"];

const read = (file) => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
// The commit id fixes the content. Fails if this copy of the repository lacks it.
const committed = (name) => execFileSync("git", ["show", `${RECORDED.commit}:${name}`],
  { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });

function build() {
  const template = read(path.join(__dirname, "page.html"));
  const production = PRODUCTION.map((name) => [name, committed(name)]);
  const harness = HARNESS.map((name) => [name, read(path.join(__dirname, name))]);
  for (const [name, text] of [...production, ...harness]) {
    if (/<\/script|<!--/i.test(text)) throw new Error(`${name} contains text that would end or confuse a script element.`);
  }
  const info = {
    id: sha([template, ...production.flat(), ...harness.flat()].join("\n")).slice(0, 12),
    source: RECORDED.source,
    adapter: sha(production.find(([name]) => name.endsWith("artifact-adapter.js"))[1]),
  };
  const script = ([name, text]) => `<script data-file="${name}">\n${text}</script>`;
  const scripts = [...production.map(script), `<script>(window.StageC = {}).build = ${JSON.stringify(info)};</script>`, ...harness.map(script)].join("\n");
  const [before, after, ...more] = template.split("<!-- SCRIPTS -->");
  if (after === undefined || more.length) throw new Error("page.html needs one place for the scripts.");
  return { html: before + scripts + after, info, production };
}

if (require.main === module) {
  const page = fs.readFileSync(OUT);
  const same = sha(page) === RECORDED.sha256 && page.equals(Buffer.from(build().html));
  console.log(same ? "index.html is the validated page" : "index.html is NOT the validated page");
  console.log(`build ${RECORDED.id}, source ${RECORDED.source}, ${page.length} bytes, SHA-256 ${sha(page)}`);
  process.exitCode = same ? 0 : 1;
}

module.exports = { build, RECORDED, PRODUCTION, HARNESS, OUT, read, sha };
