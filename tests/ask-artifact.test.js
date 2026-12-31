// The approval hook for Artifact tools, run as Claude Code runs it, on calls shaped as
// Claude Code 2.1.358 was seen to send them. Local only: no Artifact tool is called.
"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const settings = require("../.claude/settings.json");
const HOOK = path.join(__dirname, "..", ".claude", "hooks", "ask-artifact.js");
const SERVER = "mcp__claude-artifacts__";
// The live public beta. It has no exception, like every other Artifact.
const SLUG = "2580b00a-e328-402b-8113-6223f888abcd";
const PAGE = "https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz";
const OTHER = "00000000-0000-4000-8000-000000000000";

function decision(input) {
  const run = spawnSync(process.execPath, [HOOK], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" });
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

test("reading stored data asks, counts and lists included, for every Artifact", () => {
  const collection = "data/users/u_Example123/private-test/s6-runs/app/runs";
  for (const [slug, url] of [[SLUG, PAGE], [OTHER, `${PAGE}x`]]) {
    assert.equal(server("ArtifactData", { action: "usage", url }, "db_usage", { slug }), "ask", slug);
    assert.equal(server("ArtifactData", { action: "list", url, collection }, "db_list", { slug, collection }), "ask", slug);
    for (const name of ["db_get", "db_query", "db_whoami", "db_write", "db_write_files", "db_str_replace"]) {
      assert.equal(server("ArtifactData", { action: "get", url }, name, { slug }), "ask", name);
    }
  }
  assert.equal(call(`${SERVER}db_usage`, { slug: SLUG }), "ask", "without the real call inside");
});

test("publishing asks every time, for every Artifact", () => {
  const as = "index.html";
  const file = path.join(__dirname, "..", "dist", "claude", as);
  // As the former routine update arrived: nothing but built files, on a known version.
  const publish = (slug, url, more = {}) => {
    const sent = { slug, base_version: "1798672273-a044", files: [{ as, path: file }], label: "build", ...more };
    return server("Artifact", { action: "publish", url, file_path: file, files: { [as]: file }, label: "build" }, "publish_files", sent);
  };
  assert.equal(publish(SLUG, PAGE), "ask", "the public beta");
  assert.equal(publish(SLUG, PAGE, { shared_live: "public" }), "ask", "the public beta, as shared");
  assert.equal(publish(OTHER, `${PAGE}x`), "ask", "another Artifact");
  assert.equal(publish(undefined, undefined, { base_version: undefined }), "ask", "a new Artifact");
  for (const name of ["publish_version", "edit_version", "create_from_type"]) {
    assert.equal(server("Artifact", { action: "publish", url: PAGE }, name, { slug: SLUG }), "ask", name);
  }
});

test("a server call that changes something asks, also when it looks like reading", () => {
  const held = settings.permissions.ask.filter((rule) => rule.startsWith(SERVER)).map((rule) => rule.slice(SERVER.length));
  assert.ok(held.includes("delete_artifact"));
  for (const name of [...held, "watch", "read_shared_artifact", "brand_new_tool", "guide_2", ""]) {
    for (const action of ["read", "list", "publish", "delete"]) assert.equal(server("Artifact", { action, url: PAGE }, name, { slug: SLUG }), "ask", `${name} as ${action}`);
    assert.equal(call(SERVER + name), "ask", name);
  }
  // A reading tool named inside a call that is shown as something else.
  for (const action of ["publish", "delete", undefined]) assert.equal(server("Artifact", { action }, "get_artifact"), "ask", String(action));
  for (const tool of ["ArtifactData", "ArtifactComments", "ArtifactNew"]) assert.equal(server(tool, { action: "read" }, "get_artifact"), "ask", tool);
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

// ---- Settings -------------------------------------------------------------------------

test("the settings send every Artifact tool to the hook, and no other tool", () => {
  const [entry, ...others] = settings.hooks.PreToolUse.filter(({ hooks }) => hooks.some(({ args }) => args[0].endsWith("/ask-artifact.js")));
  assert.equal(others.length, 0);
  assert.equal(entry.hooks[0].onFailure, "block");
  // Claude Code reads a matcher with such characters as a regular expression.
  const matcher = new RegExp(entry.matcher);
  for (const tool of [...allowed, `${SERVER}brand_new_tool`, "Artifact", "ArtifactData", "ArtifactNew"]) assert.ok(matcher.test(tool), tool);
  for (const tool of ["Bash", "PowerShell", "Edit", "Write", "Read", "mcp__other__Artifact"]) assert.ok(!matcher.test(tool), tool);
});

test("ask rules hold publishing and the safeguards, and none stops reading guidance", () => {
  const { allow, ask } = settings.permissions;
  // Publishing is held twice, by these rules and by the hook.
  for (const rule of ["Artifact(action:publish)", `${SERVER}publish_files`, `${SERVER}publish_version`, `${SERVER}edit_version`]) {
    assert.ok(ask.includes(rule), rule);
    assert.ok(!allow.includes(rule), rule);
  }
  // An ask rule wins over a hook's approval, so none may name the calls the hook approves.
  assert.ok(!ask.includes("Artifact(action:quickstart)"));
  for (const file of ["/.claude/settings.json", "/.claude/hooks/ask-artifact.js", "/tools/push-main.js", "/deploy/claude/build.js"]) {
    assert.ok(ask.includes(`Edit(${file})`), file);
  }
});
