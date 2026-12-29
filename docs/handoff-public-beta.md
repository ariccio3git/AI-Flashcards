# Handoff: Public Beta

As of 2026-12-28, after the random card order and the mastery explanations were added. A summary for whoever starts the next session; the linked documents decide. Replace or remove it when the beta is out.

## Decided (Q-65)

[Online-first public beta](requirements.md#approved-decisions-2026-12-28-public-beta-q-65) by January 8, 2027, subject to readiness: reliable online saving with status, Retry and Export; validated automatic compaction; risk-based validation; permanent deletion may stay locked; offline study and offline recovery deferred. **Decided, not implemented or validated.**

## Waiting for the owner

1. Independent QA review and the [checks for STU-07 and UI-15](claude-app-validation.md#sixth-round-card-order-and-mastery-explanations) (S-01 to S-05), then acceptance, which closes the milestone. The Progress checks P-01 to P-06 [passed](claude-app-validation.md#fifth-round-progress-dashboard).
2. The [proposed release gates](roadmap.md#proposed-release-gates-p): which to accept as blockers, and each deferral by itself.
3. Whether PRG-05 needs study history [older than 90 days](validation.md#progress-dashboard-step-166), and the [P] [choices on Progress](design.md#progress-page).

## Proposed next [P]

1. TD-11 as far as online use needs: in the [interim results](validation.md#td-11-interim-results-2026-12-27), saves held back online were all lost at a force-close on the iPhone, silently. L5 is still pending.
2. The save status with Retry and Export and the notice for held work (Q-52).
3. Compaction: TD-08, then stage 6 of the [maintenance test](validation.md#private-maintenance-test), which needs the save status and several days, then the [activation gate](storage.md#activation-q-49).

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15 except UI-4, random card order (STU-07), and the [Progress dashboard](validation.md#progress-dashboard-step-166).
- **Private Artifact** for the owner only: build `0b0a0c560470`, from commit `65aa13d`, not yet tried by anyone ([package](../deploy/claude/README.md)). Rollback reference: build `3ae6bc3e9044`.
- **Not Tested:** a tablet; sleep, a real clock change, offline study overnight with Restore (H4 to H6); screen readers; other accounts.
- **Not shown:** saving when something fails, offline work, measured card quality.

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Nothing is called "saved".
- Compaction and permanent deletion stay locked until their gates are passed. UI-4 stays deferred.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval. A [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) of the private Artifact then runs without a second prompt.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
