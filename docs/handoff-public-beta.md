# Handoff: Public Beta

As of 2026-12-28, after Milestone 17 was [closed](requirements.md#approved-decisions-2026-12-28-milestone-17-closed). For the session that starts **18 — Reliable Online Saving & Recovery**; the linked documents decide. Replace or remove it when the beta is out.

## Decided (Q-65)

[Online-first public beta](requirements.md#approved-decisions-2026-12-28-public-beta-q-65) by January 8, 2027, subject to readiness: reliable online saving with status, Retry and Export; validated automatic compaction; risk-based validation; permanent deletion may stay locked; offline study and offline recovery deferred. **Decided, not implemented or validated.**

## 18 — Reliable Online Saving & Recovery

**Not begun. The owner's assignment sets the scope;** what follows is what the decisions so far point to.

**To achieve (Q-65):** reliable online saving, persistence and synchronization, an accurate save status, Retry and Export, and clear handling of interrupted saves. No misleading save confirmation and no silent data loss during supported online use. "Recovery" here does not include offline study or persistent offline recovery, which are deferred.

**Start from**

- **TD-11:** in the [interim results](validation.md#td-11-interim-results-2026-12-27), saves held back online were all lost at a force-close on the iPhone, silently. L5 is still pending. Cause unresolved.
- **The app has no save status, Retry or Export screen.** The workspace already offers them ([interface contract](storage.md#integration-contract-for-the-interface), [retries](storage.md#saving-and-failure)).
- **Held work:** the notice with four choices (Q-52, [design](design.md#screens-and-behaviour-added-after-the-prototype)) and its open defect TD-02 ([dependencies](requirements.md#technical-dependencies)).
- **UI-4:** the "Development version" notice goes only once an accurate status exists.

**Suggested order [P]:** what TD-11 means for online use, then the status with Retry and Export and the notice for held work, then checks on a desktop and an iPhone, with failures.

**After it [P]:** compaction, mandatory before the beta: TD-08, stage 6 of the [maintenance test](validation.md#private-maintenance-test), which needs the save status and several days, then the [activation gate](storage.md#activation-q-49). The beta target leaves little time for this.

## Waiting for the owner

1. The assignment for 18.
2. The [proposed release gates](roadmap.md#proposed-release-gates-p): which to accept as blockers, and each deferral by itself.
3. The [P] [choices on Progress](design.md#progress-page).

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15 except UI-4, random card order (STU-07), and the Progress dashboard. PRG-08 is not built.
- **Private Artifact** for the owner only: build `21aba68bab0d`, from commit `79a903a`, accepted by the owner and the [rollback reference](../deploy/claude/README.md#rollback-reference).
- **Accepted limit:** study history shows at most 90 days; older history stays stored.
- **Not Tested:** a tablet; sleep, a real clock change, offline study overnight with Restore (H4 to H6); screen readers; other accounts.
- **Not shown:** saving when something fails, offline work, measured card quality.
- **Before release:** the [final release checklist](roadmap.md#final-release-checklist). Test Artifacts stay until their evidence is preserved.

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Nothing is called "saved".
- Compaction and permanent deletion stay locked until their gates are passed. UI-4 stays deferred.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval. A [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) of the private Artifact then runs without a second prompt.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
