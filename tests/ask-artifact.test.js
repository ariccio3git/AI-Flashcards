// The approval hook for Artifact tools, run as Claude Code runs it. Local only: no Artifact
// tool is called. That Claude Code itself calls the hook is not shown here.
"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const settings = require("../.claude/settings.json");
const HOOK = path.join(__dirname, "..", ".claude", "hooks", "ask-artifact.js");
const SERVER = "mcp__claude-artifacts__";

function decision(input) {
  const run = spawnSync(process.execPath, [HOOK], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.permissionDecision : "none";
}
const call = (tool_name, tool_input = {}) => decision({ tool_name, tool_input });
const allowed = settings.permissions.allow.filter((rule) => rule.startsWith(SERVER));

test("the approved reading tools of the server pass without a decision", () => {
  assert.equal(allowed.length, 8);
  for (const tool of allowed) assert.equal(call(tool), "none", tool);
});

test("every other tool of the server asks, known or not", () => {
  const held = settings.permissions.ask.filter((rule) => rule.startsWith(SERVER));
  assert.ok(held.length > 0);
  for (const tool of [...held, ...["db_get", "db_list", "watch", "read_shared_artifact", "brand_new_tool", "guide_2", ""].map((name) => SERVER + name)]) {
    assert.equal(call(tool), "ask", tool);
    assert.equal(call(tool, { action: "read" }), "ask", `${tool} with a reading action`);
  }
});

test("Claude Code's own Artifact tools ask, except for reading with Artifact", () => {
  for (const action of ["read", "list"]) assert.equal(call("Artifact", { action }), "none", action);
  for (const action of [undefined, "publish", "delete", "quickstart", "brand_new_action", ["read"]]) assert.equal(call("Artifact", { action }), "ask", String(action));
  for (const tool of ["ArtifactData", "ArtifactComments", "ArtifactNew"]) assert.equal(call(tool, { action: "read" }), "ask", tool);
});

test("input that cannot be read asks", () => {
  for (const input of ["", "not json", "null", "{}", '{"tool_name":"Artifact"}']) assert.equal(decision(input), "ask", input);
});

test("the settings send every Artifact tool to the hook, and no other tool", () => {
  const [entry, ...others] = settings.hooks.PreToolUse;
  assert.equal(others.length, 0);
  assert.equal(entry.hooks[0].onFailure, "block");
  // Claude Code reads a matcher with such characters as a regular expression.
  const matcher = new RegExp(entry.matcher);
  for (const tool of [...allowed, `${SERVER}brand_new_tool`, "Artifact", "ArtifactData", "ArtifactNew"]) assert.ok(matcher.test(tool), tool);
  for (const tool of ["Bash", "PowerShell", "Edit", "Write", "Read", "mcp__other__Artifact"]) assert.ok(!matcher.test(tool), tool);
});

test("the settings hold changes to the safeguards themselves", () => {
  for (const file of ["/.claude/settings.json", "/.claude/hooks/ask-artifact.js", "/tools/push-main.js"]) {
    assert.ok(settings.permissions.ask.includes(`Edit(${file})`), file);
  }
});
