# Scheduling and mastery engine

Production core logic for [learning-model.md](learning-model.md) (PRG-03, PRG-04, STU-02, STU-04, and the counts behind PRG-02). Added in Step 1.6.1. The on-screen session progress of PRG-01 is **not implemented**. Results: [validation.md](validation.md#production-engine-step-161).

## Structure

Plain scripts with no dependencies, DOM, platform calls, storage, clock or random source (D-03, D-04). Each loads with `require()` in Node, or with a `<script>` tag, where it adds itself to `globalThis.Flashcards`. Load in this order:

| File | Holds | Functions |
|---|---|---|
| [dates.js](../src/core/dates.js) | Calendar dates as `"YYYY-MM-DD"` | `isDate`, `addDays`, `toLocalDate(Date)` |
| [scheduler.js](../src/core/scheduler.js) | Ladder, transitions, mastery, due | `schedule(state, outcome, today)`, `cardStatus(state)`, `isDue(state, today)`, `stateProblems(state)`, `LADDER`, `RATINGS` |
| [cards.js](../src/core/cards.js) | Options and card edits | `shuffle`, `buildOptions(card, random)`, `snapshot`, `contentChanged`, `editNeedsKind`, `applyEdit`, `applyRegeneration` |
| [session.js](../src/core/session.js) | Assessments, once-only, later rating, recall | `createSession`, `recordAssessment`, `noteCardChange`, `ratingProblem`, `rateAnswer`, `sessionCounts`, `recall`, `MODES` |

No function modifies its arguments. Card state is `null` for a new card, otherwise `{ step, due, last, lapse?, from?, good? }`, matching the fields in [storage-analytics.md](storage-analytics.md#progress-document). `outcome` is a rating, or `unrated` for a correct multiple-choice answer with no rating.

## Errors

- `recordAssessment` and `rateAnswer` handle expected refusals: they return `status` (`recorded`, `rated`, `duplicate` or `rejected`) and `problems`, with the session and state unchanged.
- Other functions throw `TypeError` on bad input, including a damaged card state. A damaged state is never replaced with a default.

## Rules implemented

**Approved [A]:** ladder of 1, 3, 7, 14, 30 and 60 days; the transition table (Q-17, Q-18); mastery from Good or Easy on two different days, including early ones; wrong choice forces Again; unrated correct choice schedules as Hard and leaves mastery (Q-19); a correct choice rated Again still counts for recall (Q-20); first assessment or rating is final (Q-21); Hard, Good and Easy are successes; card edit and regeneration effects (Q-22); no rating after a card changes; unbiased shuffle.

**Approved in Step 1.6.1:** P1 to P12, U1, U2, Q-29 and Q-30, listed in [requirements.md](requirements.md#approved-decisions-2026-12-22-step-161).

Still [P] in [learning-model.md](learning-model.md) and not the engine's job: what counts as an attempt, abandonment, resumption within a launch, and rebuilding the options of an unanswered card that changed.

## Analytics compatibility (P1)

The approved figures do not need past per-card states. Sessions, cards reviewed, recall and history come from session rows (`id`, `date`, `mode`, `answered`, `correct`), which `createSession` and `sessionCounts` supply; the caller adds the deck. Mastery counts and cards due come from current card states. As already recorded in [storage-analytics.md](storage-analytics.md#open-trade-offs), single assessments are not kept, so no later per-card history or re-analysis is possible.

## Not in the engine

- Multiple-choice eligibility beyond "an answer and three non-empty distractors": the equivalence checks of STU-05 belong to the distractor work.
- Card field validation and length limits, trimming input, deck operations.
- "Study missed again" (Q-31) and future-dated progress recovery (PRG-08).
- Session history, retention, date-range analytics, sample-deck exclusion, storage, export and import.

## Integration expectations

For later milestones:

- **Clock and randomness:** pass `toLocalDate(new Date())` at the moment of each assessment, and `Math.random` to `buildOptions`. Call `buildOptions` once per card per session and keep the result (the engine does not cache it).
- **Option order (required of the study screen):** the approved rule that order holds through an attempt, its feedback and resumption is not met until the screen keeps and reuses each card's options.
- **Card changes (required):** every production path that changes a card must call `noteCardChange(session, before, after)` while a session exists, including a paused one, and keep the returned session. That covers manual edits, adding, generating or removing distractors, accepted regeneration, restoring an earlier version, and deleting a card or its deck. `after` is `undefined` for a deletion. Without the call, `rateAnswer` still refuses a card that differs from what was answered, but cannot know that it was changed and then changed back.
- **Safeguards for later steps:**
  - Route all card changes through one function in the application that applies the change and calls `noteCardChange`, so that no screen can change a card without it.
  - When the editor and study screen exist, test each change path end to end, including change then restore during a paused session. DEF-03 has been validated in the engine only.
- **Sessions:** keep the object returned by each call. Skipping or revealing means calling nothing. Ending or replacing a session needs no call.
- **Saving:** after `recorded` or `rated`, persist the returned state for that card, and `sessionCounts` for the session row. A later rating changes the card state but not the counts. The stored `open` ids are the keys of `session.answers`; the rest of the answer stays in memory, since resuming after a reload is deferred (Q-25). A session is plain JSON, including the `closed` mark, so it can be saved whole if that is added.
- **Sample decks:** the engine does not know about them. The caller must not persist their states or sessions (D-02).
- **Edits:** ask the cosmetic-or-substantive question when `editNeedsKind` is true. Trim text before calling `applyEdit`. Set `distractorsReviewed` only when the user checked the options against the new text; offer `clearedDistractors` for restoring. `confidence`, `excerpt` and `flag` are carried through unchanged, so the caller updates them.
- **Paused sessions:** `ratingProblem` says why a rating is not offered. Removing deleted or newly ineligible unanswered cards from the session is the study screen's job.
- **Recall:** sum counts across sessions before calling `recall`; show `null` as a dash.
