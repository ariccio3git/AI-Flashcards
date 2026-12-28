# Workflow optimization

Record of the AI-assisted development workflow audit of 2026-12-24: measurements, configuration changes, rollback and known limitations. The working rules that came out of it are in the [playbook](project-playbook.md#ai-assisted-workflow). Nothing here changes requirements, scope, architecture or approval gates.

## Token baseline

Recorded values from this project's local Claude Code logs, 2026-12-21 to 2026-12-24 (snapshot 2026-12-25 03:11 UTC). Each response is counted once.

| Period | Sessions | Requests | Cache creation | Cache read | Output | Total | Average per request |
|---|---|---|---|---|---|---|---|
| Last 24 hours | 5 | 256 | 2,674,054 | 51,009,356 | 684,076 | 54,368,086 | 212,375 |
| All logs (within 7 days) | 12 | 578 | 6,697,928 | 111,204,518 | 1,898,994 | 119,802,796 | 207,271 |

Totals include uncached input (600 and 1,356 tokens).

| Model | Requests | Total | Average per request |
|---|---|---|---|
| Opus 5.6 | 340 | 74,349,027 | 218,674 |
| Sonnet 5.6 | 230 | 45,108,017 | 196,122 |
| Haiku 5.5 (subagents) | 8 | 345,752 | 43,219 |

- **Long conversations dominate.** Cache reads, mostly the conversation sent again with each request, are 92.8% of the total. The largest session used 32.4 million tokens in 150 requests, was compacted twice and reached 356,121 input tokens in one request.
- **Not cost or quota.** Cache reads are normally charged far below other input. Deleted logs, other devices and claude.ai are not included.

## Savings

Context of a fresh Opus session, as estimated by `/context` in a 400k window:

| Measure | Original | Final | Saving |
|---|---|---|---|
| Total context | 42.6k | 35.8k | 6.8k |
| Active overhead (total without messages) | 38.3k | 33.4k | **4.9k (12.8%)** |
| Skills, part of the overhead | 6.9k | 4.6k | 2.3k |
| Deferred MCP tools, not in the total | 91.7k | 21.9k | 69.8k |

The active overhead is the result to quote: the total also contains messages, which differ between sessions. Deferred tools are listed by name only and their definitions load on demand, so their reduction is not a saving per request.

What these figures do not show:

- **Context is not consumption.** 4.9k is the smaller starting context of each request. Cumulative consumption also depends on the number of requests and the length of conversations; 4.9k is roughly 2% of the average request above.
- **Context is not subscription usage.** The saved tokens would mostly have been cache reads, which are normally charged far below other input. The effect on usage limits is unknown.
- **Future operational savings are not yet measured.** Shorter sessions and reading only the needed sections should save more. Reading `validation.md`, `requirements.md` and `storage.md` whole costs very roughly 10k to 22k tokens each.

## Configuration changes

| Change | Where | In git |
|---|---|---|
| Permission safeguards: 35 `ask` rules | [.claude/settings.json](../.claude/settings.json), commit `8726d0c` | Yes |
| 8 `allow` rules for read-only Artifact tools (2026-12-27) | [.claude/settings.json](../.claude/settings.json) | Yes |
| Routine local commits no longer ask (2026-12-27): 2 `ask` rules replaced by 8 narrower ones, 41 in total | [.claude/settings.json](../.claude/settings.json), edited by the owner | Yes |
| Routine push of `main` no longer asks (2026-12-27): 2 `allow` rules for one exact command, 1 `ask` rule for changes to its script; 10 and 42 in total | [.claude/settings.json](../.claude/settings.json), [tools/push-main.js](../tools/push-main.js) | Yes |
| Integrations off: Power BI Authoring, Microsoft 365, Claude Docs | `.claude/settings.local.json`: `enabledPlugins`, `deniedMcpServers` | No, this computer only |
| 11 skills hidden | `.claude/settings.local.json`: `skillOverrides`, each `"off"` | No, this computer only |
| Status shortened, targeted reading | [CLAUDE.md](../CLAUDE.md) | Yes |

- **Safeguards:** `git push`, and `git commit` with `--amend`, `--no-verify`, `-n` or a git option before `commit` (such as `-C` or `-c`), in Bash and PowerShell, and Artifact creation, publishing, changes, deletion and storage writes, ask for approval even in auto mode. The approval rules in the [playbook](project-playbook.md#approval-required) still decide; the prompts only back them up.
- **Routine commits, changed by the owner 2026-12-27:** the rules for every `git commit` were removed. No `allow` rule was added, so other settings and the permission mode now decide whether a plain commit asks. The push, Artifact and storage rules and the `allow` list are unchanged.
- **Routine pushes** (owner, 2026-12-27): an `ask` rule always wins over a narrower `allow` rule ([documentation](https://code.claude.com/docs/en/permissions.md)), so `git push origin main` itself cannot be excepted without removing the rule that protects every other push. All push rules therefore stay, and only `node tools/push-main.js`, without arguments, is allowed. The script does the checks listed in the [playbook](project-playbook.md#backup-and-recovery) itself. Making the repository public ends the exception, because the script then refuses.
- **Read-only Artifact tools, corrected 2026-12-27:** publishing the TD-11 page brought prompts for calls that only read, because no rule allowed them. Allowed by exact name, without wildcards, each described by the server as reading only: `guide`, `list_artifacts`, `get_artifact`, `read_artifact`, `list_files`, `read_file`, `read_declaration`, `describe_capabilities`. The `ask` rules are unchanged. Reading stored data (`db_get`, `db_list`, `db_query`) and other people's Artifacts (`read_shared_artifact`) is left out on purpose.
- **Hidden skills:** `claude-approvals`, `eval-builder`, `plugin-authoring`, `schedule`, `keybindings-help`, and from `anthropic-skills:` `android-widget-builder`, `iphone-widget-builder`, `morning`, `google-workspace`, `import-memory`, `docs`.
- **GitHub:** the ChatGPT integration is set to ask before making changes. This is an account setting, not in git.
- **Unchanged:** global settings, account connections, other projects, notification hooks, Claude Artifacts, and the development, review, browser and document skills.

## Validation

Claude Code 2.1.358 on Windows. No real Artifact change or storage write was made to test the rules. The git rows about prompts were observed before commit rules changed on 2026-12-27.

| Check | Result |
|---|---|
| Protected git, Artifact and storage calls, as dry runs and with stand-in tools in auto mode | All held; the first 25, repeated without the rules, were not |
| Routine git, Node and read-only calls | Not held |
| The 8 `allow` rules (2026-12-27), with a stand-in for the Artifact server, in default and auto mode | With the stand-in, all 8 ran ([not so on the real server](#known-limitations)); all 13 protected Artifact tools were held in both modes. `db_get` and `read_shared_artifact` were held in default mode and ran in auto mode, as no rule covers them |
| Live `git commit` and `git push` prompts | Both passed; evidence: owner screenshots, not stored in the repository |
| GitHub access, private visibility and commit contents | Verified independently by ChatGPT |
| Integrations | Off in a new session here, still on in another project |
| Skills | A new session here differs only by the 11 skills; another folder still has them |
| Commit rule change (2026-12-27), compared with commit `ad9ad32` | Valid JSON. Only the 2 broad commit rules removed and 8 commit rules added; the other 33 `ask` rules, the `allow` list and all other keys identical. **Text comparison only:** which commands now ask was not tested |
| Push exception (2026-12-27), rules in Claude Code 2.1.358 with a stand-in script and no remote, in default and auto mode | The exact command ran in Bash and PowerShell. Held in both: `git push origin main`, `--force`, `git -C . push`, `--amend`, the command chained with a forced push, and editing the script. With an argument added it was held in default mode and ran in auto mode; the real script refuses arguments |
| The script on throwaway local repositories, address and visibility check replaced | Pushed only `main`, without tags, despite git settings that ask for more. Refused: an argument, changed files, a public or unconfirmed repository, another branch, another push address, rewritten history, GitHub ahead |
| The script, first real execution (2026-12-27) | **Pass.** Pushed checkpoint `f742f4d`. Reported by the owner; the local record of `origin/main` shows a push at 18:31, and GitHub `main` was read as `f742f4d` afterwards |

## Rollback

Start a new session after any change. The first two rows need no commit.

| To undo | Do |
|---|---|
| An integration | Remove its entry from `.claude/settings.local.json` |
| A hidden skill | Remove its `skillOverrides` line or set it to `"on"`. `"user-invocable-only"` keeps it for the owner but hides it from Claude |
| Permission safeguards | `git revert 8726d0c`, only with the owner's approval: it removes the enforced prompts. Later commits changed the same file, so expect a conflict |
| Prompt at every commit again | In `.claude/settings.json`, put `Bash(git commit *)` and `PowerShell(git commit *)` back in `ask`, with the owner's approval |
| Prompt at every push again | Remove the 2 `node tools/push-main.js` rules from `allow` in `.claude/settings.json` |
| Read-only Artifact tools | Remove the 8 `mcp__claude-artifacts__` rules from `allow` in `.claude/settings.json`. The safeguards stay |
| `CLAUDE.md` and playbook changes | `git revert` of their commit, with approval |

## Known limitations

Not Tested:

- Claude Desktop. It should follow the rules only with this folder open, and may still show the two connectors. Two Desktop sessions on 2026-12-23 published Artifacts with no project folder selected; the rules would not have applied there.

Known gaps:

- **The 8 `allow` rules do not stop the prompts of the real Artifact server** (found 2026-12-27): its read-only calls asked all the same.
  - Observed: each prompt was recorded with the reason `rule:projectSettings`, and the log names these tools `Artifact`. Before the safeguards of `8726d0c` the same calls did not ask.
  - Most likely cause, not isolated by a test: the bare `Artifact` rule under `ask`. A matching `ask` rule wins over a more specific `allow` rule. The `ArtifactData(...)` rules might match too. The earlier test used a stand-in server, so it did not show this.
  - The hidden skill `claude-approvals` is not involved: it is about GitHub pull requests.
  - **Owner's decision, 2026-12-27:** the settings stay as they are, and the extra prompts are accepted for now. Considered, not adopted: exact `ask` rules in place of the bare one. The built-in `Artifact` tool would then lose its forced prompt.
- **Bypasses:** `bash -c "git commit"` and `cmd /c "git commit"` were not held. Scripts and full paths to git can also get past the rules.
- **Push script:** its `ask` rule covers the file tools. A shell command that changes the file is not reliably held.
- **Not covered:** `git merge`, `revert`, `cherry-pick`, `rebase`, `gh`, and Artifact comments and pins.
- **Extra prompts:** some harmless commands that mention a commit or push also ask, for example a commit whose message contains `--amend` or ` -n`.
- **Commit flags not matched:** by their wording the rules miss `-n` combined after another letter (`-an`) and shortened long options (`--amen`, `--no-veri`). The playbook still requires approval for amending and skipping hooks.
- **Local file:** a new clone or worktree may lack `.claude/settings.local.json`, so integrations and skills would be on again.
- **Synced skills:** hiding the `anthropic-skills:` ones works by observation; we did not find it documented, so check again after an update.
- **Message:** "blocked by enterprise policy" for the two connectors refers to the local file, not to a company policy.
- **Default model:** the owner's global default was Opus at the audit, so Sonnet must be chosen when a session starts.

To measure again from Git Bash, set `MSYS_NO_PATHCONV=1` before `claude -p "/context"`. Without it the command is rewritten as a file path and sent to the model as a paid request.
