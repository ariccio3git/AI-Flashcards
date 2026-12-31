# Workflow optimization

**Internal record** of how the AI tools were set up for this project. It is not needed to understand or use the application.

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
| Read-only Artifact calls no longer ask (2026-12-27): the broad `Artifact` rule replaced by 15 exact `ask` rules, 56 in total, and a hook | [.claude/settings.json](../.claude/settings.json), [ask-artifact.js](../.claude/hooks/ask-artifact.js) | Yes |
| Only approved Artifact tools pass the hook; changes to the settings file ask (2026-12-27): 1 more `ask` rule, 57 in total | [.claude/settings.json](../.claude/settings.json), [ask-artifact.js](../.claude/hooks/ask-artifact.js) | Yes |
| Reading guidance, the database count and routine updates of the private Artifact no longer ask (2026-12-28): 3 `ask` rules removed, 1 added, 55 in total, and the hook rewritten | [.claude/settings.json](../.claude/settings.json), [ask-artifact.js](../.claude/hooks/ask-artifact.js), `deploy/claude/artifact.json` (since removed) | Yes |
| Listing the stage 6 test evidence no longer asks (2026-12-29): the hook only, no rule changed | [ask-artifact.js](../.claude/hooks/ask-artifact.js) | Yes |
| **Exceptions for single Artifacts ended** (22.7, 2026-12-30): database count, stage 6 evidence and routine updates ask again; 2 `ask` rules for publishing added, 57 in total; `artifact.json` removed | [.claude/settings.json](../.claude/settings.json), [ask-artifact.js](../.claude/hooks/ask-artifact.js) | Yes |
| **Every push asks** (22.8.4, 2026-12-31 UTC): 2 `allow` rules removed, 8 left; 10 `ask` rules added, 67 in total; a second hook | [.claude/settings.json](../.claude/settings.json), [ask-push.js](../.claude/hooks/ask-push.js), [push-main.js](../tools/push-main.js), [push-check.js](../tools/push-check.js) | Yes |
| Integrations off: Power BI Authoring, Microsoft 365, Claude Docs | `.claude/settings.local.json`: `enabledPlugins`, `deniedMcpServers` | No, this computer only |
| 11 skills hidden | `.claude/settings.local.json`: `skillOverrides`, each `"off"` | No, this computer only |
| Status shortened, targeted reading | [CLAUDE.md](../CLAUDE.md) | Yes |

- **Safeguards:** `git push`, and `git commit` with `--amend`, `--no-verify`, `-n` or a git option before `commit` (such as `-C` or `-c`), in Bash and PowerShell, and Artifact creation, publishing, changes, deletion and storage writes, ask for approval even in auto mode (from 2026-12-28 to 2026-12-30 with one exception, the routine update below). The approval rules in the [playbook](project-playbook.md#approval-required) still decide; the prompts only back them up.
- **Routine commits, changed by the owner 2026-12-27:** the rules for every `git commit` were removed. No `allow` rule was added, so other settings and the permission mode now decide whether a plain commit asks. The push, Artifact and storage rules and the `allow` list are unchanged.
- **Routine pushes** (2026-12-27 to 2026-12-31): while the repository was private, `node tools/push-main.js` ran without a prompt. Ended with the [public push workflow](#push-workflow-of-the-public-repository).
- **Read-only Artifact tools, corrected 2026-12-27:** publishing the TD-11 page brought prompts for calls that only read, because no rule allowed them. Allowed by exact name, without wildcards, each described by the server as reading only: `guide`, `list_artifacts`, `get_artifact`, `read_artifact`, `list_files`, `read_file`, `read_declaration`, `describe_capabilities`. The `ask` rules are unchanged. Reading stored data (`db_get`, `db_list`, `db_query`) and other people's Artifacts (`read_shared_artifact`) is left out on purpose.
- **Broad `Artifact` rule removed, 2026-12-27** (owner): Claude Code also applies a rule or hook for `Artifact` to the tools of the Artifact server. We observed this; we did not find it documented. As `ask` wins over `allow`, the rule made every read ask. Exact rules now hold the changing tools, including comments and pins, which had none before.
- **Artifact hook** (owner, 2026-12-27, rewritten 2026-12-28, simplified 2026-12-30): decides every Artifact call. **Publishing, unknown and new tools ask**, and so does reading stored data, for every Artifact. Rules alone cannot do this: an `ask` rule wins over an `allow` rule and over a hook's approval, and the built-in tool publishes when its `action` is left out, which no rule can match. If the hook fails, the call is meant to be blocked (`onFailure`). To approve another reading tool, change both the hook and `allow`.
- **Why `guide` still asked** (found 2026-12-28): Claude Code 2.1.358 shows a server call to rules and hooks as its own tool, with the real call in `mcp_call`; we did not find this documented. `guide` and `describe_capabilities` arrive as `Artifact` `quickstart`, which an `ask` rule and the hook both held, and `db_usage` as `ArtifactData` `usage`. The hook judges the real call. This also closes a gap: a server tool outside the approved 8 that arrived as reading used to pass.
- **No prompt:** only the 8 approved reading tools. The hook itself approves `guide` and `describe_capabilities`, so `Artifact(action:quickstart)` must not be an `ask` rule: it would win over the hook.
- **Publishing** (owner, 2026-12-30): needs explicit approval every time, for every Artifact. It is held twice, by the hook and by the rules `Artifact(action:publish)` and `mcp__claude-artifacts__publish_files`. The approval itself is given in the conversation ([playbook](project-playbook.md#approval-required)); the prompt only backs it up. Changes to [build.js](../deploy/claude/build.js) still ask.
- **Ended exceptions** (2026-12-28 to 2026-12-30): `db_usage` and verified routine updates of the older private Artifact, and `db_list` of the stage 6 evidence in the test Artifact. Both Artifacts are [deleted](validation.md#artifact-cleanup-227). The code is in the history of the hook.
- **Prompts that settings do not remove** (from the [permission modes](https://code.claude.com/docs/en/permission-modes) and [Artifacts](https://code.claude.com/docs/en/artifacts) pages, 2026-12-28; not tested, and none is bypassed): plan mode (first publish), declaring runtime capabilities, a publicly shared Artifact, a scheduled task's first publish, a file Claude may not read, and tools that require user interaction. The server says that the user confirms each delete. Whether an update of a page that already has capabilities counts as declaring them is not documented.
- **Hidden skills:** `claude-approvals`, `eval-builder`, `plugin-authoring`, `schedule`, `keybindings-help`, and from `anthropic-skills:` `android-widget-builder`, `iphone-widget-builder`, `morning`, `google-workspace`, `import-memory`, `docs`.
- **GitHub:** the ChatGPT integration is set to ask before making changes. This is an account setting, not in git.
- **Unchanged:** global settings, account connections, other projects, notification hooks, Claude Artifacts, and the development, review, browser and document skills.

## Push workflow of the public repository

Built 2026-12-31 UTC (22.8.4), as [recommended](validation.md#final-security-verification-2282-2283) and assigned by the owner: **every push needs the owner's explicit approval.** The repository is public, so a push publishes at once and can't be taken back. No real push has been made with it yet.

**One way to push:** `node tools/push-main.js`, on its own, after the owner's approval in the conversation. Claude Code asks as well.

| Step | [push-main.js](../tools/push-main.js) stops unless |
|---|---|
| Local state | No arguments; branch `main`; clean tree; `origin` resolves to the project's address only, for reading and pushing |
| GitHub | Without signing in it answers 200 and describes `ariccio3git/AI-Flashcards`, public. Private, renamed or unclear stops |
| History | A fast-forward of GitHub's current `main` |
| Content | [push-check.js](../tools/push-check.js) finds nothing in the outgoing commits (below) |
| Push | Exactly the checked commit to `main`: never forced, no tags, no other branch, whatever git is configured to do |
| After it | GitHub `main`, `origin/main` and the pushed commit are the same |

**What the content check looks at:** every outgoing commit by itself, so something added and removed again is found. Only added lines count. A finding names commit, place and rule, never the value.

- Author and committer: GitHub `noreply` addresses only.
- Files that `.gitignore` excludes, and kinds that never belong here (`.env`, keys, certificates, local settings, logs, session records).
- In text, messages and file names: keys and tokens, credentials, email addresses, phone numbers, platform user ids, user folders, and the user and computer name of the computer that it runs on. In other files, such as pictures: keys, user folders and those names.
- **Made-up test data** passes if the value says so itself (`example`, `canary`, `dummy`, `placeholder`), uses a reserved example address, or a general folder name (`you`, `user`). There is no switch to skip the check: change the text, or the rule with the owner's approval.

`node tools/push-check.js` runs the check alone, to see the result before asking for approval. It cannot push.

**How Claude Code asks**

- The 2 `allow` rules for the script are gone. `ask` rules hold the script, `git push` in its plain forms, and `gh`.
- A second hook, [ask-push.js](../.claude/hooks/ask-push.js), looks at the whole command in Bash, PowerShell and Monitor, because rules compare only its beginning: `bash -c "git push"`, a full path to git, `git send-pack`, an alias, `Start-Process`, code on the command line. It never allows anything. If it fails, the command is meant to be blocked.
- Changes to both scripts, the hooks and the settings ask.

**Going back:** if the repository is made private again, the script refuses. The old one is in the history; restoring it needs the owner's approval.

**Optional, for the owner:** a GitHub ruleset for `main` that blocks force pushes and deletion. It would hold on every computer, which nothing here does.

## Validation

Claude Code 2.1.358 on Windows. No real Artifact change or storage write was made to test the rules. The git rows about prompts were observed before commit rules changed on 2026-12-27.

| Check | Result |
|---|---|
| Protected git, Artifact and storage calls, as dry runs and with stand-in tools in auto mode | All held; the first 25, repeated without the rules, were not |
| Routine git, Node and read-only calls | Not held |
| The 8 `allow` rules (2026-12-27), with a stand-in for the Artifact server, in default and auto mode | With the stand-in, all 8 ran (not so on the real server, until the broad rule was removed); all 13 protected Artifact tools were held in both modes. `db_get` and `read_shared_artifact` were held in default mode and ran in auto mode, as no rule covers them |
| Exact Artifact rules (2026-12-27), real server, auto mode | `guide`, `list_artifacts` and `get_artifact` ran without a prompt; the record names the project's rule. `delete_asset`, for an Artifact that does not exist, was held and declined by the owner before it ran |
| Hook (2026-12-27), built-in tool in a separate session without prompts, default mode | `list` ran. Publishing was refused with `action` and without it, for an Artifact that does not exist; the hook asked both times. In auto mode, a first version of the hook asked for `guide` by mistake: so its prompt does appear there |
| Hook, second version (2026-12-27): [6 local tests](../tests/ask-artifact.test.js) | Pass: the 8 approved tools get no decision; other server tools, invented ones and unreadable input ask; the matcher covers every Artifact tool and no other. Local only: not repeated inside Claude Code |
| Server calls as the hook receives them (2026-12-28), by a temporary log in the hook | As described above. `publish_files` was captured by having the hook deny it, so nothing was sent |
| Hook, third version (2026-12-28): [11 local tests](../tests/ask-artifact.test.js) | Pass: the approved calls, and every changed condition of an update asks, on a temporary repository |
| Hook in Claude Code, auto mode (2026-12-28) | `guide`, `db_usage` and `describe_capabilities` were accepted by the hook without a prompt; under the old hook `describe_capabilities` had needed the owner's approval minutes before. A routine update followed the same day, also [without a prompt](validation.md#private-update-of-the-refinements) |
| Stage 6 exception (2026-12-29): [12 local tests](../tests/ask-artifact.test.js), 1 new | Pass: the two kinds of collection run; other paths, Artifacts, tools, arguments and mismatched calls ask |
| The same in Claude Code 2.1.358, auto mode | The session record shows the hook's `allow` for a list of the run index, and for one of the evidence with `limit` and `as_file`. The first version asked for the latter, because paging arrives as `query`; found with a temporary note in the hook, since removed |
| Exceptions ended (22.7, 2026-12-30): [9 local tests](../tests/ask-artifact.test.js), in place of the 12 before | Pass: publishing asks for the public beta, another and a new Artifact, also when shaped like the former routine update; stored data asks for every Artifact; the 8 reading tools are unchanged. Local only: not repeated inside Claude Code |
| Public push workflow (22.8.4, 2026-12-31 UTC): [13 local tests](../tests/push-main.test.js) on throwaway repositories, GitHub simulated | Pass, see the [record](validation.md#public-push-workflow-2284). The new rules and the hook were not tried inside Claude Code |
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
| The push workflow of 22.8.4 | `git revert` of its commit, only with the owner's approval. The script before it refuses every push while the repository is public |
| Read-only Artifact tools | Put `"Artifact"` back in `ask` in `.claude/settings.json`: every Artifact call asks again. The other rules and the hook can stay |
| `guide` and `describe_capabilities` without a prompt | Put `Artifact(action:quickstart)` in `ask`: it wins over the hook |
| `CLAUDE.md` and playbook changes | `git revert` of their commit, with approval |

## Known limitations

Not Tested:

- Claude Desktop. It should follow the rules only with this folder open, and may still show the two connectors. Two Desktop sessions on 2026-12-23 published Artifacts with no project folder selected; the rules would not have applied there.

- Artifact safeguards: most exact rules one by one on the real server (only `delete_asset` was tried; its record does not name the rule), the new rules for comments, pins and `quickstart`, `ArtifactData` rules, the other five `allow` rules since the change, what happens when the hook fails, and the built-in tool in auto mode.

Known gaps:

- **Safeguard files:** the rules for `.claude/settings.json` and the hook cover the file tools. A shell command that changes them is not reliably held. This happened with `build.js` on 2026-12-29: Claude changed it by script in 19.1 and at first in 19.2, so the prompt was skipped. Safeguard files are to be changed with the file tools only. `.claude/settings.local.json` has no rule; it cannot undo an `ask` rule, but we did not check whether it can switch off hooks.
- **Hooks switched off:** the `ask` rules for publishing should still hold (not tested), but not a call of the built-in tool without `action`, which no rule can match; the permission mode would decide it. We did not test what switches hooks off.
- **Bypasses, commits:** `bash -c "git commit"` and `cmd /c "git commit"` were not held. Scripts and full paths to git can also get past the rules.
- **Bypasses, pushes:** the hook sees only the command itself. Not held: a script file that pushes, a command put together at run time, another program with access to the GitHub sign-in, a push from another folder or session, and pushes made outside Claude Code. GitHub's push protection and email setting still apply to those, the content check does not.
- **Push scripts:** their `ask` rules cover the file tools. A shell command that changes the file is not reliably held.
- **Not covered:** `git merge`, `revert`, `cherry-pick`, `rebase`.
- **Content check:** patterns can miss a secret of an unusual form, a name or address in plain words, and anything inside pictures, video or compressed files. The rules of `.gitignore` are those of the checkout, so a commit that removes a line there also changes the check; the fixed list of file kinds stays.
- **Extra prompts:** some harmless commands that mention a commit or push also ask, for example a commit whose message contains `--amend` or ` -n`.
- **Commit flags not matched:** by their wording the rules miss `-n` combined after another letter (`-an`) and shortened long options (`--amen`, `--no-veri`). The playbook still requires approval for amending and skipping hooks.
- **Local file:** a new clone or worktree may lack `.claude/settings.local.json`, so integrations and skills would be on again.
- **Synced skills:** hiding the `anthropic-skills:` ones works by observation; we did not find it documented, so check again after an update.
- **Message:** "blocked by enterprise policy" for the two connectors refers to the local file, not to a company policy.
- **Default model:** the owner's global default was Opus at the audit, so Sonnet must be chosen when a session starts.

To measure again from Git Bash, set `MSYS_NO_PATHCONV=1` before `claude -p "/context"`. Without it the command is rewritten as a file path and sent to the model as a paid request.
