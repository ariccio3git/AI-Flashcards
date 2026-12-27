# Handoff: from storage validation to the application

As of 2026-12-27. A summary for whoever starts the next phase of [Step 1.6.3](roadmap.md#163-core-application--artifact-integration); the linked documents decide. Replace or remove it when that phase ends.

## Where we stand

- **Built:** scheduling engine, storage and synchronization, platform foundation; since 2026-12-27 the [application shell, sample decks and My Decks](architecture.md#application-screens), which passed the [owner's acceptance test](validation.md#owners-local-acceptance-test), locally only. No study screens.
- **Shown on the real platform:** the adapter's basics; study on two devices; compaction; permanent deletion against restoration; three force-closes; a 10 MB library on the iPhone ([results](validation.md#early-maintenance-validation-step-163)).
- **Failed:** offline answers were lost on the iPhone after a force-close with Restore declined ([TD-11](validation.md#offline-recovery-failure-on-the-iphone-td-11)). Cause unresolved.
- **TD-11 diagnosis, [interim](validation.md#td-11-interim-results-2026-12-27):** on the iPhone a force-close lost all 5 copies even online, in the Claude app and in Safari; a reload kept them, and so did Windows. Restore brought back 4 of 5.
- **Not Tested:** sleep, a real clock change, offline study overnight with Restore (H4 to H6).
- **Locked:** compaction and permanent deletion. The passes unlock nothing.

## What the next phase must respect

- Until TD-11 is settled, treat unconfirmed work as possibly lost when the app closes. The app does not notice such a loss: do not say that offline work is safe or that a copy is kept.
- Every card change goes through the workspace. Build against its [interface contract](storage.md#integration-contract-for-the-interface).
- "Not confirmed" is the wording for unsaved work, not "not saved".
- Compaction is off, so every save stays a document. This is no problem for development, but it is [one for release](validation.md#risks) (R-04).

## Order

Approved by the product owner on 2026-12-24: TD-11 is diagnosed before the save status and recovery screens are built, and the shell, sample decks and My Decks may start meanwhile. The rest is proposed [P]. Each step needs its own assignment and approval.

1. **TD-11 diagnosis.** A small private test that records outside the browser whether copies are made, and what survives a reload, a force-close, and Restore accepted or declined. H6 fits here. No fix before the cause is known. **[Published privately](validation.md#td-11-diagnosis-prepared) on 2026-12-27; L1 to L4 and the L2 comparisons are [done](validation.md#td-11-interim-results-2026-12-27), L5 is pending.** Next: after at least 8 hours reopen the page on the iPhone, accept Restore, continue L5 with code `5554070-653`, then copy the report on the laptop and save it outside the Artifact ([manual plan](../feasibility/td11-harness/README.md#manual-plan-after-approval-to-publish)).
2. **Owner decision** on what the app promises about offline work, using that result.
3. **Application shell** with navigation, sample decks and My Decks. **Built on 2026-12-27** ([evidence](validation.md#application-shell-and-my-decks-step-163)), and passed the [owner's local acceptance test](validation.md#owners-local-acceptance-test) the same day, including all three sample decks. Q-55 still asks for the owner's acceptance of the sample content before public release. A private Artifact needs a Claude start file first, and its own approval.
4. **Study screens, then save status and recovery screens**, after 2.
5. **H4 and H5** with the next session on the devices.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies from here: start the next assignment in a new numbered session, with the model named in its prompt. Permission prompts and their gaps: [workflow-optimization.md](workflow-optimization.md#known-limitations). The audit changed no application code and closed no validation: TD-11 stays open and maintenance stays locked.

## Decisions for the owner

| Decision | Needed before |
|---|---|
| Keep or remove the synthetic documents of Stage C and both maintenance runs. They are evidence for now | Not urgent |

Other open technical work for this step: [TD-01 to TD-09](requirements.md#technical-dependencies).
