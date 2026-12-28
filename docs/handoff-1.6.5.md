# Handoff: application development

As of 2026-12-27, after the preparation of the private Claude integration. A summary for whoever starts the next phase; the linked documents decide. Replace or remove it when that phase ends.

## Priority

A Claude-powered public beta for LinkedIn comes first (owner, 2026-12-27). AI generation, study guide upload, Progress and reliable online saving are mandatory for it. What it still lacks: [roadmap](roadmap.md#public-beta). Which release gates apply is open (Q-65).

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, [application shell and My Decks](roadmap.md#application-shell-and-my-decks) (accepted by the owner locally), [study screens](roadmap.md#study-screens) (provisionally accepted; not every manual test was done), and [Generate with study guides](roadmap.md#generate-and-study-guides) ([evidence](validation.md#generate-and-study-guides-steps-164-and-165)). **The owner has not accepted Generate.**
- **Prepared, not published:** the [Claude package](../deploy/claude/README.md), build `a5eaffd90f1a`, with the capabilities `sample`, `db` and `user` ([evidence](validation.md#claude-package-private-development-build)).
- **Simulated only:** every AI reply so far. No real Claude has written a card for this application, and no application screen has run in a real Artifact or on a phone. Reading PDF, DOCX and TXT files is real, but was only run on this computer.
- **Shown on the real platform, on test pages:** the storage adapter's basics; study on two devices; compaction; permanent deletion against restoration; three force-closes; a 10 MB library on the iPhone ([results](validation.md#early-maintenance-validation-step-163)).
- **Failed:** offline answers were lost on the iPhone after a force-close with Restore declined ([TD-11](validation.md#offline-recovery-failure-on-the-iphone-td-11)). Cause unresolved. [Interim diagnosis](validation.md#td-11-interim-results-2026-12-27): a force-close lost all 5 copies even online; Restore brought back 4 of 5. L5 is pending: offline recovery work is suspended.
- **Not Tested:** sleep, a real clock change, offline study overnight with Restore (H4 to H6).
- **Locked:** compaction and permanent deletion. The passes unlock nothing.

## What the next phase must respect

- Until TD-11 is settled, treat unconfirmed work as possibly lost when the app closes. The app does not notice such a loss: do not say that offline work is safe or that a copy is kept. Nothing is called "saved".
- Every card change goes through the workspace. Build against its [interface contract](storage.md#integration-contract-for-the-interface).
- Topics and documents are untrusted: [rules](architecture.md#application-screens). Requests to the AI only when the user asks, never in a loop.
- Compaction is off, so every save stays a document. This is no problem for development, but it is [one for release](validation.md#risks) (R-04).

## Order

[P] Proposed; each step needs its own assignment and approval.

1. **Private Artifact:** the owner's approval, then the [publishing steps](../deploy/claude/README.md#publishing-needs-the-owners-approval).
2. **[Manual validation](claude-app-validation.md)** on desktop and iPhone: real generation, upload, online saving, usability, and the design decisions on Generate. This replaces a separate local acceptance test, and decides whether upload, a mandatory feature, works.
3. **Owner decision on the beta** (Q-65): which release gates apply, and what shows that online saving is reliable.
4. **Progress** (1.6.6), mandatory for the beta.
5. **Rest of 1.6.4:** Flag incorrect card, regenerating cards that are in a deck, wrong answers by AI for manual cards.
6. **TD-11:** finish L5 when resumed (accept Restore, code `5554070-653`, then keep the report outside the Artifact; [manual plan](../feasibility/td11-harness/README.md#manual-plan-after-approval-to-publish)), then the owner's decision on what the app promises offline, then the save status and recovery screens.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: start the next assignment in a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).

## Decisions for the owner

| Decision | Needed before |
|---|---|
| Accept Generate, and the [design choices](design.md#screens-and-behaviour-added-after-the-prototype) marked [P] | The beta |
| Publish the private Artifact | Step 1 above |
| Keep or remove the synthetic documents of Stage C and both maintenance runs. They are evidence for now | Not urgent |

Other open technical work for Step 1.6.3: [TD-01 to TD-09](requirements.md#technical-dependencies).
