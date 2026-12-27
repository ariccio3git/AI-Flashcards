# Handoff: application development

As of 2026-12-27, after the study screens. A summary for whoever starts the next phase of [Step 1.6.3](roadmap.md#163-core-application--artifact-integration); the linked documents decide. Replace or remove it when that phase ends.

## Priority

A Claude-powered public beta for LinkedIn comes first (owner, 2026-12-27). What it still lacks: [roadmap](roadmap.md#public-beta). Its scope and release gates are open (Q-65).

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, [application shell and My Decks](roadmap.md#application-shell-and-my-decks) (passed the [owner's acceptance test](validation.md#owners-local-acceptance-test)), and since 2026-12-27 the [study screens](roadmap.md#study-screens) ([evidence](validation.md#study-screens-step-163)). All local; **the owner has not accepted the study screens**.
- **Shown on the real platform:** the adapter's basics; study on two devices; compaction; permanent deletion against restoration; three force-closes; a 10 MB library on the iPhone ([results](validation.md#early-maintenance-validation-step-163)). No application screen has run there.
- **Failed:** offline answers were lost on the iPhone after a force-close with Restore declined ([TD-11](validation.md#offline-recovery-failure-on-the-iphone-td-11)). Cause unresolved.
- **TD-11 diagnosis, [interim](validation.md#td-11-interim-results-2026-12-27):** on the iPhone a force-close lost all 5 copies even online, in the Claude app and in Safari; a reload kept them, and so did Windows. Restore brought back 4 of 5. L5 is pending: offline recovery work is suspended.
- **Not Tested:** sleep, a real clock change, offline study overnight with Restore (H4 to H6).
- **Locked:** compaction and permanent deletion. The passes unlock nothing.

## What the next phase must respect

- Until TD-11 is settled, treat unconfirmed work as possibly lost when the app closes. The app does not notice such a loss: do not say that offline work is safe or that a copy is kept.
- Every card change goes through the workspace. Build against its [interface contract](storage.md#integration-contract-for-the-interface).
- "Not confirmed" is the wording for unsaved work, not "not saved".
- Compaction is off, so every save stays a document. This is no problem for development, but it is [one for release](validation.md#risks) (R-04).

## Order

[P] Proposed; each step needs its own assignment and approval. The study screens came before the TD-11 decision, as [approved](requirements.md#approved-decisions-2026-12-27-release-priority-and-study-screens).

1. **Owner's acceptance test** of the study screens, locally.
2. **Owner decision on the beta** (Q-65): its features, and which release gates apply.
3. **Private Artifact** of the application: a Claude start file, then checks on a laptop and the iPhone (Q-55 still asks for the owner's acceptance of the sample content before public release).
4. **AI generation** ([1.6.4](roadmap.md#164-ai-flashcard-generation)).
5. **TD-11:** finish L5 when resumed (accept Restore, code `5554070-653`, then keep the report outside the Artifact; [manual plan](../feasibility/td11-harness/README.md#manual-plan-after-approval-to-publish)), then the owner's decision on what the app promises offline, then the save status and recovery screens.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies from here: start the next assignment in a new numbered session, with the model named in its prompt. Permission prompts and their gaps: [workflow-optimization.md](workflow-optimization.md#known-limitations). The audit changed no application code and closed no validation: TD-11 stays open and maintenance stays locked.

## Decisions for the owner

| Decision | Needed before |
|---|---|
| Keep or remove the synthetic documents of Stage C and both maintenance runs. They are evidence for now | Not urgent |

Other open technical work for this step: [TD-01 to TD-09](requirements.md#technical-dependencies).
