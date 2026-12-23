# Extended storage sync test harness

A private test page for the open platform questions in [docs/sync-feasibility.md](../../docs/sync-feasibility.md). Separate from the [first harness](../sync-harness/README.md) and its Artifact, and not part of AI Flashcards. **Not yet published or run on the platform.**

| File | What it is |
|---|---|
| [index.html](index.html) | The page: controls, 26 tests with results, log, cleanup |
| [handoff-prompt.md](handoff-prompt.md) | Prompt for Claude Desktop to create the private Artifact |
| [smoke.test.js](smoke.test.js) | Local checks with a **simulated** `claude`; not part of `npm test` |

```
node --test feasibility/sync-harness-extended/smoke.test.js
```

Needs Microsoft Edge. Set `SCREENSHOT_DIR` to save layout screenshots.

## Safety

- Capabilities: `db` and `user`. Everything is under `data/users/<you>/synctest-ext/`; the user id is never shown or copied.
- Loading writes nothing. Batches state their size and wait for confirmation; Stop ends a batch before its next call (a pending call cannot be cancelled).
- A batch stops at the first error. A write with no definite answer is logged as uncertain.
- Cleanup needs a tick and a confirmation, and deletes only the test collections. Reconnect every device first, or a pending write can reappear.

## Running a test

Open the test in the list, follow its steps, take the named screenshot, choose Pass, Fail or Not Tested, and comment. "Copy results and log" gives the report. Keep the log of each device: it is lost on reload, so copy it before closing (results and comments are kept where the browser allows).
