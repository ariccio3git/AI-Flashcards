// Decides which Artifact tool calls run without asking the owner: reading only. Publishing,
// changing, deleting and reading stored data ask, for every Artifact, and so do unknown and
// new tools. No single Artifact has an exception (owner, 2026-12-30).
// Claude Code shows a call of the claude-artifacts server as its own Artifact or
// ArtifactData tool, with the real call in "mcp_call", so that is what is judged. Permission
// rules alone cannot do this: an ask rule wins over a narrower allow rule, and the Artifact
// tool publishes when "action" is left out, which no rule can match
// (docs/workflow-optimization.md, "Artifact hook"). No decision here means that the rules
// and the permission mode decide. Don't loosen it without the owner.
"use strict";

const SERVER = "mcp__claude-artifacts__";

// The Artifact server's tools that the owner approved; the same as under "allow" in the settings.
const APPROVED = new Set([
  "guide", "list_artifacts", "get_artifact", "read_artifact",
  "list_files", "read_file", "read_declaration", "describe_capabilities",
].map((name) => SERVER + name));
// What Claude Code's own Artifact tool may do.
const READING = new Set(["read", "read_file", "read_asset", "list", "list_files", "list_types", "list_assets", "describe_type"]);

// "allow": runs. "none": left to the rules and the permission mode. "ask": the owner decides.
function judge({ tool_name: tool, tool_input: shown }) {
  const call = shown.mcp_call;
  if (call === undefined) {
    return (tool === "Artifact" ? READING.has(shown.action) : APPROVED.has(tool)) ? "none" : "ask";
  }
  const { tool_name: name } = call;
  if (tool !== "Artifact" || !APPROVED.has(name)) return "ask";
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
        ? "Approved by the owner: reading guidance."
        : "Only the approved reading Artifact calls run without the owner's approval.",
    },
  }));
});
