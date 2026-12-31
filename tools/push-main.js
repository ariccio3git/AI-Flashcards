// The push of main to the project's public GitHub repository, and nothing else. A push
// publishes at once and can't be taken back, so every one needs the owner's approval, and
// Claude Code asks each time (docs/project-playbook.md, "Backup and recovery"). It takes no
// arguments, and stops without pushing if anything is unusual. Don't loosen it without the owner.
//   node tools/push-main.js
"use strict";

const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { check, describe } = require("./push-check.js");

const REPOSITORY = "ariccio3git/AI-Flashcards";
const REMOTE = `https://github.com/${REPOSITORY}.git`;
const VISIBILITY = `https://api.github.com/repos/${REPOSITORY}`;

const need = (condition, reason) => { if (!condition) throw new Error(reason); };

// The options are for the tests only (tests/push-main.test.js); the command has none.
async function pushMain({ cwd = path.join(__dirname, ".."), remote = REMOTE, ask = fetch, say = console.log, own } = {}) {
  // Replacement objects would show other commits here than the ones that are sent.
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" };
  const git = (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

  need(git("rev-parse", "--abbrev-ref", "HEAD") === "main", "The current branch is not main.");
  need(git("status", "--porcelain") === "", "The working tree is not clean.");
  // As git resolves them, so that a second or rewritten address is noticed.
  for (const kind of [[], ["--push"]]) need(git("remote", "get-url", ...kind, "--all", "origin") === remote, "origin is not the project's repository.");

  // Asked without signing in. Only this one public repository will do: a private one (404),
  // a renamed one (301) or no clear answer stops the push.
  const answer = await ask(VISIBILITY, { redirect: "manual", headers: { "User-Agent": "git-push-check" }, signal: AbortSignal.timeout(20000) });
  need(answer.status === 200, `The repository could not be confirmed as public (GitHub answered ${answer.status}).`);
  const about = await answer.json();
  need(about?.full_name === REPOSITORY && about.private === false && about.visibility === "public", "GitHub does not describe the project's public repository.");

  git("fetch", "--quiet", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main");
  // From here on by id, so that what is checked is what is sent.
  const [from, to] = [git("rev-parse", "--verify", "refs/remotes/origin/main^{commit}"), git("rev-parse", "--verify", "refs/heads/main^{commit}")];
  const [behind, ahead] = git("rev-list", "--left-right", "--count", `${from}...${to}`).split(/\s+/).map(Number);
  need(behind === 0, `GitHub has ${behind} commit(s) that local main lacks: not a fast-forward.`);
  if (!ahead) { say("Nothing to push: GitHub main matches local main."); return { pushed: 0 }; }
  say(git("log", "--oneline", `${from}..${to}`));

  const { commits, findings } = check({ cwd, from, to, ...(own && { own }) });
  need(commits.length === ahead, "Not every commit could be checked.");
  need(!findings.length, `These commits must not become public as they are:\n${findings.map(describe).join("\n")}`);
  say(`Checked ${ahead} commit(s): addresses, ignored files, credentials, private data, local paths.`);

  // One branch, no tags, never forced, whatever git is configured to do.
  git("push", "--quiet", "--no-force", "--no-follow-tags", "--recurse-submodules=no", "origin", `${to}:refs/heads/main`);
  need(git("ls-remote", "origin", "refs/heads/main").split(/\s+/)[0] === to && git("rev-parse", "refs/remotes/origin/main") === to, "Pushed, but GitHub main, origin/main and local main do not match.");
  say(`Pushed ${ahead} commit(s). GitHub main and origin/main match local main: ${to}`);
  return { pushed: ahead };
}

if (require.main === module) {
  (async () => {
    need(process.argv.length === 2, "This command takes no arguments.");
    await pushMain();
  })().catch((error) => { console.error(`Stopped: ${error.message}`); process.exitCode = 1; });
}

module.exports = { pushMain, REPOSITORY, REMOTE };
