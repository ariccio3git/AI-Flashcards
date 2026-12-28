# Claude Artifact package

Makes the application ready for a private Artifact. **Status: prepared, not published.** What was checked and what was not: [validation](../../docs/validation.md#claude-package-private-development-build). Manual tests: [plan](../../docs/claude-app-validation.md).

| File | Purpose |
|---|---|
| [build.js](build.js) | Writes `dist/claude/` (the files) and `dist/claude.json` (build id, commit, capabilities, size and SHA-256 of each file). Not in git; made again from the commit at any time |
| [start.js](start.js) | The Claude start file. Replaces `src/start.js` in the package |
| [test-files/](test-files/) | Three made-up study guides for the manual tests, also used by the automated ones |

`node deploy/claude/build.js` works only from committed files, and refuses a package with an open maintenance lock or with anything meant for development only. The footer of the app shows the build id.

## Contents

- Every file that `src/index.html` loads, unchanged, and the PDF reader with its license.
- Instead of the memory platform: the Claude adapter, storage adapter and start file.
- Changed in `index.html` only: those script lines, the title, and the page description that Artifacts ask for.
- Not included: simulated AI, local start files, memory platform, private maintenance test. The memory *storage adapter* is included, because sample decks are studied in it.

## Capabilities

`{"sample": {}, "db": {}, "user": {}}`, runtime contract 0.2.113.

| Capability | For |
|---|---|
| `sample` | Cards by Claude on the user's own plan. No images, no web search |
| `db` | Storage. Default rules; the app uses only the user's private area, `data/users/<id>/` |
| `user` | The id that names this area. No name or address is asked for |

## Publishing (needs the owner's approval)

1. Build, and compare the id with the approved one.
2. `publish_files` with every file in `dist/claude.json`, its title and an icon, without `slug`: a **new** Artifact, visible only to its owner. No existing Artifact is touched.
3. `declare_capabilities` with the three above. Until then the page shows only the sample decks and can store nothing.
4. Check: `list_files` against the SHA-256 values (the server may rewrite the title in `index.html`), `read_declaration`, and that the read value is `owner`.
5. Record the link and build id in the [plan](../../docs/claude-app-validation.md).

Later versions go to the **same** Artifact, because the decks are stored with it: deleting it deletes them (R-07). A new version reloads every open page, which loses cards that are not in a deck yet, so don't publish during a test.
