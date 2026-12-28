// The routine push of main to the project's private GitHub repository, and nothing else.
// Claude Code may run exactly "node tools/push-main.js" without asking; every other push
// still asks (docs/workflow-optimization.md, "Routine pushes"). It takes no arguments, and
// stops without pushing if anything is unusual. Don't loosen it without the owner.
"use strict";

const { execFileSync } = require("node:child_process");
const path = require("node:path");

const REPOSITORY = "ariccio3git/AI-Flashcards";
const REMOTE = `https://github.com/${REPOSITORY}.git`;
const VISIBILITY = `https://api.github.com/repos/${REPOSITORY}`;

const git = (...args) => execFileSync("git", args, { cwd: path.join(__dirname, ".."), encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
const need = (condition, reason) => { if (!condition) throw new Error(reason); };

async function main() {
  need(process.argv.length === 2, "This command takes no arguments.");
  need(git("rev-parse", "--abbrev-ref", "HEAD") === "main", "The current branch is not main.");
  need(git("status", "--porcelain") === "", "The working tree is not clean.");
  // As git resolves them, so that a second or rewritten address is noticed.
  for (const kind of [[], ["--push"]]) need(git("remote", "get-url", ...kind, "--all", "origin") === REMOTE, "origin is not the project's repository.");

  // Asked without signing in: GitHub answers 404 for a private repository. Anything else,
  // such as 200 (public) or a refusal, stops the push.
  const { status } = await fetch(VISIBILITY, { redirect: "manual", headers: { "User-Agent": "git-push-check" }, signal: AbortSignal.timeout(20000) });
  need(status === 404, `The repository could not be confirmed as private (GitHub answered ${status}).`);

  git("fetch", "--quiet", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main");
  const [behind, ahead] = git("rev-list", "--left-right", "--count", "refs/remotes/origin/main...refs/heads/main").split(/\s+/).map(Number);
  need(behind === 0, `GitHub has ${behind} commit(s) that local main lacks: not a fast-forward.`);
  if (!ahead) return console.log("Nothing to push: GitHub main matches local main.");
  console.log(git("log", "--oneline", "refs/remotes/origin/main..refs/heads/main"));

  // One branch, no tags, never forced, whatever git is configured to do.
  git("push", "--no-force", "--no-follow-tags", "--recurse-submodules=no", "origin", "refs/heads/main:refs/heads/main");
  const local = git("rev-parse", "refs/heads/main");
  need(git("ls-remote", "origin", "refs/heads/main").split(/\s+/)[0] === local, "Pushed, but GitHub main does not match local main.");
  console.log(`Pushed ${ahead} commit(s). GitHub main matches local main: ${local}`);
}

main().catch((error) => { console.error(`Stopped: ${error.message}`); process.exitCode = 1; });
