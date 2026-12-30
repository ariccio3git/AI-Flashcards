# Handoff: Public Beta

As of 2026-12-29: **the public beta is released, and 20 — Release Readiness is [reopened solely for DEF-04](requirements.md#milestone-20-reopened-for-def-04-2026-12-29).** The fix is live; the owner's visual check closes it. The linked documents decide.

## Where we stand

- **Public beta:** <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz>, build `7cfc8510d390` from commit `6e7b6fe`, version `1798598875-a8a3` ([record](validation.md#the-beta-artifact)). All five [release checks](beta-acceptance.md#results) passed on the build before it, `42fc459039bc`, owner-reported, within their tested scope.
- **Built:** scheduling engine, storage and synchronization with automatic compaction, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15, random card order (STU-07), the Progress dashboard, save status with Retry and Export.
- **Older private Artifact** (owner only, with the owner's decks): <https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn>, build `ab18ec7654b4` from commit `a941a51`, the [rollback reference](../deploy/claude/README.md#rollback-reference). Unchanged, compaction off.
- **Test Artifact** (owner only, disposable): <https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW>, with the documents behind the [report of stage 6](evidence/stage-6-run-1.md). Keep it until the owner approves its cleanup.

## Open

Only item 1 is assigned. Each other item needs its own assignment.

1. [DEF-04](validation.md#open-defects-of-the-public-beta): fixed; the owner's visual check of build `7cfc8510d390` is outstanding.
2. The [deferrals](beta-acceptance.md#deferrals) D-a to D-j. For users the most noticeable is D-g: decks cannot be moved to a newer copy.
3. The [checklist](roadmap.md#final-release-checklist): cleaning up test Artifacts, making the repository public (D-j).
4. The owner's [P] choices: [save status wording and placement](design.md#screens-and-behaviour-added-after-the-prototype), [confirming a file of unknown origin](storage.md#unsaved-work), [Progress](design.md#progress-page).
5. TD-11: the cause of the lost offline work on the iPhone is unresolved.

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Only confirmed work is called saved.
- **Permanent deletion stays locked.** At any lost fact: stop and keep the data.
- The older private Artifact is not updated without the owner's approval: an update would switch compaction on for the decks in it.
- People now use the beta. A new version must read everything that earlier ones stored, and it reloads every open page.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
