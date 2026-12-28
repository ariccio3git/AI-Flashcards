# Handoff: 17 — Public Beta Release Gates & Progress Dashboard

As of 2026-12-28, after the milestone "UX Refinements & Study Experience" was [closed](requirements.md#ux-refinements-and-study-experience-closed-2026-12-28). "17" is the number of the next session, not roadmap Step 1.7. A summary for whoever starts it; the linked documents decide. Replace or remove it when that milestone ends.

## First: the owner's decision on the beta (Q-65)

**Progress is not implemented before this is decided** (owner, 2026-12-28). A Claude-powered public beta for LinkedIn comes first (owner, 2026-12-27). AI generation, study guide upload, Progress and reliable online saving are [mandatory](roadmap.md#public-beta) for it. Still open in [Q-65](requirements.md#open-questions):

| Question | What is known |
|---|---|
| What evidence shows that online saving is reliable? | Online saving [passed for the owner](claude-app-validation.md#results) and [on test pages](validation.md#early-maintenance-validation-step-163). Not shown under failures. The app has no save status |
| Does the [production validation](roadmap.md#167-production-validation) (PV-01 to PV-16) apply to the beta? | [No item is closed](validation.md#required-production-validation) |
| Does accepted compaction? | Locked. Without it the [document limit](storage.md#measured-cost) is reached in months (R-04) |
| Does TD-11 (offline recovery)? | Failed on the iPhone, cause unresolved, work suspended. The save status, its recovery screens and UI-4 wait for it |

Also needed before anyone else gets a link, whatever is decided: link sharing and a duplicate (PV-06, its own approval), REL-01 (a second paid account, untested) and [REL-02](requirements.md#release-limitations) (owed before public release). What the [public release](roadmap.md#168-public-release) depends on is more than this.

## Then: the Progress dashboard (Step 1.6.6)

- **Scope:** [roadmap](roadmap.md#166-progress--learning-analytics). PRG-02 and PRG-05 to PRG-07 (accuracy, study history, dashboard, 7/30/90-day filters), [sample decks excluded](requirements.md#open-questions) (Q-14).
- **Design:** [design.md](design.md), pages and metric definitions, and the approved components. Data kept and its limits: [storage-analytics.md](storage-analytics.md), and compaction's retention rules (Q-43).
- **Open:** progress dated in the future (PRG-08, Q-56) is not built; TD-04 must be settled first. The history of a permanently deleted deck waits for permanent deletion, which is locked.
- **Today:** the Progress section is a placeholder, and the app starts only as a private development build (Q-53).
- **Validation:** the analytics part of PV-04.

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation, [application shell and My Decks](roadmap.md#application-shell-and-my-decks), [study screens](roadmap.md#study-screens), [Generate with study guides](roadmap.md#generate-and-study-guides), and the UX improvements UI-1 to UI-14 except UI-4.
- **Accepted by the owner** (2026-12-28): the UX refinements and the Generate and Study experience, [within the tested online scope](requirements.md#ux-refinements-and-study-experience-closed-2026-12-28).
- **In a [private Artifact](https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn)**, for the owner only: build `3ae6bc3e9044`, version `1798493546-f428`, capabilities `sample`, `db` and `user` ([package](../deploy/claude/README.md), [evidence](validation.md#private-update-of-the-final-refinements)). It is also the [rollback reference](../deploy/claude/README.md#rollback-reference).
- **Not Tested:** a tablet; sleep, a real clock change, offline study overnight with Restore (H4 to H6); screen readers; other accounts.
- **Not shown:** saving when something fails, offline work, measured card quality. The card count of one deck is unconfirmed. Automated tests use a simulated AI.
- **Shown on the real platform, on test pages only:** the storage adapter's basics; study on two devices; compaction; permanent deletion against restoration; three force-closes; a 10 MB library on the iPhone ([results](validation.md#early-maintenance-validation-step-163)).
- **Failed, unresolved:** offline answers were lost on the iPhone after a force-close with Restore declined ([TD-11](validation.md#offline-recovery-failure-on-the-iphone-td-11)); a force-close also lost all 5 copies online, and Restore brought back 4 ([interim results](validation.md#td-11-interim-results-2026-12-27)).

## What must still hold

- Until TD-11 is settled, treat unconfirmed work as possibly lost when the app closes. The app does not notice such a loss: do not say that offline work is safe or that a copy is kept. Nothing is called "saved".
- Compaction and permanent deletion stay locked. UI-4 stays deferred. TD-11 stays suspended.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval. A [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) of the private Artifact then runs without a second prompt.

## Later, not ordered [P]

- **Rest of 1.6.4:** Flag incorrect card, regenerating cards that are in a deck, wrong answers by AI for manual cards.
- **TD-11:** finish L5 when resumed (accept Restore, code `5554070-653`, then keep the report outside the Artifact; [manual plan](../feasibility/td11-harness/README.md#manual-plan-after-approval-to-publish)), then the owner's decision on what the app promises offline, then the save status, recovery screens and UI-4.
- Other technical work for Step 1.6.3: [TD-01 to TD-09](requirements.md#technical-dependencies).
- The [design choices](design.md#screens-and-behaviour-added-after-the-prototype) marked [P] were not decided one by one.
- Keep or remove the synthetic documents of Stage C and both maintenance runs. They are evidence for now.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
