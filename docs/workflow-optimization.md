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
| Reading guidance, the database count and routine updates of the private Artifact no longer ask (2026-12-28): 3 `ask` rules removed, 1 added, 55 in total, and the hook rewritten | [.claude/settings.json](../.claude/settings.json), [ask-artifact.js](../.claude/hooks/ask-artifact.js), [artifact.json](../deploy/claude/artifact.json) | Yes |
| Listing the stage 6 test evidence no longer asks (2026-12-29): the hook only, no rule changed | [ask-artifact.js](../.claude/hooks/ask-artifact.js) | Yes |
| Integrations off: Power BI Authoring, Microsoft 365, Claude Docs | `.claude/settings.local.json`: `enabledPlugins`, `deniedMcpServers` | No, this computer only |
| 11 skills hidden | `.claude/settings.local.json`: `skillOverrides`, each `"off"` | No, this computer only |
| Status shortened, targeted reading | [CLAUDE.md](../CLAUDE.md) | Yes |

- **Safeguards:** `git push`, and `git commit` with `--amend`, `--no-verify`, `-n` or a git option before `commit` (such as `-C` or `-c`), in Bash and PowerShell, and Artifact creation, publishing, changes, deletion and storage writes, ask for approval even in auto mode (since 2026-12-28 with one exception, the routine update below). The approval rules in the [playbook](project-playbook.md#approval-required) still decide; the prompts only back them up.
- **Routine commits, changed by the owner 2026-12-27:** the rules for every `git commit` were removed. No `allow` rule was added, so other settings and the permission mode now decide whether a plain commit asks. The push, Artifact and storage rules and the `allow` list are unchanged.
- **Routine pushes** (owner, 2026-12-27): an `ask` rule always wins over a narrower `allow` rule ([documentation](https://code.claude.com/docs/en/permissions.md)), so `git push origin main` itself cannot be excepted without removing the rule that protects every other push. All push rules therefore stay, and only `node tools/push-main.js`, without arguments, is allowed. The script does the checks listed in the [playbook](project-playbook.md#backup-and-recovery) itself. Making the repository public ends the exception, because the script then refuses.
- **Read-only Artifact tools, corrected 2026-12-27:** publishing the TD-11 page brought prompts for calls that only read, because no rule allowed them. Allowed by exact name, without wildcards, each described by the server as reading only: `guide`, `list_artifacts`, `get_artifact`, `read_artifact`, `list_files`, `read_file`, `read_declaration`, `describe_capabilities`. The `ask` rules are unchanged. Reading stored data (`db_get`, `db_list`, `db_query`) and other people's Artifacts (`read_shared_artifact`) is left out on purpose.
- **Broad `Artifact` rule removed, 2026-12-27** (owner): Claude Code also applies a rule or hook for `Artifact` to the tools of the Artifact server. We observed this; we did not find it documented. As `ask` wins over `allow`, the rule made every read ask. Exact rules now hold the changing tools, including comments and pins, which had none before.
- **Artifact hook** (owner, 2026-12-27, rewritten 2026-12-28): decides every Artifact call. **Unknown and new tools ask**, and so does reading stored data, except the stage 6 evidence below. Rules alone cannot do this: an `ask` rule wins over an `allow` rule and over a hook's approval, and the built-in tool publishes when its `action` is left out, which no rule can match. If the hook fails, the call is meant to be blocked (`onFailure`). To approve another reading tool, change both the hook and `allow`.
- **Why `guide` still asked** (found 2026-12-28): Claude Code 2.1.358 shows a server call to rules and hooks as its own tool, with the real call in `mcp_call`; we did not find this documented. `guide` and `describe_capabilities` arrive as `Artifact` `quickstart`, which an `ask` rule and the hook both held, and `db_usage` as `ArtifactData` `usage`. The hook now judges the real call. This also closes a gap: a server tool outside the approved 8 that arrived as reading used to pass.
- **No prompt** (owner, 2026-12-28): the 8 approved reading tools; `db_usage` for the AI Flashcards Artifact; and a [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) of it. The rules `Artifact(action:publish)`, `Artifact(action:quickstart)` and `mcp__claude-artifacts__publish_files` had to go, as they would win over the hook. **Publishing is now held by the hook alone.** The hook runs [build.js](../deploy/claude/build.js) to verify the files, so changes to that file ask.
- **Stage 6 evidence** (owner, 2026-12-29): `db_list` runs without a prompt only in the [disposable test Artifact](../deploy/claude/README.md#stage-6-build), and there only for the index of runs (`s6-runs/app/runs`) and the evidence of a run (`s6-<n>-evidence/app/evidence`), with nothing but paging and `as_file`. Everything else asks as before: the app's data, the originals and other tests in that Artifact, every other Artifact, `asLevel`, `db_get`, `db_query`, `db_whoami`, `db_usage` there, and every change. The user id in the path is matched by its form, not its value, to keep it out of the repository. Remove the exception when the test Artifact is cleaned up.
- **What the update check does not show:** that the owner approved this update (the [playbook](project-playbook.md#approval-required) still requires it), or that the tests passed. Private visibility rests on the server refusing an update of a shared Artifact without `shared_live`, as the tool describes; not observed.
- **Prompts that settings do not remove** (from the [permission modes](https://code.claude.com/docs/en/permission-modes) and [Artifacts](https://code.claude.com/docs/en/artifacts) pages, 2026-12-28; not tested, and none is bypassed): plan mode (first publish), declaring runtime capabilities, a publicly shared Artifact, a scheduled task's first publish, a file Claude may not read, and tools that require user interaction. The server says that the user confirms each delete. Whether an update of a page that already has capabilities counts as declaring them is not documented.
- **Hidden skills:** `claude-approvals`, `eval-builder`, `plugin-authoring`, `schedule`, `keybindings-help`, and from `anthropic-skills:` `android-widget-builder`, `iphone-widget-builder`, `morning`, `google-workspace`, `import-memory`, `docs`.
- **GitHub:** the ChatGPT integration is set to ask before making changes. This is an account setting, not in git.
- **Unchanged:** global settings, account connections, other projects, notification hooks, Claude Artifacts, and the development, review, browser and document skills.

## Proposed push transition for a public repository [P]

Proposed 2026-12-30 (22.2). **Nothing of this is implemented or approved.** Until the owner decides, [push-main.js](../tools/push-main.js), the permission rules and the approvals stay as they are.

**Why:** the script pushes only if GitHub answers 404 to a visitor, that is, while the repository is private. Once it is public, the script stops at every push. That is intended: each push then publishes at once, and the prompt-free push was approved for a private backup.

**Recommendation (QA and Claude, 2026-12-30): choice A.** Prompt-free pushes end when the repository becomes public; from then on every push needs the owner's approval.

| Choice | Prompt | For and against |
|---|---|---|
| **A, recommended** | Every push asks | The owner sees each publication. Remove the 2 `allow` rules for the script, and add `ask` rules for it, because without a rule the permission mode would decide |
| B | None, as today | Less interruption, but commits become public unseen. Rests on the script's checks alone |

**Script, for both choices.** Kept: no arguments, `main` only, clean tree, exact `origin`, fast-forward only, no tags, never forced, check after the push. Changed:

- The visibility check expects a public repository: answer 200, the exact name `ariccio3git/AI-Flashcards`, and `private: false`. Anything else stops the push. The script accepts one state, never both.
- New, on the commits about to be pushed: every author and committer address is a GitHub `noreply` address (GitHub's own `noreply@github.com` included).
- New, on the same commits: no file that `.gitignore` excludes, and no text that looks like a key, token, private key or user folder. This backs up GitHub's push protection and does not replace it.

**Order**

1. Finish the [publication checklist](roadmap.md#repository-publication-checklist); last push with the present script.
2. With the owner's approval, the repository is made public. The present script now refuses, so nothing can be pushed by routine.
3. With the owner's approval, change the script and `.claude/settings.json` with the file tools, so that their prompts appear. Test on throwaway local repositories as [before](#validation), with the new refusals.
4. Update the text that says the repository is private or describes the push: the [playbook](project-playbook.md#backup-and-recovery), [CLAUDE.md](../CLAUDE.md), [requirements](requirements.md), [beta-acceptance](beta-acceptance.md#for-the-portfolio) and this document.
5. Commit, and push with the new script after the owner's approval.

**Going back:** if the repository is made private again, the new script refuses. Restoring the old one needs the owner's approval.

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
| Read-only Artifact tools | Put `"Artifact"` back in `ask` in `.claude/settings.json`: every Artifact call asks again. The other rules and the hook can stay |
| Publishing and `guide` without a prompt | Put `Artifact(action:publish)`, `mcp__claude-artifacts__publish_files` and `Artifact(action:quickstart)` back in `ask`: they win over the hook. For `db_usage`, revert the hook's commit |
| Stage 6 evidence without a prompt | Revert the hook's commit, or remove its `db_list` line: `db_list` then asks again |
| `CLAUDE.md` and playbook changes | `git revert` of their commit, with approval |

## Known limitations

Not Tested:

- Claude Desktop. It should follow the rules only with this folder open, and may still show the two connectors. Two Desktop sessions on 2026-12-23 published Artifacts with no project folder selected; the rules would not have applied there.

- Artifact safeguards: most exact rules one by one on the real server (only `delete_asset` was tried; its record does not name the rule), the new rules for comments, pins and `quickstart`, `ArtifactData` rules, the other five `allow` rules since the change, what happens when the hook fails, and the built-in tool in auto mode.

Known gaps:

- **Safeguard files:** the rules for `.claude/settings.json` and the hook cover the file tools. A shell command that changes them is not reliably held. This happened with `build.js` on 2026-12-29: Claude changed it by script in 19.1 and at first in 19.2, so the prompt was skipped. Safeguard files are to be changed with the file tools only. `.claude/settings.local.json` has no rule; it cannot undo an `ask` rule, but we did not check whether it can switch off hooks.
- **Hooks switched off:** publishing would then be left to the permission mode, in auto mode to its classifier. We did not test what switches them off. A change of how Claude Code sends server calls should make the exceptions ask again.
- **Bypasses:** `bash -c "git commit"` and `cmd /c "git commit"` were not held. Scripts and full paths to git can also get past the rules.
- **Push script:** its `ask` rule covers the file tools. A shell command that changes the file is not reliably held.
- **Not covered:** `git merge`, `revert`, `cherry-pick`, `rebase`, `gh`.
- **Extra prompts:** some harmless commands that mention a commit or push also ask, for example a commit whose message contains `--amend` or ` -n`.
- **Commit flags not matched:** by their wording the rules miss `-n` combined after another letter (`-an`) and shortened long options (`--amen`, `--no-veri`). The playbook still requires approval for amending and skipping hooks.
- **Local file:** a new clone or worktree may lack `.claude/settings.local.json`, so integrations and skills would be on again.
- **Synced skills:** hiding the `anthropic-skills:` ones works by observation; we did not find it documented, so check again after an update.
- **Message:** "blocked by enterprise policy" for the two connectors refers to the local file, not to a company policy.
- **Default model:** the owner's global default was Opus at the audit, so Sonnet must be chosen when a session starts.

To measure again from Git Bash, set `MSYS_NO_PATHCONV=1` before `claude -p "/context"`. Without it the command is rewritten as a file path and sent to the model as a paid request.
