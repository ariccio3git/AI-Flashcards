// Finds platform calls outside the files that may contain them (D-11). The rules in
// words: docs/architecture.md "Platform boundaries". Only src/ is checked: prototypes,
// feasibility harnesses, tests and documents are not part of the application.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const CLAUDE_ADAPTER = "storage/artifact-adapter.js";
const PRIVATE_TEST = "storage/private-test.js"; // the test configuration, not released

// allowed: files the rule does not apply to. only: folders it is limited to.
const RULES = [
  { id: "platform-call", why: "only a platform's own adapter calls it",
    find: /\b(?:claude|openai)\s*(?:\?\.|\.|\[)/, allowed: [CLAUDE_ADAPTER, "platform/claude.js"] },
  { id: "platform-name", why: "shared code asks what is available, not which platform it is on",
    find: /\b(?:claude|openai|chatgpt)\b/, allowed: [CLAUDE_ADAPTER, PRIVATE_TEST, "platform/claude.js"] },
  { id: "platform-file", why: "shared code gets its storage through the platform interface",
    find: /artifact-adapter|\bartifactAdapter\b|\bcreateArtifactAdapter\b|\bopenClaudePlatform\b|platform\/claude|\bclaudePlatform\b/,
    allowed: [CLAUDE_ADAPTER, PRIVATE_TEST, "platform/claude.js"] },
  // maintenance.js only reads it. Another platform's adapter is added here with its lock.
  { id: "maintenance-approval", why: "only a platform's own adapter holds its maintenance lock",
    find: /maintenance_?approval/i, allowed: [CLAUDE_ADAPTER, "storage/maintenance.js"] },
  { id: "browser-storage", why: "it is passed in, because a platform may forbid it",
    find: /\b(?:localStorage|sessionStorage|indexedDB|caches|cookieStore)\b|\bdocument\s*\.\s*cookie\b/, allowed: [] },
  // files/pdf.js loads the PDF reader from the app's own files, nothing else.
  { id: "network", why: "a platform may forbid it",
    find: /\b(?:fetch|importScripts)\s*\(|\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b|\bimport\s*\(/, allowed: ["files/pdf.js"] },
  { id: "page", why: "learning and storage logic runs without a page",
    find: /\b(?:window|document|navigator)\s*(?:\?\.|\.|\[)|\baddEventListener\b|\bpostMessage\b/,
    only: ["core/", "storage/", "platform/"], allowed: ["platform/browser.js"] },
];

// Blanks out comments and keeps the lines. Text in quotes is kept, so "https://" is
// not taken for a comment.
function withoutComments(code) {
  return code.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g,
    (part) => (/^(?:\/[/*]|<!--)/.test(part) ? part.replace(/[^\n]/g, " ") : part));
}

// Code of others, kept unchanged. What it may do is set by the file that uses it.
const VENDOR = "vendor/";

// file: relative to src/, with forward slashes.
function violations(file, code) {
  const lines = withoutComments(code).split("\n");
  const found = [];
  for (const { id, why, find, only, allowed } of RULES) {
    if (allowed.includes(file) || (only && !only.some((folder) => file.startsWith(folder)))) continue;
    lines.forEach((line, i) => { if (find.test(line)) found.push(`src/${file}:${i + 1} ${id}: ${why}`); });
  }
  return found;
}

function sourceFiles(root) {
  return fs.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:[cm]?js|html)$/.test(entry.name))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter((file) => !file.startsWith(VENDOR)).sort();
}

module.exports = { RULES, violations, sourceFiles };
