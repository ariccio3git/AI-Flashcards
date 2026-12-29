// The approval hook for Artifact tools, run as Claude Code runs it, on calls shaped as
// Claude Code 2.1.358 was seen to send them. Local only: no Artifact tool is called. The
// update checks run on a copy of the hook in a temporary repository.
"use strict";

const { after, test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const settings = require("../.claude/settings.json");
const record = require("../deploy/claude/artifact.json");
const HOOK = path.join(__dirname, "..", ".claude", "hooks", "ask-artifact.js");
const SERVER = "mcp__claude-artifacts__";
const SLUG = "70848699-06d9-455f-9a24-b63c5328f635";
const PAGE = "https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn";
const OTHER = "00000000-0000-4000-8000-000000000000";

function decision(input, hook = HOOK) {
  const run = spawnSync(process.execPath, [hook], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.permissionDecision : "none";
}
const call = (tool_name, tool_input = {}) => decision({ tool_name, tool_input });
// A server call as Claude Code shows it: under its own tool, with the real call inside.
const server = (tool_name, shown, name, sent = {}) => call(tool_name, { ...shown, mcp_call: { tool_name: SERVER + name, tool_input: sent } });
const allowed = settings.permissions.allow.filter((rule) => rule.startsWith(SERVER));

test("the approved reading tools of the server pass, however they arrive", () => {
  assert.equal(allowed.length, 8);
  for (const tool of allowed) assert.equal(call(tool), "none", tool);
  for (const [action, name] of [["read", "get_artifact"], ["read", "read_artifact"], ["read", "read_declaration"], ["read", "read_file"], ["list", "list_files"], ["list", "list_artifacts"]]) {
    assert.equal(server("Artifact", { action }, name, { slug: OTHER }), "none", name);
  }
});

test("guide and describe_capabilities run without a prompt, and nothing else as quickstart", () => {
  const shown = { action: "quickstart", intent: "other" };
  for (const [name, sent] of [["guide", {}], ["guide", { topic: "pages" }], ["describe_capabilities", {}]]) {
    assert.equal(server("Artifact", shown, name, sent), "allow", name);
  }
  for (const name of ["create_from_type", "get_artifact", "brand_new_tool"]) assert.equal(server("Artifact", shown, name), "ask", name);
  assert.equal(call("Artifact", shown), "ask");
});

test("the database count runs without a prompt for AI Flashcards only", () => {
  const shown = { action: "usage", url: PAGE };
  assert.equal(server("ArtifactData", shown, "db_usage", { slug: SLUG }), "allow");
  assert.equal(server("ArtifactData", shown, "db_usage", { slug: OTHER }), "ask");
  assert.equal(server("ArtifactData", { ...shown, url: `${PAGE}x` }, "db_usage", { slug: SLUG }), "ask");
  assert.equal(server("ArtifactData", shown, "db_usage", { slug: SLUG, asLevel: "admin" }), "ask");
  for (const name of ["db_get", "db_list", "db_query", "db_write", "db_write_files", "db_str_replace"]) {
    assert.equal(server("ArtifactData", shown, name, { slug: SLUG }), "ask", name);
  }
});

test("stage 6 evidence is listed without a prompt, in the test Artifact only", () => {
  const slug = "fde0eeee-c698-4637-9abc-0d44ce5a4f87";
  const url = "https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW";
  const area = "data/users/u_Example123/private-test";
  const runs = `${area}/s6-runs/app/runs`;
  const evidence = `${area}/s6-1-evidence/app/evidence`;
  const list = (sent = {}, shown = {}, tool = "ArtifactData", name = "db_list") => {
    const real = { slug, collection: evidence, ...sent };
    return server(tool, { action: "list", url, collection: real.collection, ...shown }, name, real);
  };

  for (const collection of [runs, evidence, `${area}/s6-12-evidence/app/evidence`]) assert.equal(list({ collection }), "allow", collection);
  // Paging arrives as "query"; as_file is not shown.
  assert.equal(list({ limit: 1000, cursor: "next", as_file: true }, { query: { limit: 1000, cursor: "next" } }), "allow");

  // Any other place, also in the test Artifact.
  for (const collection of [
    undefined, "", [evidence], "data", "data/users", "data/users/u_Example123", area,
    `${area}/s6-1/app/evidence`, `${area}/s6-1-originals/app/evidence`, `${area}/s6-1-evidence`, `${area}/s6-1-evidence/app`,
    `${area}/s6-1-evidence/app/runs`, `${area}/s6-runs/app/evidence`, `${area}/s6-0-evidence/app/evidence`, `${area}/s6-x-evidence/app/evidence`,
    `${area}/s6-1-evidence/../s6-1/app/evidence`, `${area}/other/app/evidence`, `${evidence}/more`, `${evidence}/`, `/${evidence}`, `${evidence}\n`, ` ${evidence}`,
    "data/users/../private-test/s6-runs/app/runs", "data/users/u_a/b/private-test/s6-runs/app/runs", "data/users/u_Example123/app/decks",
    evidence.toUpperCase(), evidence.replace("data/", "shared/"),
  ]) assert.equal(list({ collection }), "ask", String(collection));

  // The application's own Artifact, another one, and calls that are not what they look like.
  assert.equal(list({ slug: SLUG }, { url: PAGE }), "ask");
  assert.equal(list({ slug: SLUG }), "ask");
  assert.equal(list({}, { url: PAGE }), "ask");
  for (const other of [OTHER, undefined, url]) assert.equal(list({ slug: other }), "ask", String(other));
  for (const shown of [{ url: `${url}x` }, { url: undefined }, { action: "get" }, { action: "set" }, { action: undefined }, { collection: runs }, { collection: undefined }, { brand_new: true }, { query: { limit: 5 } }, { query: { where: "x" } }, { query: null }]) {
    assert.equal(list({}, shown), "ask", JSON.stringify(shown));
  }
  for (const sent of [{ asLevel: "admin" }, { out_dir: "C:/x" }, { brand_new: 1 }, { limit: "all" }, { cursor: 1 }, { as_file: "yes" }]) {
    assert.equal(list(sent), "ask", JSON.stringify(sent));
  }
  for (const tool of ["Artifact", "ArtifactComments", "ArtifactNew"]) assert.equal(list({}, {}, tool), "ask", tool);
  for (const name of ["db_get", "db_query", "db_usage", "db_whoami", "db_write", "db_write_files", "db_str_replace", "db_list_2"]) {
    assert.equal(list({}, {}, "ArtifactData", name), "ask", name);
  }
  assert.equal(call(`${SERVER}db_list`, { slug, collection: evidence }), "ask", "without the real call inside");
  assert.equal(call("ArtifactData", { action: "list", url, collection: evidence }), "ask", "Claude Code's own tool");
});

test("a server call that changes something asks, also when it looks like reading", () => {
  const held = settings.permissions.ask.filter((rule) => rule.startsWith(SERVER)).map((rule) => rule.slice(SERVER.length));
  assert.ok(held.includes("delete_artifact"));
  for (const name of [...held, "publish_files", "watch", "read_shared_artifact", "brand_new_tool", "guide_2", ""]) {
    for (const action of ["read", "list", "publish", "delete"]) assert.equal(server("Artifact", { action, url: PAGE }, name, { slug: SLUG }), "ask", `${name} as ${action}`);
    assert.equal(call(SERVER + name), "ask", name);
  }
  // A reading tool named inside a call that is shown as something else.
  for (const action of ["publish", "delete", undefined]) assert.equal(server("Artifact", { action }, "get_artifact"), "ask", String(action));
});

test("Claude Code's own Artifact tools ask, except for reading with Artifact", () => {
  for (const action of ["read", "list"]) assert.equal(call("Artifact", { action }), "none", action);
  for (const action of [undefined, "publish", "delete", "quickstart", "brand_new_action", ["read"]]) assert.equal(call("Artifact", { action }), "ask", String(action));
  for (const tool of ["ArtifactData", "ArtifactComments", "ArtifactNew"]) assert.equal(call(tool, { action: "read" }), "ask", tool);
});

test("input that cannot be read asks", () => {
  for (const input of ["", "not json", "null", "{}", '{"tool_name":"Artifact"}', '{"tool_name":"Artifact","tool_input":{"action":"publish","mcp_call":null}}']) {
    assert.equal(decision(input), "ask", input);
  }
});

// ---- Routine updates, in a repository of their own -----------------------------------

const repo = fs.mkdtempSync(path.join(os.tmpdir(), "ask-artifact-"));
after(() => fs.rmSync(repo, { recursive: true, force: true }));
const put = (name, text) => {
  fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
  fs.writeFileSync(path.join(repo, name), text);
};
const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "core.autocrlf=false", ...args], { cwd: repo, stdio: "pipe" });
const PACKAGE = { "index.html": "<title>page</title>\n", "ui/app.js": "\"app\";\n" };

put(".claude/hooks/ask-artifact.js", fs.readFileSync(HOOK, "utf8"));
put(".gitignore", "dist/\n");
put("src/app.js", "\"source\";\n");
put("deploy/claude/build.js", `exports.build = () => ({ files: new Map(Object.entries(${JSON.stringify(PACKAGE)})) });\n`);
put("deploy/claude/artifact.json", JSON.stringify(record));
for (const [name, text] of Object.entries(PACKAGE)) put(`dist/claude/${name}`, text);
git("init", "--quiet");
git("add", "-A");
git("commit", "--quiet", "-m", "package");
git("update-ref", "refs/remotes/origin/main", "HEAD");

// The update as it would arrive; "change" alters what is sent, "outer" what is shown.
function update({ change = () => {}, outer = () => {} } = {}) {
  const files = Object.keys(PACKAGE).map((as) => ({ as, path: path.join(repo, "dist", "claude", as) }));
  const sent = { slug: SLUG, base_version: record.version, files, label: "build" };
  change(sent);
  const shown = { action: "publish", url: PAGE, file_path: sent.files[0]?.path, label: sent.label, files: Object.fromEntries(sent.files.map((file) => [file.as, file.path])) };
  outer(shown);
  return decision({ tool_name: "Artifact", tool_input: { ...shown, mcp_call: { tool_name: `${SERVER}publish_files`, tool_input: sent } } }, path.join(repo, ".claude", "hooks", "ask-artifact.js"));
}

test("a routine update of the verified package runs without a prompt", () => {
  assert.equal(update(), "allow");
  assert.equal(update({ change: (sent) => { sent.files.pop(); delete sent.label; } }), "allow");
});

test("an update that is anything more than that asks", () => {
  const cases = {
    "a new artifact": (sent) => { delete sent.slug; delete sent.base_version; },
    "another artifact": (sent) => { sent.slug = OTHER; },
    "no base version": (sent) => { delete sent.base_version; },
    "another base version": (sent) => { sent.base_version = "1798423225-5e16"; },
    "shared with others": (sent) => { sent.shared_live = "public"; },
    "a removal": (sent) => { sent.remove = ["ui/app.js"]; },
    "replace mode": (sent) => { sent.mode = "replace"; },
    "a new title": (sent) => { sent.title = "Other"; },
    "a new runtime contract": (sent) => { sent.contract = "9"; },
    "no files": (sent) => { sent.files = []; },
    "a file twice": (sent) => { sent.files.push(sent.files[0]); },
    "a file not in the package": (sent) => { sent.files[0].as = "extra.js"; },
    "a file from elsewhere": (sent) => { sent.files[0].path = path.join(repo, "src", "app.js"); },
    "a file under another name": (sent) => { sent.files[0].path = sent.files[1].path; },
    "a uri": (sent) => { sent.files[0].uri = "file:///elsewhere"; },
  };
  for (const [what, change] of Object.entries(cases)) assert.equal(update({ change }), "ask", what);
  assert.equal(update({ outer: (shown) => { shown.url = `${PAGE}x`; } }), "ask", "another page shown");
  assert.equal(update({ outer: (shown) => { shown.files["extra.js"] = shown.file_path; } }), "ask", "more files shown");
  assert.equal(update({ outer: (shown) => { shown.capabilities = {}; } }), "ask", "something more shown");
});

test("an update from a package that is not verified asks", () => {
  put("dist/claude/ui/app.js", "\"changed\";\n");
  assert.equal(update(), "ask", "a built file was changed");
  put("dist/claude/ui/app.js", PACKAGE["ui/app.js"]);

  put("src/app.js", "\"not committed\";\n");
  assert.equal(update(), "ask", "code is not committed");
  git("commit", "--quiet", "-am", "not pushed");
  assert.equal(update(), "ask", "code is not pushed");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  assert.equal(update(), "allow");
});

// ---- Settings -------------------------------------------------------------------------

test("the settings send every Artifact tool to the hook, and no other tool", () => {
  const [entry, ...others] = settings.hooks.PreToolUse;
  assert.equal(others.length, 0);
  assert.equal(entry.hooks[0].onFailure, "block");
  // Claude Code reads a matcher with such characters as a regular expression.
  const matcher = new RegExp(entry.matcher);
  for (const tool of [...allowed, `${SERVER}brand_new_tool`, "Artifact", "ArtifactData", "ArtifactNew"]) assert.ok(matcher.test(tool), tool);
  for (const tool of ["Bash", "PowerShell", "Edit", "Write", "Read", "mcp__other__Artifact"]) assert.ok(!matcher.test(tool), tool);
});

test("no ask rule overrides the hook's approvals, and the safeguards are held", () => {
  const { ask } = settings.permissions;
  // An ask rule wins over a hook's approval, so none may name the calls the hook approves.
  for (const rule of ["Artifact(action:publish)", "Artifact(action:quickstart)", `${SERVER}publish_files`]) assert.ok(!ask.includes(rule), rule);
  for (const file of ["/.claude/settings.json", "/.claude/hooks/ask-artifact.js", "/tools/push-main.js", "/deploy/claude/build.js"]) {
    assert.ok(ask.includes(`Edit(${file})`), file);
  }
});
