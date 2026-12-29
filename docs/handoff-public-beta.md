# Handoff: Public Beta

As of 2026-12-28, after **18 — Reliable Online Saving & Recovery** was implemented; the linked documents decide. Replace or remove it when the beta is out.

## Decided (Q-65)

[Online-first public beta](requirements.md#approved-decisions-2026-12-28-public-beta-q-65) by January 8, 2027, subject to readiness: reliable online saving with status, Retry and Export; validated automatic compaction; risk-based validation; permanent deletion may stay locked; offline study and offline recovery deferred.

## 18 — Reliable Online Saving & Recovery

- **Built; the findings of the first independent QA are [corrected](validation.md#qa-corrections-to-cfd5768):** [save status, Retry, Export and recovery](storage.md#save-status-on-screen), the Q-52 notice and TD-02. [Automated evidence](validation.md#save-status-retry-and-export-milestone-18), simulation only.
- **TD-11:** [what it means online](validation.md#td-11-within-online-use-2026-12-28). Work unconfirmed at a close can still be lost; the app now says so. Still open.
- **Not published.** The private Artifact holds the earlier build.

## Next

1. QA of the corrections.
2. The owner approves the new build and the added `downloads` [capability](../deploy/claude/README.md#capabilities), and a separate Artifact for the [test build](../deploy/claude/README.md#test-build); then the [seventh manual round](claude-app-validation.md#seventh-round-save-status-retry-and-export).
3. [Compaction readiness](roadmap.md#compaction-readiness): mandatory before the beta, several days long, no spare day to January 8. Each step needs its own assignment.

## Waiting for the owner

1. Publishing approval: the new build with the new capability, and the test build.
2. The [proposed release gates](roadmap.md#proposed-release-gates-p): which to accept as blockers, and each deferral by itself.
3. The two [compaction decisions](roadmap.md#compaction-readiness) (item 4).
4. The [P] choices: [save status wording and placement](design.md#screens-and-behaviour-added-after-the-prototype), [confirming a file of unknown origin](storage.md#unsaved-work), [Progress](design.md#progress-page).

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15 except UI-4, random card order (STU-07), the Progress dashboard, and the save status. PRG-08 is not built.
- **Private Artifact** for the owner only: build `21aba68bab0d`, from commit `79a903a`, accepted by the owner and the [rollback reference](../deploy/claude/README.md#rollback-reference). Stored data keeps its shape, so going back to it stays possible; going back has not been tried.
- **Accepted limit:** study history shows at most 90 days; older history stays stored.
- **Not Tested:** a tablet; sleep, a real clock change, offline study overnight with Restore (H4 to H6); screen readers; other accounts.
- **Not shown:** saving when something fails on a real platform, a real export file, offline work, measured card quality.
- **Before release:** the [final release checklist](roadmap.md#final-release-checklist). Test Artifacts stay until their evidence is preserved.

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Only confirmed work is called saved.
- Compaction and permanent deletion stay locked until their gates are passed. UI-4 stays deferred until the save status is validated.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval. A [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) of the private Artifact then runs without a second prompt.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
