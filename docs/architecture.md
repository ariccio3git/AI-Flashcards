# Architecture

**Status: Proposed.** Nothing here is final until the prototype results are in and the owner approves. Finding and risk IDs refer to [validation.md](validation.md).

## Recommendation

A static, client-only web app, published as an Artifact, that detects what each visitor is allowed to do and uses an adapter for each platform service.

```
UI: Generate | My Decks | Study | Progress
        |
Core logic (no platform calls): decks, scheduling, stats, import/export, quality checks
        |
   +----+------------------------+---------------------------+
   | AI adapter                 | Storage adapter            | Export adapter
   | 1. claude.use("sample")    | 1. claude.use("db"),       | 1. claude.use("downloads")
   | 2. manual: copy prompt,    |    private per-user area   | 2. copy to clipboard
   |    paste the reply back    | 2. browser localStorage    |
   |                            | 3. memory, with a warning  |
```

| ID | Proposed decision | Reason |
|---|---|---|
| D-01 | No server, no API key, no owner-paid service | PLT-05 |
| D-02 | Adapters with fallbacks, chosen at runtime | R-01, R-02: the app stays useful whatever visitors are allowed |
| D-03 | Plain HTML, CSS and ES modules; no framework, no bundler | Smallest footprint; publishable as files; revisit if the UI grows unmanageable |
| D-04 | Core logic is pure and tested with Node's built-in test runner | No dependencies needed for most validation |
| D-05 | Git is the source of truth; publishing is a deliberate deploy step | F-15 |
| D-06 | One stored document per deck; bounded history | F-07, R-04 |
| D-07 | Versioned JSON as both storage shape and export format | Migration and recovery |

### Manual AI fallback

If a visitor cannot call Claude from the page, the app builds the prompt, the visitor runs it in their own Claude chat (a Free account is enough for chat), and pastes the JSON reply back. It passes the same validation and review screen. It costs the owner nothing, but it is clumsier, and whether it satisfies GEN-01/GEN-02 is the owner's call (Q-01).

## Alternatives if the fallback is not acceptable

| Option | Gains | Costs |
|---|---|---|
| A. Recommended: Artifact with fallbacks | One link, zero expense, full features for the owner | Visitors likely get manual AI and browser-only storage |
| B. Visitors publish their own copy from the GitHub repository | Full AI and storage for them | Needs a paid plan and Claude Code; not a one-click app |
| C. Host outside claude.ai (static hosting) with visitor-supplied API keys | In-page AI for visitors | Not an Artifact (changes PLT-02); visitors pay per use and handle keys |

An owner-funded API backend is excluded by PLT-05.

## Minimal prototype

One page, throwaway quality, testing only the highest-risk dependencies:

1. Capability panel: shows whether `sample`, `db`, `user`, `downloads`, web search and `localStorage` are available to this viewer.
2. Enter a topic, generate 3 cards, flip them.
3. Save the deck and reload, using `db` and, separately, `localStorage`.
4. Export by copy; import by paste and by file.
5. The manual AI fallback: copy prompt, paste reply.
6. One built-in sample deck.

Excluded: styling beyond legibility, other study modes, dashboard, spaced repetition, quality checks.

**Approvals needed first:** building it; publishing it (starts private); the owner switching sharing to "Anyone with the link" on claude.ai. Test accounts: Q-05.

**Exit decision** (results of T-01 to T-09):

| Result | Next step |
|---|---|
| Visitors can generate and save | Build as designed; fallbacks stay minimal |
| Visitors cannot, as documented | Owner answers Q-01 and Q-02 before implementation |
| Owner cannot generate or save | Stop; reconsider the Artifact target |
