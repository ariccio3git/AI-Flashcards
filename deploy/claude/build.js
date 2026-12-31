// Makes the package for the Claude Artifact: the production files unchanged, with the
// Claude platform and start file instead of the local ones. It publishes nothing.
//   node deploy/claude/build.js   writes dist/claude/ and its description, dist/claude.json
//   node deploy/claude/build.js --test   the same app with a switch that holds saves back
//     (test-build/hold.js), in dist/claude-test/
//   node deploy/claude/build.js --stage6   the same app in a disposable test area, with the
//     automatic compaction test (test-build/), in dist/claude-stage6/
// The last two are for a separate, disposable Artifact only.
// The build id is a fingerprint of the content. The app shows it, so that a test result
// can be traced to the files. Publishing: README.md.
"use strict";
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(ROOT, "dist", "claude");
const TITLE = "AI Flashcards";
const ABOUT = "A flashcard app, in public beta. Make flashcards from a topic, pasted notes or a PDF, Word or text study guide, review and edit them, and study decks with spaced repetition in classic, reverse or multiple-choice mode. Includes three sample decks. Plain, calm layout with light and dark appearance.";
// What the page asks Claude for: AI on the user's own plan, storage, the id that names
// the user's private area, and offering the user a file (the export of unsaved work).
// No names, addresses, images or web search.
const CAPABILITIES = { sample: {}, db: {}, user: {}, downloads: true };

// index.html names every other file. These two are loaded by files/pdf.js when a PDF is
// chosen, and the license and the notices for the code inside them have to go with them.
const PDF_READER = { "vendor/pdfjs/pdf.min.js": "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js": "vendor/pdfjs/pdf.worker.min.js", "vendor/pdfjs/LICENSE.txt": "vendor/pdfjs/LICENSE", "vendor/pdfjs/THIRD-PARTY-NOTICES.txt": "vendor/pdfjs/THIRD-PARTY-NOTICES.txt" };
// The maintenance lock of this platform as the owner approved it on 2026-12-29: open for
// compaction, closed for permanent deletion. And every place that has a say in it. Each
// must be there exactly so, and nothing else in the package may mention an approval.
const LOCK = {
  "storage/artifact-adapter.js": [
    "const MAINTENANCE_APPROVAL = Object.freeze({ compaction: true, purge: false });",
    "maintenanceApproval: MAINTENANCE_APPROVAL,",
    "disposable: testArea !== null,",
    "const api = { createArtifactAdapter, MAINTENANCE_APPROVAL };",
  ],
  "storage/maintenance.js": [
    "const allowed = (name) => enabled[name] === true && (adapter.maintenanceApproval?.[name] === true || adapter.disposable === true);",
  ],
};
const APPROVAL = /maintenance_?approval/gi;
const DEVELOPMENT = /development: true|simulatedAi|createSimulatedAi|memoryPlatform|openMemoryPlatform|privateTest|openPrivateTest|holdSaves|stage-?6/i;
// The app itself asks for automatic compaction, in exactly these words, and for no other
// maintenance and no test area. Only the files below know them.
const SWITCHES = "maintenance: { compaction: true, automatic: true },";
const MAINTENANCE = /\bmaintenance\b(?!\.js")|\btestArea\b|\bdisposable\b/;
const KNOWS_MAINTENANCE = ["storage/artifact-adapter.js", "storage/maintenance.js", "storage/memory-adapter.js", "storage/outbox.js", "storage/workspace.js"];
const TEST_TITLE = "AI Flashcards TEST (made-up data only)";
// The test files, in load order, just before start.js. Served as test/<name>.
const TEST_FILES = { hold: ["hold.js"], stage6: ["workload.js", "integrity.js", "report.js", "stage6.js", "page.js"] };

const lf = (text) => text.replaceAll("\r\n", "\n");
const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
const need = (condition, reason) => { if (!condition) throw new Error(`No package: ${reason}`); };

function replaceOnce(text, from, to) {
  need(text.split(from).length === 2, `index.html must hold this exactly once: ${from}`);
  return text.replace(from, () => to);
}

function checkLock(files) {
  const refused = "a maintenance lock is not as approved (docs/storage.md, Activation)";
  for (const [name, lines] of Object.entries(LOCK)) {
    for (const line of lines) need(files.get(name)?.split(line).length === 2, `${refused}: ${name} must hold this exactly once: ${line}`);
  }
  for (const [name, text] of files) {
    const known = (LOCK[name] || []).join("\n").match(APPROVAL)?.length || 0;
    need((text.match(APPROVAL)?.length || 0) === known, `${refused}: ${name} mentions an approval of its own.`);
  }
}

// read: returns the text of a file, named from the project folder.
// test: none for the app, or "hold" or "stage6" (TEST_FILES).
// Returns { id, title, capabilities, files: Map of served path -> text }.
function build(read = (name) => fs.readFileSync(path.join(ROOT, name), "utf8"), { test = null } = {}) {
  need(test === null || Object.hasOwn(TEST_FILES, test), `there is no test build called ${test}.`);
  const title = test ? TEST_TITLE : TITLE;
  const script = (name) => `<script src="${name}"></script>`;
  let page = lf(read("src/index.html"));
  page = replaceOnce(page, script("platform/memory.js"), [script("storage/artifact-adapter.js"), script("platform/claude.js")].join("\n"));
  page = replaceOnce(page, "<title>AI Flashcards</title>", `<title>${title}</title>\n<meta name="claude:search" content="${ABOUT}">`);

  const files = new Map([["index.html", page]]);
  for (const [, name] of page.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]*)"/g)) {
    need(/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:js|css)$/.test(name), `not a file of the app: ${name}`);
    files.set(name, lf(read(name === "start.js" ? "deploy/claude/start.js" : `src/${name}`)));
  }
  for (const [name, source] of Object.entries(PDF_READER)) files.set(name, lf(read(`src/${source}`)));

  for (const [name, text] of files) need(name.startsWith("vendor/") || !DEVELOPMENT.test(text), `${name} holds something for development only.`);
  need(files.get("ui/app.js")?.split(SWITCHES).length === 2, `ui/app.js must hold this exactly once: ${SWITCHES}`);
  for (const [name, text] of files) {
    const rest = name === "ui/app.js" ? text.replace(SWITCHES, "") : text;
    need(name.startsWith("vendor/") || KNOWS_MAINTENANCE.includes(name) || !MAINTENANCE.test(rest), `${name} asks for maintenance or a test area.`);
  }
  // Added after that check, and only on request: the app's own files stay the same.
  if (test) {
    const names = TEST_FILES[test];
    files.set("index.html", replaceOnce(files.get("index.html"), script("start.js"), [...names.map((name) => script(`test/${name}`)), script("start.js")].join("\n")));
    for (const name of names) {
      const text = lf(read(`deploy/claude/test-build/${name}`));
      need(!/\bpurge\s*[:=]\s*true\b|\bdeleteForever\b|\bremoveHistory\b/.test(text), `${name} asks for permanent deletion.`);
      files.set(`test/${name}`, text);
    }
  }
  checkLock(files); // last, so that it holds for the test build too

  const id = sha(JSON.stringify([...files])).slice(0, 12);
  files.set("start.js", replaceOnce(files.get("start.js"), "BUILD-ID", id));
  return { id, title, capabilities: CAPABILITIES, files };
}

function write({ id, title, capabilities, files }, folder, commit = null) {
  fs.rmSync(folder, { recursive: true, force: true });
  const list = [...files].map(([name, text]) => {
    const full = path.join(folder, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
    return { as: name, bytes: Buffer.byteLength(text), sha256: sha(text) };
  });
  const about = { build: id, commit, title, capabilities, files: list };
  fs.writeFileSync(`${folder}.json`, `${JSON.stringify(about, null, 2)}\n`);
  return about;
}

if (require.main === module) {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
  // Only committed files, so that the package can be made again.
  need(git("status", "--porcelain", "--", "src", "deploy") === "", "src/ or deploy/ has changes that are not committed.");
  const test = { "--test": "hold", "--stage6": "stage6" }[process.argv[2]] || null;
  need(process.argv.length === (test ? 3 : 2), "the only options are --test and --stage6, one at a time.");
  const out = test ? `${OUT}-${test === "hold" ? "test" : test}` : OUT;
  const { build: id, commit, capabilities, files } = write(build(undefined, { test }), out, git("rev-parse", "HEAD"));
  console.log(`${test ? `TEST build (${test})` : "Build"} ${id} from commit ${commit.slice(0, 7)}: ${files.length} files, ${files.reduce((sum, file) => sum + file.bytes, 0)} bytes, in dist/${path.basename(out)}/\nCapabilities to declare: ${JSON.stringify(capabilities)}\nNothing was published.`);
}

module.exports = { build, write, TEST_FILES };
