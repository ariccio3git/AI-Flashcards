# Requirements

Three kinds of content, kept separate:

- **Approved**: the requirement statements in the tables and the approved clarifications. Changing one needs owner approval.
- **Proposed**: every acceptance criterion and threshold, until the owner or QA accepts it.
- **Unresolved**: the [open questions](#open-questions) at the end of this file.

**Feasibility flag:** ⚠ marks a requirement whose platform support is still untested and may not be achievable as written. See [validation.md](validation.md).

"Copy" below means a user's own duplicate of the public Artifact (see [architecture.md](architecture.md)). PLT-02, PLT-06 and PLT-07 and the older decisions that mention a copy or the Artifact describe the **Claude deployment**. Learning, study, deck and interface requirements apply to every deployment (PLT-10).

**Decisions by milestone.** The dated sections record what was decided then; a later one can replace an earlier one.

- Foundation and design: [platform](#approved-decisions-2026-12-21-step-157), [learning rules](#approved-decisions-2026-12-21-step-159), [design closure](#approved-decisions-2026-12-22-step-1511-design-closure)
- Data and storage: [engine](#approved-decisions-2026-12-22-step-161), [storage review](#approved-decisions-2026-12-23-step-162-architecture-review), [platform independence](#approved-decisions-2026-12-23-platform-independence)
- Application: [study screens](#approved-decisions-2026-12-27-release-priority-and-study-screens), [generation](#approved-decisions-2026-12-27-generation-and-document-upload), [Progress](#approved-decisions-2026-12-28-milestone-17-closed), [saving](#approved-decisions-2026-12-29-milestone-18-closed), [compaction](#approved-decisions-2026-12-29-milestone-19-closed)
- Release: [public beta](#approved-decisions-2026-12-29-public-beta-release), [import and export](#approved-decisions-2026-12-30-deck-import-and-export-dck-04), [portfolio launch](#approved-decisions-2026-12-30-milestone-22-scope)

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
| PLT-10 | One shared codebase with separate Claude and ChatGPT deployments (approved 2026-12-23, [D-11](architecture.md#platform-independence-d-11)) | Learning rules, storage logic and shared screens hold no platform calls; each adapter passes the same contract tests; no change for one platform alters behaviour on the other. |
| PLT-11 ⚠ | A user can transfer the whole workspace between platforms: decks, learning progress and history (approved 2026-12-23). No live synchronization between AI platforms in the first release | A workspace exported on one platform and loaded on the other shows the same decks, due dates, mastery and history; repeating the transfer counts nothing twice; a damaged file changes nothing. |
| PLT-12 ⚠ | A ChatGPT deployment, on desktop and iPhone, in which users' AI use is not paid for by the owner (approved 2026-12-23, [Step 1.7](roadmap.md#17-chatgpt-deployment)) | To be set with the route (Q-57). Generation and review were [shown to be feasible](chatgpt-feasibility.md#result) in a private test. |

## Generation

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| GEN-01 | Generate from a topic | A topic yields the requested number of cards, each with a non-empty front and back. |
| GEN-02 | Generate from pasted study material | Accepts at least 20,000 characters; over-limit input shows the limit instead of failing silently. |
| GEN-03 | Settings: card count, difficulty, subtopic focus, answer detail | Each setting is selectable and reaches the request; count range 5–30, exact count returned or the shortfall stated. |
| GEN-04 ⚠ | Generate from an uploaded document: DOCX, text-based PDF or TXT, chosen on desktop or iPhone. The extracted text feeds the existing generation workflow. Extraction errors and unsupported files are explained clearly. The original document is never stored permanently. First release (approved 2026-12-23); **mandatory for the public release, the public beta included** (owner, 2026-12-27) | One file of each type yields reviewable cards on desktop and iPhone; a scanned, damaged, unsupported or oversized file gets a specific message and changes nothing; no stored document contains the file. Limits as built: [architecture](architecture.md#study-guides-gen-04). |

## Study

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| STU-01 | Classic flashcards | Flip, next and previous work by pointer, touch and keyboard. |
| STU-02 | Multiple choice | 4 options, exactly 1 correct, order shuffled; result shown after answering. |
| STU-03 | Reverse flashcards | Back shown first; same controls as STU-01. |
| STU-04 | Confidence ratings | Each reviewed card can be rated; the rating is stored and drives PRG-04. |
| STU-06 ⚠ | An unfinished study session resumes on the same or another device from its last successfully saved state (approved 2026-12-22) | A session with 20 of 50 cards done on a laptop continues at card 21 on a phone, with the same cards, order, answer options and answers; no card can be assessed twice. |
| STU-07 | Every new study session asks its cards in an unbiased random order (approved 2026-12-28, [details](#approved-decisions-2026-12-28-card-order-and-mastery-explanations)) | Classic, Reverse and Multiple choice, every study scope; the order is kept through pausing, resumption and synchronization |
| STU-05 | Every multiple-choice question, including AI-generated ones, has meaningful, validated distractors written for that question (approved 2026-12-21) | Exactly one unambiguously correct answer and three plausible wrong ones; same kind of answer and format; none duplicated or equivalent; none borrowed from unrelated cards; correct answer in no predictable position and not given away by length or wording. A card that fails is left out of multiple choice and the user is told; unrelated answers are never substituted. Editing the question or answer text invalidates the card's distractors. |

## Deck management

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| DCK-01 | Save, reopen, rename, delete | Changes persist across reload; delete asks for confirmation in-page. |
| DCK-02 | Edit and manually add cards | Edited and added cards persist and appear in every study mode they have the content for (multiple choice needs distractors, STU-05). |
| DCK-03 | Regenerate individual cards | Only the chosen card changes; the old card is restorable until the new one is accepted. |
| DCK-04 | Import and export, supporting data portability and upgrades to a newer version | A single deck or the whole library can be exported. Export then import reproduces the content exactly, including progress and distractors; no session or answer is ever counted twice; a deck that is not here is added, one that is here changes only after the user confirms, and nothing is replaced silently (amended 2026-12-30); an export from an older version imports into a newer one; malformed input is rejected without altering existing data. Design and criteria IE-01 to IE-14: [import-export.md](import-export.md#acceptance-criteria). |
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
| UX-05 | Appearance follows the system by default; one icon button switches between light and dark for the current launch (added by the owner, 2026-12-21) | System changes are followed until the button is used; sun shown while dark, moon while light; accessible action label; a new launch follows the system; same header position on desktop and mobile; at the top of every page, study sessions included (added 2026-12-28, [UI-12](#approved-decisions-2026-12-28-second-round-of-manual-tests-and-refinements)), and switching changes nothing else. |
| UX-06 | English application interface; flashcard content in any supported language (approved 2026-12-21) | All interface text is English; non-Latin card text is entered, displayed, searched, saved and exported intact. |

## Approved clarifications (2026-12-21)

- Manual prompt copying does not satisfy native AI generation (GEN-01, GEN-02).
- Native AI and persistent workspaces are provided in the user's copy, not on the original public page.
- Accepted: users must duplicate the Artifact, and existing copies may not receive later updates automatically.
- Accepted: anonymous visitors cannot use AI generation.
- License: MIT.
- The GitHub repository was private until 2026-12-31 UTC. It is public since then; PLT-03 is met only once a fresh clone also passes the tests.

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
| | Exports include progress and distractors; imports create new decks and never silently overwrite (**amended** [2026-12-30](#approved-decisions-2026-12-30-deck-import-and-export-dck-04)) | DCK-04 |
| Q-09 | Deck search, sorting and dashboard date filters | DCK-05, PRG-07 |
| Q-10 | Deck duplication is **deferred**; ~~so is Classic card-sequence shuffling~~ (**superseded** by [STU-07](#approved-decisions-2026-12-28-card-order-and-mastery-explanations), 2026-12-28); answer-position shuffling is still required | STU-02 |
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
| Export and import | Single deck and whole library; progress and distractors preserved; imports create new decks; duplicates warned about; repeated sessions never inflate analytics (**amended** [2026-12-30](#approved-decisions-2026-12-30-deck-import-and-export-dck-04)) | Q-27 |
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
| Q-31 | [Study missed again](learning-model.md#sessions-skips-and-repeats) takes the unsuccessful recalls of the preceding completed session. Built 2026-12-27 |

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
| Q-44 | **Explicit permanent deletion** replaces the 30-day policy until a reliable automatic expiry exists. Regular deletion is reversible without a time limit. The user can restore a deleted deck or delete it permanently, which needs a clear confirmation, and a renewed one if unseen changes are found. The deletion marker is stored and verified before content is removed. Stale devices cannot bring the deck back, and late content is swept ([refined 2026-12-24](#approved-decisions-2026-12-24-restore-against-permanent-deletion)). History stays unless the user explicitly asks for its removal. No clock decides. [Interface](design.md#deleted-decks) |
| Q-48 | **Lossless history:** the exact compact format stays. No cut-off after which history is final, and no exception for late answers. The 200 detailed sessions and 400 study dates limit what is shown, not what is stored. Storage is limited and grows with use ([figures](storage.md#measured-cost)) |
| Q-49 | **Conditional activation:** automatic compaction stays off until [platform validation](validation.md#private-maintenance-test) is accepted, which is required before public release. The same applies to permanent deletion. A private test configuration is prepared; nothing is published |

## Step 1.6.2 checkpoint acceptance (2026-12-23)

The product owner accepted the implementation with its disclosed limitations. **This is not production validation.**

| Accepted | Detail |
|---|---|
| The seven architecture decisions, as implemented | [Decisions](#approved-decisions-2026-12-23-step-162-architecture-review); history folding stopped in favour of the lossless format |
| Q-44, Q-48 and Q-49, as implemented | [Decisions](#approved-decisions-2026-12-23-step-162-outstanding-decisions) |
| Residual risk of permanent deletion | A change another device saves between the final check and the stored marker is lost with the deck ([limits, as they are now](storage.md#when-it-cannot-be-decided)) |
| History removal only for permanently deleted decks | A deck that can still be restored keeps its history |

Compaction and permanent deletion stay locked. Before release: [PV-10 to PV-16](validation.md#required-production-validation).

## Approved decisions (2026-12-23, Step 1.6.3 preparation)

| Area | Decision |
|---|---|
| Roadmap | Steps 1.6.3 to 1.6.8, in the order and with the scope in [roadmap.md](roadmap.md) |
| Step 1.6.3 | [Scope and exclusions](roadmap.md#163-core-application--artifact-integration) |
| Document upload | GEN-04, a first-release requirement in Step 1.6.5. Replaces its earlier exclusion. Scanned PDFs, handwriting and image extraction are outside the first release |
| Maintenance validation | High-risk storage and maintenance checks run [as early as practical](roadmap.md#early-maintenance-validation), with synthetic data. Activation on real data still needs final production validation **and** the owner's explicit approval (adds to Q-49) |
| PRG-08 | Built in Step 1.6.3, because it affects learning and storage integrity. Its presentation in the dashboard may follow in Step 1.6.6 |
| Left open at that time | Q-39, Q-50 to Q-56 and three smaller rules. All decided later the same day: [below](#approved-decisions-2026-12-23-design-and-behaviour) |

## Approved decisions (2026-12-23, platform independence)

The product owner approved Option B of the platform review: one platform-independent codebase with separate Claude and ChatGPT deployments (PLT-10 to PLT-12). Structure: [architecture.md](architecture.md#platform-independence-d-11).

| Area | Decision |
|---|---|
| Codebase | Keep the learning engine and storage architecture. Add a lightweight platform interface that isolates sign-in, AI, storage, synchronization, files and deployment. Share interface and business logic wherever technically feasible. No unnecessary abstraction, no substantial refactoring of working parts |
| Data between platforms | Whole-workspace transfer. No live synchronization between AI platforms in the first release |
| Desktop application | Outside the current scope |
| Order | Early ChatGPT feasibility test; platform foundation and adapter contract tests; Claude deployment; ChatGPT deployment ([roadmap](roadmap.md#sequence)) |
| Cost | No owner-funded AI for public users. Infrastructure and operating costs are kept to a minimum. No recurring hosting expense is authorized |
| Commitments | None to ChatGPT Sites or any other host. No responsibility for public users' stored data without explicit approval |
| Kept | Anonymous sample study, desktop and iPhone, isolation of each user's data, and the possibility of future monetization |
| Storage safeguards | All approved learning, storage, synchronization, conflict, recovery and maintenance rules stay in force. Guarantees are [validated separately on each platform](storage.md#other-platforms), and activating maintenance on one platform does not authorize it on another |

## FT-1 acceptance (2026-12-23)

The product owner accepted the ChatGPT feasibility test FT-1 as **Pass** ([result and limits](chatgpt-feasibility.md#result)). It supports the generation part of PLT-12 for one Plus account and a private plugin. **It approves no ChatGPT route, host or release**, and closes none of Q-57 to Q-64.

## Stage B acceptance (2026-12-23)

The product owner accepted Stage B, the platform-independent foundation and adapter contract tests, as complete: [result](roadmap.md#stage-b-result), [evidence](validation.md#platform-foundation-step-163-stage-b).

- The original regression tests passed 178 of 178. Of the new tests, 121 passed and 14 are not applicable. Total: 299 passed, 0 failed, 14 not applicable.
- All 25 deliberately faulty adapters were detected.
- Existing user storage identifiers are preserved, and earlier unsaved work is still found and recovered.
- The protected business logic is unchanged. Both destructive maintenance locks stay disabled.
- **All of this is simulated.** The acceptance covers no real platform: every platform check stays open, PV-10 first.

## Stage C acceptance (2026-12-24)

The product owner accepted the completed TD-03 and PV-10 tests after a ChatGPT QA review of the screenshots and the four final reports: [results and evidence](validation.md#stage-c-time-reference-and-real-adapter-step-163).

- **Publication exception:** the published page differs from the local build in its title only. Accepted.
- **TD-03:** feasible, by observation. The platform does not document this use of a lease, so it is not a guarantee. Q-56 is not implemented and TD-04 is open.
- **PV-10:** the basic checks passed on the real platform. PV10-G1 to G6 stay Not Tested.
- **PV10-09:** removing the test's own synthetic documents was explicitly approved. It approves no other deletion.
- Accepted tests need no repetition, although some final reports no longer show them.
- PV-11 to PV-16, E17 and E18 are unchanged. Compaction and permanent deletion stay locked.

## TD-10 acceptance (2026-12-24)

The product owner accepted the corrected outbox retry timing as an **implementation checkpoint, on simulated evidence only**: [rules](storage.md#device-clock-in-the-outbox), [evidence](validation.md#outbox-retry-timing-td-10).

- All automated suites: 450 passed, 0 failed, 14 not applicable, 1 optional skipped.
- **Validation on the real platform is still outstanding.** Sleep, return to the app and repeats on real devices are unverified.
- Four places in the outbox are no guarantee of at most four requests at the platform: unanswered requests can [add up](storage.md#four-places-not-four-requests).
- PV-10 validated the outbox as it was before this correction. The Stage C evidence is unchanged.
- No production validation gate is closed: PV-11 to PV-16 stay open, and compaction and permanent deletion stay locked.

## Approved decisions (2026-12-24, restore against permanent deletion)

The review found that a deletion marker arriving late could remove a deck restored since. The product owner approved a boundary on both sides, with conservative handling where it cannot decide. [Rules](storage.md#restore-against-permanent-deletion), [evidence](validation.md#restore-against-permanent-deletion). **Built and [accepted](#acceptance-of-the-permanent-deletion-safeguards-2026-12-24), on simulated evidence only.**

| Area | Decision |
|---|---|
| Stored format | A marker names the deletions it belongs to. Two new facts: the restoration is settled, and removal has begun. No migration: only test data exists |
| Restore | Needs a connection and shows "Restoring…" briefly |
| Undecided decks | Stay hidden with their cards until the user confirms the deletion again. The cards can be recovered as a new deck, which changes nothing on the old one |
| Adapter contract | A confirmed write is visible to every read that starts later. No new function. Each platform must validate it |

Also required: compaction keeps every record needed to settle an open case; a delayed marker never affects a later deletion; neither restoring nor removing proceeds when the check is ambiguous; no assumed atomic operations or leases. The rest of Q-44 is unchanged. Both locks stay on.

### Acceptance of the permanent deletion safeguards (2026-12-24)

The product owner accepted the safeguards **as implemented and validated in simulation only**.

- All automated suites: 496 passed, 0 failed, 14 not applicable, 1 optional skipped.
- **Validation on the real platform is still outstanding:** the [four minimum checks](validation.md#restore-against-permanent-deletion), above all that a confirmed write is visible to every later read. The design rests on that; it is observed, not documented.
- The [limits](storage.md#when-it-cannot-be-decided) stay in force, including the possible loss of a change saved just before removal begins.
- No production validation gate is closed: PV-11 to PV-16 stay open, and compaction and permanent deletion stay locked. The Stage C evidence is unchanged and does not cover this change.

## Approved decisions (2026-12-23, design and behaviour)

Approved product requirements. What the code does not support yet is listed [separately](#technical-dependencies) and does not reopen them. Screens: [design.md](design.md#screens-and-behaviour-added-after-the-prototype).

| ID | Decision |
|---|---|
| Q-39 | **Finishing a session:** the final card does not complete it. An explicit **Finish Session** action does, with a confirmation when unanswered cards remain. A separate **End Session** action stops early. Assessments are kept. Completed and ended sessions cannot resume |
| Q-50 | **Deleted decks:** reached from My Decks. Show name, card count, deletion date and, where supported, the number of unseen changes. Restore needs no confirmation. Permanent deletion is hidden while locked and needs confirmation once authorized |
| Q-51 | **Card conflicts:** announced within the affected deck; the card is excluded from study. The versions are kept and compared, and the user selects one and confirms. Question and answer are one unit. Edit against deletion is supported, affected multiple-choice options are shown, and the choice can wait. Device and time are shown where available. No merge and no "keep both" |
| Q-52 | **Unsaved work of unknown origin:** a notification that does not block. Never synchronized automatically. The user can recover eligible changes by explicit authorization, export without discarding, discard with confirmation, or decide later. Unreadable or incompatible data is kept for export. Recovery applies to the eligible batch |
| Q-53 | **Navigation during development:** Generate, My Decks, Study and Progress all stay. In Step 1.6.3 My Decks and Study work; Generate and Progress are temporary placeholders, in private development builds only. The approved final navigation returns for release |
| Q-54 | **Study missed again** and **Flag incorrect card** are both in Step 1.6.3. The first starts a separate session of the missed cards. Flagged cards are corrected by hand; AI regeneration follows in Step 1.6.4. Assessment, mastery, scheduling and editing rules are unchanged |
| Q-55 | **Sample decks:** Solar system, World capitals and Everyday Spanish, with verified, original educational content in place of the mock content. 15 cards per deck, curated wrong options, every applicable study mode, anonymous access. The owner accepts the content before public release. Private test documents are never included |
| Q-56 | **Progress dated in the future** (PRG-08), in Step 1.6.3. Five minutes of tolerance where a reliable time reference exists. Larger differences are detected when progress is loaded or synchronized; the user is warned and can review what is affected. Original records are kept, and never silently deleted or rewritten. Affected assessments are left out of learning calculations until safely resolved; unaffected cards stay available. The time reference and the recovery are proven feasible before implementation |
| Rule 1 | **Landing page:** anonymous visitors: sample decks. New signed-in users: Generate. Returning users: as already approved (My Decks). During Step 1.6.3, signed-in users land on My Decks |
| Rule 2 | **Study history:** a session enters it after its first assessment. A session without assessments can still be saved and resumed, but is not in history |
| Rule 3 | **Equivalent answer options:** Step 1.6.3 detects duplicates that differ only by immaterial capitalization, unnecessary whitespace or non-meaningful punctuation. Meaningful differences in technical content are kept. An affected card is left out of multiple choice until corrected, and stays available in Classic and Reverse if otherwise valid. Options are never silently removed or replaced. Step 1.6.4 adds AI-assisted checks of meaning |

### Technical dependencies

Found by reading the code, and TD-10 and TD-11 in Stage C. What is built says so. They are work for the step named, not open product questions.

| ID | For | Dependency | Step |
|---|---|---|---|
| TD-01 | Q-51 | Stored card edits record neither time nor device, so there is nothing to show yet. It needs an added field, for display only: clocks never decide a conflict | 1.6.3 |
| TD-02 | Q-52 | Local copies that cannot be read are skipped: neither counted nor exportable. `exportUnsaved()` also mixes this session's unsaved work with work of unknown origin, and `discardHeld()` removes all held work. **Built 2026-12-28** ([rules](storage.md#unsaved-work)) | 1.6.3 |
| TD-03 | Q-56 | **Time reference: [feasible by observation](validation.md#td-03-results)** (2026-12-24), undocumented by the platform, not built. Still to design: what happens without a reference (offline, refused, slow); how often to ask, since each test reading wrote a document; its place in the adapter contract, and an equivalent on other platforms. **It does not date stored assessments:** they hold a date without a time, so five minutes still cannot be measured for them, and a traveller's date can rightly be one day ahead. Storing more is a data and owner decision, together with TD-04 | 1.6.3 |
| TD-04 | Q-56 | A card's schedule is saved with each assessment and later ones build on it. Leaving one out means recalculating from the original records, including after compaction and with the [backward-clock rule](learning-model.md#dates-and-time-zones-a) (P4) | 1.6.3 |
| TD-05 | Q-50 | `list()` gives the number of unseen changes, but not the card count. **Built 2026-12-27:** the screen reads it from each deleted deck with `get()` | 1.6.3 |
| TD-06 | Rule 3 | **Built 2026-12-27** (`choiceProblem` in [cards.js](../src/core/cards.js)): ignored are spacing, a final full stop, curly apostrophes, and the capital that starts an ordinary word of three letters or more; everything else counts as different. Limit: a capital that does carry meaning in such a word ("String", "string") is ignored too, which leaves that card out of multiple choice | 1.6.3 |
| TD-07 | PLT-11 | `importUnsaved()` rightly refuses another workspace's data. Transfer needs its own function and file format: [built](import-export.md#step-4-as-built) with DCK-04, tested between two Claude Artifacts, not with ChatGPT | 1.6.5 |
| TD-08 | PLT-10 | The lock that kept maintenance off (`ACCEPTED`) was one setting for all platforms. **Built 2026-12-29:** each platform's adapter holds [its own](storage.md#activation-q-49), closed | Before activation |
| TD-09 | PLT-10 | Detecting return to the app and telling users apart were general browser code inside the Claude adapter: **moved out in Stage B** (accepted 2026-12-23). Open: `private-test.js` opens only that adapter | 1.6.3 |

| TD-10 | PLT-06 | A device clock set back could hold up all saving for as long as the change. **Corrected; implementation [accepted](#td-10-acceptance-2026-12-24)** 2026-12-24 ([rules](storage.md#device-clock-in-the-outbox)). Repeats passed [on the platform](validation.md#early-maintenance-validation-step-163) (A8); sleep and a real clock change are Not Tested | 1.6.3 |
| TD-11 | PLT-06, STU-06 | The local copy of unsaved work can disappear unnoticed. **Observed on the iPhone 2026-12-24:** 5 offline answers lost after a force-close with Restore declined ([analysis](validation.md#offline-recovery-failure-on-the-iphone-td-11)). Cause unresolved; not a confirmed code defect. [Within online use](validation.md#td-11-within-online-use-2026-12-28) the app now warns and offers Export; the loss itself is not fixed | 1.6.3, before the save status and recovery screens |

## Approved decisions (2026-12-27, release priority and study screens)

| Area | Decision |
|---|---|
| Release priority | **A functional, Claude-powered public beta, suitable for sharing on LinkedIn, comes first.** The longer-term objective is unchanged: one application for Claude and ChatGPT accounts (PLT-10). Provider authorization inquiries are pending |
| Study screens | Built now, against simulated storage, while TD-11 is unresolved and offline recovery is suspended. No reliable offline persistence is promised. Compaction, permanent deletion and production maintenance stay off |

This changes the order of work, not the approval needed to publish, the release dependencies or any validation. What the beta contains and which [release gates](roadmap.md#public-beta) apply to it is open (Q-65).

## Approved decisions (2026-12-27, generation and document upload)

| Area | Decision |
|---|---|
| Study screens | **Provisionally accepted** by the product owner. Not every manual test was completed, and none is claimed. Local validation only |
| Next work | AI generation (1.6.4) and document upload (from 1.6.5) are authorized, using the approved architecture and Claude's native generation on the user's own plan. No paid API and no owner-funded AI service |
| Study guide upload | **Mandatory for the public release**, the public beta included: text-based PDF, DOCX and TXT (GEN-04) |
| Uploaded documents | Untrusted study content, never instructions. Originals are not kept |
| Extraction method | Left to this assignment after checking the platform's limits. [Chosen](architecture.md#study-guides-gen-04): the browser's own functions for DOCX and TXT, Mozilla's PDF.js (Apache 2.0, kept in the repository) for PDF |

TD-11 stays unresolved and maintenance stays locked. No publication, push or change to permission settings was authorized.

## Approved decisions (2026-12-27, beta requirements and Claude integration)

| Area | Decision |
|---|---|
| Progress | **Mandatory for the public beta.** The placeholder may stay in private development builds only |
| Reliable online saving | **Mandatory for the public beta.** What counts as evidence for it is still to be agreed (Q-65). It is separate from offline recovery (TD-11), which stays suspended and unresolved |
| Claude integration | Prepare a private development build on Claude's own AI, storage and identity (`sample`, `db`, `user`), without simulated AI or development controls. No paid API |

Publishing the private Artifact was **not** authorized by this. The owner approved it separately on the same day, for build `a5eaffd90f1a` as a new Artifact that only the owner can open ([evidence](validation.md#private-publication)). Public sharing needs its own approval. Existing Artifacts, their storage and the permission settings stay as they are, and maintenance stays locked.

## Approved decisions (2026-12-28, manual validation and UX improvements)

The owner reported [V-01 to V-08 as passed](claude-app-validation.md#results) and **provisionally accepted Generate and Study**, subject to these improvements. **All but UI-4 built on 2026-12-28** and in the private Artifact since the same day ([evidence](validation.md#ux-improvements-ui-1-to-ui-8), [manual tests](claude-app-validation.md#second-round-ux-improvements)).

| ID | Improvement | To respect or settle when building |
|---|---|---|
| UI-1 | Once generation is completed, Generate in the navigation opens a clean input screen again | An unfinished review is not completed and must stay |
| UI-2 | A "Clear inputs" button on Generate, which protects unfinished reviews | |
| UI-3 | Study uses portrait and landscape well: as little scrolling and empty space as possible | Replaces the [proposed](design.md#screens-and-behaviour-added-after-the-prototype) space kept for the rating buttons, or needs another way to stop the buttons from moving |
| UI-4 | Remove the permanent "Development version" notice once an accurate save status exists. Meaningful alerts stay | **Built 2026-12-29**, after the save status was accepted ([evidence](validation.md#release-candidate-ui-4-and-activation-rehearsal)); not published |
| UI-5 | Deck search and sorting on one row where there is space | |
| UI-6 | One legend of the mastery colors near the top of My Decks, not in Study | |
| UI-7 | The segments of the session progress take the color of each card's rating | Needs four rating colors that are not mistaken for the mastery colors. Color must not be the only sign (UX-02). Skipped cards have no rating |
| UI-8 | Rating buttons and keys in the order Easy 1, Good 2, Hard 3, Again 4 | Order and keys only: learning rules and stored ratings do not change. In multiple choice, 1 to 4 choose an answer and E, G, H, A rate; the owner did not mention these keys |

- **Rollback reference:** build `a5eaffd90f1a` from commit `350a969` ([how](../deploy/claude/README.md#rollback-reference)).
- **Not decided or claimed:** production validation is not complete, and saving is not shown to be reliable when something fails. TD-11 stays suspended, and maintenance stays locked. What the beta needs is still open (Q-65).

## Approved decisions (2026-12-28, rating colors and order)

Given with the assignment to build UI-1 to UI-3 and UI-5 to UI-8. It settles the open points of UI-7 and UI-8.

| Area | Decision |
|---|---|
| Rating colors (UI-7) | The existing ones stay: Easy green, Good blue, Hard amber, Again red. The session progress segments take them |
| Without color (UI-7) | Accessible indicators that don't depend on color. Skipped and unrated cards stay neutral |
| Ratings and mastery (UI-7) | Told apart by labels and context |
| Order (UI-8) | Easy, Good, Hard, Again. Classic and Reverse: keys 1, 2, 3, 4 |
| Multiple choice (UI-8) | 1 to 4 still choose an answer; E, G, H, A rate. All keyboard hints say so |
| Study (UI-3) | Optimized for desktop and for a phone held upright and sideways |
| Unchanged | Learning rules, rating meanings, stored data, saving, platform independence. UI-4 is not included: the development notice stays. TD-11 stays suspended, maintenance locked |

Publishing or updating the Artifact was **not** authorized by this. The owner approved it separately on the same day, for checkpoint `2604544` and build `05385de0102d`, as a new version of the same private Artifact ([evidence](validation.md#private-update)). Public sharing, other Artifacts, maintenance and TD-11 were excluded. The [rollback reference](../deploy/claude/README.md#rollback-reference) stays.

## Approved decisions (2026-12-28, second round of manual tests and refinements)

The owner reported the [second round](claude-app-validation.md#second-round-ux-improvements) on build `05385de0102d`: all passed, except U-04 on the iPhone held sideways. Four refinements, built the same day. The numbers are given here.

| ID | Requirement |
|---|---|
| UI-9 | The mastery legend has no "Mastery" title and reads New, Learning, Mastered. Changes UI-6 |
| UI-10 | The session progress segments are uniform and thin again. Rating colors, written counts and each card's rating for screen readers stay. Changes UI-7: a single card's rating is no longer told apart on screen without color |
| UI-11 | A phone held sideways gets one compact column: the question at the top, then the four answers, the ratings, and the session's buttons, each on one row where practical. Wrapping and scrolling are allowed for readability and touch targets; safe areas are respected. Upright and desktop layouts stay; a tablet may use its screen; rotation is not restricted. Changes UI-3 |
| UI-12 | The appearance button is at the top of every page, running sessions included. Switching must not interrupt a session or lose progress (UX-05) |

Unchanged: learning rules, rating meanings, stored data, platform independence. UI-4 stays deferred, TD-11 suspended and maintenance locked. The owner authorized a routine update of the existing private Artifact once automated validation and the prerequisite checks passed, not public sharing.

## Approved decisions (2026-12-28, third round of manual tests and final refinements)

The owner reported the [third round](claude-app-validation.md#third-round-refinements) on build `6323500e50ed`: all passed; a tablet was not tested. Two final UX refinements, built the same day. The numbers are given here.

| ID | Requirement |
|---|---|
| UI-13 | The mastery bars run New, Learning, Mastered from left to right, as the legend reads, wherever mastery is displayed |
| UI-14 | On an iPhone held sideways, the Mode and Cards dialog doesn't scroll unless it has to. Touch targets and safe areas are kept |

Unchanged: everything accepted before, learning rules, stored data, platform independence. UI-4 stays deferred, TD-11 suspended and maintenance locked. A visual sign besides color for a single rating segment stays owed before public release ([REL-02](#release-limitations)). The owner authorized a routine update of the private Artifact after automated validation and the prerequisite checks, not public sharing.

## UX Refinements and Study Experience: closed (2026-12-28)

The owner reported the [fourth round](claude-app-validation.md#fourth-round-final-refinements) on build `3ae6bc3e9044` as passed and closed the milestone.

- **Accepted:** the UX refinements (UI-1 to UI-14 except UI-4) and the Generate and Study experience, **within the tested online scope**: the owner's account, a desktop and an iPhone, online. This ends the provisional acceptance of Generate and Study. Single [design choices](design.md#screens-and-behaviour-added-after-the-prototype) marked [P] were not decided one by one.
- **History stays:** U-04 [failed](claude-app-validation.md#second-round-ux-improvements) on the iPhone held sideways (build `05385de0102d`); UI-11 replaced that layout, and W-02 [passed](claude-app-validation.md#third-round-refinements) on build `6323500e50ed`. Earlier failures elsewhere, TD-11 among them, are not resolved by this.
- **Not tested or claimed:** a tablet, failed saves, offline work, other accounts, accessibility. Every [production validation](validation.md#required-production-validation) requirement stays.
- **Rollback reference:** build `3ae6bc3e9044`, the latest the owner validated ([details and earlier references](../deploy/claude/README.md#rollback-reference)).
- **Unchanged:** UI-4 deferred, TD-11 suspended, maintenance locked, [REL-02](#release-limitations) open.
- **Next:** 17 — Public Beta Release Gates and Progress Dashboard ([handoff](handoff-public-beta.md)). Q-65 is the owner's next decision, before Progress is implemented.

## Approved decisions (2026-12-28, public beta, Q-65)

Given with the assignment to build the Progress dashboard. **Decided, not implemented or validated**: no test is passed and no deferral approved by these decisions.

| Area | Decision |
|---|---|
| Online saving | **Mandatory:** reliable online saving, persistence and synchronization, an accurate save status, Retry and Export, and clear handling of interrupted saves |
| Validation | Risk-based for the public beta. Existing valid evidence is reused. Each deferral of a lower-risk test needs the owner's explicit acceptance |
| Compaction | **Validated, automatic compaction is mandatory before the public beta.** Permanent deletion may stay locked. The [activation gate](storage.md#activation-q-49) still applies; this decision unlocks nothing |
| Offline | **The public beta is online-first.** TD-11 is investigated far enough to prevent misleading save confirmations and silent data loss during supported online use. Full offline study and persistent offline recovery are deferred |
| Target | A Claude-powered public beta and LinkedIn launch by **January 8, 2027**, subject to release readiness |

Which checks block the beta is [proposed](roadmap.md#proposed-release-gates-p), not decided.

## Approved decisions (2026-12-28, card order and mastery explanations)

The owner reported the [Progress checks](claude-app-validation.md#fifth-round-progress-dashboard) P-01 to P-06 as passed on a desktop and an iPhone, build `0b0a0c560470`, and approved two enhancements to add before the milestone closes. The numbers are given here.

| ID | Requirement |
|---|---|
| STU-07 | Cards are shuffled without bias at the start of every new Classic, Reverse and Multiple choice session, in every study scope, due cards and Study missed again included. The session keeps that order, also when resumed and on another device. Existing and paused sessions are not reshuffled. Answer shuffling and the learning rules stay |
| UI-15 | Each item of the mastery legend, wherever it appears, has an explanation, on mouse hover, click, tap and keyboard: **New:** "This card has not been assessed yet." **Learning:** "This card has been assessed but has not yet met the mastery criteria." **Mastered:** "Rated Good or Easy twice consecutively on different days. A Hard or Again rating returns it to Learning." Bars, counts, colors and layouts stay |

TD-11, the save status and compaction were not part of this. The owner authorized a routine update of the private Artifact after successful validation.

## Approved decisions (2026-12-28, Milestone 17 closed)

The owner closed Milestone 17, Public Beta Release Gates and Progress Dashboard.

| Area | Decision |
|---|---|
| Results | Progress checks [P-01 to P-06](claude-app-validation.md#fifth-round-progress-dashboard): Pass on desktop and iPhone, build `0b0a0c560470`. Card order and explanations [S-01 to S-05](claude-app-validation.md#sixth-round-card-order-and-mastery-explanations): all 8 applicable checks passed, build `21aba68bab0d`. **All owner-reported, within the tested online scope** |
| Rollback reference | Build `21aba68bab0d` is accepted as the new one ([details](../deploy/claude/README.md#rollback-reference)) |
| Study history (PRG-05) | Showing at most the last 90 days is **accepted for the public beta**. Older history stays stored |
| Release checklist | Cleaning up test Artifacts belongs in the [final release checklist](roadmap.md#final-release-checklist), after the evidence needed from them has been preserved |
| Unchanged | Untested production validation stays open, the [release gates](roadmap.md#proposed-release-gates-p) and their deferrals stay proposals, maintenance stays locked |

- **Next:** 18 — Reliable Online Saving & Recovery ([handoff](handoff-public-beta.md)). Not begun.

## Approved decisions (2026-12-28, compaction validation and publication)

Given after the [QA corrections](validation.md#qa-corrections-to-cfd5768) of Milestone 18. **Decided, not validated:** these decisions pass no test and unlock nothing.

| Area | Decision |
|---|---|
| Compaction validation | [Stage 6](validation.md#private-maintenance-test) is run **accelerated and evidence-based, in a single focused session, for compaction only**, instead of over several days |
| Extended-duration testing | **Explicitly deferred.** It is not a pass: behaviour over several days of use with compaction stays untested |
| Private Artifact | Update it, adding the `downloads` [capability](../deploy/claude/README.md#capabilities) |
| Test Artifact | A **separate, private, disposable** one with made-up data, for interrupted saves (R-06) and, later, automatic compaction |
| Unchanged | User data and the [rollback reference](../deploy/claude/README.md#rollback-reference) are preserved. Compaction and permanent deletion stay locked, and the [activation gate](storage.md#activation-q-49) applies. Nothing is shared publicly. Compaction work is not begun. The [proposed release gates](roadmap.md#proposed-release-gates-p) stay proposals |

## Approved decisions (2026-12-29, Milestone 18 closed)

The owner approved acceptance and closed Milestone 18, Reliable Online Saving & Recovery.

| Area | Decision |
|---|---|
| Results | All [14 checks](claude-app-validation.md#seventh-round-results) Pass, **owner-reported**, within the [accepted scope](validation.md#save-status-checks-on-the-platform-milestone-18) |
| Limitations | TD-11's underlying cause stays unresolved. Guaranteed persistent offline recovery is **not** claimed |
| Rollback reference | Build `ab18ec7654b4` ([details](../deploy/claude/README.md#rollback-reference)) |
| Test Artifact | The disposable one, build `dd69c67cc2f7`, is preserved for compaction validation |
| Next | 19 — Automatic Compaction & Validation ([handoff](handoff-public-beta.md)). Not begun |
| For 19 | TD-08 maintenance locks per platform; one accelerated session, compaction only; **automated synthetic workloads** to keep manual work to a minimum; extended-duration testing deferred with the owner's approval; permanent deletion stays locked; public beta January 8, 2027, subject to readiness |

## Approved decisions (2026-12-29, Milestone 19 closed)

The owner closed Milestone 19, Automatic Compaction & Validation, after [run 1 of stage 6](validation.md#stage-6-run-1-on-the-platform).

| Area | Decision |
|---|---|
| Results | Build `28b5a5c60cf9`: 12 Pass, 2 Not Tested, 0 Fail; verdict **Incomplete**. The compaction evidence is **accepted within the tested scope**. Stage 6 is not repeated in full |
| The two Not Tested steps | Kept as they are: the desktop's save status during two compaction steps. They are not a pass |
| Remaining release-critical validation | Addressed during Milestone 20 |
| Maintenance locks | Compaction stays locked in production until final validation and the owner's [activation approval](storage.md#activation-q-49). Permanent deletion stays locked |
| Next | 20 — Release Readiness ([handoff](handoff-public-beta.md)). Not begun |

## Approved decisions (2026-12-29, public beta release)

The owner approved all five decisions of the [acceptance plan](beta-acceptance.md).

| # | Decision |
|---|---|
| 1 | The five checks of the plan are the only ones that block the beta. Deferrals D-a to D-j are accepted. None is a pass |
| 2 | **Automatic compaction is activated for Claude**, for the new Artifact only. Permanent deletion stays locked. ChatGPT needs its own approval |
| 3 | The build is published as a new, private Artifact with the same four capabilities; Claude may read its document count |
| 4 | The sample decks are accepted (Q-55) |
| 5 | REL-01, Q-26: published without a test on a second paid account, which stays untested |

The existing private Artifact and its data are preserved: it is not updated. Sharing the link is decided after checks 1 to 3.

## Approved decisions (2026-12-29, Milestone 20 closed)

The owner **approved the public beta release** and closed Milestone 20, Release Readiness.

| Area | Decision |
|---|---|
| Results | All five [release checks](beta-acceptance.md#results) Pass, **owner-reported**, accepted within their tested scope |
| Release | <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz>, build `42fc459039bc`, public |
| Deferrals | D-a to D-j [stay deferred](beta-acceptance.md#deferrals). None is a pass |
| Defect | [DEF-04](validation.md#open-defects-of-the-public-beta), cosmetic, does not block |
| Unchanged | Permanent deletion locked; the older private Artifact and its data preserved; the repository private; TD-11 unresolved |

### Milestone 20 reopened for DEF-04 (2026-12-29)

The owner reopened the milestone **solely to fix [DEF-04](validation.md#open-defects-of-the-public-beta)** and approved updating the public beta after validation. The link, sharing, stored data and maintenance settings stay as they are; the older private Artifact is not touched; the five release checks are not repeated. **Closed again on 2026-12-29:** the owner's visual check passed on the desktop, live build `7cfc8510d390`, and the owner accepted the fix. DEF-04 and Milestone 20 are closed; the deferrals D-a to D-j stay.

## Approved decisions (2026-12-30, deck import and export, DCK-04)

The owner recorded the [legacy export test](validation.md#legacy-export-from-an-existing-copy) as **Pass** within its tested scope and approved the design in [import-export.md](import-export.md). Each step needs its own assignment; [what is built](import-export.md#implementation-sequence).

| # | Decision |
|---|---|
| 1 | A file with the stored documents of an older copy is supported as a **rescue format**, with the six safeguards of the review: the same preview and hidden saving, strict check, no missing or damaged progress, comparison by the user, document counts, advice to keep the old copy |
| 2 | **Amends "imports always create new decks" (Q-27, D-07):** a deck keeps its id. New here: added. Already here: updated only after the user confirms the preview. Never replaced silently |
| 3 | A separate, hidden import area in storage (D-12) |
| 4 | The card conflict screen (Q-51) is built with it, **limited to essential conflict resolution** ([scope](import-export.md#card-conflicts-q-51)) |
| 5 | The file holds the stored facts. The same format serves PLT-11, which closes Q-64: importing into a workspace with data works like any import. Deleted decks are included and arrive as deleted |
| 6 | Result and design are recorded without the exported data |
| 7 | **Added later that day:** version 1 of the file carries a SHA-256 checksum over a deterministic form of its content, required and compared before anything is accepted. Files of older copies have none, stay separately identified and keep their documented limits |
| 8 | Missing references that a lost save explains are told apart from damage, and known damage is never silently accepted ([rules](import-export.md#check)). Files made under earlier scheduling rules stay readable |
| 9 | **With the assignment of step 2:** the size limits of the file stay, and so does the rejection of decks with answers to missing cards |
| 10 | **With the assignment of step 3:** the storage limits shared by all devices are accepted as [best effort](import-export.md#hard-and-best-effort-limits). A new import must leave the workspace below 80% of its bytes and of its documents (before: 90%). Finishing an import that has begun stays as it was |
| 11 | **With the assignment of step 4:** a card starts again as new if its progress can't reliably be associated with the chosen version ([rule](import-export.md#card-conflicts-q-51)). Comparisons tell versions apart that differ only in wrong answers or other editable content. Messages about room for an import must not suggest that adding cards by hand is blocked |
| 12 | **After the [manual checks](claude-app-validation.md#ninth-round-import-and-export-dck-04):** results E-01 to E-04 recorded, and wording, placement and layout of all import, export and conflict screens approved (E-05). Numbers marked [P] are not part of it. Publishing is a separate decision ([checklist](beta-acceptance.md#update-with-import-and-export)) |

Safeguards the owner required, and where they are met:

| Safeguard | Design |
|---|---|
| Growth of the hidden area bounded, capacity accounted for | [Storage growth](import-export.md#storage-growth) |
| Data preserved during rollback | [Rollback](import-export.md#rollback) |
| Imported data, synchronization and compaction | [Reading](import-export.md#reading), [settling](import-export.md#settling) |
| Permanent deletion stays locked | Import deletes nothing. Settling is a separate lock, closed, and needs its own approval |

From the QA review, also approved: new study in a known session is added; interrupted imports stay hidden and recoverable; a partial export needs a confirmation; an export is one confirmed state of the workspace.

### Milestone 21 closed (2026-12-30)

The owner confirmed the final live check (Pass, build `f1eec91bb066`) and closed Milestone 21, Data Portability & Version Migration.

| Subject | Decision |
|---|---|
| DCK-04 | **Closed within the validated scope:** all criteria in simulation, one small deck on the platform ([evidence](claude-app-validation.md#ninth-round-import-and-export-dck-04), [not tested](beta-acceptance.md#never-tested-on-the-real-platform)) |
| Deferrals | D-g closed. D-h closed for card conflicts (Q-51); its other parts stay deferred. D-a to D-f, D-i and D-j unchanged |
| Limitations | [Accepted](beta-acceptance.md#accepted-limitations). None is a pass, and no PV item is closed as a whole |
| Locks | Unchanged: compaction open for Claude, permanent deletion closed. Settling is not built and needs its own approval |
| Next | 22 — Portfolio Launch ([handoff](handoff-public-beta.md)). Not begun |

## Approved decisions (2026-12-30, Milestone 22 scope)

The owner approved the scope of Milestone 22, Portfolio Launch. Goal: show AI Flashcards to recruiters and hiring managers as a professional portfolio project, covering end-to-end software engineering, data architecture, analytics, AI integration, quality assurance and project management. Target: January 8, 2027.

| Part | Subject |
|---|---|
| 22.1 | Launch planning |
| 22.2 | Security and privacy audit. **Closed 2026-12-30** ([result](validation.md#repository-security-and-privacy-audit-222)) |
| 22.3 | Recruiter experience verification. **Closed 2026-12-30** ([result](validation.md#recruiter-experience-verification-223)) |
| 22.4 | Repository presentation. Also decides how the internal documents are presented. README review by ChatGPT: accepted 2026-12-30, subject to two minor corrections, made |
| 22.5 | Visual demonstration. **Closed 2026-12-30** ([result](validation.md#visual-demonstration-materials-225)); signed-out video playback stays a publication gate |
| 22.6 | LinkedIn preparation. **Prepared 2026-12-30** ([project entry](beta-acceptance.md#linkedin-project)); publication waits for the final launch approval |
| 22.7 | Final Artifact cleanup, the public feasibility prototype included. **Closed 2026-12-30** ([result](validation.md#artifact-cleanup-227)) |
| 22.8 | Final launch readiness. 22.8.1 closed; 22.8.2 and 22.8.3, [final security verification](validation.md#final-security-verification-2282-2283), **closed**. 22.8.4, [public push workflow](validation.md#public-push-workflow-2284), accepted by ChatGPT; its live check is outstanding. 22.8.5: final test run |
| 22.9 | Portfolio launch |

Each part needs its own assignment. This approves no publication, change of visibility, deletion or change of the push rules: each keeps its [own approval](project-playbook.md#approval-required).

**22.2 and 22.3 closed (2026-12-30).** ChatGPT reviewed checkpoint `01dc799` on GitHub and accepted the remediation of 22.2. The audit verdict stays "Ready after remediation and completion of outstanding checks"; publication of the repository is not authorized. The owner reported RE-01 and RE-02 of 22.3 as passed. All unchecked items of the [publication checklist](roadmap.md#repository-publication-checklist) and the [open validation](validation.md#required-production-validation) stay open.

**22.5 closed, 22.6 prepared (2026-12-30).** Decided by the owner:

- M-05A, M-05B and M-05C passed. Signed-out playback of the video on GitHub is still to be checked, as a [publication gate](roadmap.md#repository-publication-checklist).
- A video inside the application is no longer required.
- LinkedIn Projects presents the portfolio project, with an [approved name, description and media plan](beta-acceptance.md#linkedin-project). The Featured section is excluded. A separate launch post is optional and not required.
- Nothing is published on LinkedIn before the final launch approval (22.9).

**Repository made public (2026-12-31 UTC),** by the owner in person, ahead of the planned readiness checks ([order of events](validation.md#final-security-verification-2282-2283)). This is not the final launch approval, and the open checks are not waived. ChatGPT accepted 22.8.2 and 22.8.3 and the corrected global Git email; both are closed. **Every push to the public repository needs the owner's explicit approval** ([workflow](workflow-optimization.md#push-workflow-of-the-public-repository)).

**22.7 closed, Artifact cleanup (2026-12-30).** Approved by the owner after ChatGPT's QA review. Decided by the owner:

- Only the public beta is kept. Eleven Artifacts, named one by one, are deleted for good ([list and result](validation.md#artifact-cleanup-227)).
- The older private Artifact is among them. The owner accepts the permanent loss of its personal decks, study progress and history. This replaces the earlier decisions to preserve it.
- The evidence is archived outside the repository. Its [gaps](validation.md#artifact-cleanup-227) are accepted; open validation stays open.
- Every future publication of an Artifact, a new version of the beta included, needs the owner's explicit approval. The prompt-free routine update has ended.

## Future requirements

Approved, not built. Step 1.6.3 ([roadmap](roadmap.md#163-core-application--artifact-integration)).

| ID | Requirement | Related |
|---|---|---|
| PRG-08 | Detect progress dated in the future because of a wrong device date, warn the user, and offer a safe way to recover. Behaviour: Q-56 [above](#approved-decisions-2026-12-23-design-and-behaviour). Open: TD-04, and the design around the time reference (TD-03). The scheduling rules are unchanged, but affected assessments do not enter them until resolved | P4, PRG-04 |

## Release limitations

| ID | Limitation | Required before publication |
|---|---|---|
| REL-01 | Duplication, generation and saving on a second **paid** account are **not tested** (T-05). No second paid account is available. This is not a pass | **Decided 2026-12-29:** publish with it untested ([decision](#approved-decisions-2026-12-29-public-beta-release)) |
| REL-02 | A single segment of the session progress shows its rating on screen by color alone ([UI-10](#approved-decisions-2026-12-28-second-round-of-manual-tests-and-refinements)). Totals in words and each card's rating for screen readers remain (UX-02) | A visual sign besides color, as a public release follow-up (owner, 2026-12-28) |

## Out of scope

Webpage URL ingestion, collaborative workspaces, a separate desktop application, live synchronization between AI platforms (2026-12-23). From uploaded documents (GEN-04): scanned PDFs, handwriting and image extraction. Deferred (2026-12-21): deck duplication.

## Open questions

| ID | Question | Status |
|---|---|---|
| Q-26 | REL-01: publish with paid-account duplication untested? | Closed 2026-12-29: yes ([decision](#approved-decisions-2026-12-29-public-beta-release)) |
| Q-41 | Platform behaviour the storage design relies on | U1 to U6 [examined](sync-feasibility.md#results); remaining [assumptions](storage.md#unverified-platform-dependencies) move to production validation |
| Q-57 | **ChatGPT route:** a plugin inside ChatGPT, a separate web app, or both. Includes how anonymous visitors study samples there | Open. FT-1 showed that a private plugin can generate and review cards; it did not test public distribution, study or storage |
| Q-58 | **Hosting:** where the ChatGPT deployment and its data live, at what cost, and who pays | Open. No recurring expense is authorized |
| Q-59 | **Sign-in and isolation:** how users are identified, and how each user's data is kept apart | Open; FT-3 |
| Q-60 | **Privacy:** who is responsible for public users' stored data, and which policies are needed | Open. The owner takes on no such responsibility without explicit approval |
| Q-61 | **Retention:** how long data is kept, backups, deleting an account, and what happens if hosting ends | Open. No retention period is approved; decks are never removed by time (D-10) |
| Q-62 | **Monetization:** what could be charged for, and which platform rules limit it | Open; nothing planned. [G-04](chatgpt-feasibility.md#what-is-known) restricts sales inside plugins |
| Q-63 | **Eligibility:** which plans, countries, ages and devices can use each route, and whether OpenAI accepts a free, open-source, hosted app | Open; FT-5. FT-1 covers one Plus account, on a computer and an iPhone |

Closed on 2026-12-30: Q-64 ([import and export](#approved-decisions-2026-12-30-deck-import-and-export-dck-04)). Closed on 2026-12-28: Q-65 ([public beta](#approved-decisions-2026-12-28-public-beta-q-65)). Closed on 2026-12-21: Q-01 and Q-02 (duplication workflow approved), Q-03 (MIT license), Q-04 (GitHub `noreply` address), Q-05 (Free account tested; paid account moved to Q-08), Q-07 (no longer needed), Q-06 and Q-08 to Q-16 (Step 1.5.7), Q-17 to Q-25 and Q-27 (Step 1.5.9). Closed on 2026-12-22: Q-28 to Q-31 (Step 1.6.1), Q-32 to Q-38 and Q-40 (Step 1.6.2), Q-42, Q-43, Q-45 and Q-46 (Step 1.6.2 QA). Closed on 2026-12-23: Q-44, Q-47, Q-48 and Q-49 (Step 1.6.2), Q-39 and Q-50 to Q-56 ([design and behaviour](#approved-decisions-2026-12-23-design-and-behaviour)).

Other proposed detail is marked **[P]** in [learning-model.md](learning-model.md), or not marked **[A]** in [storage-analytics.md](storage-analytics.md).
