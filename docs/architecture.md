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

## Proposed (implementation, not yet approved)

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

| ID | Proposed decision | Reason |
|---|---|---|
| D-01 | Same code for the original and every copy; behaviour follows detected capabilities, not who the viewer is | A copy is a plain duplicate |
| D-02 | Sample decks are part of the page code, not stored data | Work anonymously and travel with copies (UX-04, PLT-08) |
| D-03 | Plain HTML, CSS and JavaScript; no framework, no bundler | Smallest footprint; publishable as files; revisit if the UI grows |
| D-04 | Core logic is pure and tested with Node's built-in test runner | No dependencies |
| D-05 | Git is the source of truth; publishing is a deliberate deploy step | F-15 |
| D-06 | One stored document per deck; bounded history | F-07 |
| D-07 | Versioned JSON as storage shape and export format; every version imports all earlier formats | Copies do not update, so export/import is the upgrade path (A-05) |
| D-08 | The app shows its version number | Users and support can tell an old copy from a new one |

## Platform behaviour this relies on

| Behaviour | Status |
|---|---|
| A Free user can duplicate the public Artifact | Observed (user-reported) |
| Native AI and private storage work in the copy | Observed (user-reported) |
| File download works in the copy | Observed (user-reported) |
| The same for a second paid account and on phones | Not tested |
| Capabilities stay declared in future duplicates of new versions | Not tested beyond the prototype |

Anthropic can change these rules (R-05). Re-run the duplication test before each release.

## Prototype

[prototype/](../prototype/) holds `core.js` (pure logic), `app.js` (platform and browser glue) and `index.html`. It answered the feasibility question and is throwaway code: it does not set the application's structure. It contains no simulated behaviour; the stand-in used by tests lives only in [tests/browser.test.js](../tests/browser.test.js).
