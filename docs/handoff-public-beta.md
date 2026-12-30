# Handoff: Public Beta

As of 2026-12-29, with **19 — Automatic Compaction & Validation** [closed](requirements.md#approved-decisions-2026-12-29-milestone-19-closed). The linked documents decide. Replace or remove it when the beta is out.

## Decided

[Online-first public beta](requirements.md#approved-decisions-2026-12-28-public-beta-q-65) by **January 8, 2027, subject to readiness**: reliable online saving (accepted), validated automatic compaction (evidence accepted, not activated), risk-based validation; permanent deletion may stay locked; offline study and offline recovery deferred.

## Now: 20 — Release Readiness

Release candidate prepared on 2026-12-29: UI-4, sample decks, activation rehearsal ([evidence](validation.md#release-candidate-ui-4-and-activation-rehearsal)). The owner accepted the [acceptance plan](beta-acceptance.md) and approved [automatic compaction for Claude](validation.md#activation-of-automatic-compaction). Checks 1 to 3 [passed](beta-acceptance.md#results); the owner approved sharing for checks 4 and 5. **What remains:** checks 4 and 5.

**Settled for compaction:** one run on the platform, 12 Pass, 2 Not Tested, 0 Fail, verdict Incomplete; accepted within its scope ([evidence](evidence/stage-6-run-1.md)). Extended-duration testing is deferred, not passed. Compaction is on for Claude; **permanent deletion stays locked**. At any lost fact: stop and keep the data.

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15, random card order (STU-07), the Progress dashboard, save status with Retry and Export. PRG-08 is not built.
- **Beta Artifact** (owner only so far): <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz>, build `42fc459039bc` from commit `d312ef7`, compaction on ([evidence](validation.md#the-beta-artifact)).
- **Older private Artifact** (owner only, with the owner's decks, not to be updated without approval): <https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn>, build `ab18ec7654b4` from commit `a941a51`, the accepted [rollback reference](../deploy/claude/README.md#rollback-reference).
- **Test Artifact** (owner only, disposable): <https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW>, the stage 6 build `28b5a5c60cf9`, version `1798582712-7479`, with the data of run 1 and of R-06. The [report of run 1](evidence/stage-6-run-1.md) is in the repository; the documents behind it are only there. Keep it until the owner approves its cleanup.
- **Save status:** [accepted within limits](validation.md#save-status-checks-on-the-platform-milestone-18). **TD-11's cause is unresolved**; no guaranteed offline recovery.
- **Accepted limit:** study history shows at most 90 days; older history stays stored.
- **Before release:** the [final release checklist](roadmap.md#final-release-checklist).

## Waiting for the owner

1. Sharing the link, then [checks 4 and 5](beta-acceptance.md#checks).
2. Not needed for the beta, the [P] choices: [save status wording and placement](design.md#screens-and-behaviour-added-after-the-prototype), [confirming a file of unknown origin](storage.md#unsaved-work), [Progress](design.md#progress-page).

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Only confirmed work is called saved.
- Permanent deletion stays locked. The older private Artifact is not updated without the owner's approval: an update would switch compaction on for the decks in it.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval. A [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) of the private Artifact then runs without a second prompt.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
