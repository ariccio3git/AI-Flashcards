# Public beta: acceptance plan

**Accepted by the owner on 2026-12-29**, decisions 1 to 5 and all deferrals ([record](requirements.md#approved-decisions-2026-12-29-public-beta-release)). Replaces the [proposed release gates](roadmap.md#proposed-release-gates-p). Feature development is frozen. **[Results](#results): all five checks Pass. The owner [approved the release](requirements.md#approved-decisions-2026-12-29-milestone-20-closed) the same day.**

## Release candidate

- The application with UI-4 and the final sample decks ([evidence](validation.md#release-candidate-ui-4-and-activation-rehearsal)). Title "AI Flashcards", footer "Beta" and the build id, no development notice.
- Automatic compaction is on, permanent deletion locked.
- **A [new Artifact](https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz),** first build `42fc459039bc`, public since the owner shared it (decision 6, 2026-12-29). The private one, with the owner's decks, is neither shared nor updated. So the owner's data is not compacted, and there is none of it in the Artifact that strangers duplicate.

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
| D-g | Deck import and export (DCK-04, PV-05) | **Decks cannot be moved to a newer copy.** The announcement should say so |
| D-h | PRG-08, choosing between conflicting cards (Q-51), Flag incorrect card (Q-54), reset of unreadable progress | Rare cases have no screen of their own; nothing is deleted |
| D-i | Permanent deletion | Already decided. Deleted decks stay restorable and keep taking up space |
| D-j | Making the repository public (PLT-03) and cleaning up the test Artifacts ([checklist](roadmap.md#final-release-checklist)) | None; soon after the launch |

## For the announcement

- To make and keep your own cards you need a Claude account and your own copy (Duplicate). Generating uses your own plan.
- It is a beta: work online, and wait for "All changes saved" before closing.
- A copy may not receive later versions, and decks cannot be moved yet.
- Claude's help page does not list the Free plan or phone apps for saving in Artifacts. Mention them only as far as checks 3 and 5 show.
