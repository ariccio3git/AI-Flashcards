# Development roadmap

The authoritative order, scope and status of production development. Sequence approved by the product owner on 2026-12-23 ([decision](requirements.md#approved-decisions-2026-12-23-step-163-preparation)). Platform independence and Step 1.7 were [added the same day](requirements.md#approved-decisions-2026-12-23-platform-independence). Other documents link here instead of repeating it.

Requirement IDs: [requirements.md](requirements.md). Validation IDs (PV, T, E): [validation.md](validation.md). Each step needs its own assignment, and every publication its own approval.

## Sequence

| Stage | Work | Steps |
|---|---|---|
| A (done) | Early ChatGPT feasibility test | [FT-1](#ft-1-early-chatgpt-feasibility), before any production interface or AI generation |
| B | Platform foundation and adapter contract tests | First part of [1.6.3](#platform-foundation-first) |
| C | Claude deployment | Rest of 1.6.3, then 1.6.4 to 1.6.8 |
| D | ChatGPT deployment | [1.7](#17-chatgpt-deployment) |

FT-1 passed on 2026-12-23. Stage B is next and needs its own assignment.

| Step | Status |
|---|---|
| 1.6.1 Scheduling and mastery engine | **Complete at the engine level** (2026-12-22): [tested](validation.md#production-engine-step-161) in Node, not yet used by an application |
| 1.6.2 Storage, synchronization and session persistence | **Accepted as an implementation checkpoint** (2026-12-23, [scope](requirements.md#step-162-checkpoint-acceptance-2026-12-23)), **not production-validated**: [178 of 178 tests](validation.md#production-storage-layer-step-162) passed against simulated storage. Compaction and permanent deletion are locked |
| [FT-1 ChatGPT feasibility test](#ft-1-early-chatgpt-feasibility) | **Complete, accepted as Pass** (2026-12-23), [within its limits](chatgpt-feasibility.md#result) |
| [1.6.3 Core Application & Artifact Integration](#163-core-application--artifact-integration) | Not started; design decisions approved, [technical dependencies](requirements.md#technical-dependencies) open |
| [1.6.4 AI Flashcard Generation](#164-ai-flashcard-generation) | Not started |
| [1.6.5 Document Upload & Import/Export](#165-document-upload--importexport) | Not started |
| [1.6.6 Progress & Learning Analytics](#166-progress--learning-analytics) | Not started |
| [1.6.7 Production Validation](#167-production-validation) | Not started |
| [1.6.8 Public Release](#168-public-release) (Claude) | Not started |
| [1.7 ChatGPT Deployment](#17-chatgpt-deployment) | Not started |

## FT-1: early ChatGPT feasibility

- **Scope:** a small private test: ChatGPT writes flashcards on the user's own plan, hands them to our software for checking, and the user reviews them, on a computer and an iPhone. Synthetic data only, throwaway code.
- **Specification:** [chatgpt-feasibility.md](chatgpt-feasibility.md#ft-1-cards-from-chatgpt-to-the-application).
- **Result:** Pass, accepted 2026-12-23 ([result and limits](chatgpt-feasibility.md#result)).
- **Still open:** the owner's decision on the ChatGPT route (Q-57), not needed before 1.7. The later tests FT-2 to FT-5 are proposed, before 1.7 is designed in detail.

## 1.6.3 Core Application & Artifact Integration

### Platform foundation first

Built before the screens (PLT-10, [D-11](architecture.md#platform-independence-d-11)):

- One small platform interface for sign-in, AI, storage, synchronization, files and deployment differences
- The general browser code now inside the Claude adapter moved out of it, without changing behaviour (TD-09)
- One set of adapter contract tests, run against the memory adapter and the Claude adapter, and later against the ChatGPT one

No other refactoring, and no ChatGPT adapter in this step.

#### Proposed assignment for stage B [P]

Not approved, not started. Everything runs locally, against simulated storage.

| Part | Proposal |
|---|---|
| 1. Contract tests | One set, `tests/support/adapter-contract.js`, run against the memory adapter and the Claude adapter on its stand-in. Covers what [the contract](storage.md#adapter-contract) promises: reading, saving, deleting, complete lists beyond one page, failure instead of cached or partial answers, error codes, changes from other devices, separate users, and `disposable` |
| 2. Contract text | Two gaps found in the code, to be written down, not changed: the Claude adapter also reports `not_granted`, `capability_disabled`, `capability_removed` and `transform_error`, which the workspace already handles; and every stored document needs the unique sort key `k`, or the Claude adapter's lists leave it out |
| 3. Shared browser helpers | `onResume` and `scopeOf` move unchanged from the Claude adapter to one shared file (TD-09). The scope values must stay identical, because copies of unsaved work are filed under them |
| 4. Platform object | One small description per platform: its name, its storage adapter or none, browser storage for unsaved work, and which of AI and files are available. Built for Claude, and in memory for tests and signed-out use. AI and files are only marked unavailable; their functions come with 1.6.4 and 1.6.5, when something uses them |
| 5. Boundary check | A test that fails if platform calls appear outside the platform adapters |

- **Depends on:** nothing external. No account, publication, new package or owner test.
- **Left out:** screens; a ChatGPT adapter, server or hosting; the transfer file (TD-07); a maintenance lock per platform (TD-08, needed only before activation); the data-layer additions TD-01 to TD-06; anything that unlocks maintenance.
- **Changes to existing code:** the Claude adapter (part 3), and the list of files in the existing test that loads them as browser scripts. The learning engine, merging, workspace, outbox, recovery and stored format stay as they are.

**Acceptance criteria**

1. The contract tests pass for both adapters. Each deliberately broken adapter (incomplete list, cached answer passed off as stored, swallowed failure, another user's data visible) makes them fail.
2. All 178 existing tests still pass, with no expected result changed.
3. No change under `src/core/`, nor in `workspace.js`, `outbox.js`, `recovery.js` or `maintenance.js`. Both maintenance locks stay `false`.
4. Scope values for the same user are the same as before.
5. A future adapter can be checked by adding one short test file.
6. The documents say that this is tested against simulations only. PV-10 and the other platform checks stay open.

**Afterwards:** the check of a time reference (TD-03), then the first private Artifact for PV-10 and [early maintenance validation](#early-maintenance-validation), each with its own approval.

**In scope**

- Production application shell and navigation, with the approved design and appearance (UX-01 to UX-03, UX-05, UX-06, D-08)
- Three sample decks of 15 cards and anonymous study (UX-04, PLT-08, Q-55)
- My Decks and manual card management (DCK-01, DCK-02, DCK-05)
- The approved study modes and assessment behaviour (STU-01 to STU-05), including the [answer-option checks not yet built](storage.md#other-limitations)
- Mastery, due counts, session progress and session accuracy where the approved deck and study screens show them (PRG-01 to PRG-04)
- Session persistence and cross-device resumption (STU-06, PLT-09)
- Storage integration (PLT-06), accurate save status, and recovery of unsaved work with Retry and Export
- Unsaved work of unknown origin (Q-52), card conflict resolution (Q-51) and deleted decks with restore (Q-50)
- Finish Session and End Session (Q-39); Study missed again and Flag incorrect card with correction by hand (Q-54)
- Progress dated in the future (PRG-08, Q-56), after its feasibility check (TD-03, TD-04)
- Detection of duplicate answer options (Rule 3)
- Generate and Progress as placeholders, in private development builds only; signed-in users land on My Decks (Q-53)
- Private Artifact integration and validation, including [early maintenance validation](#early-maintenance-validation)

**Excluded:** AI generation, direct document upload, general deck import and export, the Progress dashboard. Export of unsaved work for recovery stays in scope.

**Depends on:** the platform foundation, before the interface is built; the [technical dependencies](requirements.md#technical-dependencies); approval to publish each private Artifact.

**Validation**

| Check | Notes |
|---|---|
| PV-10, PV-13, PV-14, PV-15 | In the private application, on a laptop and a physical iPhone |
| PV-03, PV-11 | Capacity, persistence and a large library. Early, because a failure would change the storage design |
| PV-12, PV-16 | Trial of the maintenance functions: [below](#early-maintenance-validation) |
| PV-04, in part | Scheduling as used by the application; DEF-03 end to end |
| PV-05, in part | Recovery export with a real file |
| PV-06, in part | Private loading only |
| PV-07, in part | The screens built in this step |
| T-06, T-13 | Browser storage for unsaved work; real write rate and failure behaviour |
| Appearance button and the viewer's own theme | [Not tested](design.md#appearance-control) |

**Anonymous access cannot be fully validated in a private Artifact**, because signed-out visitors cannot open one. In this step it is checked only locally; the rest is in 1.6.7.

### Early maintenance validation

Storage and maintenance carry the highest risk, so they are tested as early as practical, not left to 1.6.7. **Synthetic data only.**

1. As soon as the real adapter has passed its basic checks (PV-10), run stages 1 to 5 of the [private maintenance test](validation.md#private-maintenance-test). They need a small test page, not the finished interface. PV-11 and PV-12 belong here too.
2. Stage 6 needs several days of ordinary study, so it starts once the study screen works.
3. If a stage fails, stop and resolve it before building more on the affected behaviour.

**A pass here unlocks nothing.** Compaction and permanent deletion stay locked on real data until the [activation gate](storage.md#activation-q-49) in 1.6.7.

## 1.6.4 AI Flashcard Generation

- **Scope:** the Claude generation adapter behind the platform interface, with a shared review list; AI-assisted checks that answer options do not mean the same (Rule 3); the final Generate page and landing behaviour (Q-53, Rule 1); GEN-01 to GEN-03; AI-written answer options (STU-05); regenerating cards (DCK-03); AI quality (AIQ-01 to AIQ-06).
- **Depends on:** 1.6.3; whether search returns usable links (T-09) for AIQ-04.
- **Validation:** PV-01, PV-02, T-09, T-12.

## 1.6.5 Document Upload & Import/Export

- **Scope:** document upload (GEN-04); export and import of decks and the whole library (DCK-04, A-05). **Proposed [P]:** the whole-workspace transfer file (PLT-11, Q-64), checked here between two workspaces and across platforms in 1.7.
- **Excluded:** scanned PDFs, handwriting, image extraction.
- **Depends on:** the generation workflow of 1.6.4, which the extracted text feeds; feasibility tests of file selection, extraction and size limits; an [extraction method](architecture.md#open-for-step-165) that fits the platform; the design of the upload control.
- **Validation:** PV-05, T-07, T-11, and GEN-04 with real files on desktop and iPhone.
- **Test documents:** automated tests use made-up files. The owner's sample study guide is for private testing only: it never goes into the repository or the published sample decks.

## 1.6.6 Progress & Learning Analytics

- **Scope:** the Progress dashboard, study history, date filters, deck and overall recall (PRG-02, PRG-05 to PRG-07); how the dashboard presents future-dated progress (PRG-08); removing a permanently deleted deck's history, once permanent deletion is active.
- **Depends on:** 1.6.3 for recorded study; 1.6.5 to check that imports do not count history twice.
- **Validation:** the analytics part of PV-04.

## 1.6.7 Production Validation

Final validation of the complete application **on Claude**. Its results do not count for ChatGPT. Earlier results count where the behaviour has not changed since.

- PV-01 to PV-16: close what is open, and recheck what later steps changed.
- Public access, signed-out study and duplication (PV-06). This needs link sharing, with its own approval.
- Full accessibility audit and physical devices (PV-07).
- **Activation gate:** final PV-16 results, then the owner's explicit approval, separately for compaction and for permanent deletion. Unlocking changes the code, so the unlocked build is checked again before release.

## 1.6.8 Public Release

- **Scope:** publish the application (PLT-02, PLT-04) and make the repository public (PLT-03), each with its own approval.
- **Depends on:** 1.6.7; no placeholder left; the owner's acceptance of the sample decks (Q-55); a check of which Claude plans and devices offer storage ([R-12](validation.md#risks)); compaction accepted and active, because [the document limit is otherwise reached in months](storage.md#measured-cost); permanent deletion accepted (Q-49); the owner's decision on REL-01 (T-05, Q-26); a duplication retest (R-05).

## 1.7 ChatGPT Deployment

- **Scope:** the ChatGPT adapters and deployment (PLT-12), reusing the shared core, storage logic and interface; transfer between Claude and ChatGPT (PLT-11); validation; release.
- **Excluded:** live synchronization between platforms; a separate desktop application.
- **Depends on:** the owner's choice of route; owner decisions on hosting, sign-in, privacy, retention and eligibility (Q-57 to Q-61, Q-63), before anything is hosted or any public user's data is stored; the platform interface from 1.6.3; 1.6.8, unless the owner decides to overlap them.
- **Validation:** the adapter contract tests; then storage, synchronization, conflicts, recovery, capacity, user isolation, accessibility and iPhone **again on this platform** ([rule](storage.md#other-platforms)); transfer in both directions with synthetic data. Maintenance needs its own trial and its own approval.
- **Release:** its own approval, with any platform review, policy and cost shown first.

## Open decisions

Statements: [requirements.md](requirements.md#open-questions).

| ID | Needed before |
|---|---|
| Q-57 to Q-61, Q-63 | 1.7 design and hosting |
| Q-62 | Any paid feature |
| Q-64 | The transfer work, proposed in 1.6.5 |
| Q-26 | 1.6.8 |

## What is not repeated

The closed [sync feasibility tests](sync-feasibility.md#results), the 14 cross-device checks and the 51 prototype passes are not run again. Three things are still needed and are not repetition:

- **E18 is only partially validated:** all facts were kept, but two compactions never demonstrably overlapped. Stage 4 of the maintenance test must try to show it.
- **E17** simulated its interruptions; a real force-close is PV-12.
- **Duplication** is retested before each release (R-05).
