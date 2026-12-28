// Asks the owner before Claude Code's built-in Artifact tool does anything but read.
// Permission rules cannot do this alone: the tool publishes when "action" is left out, and a
// rule never matches a parameter that is left out (docs/workflow-optimization.md, "Built-in
// Artifact tool"). Anything unknown or unreadable asks. Don't loosen it without the owner.
"use strict";

const READING = new Set(["read", "read_file", "read_asset", "list", "list_files", "list_types", "list_assets", "describe_type"]);
// Claude Code also runs this hook for the Artifact server's tools. Each of those has a name of
// its own, so the exact rules in .claude/settings.json decide.
const SERVER = "mcp__claude-artifacts__";

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (part) => { input += part; });
process.stdin.on("end", () => {
  let reads = false;
  try {
    const { tool_name: tool, tool_input: { action } } = JSON.parse(input);
    reads = READING.has(action) || tool.startsWith(SERVER);
  } catch { /* asks below */ }
  if (reads) return; // No decision: the usual rules apply.
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "Artifact changes need the owner's approval.",
    },
  }));
});
