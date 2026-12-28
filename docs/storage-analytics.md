# Storage and analytics specification

For PLT-06, DCK-01 to DCK-04 and PRG-01 to PRG-06. The data layer is implemented in Step 1.6.2, without analytics, export or import, and tested only in memory ([storage.md](storage.md)). Approved by the product owner (2026-12-21): what is marked **[A]**, including separate content and progress, retention, limits and export behaviour. Everything else is proposed. Learning rules: [learning-model.md](learning-model.md).

## Platform facts and assumptions

From the `db` capability description for runtime contract 0.2.111, read 2026-12-21. **Documented, not verified by us**, except where [validation.md](validation.md) records an observation.

| Fact | Effect on the design |
|---|---|
| 100 MB and 25,000 documents per artifact; 256 KiB per document | Byte budgets below |
| No transactions; `set` replaces the whole document; last writer wins | Documents are written once; one assessment is one document |
| `data/users/<id>/` is private to that user, even from the artifact owner | All personal data goes there |
| Signed-out visitors have no storage; outsiders on the original page cannot write | Sample study works with no storage (PLT-08) |
| `db` can resolve `null`, which can take 60 s or more, without saying why | Loading and unavailable states |
| Calls are rate-limited and limits can be full (`resource_exhausted`, `quota_exceeded`) | Few writes at once, backoff, capacity safeguards; visible failures |

Assumption to test: a duplicate starts with an empty private area. Observed platform behaviour: [sync-feasibility.md](sync-feasibility.md#results).

## Revised 2026-12-22 and 2026-12-23

[Step 1.6.2](requirements.md#approved-decisions-2026-12-22-step-162) added sync (PLT-09), resumable sessions (STU-06), content versions and learning revisions; D-06 is now write-once documents. **[storage.md](storage.md) is the description of the layout, merging, saving and recovery as built.** This page keeps the approved fields, limits, analytics and export behaviour.

## Layout

**[A]** Content and progress are separate, and every save is a new document (D-06, revised; [layout](storage.md#layout)). The tables below list the information held, not the stored shape. An assessment writes only progress. Sample decks live in page code and are never stored (D-02) **[A: their sessions are excluded]**.

### Content document

| Field | Notes |
|---|---|
| `schemaVersion`, `deckId`, `name`, `created`, `updated` | |
| `importedFrom` | Optional: source deck id and export time |
| `cards[]` | `id`, `front`, `back` |
| `cards[].distractors` | Optional, exactly 3 strings **[A]** |
| `cards[].confidence`, `excerpt`, `flag`, `report` | Optional (AIQ-01, 03, 05, 06) |

**[A]** Field limits (Q-37), in characters: name 80; front 300; back 500; each distractor 500; excerpt and report reason 300; ids 64.

**[A]** A card is eligible for multiple choice when it has three valid distractors, distinct from each other and from the back (STU-05). **[A]** (2026-12-23) Options count as the same when they differ only by immaterial capitalization, unnecessary whitespace or non-meaningful punctuation; meaningful differences in technical content are kept. The card is then left out of multiple choice until corrected, stays available in Classic and Reverse, and no option is silently removed or replaced. AI-assisted checks of meaning follow in Step 1.6.4. **[P]** Detail: accents and symbols are kept, so "año" differs from "ano" and "C++" from "C"; composed and decomposed Unicode forms count as the same text. Capital letters can carry meaning in units and symbols, so the exact rule needs its own tests ([TD-06](requirements.md#technical-dependencies)). Tested only on a few examples; other scripts need wider testing (Q-06 allows any language).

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

As built, every single assessment is kept, and the rows above are worked out from them ([why](storage.md#history-folding-stopped)).

## Retention **[A]** (Q-24, amended 2026-12-22)

1. Show the newest 200 sessions per deck individually.
2. Summarize older ones as daily rows, for the newest 400 distinct study dates. Totals keep the lifetime figures.
3. A deleted deck's history is removed only after the user confirms, and only once the deck is permanently deleted (Q-44).

These are views: nothing is removed by date, so analytics windows are exact and a wrong device date destroys nothing. Compaction makes history smaller without changing it; old sessions are never replaced by summaries (Q-48). Storage therefore [grows with use](storage.md#measured-cost) and is limited.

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

The app measures serialized size before writing and says which limit was reached. Test with T-12 and T-13. These estimates predate the revised layout. Measured figures: [storage.md](storage.md#measured-cost); behaviour as storage fills: [capacity safeguards](storage.md#capacity-safeguards).

## Analytics

Work from the merged facts the workspace holds in memory. Built in [progress-model.js](../src/ui/progress-model.js) (2026-12-28): it stores nothing, reads each deck's history from the workspace and takes current counts from the same function as My Decks.

| Figure | Source |
|---|---|
| Sessions, cards reviewed, recall (7, 30, 90 days) | `sessions` and `days` dated within the range, today included |
| Activity and recall over time | The same rows grouped by day; by week for 90 days |
| Study history | `sessions`, plus `days` rows labelled as summaries |
| Deck recall | The same, for one deck |
| Mastery counts, mastery by deck, cards due | `cards` states of decks that still exist |

- Session recall is `correct ÷ answered`; aggregates divide summed `correct` by summed `answered`, never average percentages.
- **[A]** A deleted deck's past sessions stay in period figures and history, and leave mastery and due counts (Q-23). They are removed only if the user permanently deletes the deck and also chooses that (Q-44).
- A content and a progress document that disagree are handled as below.

## Saving and recovery

**[A]** Each assessment is saved as it happens, and loading, unavailable and failed-save states must be designed. Never write defaults before a read has answered. Behaviour and the data-layer states: [storage.md](storage.md#saving-and-failure). What the interface shows:

| Condition | What the user sees |
|---|---|
| Loading | Placeholder; after 10 s, "Can't reach your workspace yet". Sample decks stay usable |
| Unavailable (`null`) on the original page | How to make a copy (existing design) |
| Unavailable in a signed-in copy | Persistent warning: nothing will be saved; offer export |
| Save pending or repeating | Quiet at first, then that work is not saved yet ([wording](storage.md#integration-contract-for-the-interface)). Study continues |
| Save failed | "Not saved" with Retry and Export. Study continues; changes stay in memory |
| Storage nearly full | First no new decks or cards, then no study, with the reason |
| Storage full (`quota_exceeded`) | Which limit, and how to free space. No automatic retry |
| Unsaved work found on the device that may belong to another copy | Keep it here, or discard it |
| Access lost (`revoked`) | Terminal notice; offer export of what is in memory |

### Inconsistent documents

**[A]** Recovery handling is required (D-06). Nothing is repaired or overwritten without the user choosing it. **[A]** A deck whose progress is missing cannot be studied until recovery or an explicit reset. Statuses: [storage.md](storage.md#loading-and-recovery). Importing a backup creates new decks (D-07), so it does not repair a damaged deck in place.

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

See [storage.md](storage.md#trade-offs-and-choices-to-confirm).
