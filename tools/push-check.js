// Looks through commits that are about to become public, for what must not: private email
// addresses, ignored files, credentials, private data and paths of this computer. It reads
// git objects only: it changes nothing and cannot push. Used by push-main.js.
//   node tools/push-check.js   checks the commits that origin/main, as last fetched, lacks
// Every commit is looked at by itself, so that something added and removed again is found
// too: the history is public. Only lines that a commit adds count. A finding names the
// rule and the place, never the value. This backs up GitHub's push protection and does not
// replace it. Don't loosen it without the owner (docs/project-playbook.md, "Backup and recovery").
"use strict";

const { execFileSync, spawnSync } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
// Commits must show these addresses only: GitHub's own forms that hide the private one.
const COMMIT_ADDRESS = /^(?:(?:\d+\+)?[a-z\d](?:[a-z\d-]*[a-z\d])?@users\.noreply\.github\.com|noreply@github\.com)$/i;
// Addresses in text that belong to nobody: those, tool addresses, and the domains that are
// reserved for examples (RFC 2606).
const HARMLESS_ADDRESS = /(?:@users\.noreply\.github\.com|^noreply@(?:github|anthropic)\.com|^git@github\.com|[@.]example(?:\.(?:com|net|org))?|\.(?:invalid|test|localhost))$/i;
// Made-up values say so themselves, in the value.
const MADE_UP = /example|canary|dummy|placeholder|synthetic|made-?up|secretid/i;
// User folders of nobody in particular, as tests and instructions name them.
const NOBODY = /^(?:[a-z]|you|name|user|username|someone|example|test|me|public|default|<.*|%.*|\$.*|\{.*|\*.*|\.+)$/i;

// Never in the repository, also if .gitignore should lose the line.
const FORBIDDEN_FILE = /(?:^|\/)(?:\.env(?:\.(?!example$)[^/]*)?|id_(?:rsa|dsa|ecdsa|ed25519)|\.npmrc|\.netrc|\.git-credentials|credentials\.json|settings\.local\.json|CLAUDE\.local\.md|[^/]*\.(?:pem|key|p12|pfx|ppk|jks|keystore|kdbx|bundle|jsonl|sqlite3?|log))$/i;

const KEY = new RegExp([
  "-----BEGIN [A-Z ]*PRIVATE KEY",
  "\\bgh[pousr]_[A-Za-z0-9]{20,}", "\\bgithub_pat_\\w{20,}", "\\bglpat-[\\w-]{16,}",
  "\\bsk-[A-Za-z0-9][\\w-]{18,}", "\\b[sr]k_(?:live|test)_\\w{16,}",
  "\\bA(?:KIA|SIA)[0-9A-Z]{16}\\b", "\\bAIza[\\w-]{32,}", "\\bya29\\.[\\w-]{20,}",
  "\\bxox[abeprs]-[\\w-]{10,}", "\\bnpm_[A-Za-z0-9]{30,}", "\\bhf_[A-Za-z0-9]{30,}",
  "\\beyJ[\\w-]{15,}\\.eyJ[\\w-]{10,}",
].join("|"), "g");

// Each rule: a pattern, and what makes a match harmless. "binary": also for files that are not text.
const RULES = [
  { name: "a key or token", binary: true, pattern: KEY, harmless: ([value]) => MADE_UP.test(value) },
  {
    name: "a credential in the text",
    pattern: /\b\w*(?:passw(?:or)?d|secret|api[_-]?key|(?:access|auth|refresh|bearer)[_-]?token|private[_-]?key)["']?\s*[:=]\s*["'`]([^"'`\s]{8,})["'`]/gi,
    // Code and wording have no digits in such a place.
    harmless: ([, value]) => MADE_UP.test(value) || !/\d/.test(value) || /^\$\{|^[a-f\d]{40,64}$/i.test(value),
  },
  { name: "an address with a password or signature", pattern: /\bhttps?:\/\/(?:[^\s/:@"'<>]+:[^\s/@"'<>]+@|[^\s"'<>]*[?&](?:X-Amz-Signature|jwt|access_token|sig)=[\w%.-]{12,})/gi, harmless: ([value]) => MADE_UP.test(value) },
  { name: "an email address", pattern: /[\w.%+-]+@[a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d-]+)*\.[a-z]{2,}\b/gi,
    // A long last part in mixed case is minified code, not a domain.
    harmless: ([value]) => HARMLESS_ADDRESS.test(value) || /\.(?=[a-z]*[A-Z])(?=[A-Z]*[a-z])[A-Za-z]{8,}$/.test(value) },
  { name: "a phone number", pattern: /(?<![\w.,-])(?:\+?1[ .-])?(?:\(\d{3}\) ?|\d{3}[ .-])\d{3}[ .-]\d{4}(?![\w-]|\.\d)/g, harmless: ([value]) => /555/.test(value) },
  { name: "a platform user id", pattern: /\bu_[A-Za-z\d]{8,}/g, harmless: ([value]) => MADE_UP.test(value) },
  // C:\Users\name, C:/Users/name, C:\\Users\\name, /c/Users/name; /Users/Name; /home/name.
  { name: "a user folder", binary: true, pattern: /(?:\b[a-z]:|\/[a-z])[\\/]{1,4}users[\\/]{1,4}([^\\/\s"'`,;:)\]]+)/gi, harmless: ([, folder]) => NOBODY.test(folder) },
  { name: "a user folder", pattern: /(?<![\w.:/-])\/(?:Users|home)\/([\w.-]+)\/[\w.]/g, harmless: ([, folder]) => NOBODY.test(folder) },
  { name: "a private folder of this computer", pattern: /\bAppData[\\/]{1,4}(?:Local|Roaming)|\.claude[\\/]{1,4}projects[\\/]|\bOneDrive[\\/]/gi, harmless: () => false },
];

// Names of this computer that say whose it is. Short or general ones would match anything.
function ownNames(user = os.userInfo().username, computer = os.hostname()) {
  const general = /^(?:users?|admin(?:istrator)?|owner|default|guest|root|runner|ubuntu|test|home|laptop|desktop|localhost)$/i;
  return [user, computer].filter((name) => name && name.length >= 5 && !general.test(name)).map((name) => name.toLowerCase());
}

// The rules that a text breaks, as [{ rule, line }], each rule once per line.
function look(text, { binary = false, own = [] } = {}) {
  const found = [];
  text.split("\n").forEach((line, index) => {
    const rules = new Set();
    for (const { name, pattern, harmless, binary: everywhere } of RULES) {
      if (binary && !everywhere) continue;
      for (const match of line.matchAll(pattern)) if (!harmless(match)) rules.add(name);
    }
    const lower = line.toLowerCase();
    if (own.some((name) => lower.includes(name))) rules.add("a name of this computer or its user");
    for (const rule of rules) found.push({ rule, line: index + 1 });
  });
  return found;
}

// Findings in the commits that "to" has and "from" lacks: [{ commit, where, rule }].
function check({ cwd = ROOT, from, to, own = ownNames() }) {
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" }; // the objects that will be sent
  const git = (args, options = {}) => execFileSync("git", args, { cwd, env, maxBuffer: 2 ** 30, stdio: ["pipe", "pipe", "inherit"], ...options });
  const lines = (...args) => git(args).toString("utf8").split("\n").filter(Boolean);
  const findings = [];
  const commits = lines("rev-list", "--reverse", ...(from ? [`${from}..${to}`] : [to])).map((id) => ({ id, short: id.slice(0, 7) }));
  const report = (commit, where, rule) => findings.push({ commit: commit.short, where, rule });

  // What each commit adds. A file of a merge counts only if it differs from every parent.
  const wanted = new Set();
  for (const commit of commits) {
    const [head, message] = [git(["show", "-s", "--no-mailmap", "--format=%P%n%ae%n%ce", commit.id]), git(["show", "-s", "--format=%B", commit.id])].map((text) => text.toString("utf8"));
    const [parents, author, committer] = head.split("\n");
    if (!COMMIT_ADDRESS.test(author)) report(commit, "author", "not a GitHub noreply address");
    if (!COMMIT_ADDRESS.test(committer)) report(commit, "committer", "not a GitHub noreply address");
    for (const { rule, line } of look(message, { own })) report(commit, `message, line ${line}`, rule);

    const count = Math.max(1, parents.split(" ").filter(Boolean).length);
    const changes = new Map();
    const raw = git(["diff-tree", "--root", "-r", "-m", "-z", "--raw", "--no-renames", "--no-commit-id", "--no-abbrev", commit.id]).toString("utf8").split("\0");
    for (let i = 0; i + 1 < raw.length; i += 1) {
      const entry = /^:\d+ (\d+) ([0-9a-f]+) ([0-9a-f]+) [A-Z]/.exec(raw[i]);
      if (!entry) continue; // with -m, the commit id may stand between the parents
      const [, mode, before, after] = entry;
      const name = raw[i += 1];
      const change = changes.get(name) || { mode, after, before: [] };
      change.before.push(before);
      changes.set(name, change);
    }
    commit.files = [...changes].filter(([, change]) => change.before.length === count && !/^0+$/.test(change.after)).map(([name, change]) => ({ name, ...change }));
    for (const { mode, after, before } of commit.files) if (mode !== "160000") for (const id of [after, ...before]) if (!/^0+$/.test(id)) wanted.add(id);
  }

  const contents = new Map();
  if (wanted.size) {
    const out = git(["cat-file", "--batch"], { input: `${[...wanted].join("\n")}\n` });
    for (let at = 0; at < out.length;) {
      const end = out.indexOf(10, at);
      const [id, type, size] = out.toString("latin1", at, end).split(" ");
      if (type !== "blob") throw new Error(`git did not give a file that it should have: ${id}`);
      contents.set(id, out.subarray(end + 1, end + 1 + Number(size)));
      at = end + 1 + Number(size) + 1;
    }
    if (contents.size !== wanted.size) throw new Error("git did not give every file.");
  }

  // Ignored now, by the .gitignore of the checkout: tracked anyway, or once added by force.
  const names = [...new Set(commits.flatMap((commit) => commit.files.map((file) => file.name)))];
  const ignored = new Set();
  if (names.length) {
    const run = spawnSync("git", ["check-ignore", "--no-index", "-z", "--stdin"], { cwd, env, input: `${names.join("\0")}\0`, maxBuffer: 2 ** 28 });
    if (run.status !== 0 && run.status !== 1) throw new Error("git could not say which files are ignored.");
    for (const name of run.stdout.toString("utf8").split("\0")) if (name) ignored.add(name);
  }

  for (const commit of commits) {
    for (const { name, mode, after, before } of commit.files) {
      const nameRules = look(name, { own });
      // The name itself may be what must not be shown.
      const shown = nameRules.length ? "a file name" : name;
      for (const { rule } of nameRules) report(commit, shown, rule);
      if (ignored.has(name)) report(commit, shown, "a file that .gitignore excludes");
      if (FORBIDDEN_FILE.test(name)) report(commit, shown, "a kind of file that does not belong here");
      if (mode === "160000") { report(commit, shown, "a submodule, which is not checked"); continue; }
      const data = contents.get(after);
      if (data.subarray(0, 8000).includes(0)) {
        // Without the zero bytes, so that UTF-16 text can be read as well.
        for (const { rule } of look(data.toString("latin1").replaceAll("\0", ""), { binary: true, own })) report(commit, shown, rule);
        continue;
      }
      const known = new Set(before.filter((id) => contents.has(id)).flatMap((id) => contents.get(id).toString("utf8").split("\n")));
      data.toString("utf8").split("\n").forEach((line, index) => {
        if (!known.has(line)) for (const { rule } of look(line, { own })) report(commit, `${shown}:${index + 1}`, rule);
      });
    }
  }
  return { commits: commits.map((commit) => commit.short), findings };
}

const describe = ({ commit, where, rule }) => `  ${commit}  ${where}: ${rule}`;

if (require.main === module) {
  try {
    if (process.argv.length !== 2) throw new Error("This command takes no arguments.");
    const { commits, findings } = check({ from: "refs/remotes/origin/main", to: "refs/heads/main" });
    console.log(`${commits.length} commit(s) not on GitHub, as last fetched. ${findings.length ? `Found:\n${findings.map(describe).join("\n")}` : "Nothing found."}\nNothing was pushed.`);
    if (findings.length) process.exitCode = 1;
  } catch (error) {
    console.error(`Stopped: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { check, describe, look, ownNames };
