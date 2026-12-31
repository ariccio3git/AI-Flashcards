# Handoff: 22 — Portfolio Launch

As of 2026-12-30: **the public beta is live with deck import and export, and 21 — Data Portability & Version Migration is [closed](requirements.md#milestone-21-closed-2026-12-30).** Milestone 22 has its [scope](requirements.md#approved-decisions-2026-12-30-milestone-22-scope); 22.2 and 22.3 are closed, 22.4 is accepted, 22.5 is closed, and 22.6 is prepared and approved. The linked documents decide. (The file keeps its name, because other documents link to it.)

## Where we stand

- **Public beta:** <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz>, build `f1eec91bb066` from commit `87d85f4`, version `1798672273-a044` ([record](validation.md#the-beta-artifact)). Final live check by the owner: Pass.
- **Rollback package:** `f303a9eafe46`, from the same commit ([how](../deploy/claude/README.md#release-with-import-and-export)). Never the beta before it. Not tried on the platform.
- **Existing copies:** the one that was checked, a Free account's duplicate, [did not receive the update](validation.md#existing-duplicate-after-the-update) and kept its deck and progress. Its data could be [read out by Claude in a chat](validation.md#legacy-export-from-an-existing-copy) (Pass, one small deck).
- **Deck import and export** (DCK-04), with the choice between conflicting cards: [released](beta-acceptance.md#update-with-import-and-export), closed within its validated scope. [How it works](import-export.md), [what was never tested](beta-acceptance.md#never-tested-on-the-real-platform).
- **Migration TEST A and B** (owner only, disposable): the [evidence of E-01 to E-04](validation.md#the-candidate-in-two-private-artifacts), same build as the beta. Keep them until the owner approves their cleanup.
- **Built:** scheduling engine, storage and synchronization with automatic compaction, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15, random card order (STU-07), the Progress dashboard, save status with Retry and Export.
- **Older private Artifact** (owner only, with the owner's decks): <https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn>, build `ab18ec7654b4` from commit `a941a51`, the [rollback reference](../deploy/claude/README.md#rollback-reference). Unchanged, compaction off.
- **Test Artifact** (owner only, disposable): <https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW>, with the documents behind the [report of stage 6](evidence/stage-6-run-1.md). Keep it until the owner approves its cleanup.

## Open

Nothing is assigned. Next in the plan: 22.7, test Artifact cleanup review. Everything else needs its own assignment.

1. **22 — Portfolio Launch,** target January 8, 2027. 22.2, security and privacy audit: **[Ready after remediation and completion of outstanding checks](validation.md#repository-security-and-privacy-audit-222)**, not cleared for public release. 22.3: [passed](validation.md#recruiter-experience-verification-223) for two kinds of visitor. 22.4: README rewritten, [other documents](roadmap.md#presentation-of-the-documents-p) corrected; ChatGPT accepted the README, subject to two minor corrections, now made. 22.5: four pictures and the approved video, with AI-generated music, [are in the README](validation.md#visual-demonstration-materials-225); pictures, diagram and video player passed on GitHub, signed in. Signed out, they are a [publication gate](roadmap.md#repository-publication-checklist). 22.6: the [LinkedIn project](beta-acceptance.md#linkedin-project) is prepared, not published. Prepared: [what can and can't be said](beta-acceptance.md#for-the-portfolio), the [announcement](beta-acceptance.md#for-the-announcement), and the [README](../README.md).
2. **Decisions it will need from the owner,** each its own approval:
   - Making the repository public (PLT-03, D-j). Before that: the [publication checklist](roadmap.md#repository-publication-checklist). The audit found no secrets or private data up to `916b210`; the tests from a fresh clone are still to be run.
   - The [licensing-only update](beta-acceptance.md#proposed-licensing-only-update-p) of the beta, before the launch: proposed only.
   - The [push rules for a public repository](workflow-optimization.md#proposed-push-transition-for-a-public-repository-p): every push needs approval. Proposed only.
   - Publishing the [LinkedIn project](beta-acceptance.md#linkedin-project): with the final launch approval (22.9), after the repository is public.
   - Cleaning up the test Artifacts ([checklist](roadmap.md#final-release-checklist)): list them, preserve evidence, then delete only what the owner names. The feasibility prototype is still public (22.7).
3. The other [deferrals](beta-acceptance.md#deferrals): D-a to D-f, the rest of D-h, D-i, D-j.
4. Open for later: [required production validation](validation.md#required-production-validation), where no PV item is closed as a whole; settling of finished imports; [open concerns](import-export.md#open-concerns) of import and export.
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
