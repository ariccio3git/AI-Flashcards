# Public beta: acceptance plan

**Accepted by the owner on 2026-12-29**, decisions 1 to 5 and all deferrals ([record](requirements.md#approved-decisions-2026-12-29-public-beta-release)). Replaces the [proposed release gates](roadmap.md#proposed-release-gates-p). Feature development is frozen. **[Results](#results): all five checks Pass. The owner [approved the release](requirements.md#approved-decisions-2026-12-29-milestone-20-closed) the same day.**

## Release candidate

- The application with UI-4 and the final sample decks ([evidence](validation.md#release-candidate-ui-4-and-activation-rehearsal)). Title "AI Flashcards", footer "Beta" and the build id, no development notice.
- Automatic compaction is on, permanent deletion locked.
- **A [new Artifact](https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz),** first build `42fc459039bc`, public since the owner shared it (decision 6, 2026-12-29). The private one, with the owner's decks, was neither shared nor updated, and was [deleted on 2026-12-30](validation.md#artifact-cleanup-227). So the owner's data is not compacted, and there is none of it in the Artifact that strangers duplicate.

## Decisions for the owner

| # | Decision | Recommended |
|---|---|---|
| 1 | The checks below are the only ones that block the beta, and each deferral D-a to D-j is accepted | Yes |
| 2 | Automatic compaction for Claude, new Artifact only: open the lock for compaction and switch it on. Permanent deletion stays locked | Yes. Copies may never receive an update, so a copy made without compaction could stay without it, and [the document limit comes in months of heavy use](storage.md#measured-cost) |
| 3 | Publish the result as a new Artifact, **private**, with the [same four capabilities](../deploy/claude/README.md#capabilities), and let Claude read its document count | Yes |
| 4 | The sample decks (Q-55): [45 cards](../src/core/samples.js) | Yes, after a look. Two cards changed on 2026-12-29 |
| 5 | REL-01, Q-26: publish without a test on a second paid account | Yes, named as untested |
| 6 | Sharing the link, after checks 1 to 3. Claude cannot change sharing; the owner does it | Decide then |

## Checks

In this order. The first Fail stops the release. Made-up or harmless content only.

| # | Who and where | Do | Pass if | Covers |
|---|---|---|---|---|
| 1 | Owner, desktop | Open the new Artifact. Generate **30** cards from a topic, create the deck, study all 30 in Classic, open Progress | Build id right, no development notice. 30 cards, or the shortfall is stated. "All changes saved" at the end. Progress shows 30 cards reviewed | PV-01, PV-02, PV-04, PV-15, UI-4 |
| 2 | Owner, desktop, with Claude | Claude reads the document count. Reload the page and keep it open and in view for 3 minutes. Claude reads the count again. Reload once more | The count falls by 20 or more. Deck, mastery, due cards and Progress are as before. The save status never shows a failure | PV-16 |
| 3 | Owner, iPhone and desktop | Open it on the iPhone. Study the same deck on both at once, about 10 cards each. When both say saved, force-close the iPhone app and open it again | Both devices show the same deck and progress, nothing is missing | PV-07, PV-08, PV-14, PV-13 online |
| 4 | Owner shares the link. Private browser window, signed out | Study a few sample cards. Open Generate | The samples work. The app says that nothing is kept and how to make a copy | PV-06, PLT-08 |
| 5 | The Free account, signed in, on the link and then in its own copy | Open the link. Select **Duplicate** and open the copy. Generate 5 cards from a PDF, create the deck, study, reload | On the link: the sample decks as a visitor, none of the owner's decks. In the copy: it starts empty, then the deck and progress are still there after the reload | PV-06, PV10-G1, R-05, R-12, GEN-04 |

If the link shows a signed-in stranger an ordinary empty workspace instead of the visitor page, that is a Fail: [outside visitors can never save](validation.md#release-candidate-ui-4-and-activation-rehearsal). Stop sharing; the app then needs a check of who may write.

### Results

Build `42fc459039bc`, 2026-12-29. **Owner-reported**, except the document counts, which Claude read from the platform.

| # | Result | Observed |
|---|---|---|
| 1 | **Pass** | Desktop. 30 cards generated and studied, all changes saved, Progress: 1 session, 30 cards reviewed |
| 2 | **Pass** | Desktop. **35 → 3 documents** (36,440 → 18,007 bytes) within the 3 minutes after a reload, by itself. No save failure seen, all noted figures the same afterwards |
| 3 | **Pass** | Both devices in one session, 10 cards each at the same time; all 20 ratings there after a force-close on the iPhone. Both: 2 sessions, 50 cards reviewed, 78% recall, 0 mastered. 5 cards due on the desktop; the iPhone's due count was not reported |
| 4 | **Pass** | Signed out, on the shared link: the sample decks can be studied |
| 5 | **Pass** | Free account. On the link: only the sample decks. "Duplicate" is in the upper right corner. The copy started without the owner's data. 10 of 10 requested cards from a PDF, all studied and still there after a reload |

**Separation of accounts:** on the link and in its copy, the Free account saw none of the owner's data. That is what was tested; attempts to reach another account's data on purpose were not.

**Found, not blocking (owner): [DEF-04](validation.md#open-defects-of-the-public-beta),** fixed afterwards in build `7cfc8510d390`. These checks were not repeated on it.

This is the final validation of compaction that the [activation](storage.md#activation-q-49) asked for: one account, one deck, one evening. It is not a test over several days or of a large library (D-b).

## Compaction: what activation needed

1. Decisions 1 and 2, given. They accept the [two Not Tested steps of stage 6](validation.md#stage-6-run-1-on-the-platform) (D-a) and a large library on the iPhone (D-b) without a further run.
2. The change itself: `compaction: true` in [artifact-adapter.js](../src/storage/artifact-adapter.js), `maintenance: { compaction: true, automatic: true }` where [app.js](../src/ui/app.js) opens the workspace, and the package check and lock tests adjusted to exactly that. Done and [tested](../tests/activation.test.js) on 2026-12-29.
3. Checks 1 to 3 on that build, before anyone else can open it.

Nothing else. Stage 6 is not repeated.

## Evidence that is reused

| For | Evidence |
|---|---|
| Compaction loses nothing: automatic, both devices at once, closed partway | [Stage 6, run 1](validation.md#stage-6-run-1-on-the-platform), [stages 1 to 5](validation.md#early-maintenance-validation-step-163). Since then only screens and sample cards changed |
| Saving, save status, Retry, Export, short interruptions | [R-01 to R-06](claude-app-validation.md#seventh-round-results) |
| Generation from topic, notes, PDF, Word and text on both devices | [V-02 to V-05](claude-app-validation.md#results). The code that asks Claude and reads files is unchanged |
| Progress, card order, layout | [P-01 to P-06](claude-app-validation.md#fifth-round-progress-dashboard), [S-01 to S-05](claude-app-validation.md#sixth-round-card-order-and-mastery-explanations) |
| Signed-out samples; a Free account's copy generates and saves | [V06, V17, V18](validation.md#manual-acceptance-user-reported), with the prototype: repeated in checks 4 and 5 |

## Deferrals

None of these is a pass.

| ID | Deferred | What it means for users |
|---|---|---|
| D-a | The desktop's save status in the two Not Tested steps of stage 6 | Low: judged Pass there on the iPhone and in the desktop's other steps, and never seen wrong |
| D-b | A large, compacted library in the app on the iPhone (PV-11) | None at first: every copy starts empty. Passed on the test page (A7) |
| D-c | A full store, rate limits, withdrawn access and other platform errors on the real platform (PV-03, PV-10 G2 to G6) | Only simulated. The app then says that saving failed and offers Export |
| D-d | Offline study and recovery, the cause of TD-11 (PV-13) | Already decided. Unconfirmed work can be lost when the app closes, and the save status says so |
| D-e | Measured card quality (PV-01, PV-02) | Wrong cards are possible. The review step says so |
| D-f | Full accessibility audit, screen readers, tablets, other browsers (PV-07), REL-02 | Some users may meet barriers |
| D-g | ~~Deck import and export (DCK-04, PV-05)~~ **Closed 2026-12-30** with the [update](#update-with-import-and-export), within its [tested scope](#never-tested-on-the-real-platform) | Decks can be moved, with their progress. Copies made before the update have no export |
| D-h | PRG-08, Flag incorrect card (Q-54), reset of unreadable progress. ~~Choosing between conflicting cards (Q-51)~~: **closed 2026-12-30** with the update, tested by hand with one card that was edited differently | Rare cases have no screen of their own; nothing is deleted |
| D-i | Permanent deletion | Already decided. Deleted decks stay restorable and keep taking up space |
| D-j | Making the repository public (PLT-03): public since 2026-12-31 UTC, with [checks still open](roadmap.md#repository-publication-checklist). ~~Cleaning up the test Artifacts~~: [done 2026-12-30](validation.md#artifact-cleanup-227) | None; soon after the launch |

## Update with import and export

The final release checklist for the first update of the public beta that brings deck import and export (DCK-04). **Published and accepted by the owner on 2026-12-30** ([evidence](validation.md#the-beta-artifact)).

| | Build | From |
|---|---|---|
| **Live** until the [licensing-only update](#proposed-licensing-only-update-p) | `f1eec91bb066` | commit `87d85f4`, version `1798672273-a044` |
| Rollback package | `f303a9eafe46` | the same commit: the live build with new imports switched off. Never used |
| Live before | `7cfc8510d390` | version `1798598875-a8a3`. **Not to go back to** |

**Done**

- [x] Design approved, all steps built ([record](requirements.md#approved-decisions-2026-12-30-deck-import-and-export-dck-04))
- [x] All 14 acceptance criteria met in simulation ([table](validation.md#acceptance-criteria))
- [x] Full `npm test` at `1281f79`: 0 failed. The two source files changed since then are covered by the [related suites](validation.md#correction-a-deck-that-is-not-offered-covered-the-page), 112 tests, 0 failed
- [x] Both defects found by QA and by hand corrected, each with a regression test
- [x] Manual checks E-01 to E-04 passed, E-03 on its [retest](claude-app-validation.md#ninth-round-import-and-export-dck-04); screens approved (E-05)
- [x] An update kept the stored data: 17 of 17 documents identical in the two test Artifacts
- [x] Permanent deletion locked, settling not built, no new capability

**Publication**

- [x] **The owner approved the update of the public beta, and with it the limitations below**
- [x] Both packages built again, with the ids of this table
- [x] State noted before, then the candidate put there as a new version, on the expected base version
- [x] Files, capabilities, sharing, documents and all other Artifacts compared: [no unexpected difference](validation.md#the-beta-artifact)
- [x] **Final live check by the owner: Pass,** all five checks, no open concerns
- [x] [Announcement](#for-the-announcement) adjusted, release recorded, deferral D-g closed, and D-h for card conflicts

**If something goes wrong:** publish the rollback package, never the old beta `7cfc8510d390`, which would hide imported decks. Needs the owner's approval as well. Copies made meanwhile keep the version they have.

### Never tested on the real platform

None of these is a pass. All but the last three were tested in simulation.

| Scenario | If it goes wrong |
|---|---|
| An import that is interrupted, stopped, or loses its connection | It stays hidden and is announced; the same file finishes it |
| Storage full or nearly full; the size limits | An import is refused before it writes; the limits are not measured on a phone |
| A partial export, damaged or changed files, an unreadable deck | Refused, or named before a file is made. Never tried in the iPhone's browser |
| Imports on several devices at once; compaction with imported decks present | Rests on an [undocumented property](storage.md#unverified-platform-dependencies) of the storage |
| Going back to the rollback package | Between two real packages in simulation only |
| A deck restored after "deleted here"; a deck arriving as deleted; many decks in one file | By hand only one deck of 10 cards was moved |
| A large library: time, memory, a page held up while a file is checked | Longer waits, at worst a file that can't be imported on a phone |
| Import and export on a Free account or in a duplicate; on a second paid account (REL-01) | Unknown. The older export of a Free account could be read (E-01) |
| Screen readers, tablets, other browsers | Barriers are possible (D-f) |
| Moving decks to ChatGPT (PLT-11) | Not offered yet |

### Accepted limitations

All are accepted by the owner. **Before the update:** [deferrals](#deferrals) D-a to D-f, D-i and D-j; storage limits across devices as best effort; the limits for very long histories; decks with answers to missing cards are refused; a card may start again after a conflict ([concerns](import-export.md#open-concerns) 9, 10, 13 and 14).

**With the approval of the update, 2026-12-30:**

- The full `npm test` was not repeated on exactly this build, only the related suites (above).
- Existing copies [did not receive an earlier update](validation.md#existing-duplicate-after-the-update), so they will probably not get import and export. Their decks can only come over by the rescue route: Claude reads them out in a chat. It worked once, on a Free account, and is not promised.
- A file from an older copy has no checksum, so a changed card text can't be noticed. The user compares before importing.
- An update of a deck by import can't be undone. The app says so and offers to export the deck first.
- Finished imports stay in their own area and are not cleaned up, and space of abandoned ones is not freed (concerns 1 and 2).
- An export holds what is stored. Work on another device that was not saved yet is missing, and can't be noticed.
- Offline work is not safe (TD-11).

## Proposed licensing-only update [P]

Proposed 2026-12-30 (22.2), to be done before the portfolio launch. **State (22.8.1): published 2026-12-31, 02:48 UTC, with the owner's approval, as version `1798685339-f5bf` ([record](validation.md#the-beta-artifact)). All steps are done; the owner's live check: Pass. Closed.** The text below is the proposal as approved. The package before it held the PDF.js license but not the [notices for the code inside PDF.js](validation.md#third-party-code-in-pdfjs).

**Change:** one entry more in `PDF_READER` of [build.js](../deploy/claude/build.js), and nothing else:

```js
"vendor/pdfjs/THIRD-PARTY-NOTICES.txt": "vendor/pdfjs/THIRD-PARTY-NOTICES.txt"
```

**Checked in 22.8.1,** from the working files, against the SHA-256 of all 46 live files (version `1798672273-a044`). Same ids as in the first try in a scratch copy:

| | Before | This update |
|---|---|---|
| Build | `f1eec91bb066`, 46 files | `fba60c8aa7b9`, 47 files |
| Files that differ | | The notices (new) and `start.js` (only the build id) |
| Capabilities, locks, removed files | | Unchanged, unchanged, none |
| Rollback package | `f303a9eafe46` | `9332dc8bcf88` |
| Package tests | | [deploy-claude](../tests/deploy-claude.test.js) 15 of 15, [rollback-package](../tests/rollback-package.test.js) 3 of 3 |

Any change of the notices or the app changes these ids.

**Steps,** after the owner's approval of the change and, separately, of the publication:

1. ~~Change `build.js` with the file tools, run the two package tests~~ (done), commit, push.
2. Build from the committed code. Compare with the live package: only the two files above may differ.
3. Publish only these two files to the beta Artifact, on the expected base version.
4. Check: the SHA-256 of every file, capabilities, public sharing, other Artifacts unchanged.
5. The owner opens the beta once: it loads and shows the new build id. No other functional tests, because no application code changes.

**Effects:** every open page of the beta reloads. Existing copies may not receive the update. **Going back:** the build before it, `f1eec91bb066`, which has the same application code.

## For the announcement

- To make and keep your own cards you need a Claude account and your own copy (Duplicate). Generating uses your own plan.
- It is a beta: work online, and wait for "All changes saved" before closing.
- A copy may not receive later versions. Decks can be exported to a file and imported into a newer copy, with their progress. Copies made before 2026-12-30, 23:11 UTC have no export; Claude may be able to read their decks out in a chat, which is not promised.
- Claude's help page does not list the Free plan or phone apps for saving in Artifacts. Mention them only as far as checks 3 and 5 show.

### For the portfolio

What the evidence supports, for the owner's own texts. Every claim should keep the scope given here.

| Can be said | Evidence |
|---|---|
| A public beta on Claude: cards from a topic, notes or a study guide, three study modes, spaced repetition, progress, use on several devices | [Release checks](#results), [manual tests](claude-app-validation.md#results) |
| Decks move between copies with their progress and history, and nothing is replaced silently | [Checks E-01 to E-05](claude-app-validation.md#ninth-round-import-and-export-dck-04): one deck of 10 cards |
| Two devices can study at the same time without losing answers, online | Check 3 |
| 823 automated tests at the last full run, 809 passed, 14 skipped, none failed; most on a simulated platform | [Release candidate](validation.md#correction-a-record-with-missing-parts) |
| A failed manual check stopped the release; the defect was reproduced, fixed and tested again | [Correction](validation.md#correction-a-deck-that-is-not-offered-covered-the-page) |

| Not to be said | Why |
|---|---|
| "Works offline", "your work is always safe" | [TD-11](validation.md#offline-recovery-failure-on-the-iphone-td-11) is unresolved |
| "Production-ready", "validated for everyone", "scales to large libraries" | [Open validation](validation.md#required-production-validation), and the [scenarios never tested](#never-tested-on-the-real-platform) |
| "Works in ChatGPT", or that decks move there | Planned; only a private feasibility test |
| "Accessible" without a limit | No full audit, no screen reader (D-f) |
| Measured quality of the generated cards | Not measured (D-e) |
| Decks of older copies can always be moved | One rescue, on one account |

Use made-up decks in pictures, and no account names. The approved pictures and video are [checked and in the README](validation.md#visual-demonstration-materials-225). The repository is public since 2026-12-31 UTC, so links to it work for others.

### LinkedIn project

**Approved by the owner on 2026-12-30 (22.6). Not published:** it goes online only after the owner's final launch approval (22.9), and after the repository is public, because the text and a link point to it.

- **Where:** LinkedIn Projects. The Featured section is not used. A separate launch post is optional and not needed for the launch.
- **Name:** AI Flashcards — AI-Powered Learning Application
- **Skills** (proposed): Data Architecture, Data Modeling, Business Analysis, Software Quality Assurance, Artificial Intelligence (AI)

**Description:**

> I led the end-to-end development of AI Flashcards, an AI-powered learning application that transforms topics, notes and study documents into interactive flashcards, with spaced repetition and progress analytics.
>
> The project demonstrates my ability to translate business requirements into a working solution, combining:
>
> - Data architecture and modeling
> - Analytics and performance metrics
> - Data synchronization, integrity and validation
> - AI integration and platform-independent architecture
> - Requirements management and quality assurance
>
> I directed the product vision, architectural decisions, development milestones and acceptance testing through an AI-assisted engineering workflow using ChatGPT and Claude Code.
>
> AI Flashcards is available as a public beta, with interactive sample decks accessible without an account. The project repository includes architectural documentation, source code, testing evidence and a video demonstration.

**Media:**

| Item | Source |
|---|---|
| Demonstration video | [MP4](video/ai-flashcards-portfolio-demo.mp4). If LinkedIn Projects does not take an MP4, link to the video in the public GitHub README instead |
| Live beta | <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz> |
| GitHub repository | <https://github.com/ariccio3git/AI-Flashcards>, once public |
| Progress dashboard | [Picture](images/progress-dashboard.png) |

Not tried: which media LinkedIn Projects accepts. The music in the video is AI-generated and must not be presented as made by a human ([terms](validation.md#visual-demonstration-materials-225)).
