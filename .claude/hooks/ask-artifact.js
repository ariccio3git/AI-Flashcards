// Asks the owner before any Artifact tool runs, except the reading ones named here. Unknown
// and new tools ask. Permission rules cannot do this alone: an ask rule wins over a narrower
// allow rule, and Claude Code's own Artifact tool publishes when "action" is left out, which
// no rule can match (docs/workflow-optimization.md, "Artifact hook"). No decision here means
// that the rules in .claude/settings.json decide. Don't loosen it without the owner.
"use strict";

// The Artifact server's tools that the owner approved; the same as under "allow" in the settings.
const APPROVED = new Set([
  "guide", "list_artifacts", "get_artifact", "read_artifact",
  "list_files", "read_file", "read_declaration", "describe_capabilities",
].map((name) => `mcp__claude-artifacts__${name}`));
// What Claude Code's own Artifact tool may do.
const READING = new Set(["read", "read_file", "read_asset", "list", "list_files", "list_types", "list_assets", "describe_type"]);

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (part) => { input += part; });
process.stdin.on("end", () => {
  let reads = false;
  try {
    const { tool_name: tool, tool_input: args } = JSON.parse(input);
    reads = tool === "Artifact" ? READING.has(args.action) : APPROVED.has(tool);
  } catch { /* asks below */ }
  if (reads) return;
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "Only the approved reading Artifact tools run without the owner's approval.",
    },
  }));
});
