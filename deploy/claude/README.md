# Claude Artifact package

**Public beta, released 2026-12-29:** build `7cfc8510d390` from commit `6e7b6fe`, with automatic compaction, is in a [new Artifact](https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz) since 2026-12-30 UTC: slug `2580b00a-e328-402b-8113-6223f888abcd`, version `1798598875-a8a3` (before it: build `42fc459039bc` from commit `d312ef7`, version `1798588852-ab8d`), contract 0.2.113, **public** ([evidence](../../docs/validation.md#the-beta-artifact), [results](../../docs/beta-acceptance.md#results)). Every new version needs the owner's approval and reaches everyone who opens the link; the one existing copy that was checked [did not receive it](../../docs/validation.md#existing-duplicate-after-the-update). Never delete or unshare it without approval.

**The older private Artifact below stays as it is.** [artifact.json](artifact.json) and the routine update still point to it: a routine update would switch compaction on for the decks in it, so it needs the owner's approval for that.

Makes the application ready for a private Artifact. **Status: build `ab18ec7654b4`, with the [save status](../../docs/validation.md#save-status-retry-and-export-milestone-18), is in a [private Artifact](https://claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn)** that only the owner can open: version `1798516717-d998`, since 2026-12-29 UTC ([evidence](../../docs/validation.md#private-update-with-save-status-and-the-test-artifact)). Its [manual tests](../../docs/claude-app-validation.md#seventh-round-save-status-retry-and-export) passed, reported by the owner, and it is the [rollback reference](#rollback-reference). The first build was published on 2026-12-27 ([evidence](../../docs/validation.md#private-publication)). What was checked before that: [validation](../../docs/validation.md#claude-package-private-development-build). Manual tests of the first build: [passed](../../docs/claude-app-validation.md#results), reported by the owner on 2026-12-28.

| File | Purpose |
|---|---|
| [build.js](build.js) | Writes `dist/claude/` (the files) and `dist/claude.json` (build id, commit, capabilities, size and SHA-256 of each file). Not in git; made again from the commit at any time |
| [rollback.js](rollback.js) | Writes `dist/claude-rollback/`: the same app with [new imports switched off](../../docs/import-export.md#rollback). Uses build.js and all its checks |
| [start.js](start.js) | The Claude start file. Replaces `src/start.js` in the package |
| [test-files/](test-files/) | Three made-up study guides for the manual tests, also used by the automated ones |

`node deploy/claude/build.js` works only from committed files, and refuses a package, the test build included, with an open or changed [maintenance lock](../../docs/storage.md#activation-q-49) or with anything meant for development only. The footer of the app shows the build id.

## Release candidate with import and export

**The candidate is in the [two private Artifacts](../../docs/validation.md#the-candidate-in-two-private-artifacts)** and passed the manual checks there; it is not in the public beta. **[Release checklist](../../docs/beta-acceptance.md#update-with-import-and-export).** It corrects the build before it, `222df72ac46b`, which [failed E-03](../../docs/validation.md#correction-a-deck-that-is-not-offered-covered-the-page). From commit `87d85f4`; the next commits must not change `src/` or `deploy/*.js`, or the ids change.

| Package | Command | Build | |
|---|---|---|---|
| Candidate | `node deploy/claude/build.js` | `f1eec91bb066` | 46 files; 6 new and 16 changed against the live beta, none removed. Same capabilities |
| Rollback | `node deploy/claude/rollback.js` | `f303a9eafe46` | The candidate with one setting changed. Reads, studies and exports imported decks, starts no import |

**Order,** each publishing step with the owner's approval:

1. Done on 2026-12-30: the candidate as a new version of the two private Artifacts, where the [manual checks](../../docs/claude-app-validation.md#ninth-round-import-and-export-dck-04) then passed and the screens were approved.
2. **Next:** a new version of the **public beta**, slug `2580b00a-e328-402b-8113-6223f888abcd`, base version `1798598875-a8a3`. It reloads every open page. Compare all files with `dist/claude.json`, the capabilities, the read value and the document count.
3. **If it has to be taken back: publish the rollback package there, never the old beta `7cfc8510d390`,** which would hide imported decks until a newer build returns. Copies that others made meanwhile keep the version they have.

## Test build

`node deploy/claude/build.js --test` writes `dist/claude-test/` and `dist/claude-test.json`: the same app files, plus [test-build/hold.js](test-build/hold.js), a bar with a **Hold saves** switch. Held saves are not handed to the platform until released and are lost if the page closes first; reading goes on. Its copies of unsaved work are kept apart from the app's. The title says TEST, and the production build refuses the file.

- **Was in the [test Artifact](https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW) on 2026-12-29 UTC**, until the [stage 6 build](#stage-6-build) replaced it. Owner-only: build `dd69c67cc2f7`, slug `fde0eeee-c698-4637-9abc-0d44ce5a4f87`, version `1798516802-2403`, contract 0.2.113. The Artifact is disposable, but is deleted only after its evidence is preserved ([checklist](../../docs/roadmap.md#final-release-checklist)).
- For [R-06](../../docs/claude-app-validation.md#r-06-online-interruption-with-delayed-saves). To run it again, it has to be published there again.
- Only in a **new, separate Artifact** with made-up data, never in the private Artifact of the app. Publishing it, or a new version of it, needs the owner's approval, with the same capabilities.

## Stage 6 build

`node deploy/claude/build.js --stage6` writes `dist/claude-stage6/`: the same app files, plus five files of [test-build/](test-build/) that run the [automatic compaction test](../../docs/validation.md#stage-6-test-build) in a disposable test area. **In the [test Artifact](https://claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW) since 2026-12-29 UTC**: build `28b5a5c60cf9` from commit `2d63b89`, version `1798582712-7479` ([evidence](../../docs/validation.md#stage-6-build-in-the-test-artifact)); [run once](../../docs/validation.md#stage-6-run-1-on-the-platform) the same day. For that Artifact only; another version needs the owner's approval. The made-up data of R-06 there is not touched. The production build refuses these files, and also any maintenance switch or test area in the app.

## Contents

- Every file that `src/index.html` loads, unchanged, and the PDF reader with its license.
- Instead of the memory platform: the Claude adapter, storage adapter and start file.
- Changed in `index.html` only: those script lines, the title, and the page description that Artifacts ask for.
- Not included: simulated AI, local start files, memory platform, private maintenance test. The memory *storage adapter* is included, because sample decks are studied in it.

## Capabilities

`{"sample": {}, "db": {}, "user": {}, "downloads": true}` declared in both Artifacts (contract 0.2.113). Without `downloads` the app offers the export as text only. A further capability needs the owner's approval and `declare_capabilities` **before** the code that uses it is published.

| Capability | For |
|---|---|
| `sample` | Cards by Claude on the user's own plan. No images, no web search |
| `db` | Storage. Default rules; the app uses only the user's private area, `data/users/<id>/` |
| `user` | The id that names this area. No name or address is asked for |
| `downloads` | The export of unsaved work as a file. The viewer confirms each file |

## Publishing (needs the owner's approval)

1. Build, and compare the id with the approved one.
2. `publish_files` with every file in `dist/claude.json`, its title and an icon, without `slug`: a **new** Artifact, visible only to its owner. No existing Artifact is touched. The approval prompt can show a slug all the same ([below](#the-slug-in-the-approval-prompt)).
3. Check that the read value is `owner`, before anything is declared.
4. `declare_capabilities` with the four above. Until then the page shows only the sample decks and can store nothing.
5. Check: `list_files` against the SHA-256 values, `read_declaration`, and the read value again.
6. Record the link and build id in the [plan](../../docs/claude-app-validation.md).

### The slug in the approval prompt

**Observed on 2026-12-27:** our call to `publish_files` held no `slug`, but the approval prompt showed one. The owner refused that call. The server did not know the slug, and it was in neither the list of Artifacts nor the repository. The same call, sent again and approved, made a new Artifact under a **different** slug.

**Not confirmed:** the cause. Messages inside Claude Code 2.1.358 suggest that it reserves a slug for a new Artifact before it uploads the files. We found no documentation of this.

So a slug in the prompt does not by itself mean that something is overwritten. Compare it with `list_artifacts`, and refuse the call if it is there or if the prompt shows a `base_version`, unless a new version of that Artifact was approved.

## A new version of the Artifact

Needs the owner's approval. The Artifact is the **same** one, so the decks stay.

1. Build from a clean checkout, and compare the id with the approved one.
2. `get_artifact` for slug `70848699-06d9-455f-9a24-b63c5328f635`: the live version should be the one in [artifact.json](artifact.json) and the read value `owner`. Stop if not.
3. `publish_files` with that slug, that version as `base_version`, and the files of `dist/claude.json` that differ from the live ones (`list_files`). The others stay as they are; a file that the build no longer has goes in `remove`.
4. Check: `list_files` against the SHA-256 value of **every** file, `read_declaration` (exactly the capabilities above), and the read value.
5. Put the new version id in [artifact.json](artifact.json) and above, commit and push, and run the manual tests for what changed.

Claude Code does not ask at step 3 when the call is a **routine update**: this slug; the `base_version` of `artifact.json`; nothing but `files` and `label`; every file from `dist/claude/`, as the build of the committed code makes it; and `src/` and `deploy/` committed and pushed. Anything else asks, for example `remove`, a new title or `shared_live` ([hook](../../.claude/hooks/ask-artifact.js)). The missing prompt is not the approval: the owner gives that in the conversation.

## Rollback reference

**Build `ab18ec7654b4`, from commit `a941a51`**, Artifact version `1798516717-d998`: accepted by the owner as the reference on 2026-12-29, after its [checks](../../docs/claude-app-validation.md#seventh-round-results), [within limits](../../docs/validation.md#save-status-checks-on-the-platform-milestone-18). Keep the commit in the history.

To go back to it from a later build, check out `a941a51` in a separate clone, build, compare the id, and publish it as a new version of the same Artifact, with the owner's approval. Going back has not been tried. Decks stay with the Artifact, so check first that the old build can read what newer ones have stored.

Earlier history:

| Build | Commit, version | Owner's result |
|---|---|---|
| `21aba68bab0d` | `79a903a`, `1798502805-7f13` | S-01 to S-05 [passed](../../docs/claude-app-validation.md#sixth-round-card-order-and-mastery-explanations). The reference until Milestone 18 closed |
| `0b0a0c560470` | `65aa13d`, `1798496267-dd0c` | P-01 to P-06 [passed](../../docs/claude-app-validation.md#fifth-round-progress-dashboard) |
| `3ae6bc3e9044` | `160b4b0`, `1798493546-f428` | X-01 and X-02 [passed](../../docs/claude-app-validation.md#fourth-round-final-refinements). The reference until Milestone 17 closed |
| `a5eaffd90f1a` | `350a969`, `1798423225-5e16` | V-01 to V-08 [passed](../../docs/claude-app-validation.md#results). The reference until 2026-12-28 |
| `05385de0102d` | `2604544`, `1798488338-2eef` | U-04 [failed](../../docs/claude-app-validation.md#second-round-ux-improvements) with the iPhone sideways; the rest passed |
| `6323500e50ed` | `d2910e4`, `1798492056-d837` | W-01 to W-03 [passed](../../docs/claude-app-validation.md#third-round-refinements); tablet not tested |

The builds after `a5eaffd90f1a` changed screens and the order in which a new session takes its cards, not the shape of what is stored.

## Later versions

Later versions go to the **same** Artifact, because the decks are stored with it: deleting it deletes them (R-07). A new version reloads every open page, which loses cards that are not in a deck yet, so don't publish during a test.
