// Makes Claude Code ask before a shell command that pushes to a remote repository. The "ask"
// rules in the settings hold the plain forms; they compare the start of a command, so this
// looks at the whole of it: another shell around it, a full path to git, options before
// "push", code given on the command line, and GitHub's own command, gh. It never allows
// anything. It cannot see what a script file does, or a command put together at run time
// (docs/workflow-optimization.md, "Known limitations"). Don't loosen it without the owner.
"use strict";

const PUSHES = [
  // git, any options with their values, then a command that sends.
  /\bgit(?:\.exe)?["']?(?:[\s,]+(?:(?:-[Cc]|--(?:git-dir|work-tree|namespace|exec-path|config-env|attr-source))[\s,]+(?:"[^"]*"|'[^']*'|\S+)|-\S+))*[\s,]+(?:push|send-pack|http-push|(?:subtree|lfs|svn)[\s,]+(?:push|dcommit))(?![\w-])/i,
  // PowerShell: Start-Process git -ArgumentList push
  /\bstart-process\b[^\n]*\bgit(?:\.exe)?\b[^\n]*[\s,]push(?![\w-])/i,
  // A new name for it.
  /\bgit(?:\.exe)?\b[^\n]*\balias\.[^\n]*\b(?:push|send-pack)\b/i,
  // The project's push script, run or loaded; not its tests, and not reading or comparing it.
  /\b(?:node|bun|deno|npx)(?:\.exe)?\b[^\n;&|]*\bpush-main(?!\.test)/i,
  /\brequire\s*\([^)\n]*push-main(?!\.test)|\bimport\b[^\n]*push-main\.js/i,
  /\bpush-main\.js\s*\|\s*(?:node|bun|deno)\b/i,
  // GitHub's command line: it can push, merge, publish and change settings.
  /(?:^|[\s;&|(])(?:\S*[\\/])?gh(?:\.exe)?\s+[a-z]/im,
];

function pushes(command) {
  // Lines joined as the shells join them, with and without quotes: "git" 'push', g"it" push.
  const joined = command.replace(/[\\`]\r?\n/g, " ");
  const bare = joined.replace(/["'^[\]]/g, "");
  return [joined, bare].some((text) => PUSHES.some((pattern) => pattern.test(text)));
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (part) => { input += part; });
process.stdin.on("end", () => {
  let ask = true;
  try {
    ask = pushes(JSON.parse(input).tool_input.command);
  } catch { /* asks */ }
  if (!ask) return;
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "This may push to the public repository or change it on GitHub. Every push needs the owner's approval.",
    },
  }));
});
