// The push of main to the public repository (tools/push-main.js), its checks of what would
// become public (tools/push-check.js), and the hook and rules that make Claude Code ask.
// Everything runs on throwaway repositories in the temporary folder, with a folder in place
// of GitHub and SIMULATED answers about the repository: nothing reaches the network.
// Values that must be found are put together here, so that this file does not hold them.
"use strict";
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pushMain, REPOSITORY, REMOTE } = require("../tools/push-main.js");
const { check, look, ownNames } = require("../tools/push-check.js");

const settings = require("../.claude/settings.json");
const HOOK = path.join(__dirname, "..", ".claude", "hooks", "ask-push.js");
const NOREPLY = "1+someone@users.noreply.github.com";
const PRIVATE = ["person", "mail-provider.com"].join("@");

const base = fs.mkdtempSync(path.join(os.tmpdir(), "flashcards-push-"));
after(() => fs.rmSync(base, { recursive: true, force: true }));
// Git settings of this computer must not decide how a test ends.
const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(base, "none"), GIT_CONFIG_NOSYSTEM: "1" };
Object.assign(process.env, env);

let count = 0;
let ready = null; // the first one, which the others are copied from
// A project with one published commit, and a bare folder as GitHub.
function project() {
  count += 1;
  const cwd = path.join(base, `work-${count}`);
  const remote = path.join(base, `github-${count}.git`).replaceAll("\\", "/");
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (name, text) => { fs.mkdirSync(path.dirname(path.join(cwd, name)), { recursive: true }); fs.writeFileSync(path.join(cwd, name), text); };
  const commit = (message = "Change", { email = NOREPLY, committer = email, force = false } = {}) => {
    git("add", ...(force ? ["-f"] : []), "-A");
    execFileSync("git", ["commit", "-q", "-m", message], { cwd, env: { ...process.env, GIT_AUTHOR_NAME: "Someone", GIT_COMMITTER_NAME: "Someone", GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_EMAIL: committer }, stdio: "pipe" });
    return git("rev-parse", "HEAD");
  };
  if (ready) {
    fs.cpSync(ready.cwd, cwd, { recursive: true });
    fs.cpSync(ready.remote, remote, { recursive: true });
    git("remote", "set-url", "origin", remote);
  } else {
    fs.mkdirSync(cwd);
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remote]);
    git("init", "-q", "-b", "main");
    for (const [name, value] of [["core.autocrlf", "false"], ["user.name", "Someone"], ["user.email", NOREPLY]]) git("config", name, value);
    write(".gitignore", "*.secret\n/private/\n");
    write("notes.md", "First line\n");
    commit("Start");
    git("remote", "add", "origin", remote);
    git("push", "-q", "origin", "main");
    ready = { cwd: `${cwd}-ready`, remote: `${remote}-ready` };
    fs.cpSync(cwd, ready.cwd, { recursive: true });
    fs.cpSync(remote, ready.remote, { recursive: true });
  }
  const github = (...args) => execFileSync("git", ["--git-dir", remote, ...args], { encoding: "utf8" }).trim();
  const said = [];
  const push = (options = {}) => pushMain({ cwd, remote, ask: PUBLIC, say: (line) => said.push(line), own: ["ownername"], ...options });
  return { cwd, remote, git, write, commit, github, push, said, main: () => github("rev-parse", "refs/heads/main") };
}
const answer = (status, about = {}) => async () => ({ status, json: async () => about });
const PUBLIC = answer(200, { full_name: REPOSITORY, private: false, visibility: "public" });

// Refused for that reason, with GitHub as it was.
async function refused(repo, reason, options) {
  const before = repo.github("for-each-ref");
  await assert.rejects(repo.push(options), (error) => { assert.match(error.message, reason); return true; });
  assert.equal(repo.github("for-each-ref"), before, "nothing was pushed");
}

test("clean commits are pushed: main only, no tags, no other branch, and the result is compared", async () => {
  const repo = project();
  repo.write("notes.md", "First line\nWrite to help@example.com, or see C:/Users/you/notes and /home/user/notes.\n");
  repo.commit("Add a line\n\nCo-Authored-By: Claude <noreply@anthropic.com>");
  repo.write("tool.js", "const token = readToken();\n");
  const last = repo.commit("Add a tool", { committer: "noreply@github.com" });
  repo.git("tag", "-a", "-m", "tag", "v1");
  repo.git("branch", "other");
  // Settings that would send more, or force.
  for (const [name, value] of [["push.followTags", "true"], ["push.default", "matching"], ["remote.origin.push", "+refs/heads/*:refs/heads/*"]]) repo.git("config", name, value);
  assert.deepEqual(await repo.push(), { pushed: 2 });
  assert.equal(repo.main(), last);
  assert.equal(repo.git("rev-parse", "origin/main"), last);
  assert.equal(repo.github("for-each-ref", "--format=%(refname)"), "refs/heads/main");
  assert.match(repo.said.join("\n"), /Checked 2 commit/);
  assert.deepEqual(await repo.push(), { pushed: 0 });
});

test("GitHub must describe exactly this public repository", async () => {
  const repo = project();
  repo.write("notes.md", "Second\n");
  repo.commit();
  const about = { full_name: REPOSITORY, private: false, visibility: "public" };
  for (const status of [404, 301, 403, 429, 500]) await refused(repo, /could not be confirmed as public/, { ask: answer(status, about) });
  for (const wrong of [{ private: true }, { visibility: "private" }, { private: undefined }, { full_name: "someone/AI-Flashcards" }]) {
    await refused(repo, /does not describe/, { ask: answer(200, { ...about, ...wrong }) });
  }
  await refused(repo, /does not describe/, { ask: answer(200, null) });
  await refused(repo, /no network/, { ask: async () => { throw new Error("no network"); } });
  // What is asked: the real repository, without signing in.
  let asked;
  await repo.push({ ask: async (...args) => { asked = args; return PUBLIC(); } });
  assert.equal(asked[0], "https://api.github.com/repos/ariccio3git/AI-Flashcards");
  assert.deepEqual(asked[1].headers, { "User-Agent": "git-push-check" });
  assert.equal(REMOTE, "https://github.com/ariccio3git/AI-Flashcards.git");
});

test("another branch, a changed tree or another address stops the push", async () => {
  const repo = project();
  repo.write("notes.md", "Second\n");
  repo.commit();
  repo.write("new.txt", "not committed\n");
  await refused(repo, /not clean/);
  fs.rmSync(path.join(repo.cwd, "new.txt"));
  repo.git("checkout", "-q", "-b", "other");
  await refused(repo, /not main/);
  repo.git("checkout", "-q", "main");
  await refused(repo, /not the project's repository/, { remote: REMOTE });
  repo.git("config", "remote.origin.pushurl", `${repo.remote}x`);
  await refused(repo, /not the project's repository/);
  repo.git("config", "--unset", "remote.origin.pushurl");
  repo.git("remote", "set-url", "--add", "--push", "origin", repo.remote);
  repo.git("remote", "set-url", "--add", "--push", "origin", `${repo.remote}x`);
  await refused(repo, /not the project's repository/);
  repo.git("config", "--unset-all", "remote.origin.pushurl");
  repo.git("config", `url.${repo.remote}x.pushInsteadOf`, repo.remote);
  await refused(repo, /not the project's repository/);
  repo.git("config", "--remove-section", `url.${repo.remote}x`);
  assert.deepEqual(await repo.push(), { pushed: 1 });
});

test("only a fast-forward: rewritten history and newer commits on GitHub stop the push", async () => {
  const repo = project();
  repo.write("notes.md", "Published\n");
  repo.commit();
  await repo.push();
  repo.git("reset", "-q", "--hard", "HEAD~1");
  repo.write("notes.md", "Rewritten\n");
  repo.commit();
  repo.git("config", "remote.origin.push", "+refs/heads/main:refs/heads/main");
  await refused(repo, /GitHub has 1 commit\(s\)/);
  // The same when the local record of GitHub is old.
  repo.git("update-ref", "refs/remotes/origin/main", "HEAD~1");
  await refused(repo, /GitHub has 1 commit\(s\)/);
});

test("author and committer must have a GitHub noreply address, in every commit", async () => {
  const repo = project();
  const from = repo.git("rev-parse", "HEAD");
  const cases = [[{ email: PRIVATE, committer: NOREPLY }, "author"], [{ committer: PRIVATE }, "committer"], [{ email: `${NOREPLY}.example.com`, committer: NOREPLY }, "author"], [{ email: ["x", "noreply.github.com"].join("@"), committer: NOREPLY }, "author"]];
  const wanted = cases.map(([wrong, where], index) => { repo.write("notes.md", `${index}\n`); return [repo.commit("Below the last one", wrong).slice(0, 7), where]; });
  repo.write("notes.md", "Last\n");
  repo.commit();
  assert.deepEqual(check({ cwd: repo.cwd, from, to: "HEAD", own: [] }).findings.map(({ commit, where }) => [commit, where]), wanted);
  await refused(repo, /author: not a GitHub noreply address/);
});

const fake = {
  "a key or token": [`gh${"p_"}${"a1B2".repeat(9)}`, `AK${"IA"}${"Q7X2".repeat(4)}`, `-----BEGIN RSA ${"PRIVATE"} KEY-----`, `sk-${"ant-"}${"a1B2".repeat(8)}`],
  "a credential in the text": [`client_${"secret"} = "${"x9".repeat(6)}"`, `"pass${"word"}": "correct-horse-9"`],
  "an address with a password or signature": [`https://user:${"pw12345"}@host.net/x`, `https://host.net/f?${"jwt"}=${"a1".repeat(10)}`],
  "an email address": [PRIVATE],
  "a phone number": [["303", "867", "4309"].join("-")],
  "a platform user id": [`u_${"Kx93kfQ27a"}`],
  "a user folder": [["C:", "Users", "jordan", "x"].join("\\"), ["C:", "Users", "jordan"].join("\\\\"), ["", "c", "Users", "jordan"].join("/"), `${["", "home", "jordan"].join("/")}/x`],
  "a private folder of this computer": [["AppData", "Local"].join("\\"), `${["OneDrive", "Files"].join("/")}`],
};

test("credentials, private data and local paths are found; made-up values and ordinary code are not", () => {
  for (const [rule, values] of Object.entries(fake)) for (const value of values) assert.ok(look(`before ${value} after`).some((found) => found.rule === rule), `${rule}: ${value.slice(0, 6)}…`);
  assert.ok(look("made by OwnerName", { own: ["ownername"] }).length);
  for (const harmless of [
    "sk-canary-value-that-must-not-appear", "u_Example123 and u_SECRETID", "test@example.invalid", "git@github.com:x/y.git", "id+name@users.noreply.github.com",
    'pass: "All cases met."', 'password: "This file is protected with a password."', 'password" : "damaged', "data/users/u/app/decks", "/users/other/app", "C:\\Users\\<name>\\x", "%APPDATA%",
    "1798672273-a044 and 2580b00a-e328-402b-8113-6223f888abcd", "fcdd2df19be84846c85a230134a585873a2af430c861d797fbf307346d2c654e", "2026-12-30 to 2026-12-31, 123,721 bytes", "127.0.0.1:8080", 'apiKey: "${process.env.KEY1}"',
    "a@b.scale2x", "x@y.pkbgltMlwbaof",
  ]) assert.deepEqual(look(harmless), [], harmless);
  assert.deepEqual(ownNames("jordan-w", "PC-7F3K2"), ["jordan-w", "pc-7f3k2"]);
  assert.deepEqual(ownNames("admin", "home"), []);
});

test("something private in any commit stops the push, also removed later, in a message, a name or a binary file", async () => {
  const [key] = fake["a key or token"];
  const folder = fake["a user folder"][0];
  const cases = {
    "in a file": [(repo) => { repo.write("a.js", `one\n${key}\n`); repo.commit(); }, /a\.js:2: a key or token/],
    "removed again": [(repo) => { repo.write("a.js", `${key}\n`); repo.commit(); repo.write("a.js", "clean\n"); repo.commit(); }, /a\.js:1: a key or token/],
    "file deleted again": [(repo) => { repo.write("a.js", `${PRIVATE}\n`); repo.commit(); fs.rmSync(path.join(repo.cwd, "a.js")); repo.commit(); }, /an email address/],
    "in a message": [(repo) => { repo.write("a.js", "x\n"); repo.commit(`Subject\n\nFrom ${folder}`); }, /message, line 3: a user folder/],
    "in a file name": [(repo) => { repo.write("ownername-notes.md", "x\n"); repo.commit(); }, /a file name: a name of this computer/],
    "in a binary file": [(repo) => { repo.write("a.png", Buffer.concat([Buffer.from([137, 80, 78, 71, 0, 1, 2]), Buffer.from(folder)])); repo.commit(); }, /a\.png: a user folder/],
    "in a UTF-16 file": [(repo) => { repo.write("a.txt", Buffer.from(key, "utf16le")); repo.commit(); }, /a\.txt: a key or token/],
    "hidden from git diff": [(repo) => { repo.write(".gitattributes", "*.js -diff binary\n"); repo.write("a.js", `${key}\n`); repo.commit(); }, /a\.js:1: a key or token/],
    "behind a replacement object": [(repo) => {
      repo.write("a.js", `${key}\n`); const bad = repo.commit();
      repo.write("a.js", "clean\n"); const good = repo.git("commit-tree", repo.git("rev-parse", "HEAD~1^{tree}"), "-p", "HEAD~1", "-m", "clean");
      repo.git("checkout", "-q", "--", "a.js"); repo.git("replace", bad, good);
    }, /a\.js:1: a key or token/],
  };
  for (const [what, [prepare, reason]] of Object.entries(cases)) {
    const repo = project();
    prepare(repo);
    const before = repo.main();
    await assert.rejects(repo.push(), (error) => {
      assert.match(error.message, reason, what);
      for (const value of [key, PRIVATE, folder, "ownername"]) assert.ok(!error.message.toLowerCase().includes(value.toLowerCase()), `${what}: the value is not repeated`);
      return true;
    });
    assert.equal(repo.main(), before, what);
  }
});

test("a merge is looked at too, and lines that are already public are not reported again", async () => {
  const repo = project();
  repo.write("old.md", `${PRIVATE}\nend\n`);
  repo.commit();
  repo.git("push", "-q", "origin", "main"); // public already, by another way
  repo.write("old.md", `new line\n${PRIVATE}\nend\n`);
  repo.commit();
  repo.git("checkout", "-q", "-b", "side", "HEAD~1");
  repo.write("side.md", "side\n");
  repo.commit();
  repo.git("checkout", "-q", "main");
  repo.git("merge", "-q", "--no-commit", "side");
  const from = repo.git("rev-parse", "origin/main");
  repo.write("merged.md", `${fake["a key or token"][1]}\n`);
  repo.commit("Merge");
  assert.deepEqual(check({ cwd: repo.cwd, from, to: "HEAD", own: [] }).findings.map(({ where, rule }) => [where, rule]), [["merged.md:1", "a key or token"]]);
});

test("files that are ignored, or of a kind that never belongs here, stop the push", async () => {
  const repo = project();
  const from = repo.git("rev-parse", "HEAD");
  const [ignored, kind] = ["a file that .gitignore excludes", "a kind of file that does not belong here"];
  const cases = [["data.secret", ignored], ["private/x.md", ignored], [".env", kind], ["keys/server.pem", kind], [".claude/settings.local.json", kind], ["log/session.jsonl", kind]];
  for (const [name] of cases) repo.write(name, "x\n");
  repo.write(".env.example", "KEY=\n"); // this one is allowed
  repo.commit("Add", { force: true });
  repo.git("rm", "-q", "-r", "--cached", ...cases.map(([name]) => name));
  for (const [name] of cases) fs.rmSync(path.join(repo.cwd, name));
  repo.commit("Remove them again");
  assert.deepEqual(check({ cwd: repo.cwd, from, to: "HEAD", own: [] }).findings.map(({ where, rule }) => [where, rule]).sort(), cases.toSorted());
  await refused(repo, /data\.secret: a file that \.gitignore excludes/);
});

test("the commands take no arguments, and the check by itself has no way to push", () => {
  for (const tool of ["push-main.js", "push-check.js"]) {
    const run = spawnSync(process.execPath, [path.join(__dirname, "..", "tools", tool), "--force"], { encoding: "utf8" });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /takes no arguments/);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", "tools", "push-check.js"), "utf8"), /["'](?:push|send-pack|fetch|remote)["']/);
});

// ---- Claude Code asks -----------------------------------------------------------------

function decision(input) {
  const run = spawnSync(process.execPath, [HOOK], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.permissionDecision : "none";
}

test("the hook asks for every form of push that a command shows", () => {
  for (const command of [
    "git push", "git push origin main", "git  push --force", "git -C . push", 'git -c "a.b=c d" push', "git --git-dir .git push", "git --no-pager push", "git.exe push",
    '"C:/Program Files/Git/cmd/git.exe" push', "& 'C:\\Program Files\\Git\\cmd\\git.exe' push", 'bash -c "git push"', "cmd /c 'git push'", "powershell -Command \"git push\"", 'git "push"', 'g"it" push',
    "git \\\n  push", "git `\n  push", "npm test && git push", "cd x; git push", "git send-pack origin", "git subtree push --prefix x origin main", "git lfs push origin main",
    "git config alias.p push", "git -c alias.p=push p", "Start-Process git -ArgumentList push,origin", "node -e \"require('child_process').execFileSync('git', ['push'])\"", "python -c \"import subprocess; subprocess.run(['git','push'])\"",
    "node tools/push-main.js", "node ./tools/push-main.js", "node tools\\push-main", "cd tools && node push-main.js", "node -e \"require('./tools/push-main.js').pushMain()\"", "cat tools/push-main.js | node",
    "gh pr create", "gh api repos/x/y", "gh repo sync",
  ]) assert.equal(decision({ tool_name: "Bash", tool_input: { command } }), "ask", command);
  for (const input of ["", "not json", "{}", '{"tool_name":"Bash","tool_input":{}}']) assert.equal(decision(input), "ask", input);
});

test("ordinary commands are left to the rules and the permission mode", () => {
  for (const command of [
    "git status", "git commit -m \"Add the public push workflow\"", "git log --grep push", "git stash push -m x", "git diff tools/push-main.js", "git add tools/push-main.js tools/push-check.js",
    "node tools/push-check.js", "node --test tests/push-main.test.js", "npm test", "cat tools/push-main.js", "git fetch origin", "grep -rn highlight docs", "items.push(1)",
  ]) assert.equal(decision({ tool_name: "Bash", tool_input: { command } }), "none", command);
});

test("the settings: nothing lets a push through without asking, and the safeguards are held", () => {
  const { allow, ask } = settings.permissions;
  assert.deepEqual(allow.filter((rule) => !rule.startsWith("mcp__claude-artifacts__")), [], "only reading Artifact tools are allowed");
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["git push", "git push *", "git -* push", "git -* push *", "node tools/push-main.js", "node *push-main.js*", "gh *"]) assert.ok(ask.includes(`${shell}(${command})`), `${shell}: ${command}`);
  }
  for (const file of ["/tools/push-main.js", "/tools/push-check.js", "/.claude/hooks/ask-push.js", "/.claude/settings.json"]) assert.ok(ask.includes(`Edit(${file})`), file);
  const [entry, ...others] = settings.hooks.PreToolUse.filter(({ hooks }) => hooks.some(({ args }) => args[0].endsWith("/ask-push.js")));
  assert.equal(others.length, 0);
  assert.equal(entry.hooks[0].onFailure, "block");
  for (const tool of ["Bash", "PowerShell", "Monitor"]) assert.match(tool, new RegExp(entry.matcher));
});
