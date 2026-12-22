# Storage and analytics specification

For PLT-06, DCK-01 to DCK-04 and PRG-01 to PRG-06. **No production code implements this.** Approved by the product owner (2026-12-21): what is marked **[A]**, including the two-document layout, retention, limits and export behaviour. Everything else is proposed. Learning rules: [learning-model.md](learning-model.md).

## Platform facts and assumptions

From the `db` capability description for runtime contract 0.2.111, read 2026-12-21. **Documented, not verified by us**, except where [validation.md](validation.md) records an observation.

| Fact | Effect on the design |
|---|---|
| 100 MB and 25,000 documents per artifact; 256 KiB per document | Byte budgets below |
| No transactions; `set` replaces the whole document; last writer wins | One assessment must be one document write |
| `data/users/<id>/` is private to that user, even from the artifact owner | All personal data goes there |
| Signed-out visitors have no storage; outsiders on the original page cannot write | Sample study works with no storage (PLT-08) |
| `db` can resolve `null`, which can take 60 s or more, without saying why | Loading and unavailable states |
| Calls are rate-limited and limits can be full (`resource_exhausted`, `quota_exceeded`) | Serialized writes; visible failures |

Assumptions to test: the 256 KiB limit counts UTF-8 bytes; a duplicate starts with an empty private area; rate limits allow one write per assessment.

## Layout

**[A]** Two documents per deck (D-06, amended).

```
data/users/<uid>/app                      { schemaVersion, createdWith }
data/users/<uid>/app/content/<deckId>     deck and card text
data/users/<uid>/app/progress/<deckId>    card states and history
```

An assessment writes only the small `progress` document, so card state and history cannot disagree. Editing text writes only `content`. Sample decks live in page code and are never stored (D-02) **[A: their sessions are excluded]**.

### Content document

| Field | Notes |
|---|---|
| `schemaVersion`, `deckId`, `name`, `created`, `updated` | |
| `importedFrom` | Optional: source deck id and export time |
| `cards[]` | `id`, `front`, `back` |
| `cards[].distractors` | Optional, exactly 3 strings **[A]** |
| `cards[].confidence`, `excerpt`, `flag`, `report` | Optional (AIQ-01, 03, 05, 06) |

Proposed field limits, in characters: name 80; front 300; back 500; each distractor 500; excerpt and report reason 300.

A card is eligible for multiple choice when it has three non-empty distractors, distinct from each other and from the back after ignoring case, spacing and trailing sentence punctuation. Accents and symbols are kept, so "año" differs from "ano" and "C++" from "C"; composed and decomposed Unicode forms count as the same text. Tested only on a few examples; other scripts need wider testing (Q-06 allows any language).

### Progress document

| Field | Notes |
|---|---|
| `schemaVersion`, `deckId`, `deckName`, `rev` | `deckName` survives deck deletion |
| `cards{cardId}` | `step`, `due`, `last`, `lapse`, `from`, `good` **[A]** (P1) |
| `sessions[]` | `id`, `date`, `mode`, `answered`, `correct`, newest 200 |
| `days[]` | `date`, `mode`, `sessions`, `answered`, `correct`, for older sessions |
| `totals` | Lifetime `sessions`, `answered`, `correct` |
| `open` | Current session id and the card ids already assessed, to block duplicates |
| `deleted` | Date, set when the deck is deleted |
| `pendingImport` | Set while an import is being written, cleared when the content document exists |

Single assessments are not kept. The card state holds everything the schedule and mastery rules need.

## Retention **[A]** (Q-24)

1. Keep the newest 200 sessions per deck individually.
2. Fold older ones into `days` rows. Counts stay exact.
3. Drop `days` rows older than 400 days. `totals` keeps the lifetime figures.

The longest analytics window is 90 days, and compaction preserves dates, modes and counts, so 7-, 30- and 90-day figures are unaffected. What is lost: individual history rows beyond 200 per deck (PRG-05).

## Capacity

**Provisional estimates, pending validation on the platform.** Record sizes were measured by serializing the proposed shapes with the prototype's 62 mock cards; nothing was written to real storage.

| Item | Measured or calculated |
|---|---|
| Short mock card with distractors | about 240 bytes |
| Card with every field full, Latin text | about 3.0 KB |
| Card with every field full, 3-byte characters | about 8.8 KB |
| Card state / session row / day row | about 126 / 86 / 81 bytes |
| Progress document: 50 cards, 100 sessions | about 15 KB |
| Progress document: 200 cards, 200 sessions, 1,200 day rows | about 140 KB |

**[A]** Approved limits (Q-24):

- **200 cards per deck and 200 KiB per content document**, whichever comes first. A count alone is not enough: full-length non-Latin cards would fit only about 23.
- **200 decks** as the supported volume. At an assumed 55 KB per 50-card deck that is about 11 MB of 100 MB; the margin is deliberate, as load time and rate limits are unknown.

The app measures serialized size before writing and says which limit was reached. Test with T-12 and T-13.

## Analytics

Read every `progress` document at start, then update in memory.

| Figure | Source |
|---|---|
| Sessions, cards reviewed, recall (7, 30, 90 days) | `sessions` and `days` dated within the range, today included |
| Activity and recall over time | The same rows grouped by day; by week for 90 days |
| Study history | `sessions`, plus `days` rows labelled as summaries |
| Deck recall | The same, for one deck |
| Mastery counts, mastery by deck, cards due | `cards` states of decks that still exist |

- Session recall is `correct ÷ answered`; aggregates divide summed `correct` by summed `answered`, never average percentages.
- **[A]** A deleted deck's past sessions stay in period figures and history, and leave mastery and due counts (Q-23). Its progress document is removed once nothing in it is inside 400 days.
- A content and a progress document that disagree are handled as below.

## Saving and recovery

**[A]** Each assessment is saved as it happens, and loading, unavailable and failed-save states must be designed.

1. Update memory, then queue a `set` of the progress document. One write at a time; later changes are combined into the next write.
2. Before writing, apply pending assessments to the latest snapshot, skipping ids already recorded. A retry therefore cannot count twice.
3. Never write defaults before a read has answered: an empty or cached result does not prove there is no data.

| Condition | What the user sees |
|---|---|
| Loading | Placeholder; after 10 s, "Can't reach your workspace yet". Sample decks stay usable |
| Unavailable (`null`) on the original page | How to make a copy (existing design) |
| Unavailable in a signed-in copy | Persistent warning: nothing will be saved; offer export |
| Save failed (`unavailable`) | One automatic retry, then "Not saved" with Retry and Export. Study continues; changes stay in memory |
| Rate-limited | "Saving slowed", retried with a delay |
| Storage full (`quota_exceeded`) | Which limit, and how to free space. No automatic retry |
| Access lost (`revoked`) | Terminal notice; offer export of what is in memory |

**Limits of this design:** two tabs or devices studying the same deck at once can still overwrite each other, as the platform has no transactions. Unsaved changes are lost if the page closes while writes are failing, and the page cannot reliably warn about that.

Deleting a deck marks `progress` as deleted first, then removes `content`. Importing writes `progress` first and `content` last.

### Inconsistent documents

**[A]** Recovery handling is required (D-06). The specific behaviour below is **[P]** unless marked, and simulated in the prototype. Nothing is repaired or overwritten without the user choosing it.

| Found | Meaning | Behaviour |
|---|---|---|
| Progress with `pendingImport`, no content | Unfinished import | Ignored, and removed at the next cleanup |
| Progress without content, neither `deleted` nor `pendingImport` | Lost content | Past sessions stay counted; left out of mastery and due counts. Offer: import a backup, or remove the leftover card progress |
| Content without progress | Lost or unreadable progress | **[A]** Cards are shown; studying the deck is suspended until recovery or an explicit reset (2026-12-22). Offer: import a backup, or start progress again after confirmation. Never write defaults silently |
| Progress for card ids the content lacks | Stale entries | Ignored; dropped at the next progress write |
| Content has cards with no progress entry | Normal | They are New |
| Either document has a newer `schemaVersion` | Written by a newer app | Read-only, and say so |

Importing a backup creates new decks (D-07), so it does not repair the damaged deck in place; the user deletes that one.

## Export and import

**[A]** One JSON file for a single deck or the whole library (Q-27). A library export also carries the history of deleted decks (**[P]**, `removedDecksHistory`). The prototype's export preview is illustrative: its progress field names differ from the schema below.

```json
{
  "format": "ai-flashcards",
  "schemaVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "2027-01-15T10:00:00Z",
  "decks": [{
    "deckId": "d_a1", "name": "Cell biology", "created": "2027-01-02",
    "cards": [{
      "id": "c_1", "front": "…", "back": "…", "distractors": ["…", "…", "…"],
      "progress": { "step": 2, "due": "2027-01-20", "last": "2027-01-13" }
    }],
    "history": { "sessions": [], "days": [], "totals": {} }
  }]
}
```

- **[A]** Progress and distractors are included. Imports always create new decks and never overwrite. Duplicates are warned about, and a historical session is never counted twice.
- A new deck gets a new `deckId`. Card ids are kept, as they are only unique within a deck. A name already in use gets a number.
- **Repeated import [A]:** warn that this file's deck was imported before. If the user continues, create another deck with its card progress, but skip sessions whose id already exists, so Progress totals are not doubled. Mastery counts do rise, because there really are two decks.
- **Duplicate ids inside a file:** the file is rejected.
- **Validation:** check the whole file (format, types, limits, ids) before writing anything. On any error, change nothing and say what was wrong.
- **Versions:** every release reads all earlier schema versions (D-07). A file from a newer version is refused with that reason.
- **Partial failure:** decks import one at a time; report which succeeded.
- **[A]** An imported deck's labels distinguish inherited learning progress from new study activity in this workspace (2026-12-22).
- An export contains study history, so users should treat the file as personal.

## Moving to a newer copy

Export the library in the old copy, make a copy of the new app, import. Nothing moves automatically (L-03). The feasibility prototype's decks use a different format and are not imported.

## Open trade-offs

| Trade-off | Proposed choice | Cost |
|---|---|---|
| Keep every assessment, or summaries | Summaries | No later re-analysis, such as changing the recall definition for past sessions |
| Two documents per deck, or one | Two | Deck creation and deletion take two writes |
| Guard against two devices | Re-read and merge; no lock | A rare overwrite remains possible |
| History beyond limits | Fold, then drop after 400 days | Older per-session rows disappear |
