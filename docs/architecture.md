# Architecture

Evidence and finding IDs refer to [validation.md](validation.md); requirement IDs to [requirements.md](requirements.md).

## Approved (owner, 2026-12-21)

| ID | Decision |
|---|---|
| A-01 | A public Claude Artifact where anonymous visitors study sample decks |
| A-02 | Users sign in to their own Claude account, duplicate the Artifact and authorize native AI generation |
| A-03 | The duplicate is the user's personal workspace |
| A-04 | No paid API keys and no additional owner-funded operating services |
| A-05 | Import and export for data portability and future upgrades |

**Accepted consequences:** users take an extra duplication step; anonymous visitors have no AI; existing copies may not receive updates automatically.

```
Public original (one link)              User's copy (their workspace)
  anonymous or signed in                  signed in
  - study sample decks       duplicate    - native AI generation (their usage)
  - explains how to copy    ----------->  - private persistent storage
                                          - import / export
```

The manual prompt-copying fallback considered earlier is rejected.

## Implementation decisions (approved 2026-12-21)

```
UI: Generate | My Decks | Study | Progress
        |
Core logic (no platform calls): decks, scheduling, stats, import/export, quality checks
        |
   +----+----------------------+------------------------+------------------------+
   | AI adapter               | Storage adapter        | Export adapter         |
   | claude.use("sample")     | claude.use("db"),      | 1. claude.use(         |
   | unavailable: explain     |   private user area    |    "downloads")        |
   | how to duplicate         | unavailable: memory    | 2. copy to clipboard   |
   |                          |   only, clearly warned |                        |
```

| ID | Decision | Reason | Implications |
|---|---|---|---|
| D-01 | Same code for the original and every copy; behaviour follows detected capabilities, not who the viewer is | A copy is a plain duplicate | Every feature needs an "unavailable" path; storage adds loading, failed-save and revoked states |
| D-02 | Sample decks are part of the page code, not stored data | Work anonymously and travel with copies (UX-04, PLT-08) | Samples carry curated distractors, are searchable (DCK-05) and are never recorded |
| D-03 | Plain HTML, CSS and JavaScript; no framework, no bundler | Smallest footprint; publishable as files | UI updates are hand-written; revisit if that becomes error-prone. Prototype code is not to be reused as is |
| D-04 | Core logic is pure and tested with Node's built-in test runner | No dependencies | Clock, local date and random source are passed in |
| D-05 | Git is the source of truth; publishing is a deliberate deploy step | F-15 | Publishing needs its own approval |
| D-06 | **Revised 2026-12-23: write-once documents.** Every operation writes one new document of immutable facts, never changed afterwards; reading merges them. Content, progress and deletion markers stay separate. Recovery handling for damaged and missing data. Replaces two shared documents per deck (2026-12-21) and documents per writer (2026-12-22) | The platform has no transactions, and late writes were observed. Without overwriting, retries, late writes and compaction cannot destroy anything | One document per save until compacted. Compaction and permanent deletion are built but locked, and must be accepted before release ([storage.md](storage.md#activation-q-49)) |
| D-10 | **Added 2026-12-23:** nothing is destroyed by time. Decks are permanently deleted only by the user (Q-44), and history is kept exactly (Q-48) | No reliable clock is documented, and summing up history cannot be exact | Storage grows with use and is limited; deleted decks take up space until the user acts |
| D-07 | **Amended:** versioned JSON for storage and for export, which includes progress and distractors. Imports create new decks. Every version imports all earlier export formats | Copies do not update, so export and import are the upgrade path (A-05) | Each schema change needs a migration and a test with old files |
| D-09 | **Added 2026-12-22:** saved data synchronizes across a user's devices, unfinished sessions resume, and changes merge automatically when safe (PLT-09, STU-06) | Smooth continuity between devices | Built in the data layer; remaining [platform assumptions](storage.md#unverified-platform-dependencies) |
| D-08 | The app shows its version number | Users and support can tell an old copy from a new one | A release step sets the number; it also goes into export files |

Details: [storage-analytics.md](storage-analytics.md), [learning-model.md](learning-model.md).

## Status

The UI/UX design milestone was completed and approved on 2026-12-22. Production development starts fresh (D-03): neither prototype's code is reused as is.

| Production step | Status |
|---|---|
| 1.6.1 Scheduling and mastery engine, `src/core/` ([engine.md](engine.md)) | **Complete at the engine level** (2026-12-22): [tested](validation.md#production-engine-step-161) in Node; not yet used by an application or run in a browser or Artifact |
| 1.6.2 Storage, synchronization and session persistence, `src/core/`, `src/storage/` ([storage.md](storage.md)) | Corrected to the [seven approved decisions](requirements.md#approved-decisions-2026-12-23-step-162-architecture-review) and to [Q-44, Q-48 and Q-49](requirements.md#approved-decisions-2026-12-23-step-162-outstanding-decisions) (2026-12-23). **Implementation accepted** ([scope](requirements.md#step-162-checkpoint-acceptance-2026-12-23)), **not production-validated**. The Artifact adapter is tested only against a stand-in. Compaction and permanent deletion are locked |
| Platform behaviour for sync (D-09) | [Basic behaviour observed](validation.md#cross-device-feasibility-step-162); production synchronization not validated |
| [Extended sync feasibility](sync-feasibility.md): ordering, visibility, paging, compaction, deletion, rate | **Closed** (2026-12-23): 19 tests passed, 3 of them in reduced scope; 1 partial; 4 redundant; 2 unnecessary |
| User interface, AI generation, Artifact integration, import/export, Progress dashboard | Not started |

Design approval does not verify platform behaviour; see [required production validation](validation.md#required-production-validation).

## Platform behaviour this relies on

| Behaviour | Status |
|---|---|
| A Free user can duplicate the public Artifact | Observed (user-reported) |
| Native AI and private storage work in the copy | Observed (user-reported) |
| File download works in the copy | Observed (user-reported) |
| Storage and native AI work on phones | Observed (user-reported, V22, V23); device not recorded |
| The same for a second paid account | Not tested |
| Capabilities stay declared in future duplicates of new versions | Not tested beyond the prototype |

Anthropic can change these rules (R-05). Re-run the duplication test before each release.

## Prototype

[prototype/](../prototype/) holds `core.js` (pure logic), `app.js` (platform and browser glue) and `index.html`. It answered the feasibility question and is throwaway code: it does not set the application's structure. It contains no simulated behaviour; the stand-in used by tests lives only in [tests/browser.test.js](../tests/browser.test.js).

[design-prototype/](../design-prototype/) is a separate, fully simulated UI for design review ([design.md](design.md)). It shares no code with `prototype/` and is not the production application.
