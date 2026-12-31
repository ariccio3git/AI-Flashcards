# Storage and synchronization

Production storage layer (PLT-06, PLT-09, STU-06, DCK-01 to DCK-03, the stored data behind PRG-02 to PRG-07). Step 1.6.2, corrected 2026-12-23 to the [seven approved decisions](requirements.md#approved-decisions-2026-12-23-step-162-architecture-review) and to [Q-44, Q-48 and Q-49](requirements.md#approved-decisions-2026-12-23-step-162-outstanding-decisions), **implementation accepted** by the product owner ([scope](requirements.md#step-162-checkpoint-acceptance-2026-12-23)), **not production-validated**.

**Status, 2026-12-30:** in use in the public beta, with automatic compaction on and permanent deletion locked. The [release checks](beta-acceptance.md#results) passed online, for two accounts and small decks. This is not a full production validation: offline recovery is [unresolved](validation.md#offline-recovery-failure-on-the-iphone-td-11), and full capacity is untested ([dependencies](#unverified-platform-dependencies)).

**Before the application used it (2026-12-24):** tested in memory and in private platform runs. The adapter's basic behaviour passed there on 2026-12-24 ([PV-10](validation.md#pv-10-results), with six scenarios not tested). Synchronization and maintenance passed [on a test page](validation.md#early-maintenance-validation-step-163) the same day; recovery of offline work on the iPhone failed there ([results](validation.md#production-storage-layer-step-162)).

## Files

Plain scripts, as in [engine.md](engine.md). Load after the four engine files, in this order:

| File | Holds |
|---|---|
| [core/documents.js](../src/core/documents.js) | Schema version 1, merging, validation, approved limits. Pure |
| [core/resolve.js](../src/core/resolve.js) | What merged facts mean: cards, deletion, learning state, sessions, history. Pure |
| [core/archive.js](../src/core/archive.js) | Splitting documents to size; the exact compact encoding of history. Pure |
| [platform/browser.js](../src/platform/browser.js) | Browser code any adapter can use: telling users apart, return to the app |
| [storage/memory-adapter.js](../src/storage/memory-adapter.js) | The adapter contract in memory, with several devices and injected failures |
| [storage/recovery.js](../src/storage/recovery.js) | Best-effort copy of unsaved work in browser storage |
| [storage/outbox.js](../src/storage/outbox.js) | Work waiting to be saved: retry, backoff, combining |
| [storage/maintenance.js](../src/storage/maintenance.js) | Compaction, on for Claude, and permanent deletion, locked ([activation](#activation-q-49)) |
| [core/transfer.js](../src/core/transfer.js), [core/sha256.js](../src/core/sha256.js), [core/import-area.js](../src/core/import-area.js) | The [file of exported decks](import-export.md#the-file) and the documents of the import area. Pure; loaded after `core/samples.js` |
| [storage/transfers.js](../src/storage/transfers.js) | [Export and import](import-export.md#step-2-as-built) of decks. Loaded before `workspace.js` |
| [storage/artifact-adapter.js](../src/storage/artifact-adapter.js) | The adapter contract on the platform's `db` |
| [storage/workspace.js](../src/storage/workspace.js) | `createWorkspace(...)`: synchronizing and every change to stored data |
| [storage/private-test.js](../src/storage/private-test.js) | `openPrivateTest(...)`: the [test configuration](#activation-q-49). Not part of the released app |

The [platform interface](architecture.md#platform-interface) loads after these: `platform/platform.js`, then `platform/claude.js` and `platform/memory.js`.

## Layout

Paths are relative to `data/users/<uid>/`.

```
app/control/<deckId>~<id>    facts about deletion, restoring and removal; no card text
app/control/~<id>            the workspace's own id
app/content/<deckId>~<id>    deck name, cards
app/progress/<deckId>~<id>   sessions, assessments, ratings, card states
app/import/...               imported decks, hidden until complete (import-export.md, "Saving")
```

- **Written once (D-06).** Each operation creates a new document under a new random id. It is never written again with different content; a retry repeats the same path and content.
- **A document is a set of facts**, each under its own unique id and never changed. Merging is a recursive union, so any order and any number of readings give the same result. Replacing a value adds a new one and lists the old id in `gone`.
- **A repeated, delayed or reordered write adds only what is already known.** Fact ids survive compaction, so a source document that reappears after it was compacted counts nothing twice.
- **Sort key `k`:** a generation number, then the document id. Saves are generation 0; a checkpoint is one above its highest source. A reader paging upwards who finds a source gone therefore still meets its checkpoint.
- Sample decks are never stored (D-02); pass their ids as `reservedDeckIds`.
- No transactions, leases or waiting periods are used.

## Reconciliation

All rules are approved unless marked Built. No rule uses a device clock to decide which save came first.

| Situation | Result |
|---|---|
| Changes to different cards, fields or the deck name | All kept |
| Concurrent question or answer edits of one card | **Conflict:** both kept, card held out of study until the user chooses. Question and answer are one unit (Q-45) |
| Edit and deletion of one card | Conflict: keep the edit or delete |
| Concurrent distractor edits | Conflict for multiple choice only (Built) |
| Text changed, distractors edited for the old text | The old distractors do not apply |
| Concurrent notes or deck names | One shown, the others reported (`otherNotes`, `otherNames`) until the next change (Built) |
| Same card, same session | One [resolved assessment](learning-model.md#across-devices) counts (Q-47) |
| Same card, different sessions | [Date rules](learning-model.md#across-devices) |
| Two unfinished sessions of one deck | The one with more distinct answered cards continues; tie: lowest session id. The other is `set_aside` |
| A completed or ended session and an unfinished one | The unfinished one stays available |
| Deck deleted, unseen cards or edits exist | `deletion_conflict`: confirm again or keep the deck |
| Deck deleted, stale study or edits to seen values | Stays deleted; assessments count in history |
| Deck restored on one device, deleted for good on another | At most one wins; otherwise [`unresolved`](#restore-against-permanent-deletion) |

Which session continues is worked out from the facts each time and **never stored**, so two devices reconciling at once cannot record contradictory choices. Until they have the same facts they can differ. A set-aside session keeps its place in history, and starting a new session ends every unfinished one.

## Card versions (Q-36)

| Id | Changes when | Used for |
|---|---|---|
| Content version | Any change to text or distractors, including editing back and identical-text regeneration | Closing a pending rating for good (DEF-03, Q-30) |
| Learning revision | Meaning edit, accepted regeneration | Progress earned on another revision does not apply |

Both are unique ids, not counters. Notes change neither. A text edit saved without saying "cosmetic" changes the revision (Q-46).

## Sessions (STU-06)

Stored per session: id, mode, scope, start date, ordered card ids, option order (multiple choice), position, answers (selected option, outcome, date, content version, prior state), ratings, and how it ended.

| Rule | Behaviour |
|---|---|
| One unfinished session per deck | `startSession` returns `session_open` unless `endCurrent` |
| Resume | `activeSession(deckId)` gives the same cards, order, options, answers and position on any device |
| Position | The latest move by move number, not by clock. A lost position never removes or repeats an assessment. The study screen saves it only when the user moves by hand, not after an answer, and resumes at the first unanswered card from there: one document less for each assessment |
| Answer and card state | One document. Until the session's start is known to be saved, each answer carries it |
| Skip | Nothing recorded |
| Completion | Only `completeSession`; the last card does nothing |
| Ending early | `endSession`, or starting a new one: assessments kept, recorded as `ended` |
| Completed or ended | Permanent: no later-arriving write reopens it |
| Changed card | New content; option order kept; a pending rating stays closed |
| Deleted or ineligible card | Flagged `deleted`, `conflict` or `no_distractors` |

## Card changes

New cards come in through `addCard` or, several in one document or none at all, `addCards` (added 2026-12-27). `editCard`, `regenerateCard`, `annotateCard`, `deleteCard` and `resolveCard` are the only ways to change a card, and callers only receive copies. A change gives the card a new content version, which closes a pending rating on every device that sees it (DEF-03). `resolveCard` keeps progress only for the version it is known to belong to ([rules](import-export.md#card-conflicts-q-51)); call it only while the card's `version` is the one that was shown. This meets the [engine's integration requirement](engine.md#integration-expectations).

## Saving and failure

- A change is visible at once and saved in the background. It returns `saved`, a promise of `"confirmed"` or `"failed"`; until then it is **pending** and must never be shown as saved.
- The outbox waits for at most 4 writes at once ([what this limits](#four-places-not-four-requests)). Work of one deck that has not been sent yet is combined. A deck's content is sent only after its progress, and its name last, so no device sees part of a deck.
- An assessment is one small write and reads nothing.
- Pending writes hold up neither the screen nor reading what other devices saved.

| Error | Response |
|---|---|
| `unavailable`, unknown | Repeated automatically after 1 s, doubling to 60 s, with random variation; once early on return to the app |
| `resource_exhausted` | The same delays, never shortened automatically, and one write at a time until one sent after the limit succeeds |
| No answer | Sent again after 30 s, whatever happens to the device clock ([rules](#device-clock-in-the-outbox)) |
| `quota_exceeded`, `invalid_argument`, `transform_error` | Failed until `retry()` |
| `revoked`, `not_granted`, `capability_disabled`, `capability_removed` | All writing stops; changes stay in memory for export |

### Unconfirmed writes

**A failed answer means "not confirmed", never "not stored".** Observed on both devices ([PV10-08](validation.md#offline-saves-that-failed-and-still-arrived)): a save made offline was refused as `unavailable` and was stored after reconnecting. How long the platform keeps such a write is not documented.

| Case | Today |
|---|---|
| Ordinary saves | Safe by design. The same path and content are sent again until confirmed, so a write that had arrived is not counted twice |
| Copy found at the next launch | Checked against storage first. If the document is there, only the copy is removed |
| Compaction | Harmless: a checkpoint that arrives late only repeats facts |
| Wording | **For the interface:** say "not confirmed", not "not saved", also after `failed` and in an export. Discarding [held work](#integration-contract-for-the-interface) removes the copy on this device; it cannot call back a write already under way |
| Restoring and permanent deletion | Not queued by the app, but the platform might still deliver a request late. [Safe by design](#restore-against-permanent-deletion): a late one decides nothing by itself. For the [maintenance test](validation.md#private-maintenance-test) on the platform |

### Device clock in the outbox

**TD-10: corrected and [accepted as an implementation](requirements.md#td-10-acceptance-2026-12-24) on 2026-12-24. Repeats passed [on the platform](validation.md#early-maintenance-validation-step-163); sleep and a real clock change are tested in [simulation](validation.md#outbox-retry-timing-td-10) only.** Before, the 30 s after which an unanswered write may be repeated were measured with the wall clock. A clock set back held up the repeat for as long as the change, "Retry" did not help, and four such writes, or one after a rate limit, held up **all** saving.

Waiting is now measured in **running time** (`elapsed`, by default `performance.now()`), which no clock change affects. It can stand still during sleep ([observed](validation.md#td-03-results): 656.757 s on the iPhone), so the wall clock is kept as a second witness: it can show that more time has passed, never that less has.

| Situation | An unanswered write is repeated |
|---|---|
| 30 s of running time have passed | At the next synchronization, at "Retry", or by itself while `watch()` is active |
| Only the wall clock shows 30 s: sleep, or a clock set forward | At the next return to the app, synchronization or "Retry". At most one such early repeat for each write in 30 s of running time, and none between a rate limit and the next success |
| Neither shows it: sleep and a clock set back by as much | By itself, after at most 30 s of further use |

- **By itself:** `watch()` checks after 30 s, then after 60, 120, 240 and at most every 300 s while nothing is answered. It reads first, so nothing is repeated while reads fail (offline). If a read itself gets no answer, it repeats without it.
- **Failed and rate-limited writes did get an answer** and keep their growing delay. A return or synchronization may repeat an `unavailable` write early, under the same limits as above; nothing automatic shortens the delay after `resource_exhausted`. A delay left over from an earlier attempt no longer cuts a later one short.
- **After a rate limit** nothing is repeated early, whatever the clocks show, until a write sent after the limit succeeds. A late success of an older one does not count. Work that was already waiting for its turn is still sent, one at a time.
- **"Retry" by the user** repeats failed and rate-limited writes at once, as before, each time it is pressed. After a rate limit still one at a time.
- What failed for good is never repeated by itself. Path, content and combining are unchanged.
- `waitingMs` is running time since the oldest change was made in this launch. It cannot be negative or inflated by the clock, but time asleep may be missing.
- Stored times (`at`, card creation) still come from the wall clock. The lease time reference is not used.

#### Four places, not four requests

**Guaranteed:** at most four different documents are being sent at once, one after a rate limit. **Not guaranteed:** at most four requests at the platform. The adapter cannot withdraw a request, so when an unanswered write is repeated, the earlier request may still be under way.

If nothing is ever answered while reads still work, four documents make 8 requests in the first minute, 20 in 10 minutes and 60 in an hour ([tested](../tests/outbox-clock.test.js)); returns to the app can add to that, within the limits above. This is safe for the data, because every request for a path has the same content. How the platform treats many such requests is [not tested](validation.md#outbox-retry-timing-td-10).

### Unsaved work

**Best effort, never a promise.** If the browser offers storage, each unsaved document is copied there until it is confirmed, then removed. At the next launch it is sent again under its original path, so it cannot count twice.

- The copy is separated by signed-in user and by workspace: a random id kept in the workspace itself. Work that cannot be shown to belong to this workspace is **held** (`status().held`) and never sent until the user chooses to recover or discard it. This includes a first launch that never reached storage.
- The copy contains the text of cards not yet saved. Text of a permanently deleted deck is dropped from it.
- Closing the app while something is unconfirmed can lose it. The page asks before closing where the browser and platform allow that; this is **not shown to work** in an Artifact and is not relied on.
- `status().recoverable` counts items with such a copy. It is not protection to report to the user as "saved". The copy is read back when it is written, but not checked again, and nothing notices if it disappears later (TD-11). **On the iPhone it did not work in the one platform test:** after a force-close no copy was found and the work was lost ([TD-11](validation.md#offline-recovery-failure-on-the-iphone-td-11), cause unresolved).
- `exportUnsaved()` gives this workspace's unsaved work as a file; `importUnsaved(file)` puts it back into the same workspace, any number of times. Work keeps its document ids, so nothing is counted twice.
- **Held work is separate** (TD-02, built 2026-12-28): `heldWork()` describes it, `exportHeld()` exports all of it, also what cannot be read or is from another version, `keepHeld(paths)` recovers only the reviewed entries that this version can use, never what was found since, and `discardHeld(paths)` removes only what the user was shown. Held work is also offered for export in a read-only workspace.
- **Recovering, or adding a file of unknown origin, leaves the other workspace's id behind.** The work is saved under this workspace's own id, so anything else from that workspace stays held.
- **A file from a workspace whose own id was never confirmed** (the id is then part of the file) cannot be told apart from another's: `importUnsaved` returns `unknown_origin` and adds it only with `{ confirmed: true }` [P]. Any other foreign file is refused. A file of held work from another workspace is therefore not accepted; recover it on the device instead.
- Without browser storage everything works, but unsaved work is lost if the app closes.

## Save status on screen

Built 2026-12-28 ([save-model.js](../src/ui/save-model.js), [saving.js](../src/ui/saving.js)); [passed on the platform within limits](validation.md#save-status-checks-on-the-platform-milestone-18) (2026-12-29, owner-reported). Wording and placement are **[P]**.

| Level | When | Shown |
|---|---|---|
| confirmed | Nothing unsaved and storage answered the last read | "All changes saved"; with held work, "Your other changes are saved" and that unsent work is still on the device |
| pending | Unsaved, under 10 s, no failed attempt | "Saving… Keep the app open."; in a session "Saving… keep app open" |
| delayed | 10 s, a repeat scheduled, or storage not answering | Warning: not confirmed, closing can lose it. **Retry** |
| failed | Repeating cannot help by itself (`quota_exceeded` and the others) | Warning with **Retry** |
| unavailable | Unreachable, read-only or revoked; or storage not answering with nothing unsaved | Warning; export offered where work is unconfirmed |

- **Save status** opens Export (as a file through `downloads`, and always as text to copy), Add work from an export (file or pasted text), Retry and the held work.
- **Held work is never counted as saved:** every level mentions it, also after "Decide later", which hides only the notice. The notice returns for work found since.
- In a session the header shows the level, from the first moment of an unfinished save with the warning to keep the app open; room is reserved, so nothing moves. A larger warning appears only when something needs attention. Nothing waits for a save.
- Not shown where nothing can be saved (the other notices say so) and for sample decks.
- Only "confirmed" calls work saved. A confirmed level rests on the [unverified dependency](#unverified-platform-dependencies) that a resolved `set` is stored.

## Loading and recovery

`load()`, `sync()` and `watch()` read all four collections in full, the import area first, from storage and never from a cache: at launch, on return to the foreground, on reconnection and after a subscription ends. Subscriptions bring changes in between; cached or repeated notifications are merged as facts but prove nothing about what is stored or missing. Merging only adds, so an outdated answer cannot replace newer state.

A failed first load is `load_failed`; an unanswered read is never treated as empty. Damaged entries are skipped and reported in `problems`; stored originals are never rewritten.

| Deck status | Found | Allowed |
|---|---|---|
| `ready` | Content and progress | Everything |
| `progress_missing`, `progress_damaged` | No readable progress | Content edits, delete, `resetProgress({ confirmed: true })`. No study |
| `content_missing`, `content_damaged` | History without content | Delete (`discardDamaged` if damaged) |
| `unfinished` | Creation not completed | Delete |
| `deleted` | Hidden, recoverable without a time limit | `keepDeck`, `deleteForever` |
| `deletion_conflict` | Something the deletion never saw, or content that cannot be read | `keepDeck`, or delete again |
| `restoring` | A restoration that is not settled yet | `keepDeck` to finish it now; otherwise it finishes by itself |
| `purge_pending` | Permanent deletion confirmed, removal not begun | `deleteForever` to finish it now, `recoverDeck` |
| `unresolved` | [Undecided](#when-it-cannot-be-decided); nothing is removed | `deleteForever` after a new confirmation, `recoverDeck` |
| `deletion_damaged` | Contradictory markers; storage broke its contract | `recoverDeck` |
| `purged` | Permanently deleted | `removeHistory` |
| `newer_version` | A document from a newer app | Workspace read-only |

A damaged progress entry holds only its own card (`progressDamaged`). A confirmed reset starts only those cards again and keeps every readable state and history row (Q-38).

## Maintenance

Compaction and permanent deletion remove documents. **Compaction is on for Claude since 2026-12-29; permanent deletion is built but locked.**

### Activation (Q-49)

Decided 2026-12-28: validated, automatic compaction is [mandatory before the public beta](requirements.md#approved-decisions-2026-12-28-public-beta-q-65); permanent deletion may stay locked. Stage 6 of the maintenance test is run [in one focused session, compaction only](requirements.md#approved-decisions-2026-12-28-compaction-validation-and-publication). It was [run on 2026-12-29](validation.md#stage-6-run-1-on-the-platform), and the owner accepted its compaction evidence within the tested scope. **Compaction was [activated for Claude](requirements.md#approved-decisions-2026-12-29-public-beta-release) by the owner the same day,** automatic, for the new public beta Artifact only; checks 1 to 3 of the [acceptance plan](beta-acceptance.md#checks) are its final validation. **Permanent deletion is still locked.**

| Lock | Effect |
|---|---|
| The platform's own lock: `maintenanceApproval` of its [adapter](#adapter-contract), for Claude `MAINTENANCE_APPROVAL` in [artifact-adapter.js](../src/storage/artifact-adapter.js) | One approval each for `compaction` (`true` for Claude since 2026-12-29) and `purge` (**`false`**). Anything but exactly `true` is locked, so a platform that states nothing is too; no setting covers all platforms (TD-08). While locked, they refuse to run on any storage not marked `disposable`, whatever the settings. The [package check](../deploy/claude/README.md) refuses any other lock. Changing one needs the [private maintenance test](validation.md#private-maintenance-test), final production validation ([Step 1.6.7](roadmap.md#167-production-validation)) and the owner's explicit approval, **for each platform separately** ([below](#other-platforms)) |
| `maintenance: { compaction, purge }` | Off by default, one switch each. The app switches on `compaction` only. `purge` covers `deleteForever`, `removeHistory` and `sweep` |
| `maintenance: { automatic }` | Off by default, on in the app. Without it, compaction and sweeping run only when called. A deck is never permanently deleted automatically |

Only test storage is disposable: the memory adapter, and the Artifact adapter when given a `testArea`. `openPrivateTest` uses such an area, `private-test/<run>/`, beside the app's data and never on it. Its options are `compaction`, `purge`, `automatic`, `eager` (compact from 2 documents) and `slowDeletes` (time to force-close the app). The [stage 6 test build](validation.md#stage-6-test-build) runs the application itself on such an area.

### Compaction

One run, on a fresh view and only with nothing waiting to be saved:

1. Pick a deck with at least 20 loose documents (2 when space is short), at most 50 at a time.
2. Read each one from storage. Leave damaged and newer-version documents alone.
3. Write their facts to new checkpoints of at most 200 KiB, split where needed.
4. Read each checkpoint back and compare it with what was written, then check that every source's facts are in it.
5. Delete exactly those sources.

**A source is deleted only in favour of checkpoints this run wrote and verified.** Never because another document seems to hold the same facts: two devices could then each delete what the other relies on. Stopping at any step leaves duplicates, which merge away. A write that arrives late has its own path, so it is never touched.

Every fact about deleting and restoring is kept, and what a deletion had seen until removal has begun. The documents of a deck in `restoring`, `purge_pending`, `unresolved` or `deletion_damaged` are left exactly as they are.

Loss-safety rests on one assumption: a confirmed write is stored. An incomplete list of sources is harmless.

### History folding: stopped

**Old answers are not summed into totals, because that cannot be exact.** After folding, a late answer to the same card in the same session may still displace the one that was counted. Correcting the schedule then needs the raw facts that folding removed, including later results built on them. No bound on lateness is documented. The exception that would have allowed this (correct history, not the schedule) and a cut-off after which history is final were both rejected.

Instead, progress checkpoints use a compact encoding that loses nothing, **approved as the history format (Q-48)**. Analytics, mastery and scheduling are identical before and after, and late facts still take effect.

**The cost is that storage keeps growing with every assessment, and it is limited** ([figures](#measured-cost), [safeguards](#capacity-safeguards)). A user who fills it must permanently delete decks together with their history, or export and start a new copy. Stronger compression could delay this; its effect is unmeasured.

### Deletion and permanent deletion (Q-44)

| Stage | Behaviour |
|---|---|
| Deleted | `deleteDeck`. Hidden at once on every device that sees the marker |
| Restored | `keepDeck`, whenever the user chooses. The whole deck returns. Needs a connection |
| Permanently deleted | `deleteForever(deckId, { confirmed: true, removeHistory })`, only on the user's explicit choice. No clock is involved |
| Kept for good | Deck id, name, deletion date and markers, and study history. History goes only with `removeHistory`, then or later. It is not offered while the deck can be restored, because the deck would come back without its history |

Restoring is never locked: it removes nothing. Permanent deletion [is](#activation-q-49).

#### Restore against permanent deletion

**Built and [accepted](requirements.md#acceptance-of-the-permanent-deletion-safeguards-2026-12-24) as an implementation; tested in [simulation](validation.md#restore-against-permanent-deletion) and in [one platform run](validation.md#early-maintenance-validation-step-163).** [Approved](requirements.md#approved-decisions-2026-12-24-restore-against-permanent-deletion) 2026-12-24. Before, any marker won, however late it arrived: a deck restored and studied since could lose its cards on every device.

Each deletion has its own id, and every fact names the deletions it is about:

| Fact | Meaning | Written |
|---|---|---|
| `deletions` | The deck is deleted, and what that deletion had seen | `deleteDeck` |
| `kept` | Request to restore | First step of `keepDeck` |
| `restored` | The restoration is settled | Second step |
| `purged` | The **marker**: request to delete for good. Lists its deletions in `for`, and the choice to remove history | First step of `deleteForever` |
| `begun` | Removal may begin, by marker id | Second step |

| | Restore | Permanent deletion |
|---|---|---|
| 1 | Read everything; stop if that fails | The same; stop also at anything the user was not shown |
| 2 | Store the request | Store the marker |
| 3 | **After it is confirmed, start a new read** | The same |
| 4 | No marker that counts: store `restored`. The deck is back | No request to restore and nothing unseen: store `begun` |
| 5 | | Read `begun` back, then remove the content |

**Why both can never win.** Suppose both did. Each side's read started after its own request was stored and did not show the other's. So each request was stored before the other one, which is impossible. No clock, order of arrival, lease or transaction is involved, and it makes no difference how late `restored` or `begun` themselves arrive. It relies on one property of storage: [a confirmed write is in every read that starts later](#adapter-contract).

- **A late marker is harmless.** Once a deletion is restored, every marker that names it is void for good. It never touches a later deletion of the same deck.
- **A marker removes nothing by itself**, not even unsaved work on a device. Only `begun` does.
- **None of these facts is queued** for later, so no decision is sent after the check it depends on.
- **Interrupted work is finished by any device** through the same reads: a restoration at the next refresh while `watch()` is active, a confirmed permanent deletion by `sweep()`.
- **After `begun` nothing brings the deck back.** Late content stays hidden until `sweep()` removes it; late study still counts in history. If removing is cut short the deck is still permanently deleted (`complete: false`), and `sweep()` finishes it.

#### When it cannot be decided

If both requests are stored but neither side could finish, if something unseen appears next to a marker, or if a marker is unreadable, the deck is `unresolved`: **hidden, nothing removed, not restorable.** No device settles this by itself. The user can:

| Choice | Effect |
|---|---|
| `deleteForever` again, after a new confirmation | Counts as a new deletion with a marker of its own, stored separately. Refused while markers are unreadable |
| `recoverDeck(deckId, { name })` | Copies the cards, with their notes and open conflicts, into a new deck named "… (recovered)". The old deck is not changed. **Mastery starts again; past sessions stay with the old deck.** Asking again returns the same copy |

`recoverDeck` also works for `purge_pending` (confirmed, not begun) and `deletion_damaged`. The latter means that `restored` and `begun` contradict each other, which happens only if storage breaks its contract. Nothing more is removed then, and the copy is reported as possibly incomplete (`complete: false`).

**Limits**

- A change another device saves between the last check and `begun` is lost with the deck. The platform has no transaction that could close this gap. The owner accepted this risk (2026-12-23); the check is now repeated after the marker, so the gap is shorter. If `begun` itself arrives late, it extends to that moment, but only for devices that have not yet seen the marker.
- Opposite choices made on two devices at the same moment usually end `unresolved`, not in favour of one.
- `interrupted` means not certain: the request may be stored, or still arrive. The next synchronization shows where the deck stands.
- Two devices that recover the same deck at the same moment make two copies.
- While markers of a permanently deleted deck are unreadable, its remaining content stays stored, hidden.
- A request that never gets an answer holds up further maintenance on that device until the app is reopened.
- Content uploaded late stays stored, hidden, until some device sweeps.
- Copies in platform backups are undocumented, so the app may only promise removal from the workspace.

## Retention and limits

- History views show 200 detailed sessions per deck and daily rows for older ones within the newest **400 distinct study dates**. Totals count everything.
- These are views. Nothing is removed by date, so **a wrong device date destroys nothing**.
- Field limits (Q-37) are counted in Unicode code points and rejected, never shortened.
- 200 cards and 200 KiB per deck, 200 decks. Two devices adding cards apart, or [importing at once](import-export.md#hard-and-best-effort-limits), can exceed a limit; everything is kept and further additions are refused.
- Every stored document is at most 200 KiB, checkpoints included. The sizes above limit decks, not history.

### Capacity safeguards

Shares of 100 MB or 25,000 documents, whichever is fuller. **An estimate** from what was read and what waits: the platform reports no figures to the page, and its limit per collection is unknown.

| Share | `usage.level` | Effect |
|---|---|---|
| 80% | `warning` | Compaction, if on, merges sooner. No new import may reach it ([rules](import-export.md#storage-growth)) |
| 90% | `restricted` | No new decks or cards |
| 96% | `reserved` | No study or card edits either. The rest is kept for checkpoints, deletion and ending sessions |
| Refused by the platform | `full` | As `reserved`, until a save succeeds or `retry()` |

### Measured cost

In memory, one deck of 50 cards, 40 full sessions with random results. **Simulated; not platform measurements.**

| | Classic | Multiple choice, some rated |
|---|---|---|
| Documents for 2,000 assessments | about 2,040 | about 2,830 |
| Bytes per assessment, as saved | 671 | 871 |
| Bytes per assessment, compacted | 130 | 177 |
| Documents after compaction | 4 | 5 |
| Reading and merging, compacted, on a laptop | 20 ms | 31 ms |

Calculated from these:

- **Without compaction the document limit comes first:** about 17,000 to 24,000 assessments. At 200 a day that is roughly 90 to 120 days. Accepting compaction is therefore needed before release, not an optimization.
- With compaction, 200 assessments a day is about 9 to 13 MB a year; 20 a day is about 1 MB. **History is therefore not unlimited:** at 200 a day, 90 MB, where new cards stop, is reached after roughly 7 to 10 years without any cards, and sooner with them.
- Loading this much on a phone is unproven. The most read on the platform so far is about 4.9 MiB.

## Adapter contract

| Member | Result |
|---|---|
| `get(path)` | The document, or `undefined` |
| `set(path, doc)` | Resolves once **stored** |
| `delete(path)` | Succeeds if there is nothing to delete |
| `list(collection)` | All documents as `[id, doc]`, complete, or a failure |
| `subscribe(collection, onChange, onEnd)` | Optional. `undefined` for a removed document |
| `onResume(callback)` | Optional. Visible or online again |
| `disposable` | `true` only if everything stored is test data ([activation](#activation-q-49)) |
| `maintenanceApproval` | Optional: `{ compaction, purge }`, what the owner approved for this platform's real data. Missing means [locked](#activation-q-49) |
| `scope` | Optional. Tells users of one browser apart |

**A confirmed write is visible to every read that starts later**, on every device: once `set` has resolved, each `get` and `list` started afterwards contains the document. A read already under way may miss it. [Restoring and permanent deletion](#restore-against-permanent-deletion) rely on this. Each platform has to show it in its own validation before maintenance is opened there; where it does not hold, permanent deletion stays locked.

`get` and `list` answer from storage or fail. The order of a list is not part of the contract: the memory adapter sorts by id, the Claude adapter by `k`.

- **Writing.** `set` replaces the whole document and merges nothing. That a document is never written again with other content (D-06) is ensured by the workspace, not by the adapter. Repeating a write, or deleting twice, is harmless.
- **Errors.** A failed call rejects with one of the nine codes in the [table above](#saving-and-failure). The Claude adapter passes on all nine, turns any other code into `unavailable` and a wrong path into `invalid_argument`.
- **Capacity.** A full store refuses with `quota_exceeded`, a document that is too large with `invalid_argument`. Adapters report no usage figures; the [estimate](#capacity-safeguards) is the workspace's.
- **Users.** An adapter reaches only the signed-in user's documents. `scope` must never change for a user: copies of unsaved work are filed under it.

### Sort key

Every stored document needs a string `k` that is unique in its collection ([format](#layout)). The workspace and maintenance always write it. An adapter may read in its order, and the Claude adapter does.

Without `k` a document is not read reliably there. The platform documents that it sorts last, so a short list still contains it. Once a collection needs more than one page it is left out, or the whole list fails with `unavailable` if it falls at the end of a full page. Tested in simulation, not on the platform.

### The Claude adapter

It reads pages of 200 in order of `k`, each asking for what follows the last key, because the platform has no cursor. It accepts only `fromCache: false` and leaves out the page's own unconfirmed writes. `createArtifactAdapter` resolves to `null` where there is no personal storage: use the memory adapter and warn that nothing is saved.

### Other platforms

Approved 2026-12-23 ([D-11](architecture.md#platform-independence-d-11)). All rules in this document hold on every platform; the evidence does not carry over.

- Every adapter passes the same [contract tests](#contract-tests).
- Saving, reading, synchronization, conflicts, recovery, capacity and maintenance are validated on each platform itself. Results from Claude, including E01 to E18, say nothing about another one.
- **Maintenance is approved per platform** (TD-08, built 2026-12-29). Each adapter holds its own [lock](#activation-q-49); shared code only reads it and names no platform. Opening one changes nothing on another.
- Capacity limits are passed to the workspace and can differ. The defaults are those of Artifact storage.
- Platforms do not synchronize with each other. Moving a workspace is a deliberate [transfer](requirements.md#audience-and-platform) (PLT-11) with an [exported file](import-export.md), tested in simulation only.

### Contract tests

[adapter-contract.js](../tests/support/adapter-contract.js) holds 23 cases for every adapter. An adapter supplies only an **environment**: how to open it, make it fail, and so on ([existing ones](../tests/support/adapter-envs.js)). What an adapter cannot have, such as a cache, is left out with a reason and reported as skipped; leaving it out without a reason fails.

[adapter-contract-broken.test.js](../tests/adapter-contract-broken.test.js) gives the suite 26 adapters with one fault each. Every case must notice at least one of them.

### Adding an adapter

1. Write the adapter with the members above. Use `scopeOf` and `onResume` from [browser.js](../src/platform/browser.js) where they fit.
2. Write its environment, and a test file with one line: `testContract("name", () => env())`. Do not copy or change cases for one platform.
3. Set `disposable` to `false` for user data and leave `maintenanceApproval` out. Maintenance stays locked.
4. Add the adapter to the [platform boundaries](architecture.md#platform-boundaries) and describe the platform's capabilities.
5. Validate on the real platform. Passing the contract tests in simulation shows only that the code does what we believe the platform needs.

## Integration contract for the interface

`createWorkspace({ adapter, today, appVersion, reservedDeckIds, recovery, maintenance })`, with `adapter` and `recovery` from the [platform interface](architecture.md#platform-interface) (`storage`, `recovery`). Recovery needs the browser's `localStorage`, where it is allowed.

| Need | Use |
|---|---|
| Start and stay up to date | `watch()`, `subscribe(listener)`. Listeners also hear when the first read succeeded and found nothing (corrected 2026-12-27) |
| Save status | `status()`: `state`, `unsaved`, `saving`, `retrying`, `waitingMs`, `failures`, `recoverable`, `held`, `usage`, `canDeleteForever` |
| Retry and export | `retry()`, `exportUnsaved()`, `importUnsaved(file, { confirmed })`; `status().reachable` |
| Work of unknown origin | `heldWork()`, `exportHeld()`, `keepHeld(found.eligible)`, `discardHeld(found.paths)` after the user chooses |
| [Decks as a file](import-export.md#step-2-as-built) | `exportDecks`, `planImport`, `importCards`, `importDecks`, `stopImport`; `status().imports`, `get(id).imports` |
| Conflicts | Card `conflict` (text or wrong answers) → `resolveCard`; `deletion_conflict` → `keepDeck` or `deleteDeck`; `unresolved` → `deleteForever` or `recoverDeck` |
| [Deleted decks](design.md#deleted-decks) | `list()` (`status`, `name`, `deleted`, `unseen`), `keepDeck`, `deleteForever`, `recoverDeck`, `removeHistory`. The first three are asynchronous and need a connection. A refusal's `code` is the deck's present status, or `not_ready` (nothing changed) or `interrupted` (not certain) |
| Study | `startSession`, `activeSession`, `session`, `moveTo`, `recordAssessment`, `rateAnswer`, `completeSession`, `endSession` |
| Session changed elsewhere | A rejected call with "The session is completed/ended/set_aside": show `activeSession` |
| Storage nearly full | Codes `storage_restricted`, `storage_reserved` |

Changes return `{ ok, saved }` or `{ ok: false, code, problems }`; assessments return the engine's `status`. What the screens say: [Save status on screen](#save-status-on-screen). Never "saved offline".

## Trade-offs and choices to confirm

| Choice | Benefit | Cost |
|---|---|---|
| One document per operation | Nothing can be overwritten; retries are harmless | Many documents until compaction |
| Less favourable assessment stands (Q-47) | Same result everywhere, no clocks; mastery never inflated | A card may come back sooner than needed |
| Exact history instead of folding (Q-48) | Approved meaning unchanged | Storage keeps growing |
| Permanent deletion only by the user (Q-44) | No clock can destroy anything | Deleted decks take up space until the user acts |
| Local copy of unsaved work | Survives some closures | Some card text stays on the device until saved |
| Held work asks the user | Never mixes two workspaces | One question after a first launch that failed to save |
| Unasked text edit resets progress (Q-46) | No progress on unseen text | A typo fix can reset progress earned on a device not yet synchronized |

## Unverified platform dependencies

The first design's assumptions U1 to U6 were examined ([results](sync-feasibility.md#results)); a bound on late writes (U4) and the collection limit (U3) remain unknown, and only the second still matters. What the present design still assumes:

| Assumption | Evidence | If false |
|---|---|---|
| A resolved `set` is stored | Observed in trials (E09, PV-10); not documented | Confirmed work, or compacted facts, could be lost |
| A non-cached query shows confirmed writes | Observed (E06, E07, PV10-06, and A2, A4, A6 on two devices); not documented | Another device's changes appear later; compaction still loses nothing. **A deck could be both restored and permanently deleted**: noticed and reported (`deletion_damaged`), but cards may be gone by then |
| Errors other than `invalid_argument` and `unavailable` arrive with the documented codes | Documented; simulated only ([PV10-G2 to G5](validation.md#pv-10-results)) | Saving might repeat when it should stop, or the reverse |
| Large libraries can be read without a cached or refused answer | 1,050 tiny documents and 10.1 MB in 105 documents observed, separately | The workspace cannot load |
| The collection limit is not far below 25,000 | Not known | Saving fails earlier than estimated |

## Other limitations

- A card whose only stored text is damaged disappears from the deck view; it is listed in `problems`.
- Every load reads everything.
- Multiple choice leaves out a card without an answer and three distractors, or with two options that [count as the same](requirements.md#technical-dependencies) (Rule 3, TD-06; built 2026-12-27). Whether an option is also correct in other words is not checked.
- Gaps against approved interface decisions (time and device of an edit, unreadable local copies, card counts, future-dated progress): [technical dependencies](requirements.md#technical-dependencies).
- Import and export of decks are [released](beta-acceptance.md#update-with-import-and-export), tested in simulation and with one small deck on the platform. Maintenance leaves the fourth collection, `app/import`, alone. **Permanent deletion must not be unlocked before it covers that collection.**
- Conflict choices replaced by a resolution are pruned and cannot be offered again.

## Integrity defects F1 to F9

Found on the original two-document design. Corrected; each has a test.

| # | Defect | Correction |
|---|---|---|
| F1 | An out-of-date tab or later retry overwrites newer saves | Documents are written once |
| F2 | A deleted deck loses its mark or returns | Deletion is a permanent fact, read first |
| F3 | Interrupted meaning edit leaves old progress on new content | The revision is one content write; progress is matched to it on read |
| F4 | `resetProgress` discards valid history | Only unreadable entries are superseded |
| F5 | `cleanup()` acts on an old load | Removed; maintenance reads again first |
| F6 | A load overlapping a save reports `content_missing` | Write and read order; shows `unfinished` until the next sync |
| F7 | A wrong future date removes history | Nothing is removed by date |
| F8 | A stuck write stops reloading | Reading does not wait for writes |
| F9 | Interrupted rename leaves an old name | The name is read from content; a deletion keeps its own copy |

The 2026-12-23 architecture review found six more in the first writer-isolated version, all corrected: clocks deciding close races; all progress downloaded for every assessment; a wrong clock discarding a valid session; a stuck write freezing the screen; one rate-limit error blocking a deck's saves; and queued answers existing only in memory.

## Traceability

| Subject | Tests |
|---|---|
| Merging, conflicts, sessions, scheduling, F1 to F9, limits, damaged data | [storage.test.js](../tests/storage.test.js) |
| Choosing between versions of a card (Q-51) | [card-conflict.test.js](../tests/card-conflict.test.js); screen: [app.test.js](../tests/app.test.js) |
| Encoding, compaction, late and concurrent work, retention views | [compaction.test.js](../tests/compaction.test.js) |
| Restoring, permanent deletion, unseen changes, stale devices, history removal | [deletion.test.js](../tests/deletion.test.js) |
| Restore against permanent deletion: late, lost, repeated and interrupted steps, unresolved decks, recovery | [deletion-conflict.test.js](../tests/deletion-conflict.test.js), [deletion-race.test.js](../tests/deletion-race.test.js) (every order, random histories) |
| Retry, backoff, unsaved work, isolation, capacity, the six review defects | [saving.test.js](../tests/saving.test.js) |
| When unsaved work is repeated: clocks, sleep, return to the app, rate limits, late answers | [outbox-clock.test.js](../tests/outbox-clock.test.js) |
| Export, import, their limits, interruptions, races, rollback | [deck-export.test.js](../tests/deck-export.test.js), [deck-import.test.js](../tests/deck-import.test.js), [deck-import-safety.test.js](../tests/deck-import-safety.test.js), [deck-import-capacity.test.js](../tests/deck-import-capacity.test.js); screens: [transfer-app.test.js](../tests/transfer-app.test.js), [transfer-recovery.test.js](../tests/transfer-recovery.test.js), wording: [transfer-model.test.js](../tests/transfer-model.test.js) |
| Maintenance locks per platform | [maintenance-locks.test.js](../tests/maintenance-locks.test.js) |
| Paging, caching, errors, subscriptions, activation locks, private test area | [artifact-adapter.test.js](../tests/artifact-adapter.test.js) |
| Adapter contract, sort key | [memory](../tests/adapter-contract-memory.test.js), [Claude](../tests/adapter-contract-claude.test.js), [broken adapters](../tests/adapter-contract-broken.test.js) |
| Unchanged user identifiers, earlier unsaved work, locks through the platform interface | [platform.test.js](../tests/platform.test.js) |
