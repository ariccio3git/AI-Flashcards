# Requirements

Three kinds of content, kept separate:

- **Approved**: the requirement statements in the tables. Changing one needs owner approval.
- **Proposed**: every acceptance criterion and threshold, until the owner or QA accepts it, plus the decisions in [architecture.md](architecture.md).
- **Unresolved**: the open questions at the end of this file.

**Feasibility flag:** ⚠ marks a requirement that official sources indicate may not be achievable as written. See [validation.md](validation.md) (R-01, R-02). The requirement stays approved until the owner changes it.

## Audience and platform

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| PLT-01 | General-purpose learners | A first-time user creates and studies a deck without instructions outside the app; no subject-specific assumptions in the UI. |
| PLT-02 | Deployable as a Claude Artifact | The published artifact loads with no console errors and no blocked resources. |
| PLT-03 | Public GitHub repository | Repository holds all source; a fresh clone passes tests; no secrets or private data in history. |
| PLT-04 ⚠ | Shareable application link for LinkedIn | A person who is not the owner opens the link on desktop and phone and reaches a usable app. |
| PLT-05 ⚠ | No ongoing operating expense for the owner; public users may need Claude accounts | No owner-paid API key, server or database. A visitor's AI use never bills the owner. |
| PLT-06 | Individual workspaces with persistent storage ⚠ | A user's decks and progress survive reload and a new session; a second user cannot see them. |

## Generation

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| GEN-01 ⚠ | Generate from a topic | A topic yields the requested number of cards, each with a non-empty front and back. |
| GEN-02 ⚠ | Generate from pasted study material | Accepts at least 20,000 characters; over-limit input shows the limit instead of failing silently. |
| GEN-03 | Settings: card count, difficulty, subtopic focus, answer detail | Each setting is selectable and reaches the request; count range 5–30, exact count returned or the shortfall stated. |

## Study

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| STU-01 | Classic flashcards | Flip, next and previous work by pointer, touch and keyboard. |
| STU-02 | Multiple choice | 4 options, exactly 1 correct, order shuffled; result shown after answering. |
| STU-03 | Reverse flashcards | Back shown first; same controls as STU-01. |
| STU-04 | Confidence ratings | Each reviewed card can be rated; the rating is stored and drives PRG-04. |

## Deck management

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| DCK-01 | Save, reopen, rename, delete | Changes persist across reload; delete asks for confirmation in-page. |
| DCK-02 | Edit and manually add cards | Edited and added cards persist and appear in every study mode. |
| DCK-03 ⚠ | Regenerate individual cards | Only the chosen card changes; the old card is restorable until the new one is accepted. |
| DCK-04 | Import and export | Export then import reproduces the deck's cards exactly; malformed input is rejected without altering existing data. |

## Progress

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| PRG-01 | Session progress | Position and remaining count visible throughout a session. |
| PRG-02 | Accuracy | Correct ÷ answered, per session and per deck; matches a scripted answer sequence. |
| PRG-03 | Card mastery | Each card shows new, learning or mastered under one documented rule. |
| PRG-04 | Spaced repetition | Due dates follow a documented schedule; unit tests cover each rating with a fixed clock. |
| PRG-05 | Study history | Past sessions listed with date, deck, mode and accuracy. |
| PRG-06 | Performance dashboard | Shows accuracy over time, mastery counts and cards due; correct for empty and populated data. |

## AI quality

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| AIQ-01 | Duplicate and ambiguity detection | Seeded exact and near-duplicate fronts are all flagged; ambiguous cards are flagged with a reason. |
| AIQ-02 | Review before saving | No generated card is saved until the user accepts; each can be edited or discarded. |
| AIQ-03 ⚠ | Source-grounded generation | With pasted material, each card carries a supporting excerpt; an excerpt not found in the material is flagged. |
| AIQ-04 ⚠ | Verifiable references when available | Only links returned by a search are shown as references; model-recalled citations are never presented as verified. |
| AIQ-05 ⚠ | Incorrect-card reporting and regeneration | A card can be marked incorrect with a reason; the reason is included in regeneration. Reports stay in the user's workspace. |
| AIQ-06 | Uncertainty indicators | Cards carry a confidence level, labelled as the model's self-assessment, not a fact check. |

## Interface

| ID | Approved requirement | Proposed acceptance criteria |
|---|---|---|
| UX-01 | Responsive on desktop, smartphone, tablet | No horizontal scroll or clipped control at 360, 768 and 1280 px; touch targets ≥ 44 px. |
| UX-02 | Modern, minimalist, accessible | WCAG 2.2 AA: automated check with no violations, full keyboard operation, visible focus, contrast ≥ 4.5:1. |
| UX-03 | Four sections: Generate, My Decks, Study, Progress | All four reachable from persistent navigation. |
| UX-04 | Preloaded sample decks for first-time visitors | At least 3 decks usable with no sign-in, no AI and no storage. |

## Approved clarifications

- 2026-12-21: manual prompt copying does not satisfy native AI generation (GEN-01, GEN-02).

## Out of scope

Document uploads, webpage URL ingestion, collaborative workspaces.

## Unresolved questions (owner decisions)

| ID | Question |
|---|---|
| Q-01 | If link visitors cannot use AI (R-01): is "make your own copy" acceptable if it works, or which requirement gives way? Options in [architecture.md](architecture.md#where-the-proposal-is-weak). |
| Q-02 | If visitors cannot save to platform storage (R-02), is storage in the visitor's own browser an acceptable "individual workspace"? |
| Q-03 | Licence for the public repository (none chosen; without one, others have no reuse rights). |
| Q-04 | Which email should appear in public commit history? A GitHub `noreply` address can be set before the first push. |
| Q-05 | Are test accounts available: a Claude Free account and a second paid account? |
| Q-06 | Interface and card languages: English only for the first release? |
| Q-07 | Do you have any chat artifact published before 2026-09-16? |
