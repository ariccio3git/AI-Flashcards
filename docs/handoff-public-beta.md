# Handoff: Public Beta

As of 2026-12-29, with **19 — Automatic Compaction & Validation** [closed](requirements.md#approved-decisions-2026-12-29-milestone-19-closed). The linked documents decide. Replace or remove it when the beta is out.

## Decided

[Online-first public beta](requirements.md#approved-decisions-2026-12-28-public-beta-q-65) by **January 8, 2027, subject to readiness**: reliable online saving (accepted), validated automatic compaction (evidence accepted, not activated), risk-based validation; permanent deletion may stay locked; offline study and offline recovery deferred.

## Next: 20 — Release Readiness

**Not begun.** It needs its own assignment. What is known to remain, from the [compaction readiness](roadmap.md#compaction-readiness), the [proposed gates](roadmap.md#proposed-release-gates-p) and [1.6.7](roadmap.md#167-production-validation); the order is a proposal [P]:

1. **Owner's decision on the release gates:** which block the beta, and each deferral by itself. This sets the size of everything below.
2. **The two Not Tested steps of stage 6:** the desktop's save status while [both devices compact, and while the first one compacts](validation.md#stage-6-run-1-on-the-platform). Not a pass. A full repeat is not required; how they are covered is open.
3. **Release build:** no development title, flag or notice (UI-4, Q-53); compaction and automatic upkeep switched on. This changes the lock for Claude and the package check, so the final results for compaction and the owner's [activation approval](storage.md#activation-q-49) come first, and the build is validated again.
4. **Final validation (1.6.7)** on that build, as far as the accepted gates ask: large, compacted library on the iPhone (PV-11), two devices with several saves in flight (PV-14), all screens on both devices (PV-07), real AI generation (PV-01, PV-02).
5. **Public access:** link access, signed-out study and duplication (PV-06, PV10-G1, R-05). Needs link sharing, with its own approval.
6. **Owner's decisions:** the sample decks (Q-55), REL-01 (second paid account), which plans and devices offer storage (R-12).
7. The [final release checklist](roadmap.md#final-release-checklist).

**Settled for compaction:** one run on the platform, 12 Pass, 2 Not Tested, 0 Fail, verdict Incomplete; accepted within its scope ([evidence](evidence/stage-6-run-1.md)). Extended-duration testing is deferred, not passed. Production maintenance is locked, and **permanent deletion stays locked**. At any lost fact: stop and keep the data.

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15 except UI-4, random card order (STU-07), the Progress dashboard, save status with Retry and Export. PRG-08 is not built.
- **Private Artifact** (owner only): <https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn>, build `ab18ec7654b4` from commit `a941a51`, the accepted [rollback reference](../deploy/claude/README.md#rollback-reference).
- **Test Artifact** (owner only, disposable): <https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW>, the stage 6 build `28b5a5c60cf9`, version `1798582712-7479`, with the data of run 1 and of R-06. The [report of run 1](evidence/stage-6-run-1.md) is in the repository; the documents behind it are only there. Keep it until the owner approves its cleanup.
- **Save status:** [accepted within limits](validation.md#save-status-checks-on-the-platform-milestone-18). **TD-11's cause is unresolved**; no guaranteed offline recovery.
- **Out of date in the app:** the development notice still calls the save status not validated. UI-4 waited for the save status; building it is a later, separate step.
- **Accepted limit:** study history shows at most 90 days; older history stays stored.
- **Before release:** the [final release checklist](roadmap.md#final-release-checklist).

## Waiting for the owner

1. The assignment for Milestone 20.
2. The [proposed release gates](roadmap.md#proposed-release-gates-p): which to accept as blockers, and each deferral by itself.
3. The [P] choices: [save status wording and placement](design.md#screens-and-behaviour-added-after-the-prototype), [confirming a file of unknown origin](storage.md#unsaved-work), [Progress](design.md#progress-page).

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Only confirmed work is called saved.
- Compaction and permanent deletion stay locked until their gates are passed.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval. A [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) of the private Artifact then runs without a second prompt.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
