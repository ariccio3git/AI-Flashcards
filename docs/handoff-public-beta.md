# Handoff: Public Beta

As of 2026-12-29, after the QA corrections to assignment 19.2 (stage 6 test build); **18 — Reliable Online Saving & Recovery** is [closed](requirements.md#approved-decisions-2026-12-29-milestone-18-closed). The linked documents decide. Replace or remove it when the beta is out.

## Decided

[Online-first public beta](requirements.md#approved-decisions-2026-12-28-public-beta-q-65) by **January 8, 2027, subject to readiness**: reliable online saving (accepted), validated automatic compaction (next), risk-based validation; permanent deletion may stay locked; offline study and offline recovery deferred.

## Now: 19 — Automatic Compaction & Validation

Begun. Items 1 to 3 are built. QA found four faults in the stage 6 build; they are [corrected](validation.md#corrections-after-qa) and **wait for QA again**. Item 4 is next: it needs the owner's approval to publish, and its own assignment.

**Owner's terms** ([decision](requirements.md#approved-decisions-2026-12-29-milestone-18-closed), [earlier](requirements.md#approved-decisions-2026-12-28-compaction-validation-and-publication)): one accelerated, evidence-based session, **compaction only**; automated synthetic workloads, so that the owner does as little by hand as possible; extended-duration testing deferred (not passed); **permanent deletion stays locked**.

**To build and do, in order** ([compaction readiness](roadmap.md#compaction-readiness)):

1. **TD-08, built:** [a maintenance lock per platform](storage.md#activation-q-49), in its adapter, closed for compaction and permanent deletion ([tests](validation.md#maintenance-locks-per-platform-td-08)).
2. **Test setup, built:** the [stage 6 build](../deploy/claude/README.md#stage-6-build) runs the app on a disposable test area, with the `compaction` and `automatic` switches, never `purge`. The production build refuses all of it.
3. **Automated evidence, in simulation:** [passed](validation.md#stage-6-test-build), with comparisons before and after. Simulation is not platform evidence.
4. **[Stage 6](validation.md#private-maintenance-test) on the platform:** the [proposed sequence](claude-app-validation.md#eighth-round-automatic-compaction-stage-6), on the test Artifact, in one session: one press and one force-close on each device, then copying the report (PV-12).
5. **Then, each with its own approval:** final validation (1.6.7), the [activation approval](storage.md#activation-q-49) for Claude, and a release build with automatic compaction on, validated again (PV-11 included).

At any lost fact: stop and keep the data.

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15 except UI-4, random card order (STU-07), the Progress dashboard, save status with Retry and Export. PRG-08 is not built.
- **Private Artifact** (owner only): <https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn>, build `ab18ec7654b4` from commit `a941a51`, the accepted [rollback reference](../deploy/claude/README.md#rollback-reference).
- **Test Artifact** (owner only, disposable): <https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW>, build `dd69c67cc2f7`. Preserve it for compaction validation. It still runs the earlier test build and holds made-up data from R-06, which the stage 6 build does not touch.
- **Save status:** [accepted within limits](validation.md#save-status-checks-on-the-platform-milestone-18). **TD-11's cause is unresolved**; no guaranteed offline recovery.
- **Out of date in the app:** the development notice still calls the save status not validated. UI-4 waited for the save status; building it is a later, separate step.
- **Accepted limit:** study history shows at most 90 days; older history stays stored.
- **Before release:** the [final release checklist](roadmap.md#final-release-checklist).

## Waiting for the owner

1. QA of the corrections to 19.2, then approval to publish the stage 6 build to the test Artifact.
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
