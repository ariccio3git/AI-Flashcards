# Claude Artifact package

**Public beta, released 2026-12-29:** build `fba60c8aa7b9` from commit `2e87e98`, with the notices for PDF.js, is in its [Artifact](https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz) since 2026-12-31, 02:48 UTC: slug `2580b00a-e328-402b-8113-6223f888abcd`, version `1798685339-f5bf` (before it: `f1eec91bb066` from commit `87d85f4`, version `1798672273-a044`; `7cfc8510d390` from commit `6e7b6fe`, version `1798598875-a8a3`; first: `42fc459039bc` from commit `d312ef7`, version `1798588852-ab8d`), contract 0.2.113, **public** ([evidence](../../docs/validation.md#the-beta-artifact), [results](../../docs/beta-acceptance.md#results)). Every new version needs the owner's approval and reaches everyone who opens the link; the one existing copy that was checked [did not receive it](../../docs/validation.md#existing-duplicate-after-the-update). Never delete or unshare it without approval.

**It is the only Artifact of the project.** The older private Artifact and all test Artifacts were [deleted on 2026-12-30](../../docs/validation.md#artifact-cleanup-227). There is no routine update any more: Claude Code asks before every publication.

This folder makes the application ready for an Artifact. The first build was published privately on 2026-12-27 ([evidence](../../docs/validation.md#private-publication), [checks before it](../../docs/validation.md#claude-package-private-development-build), [manual tests](../../docs/claude-app-validation.md#results)).

| File | Purpose |
|---|---|
| [build.js](build.js) | Writes `dist/claude/` (the files) and `dist/claude.json` (build id, commit, capabilities, size and SHA-256 of each file). Not in git; made again from the commit at any time |
| [rollback.js](rollback.js) | Writes `dist/claude-rollback/`: the same app with [new imports switched off](../../docs/import-export.md#rollback). Uses build.js and all its checks |
| [start.js](start.js) | The Claude start file. Replaces `src/start.js` in the package |
| [test-files/](test-files/) | Three made-up study guides for the manual tests, also used by the automated ones |

`node deploy/claude/build.js` works only from committed files, and refuses a package, the test build included, with an open or changed [maintenance lock](../../docs/storage.md#activation-q-49) or with anything meant for development only. The footer of the app shows the build id.

## Release with import and export

**In the public beta since 2026-12-30** ([release checklist](../../docs/beta-acceptance.md#update-with-import-and-export)), after the manual checks in [two private Artifacts](../../docs/validation.md#the-candidate-in-two-private-artifacts). It corrects the build before it, `222df72ac46b`, which [failed E-03](../../docs/validation.md#correction-a-deck-that-is-not-offered-covered-the-page). From commit `87d85f4`; once `src/` or `deploy/*.js` change, build both ids from that commit in a separate clone.

| Package | Command | Build | |
|---|---|---|---|
| Release | `node deploy/claude/build.js` | `f1eec91bb066` | 46 files; 6 new and 16 changed against the beta before it, none removed. Same capabilities |
| Rollback | `node deploy/claude/rollback.js` | `f303a9eafe46` | That build with one setting changed. Reads, studies and exports imported decks, starts no import |

**Licensing-only update (22.8.1),** from commit `2e87e98`: live `fba60c8aa7b9`, 47 files, and its rollback package `9332dc8bcf88`. Each is the package above with `THIRD-PARTY-NOTICES.txt` added and another build id ([record](../../docs/validation.md#the-beta-artifact)).

**If it has to be taken back,** with the owner's approval: publish the rollback package there as a new version, with the live version as base, **never the old beta `7cfc8510d390`,** which would hide imported decks until a newer build returns. Copies that others made meanwhile keep the version they have. Going back has never been tried on the platform.

## Test build

`node deploy/claude/build.js --test` writes `dist/claude-test/` and `dist/claude-test.json`: the same app files, plus [test-build/hold.js](test-build/hold.js), a bar with a **Hold saves** switch. Held saves are not handed to the platform until released and are lost if the page closes first; reading goes on. Its copies of unsaved work are kept apart from the app's. The title says TEST, and the production build refuses the file.

- **History:** build `dd69c67cc2f7`, version `1798516802-2403`, was in the [test Artifact](../../docs/validation.md#artifact-cleanup-227) on 2026-12-29 UTC for [R-06](../../docs/claude-app-validation.md#r-06-online-interruption-with-delayed-saves), until the [stage 6 build](#stage-6-build) replaced it. That Artifact is deleted.
- To run it again: only in a **new, separate, private Artifact** with made-up data, never in the public beta, with the same capabilities and the owner's approval.

## Stage 6 build

`node deploy/claude/build.js --stage6` writes `dist/claude-stage6/`: the same app files, plus five files of [test-build/](test-build/) that run the [automatic compaction test](../../docs/validation.md#stage-6-test-build) in a disposable test area. **History:** build `28b5a5c60cf9` from commit `2d63b89`, version `1798582712-7479`, was in the [test Artifact](../../docs/validation.md#artifact-cleanup-227) from 2026-12-29 UTC ([evidence](../../docs/validation.md#stage-6-build-in-the-test-artifact)) and [run once](../../docs/validation.md#stage-6-run-1-on-the-platform) the same day. That Artifact is deleted; another run needs a new one, with the owner's approval. The production build refuses these files, and also any maintenance switch or test area in the app.

## Contents

- Every file that `src/index.html` loads, unchanged, and the PDF reader with its license.
- Instead of the memory platform: the Claude adapter, storage adapter and start file.
- Changed in `index.html` only: those script lines, the title, and the page description that Artifacts ask for.
- Not included: simulated AI, local start files, memory platform, private maintenance test. The memory *storage adapter* is included, because sample decks are studied in it.

## Capabilities

`{"sample": {}, "db": {}, "user": {}, "downloads": true}` declared in the public beta (contract 0.2.113). Without `downloads` the app offers the export as text only. A further capability needs the owner's approval and `declare_capabilities` **before** the code that uses it is published.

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

**Needs the owner's explicit approval, every time,** given in the conversation for that build. Claude Code asks as well ([hook and rules](../../docs/workflow-optimization.md#configuration-changes)); accepting its prompt does not replace the approval. The Artifact is the **same** one, so the decks stay.

1. Build from a clean checkout, and compare the id with the approved one.
2. `get_artifact` for slug `2580b00a-e328-402b-8113-6223f888abcd`: the live version should be the one at the top of this page and the read value `public`. Stop if not.
3. `publish_files` with that slug, that version as `base_version`, `shared_live` and `artifact_title` as read in step 2, and the files of `dist/claude.json` that differ from the live ones (`list_files`). The others stay as they are; a file that the build no longer has goes in `remove`.
4. Check: `list_files` against the SHA-256 value of **every** file, `read_declaration` (exactly the capabilities above), and that the read value is unchanged.
5. Put the new version id and build at the top of this page, and run the manual tests for what changed. Commit and push as the [playbook](../../docs/project-playbook.md) says.

## Rollback reference

**For the public beta:** the rollback package `f303a9eafe46`, or `9332dc8bcf88` with the notices, [above](#release-with-import-and-export). To undo only the licensing update: `f1eec91bb066`. None of this has been tried on the platform.

**History, no longer usable:** build `ab18ec7654b4`, from commit `a941a51`, version `1798516717-d998`, was the reference for the older private Artifact, accepted by the owner on 2026-12-29 after its [checks](../../docs/claude-app-validation.md#seventh-round-results), [within limits](../../docs/validation.md#save-status-checks-on-the-platform-milestone-18). That Artifact is deleted, with its decks. Never publish this build to the public beta: like the old beta, it cannot show imported decks. Keep the commit in the history.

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

Later versions go to the **same** Artifact, the public beta, because the decks are stored with it: deleting it deletes them (R-07). A new version reloads every open page, which loses cards that are not in a deck yet.
