# Requirements

Three kinds of content, kept separate:

- **Approved**: the requirement statements in the tables and the approved clarifications. Changing one needs owner approval.
- **Proposed**: every acceptance criterion and threshold, until the owner or QA accepts it.
- **Unresolved**: the [open questions](#open-questions) at the end of this file.

**Feasibility flag:** ⚠ marks a requirement whose platform support is still untested and may not be achievable as written. See [validation.md](validation.md).

"Copy" below means a user's own duplicate of the public Artifact (see [architecture.md](architecture.md)).

## Product principle

Approved 2026-12-22. A smooth and reliable user experience is the priority. Backend complexity is justified when it delivers meaningful user benefit, reliability or data integrity; simplicity for the user is not the same as a simple implementation. Features are simplified or removed when that improves the experience, not merely to ease development. Owner-funded services still need explicit approval (PLT-05).

## Audience and platform

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| PLT-01 | General-purpose learners | A first-time user creates and studies a deck without instructions outside the app; no subject-specific assumptions in the UI. |
| PLT-02 | Deployable as a Claude Artifact | The published artifact loads with no console errors and no blocked resources. |
| PLT-03 | Public GitHub repository | Repository holds all source; a fresh clone passes tests; no secrets or private data in history. |
| PLT-04 | Shareable application link for LinkedIn | A person who is not the owner opens the link on desktop and phone and reaches a usable app. |
| PLT-05 | No ongoing operating expense for the owner; public users may need Claude accounts | No owner-paid API key, server, database or other service. A user's AI use never bills the owner. |
| PLT-06 | Individual workspaces with persistent storage; a user's copy of the Artifact is their workspace | In a copy, decks and progress survive reload and reopening from the library; another user cannot see them. |
| PLT-07 | Signed-in users duplicate the Artifact and authorize native AI generation | The public page explains how to duplicate; in a copy, generation works after the user allows it. |
| PLT-08 | Anonymous visitors can study sample decks | Signed out, the public link opens and sample decks can be studied; unavailable features are explained, not broken. |
| PLT-09 ⚠ | Saved decks, cards, learning progress and history synchronize across the user's devices (approved 2026-12-22) | On two devices signed in to the same copy, a confirmed save on one is shown on the other; independent changes merge automatically; conflicting changes are preserved. |

## Generation

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| GEN-01 | Generate from a topic | A topic yields the requested number of cards, each with a non-empty front and back. |
| GEN-02 | Generate from pasted study material | Accepts at least 20,000 characters; over-limit input shows the limit instead of failing silently. |
| GEN-03 | Settings: card count, difficulty, subtopic focus, answer detail | Each setting is selectable and reaches the request; count range 5–30, exact count returned or the shortfall stated. |

## Study

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| STU-01 | Classic flashcards | Flip, next and previous work by pointer, touch and keyboard. |
| STU-02 | Multiple choice | 4 options, exactly 1 correct, order shuffled; result shown after answering. |
| STU-03 | Reverse flashcards | Back shown first; same controls as STU-01. |
| STU-04 | Confidence ratings | Each reviewed card can be rated; the rating is stored and drives PRG-04. |
| STU-06 ⚠ | An unfinished study session resumes on the same or another device from its last successfully saved state (approved 2026-12-22) | A session with 20 of 50 cards done on a laptop continues at card 21 on a phone, with the same cards, order, answer options and answers; no card can be assessed twice. |
| STU-05 | Every multiple-choice question, including AI-generated ones, has meaningful, validated distractors written for that question (approved 2026-12-21) | Exactly one unambiguously correct answer and three plausible wrong ones; same kind of answer and format; none duplicated or equivalent; none borrowed from unrelated cards; correct answer in no predictable position and not given away by length or wording. A card that fails is left out of multiple choice and the user is told; unrelated answers are never substituted. Editing the question or answer text invalidates the card's distractors. |

## Deck management

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| DCK-01 | Save, reopen, rename, delete | Changes persist across reload; delete asks for confirmation in-page. |
| DCK-02 | Edit and manually add cards | Edited and added cards persist and appear in every study mode they have the content for (multiple choice needs distractors, STU-05). |
| DCK-03 | Regenerate individual cards | Only the chosen card changes; the old card is restorable until the new one is accepted. |
| DCK-04 | Import and export, supporting data portability and upgrades to a newer version | A single deck or the whole library can be exported. Export then import reproduces the content exactly, including progress and distractors; duplicates are warned about and a historical session is never counted twice; an import creates new decks and never overwrites; an export from an older version imports into a newer one; malformed input is rejected without altering existing data. |
| DCK-05 | Deck search and sorting, searching both personal and sample decks (approved 2026-12-21) | Matches from both groups are shown; "no match" appears only when neither group has one; sorting works within each group. |

## Progress

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| PRG-01 | Session progress | Position and remaining count visible throughout a session. |
| PRG-02 | Accuracy | Correct ÷ answered, per session and per deck; matches a scripted answer sequence. |
| PRG-03 | Card mastery | Each card shows new, learning or mastered under one documented rule. |
| PRG-04 | Spaced repetition | Due dates follow a documented schedule; unit tests cover each rating with a fixed clock. |
| PRG-05 | Study history | Past sessions listed with date, deck, mode and accuracy. |
| PRG-06 | Performance dashboard | Shows accuracy over time, mastery counts and cards due; correct for empty and populated data. |
| PRG-07 | Dashboard date filters (approved 2026-12-21) | 7, 30 and 90 days; period figures follow the filter, snapshot figures do not and are labelled. |

## AI quality

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| AIQ-01 | Duplicate and ambiguity detection | Seeded exact and near-duplicate fronts are all flagged; ambiguous cards are flagged with a reason. |
| AIQ-02 | Review before saving | No generated card is saved until the user accepts; each can be edited or discarded. |
| AIQ-03 | Source-grounded generation | With pasted material, each card carries a supporting excerpt; an excerpt not found in the material is flagged. |
| AIQ-04 ⚠ | Verifiable references when available | Only links returned by a search are shown as references; model-recalled citations are never presented as verified. |
| AIQ-05 | Incorrect-card flagging and regeneration (action named "Flag incorrect card", 2026-12-22) | A card can be flagged with a reason. The user can correct it by hand or regenerate it with AI using that reason, and reviews the result before it replaces the card. Flags stay in the user's workspace; nothing is sent to a support service. |
| AIQ-06 | Uncertainty indicators | Cards carry a confidence level, labelled as the model's self-assessment, not a fact check. |

## Interface

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| UX-01 | Responsive on desktop, smartphone, tablet | No horizontal scroll or clipped control at 360, 768 and 1280 px; touch targets ≥ 44 px. |
| UX-02 | Modern, minimalist, accessible | WCAG 2.2 AA: automated check with no violations, full keyboard operation, visible focus, contrast ≥ 4.5:1. |
| UX-03 | Four sections: Generate, My Decks, Study, Progress | All four reachable from persistent navigation. |
| UX-04 | Preloaded sample decks for first-time visitors | At least 3 decks usable with no sign-in, no AI and no storage. |
| UX-05 | Appearance follows the system by default; one icon button switches between light and dark for the current launch (added by the owner, 2026-12-21) | System changes are followed until the button is used; sun shown while dark, moon while light; accessible action label; a new launch follows the system; same header position on desktop and mobile. |
| UX-06 | English application interface; flashcard content in any supported language (approved 2026-12-21) | All interface text is English; non-Latin card text is entered, displayed, searched, saved and exported intact. |

## Approved clarifications (2026-12-21)

- Manual prompt copying does not satisfy native AI generation (GEN-01, GEN-02).
- Native AI and persistent workspaces are provided in the user's copy, not on the original public page.
- Accepted: users must duplicate the Artifact, and existing copies may not receive later updates automatically.
- Accepted: anonymous visitors cannot use AI generation.
- License: MIT.
- The GitHub repository is private for now. PLT-03 is met only once it is public.

## Approved decisions (2026-12-21, Step 1.5.7)

| Closes | Decision | Affects |
|---|---|---|
| Q-11 | Hard counts as successful recall | PRG-02 |
| Q-12 | Mastery: two consecutive Good or Easy ratings on different days | PRG-03 |
| | Interval ladder: 1, 3, 7, 14, 30 and 60 days | PRG-04 |
| | A wrong multiple-choice answer forces an Again rating | STU-04, PRG-04 |
| | The answer locks on selection and the outcome is recorded even with no later rating | STU-02, STU-04 |
| Q-15 | STU-05 approved; cards without valid distractors are left out, and the mode is disabled when none qualify | STU-05 |
| Q-13 | Distractors can be typed in or generated by AI on request | STU-05, DCK-02 |
| Q-16 | Structural checks and user review; no mandatory second AI call | STU-05 |
| | Unbiased shuffle for each new attempt; order kept through the attempt, feedback and resumption | STU-02 |
| Q-14 | Sample-deck sessions are excluded from personal Progress | PRG-05, PRG-06 |
| | Design loading, storage-unavailable and failed-save states; save each assessment; keep card state and bounded history sufficient for the analytics | PLT-06, STU-04 |
| | Exports include progress and distractors; imports create new decks and never silently overwrite | DCK-04 |
| Q-09 | Deck search, sorting and dashboard date filters | DCK-05, PRG-07 |
| Q-10 | Deck duplication and Classic card-sequence shuffling are **deferred**; answer-position shuffling is still required | STU-02 |
| Q-06 | English interface; card content in any supported language | UX-06 |
| Q-08 | No second paid account is available | REL-01 |

Detailed rules that go beyond these decisions are proposals: [learning-model.md](learning-model.md), [storage-analytics.md](storage-analytics.md).

## Approved decisions (2026-12-21, Step 1.5.9)

The owner approved D-01 to D-08 including both amendments ([architecture.md](architecture.md)), Q-17 to Q-25 and Q-27.

| Area | Decision | Closes |
|---|---|---|
| Scheduling | A new card rated Again stays due today. Early reviews count toward recall and mastery; the schedule is unchanged unless the rating is Again | Q-17, Q-18 |
| Multiple choice | A correct answer with no rating schedules as Hard and leaves mastery unchanged. A correct choice then rated Again counts as recall but resets scheduling | Q-19, Q-20 |
| Ratings | The first rating is final in every study mode | Q-21 |
| Card lifecycle | Editing question or answer text invalidates distractors. Cosmetic corrections keep mastery and scheduling. Substantive edits and regeneration reset both. Past assessments stay in aggregate analytics | Q-22 |
| Deck lifecycle | A deleted deck's past sessions stay in Progress | Q-23 |
| Limits | 200 cards per deck, 200 decks, 200 KiB per deck, 200 detailed sessions per deck, 400 days of daily aggregates. 7-, 30- and 90-day figures stay exact. Capacity estimates are provisional until validated on the platform | Q-24 |
| Sessions | ~~Resuming an unfinished session after a full reload is deferred~~ **Superseded** by STU-06 (2026-12-22, Step 1.6.2) | Q-25 |
| Export and import | Single deck and whole library; progress and distractors preserved; imports create new decks; duplicates warned about; repeated sessions never inflate analytics | Q-27 |
| Storage recovery | D-06 includes recovery handling for inconsistent content and progress documents | |

## Approved decisions (2026-12-22, Step 1.5.11: design closure)

The owner gave final approval of the UI/UX design milestone. These are production requirements; the design prototype was deliberately not changed to match all of them.

| Area | Decision | Affects |
|---|---|---|
| Distractors | Distractors cleared by a text change can be restored for review | STU-05, DCK-02 |
| Editing | Ask whether an edit is cosmetic or substantive only when the card has learning progress | DCK-02, PRG-03 |
| Multiple choice | A wrong answer is recorded as Again automatically and the screen offers Continue | STU-02, STU-04 |
| Recovery | A deck whose progress data is missing cannot be studied until it is recovered or the user explicitly resets it | PLT-06 |
| Flagging | "Report card" is renamed "Flag incorrect card". Flags are local to the user's workspace. The user corrects the card by hand or regenerates it with AI using their feedback, then reviews it | AIQ-05 |
| Answer punctuation | No unnecessary trailing period on years, dates, numbers, names, terms and other non-sentence answers; sentences keep their punctuation | GEN-01, GEN-02, STU-05 |
| Import labels | An imported deck's labels distinguish inherited learning progress from new study activity | DCK-04 |
| Changed cards (Step 1.5.12) | A previously answered card whose content changes during a paused session cannot receive another rating in that session | STU-04, DCK-02 |

## Approved decisions (2026-12-22, Step 1.6.1)

The rules are stated in [learning-model.md](learning-model.md), where they are now marked [A].

| Closes | Decision |
|---|---|
| Q-28 | P1 per-card progress state (on condition that the approved history and analytics stay possible); P2 local calendar-day scheduling; P3 stored dates kept across time-zone changes; P4 backward-clock protection; P5 a session belongs to its start date; P6 New, Learning and Mastered; P7 multiple-choice recall follows correctness; P8 progress shared across modes; P9 skips record nothing; P10 one assessment per card per session; P11 distractor-only edits keep progress; P12 content changes invalidate pending ratings |
| Q-28 | U1 new cards are not due; U2 recall is successful recalls ÷ assessed cards, with no value when there are none |
| | Due dates are recommendations, not deadlines: the approved study scopes stay available whatever is due |
| Q-29 | A multiple-choice rating uses the original answer date, including after midnight or an overnight pause |
| Q-30 | Editing distractors after a card is answered removes its pending rating for that session, without resetting progress |
| Q-31 | [Study missed again](learning-model.md#sessions-skips-and-repeats) takes the unsuccessful recalls of the preceding completed session. Not built |

## Approved decisions (2026-12-22, Step 1.6.2)

Approved by the product owner. Built in the data layer ([storage.md](storage.md)), with no interface; **not validated on the platform**.

### Synchronization and sessions

| Area | Decision |
|---|---|
| Sync and resumption | PLT-09 and STU-06. Q-25's restriction is superseded |
| Unfinished sessions | One per deck |
| Pausing and ending | Exit, reload and closing only pause. A session ends only by an intentional action: completing it, ending it, or confirming a new one |
| Completion | Needs an intentional action. **Reaching the final card must not complete a session** |
| Attempt | One card in one session, on any device |
| Once only | ~~The first saved assessment of a card in a session stands~~ **Superseded** 2026-12-23 (Q-47): one resolved assessment counts |
| Ids | Unique ids for decks, cards, sessions and writers |
| Card identifiers | A **content version**, changed by every content change, and a separate **learning revision**, changed only when meaning changes |
| Merging | Automatic when safe. Operation replay with writer markers, subject to integrity validation |
| Scheduling across devices | Conservative reconciliation ([rule](learning-model.md#across-devices)) |
| Conflicts | Conflicting changes are preserved, never silently overwritten or discarded |
| Test Artifact | A dedicated **private** Artifact with synthetic data. Public publication is not authorised |

**Gate, met in part:** the basic platform behaviour was [observed](validation.md#cross-device-feasibility-step-162) before synchronization was built. Remaining assumptions: [storage.md](storage.md#unverified-platform-dependencies).

### Storage integrity

| Closes | Decision |
|---|---|
| Q-32 | Completion needs an intentional action (above). Details: Q-39 |
| Q-33 | Attempt, pausing, resumption and ending as above; changed or deleted unanswered cards as in the [session rules](learning-model.md#sessions-skips-and-repeats) |
| Q-34 | Automatic merging, replacing last-writer-wins |
| Q-35 | Save and recovery behaviour approved, except that cleanup and missing-content actions must re-read first, and reset changes as in Q-38 |
| Q-36 | The learning revision stops changed content inheriting old progress |
| Q-37 | Length limits approved, plus 64 characters for ids; enforced in the data layer |
| Q-38 | A confirmed reset keeps every valid card state and history row |
| Retention | Daily rows are kept for the newest **400 distinct study dates** rather than 400 calendar days (amends Q-24). A deleted deck's history is removed only after the user confirms |
| Defects | The nine found in the storage integrity review are to be corrected ([list and corrections](storage.md#integrity-defects-f1-to-f9)) |

### Corrective implementation (2026-12-22, later the same day)

| Area | Decision |
|---|---|
| Storage architecture | **D-06 revised:** writer-isolated documents (revised again 2026-12-23: write-once). Safeguards: content and progress stay separate; no device or instance can overwrite another; delayed and reordered writes are handled, including from successive instances; non-conflicting changes merge automatically; assessments are never double counted; unfinished sessions are kept across devices; stale operations cannot resurrect deleted decks, cards or ended sessions; idle copies are not cleaned up until consolidated and delayed writes cannot cause loss; cleanup is recoverable; storage, document counts and loading are evaluated; unverified guarantees are identified. User experience and data integrity take precedence over backend simplicity |
| Assessment reconciliation | ~~Within a session the first successfully saved assessment of a card stands.~~ **Superseded** 2026-12-23 (Q-47). Across sessions the date rules apply; save arrival time is not the assessment date; ties are broken deterministically |
| Sessions started apart | ~~The first successfully saved stays; the other's assessments become ended history~~ **Superseded** 2026-12-23 |
| Deck deletion | Ask again if relevant changes occurred since the confirmation; stale writes never resurrect |
| Concurrent content edits | Merge independent edits; keep both versions of real conflicts; ask only when safe merging is impossible |
| Skips and completion | Skips are not assessments. Completion is explicit; early ending keeps assessments and is distinct |

This settles Q-40.

## Approved decisions (2026-12-22, Step 1.6.2 QA)

| Closes | Decision |
|---|---|
| Q-42 | Compaction stays disabled until a safe and recoverable strategy is established |
| Q-43 | Keeping every raw assessment without limit is acceptable **during development**. Final production storage should preserve the approved historical analytics without needing every raw assessment indefinitely |
| Q-44 | A deleted deck's data must eventually be physically removed by a safe mechanism. ~~A 30-day recovery period is a candidate~~ **Superseded** 2026-12-23: explicit permanent deletion |
| Q-45 | A question and its answer are one unit when resolving conflicting content edits |
| Q-46 | An unclassified text change resets mastery. Explicitly cosmetic changes keep the approved exception |
| Q-47 (investigation only) | Investigate authoritative ordering of assessment and session saves before proposing a fallback. Settled 2026-12-23, below |

## Approved decisions (2026-12-23, Step 1.6.2 architecture review)

Seven decisions, based on the [platform findings](sync-feasibility.md). Behaviour as built, and its limits: [storage.md](storage.md). They replace earlier rules where marked superseded above.

| # | Closes | Decision |
|---|---|---|
| 1 | D-06 | **Write-once documents.** Every operation has its own document, and retries repeat the same identity and content. No document is overwritten with different facts. Fact ids stay stable through compaction, retries and reconciliation. Content versions and learning revisions stay |
| 2 | Q-47 | **Assessment conflicts** in one session: incorrect before correct; between correct answers, rated before unrated; between ratings, the less favourable; then stable ids. One resolved assessment counts. Device clocks do not order saves. Replaces "first saved" |
| 3 | Q-47 | **Session conflicts:** the unfinished session with more distinct answered cards continues; tie by session id. The other stays in history with its assessments. A completed session does not block an unfinished one, and an ended session is never reopened. Devices converge, with no contradictory permanent choice |
| 4 | Q-42, Q-43 | **Compaction:** immutable checkpoints of at most 200 KiB. Sources are deleted only in favour of checkpoints the same run created and verified. Analytics, retention (200 detailed sessions, newest 400 distinct study dates), mastery and scheduling stay exact. Late facts are kept. A wrong device date is never destructive. **Not approved:** letting a late conflicting answer correct history but not the schedule. Built for testing; activation needs acceptance |
| 5 | Q-44 in part | **Deletion:** hidden at once and recoverable. ~~Purged after a candidate 30 days when expiry is reliably established~~ **superseded** by Q-44 below; an untrusted device clock or inferred lease time never decides. Minimal durable markers; late content is swept; unseen changes need renewed confirmation. History stays unless the user asks for its removal. No promise about platform backups |
| 6 | | **Unsaved work:** best-effort local recovery, separate per workspace, removed once confirmed. Study continues offline. Saving, pending and failed are shown, with Retry and Export. Unconfirmed work is never called saved |
| 7 | Q-41 in part | **E05 and E20 closed** as unnecessary ([reason](sync-feasibility.md#e05-and-e20)). The harness is not repaired or redeployed |

**Not achieved:** folding old answers into totals (part of decision 4) cannot be exact, so it was stopped. An exact compact encoding is used instead ([reason](storage.md#history-folding-stopped)); Q-48 below makes that the approved format.

## Approved decisions (2026-12-23, Step 1.6.2 outstanding decisions)

| Closes | Decision |
|---|---|
| Q-44 | **Explicit permanent deletion** replaces the 30-day policy until a reliable automatic expiry exists. Regular deletion is reversible without a time limit. The user can restore a deleted deck or delete it permanently, which needs a clear confirmation, and a renewed one if unseen changes are found. The deletion marker is stored and verified before content is removed. Stale devices cannot bring the deck back, and late content is swept. History stays unless the user explicitly asks for its removal. No clock decides. [Interface](design.md#deleted-decks-required-not-designed) |
| Q-48 | **Lossless history:** the exact compact format stays. No cut-off after which history is final, and no exception for late answers. The 200 detailed sessions and 400 study dates limit what is shown, not what is stored. Storage is limited and grows with use ([figures](storage.md#measured-cost)) |
| Q-49 | **Conditional activation:** automatic compaction stays off until [platform validation](validation.md#private-maintenance-test) is accepted, which is required before public release. The same applies to permanent deletion. A private test configuration is prepared; nothing is published |

## Step 1.6.2 checkpoint acceptance (2026-12-23)

The product owner accepted the implementation with its disclosed limitations. **This is not production validation.**

| Accepted | Detail |
|---|---|
| The seven architecture decisions, as implemented | [Decisions](#approved-decisions-2026-12-23-step-162-architecture-review); history folding stopped in favour of the lossless format |
| Q-44, Q-48 and Q-49, as implemented | [Decisions](#approved-decisions-2026-12-23-step-162-outstanding-decisions) |
| Residual risk of permanent deletion | A change another device saves between the final check and the stored marker is lost with the deck ([limits](storage.md#deletion-and-permanent-deletion-q-44)) |
| History removal only for permanently deleted decks | A deck that can still be restored keeps its history |

Compaction and permanent deletion stay locked. Before release: [PV-10 to PV-16](validation.md#required-production-validation).

## Future requirements

Approved, not built.

| ID | Requirement | Related |
|---|---|---|
| PRG-08 | Detect progress dated in the future because of a wrong device date, warn the user, and offer a safe way to recover. Scheduling behaviour is unchanged. Detection thresholds and the recovery action are still to be designed; travel across time zones can legitimately put a date one day ahead | P4, PRG-04 |

## Release limitations

| ID | Limitation | Required before publication |
|---|---|---|
| REL-01 | Duplication, generation and saving on a second **paid** account are **not tested** (T-05). No second paid account is available. This is not a pass | The product owner's explicit decision to publish with it untested, or a completed test |

## Out of scope

Document uploads, webpage URL ingestion, collaborative workspaces. Deferred (2026-12-21): deck duplication, Classic card-sequence shuffling.

## Open questions

| ID | Question | Status |
|---|---|---|
| Q-26 | REL-01: publish with paid-account duplication untested? | Deferred until publication; not needed for development |
| Q-39 | Presentation of completion on the study screen: the label and place of the action | Functional rules for skipping and explicit completion approved; presentation open |
| Q-41 | Platform behaviour the storage design relies on | U1 to U6 [examined](sync-feasibility.md#results); remaining [assumptions](storage.md#unverified-platform-dependencies) move to production validation |

Closed on 2026-12-21: Q-01 and Q-02 (duplication workflow approved), Q-03 (MIT license), Q-04 (GitHub `noreply` address), Q-05 (Free account tested; paid account moved to Q-08), Q-07 (no longer needed), Q-06 and Q-08 to Q-16 (Step 1.5.7), Q-17 to Q-25 and Q-27 (Step 1.5.9). Closed on 2026-12-22: Q-28 to Q-31 (Step 1.6.1), Q-32 to Q-38 and Q-40 (Step 1.6.2), Q-42, Q-43, Q-45 and Q-46 (Step 1.6.2 QA). Closed on 2026-12-23: Q-44, Q-47, Q-48 and Q-49.

Proposed detail that no question covered is marked **[P]** in [learning-model.md](learning-model.md) and [storage-analytics.md](storage-analytics.md), for example card field length limits.
