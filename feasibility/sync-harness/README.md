# Storage sync test harness

A throwaway page for finding out whether the platform can support [cross-device sync and session resumption](../../docs/requirements.md#approved-decisions-2026-12-22-step-162). **The product owner ran it on 2026-12-22 and marked all nine stages Pass** ([results and limits](../../docs/validation.md#cross-device-feasibility-step-162)). It is not application code, shares nothing with `src/`, and its code is not to be reused.

| File | Purpose |
|---|---|
| [index.html](index.html) | The whole harness, self-contained |
| [handoff-prompt.md](handoff-prompt.md) | Prompt for creating the private Artifact in Claude Desktop |
| [smoke.test.js](smoke.test.js) | Checks the page's own logic against a simulated `claude` object. `node --test feasibility/sync-harness/smoke.test.js`; needs Microsoft Edge; not part of `npm test` |

Written against runtime contract **0.2.111**. Capabilities to declare: `db` and `user`, with no rules.

## What the documentation says

Read 2026-12-22 with the platform's `describe_capabilities` tool (no public URL). **Documented, not observed.**

| Topic | Documented behaviour |
|---|---|
| Availability | `claude.use("db")` resolves `null` when unavailable, possibly after 60 s or more |
| Private area | `data/users/<id>/`, private even from the owner; `<id>` is `await user.id()` |
| Read | `doc.get()` gives `exists` (a boolean), `data()` (frozen) and `metadata.fromCache`, `metadata.hasPendingWrites` |
| Write | `set(object)` replaces the document; `update(object)` merges nested objects, replaces arrays and needs an existing document; `delete()`. Last writer wins, no transactions |
| Lease | `doc.acquire({ holder, ttlMs, data })` resolves `{ acquired, version, expiresAt, holder }`. `ttlMs` 1,000 to 600,000, default 30,000. Same holder renews. No release call. Cooperative: other writes are not blocked |
| Live updates | `onSnapshot(next, error)` on a document or query returns an unsubscribe function; falls back to about 30 s refresh; at most 64 subscriptions |
| Cached reads | A cached snapshot can be older than what another device saved |
| Limits | 256 KiB and 32 levels per document; 25,000 documents and 100 MB per database; query `limit` up to 1,000. A collection too large to read whole arrives as `fromCache: true` |
| Errors | `invalid_argument`, `resource_exhausted` (rate, subscriptions, leases), `quota_exceeded`, `unavailable` (retry once after a short random delay), `revoked`, `not_granted`, `capability_disabled`, `capability_removed`, `transform_error` |

## Open before the run

When the harness was written none of the above had been observed, and the documentation does not settle: whether `set` or `update` ends a lease; whether `acquire` creates a missing document; whether leases work in a private area; how current `get` is across devices; whether `update` from two devices keeps both fields; what the rate limits are; or how the Claude iOS app treats a sleeping page.

## Setup

- One Claude account, signed in on the laptop (Claude Desktop or browser) and on the iPhone (Claude app, and Safari if wanted; record which).
- One private Artifact made with the [handoff prompt](handoff-prompt.md), open on both. Its **Workspace** code must match; otherwise stop.
- Type a device name on each. The page itself writes nothing until a button is pressed.
- If the iPhone cannot open the private Artifact without publishing it, **stop** and report that. Public sharing is not authorised.

## Operations

| Area | Controls | Expected observation |
|---|---|---|
| A, B | Write new value, Read, Reload page | Requested, pending, then confirmed or failed with the real error; `fromCache` shown |
| C | Load, Start, Answer, Skip, Back, Complete | The other device continues from the last confirmed save; only Complete completes |
| D | Acquire or renew, early release, set, update, read | `acquired`, version and expiry; the second device is refused while a lease holds |
| E | Watch value, session, shared, all items; Stop | Each change with time, cache flag and approximate age |
| F | Reset, Load copy, set or update A and B, Arm one write | A lost field is visible on Read |
| G | Large document, many documents, interrupted write, rate | Sizes and error codes; whole versions only; the count at which limits appear |
| Clean up | Confirm, Delete test data | All `synctest` documents deleted |

The session test reads then writes without a lease, so simultaneous presses can overwrite each other. It tests persistence, not the planned merge design.

## Stages

Run in order. Stop and report if stage 1 fails. The page holds the steps, expected results, Pass / Fail / Not Tested controls and a comment box for each. **Copy results and log** on each device and send both, with screenshots where useful.

| Stage | Decides |
|---|---|
| 1. Same data on both devices | Whether the requirements are possible at all |
| 2. Reload and confirmation | What "saved" can promise |
| 3. Resume a session | Basic resumption |
| 4. Leases | Concurrency design |
| 5. Live updates | Update design |
| 6. Simultaneous writes | Overwrite behaviour |
| 7. Capacity | Document size and load design |
| 8. Interrupted write | Loss window and atomicity |
| 9. Rate limits | Write strategy |

Stages 1 to 6 and 9 gate the storage design. Repeating stages 1 to 4 in a **duplicated copy**, the real kind of workspace, needs sharing approval and is not covered yet.

## Cleanup

1. Press **Stop watching** on the other device and leave its buttons alone.
2. Tick the confirmation and press **Delete test data**. Press it once more; it should report 0 documents.
3. Removing the Artifact itself is a separate step, taken only if you ask for it. It erases its stored data.

The harness lists only its own `synctest/items` and `synctest/bulk` collections and deletes what is in them.
