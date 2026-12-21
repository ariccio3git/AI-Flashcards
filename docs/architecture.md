# Architecture

**Status: Proposed.** Nothing here is final until external test results are in and the owner approves. Finding and risk IDs refer to [validation.md](validation.md).

**Owner constraint (2026-12-21):** copying prompts by hand does not satisfy the native AI generation requirement. The manual AI fallback proposed earlier is withdrawn as a way to meet GEN-01 and GEN-02.

## Working proposal

A static, client-only web app, published as an Artifact, that detects what each viewer is allowed to do.

```
UI: Generate | My Decks | Study | Progress
        |
Core logic (no platform calls): decks, scheduling, stats, import/export, quality checks
        |
   +----+----------------------+------------------------+------------------------+
   | AI adapter               | Storage adapter        | Export adapter         |
   | claude.use("sample")     | 1. claude.use("db"),   | 1. claude.use(         |
   | unavailable: say so;     |    private area        |    "downloads")        |
   | samples and study        | 2. localStorage        | 2. copy to clipboard   |
   | still work               | 3. memory, warned      |                        |
```

| ID | Proposed decision | Reason |
|---|---|---|
| D-01 | No server, no API key, no owner-paid service | PLT-05 |
| D-02 | Runtime capability detection, with fallbacks for storage and export | R-02, R-03 |
| D-03 | Plain HTML, CSS and JavaScript; no framework, no bundler | Smallest footprint; publishable as files; revisit if the UI grows |
| D-04 | Core logic is pure and tested with Node's built-in test runner | No dependencies |
| D-05 | Git is the source of truth; publishing is a deliberate deploy step | F-15 |
| D-06 | One stored document per deck; bounded history | F-07, R-04 |
| D-07 | Versioned JSON as both storage shape and export format | Migration and recovery |

## Where the proposal is weak

If link visitors cannot call Claude (F-05), this design **does not meet the AI generation requirements for them**. No fallback inside the page changes that. The options are then:

| Option | Gains | Costs |
|---|---|---|
| A. Visitors make their own copy (F-16), **untested** | Native AI and storage on their own plan, still an Artifact | Extra step; needs a Claude account; updates do not reach copies (assumed) |
| B. Public page is a demo (samples and study); AI for the owner only | One link, no cost | GEN-* unmet for visitors: a requirements change |
| C. Visitors publish from the GitHub repository | Full features | Needs a paid plan and Claude Code |
| D. Host outside claude.ai with visitor-supplied API keys | In-page AI for visitors | Not an Artifact (changes PLT-02); visitors pay and handle keys |

An owner-funded API backend is excluded by PLT-05.

## Prototype

In [prototype/](../prototype/): `core.js` (pure logic), `app.js` (platform and browser glue), `index.html`. It is throwaway code and does not commit the project to its structure.

It declares `sample`, `db`, `user` and `downloads`, stores one deck at `data/users/<id>/prototype-deck` and under one `localStorage` key, and contains no simulated behaviour; the stand-in used by tests lives only in [tests/browser.test.js](../tests/browser.test.js). Not included: web search, import, other study modes, styling beyond legibility.

## Decision after external testing

| Result | Next step |
|---|---|
| Link visitors can generate and save | Build the working proposal |
| Only copies can generate (option A works) | Owner decides whether "make your own copy" meets PLT-04 and GEN-* |
| Neither works | Owner chooses B, C or D before implementation |
| Owner cannot generate or save | Stop; reconsider the Artifact target |
