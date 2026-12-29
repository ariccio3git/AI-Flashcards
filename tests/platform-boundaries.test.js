// D-11: platform calls exist only in platform adapters.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RULES, violations, sourceFiles } = require("./support/boundaries.js");

const SRC = path.join(__dirname, "..", "src");
const read = (file) => fs.readFileSync(path.join(SRC, file), "utf8");
const rules = (file, code) => violations(file, code).map((line) => line.split(" ")[1].replace(":", ""));

test("no source file reaches past the platform boundary", () => {
  const files = sourceFiles(SRC);
  for (const file of ["core/documents.js", "storage/workspace.js", "platform/platform.js"]) assert.ok(files.includes(file), file);
  assert.deepEqual(files.flatMap((file) => violations(file, read(file))), []);
});

test("every exception is a file that exists and needs it", () => {
  for (const { id, allowed } of RULES) {
    for (const file of allowed) {
      assert.ok(rules("elsewhere.js", read(file)).includes(id) || rules("core/elsewhere.js", read(file)).includes(id), `${file} no longer needs "${id}"`);
    }
  }
});

test("platform calls planted in shared code are found, with file and line", () => {
  for (const [rule, code] of [
    ["platform-call", 'await claude.use("db");'], ["platform-call", "window.claude?.complete(text);"], ["platform-call", 'claude["use"]("db")'],
    ["platform-call", "openai.callTool()"], ["platform-name", 'if (platform.name === "claude") {}'], ["platform-name", "const { claude: host } = globalThis;"],
    ["platform-file", 'require("./artifact-adapter.js")'], ["platform-file", "Flashcards.claudePlatform"],
    ["maintenance-approval", "adapter = { ...adapter, maintenanceApproval: { compaction: true } }"],
    ["browser-storage", "localStorage.setItem(a, b)"], ["browser-storage", "indexedDB.open(a)"],
    ["network", 'fetch("https://example.org")'], ["network", "new WebSocket(url)"], ["network", 'import("./x.js")'],
    ["page", "document.body"], ["page", 'page.addEventListener("online", f)'], ["page", "navigator.onLine"],
  ]) {
    assert.ok(rules("core/cards.js", code).includes(rule), code);
    assert.ok(rules("storage/workspace.js", `"use strict"; ${code}`).includes(rule), code);
  }
  assert.match(violations("core/cards.js", "// fine\n/* fine\n*/ claude.use()")[0], /^src\/core\/cards\.js:3 platform-call: /);
});

test("comments, ordinary words and future screens are not mistaken for platform calls", () => {
  for (const code of [
    "// claude.use(\"db\") lives in the adapter", "/* window.claude\n localStorage */", "<!-- claude.use -->",
    "const document = { deckId }; save(document, documents.length);", "windows.size; prefetch(); fetched(1);", 'const text = "Claude and ChatGPT";',
  ]) assert.deepEqual(violations("storage/workspace.js", code), [], code);
  assert.deepEqual(violations("ui/app.js", 'document.body.addEventListener("click", open);'), [], "screens may use the page");
  assert.ok(rules("ui/app.js", 'const link = "https://example.org"; claude.use("ai");').includes("platform-call"), "a link does not hide what follows");
});
