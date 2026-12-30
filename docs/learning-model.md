# Learning model specification

For PRG-01 to PRG-05, STU-04 and STU-05. Implemented by the [production engine](engine.md) (Step 1.6.1). The rules are the same on every platform (PLT-10).

**Status:** **[A]** = approved by the product owner (2026-12-21, 2026-12-22 in Step 1.6.1, or as dated). **[P]** = proposed, needs approval. Q numbers refer to the decisions in [requirements.md](requirements.md).

## Terms

- **Assessment:** one recorded outcome for one card in one session.
- **Local date:** the calendar date on the device at the moment of the assessment.
- **Step:** position on the interval ladder. A card with no step has never been assessed.
- **Success:** an assessment that counts as successful recall.

## Card state [A]

| Field | Meaning |
|---|---|
| `step` | 0 to 5, or absent |
| `due` | Local date the card is next due |
| `last` | Local date of the latest assessment |
| `lapse` | Local date of the latest Again |
| `from` | Local date of the first Good or Easy in the current unbroken run |
| `good` | Local date of the latest Good or Easy in that run |

## Scheduling

**Ladder [A]:** 1, 3, 7, 14, 30 and 60 days, for steps 0 to 5.

**Changing these rules:** results made under them stay in storage and in exported files, and the [check of a file](import-export.md#check) recalculates them. So the rules of the first beta are frozen in [transfer.js](../src/core/transfer.js) (`firstRules`). A change adds the replaced rules to `RULES` there and raises the format version; a test fails until that is done.

The shortest interval after a success is 1 day. The longest is 60 days; cards are never retired. **[A]** After Again the card is due the same day, including a new card.

Apply the first rule that matches. **[A]** (Q-17, Q-18)

| # | Situation | Again | Hard | Good | Easy |
|---|---|---|---|---|---|
| 1 | New card | step 0, due today | step 0, 1 day | step 0, 1 day | step 1, 3 days |
| 2 | Any card assessed Again earlier today | step 0, due today | step 0, 1 day | step 0, 1 day | step 0, 1 day |
| 3 | Early (`due` is after today) | step 0, due today | no change | no change | no change |
| 4 | Due or overdue | step 0, due today | same step | up 1 step | up 2 steps |

- Steps stop at 5. Where a step is given, `due` = today + that step's interval.
- **No change** means `step` and `due` stay as they were. The assessment still counts for recall and mastery.
- **Overdue** cards get no bonus: the interval counts from today, not from the missed date.
- **[A]** **Due** means assessed at least once and `due` on or before today. New cards are not "due"; they are studied through "All cards". There is no daily new-card limit.
- **[A]** A due date is a recommendation, not a deadline: the user may study cards through "All cards" whether or not they are due.

## Dates and time zones [A]

- Due dates are calendar dates. Add days to the date, never multiples of 24 hours, so daylight saving cannot shift them.
- "Today" is the device's current local date. Stored dates are not converted when the time zone changes.
- A new day starts at local midnight. Two assessments either side of midnight are on different days.
- If today is earlier than a card's `last` (travel or a clock change), treat today as `last`. Time never runs backwards for a card.
- A session belongs to the date it started, for history and analytics. Card state uses each assessment's own date.

**[A]** **Progress dated in the future** (PRG-08, Q-56, 2026-12-23; not built). A wrongly set device date can leave a card dated in the future and stuck until the real date passes it. The rules above are unchanged; this decides which assessments enter them:

- Up to five minutes ahead is tolerated, where a reliable time reference exists. Larger differences are detected when progress is loaded or synchronized.
- An affected assessment is kept exactly as recorded, but left out of learning calculations until the user has resolved it safely. Other cards are unaffected.
- Nothing is silently deleted or rewritten.
- Before implementation: a time reference is [feasible by observation](validation.md#td-03-results), though undocumented (TD-03); the [recalculation](requirements.md#technical-dependencies) is not yet examined (TD-04). A date one day ahead can be right after travel.

## Mastery

- **[A]** A card is mastered after two consecutive Good or Easy ratings on different days.
- **[A]** Derived states: **New** = no assessment. **Mastered** = `from` and `good` exist and `good` is later than `from`. **Learning** = everything else.
- Again or Hard clears `from` and `good`, so a mastered card returns to Learning.
- Good or Easy sets `from` if absent, then sets `good` to today. Repeats on one day do not master a card.
- **[A]** Early Good and Easy ratings count toward mastery, although they do not move the schedule (Q-18).

## Multiple choice

- **[A]** The answer locks when an option is selected, and the outcome is recorded then.
- **[A]** The first rating is final, in this and every other mode (Q-21).
- **[A]** A wrong answer forces an Again rating. **[A]** No rating buttons are offered; the screen shows the correct answer and Continue (2026-12-22).
- A correct answer may then be rated once. **[A]** If it is not rated (Q-19): the schedule treats it as Hard (step kept, due date set by rules 1 to 4), and mastery is left untouched, because no rating was given.
- **[A]** A correct answer later rated Again (a lucky guess) still counts as a success for recall, but schedules and breaks mastery as Again (Q-20).
- **[A]** Options are shuffled without bias for each new attempt, and keep their order through the attempt, its feedback and session resumption.
- **[A]** A rating added later keeps the date the answer was selected, even after midnight or an overnight pause (Q-29).
- **[A]** An attempt is one card in one session, on any device. Returning to a card in the same session is the same attempt.

## Recall

- **[A]** Hard, Good and Easy are successes in Classic and Reverse. Again is not.
- **[A]** In Multiple choice, success is choosing the correct option, whatever the later rating.
- **[A]** All three modes feed one card state and are counted the same way.

**[A]** Recall = successes ÷ assessments, over the scope asked for. With no assessments, show a dash, not 0%.

| Measure | Scope |
|---|---|
| Session recall | Assessments in that session |
| Deck recall | Assessments of that deck in the selected date range |
| Overall recall | All personal-deck assessments in the range |
| Mastery, mastery by deck | Current card states; unaffected by the date range |

**[A]** Sample-deck sessions are excluded from all personal Progress.

## Sessions, skips and repeats

- **[A]** **Skipped:** no assessment, no state change, not in any count. Revealing a card without rating it is a skip.
- **[A]** **Saving:** every assessment is saved as it happens.
- **[A]** **Card order** (STU-07, 2026-12-28): a new session shuffles its cards without bias, in every mode and scope, and keeps that order. Resuming never reshuffles. The order does not enter scheduling, mastery or recall.
- **[A]** **Pausing and ending** (2026-12-22): exit, reload and closing only pause. A session ends only by an intentional action: completing it, ending it, or confirming a new one. Each deck has at most one unfinished session.
- **[A]** **Completion** needs an explicit Finish Session action; reaching the final card does not complete a session. If unanswered cards remain, the user confirms first; they count as skipped. **End Session** is separate and stops early. Neither kind can resume (Q-39).
- **[A]** Ending or pausing loses nothing already assessed. A session enters study history after its first assessment. Without one it can still be saved and resumed, but is not in history (2026-12-23).
- **[A]** **Once only:** (session id, card id) identifies an assessment. On one device the first stands and a repeat is ignored. If two devices assessed the card apart, [one of them counts](#across-devices). The one exception is adding the optional rating to a correct multiple-choice answer.
- **[A]** **First assessment is final** in every mode, so Previous cannot turn a failure into a success (Q-21).
- **[A]** **"Study missed again"** (Q-31) is a new session with a new id, in the same mode, of the cards not successfully recalled in the immediately preceding completed session:
  - Included: Classic or Reverse rated Again; a wrong multiple-choice answer.
  - Excluded: Hard, Good or Easy; any correct multiple-choice answer, even if then rated Again; skipped or unassessed cards; deleted cards and cards no longer eligible for the mode.
  - A missed card edited in between is included with its new content, if it is still eligible.
  - Scheduling and mastery rules apply as usual, so rule 2 stops same-day repeats from advancing the schedule. Each card can be assessed once in the new session, and the assessments count in history and analytics.
- **[A]** **Resumption** (STU-06, 2026-12-22; replaces Q-25): a paused session keeps its cards, order, position, answers and option order, after a reload and on another device, from its last successfully saved state. Built in the [data layer](storage.md#sessions-stu-06); no screen yet.
- **[A]** **Card changed while a session is paused:** an unanswered card's options are rebuilt; if it no longer qualifies for multiple choice, or was deleted, it leaves the session with a notice. **[A]** A previously answered card whose content changes during a paused session cannot receive another rating in that session (2026-12-22). **[A]** It keeps what was on screen when it was answered, so a rating cannot restore progress that an edit has just reset. **[A]** The pending rating is lost when the change is made, and restoring the old content does not bring it back. This includes a change to the distractors only, which keeps progress (Q-30).

## Across devices

Approved 2026-12-22 and 2026-12-23 (Q-47); built in the [data layer](storage.md#reconciliation), not validated on the platform.

- **[A]** Every card change gives it a new **content version**; a change of meaning (substantive edit or accepted regeneration) also gives it a new **learning revision**. Both are unique ids, not counters. Progress earned on another learning revision does not apply to the card. A pending rating is not offered once the content version differs, even if the text was changed back.
- **[A]** Two devices assessed the same card in the **same session** (Q-47). One assessment counts, in recall, history and schedule. It is the first of these that decides:
  1. An incorrect answer before a correct one. In Classic and Reverse, Again is the incorrect answer.
  2. Between correct answers, a rated one before an unrated one.
  3. Between ratings, the less favourable: Again, Hard, Good, Easy.
  4. The lower stable id.

  Which was saved first, and what the devices' clocks said, does not matter. An answer arriving late is resolved the same way, so it can still change the schedule. There is no cut-off after which history is final (Q-48). Two ratings of one answer follow rules 3 and 4.
- **[A]** Two unfinished sessions of one deck: the one with more distinct answered cards continues, and the other stays in history. Its assessments count.
- **[A]** Two sessions that assessed the same card (conservative reconciliation). Both assessments always count in history:

| This device's assessment date, compared with the stored one | Card state |
|---|---|
| Later | Apply this device's rating to the stored state |
| Earlier | Keep the stored state |
| Same day | Keep whichever is due sooner, then the lower step, then the one not mastered |

## Card and deck lifecycle

**[A]** (Q-22, Q-23)

| Change | Distractors | Mastery and schedule | Past assessments |
|---|---|---|---|
| Cosmetic correction of question or answer | Invalidated | Kept | Kept |
| Substantive edit of question or answer | Invalidated | Reset to New | Kept in aggregate figures |
| Regeneration accepted | Invalidated | Reset to New | Kept in aggregate figures |
| One of several versions chosen (Q-51) | Those of the chosen version | Kept if known to belong to it, otherwise reset to New (approved 2026-12-30, [rule](import-export.md#card-conflicts-q-51)) | Kept in aggregate figures |
| Card deleted | Removed with the card | Removed with the card | Kept in aggregate figures |
| Deck deleted | Hidden with the deck | Hidden; return if the deck is restored | The deck's sessions stay in Progress |
| Deck permanently deleted (Q-44) | Removed | No longer apply | The same, unless the user also chooses to remove them |

**[A]** The app cannot tell a cosmetic correction from a substantive one, so the user says which. It asks only when the text changed and the card has learning progress (2026-12-22). **[A]** Distractors cleared by the change can be restored for review. **[A]** Changing only the distractors keeps progress and asks nothing.

## Worked examples

Each row is a test case with a fixed clock. Ratings are Classic unless stated.

| # | Given | Action | Expected |
|---|---|---|---|
| E1 | New card | Good, 1 Mar | step 0, due 2 Mar, Learning, success |
| E2 | After E1 | Good, 2 Mar | step 1, due 5 Mar, **Mastered** |
| E3 | After E2 | Hard, 5 Mar | step 1, due 8 Mar, Learning, success |
| E4 | After E3 | Again, 8 Mar | step 0, due 8 Mar, Learning, failure |
| E5 | After E4 | Good, 8 Mar | step 0, due 9 Mar (rule 2), Learning |
| E6 | After E5 | Good, 9 Mar | step 1, due 12 Mar, Mastered |
| E7 | New card | Easy | step 1, due in 3 days, Learning |
| E8 | step 3, due 1 Mar | Good, 20 Mar 2027 | step 4, due 19 Apr 2027 |
| E9 | step 2, due 10 Mar | Easy, 5 Mar | step 2, due 10 Mar, success counted |
| E10 | step 5, due | Easy | step 5, due in 60 days |
| E11 | New card, multiple choice | Wrong option | Again recorded at once: step 0, due today, failure |
| E12 | New card, multiple choice | Correct option, leave unrated | step 0, due tomorrow, Learning, success |
| E13 | Mastered card, multiple choice | Correct, then rate Again | success for recall; step 0, due today, Learning |
| E14 | New card | Good at 23:59, Good at 00:01 | **Mastered**, step 1, due 3 days after the second day: it is due at midnight, two minutes later. A known effect of calendar days (Q-18) |
| E15 | New card | Good twice on one day, two sessions | step 0, due tomorrow, Learning; both count for recall |
| E16 | `last` = 5 Mar | Device date reads 4 Mar, Good | Treated as 5 Mar: no new mastery day |
| E17 | Any card | Skip | Nothing changes |
| E18 | Session of Good, Hard, Again, skip, Easy | Finish | Recall 3 of 4 = 75% |
| E19 | Card already assessed this session | Previous, rate again | Ignored |
| E20 | Mastered card with distractors | Fix a typo, choose "Small correction" | State and due date unchanged; distractors invalidated |
| E21 | Mastered card | Change the meaning, choose "Meaning changed" | New, no due date; past sessions unchanged |
| E22 | Mastered card | Accept a regenerated answer | New, no due date; distractors invalidated |
| E23 | Card answered in a paused session | Edit and reset it, resume | The recorded answer stands; no rating is offered |

## Testability

The scheduler is a pure function: card state, outcome and local date in; new card state out. The clock and the random source are passed in (D-04), so every row above runs without a browser, in [tests/engine.test.js](../tests/engine.test.js).
