# Handoff: Public Beta

As of 2026-12-30: **the public beta is released, and 20 — Release Readiness is [closed](requirements.md#milestone-20-reopened-for-def-04-2026-12-29), with DEF-04 fixed.** The linked documents decide.

## Where we stand

- **Public beta:** <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz>, build `7cfc8510d390` from commit `6e7b6fe`, version `1798598875-a8a3` ([record](validation.md#the-beta-artifact)). All five [release checks](beta-acceptance.md#results) passed on the build before it, `42fc459039bc`, owner-reported, within their tested scope.
- **Existing copies:** the one that was checked, a Free account's duplicate, [did not receive the update](validation.md#existing-duplicate-after-the-update) and kept its deck and progress. Its data could be [read out by Claude in a chat](validation.md#legacy-export-from-an-existing-copy) (Pass, one small deck).
- **Deck import and export** (DCK-04), [approved](import-export.md) 2026-12-30: steps 1 to 4 are built and tested in simulation: the file format, [export and import in the workspace](import-export.md#step-2-as-built) ([results](validation.md#export-and-import-in-the-workspace-dck-04-step-2)), the [card conflict screen](import-export.md#card-conflicts-q-51) ([results](validation.md#card-conflicts-q-51-dck-04-step-3)) and the [export and import screens](import-export.md#step-4-as-built) ([results](validation.md#import-and-export-screens-dck-04-step-4)). Step 5: the [release candidate](validation.md#release-candidate-with-import-and-export-dck-04-step-5) `f1eec91bb066` and its rollback build are ready, and all 14 criteria are met in simulation, after a [correction](validation.md#correction-a-record-with-missing-parts) that independent QA asked for and [another one](validation.md#correction-a-deck-that-is-not-offered-covered-the-page) after the failed manual check E-03. The full test suite passed before the second one, the related tests after it. The released beta is unchanged.
- **Built:** scheduling engine, storage and synchronization with automatic compaction, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15, random card order (STU-07), the Progress dashboard, save status with Retry and Export.
- **Older private Artifact** (owner only, with the owner's decks): <https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn>, build `ab18ec7654b4` from commit `a941a51`, the [rollback reference](../deploy/claude/README.md#rollback-reference). Unchanged, compaction off.
- **Test Artifact** (owner only, disposable): <https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW>, with the documents behind the [report of stage 6](evidence/stage-6-run-1.md). Keep it until the owner approves its cleanup.

## Open

Nothing is assigned. Each needs its own assignment.

1. **Recommended next, needs the owner's approval:** put the corrected candidate into the [two private Artifacts](validation.md#the-candidate-in-two-private-artifacts), which still hold the build that failed E-03. Then the owner finishes the [manual checks](claude-app-validation.md#ninth-round-import-and-export-dck-04): E-01 and E-02 passed; the end of E-03, E-04 and the approval of the screens are left.
2. Then the update of the public beta, with its own approval ([order](../deploy/claude/README.md#release-candidate-with-import-and-export)). Once released, the sequence ends deferral D-g, and D-h for card conflicts. Until it ships, every new copy is one that cannot export its decks. [Open concerns](import-export.md#open-concerns).
3. The other [deferrals](beta-acceptance.md#deferrals), D-a to D-j.
4. The [checklist](roadmap.md#final-release-checklist): cleaning up test Artifacts, making the repository public (D-j).
5. The owner's [P] choices: [save status wording and placement](design.md#screens-and-behaviour-added-after-the-prototype), [confirming a file of unknown origin](storage.md#unsaved-work), [Progress](design.md#progress-page).
6. TD-11: the cause of the lost offline work on the iPhone is unresolved.

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Only confirmed work is called saved.
- **Permanent deletion stays locked,** also because it does not cover the import area. At any lost fact: stop and keep the data.
- The older private Artifact is not updated without the owner's approval: an update would switch compaction on for the decks in it.
- People now use the beta. A new version must read everything that earlier ones stored, and it reloads every open page.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
