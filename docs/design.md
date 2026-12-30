# Design specification

Requirement IDs refer to [requirements.md](requirements.md); the platform rules to [architecture.md](architecture.md).

## Approval status

**UI/UX design milestone: complete.** The product owner gave final approval on 2026-12-22 (Step 1.5.11). Behaviour approved since then is [below](#screens-and-behaviour-added-after-the-prototype); it has no mock-up and uses the approved components and tokens. The design applies to every deployment, as far as the platform allows (PLT-10).

| Stage | Status |
|---|---|
| Conceptual navigation, visual direction ("Modern Professional") and wireframes for the four sections | **Approved** (Step 1.4, 2026-12-21). The wireframes are not stored in this repository; this work followed the written brief |
| Interactive prototype | **Approved**; owner's [manual results](validation.md#manual-validation-of-the-design-prototype) recorded |
| [Final design refinements](#final-approved-refinements) | **Approved** production requirements, not all reflected in the prototype |
| Items still marked *proposed* or [P] | Not individually approved |

## Final approved refinements

Approved 2026-12-22 for production. The prototype is not to be changed to apply them.

| # | Requirement | In the prototype |
|---|---|---|
| 1 | Cleared distractors can be restored for review | Present |
| 2 | Ask "cosmetic or substantive?" only when the card has learning progress | Present |
| 3 | A wrong multiple-choice answer is recorded as Again automatically; show Continue | Present |
| 4 | Suspend studying a deck with missing progress data until recovery or explicit reset | Present, simulated |
| 5 | Rename "Report card" to **Flag incorrect card** | Not applied: it still says "Report" |
| 6 | Flagging is local to the user's workspace, not a submission to an external support service | Reports are local, simulated |
| 7 | A flagged card can be corrected by hand or regenerated with AI from the user's feedback, then reviewed | Editing and mock regeneration only; real feedback-driven regeneration does not exist |
| 8 | No unnecessary trailing period on years, dates, numbers, names, terms and other non-sentence answers; sentences keep theirs. Applies to answers and distractors, so punctuation does not give the answer away | Not applied |
| 9 | Imported deck labels distinguish inherited learning progress from new study activity | Not applied |
| 10 | A card already answered, whose content changes while the session is paused, cannot be rated again in that session | Present |

### Where later decisions differ from the prototype

The prototype is not changed. Production follows the decision.

| In the prototype | Approved decision |
|---|---|
| On the last card, rating it, Continue or the right arrow key completes the session | Completion needs an intentional action; reaching the final card never completes a session ([Q-32](requirements.md#synchronization-and-sessions)). An explicit Finish Session action does ([Q-39](#screens-and-behaviour-added-after-the-prototype)) |
| The delete dialog says "This can't be undone" | Regular deletion is reversible; say that the deck can be [restored](#deleted-decks) (Q-44) |
| Reloading loses an unfinished session | It resumes (STU-06) |

## The prototype

Open `design-prototype/index.html` in a browser. No build, server or account is needed.

The strip at the top is a review aid, not part of the product. **View as** switches between a returning user, a first-time user and an anonymous visitor. **Next generation** makes the next generate attempt (including answer options) succeed or fail. **Storage simulation** holds **Workspace** (ready, loading, loading too long, unavailable, access lost, damaged data) and **Saving** (succeeds, fails, storage full).

It uses mock data and simulated behaviour: no Claude calls, no saved decks or progress (reload resets), no network and no browser storage. It is throwaway code and does not set the production structure.

Test with `node --test design-prototype/smoke.test.js` (add `SCREENSHOTS=1` for images in `design-prototype/screenshots/`, which git ignores). `npm test` does not include it.

## Visual direction

Quiet, neutral surfaces with one blue accent. The one motif is the index card: a ruled blue line under a deck title or card face. Card content is set in a serif so that study material reads differently from the controls around it. No gradients, badges, sparkle icons or web fonts.

## Tokens

Defined at the top of [styles.css](../design-prototype/styles.css).

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` / `surface` / `sunken` | `#f4f5f7` / `#ffffff` / `#eceef2` | `#101216` / `#181b21` / `#22262e` | Page, panels, wells |
| `ink` / `muted` | `#171a21` / `#545c6c` | `#e9ebf0` / `#a6adbb` | Text |
| `line` / `line-strong` | `#dcdfe6` / `#858d9d` | `#2c313c` / `#6b7383` | Dividers, control borders |
| `accent` | `#2456c7` | `#8fb0ff` | Primary action, links, current section |
| `mastered` / `learning` / `new` | `#12805c` / `#b97700` / `#9aa1af` | `#1f9d74` / `#c4860f` / `#6b7383` | Card states, always with a text label |
| `series` | `#2456c7` | `#5b8cf0` | Single-series charts |
| `danger` | `#b3261e` | `#ff9f97` | Destructive actions, errors |
| `rate-easy` / `rate-good` / `rate-hard` / `rate-again` | as `mastered` / `accent` / `learning` / `danger` | likewise | Rating buttons and session progress, always with a text label or initial |

- Spacing: 4, 8, 12, 16, 24, 32, 48 px. Radius: 6 px controls and deck cards, 10 px panels. Shadow only on deck cards and the flashcard, light theme only.
- Type: system UI stack at 15 px; headings 1.6 / 1.05 / 0.95 rem; card face 1.3 to 1.75 rem serif (Charter, Cambria, Georgia).

## Appearance control

Owner requirement UX-05. One icon button, at the right end of the brand header: top of the sidebar on desktop, top bar on mobile. It replaces the former dropdown.

- Default: the system appearance, followed live until the button is used.
- The icon shows where a click goes: a sun while dark, a moon while light. Its accessible name and tooltip say "Switch to light appearance" or "Switch to dark appearance".
- A click switches to the opposite appearance. The override is held in memory, so it lasts until the page is closed or reloaded, and a new launch follows the system again.
- There is no control to return to "follow the system" within a launch; reloading does that.
- It stays at the top right during a study session, where navigation is hidden ([UI-12](requirements.md#approved-decisions-2026-12-28-second-round-of-manual-tests-and-refinements)). Switching draws nothing again, so the session stays as it is; after a tap or a click the card has the focus again.
- In a published Artifact the Claude viewer can set the theme itself. How that interacts with this button was part of V-08, which [passed](claude-app-validation.md#results) without details.

## Multiple-choice options

**Root cause of the reported problem:** a card held only a front and a back, and the prototype built the wrong answers from the backs of three random cards in the same deck. Nothing tied an option to the question. The shuffle it used was also biased.

**Now:** every mock card carries three distractors written for its own question. Options are never borrowed from other cards. Order is a Fisher-Yates shuffle, fixed for the session.

**Fallback (approved, STU-05):** a card without three valid distractors is left out of multiple choice. The mode dialog says how many cards will be used. If none qualify, the mode is disabled with the reason. The card stays available in Classic and Reverse. Editing or regenerating a card's text removes its distractors, because they were written for the old text. The editor offers to put them back for review. Cards added by hand have none until the user types or generates them.

**What checks can and cannot do:** the code rejects missing, empty, extra and textually duplicate options (ignoring case, spacing and trailing punctuation; accents and symbols count). It cannot tell whether a distractor is plausible, or is also correct in different words. That needs reading.

### Production requirement

STU-05 in [requirements.md](requirements.md), approved 2026-12-21. Implications:

| Area | Implication |
|---|---|
| Data model | A card gains an optional `distractors` list of three strings. It must be cleared or re-checked when front or back changes. The list is part of the stored deck and the export format (D-07, DCK-04). Deck documents grow, within the 256 KiB limit (F-07) |
| Generation prompt | Ask for three distractors per card in the same call: same kind of answer and format as the correct one, similar length, each definitely wrong for this question, none equivalent to the answer or each other, no "all / none of the above". With pasted material, a distractor must not be supported by it |
| Validation | Structural checks in code; the user's review for plausibility and "is it also correct". A second model call is not mandatory (Q-16). Neither guarantees correctness |
| Review step | Show the distractors with each card so the user can edit or reject them (AIQ-02). Simulated in the prototype |
| Existing, manual and imported cards | No distractors, so excluded from multiple choice until supplied. The user can type them or generate them on request. Older exports must still import (DCK-04) |

No production generation or storage was changed.

## Components

Buttons (default, primary, quiet, danger, icon, disabled); segmented choice (radio buttons); text fields; panel; note (info, warning, error); empty state; dialog; toast; deck card; mastery meter with legend; stat tile; column chart; line chart with tooltips; flashcard; rating bar; resume banner.

## Navigation and responsive behaviour

| Width | Navigation | Layout |
|---|---|---|
| 1024 px and up | Left sidebar | Two-column Generate; deck grid; four KPI tiles; charts side by side |
| 768 to 1023 px | Left sidebar | Single-column Generate and charts; two-by-two tiles |
| Below 768 px | Top bar and fixed bottom bar, padded for safe areas | Single column; ratings in one row; stacked card editor |

Landing page (approved): new signed-in user → Generate; returning user → My Decks; anonymous visitor → sample decks. Built with Generate: a new signed-in user is taken there once their empty workspace has been read, unless they have started something or it took long. An active session hides all navigation and has one Exit control.

Each screen has its own hash (`#generate`, `#decks`, `#deck-<id>`, `#study`, `#study-session`, `#progress`), as Artifacts allow plain hashes only. Dialogs are built into the page because `alert` and `confirm` are blocked there.

## Pages and workflows

- **Generate:** topic or pasted material, then count (5 to 30), difficulty, answer detail and subtopic focus → loading with Cancel → review (edit, remove, regenerate, report, confidence, source excerpt, quality flag) → name and save → Study now or My Decks.
- **My Decks:** resume banner, search, sort, deck cards with mastery and direct Study. Deck menu: view cards, rename, export, delete. Deck page: add, edit, regenerate, report and delete cards. Import from the list page.
- **Study:** choose deck → Classic, Reverse or Multiple choice, and all cards or due only → reveal → Easy / Good / Hard / Again ([UI-8](requirements.md#approved-decisions-2026-12-28-rating-colors-and-order)) → summary, with a "study missed again" action. Exit pauses; Resume continues.
- **Progress:** date range, four tiles, reviews and recall over time, mastery now, mastery by deck, cards due, study history.

Keyboard in a session: Space or Enter reveals; 1 Easy, 2 Good, 3 Hard, 4 Again (in multiple choice, 1–4 choose and E, G, H, A rate); ← → move; Esc exits.

## Screens and behaviour added after the prototype

Approved 2026-12-23 ([decisions](requirements.md#approved-decisions-2026-12-23-design-and-behaviour)). The last column names [technical dependencies](requirements.md#technical-dependencies); they do not reopen the requirement.

| ID | Approved behaviour | Dependency |
|---|---|---|
| Q-39 Finishing a session | **Finish Session** completes it; the final card, a rating, Continue and the arrow keys never do. If cards are unanswered, say how many and ask first. **End Session** is a separate action for stopping early. Both keep every assessment, and neither kind of session can resume. Exit still only pauses | None |
| Q-50 Deleted decks | [Below](#deleted-decks) | TD-05 |
| Q-51 Card conflicts | A notice in the affected deck. The card is left out of study, and the rest of the deck stays available. The comparison shows both versions, each with its question and answer as one unit, or "deleted"; affected multiple-choice options are shown. Select one, then confirm. "Decide later" is always possible. Device and time are shown only where recorded. No merge, no "keep both". **Limited 2026-12-30** to [essential resolution](import-export.md#card-conflicts-q-51), [built](import-export.md#card-conflicts-q-51) with DCK-04: no time or device. The wrong answers of each version are shown | None |
| Q-52 Unsaved work of unknown origin | A notice that does not block the app, with four choices: recover the eligible changes (all together), export, discard (asks first), decide later. Nothing is sent until the user chooses to recover. Exporting discards nothing. Data that cannot be read or is from another version can still be exported | TD-02 |
| Q-53 Sections not built yet | All four sections stay in the navigation. In Step 1.6.3 Generate and Progress say that they are not available yet. Placeholders appear only in private development builds | None |
| Q-54 Missed and incorrect cards | The summary of a completed session offers **Study missed again**, a new session of the missed cards ([rules](learning-model.md#sessions-skips-and-repeats)). **Flag incorrect card** takes a reason and leads to editing by hand; "Regenerate" appears from Step 1.6.4 | None |
| Q-56 Progress dated in the future | A warning when progress is loaded or synchronized, with a list of what is affected. Unaffected cards can be studied. Nothing is deleted or rewritten silently | TD-03, TD-04 |
| Rule 3 Equivalent options | Say which options count as the same and that the card is left out of multiple choice until corrected. Classic and Reverse stay available | TD-06 |

**Built so far:** [application shell and My Decks](roadmap.md#application-shell-and-my-decks), the [study screens](roadmap.md#study-screens), [Generate](roadmap.md#generate-and-study-guides) and [Progress](#progress-page). Differences from the prototype while parts are missing: "New deck" creates an empty deck, no recall bar (deck recall is one line of text), no "Flag incorrect card".

Choices made while building the study screens, **not yet approved [P]**: the results say what happens to the answers instead of a save status; recall so far is shown beside the position; "Due today (0)" is shown disabled instead of hidden. (The space kept for the rating buttons was replaced by [UI-3](#ux-improvements-ui-1-to-ui-8).)

Choices made while building [Generate](roadmap.md#generate-and-study-guides), **not yet approved [P]**:

- The source has three tabs: A topic, My notes, A document. The upload control is a drop area with a button; afterwards it shows the file's name and size and its text, which can be corrected.
- "Question", "Answer" and "Wrong answers" in the review, as in the card editor, instead of Front, Back and Answer options.
- Regenerate first asks what should change (optional). A separate button asks the AI to check the cards' meaning; doubtful wrong answers are left out unless the user changes or keeps them.
- "Create deck" or "Add to deck" instead of "Save deck", because the app cannot confirm saving yet (TD-11).
- Confidence and the supporting passage are also shown on the deck page.

**Provisionally accepted as a whole** by the owner on 2026-12-28, subject to [eight improvements](requirements.md#approved-decisions-2026-12-28-manual-validation-and-ux-improvements), UI-1 to UI-8. The choices on both lists were not decided one by one, so they keep their [P].

**Safe areas, corrected 2026-12-27:** the Claude iOS app draws its top bar over pages like ours (documented). The header, study sessions and dialogs now keep clear of it, and of the sides when the phone is turned. The owner reported no problem with it on the iPhone ([V-01, V-08](claude-app-validation.md#results)).

Behaviour of import and export, also for the whole-workspace transfer (PLT-11): [import-export.md](import-export.md), approved 2026-12-30. Its [screens](import-export.md#step-4-as-built) are built; wording, placement and layout were **approved by the owner on 2026-12-30** ([E-05](claude-app-validation.md#e-05-approval-of-the-screens-owner)).

The [save status](storage.md#save-status-on-screen) with Retry and Export, and the Q-52 notice and dialog, were built on 2026-12-28 and are **not yet approved [P]**: the status line above each page and as a word in a session header; "Decide later" hides the notice until the app is opened again; after discarding there is no undo.

Supported by the data layer, but with no screen: a workspace that is read-only because a newer version wrote to it, competing deck names or notes, and a session completed, ended or set aside on another device.

## UX improvements (UI-1 to UI-8)

Approved 2026-12-28 ([improvements](requirements.md#approved-decisions-2026-12-28-manual-validation-and-ux-improvements), [decisions](requirements.md#approved-decisions-2026-12-28-rating-colors-and-order)); built the same day, UI-4 on 2026-12-29. The details below were chosen while building and are **not yet approved [P]**.

| ID | As built |
|---|---|
| UI-1 | The inputs are emptied when the "Deck created" or "Cards added" page is left by navigation, or Generate is pressed on it. "Generate more" keeps them, for the next part of the same material. The source tab stays |
| UI-2 | "Clear inputs" sits beside "Generate flashcards" and empties topic, notes, document and focus and resets the options. It asks first if there is text or a document. Cards under review are not touched |
| UI-3 | A session fills the screen (up to 52rem high) and the card takes the free room, so the buttons at the bottom stay put. Ratings are one row on an upright phone. In multiple choice the space under the options stays reserved, so that they don't move. A tap within 350 ms of a reveal or rating is ignored (second tap of a double tap). On a low screen held sideways ([UI-11](requirements.md#approved-decisions-2026-12-28-second-round-of-manual-tests-and-refinements)) everything is one column: progress and rating counts share a row, the four answers share one (two columns if an answer is over 60 characters). In the mode dialog each group's choices share a row, inside the safe areas ([UI-14](requirements.md#approved-decisions-2026-12-28-third-round-of-manual-tests-and-final-refinements)). A tablet (touch, at least 600 px wide and over 500 px high) gets up to 1100 px and the full height |
| UI-5 | One row from about 340 px |
| UI-6 | "New, Learning, Mastered" above the decks, without a title ([UI-9](requirements.md#approved-decisions-2026-12-28-second-round-of-manual-tests-and-refinements)), only when a deck of your own shows a bar. The bars run in the same order ([UI-13](requirements.md#approved-decisions-2026-12-28-third-round-of-manual-tests-and-final-refinements)) |
| UI-15 | Each legend item is a button that looks like its text, 44 px high without taking more room. The explanation lies under the item's line of the legend, over the page. Only one is open. A click or tap keeps it open until the next one, Escape, or a press elsewhere. The status shown on single cards of a deck is not a legend and has none **[P]** |
| UI-7 | One thin segment per card, all the same height ([UI-10](requirements.md#approved-decisions-2026-12-28-second-round-of-manual-tests-and-refinements)). Counts by name are listed under "Ratings". A screen reader gets each card's rating as text that is not seen. The current card is outlined. Skipped, unanswered and unrated cards are gray. A sign besides color per segment is owed before public release ([REL-02](requirements.md#release-limitations)) |
| UI-8 | The results page lists the ratings in the same order |

## Progress page

Built 2026-12-28 to the approved page and [figures](storage-analytics.md#analytics): the range (30 days at first), four tiles (study sessions, cards reviewed and successful recall for the range; cards mastered as of today), cards reviewed and recall over time (by week for 90 days), mastery and cards due now, by deck, and study history for the range. The details below were chosen while building and are **not yet approved [P]**.

| Detail | As built |
|---|---|
| Empty | Without any study: "No study sessions yet" and a next step, then mastery and cards due now, if there is a deck of the user's own (owner, after QA, 2026-12-28). A range without study: zeros, a dash for recall, "No sessions in this period" |
| Charts | Each chart is one tab stop. Arrow keys, Home and End step through it; a pointer anywhere takes the nearest mark. The figures are also a table behind a disclosure |
| Recall line | Days or weeks without an answer have no point; the line joins their neighbours |
| History | Open up to 8 sessions. A deleted deck's name says "(deleted)". Daily summaries say how many sessions they hold. A phone shows the mode under the deck name and leaves out the year |
| Unreadable data | Named in a warning, with or without study; such decks and cards are left out of the current counts. Where nothing can be counted the figure says it is not available, never zero. Without history: "No study history to show" instead of "No study sessions yet" |
| Order of decks | As My Decks: recently studied first |

## Deleted decks

Approved 2026-12-23 (Q-44, Q-50). Neither prototype has this screen. Storage functions: [storage.md](storage.md#deletion-and-permanent-deletion-q-44).

| Element | Requirement |
|---|---|
| Delete deck | One confirmation. Say that the deck can be restored from Deleted decks |
| Deleted decks list | Reachable from My Decks when there are any. Name, card count, deletion date and, where supported, the number of changes not yet seen. No countdown: nothing expires |
| Restore | One action, no confirmation. Cards, mastery, history and an unfinished session return. Needs a connection: show "Restoring…" until the result arrives; offline, say that restoring needs a connection (approved 2026-12-24) |
| Delete permanently | Separate from Restore, never the default button. Shown only if `status().canDeleteForever` |
| Its confirmation | Names the deck and says that its cards **cannot be brought back** and that past sessions stay in Progress. An unticked option removes those too. The button says "Delete permanently" |
| Changed since deletion (`deletion_conflict`) | Show what was found and offer Keep deck or Delete. Deleting confirms again; only then is Delete permanently available |
| Result | Deleted; deleted, cleanup continues (`complete: false`); not deleted, storage unreachable (`not_ready`, `not_saved`, `busy`); not certain, check again after refresh (`interrupted`) |
| Restoring (`restoring`) | Stays in the list as "Restoring…". Finishes by itself; Restore tries again now |
| Being deleted (`purge_pending`) | Confirmed, not finished. No Restore. Offer to finish it, or to recover the cards |
| Undecided (`unresolved`) | Stays in the list: "This deck was restored and permanently deleted at the same time. Nothing was removed." Offer **Recover the cards as a new deck** and Delete permanently, with a new confirmation. No Restore |
| Contradictory (`deletion_damaged`) | As above, without Delete permanently. Say that some cards may be missing |
| Recover the cards as a new deck | No confirmation. Say before that mastery starts again and past sessions stay with the old deck. Say so if cards could not be read |
| Permanently deleted deck | Not in the list. Its name stays in study history, with an action to remove that history, confirmed separately |
| Wording | "Removed from your workspace". Do not promise removal from backups, and do not say a deck was deleted before the result arrives |
| Storage nearly full | Point to Deleted decks: restoring frees nothing, deleting permanently does. While permanent deletion is locked, do not suggest it as a way to free space |

## Empty, loading and error states

| State | Shown in the prototype |
|---|---|
| No decks, no sessions, no search result, empty deck, visitor on Generate or Progress | Yes, each with a next action |
| Generating (with Cancel) | Yes |
| Unreadable reply, usage limit, permission declined; input kept | Yes |
| Material over 20,000 characters; fewer cards than asked; damaged import | Yes |
| Workspace loading or unreachable, unavailable, access lost | Yes, simulated |
| Saving, save failed with Retry and Export, storage full | Yes, simulated. No success message appears after a failed save |
| Content and progress documents that disagree | Yes, simulated |
| Rate-limited ("Saving slowed") | No; it needs real write timing |

## Accessibility

Target: WCAG 2.2 AA (UX-02). Built in: 44 px controls, visible focus, skip link, labelled controls, native radios and dialogs, keyboard study, reduced motion, status messages announced, card state never shown by color alone, history table behind the charts.

**Not yet verified:** a full automated audit, screen readers, real phones and safe areas, browsers other than Edge.

## Metrics

Approved decisions and proposed rules are in [learning-model.md](learning-model.md); storage and analytics in [storage-analytics.md](storage-analytics.md). The prototype computes its figures from mock records and **simulates** the scheduling rules (`schedule` in `data.js`) so that states and due dates stay coherent. It has no time zones or storage and is not the production scheduler.

## Requirements conflicts and deferred items

| Topic | Status |
|---|---|
| Study modes, study history, recall over time, cards due, generate options | Added to the brief because requirements call for them |
| 360 px width (UX-01) | Tested in addition to the briefed widths |
| Search, sort, date filters, appearance toggle | Approved (DCK-05, PRG-07, UX-05). Search covers both groups |
| Deck duplication | Deferred |
| Spaced repetition (PRG-04) | Ladder and transitions approved; simulated in the prototype |
| Sourced references (AIQ-04) | Platform support untested (T-09); no references shown |
| Import and export (DCK-04) | Simulated in the prototype, no files are read or written. Its behaviour is replaced by [import-export.md](import-export.md) |

The regenerate, confidence, excerpt and duplicate-flag controls show where AIQ features would sit. Their content is invented example text.

## Prototype corrections (Step 1.5.9)

| # | Item | In the prototype |
|---|---|---|
| P1–P3 | DEF-01, DEF-02 and the answer rules | Corrected; see [validation.md](validation.md#defects) |
| P4 | Search both deck groups | Done, for visitors and first-time users too |
| P5 | Distractor workflow | Three fields in the card editor and review screen, mock generation, validation, clearing on text change, "small correction or meaning changed", eligibility per card |
| P6 | Loading, storage and recovery states | Done, chosen from the review strip |
| P7 | Deck recall | Recall with counts and a thin bar per deck in Progress and on the deck page |
| P8 | Card progress | State and next due date per card; next due date on deck tiles |
| P9 | Export and import | Single deck and library export; import preview, duplicate warnings, damaged and newer-version errors |
| P10 | Smaller gaps | Report reason required, shown and removable; visitor wording on sample cards; version number |

### Choices made while building

All five were approved on 2026-12-22 (items 1, 2, 3 and 5 in Step 1.5.11, item 4 in Step 1.5.12).

1. After a text change the old distractors are cleared, with "Put them back to review" so a typo fix does not force retyping.
2. The "small correction or meaning changed" question appears only for a card that has progress.
3. A wrong multiple-choice answer shows Continue and no rating buttons.
4. A card changed after it was answered can no longer be rated in that session.
5. With damaged progress, studying that deck is paused until the user restores or restarts it.

### Not demonstrated

| Item | Why |
|---|---|
| Folding sessions past 200 per deck, dropping summaries past 400 days | Invisible without years of data; a unit-test matter for production |
| Reaching the 200-card, 200-deck and 200 KiB limits | Only the card and deck count messages exist; no size measurement |
| Parsing real files, duplicate ids inside a file, partial import failure | Import uses built-in example files |
| Verifiable references (AIQ-04) | Platform support untested (T-09) |
| Two devices editing at once, rate limiting, automatic retry | Need the real platform |
| Resuming after a reload | Deferred then; now required (STU-06, 2026-12-22) |
