# Architecture

Evidence and finding IDs refer to [validation.md](validation.md); requirement IDs to [requirements.md](requirements.md).

## Approved for the Claude deployment (owner, 2026-12-21)

Since 2026-12-23 the application has [two deployment targets](#platform-independence-d-11). A-01 to A-03 describe the Claude one. A-04 and A-05 apply to both.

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

## Platform independence (D-11)

Approved by the product owner on 2026-12-23 (Option B; [decision](requirements.md#approved-decisions-2026-12-23-platform-independence)).

```
             One shared codebase
  screens | learning engine | storage and merge logic | card checks | file formats
                         |
              small platform interface
        sign-in | AI | storage and sync | files | deployment
              /                          \
   Claude deployment              ChatGPT deployment
   public Artifact, user's copy   route and host not decided (Q-57, Q-58)
              \                          /
          whole-workspace transfer file (no live sync)
```

| Part | Shared | Claude | ChatGPT |
|---|---|---|---|
| Learning engine, merging, sessions, recovery | Yes, as built | | |
| Screens and design | Wherever technically feasible | | Limits depend on the route |
| Sign-in | Shows who is signed in, if known | The Claude account, in the user's copy | Open (Q-59) |
| AI generation | Settings, checks, one review list | The app asks Claude and gets cards back | ChatGPT writes cards and delivers them: [feasible](chatgpt-feasibility.md#result) in a private plugin; the production route is open (Q-57) |
| Storage and synchronization | Workspace logic and [adapter contract](storage.md#adapter-contract) | Artifact storage | Open (Q-58) |
| Files | Formats and checks | Artifact download | Open |
| Maintenance lock | Same rules | Own validation and approval | Own validation and approval |

**Rules**

- Platform calls exist only in platform adapters. Shared code asks what is available, not which platform it is on (extends D-01).
- An interface covers what both platforms need now. No general plugin system and no framework (D-03).
- Working components change only where a platform call or assumption is in the way (TD-09).
- Any server code or packages the ChatGPT deployment needs stay inside it.
- Generated cards may arrive as an answer or as a delivery; both end in the same checks and review, and nothing is saved before the user accepts (AIQ-02).

### Platform interface

Built in Stage B and [tested in simulation](validation.md#platform-foundation-step-163-stage-b). The Claude platform is in use in the public beta since 2026-12-29, checked there [within limits](beta-acceptance.md#results). Each deployment gives the shared code one object ([platform.js](../src/platform/platform.js)):

| Member | Content |
|---|---|
| `storage` | A [storage adapter](storage.md#adapter-contract), or `null`: use the memory adapter and warn that nothing is saved |
| `recovery` | Copies of unsaved work in this browser, or `null` |
| `ai` | `{ name, ask(prompt, { signal, onText }) }`, or `null`. Resolves with the reply read as JSON; rejects with one of the platform-independent codes in `AI_ERRORS` and what was written until then |
| `saveFile` | `saveFile(filename, text)`, or `null`: offers the user a file. Rejects with `declined` or `failed`. A resolved call does not show that the file was kept |
| `olderCopies` | `{ steps, message }`, or `null`: how decks get out of a copy that has no export ([why](import-export.md#copies-made-before-this-feature)). Only Claude has such copies |
| `capabilities` | One state for each of `identity`, `persistence`, `sync`, `ai`, `readFiles` and `saveFiles` |
| `can(name)` | `true` only for `available`. An unknown name is an error, not "no" |
| `name` | For diagnostics and wording, never for decisions |

| State | Meaning |
|---|---|
| `available` | Works now |
| `unavailable` | Built, but not for this user or view, for example signed out |
| `not_built` | The application does not have it yet. Says nothing about the platform |
| `unsupported` | The platform cannot do it |

| Area | Where it is handled | Claude | Memory |
|---|---|---|---|
| Storage | `storage` | `available` with a personal area, otherwise `unavailable` | Works, but `persistence` is `unsupported` |
| Sign-in and identity | `identity`; users are kept apart by `storage.scope` | As storage | `unsupported` |
| Synchronization | `sync`; `subscribe` and `onResume` of the adapter | As storage | `unsupported` |
| AI generation | `ai` (Step 1.6.4) | `sample.json` on the user's own plan: `available` where Claude offers it, otherwise `unavailable` | `unsupported`; `available` with a simulated AI passed in |
| Files | `readFiles`: the page reads what the user picks, so no function. `saveFiles`: `saveFile` (`downloads` on Claude) | `available`, `available` or `unavailable` | `available`, `not_built` |

- `openClaudePlatform({ claude, page, browserStorage })` and `openMemoryPlatform()` make them. The memory platform is for tests, local development and use where nothing can be saved.
- Claude does not say why there is no personal area: signed out and access refused look the same. A failed opening is an error and must not be shown as signed out.
- There is no ChatGPT platform yet. Adding one: [storage](storage.md#adding-an-adapter), then its own file in `src/platform/` that states every capability.

### Platform boundaries

[platform-boundaries.test.js](../tests/platform-boundaries.test.js) checks every script and page under `src/`. Comments are ignored. Prototypes, feasibility harnesses, tests and documents are not checked.

| Not allowed in shared code | Allowed in |
|---|---|
| Calling a platform (`claude.`, `openai.`) | [artifact-adapter.js](../src/storage/artifact-adapter.js) and, for AI, [platform/claude.js](../src/platform/claude.js) |
| Naming a platform | Also [private-test.js](../src/storage/private-test.js) |
| Opening a platform's adapter directly | The same three files |
| Holding a [maintenance lock](storage.md#activation-q-49) | [artifact-adapter.js](../src/storage/artifact-adapter.js), for Claude. [maintenance.js](../src/storage/maintenance.js) only reads it |
| Browser storage | Nowhere; it is passed in by the deployment's start page |
| Network requests, loading code | [files/pdf.js](../src/files/pdf.js), which loads the PDF reader from the app's own files and nothing else |
| Using the page, in `core/`, `storage/` and `platform/` | [platform/browser.js](../src/platform/browser.js). Future screens may use the page |

A new exception goes into the list in [boundaries.js](../tests/support/boundaries.js) and this table, and is an architecture decision. The check reads text: it catches mistakes, not deliberate disguise. `src/vendor/` holds unchanged code of others and is not checked.

### Application screens

Built on 2026-12-27 (Step 1.6.3). Plain scripts under `src/`, loaded by [index.html](../src/index.html) in order; no build.

| File | Holds |
|---|---|
| [core/samples.js](../src/core/samples.js) | The sample decks (D-02). Their ids are passed to the workspace as `reservedDeckIds` |
| [core/transfer.js](../src/core/transfer.js), [core/sha256.js](../src/core/sha256.js) | The [file of exported decks](import-export.md#the-file), its check with a checksum, and the preview figures (DCK-04). Pure |
| [core/import-area.js](../src/core/import-area.js), [storage/transfers.js](../src/storage/transfers.js) | [Export and import](import-export.md#step-2-as-built) through the workspace |
| [ui/model.js](../src/ui/model.js) | What the deck screens show, checks of typed text, wording of refusals. Pure |
| [ui/dom.js](../src/ui/dom.js), [ui/dialog.js](../src/ui/dialog.js) | Page elements, with text never read as HTML; the one dialog |
| [ui/editor.js](../src/ui/editor.js), [ui/pages.js](../src/ui/pages.js) | The card editor; the pages, in parts that are redrawn only when their content changed |
| [ui/study-model.js](../src/ui/study-model.js), [ui/study.js](../src/ui/study.js) | Which cards a session takes, where it resumes and its results (pure); choosing a deck, the session, results and the keyboard |
| [ui/app.js](../src/ui/app.js) | `startApp({ openPlatform, development, build })`: opening the workspace, navigation, appearance, deck actions, version number and build id |
| [ui/transfer-model.js](../src/ui/transfer-model.js), [ui/transfer.js](../src/ui/transfer.js) | What the [import and export screens](import-export.md#step-4-as-built) say (pure); the page and the export dialog |
| [core/generation.js](../src/core/generation.js), [core/quality.js](../src/core/quality.js) | Requests to the AI, reading its replies, limits of the input; hints on duplicates, passages and weak cards. Pure |
| [files/extract.js](../src/files/extract.js), [files/pdf.js](../src/files/pdf.js) | The text of a [study guide](#study-guides-gen-04) |
| [ui/generate.js](../src/ui/generate.js) | The Generate form, the review, and adding to a deck |
| [start.js](../src/start.js) | Local development on the memory platform. **Each deployment replaces it** with a start file that opens its platform and passes in browser storage |
| [deploy/claude/](../deploy/claude/README.md) | The Claude start file, and the script that makes the [package](#claude-package) |

- `development: true` marks a local build in the footer. No placeholder is left (Q-53), so the app also starts without it, and the package check refuses it.
- **Generation:** one request at a time, only when the user asks, never repeated by the code. A reply that breaks off still gives its complete cards. Generated cards stay in the open page until the user adds them; all of them enter a deck in one stored document (`addCards`).
- **Untrusted text:** topics, notes, documents and existing cards go into a request as quoted JSON, marked as data, with our instruction last. The request offers no tools and no web search, and a reply is only read as card text, never as HTML. A document can still mislead the AI about its subject; that is what the review and the passage check are for.
- **Local trial:** `npm start` serves the app with a [simulated AI](../dev/simulated-ai.js) that also plays the failures. It is outside `src/` and never part of a deployment.
- Sample decks are studied in a **second workspace in memory**, created by `startApp` without recovery: the same session rules as personal decks, nothing stored and nothing in personal Progress (D-02). It is gone when the app closes.
- The screens tell loading, unreachable, no personal storage, too old a version and lost access apart. A workspace is called empty only after it was read completely.
- Only the [save status](storage.md#save-status-on-screen) calls work saved. There is no standing development notice any more (UI-4).

### Claude package

[build.js](../deploy/claude/build.js) derives the package from `src/index.html`: production files unchanged, the Claude platform and start file instead of the local ones. This is copying, not bundling (D-03, D-05).

- The start file is outside `src/`, like the local ones in `dev/`, so [the boundary rules](#platform-boundaries) need no exception. It passes in `window.claude` and `localStorage`; if the browser refuses the latter, the app runs without copies of unsaved work.
- Capabilities: `sample`, `db`, `user` and, since 2026-12-28, `downloads` (export), each without options.
- The build id is a fingerprint of the content. The app shows it in the footer, so that a result can be traced to its files.
- Paths are relative, and the PDF reader finds its files from the address of its own script. So the page needs no fixed address; not yet observed on the platform.

**Evidence:** Claude behaviour is partly [observed](#platform-behaviour-this-relies-on). For ChatGPT, [FT-1](chatgpt-feasibility.md#result) observed generation, delivery and review in a private plugin on one Plus account. Everything else about it is [documented or assumed](chatgpt-feasibility.md#what-is-known).

**Accepted consequences:** two deployments to test and release; no automatic synchronization between them; platform rules can change on either side.

## Implementation decisions (approved 2026-12-21)

```
UI: Generate | My Decks | Study | Progress      (adapters shown: Claude deployment)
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
| D-06 | **Revised 2026-12-23: write-once documents.** Every operation writes one new document of immutable facts, never changed afterwards; reading merges them. Content, progress and deletion markers stay separate. Recovery handling for damaged and missing data. Replaces two shared documents per deck (2026-12-21) and documents per writer (2026-12-22) | The platform has no transactions, and late writes were observed. Without overwriting, retries, late writes and compaction cannot destroy anything | One document per save until compacted. Compaction is on for Claude since 2026-12-29; permanent deletion is built but locked ([storage.md](storage.md#activation-q-49)) |
| D-10 | **Added 2026-12-23:** nothing is destroyed by time. Decks are permanently deleted only by the user (Q-44), and history is kept exactly (Q-48) | No reliable clock is documented, and summing up history cannot be exact | Storage grows with use and is limited; deleted decks take up space until the user acts |
| D-07 | **Amended:** versioned JSON for storage and for export, which includes progress and distractors. Every version imports all earlier export formats. **Amended 2026-12-30:** imports add facts; a deck that is already here is updated only after the user confirms ([design](import-export.md)) | Copies do not update, so export and import are the upgrade path (A-05) | Each schema change needs a migration and a test with old files |
| D-09 | **Added 2026-12-22:** saved data synchronizes across a user's devices, unfinished sessions resume, and changes merge automatically when safe (PLT-09, STU-06) | Smooth continuity between devices | Built in the data layer; remaining [platform assumptions](storage.md#unverified-platform-dependencies) |
| D-12 | **Added 2026-12-30, built the same day:** an import is written to a [separate collection](import-export.md#saving) and stays hidden until a completion record lists all of it. Paths come from the content | The platform has no transactions; an interrupted import must not show half a deck or need a deletion | One more collection to read, first. Older builds do not show it ([rollback](import-export.md#rollback)). Moving it into the ordinary documents ([settling](import-export.md#settling)) needs its own approval |
| D-08 | The app shows its version number | Users and support can tell an old copy from a new one | A release step sets the number; it also goes into export files |
| D-11 | **Added 2026-12-23:** one platform-independent codebase, separate Claude and ChatGPT deployments ([above](#platform-independence-d-11)) | Users choose their AI; the core already has no platform calls | A small platform interface, shared adapter contract tests, validation per platform |

Details: [storage-analytics.md](storage-analytics.md), [learning-model.md](learning-model.md).

## Status

**2026-12-30:** the Claude deployment is a [public beta](beta-acceptance.md), with import and export. There is no ChatGPT deployment. The paragraphs below give the way there.

The UI/UX design milestone was completed and approved on 2026-12-22. Production development starts fresh (D-03): neither prototype's code is reused as is.

Steps, scope and status: [roadmap.md](roadmap.md). The [extended sync feasibility](sync-feasibility.md) work is closed; production synchronization in the application [passed the owner's online test](claude-app-validation.md#results) and the [release checks](beta-acceptance.md#results), and is otherwise not validated. On test pages, the storage adapter's [basic behaviour](validation.md#pv-10-results) and [two-device use](validation.md#early-maintenance-validation-step-163) passed, for one account.

Design approval does not verify platform behaviour; see [required production validation](validation.md#required-production-validation).

## Study guides (GEN-04)

Chosen on 2026-12-27 after checking the documented platform limits (F-17, F-18) and trying it with made-up files under the same page restrictions. The owner [left the choice](requirements.md#approved-decisions-2026-12-27-generation-and-document-upload) to that assignment.

| Format | Method | Why |
|---|---|---|
| TXT | Browser: UTF-8, UTF-16 or Windows-1252 | |
| DOCX | Browser: `DecompressionStream`, then the visible text of the main document part. Not read: headers, footnotes, pictures, list numbers | A library would add size without better text |
| PDF | [PDF.js](../src/vendor/pdfjs/README.md) 6.5.438, legacy build, 1.9 MB, Apache 2.0, unchanged in the repository. Loaded only when a PDF is chosen, in its own worker; without a worker it falls back to the page | Reading PDFs reliably is not something to write ourselves. It fits D-03: plain files, no build. Not from a CDN: no outside service at run time |

- **Limits:** 25 MB a file, 40 MB of unpacked Word text, 500 pages, 600,000 characters in all. One request takes 60,000 characters, which fits Claude's 256 KiB in any script; longer documents are used in parts that the user chooses. The numbers are ours, **not measured on a phone**.
- **Privacy:** the file is read in the browser and dropped. Its text stays in the open page and goes to the AI with a request. Stored are the cards, each with the passage it rests on (up to 300 characters).
- **Known gaps:** PDFs in Chinese, Japanese or Korean that rely on predefined character maps, which are left out for size; text order in complicated layouts. The user sees the extracted text and can correct it first.
- **Before each release:** check PDF.js for security updates, because it reads files from strangers.

## Platform behaviour this relies on

| Behaviour | Status |
|---|---|
| A Free user can duplicate the public Artifact | Observed (user-reported) |
| Native AI and private storage work in the copy | Observed (user-reported) |
| File download works in the copy | Observed (user-reported) |
| Storage and native AI work on phones | Observed (user-reported, V22, V23); device not recorded |
| The storage adapter saves, pages, reports changes and fails as unavailable offline | Observed (user-reported, [PV-10](validation.md#pv-10-results)); six scenarios not tested |
| A lease's expiry gives the platform's time | Observed (user-reported, [TD-03](validation.md#td-03-results)); **not documented**, not used by the application |
| The same for a second paid account | Not tested |
| Capabilities stay declared in future duplicates of new versions | Not tested beyond the prototype |

These are facts about Claude only. Anthropic can change these rules (R-05). Re-run the duplication test before each release.

## Prototype

[prototype/](../prototype/) holds `core.js` (pure logic), `app.js` (platform and browser glue) and `index.html`. It answered the feasibility question and is throwaway code: it does not set the application's structure. It contains no simulated behaviour; the stand-in used by tests lives only in [tests/browser.test.js](../tests/browser.test.js).

[design-prototype/](../design-prototype/) is a separate, fully simulated UI for design review ([design.md](design.md)). It shares no code with `prototype/` and is not the production application.
