// Decides which Artifact tool calls run without asking the owner; unknown and new tools ask.
// Claude Code shows a call of the claude-artifacts server as its own Artifact or
// ArtifactData tool, with the real call in "mcp_call", so that is what is judged. Permission
// rules cannot do this: an ask rule wins over a hook's approval and over a narrower allow
// rule, and the Artifact tool publishes when "action" is left out, which no rule can match
// (docs/workflow-optimization.md, "Artifact hook"). No decision here means that the rules
// and the permission mode decide. Don't loosen it without the owner.
"use strict";
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const SERVER = "mcp__claude-artifacts__";
// The one Artifact whose database count and routine updates need no prompt.
const SLUG = "70848699-06d9-455f-9a24-b63c5328f635";
const PAGE = "https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn";

// The Artifact server's tools that the owner approved; the same as under "allow" in the settings.
const APPROVED = new Set([
  "guide", "list_artifacts", "get_artifact", "read_artifact",
  "list_files", "read_file", "read_declaration", "describe_capabilities",
].map((name) => SERVER + name));
// What Claude Code's own Artifact tool may do.
const READING = new Set(["read", "read_file", "read_asset", "list", "list_files", "list_types", "list_assets", "describe_type"]);

const only = (object, keys) => Object.keys(object).every((key) => keys.includes(key));
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: "pipe" });
const samePath = (a, b) => {
  const form = (name) => (process.platform === "win32" ? path.resolve(name).toLowerCase() : path.resolve(name));
  return path.isAbsolute(a) && form(a) === form(b);
};

// A routine update of the private Artifact: nothing but files, on the expected version, each
// as the package built from the committed and pushed code holds it. "shared_live" is not
// accepted, and without it the server refuses an artifact that is shared.
function routineUpdate(shown, sent) {
  if (!only(shown, ["action", "url", "file_path", "files", "label", "mcp_call"]) || shown.url !== PAGE) return false;
  if (!only(sent, ["slug", "base_version", "files", "label"]) || sent.slug !== SLUG) return false;
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, "deploy", "claude", "artifact.json"), "utf8"));
  if (record.slug !== SLUG || !record.version || sent.base_version !== record.version) return false;
  if (git("status", "--porcelain", "--", "src", "deploy") !== "") return false;
  git("diff", "--quiet", "origin/main", "HEAD", "--", "src", "deploy"); // throws when they differ
  const { files } = require(path.join(ROOT, "deploy", "claude", "build.js")).build();

  const given = new Map();
  for (const file of sent.files) {
    if (!only(file, ["as", "path"]) || !files.has(file.as) || given.has(file.as)) return false;
    const made = path.join(ROOT, "dist", "claude", file.as);
    if (!samePath(file.path, made) || !fs.readFileSync(made).equals(Buffer.from(files.get(file.as)))) return false;
    given.set(file.as, file.path);
  }
  // What Claude Code says it will publish must be these same files.
  const listed = Object.entries(shown.files);
  return given.size > 0 && listed.length === given.size && listed.every(([name, from]) => given.get(name) === from)
    && [...given.values()].includes(shown.file_path);
}

// The disposable test Artifact (made-up data only), and the two kinds of collection of the
// stage 6 test that may be listed there: the index of runs, and the evidence of a run.
const TEST_SLUG = "fde0eeee-c698-4637-9abc-0d44ce5a4f87";
const TEST_PAGE = "https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW";
const STAGE6 = /^data\/users\/u_[A-Za-z0-9]+\/private-test\/(?:s6-runs\/app\/runs|s6-[1-9][0-9]*-evidence\/app\/evidence)$/;

// Listing one of them, with nothing but paging and saving the answer to a file. Claude Code
// shows the paging as "query"; what it shows must be what is sent.
function stage6Evidence(tool, shown, sent) {
  const { query = {} } = shown;
  return tool === "ArtifactData" && shown.action === "list" && shown.url === TEST_PAGE
    && only(shown, ["action", "url", "collection", "query", "mcp_call"]) && shown.collection === sent.collection
    && only(query, ["limit", "cursor"]) && Object.keys(query).every((key) => query[key] === sent[key])
    && only(sent, ["slug", "collection", "limit", "cursor", "as_file"]) && sent.slug === TEST_SLUG
    && typeof sent.collection === "string" && STAGE6.test(sent.collection)
    && (sent.limit === undefined || Number.isInteger(sent.limit))
    && (sent.cursor === undefined || typeof sent.cursor === "string")
    && (sent.as_file === undefined || typeof sent.as_file === "boolean");
}

// "allow": runs. "none": left to the rules and the permission mode. "ask": the owner decides.
function judge({ tool_name: tool, tool_input: shown }) {
  const call = shown.mcp_call;
  if (call === undefined) {
    return (tool === "Artifact" ? READING.has(shown.action) : APPROVED.has(tool)) ? "none" : "ask";
  }
  const { tool_name: name, tool_input: sent } = call;
  if (name === `${SERVER}db_list`) return stage6Evidence(tool, shown, sent) ? "allow" : "ask";
  if (name === `${SERVER}db_usage`) {
    return tool === "ArtifactData" && shown.action === "usage" && shown.url === PAGE
      && only(shown, ["action", "url", "mcp_call"]) && only(sent, ["slug"]) && sent.slug === SLUG ? "allow" : "ask";
  }
  if (tool !== "Artifact") return "ask";
  if (name === `${SERVER}publish_files`) return shown.action === "publish" && routineUpdate(shown, sent) ? "allow" : "ask";
  if (!APPROVED.has(name)) return "ask";
  // The two reading tools that arrive under the name of an action that otherwise asks.
  if (shown.action === "quickstart") return [`${SERVER}guide`, `${SERVER}describe_capabilities`].includes(name) ? "allow" : "ask";
  return READING.has(shown.action) ? "none" : "ask";
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (part) => { input += part; });
process.stdin.on("end", () => {
  let decision = "ask";
  try {
    decision = judge(JSON.parse(input));
  } catch { /* asks */ }
  if (decision === "none") return;
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: decision,
      permissionDecisionReason: decision === "allow"
        ? "Approved by the owner: reading guidance, the AI Flashcards database count, stage 6 test evidence, or a verified routine update."
        : "Only the approved reading Artifact calls and verified routine updates run without the owner's approval.",
    },
  }));
});
