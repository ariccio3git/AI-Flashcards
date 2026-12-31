# Handoff: 22 — Portfolio Launch

As of 2026-12-30: **the public beta is live with deck import and export, and 21 — Data Portability & Version Migration is [closed](requirements.md#milestone-21-closed-2026-12-30).** Milestone 22 has its [scope](requirements.md#approved-decisions-2026-12-30-milestone-22-scope); 22.2 and 22.3 are closed, 22.4 is accepted, 22.5 is closed, 22.6 is prepared and approved, 22.7 is closed, and so is 22.8.1, the [licensing-only update](beta-acceptance.md#proposed-licensing-only-update-p) of the beta. The linked documents decide. (The file keeps its name, because other documents link to it.)

## Where we stand

- **Public beta:** <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz>, build `fba60c8aa7b9` from commit `2e87e98`, version `1798685339-f5bf` ([record](validation.md#the-beta-artifact)), since 2026-12-31, 02:48 UTC. It is `f1eec91bb066` with the PDF.js notices added; the owner's live check: Pass.
- **Rollback package:** `f303a9eafe46`, from commit `87d85f4`, or `9332dc8bcf88`, the same with the notices, from `2e87e98` ([how](../deploy/claude/README.md#release-with-import-and-export)). Never the beta before it. Not tried on the platform.
- **Existing copies:** the one that was checked, a Free account's duplicate, [did not receive the update](validation.md#existing-duplicate-after-the-update) and kept its deck and progress. Its data could be [read out by Claude in a chat](validation.md#legacy-export-from-an-existing-copy) (Pass, one small deck).
- **Deck import and export** (DCK-04), with the choice between conflicting cards: [released](beta-acceptance.md#update-with-import-and-export), closed within its validated scope. [How it works](import-export.md), [what was never tested](beta-acceptance.md#never-tested-on-the-real-platform).
- **All other Artifacts of the project are [deleted](validation.md#artifact-cleanup-227)** (2026-12-30): ten test pages and the older private Artifact with the owner's decks. Their evidence is in a private archive outside the repository, with a second copy and accepted gaps. No test Artifact is left; a new one needs its own approval.
- **Built:** scheduling engine, storage and synchronization with automatic compaction, platform foundation, application shell and My Decks, study screens, Generate with study guides, UI-1 to UI-15, random card order (STU-07), the Progress dashboard, save status with Retry and Export.

## Open

Nothing is assigned. Next in the plan: the rest of 22.8, final launch readiness. Everything else needs its own assignment.

1. **22 — Portfolio Launch,** target January 8, 2027. 22.2, security and privacy audit: **[Ready after remediation and completion of outstanding checks](validation.md#repository-security-and-privacy-audit-222)**, not cleared for public release. 22.3: [passed](validation.md#recruiter-experience-verification-223) for two kinds of visitor. 22.4: README rewritten, [other documents](roadmap.md#presentation-of-the-documents-p) corrected; ChatGPT accepted the README, subject to two minor corrections, now made. 22.5: four pictures and the approved video, with AI-generated music, [are in the README](validation.md#visual-demonstration-materials-225); pictures, diagram and video player passed on GitHub, signed in. Signed out, they are a [publication gate](roadmap.md#repository-publication-checklist). 22.6: the [LinkedIn project](beta-acceptance.md#linkedin-project) is prepared, not published. Prepared: [what can and can't be said](beta-acceptance.md#for-the-portfolio), the [announcement](beta-acceptance.md#for-the-announcement), and the [README](../README.md).
2. **Decisions it will need from the owner,** each its own approval:
   - Making the repository public (PLT-03, D-j). Before that: the [publication checklist](roadmap.md#repository-publication-checklist). The audit found no secrets or private data up to `916b210`; the tests from a fresh clone are still to be run.
   - The [push rules for a public repository](workflow-optimization.md#proposed-push-transition-for-a-public-repository-p): every push needs approval. Proposed only.
   - Publishing the [LinkedIn project](beta-acceptance.md#linkedin-project): with the final launch approval (22.9), after the repository is public.
3. The other [deferrals](beta-acceptance.md#deferrals): D-a to D-f, the rest of D-h, D-i, D-j.
4. Open for later: [required production validation](validation.md#required-production-validation), where no PV item is closed as a whole; settling of finished imports; [open concerns](import-export.md#open-concerns) of import and export.
5. The owner's [P] choices: [save status wording and placement](design.md#screens-and-behaviour-added-after-the-prototype), [confirming a file of unknown origin](storage.md#unsaved-work), [Progress](design.md#progress-page).
6. TD-11: the cause of the lost offline work on the iPhone is unresolved. The diagnosis page is deleted; L5 was never completed.

## What must still hold

- Treat unconfirmed work as possibly lost when the app closes. Do not say that offline work is safe or that a copy is kept. Only confirmed work is called saved.
- **Permanent deletion stays locked,** also because it does not cover the import area. At any lost fact: stop and keep the data.
- The public beta is the only Artifact, and people's decks depend on it: never delete, unpublish or unshare it. Every new version needs the owner's explicit approval, and Claude Code asks each time.
- People now use the beta. A new version must read everything that earlier ones stored, and it reloads every open page.
- Every card change goes through the workspace ([interface contract](storage.md#integration-contract-for-the-interface)).
- Topics and documents are untrusted ([rules](architecture.md#application-screens)). Requests to the AI only when the user asks, never in a loop.
- Every step needs its own assignment, and publishing its own approval.

## How to work

The [AI-assisted workflow](project-playbook.md#ai-assisted-workflow) applies: a new numbered session, with the model named in its prompt. Known gaps of the permission prompts: [workflow-optimization.md](workflow-optimization.md#known-limitations).
