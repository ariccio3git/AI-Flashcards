# Deck import and export (DCK-04)

**Approved by the owner on 2026-12-30** ([decisions](requirements.md#approved-decisions-2026-12-30-deck-import-and-export-dck-04)). **Steps 1 to 4 of the [sequence](#implementation-sequence) are built** (2026-12-30): the file format and its check, [core/transfer.js](../src/core/transfer.js), [export and import in the workspace](#step-2-as-built), the [card conflict screen](#card-conflicts-q-51) and the [export and import screens](#step-4-as-built), tested in simulation and, for one small deck, by the owner on the [real platform](claude-app-validation.md#ninth-round-import-and-export-dck-04). The release candidate and its rollback build are [ready for publication](beta-acceptance.md#update-with-import-and-export). Not released: users can do neither yet. Also the design of the whole-workspace transfer between platforms (PLT-11). Items marked [P] are proposals: numbers. Wording, placement and layout of the screens were approved on 2026-12-30.

What the design rests on: [design probes in simulation](validation.md#design-probes-for-import-and-export) and one [export from an existing copy](validation.md#legacy-export-from-an-existing-copy).

## Principles

1. **An import adds facts, as another device of the same user would.** The file holds the [stored facts](storage.md#layout) with their permanent ids, and a deck keeps its id. Adding what is already here changes nothing, so repeated files, separate exports and later study combine exactly, in any order.
2. **Nothing is replaced silently.** A deck that is not here is added. A deck that is here is updated only after the user has seen what changes and confirmed.
3. **All or nothing.** Nothing of an import is visible before all of it is confirmed as stored.
4. **No platform code.** Files go through `platform.saveFile` and the page's own file field; storage through the adapter. No new capability.
5. **Every lock stays as it is.** Import deletes nothing.

## The file

One JSON format for one deck, the whole library and PLT-11.

| Field | Holds |
|---|---|
| `format`, `formatVersion` | `"ai-flashcards"` and 1. Any change of the format raises the version |
| `appVersion`, `exportId`, `exportedAt` | For display. Never used to decide what is new |
| `complete`, `leftOut` | `false` and the decks left out, with the reason, if the user confirmed a [partial export](#export) |
| `counts` | Decks, cards, sessions and answers: for the preview, and compared with what was read |
| `parts` | Documents of at most 200 KiB, each with the facts of one deck and one kind. Content is readable; progress uses the exact [compact encoding](storage.md#compaction) |
| `checksum` | `"sha256:"` and 64 digits: SHA-256 over everything else in the file, written as JSON with sorted keys and no spaces. Required ([decision](requirements.md#approved-decisions-2026-12-30-deck-import-and-export-dck-04) 7). Only arranging the text differently does not change it |

- **Preserved:** cards with their order, wrong answers, notes and open conflicts; mastery and due dates; every answer and rating; the unfinished session with a rating that is still pending.
- **Versions:** every release reads all earlier versions. One sample file of each released version stays in the tests for good. A change of the [scheduling rules](learning-model.md#scheduling) raises the version too: an app without the new rules would take the results for damage. A newer file is refused, with the advice to import it into a new copy of the app, because an existing copy [may not receive updates](validation.md#existing-duplicate-after-the-update).
- **Deleted decks** are part of a library export, with their cards, and arrive as deleted. Without the cards, restoring one would bring back an empty deck. The screen says so.
- Not included: sample decks, unconfirmed work, the workspace's id, and anything that names the account.
- The file holds study history and card text: the screen calls it personal.

## Export

1. Waits until this device has nothing unconfirmed.
2. Reads everything from storage, again and again, until two reads in a row list the same documents. Stored documents never change, so that list is exactly what was stored between the two reads. After five reads [P] it stops: "Another device is saving. Pause there and try again."
3. Builds the file from those reads only, never from what the screen holds, then reads the finished file back with the import check.

| Case | Behaviour |
|---|---|
| Damaged or undecided decks, or decks with unreadable entries | **Stops and names each one with its reason.** The file is made only after "Export without these decks", and says that it is partial. So does the preview at import |
| Work that can't be confirmed, for example with full storage | The same question: "Export without N unconfirmed changes". They stay available in the [export of unsaved work](storage.md#unsaved-work) |
| Storage does not answer, or a newer app wrote to it | No deck export |
| Work not yet sent from another device | Can't be detected. The screen says so |

## Import

### Check

The checksum is compared first, then the whole file is checked, before anything is written. Any problem refuses the file, with the reason. The [check of stored documents](../src/core/documents.js) (`sanitize`) is **not enough** for files from strangers: it lets through text that is too long, unsafe ids and unknown fields. The file check adds:

- only known fields; safe ids; the approved [field and deck limits](storage-analytics.md#content-document); real dates; valid option orders and positions
- links: every answer has its card, session and schedule record, and the reverse
- `counts` agree; progress encodes to exactly the same text again
- a limit on the unpacked size, applied **while** unpacking: a few hundred bytes can otherwise expand to a million values
- never a sample deck's id

**As built** ([core/transfer.js](../src/core/transfer.js), [tests](../tests/transfer.test.js), [results](validation.md#file-format-and-check-dck-04-step-1)). Beyond the list above it refuses:

- marks of a permanent deletion: added to a deck that is here, they would remove it for good
- a deck whose deletion is undecided, a card without text, results that go in a circle, one session in two decks
- a result that does not follow from its answer under [any scheduling rules ever released](learning-model.md#scheduling), and a choice marked right that was not
- dates from the year 9000 on: scheduling such a card again would leave the calendar, and the deck could no longer be shown
- lists and objects nested deeper than 30, and more than 20 answers for one card in one session [P]: a small file could otherwise block the page

**A lost save is told apart from damage.** A real workspace can refer to something that was never stored: progress is saved before content, and one save can be lost while a later one arrives.

| Finding | Result |
|---|---|
| The checksum does not fit, or there is none | Refused, `damaged` |
| A contradiction that no lost save explains, or a limit exceeded | Refused, `invalid` |
| Something is missing that the deck needs: its name, a card with answers, the answer of a rating, a decision about its deletion | Refused, `incomplete` |
| An answer to an unknown version of its card, a result built on an unknown earlier one, an unanswered card of a session that is unknown | Accepted **only if a lost save explains it**, and counted for each deck (`gaps`), at export and at import. Refusing would lock such a deck in for good |

A lost save explains an unknown id if it has the form in which the app makes ids, is not the id of another fact of the deck, and was made before what refers to it, as far as the same running app made both. Any other unknown id is `invalid`. Unanswered cards are the exception: card ids have no fixed form, so an unknown one is only counted.

**Can't be noticed:**

- In an export: a deliberate change whose author also computed a new checksum. It shows accidents, not intent. If the deck is already here, the preview notices changed values and marks it `altered`; it must then not be added.
- In a file from an [older copy](#copies-made-before-this-feature): it has no checksum, so a changed card text, name, note or date, or a removed deletion, and a lost document if `counts` is missing too. Its result is marked `older_copy`, its `gaps` can also mean a lost document, and the user has to compare.

### Preview

For each deck: new here, already here, or deleted here; new answers and sessions; new, changed and deleted cards; expected conflicts; and the date of the export. Decks with nothing new are not offered.

| Deck | Choice |
|---|---|
| Not here | Add it. If the name is in use, both stay as they are and the preview says so |
| Here | **Update this deck.** Off until the user turns it on. "Export this deck first" is offered, because an update can't be undone |
| Deleted here | Restore it first. **An import never deletes or restores a deck that is here** |

An older file never undoes a newer edit. A card edited on both sides becomes a [conflict](#card-conflicts-q-51). A card deleted at the source and unchanged here is deleted by the update; the preview counts it.

### Saving

A new collection beside the existing three (D-12):

```
app/import/<deckId>~<fingerprint>-<n>   a part: hidden until a completion record lists it
app/import/~<fingerprint>               completion record: the parts the user accepted, and the import and export dates
```

1. Refuse if it does not [fit](#storage-growth).
2. Write the parts, through the existing save queue, and wait until each is confirmed.
3. Read the workspace again. If the preview is no longer true, stop and show the new one.
4. Write the completion record. When it is confirmed, the import is done and visible, everywhere at once.

- **Fingerprint:** made from the content: 32 digits of its SHA-256. The same file always gives the same parts under the same paths, on any device; an edited file can never overwrite an earlier one (D-06). The record's own dates belong to its content, so an import finished on another day gets a second record, about 200 bytes and harmless.
- **Interrupted:** the workspace is unchanged. A notice says that an import was not finished. Choosing the same file again writes only what is missing and completes it. Nothing has to be deleted.
- **Parts are not copied to browser storage.** The file is the copy.
- **Changes meanwhile** on this or another device are never lost: after the completion record everything merges by the [existing rules](storage.md#reconciliation). If a deck was deleted elsewhere in that moment, it becomes `deletion_conflict` and the user decides.
- An imported deck shows when it was imported and that earlier progress came with it.

### Step 2 as built

[storage/transfers.js](../src/storage/transfers.js) and [core/import-area.js](../src/core/import-area.js), called through the workspace. Every step reads storage first and refuses if it does not answer.

| Call | Resolves to |
|---|---|
| `exportDecks({ deckIds, accept })` | `{ ok, text, exportedAt, counts, complete, leftOut, gaps, unfinished }`. All decks if `deckIds` is left out |
| `planImport(text)` | `{ ok, plan }`: the [preview](#preview) with a `refusal` for each deck that can't be chosen. Writes nothing |
| `importDecks(plan, { decks, compared })` | `{ ok, decks, imported }` once all of it is stored and visible. `decks`: the ids the user chose. `compared: true` is needed for a file of an older copy |
| `importCards(plan, deckId)` | The cards of one deck in the file, to compare with an older copy |
| `stopImport()` | Ends the import that is running; what is stored stays hidden |
| `status().imports` | `running`: `{ saved, total, stopping, retrying, waitingMs }`, or null. `saved` counts only confirmed parts. `unfinished`: what earlier imports left |
| `get(id).imports` | When a deck was imported, and from what |

| Refusal | Meaning |
|---|---|
| `partial` | Names the decks left out and the number of unconfirmed changes. Nothing is made until `accept: { decks, unconfirmed }` covers all of them |
| `changing` | Another device kept saving during five reads |
| `nothing_to_export`, `unknown_deck`, `not_ready` | As they say |
| `changed` | The preview is no longer true. Comes with the new `plan` |
| `altered`, `nothing_new`, `deleted_here`, `limit_cards`, `limit_size`, `limit_decks` | This deck can't be added |
| `limit_unfinished_imports`, `limit_imports`, `storage_restricted` | It does not [fit](#storage-growth). Before the first write. `storage_restricted` comes with `share`, `limit`, and `begun` if parts of it are stored already |
| `storage_full`, `not_saved`, `revoked`, `stopped`, `busy` | Not finished, nothing visible. The same file continues |
| `interrupted` | Not certain: the last step may still arrive |
| `import_damaged` | Storage holds something else under a path of this file. It is not replaced |

Reasons for a deck left out: `damaged`, `undecided`, `incomplete`, `contradictory`, `too_large`, `deleted_for_good`. A deck whose creation was cut short holds nothing: it is listed in `unfinished` and does not make the export partial.

Chosen while building [P]:

- An export waits 10 s for this device's own work, then asks. For single decks only their own unconfirmed work counts.
- Two parts are sent at a time, so study is still saved during an import. Parts are not counted as the user's unsaved work and never go into its export.
- **The completion record is not queued.** A queued one could be sent long after the check before it.
- A deletion in the file goes along only for a deck that is not here.
- An update is refused if the deck would then exceed the [deck limits](storage.md#retention-and-limits).
- A session that goes on after an import is stored again with its start, so that an older build counts the new answers.
- `imports: false` switches new imports off for a [rollback build](#rollback); earlier ones are read all the same.

### Step 4 as built

2026-12-30: [ui/transfer.js](../src/ui/transfer.js), its wording in [ui/transfer-model.js](../src/ui/transfer-model.js); [tests](validation.md#import-and-export-screens-dck-04-step-4). Wording, placement and layout approved 2026-12-30.

| Part | Behaviour |
|---|---|
| Where | "Import or export" on My Decks opens a page with both. "Export" in the Manage menu of a deck exports that deck |
| Export | Figures first, then a file, or text to copy. A [partial export](#export) names what is missing and why, and is made only after "Export without …". A library too large for one file: the app says so and refers to single decks |
| Import | Choose a file or paste its text; the check; the [preview](#preview) with figures and warnings for each deck; a confirmation that lists what is added and updated. New decks are chosen beforehand, decks that are here are not |
| Older copies | Instructions and the [message](#copies-made-before-this-feature), only where the platform interface has them (`olderCopies`). The preview shows the figures and every card with its wrong answers. Import is refused until the user confirms the comparison; another choice of decks asks again |
| Progress | Parts confirmed as stored, on the page and in the save status of every page: "Importing… Keep the app open". "Finished" only once the completion record is confirmed. Leaving the page is questioned meanwhile |
| Interrupted | Each cause has its own words, and "Continue the import" while the file is still open. Later a notice on My Decks and on the page says that an import was not finished and that the same file finishes it |
| No room | Speaks of the import only, and adds "You can still create decks and add cards yourself" only while that is true |
| Afterwards | Links to decks with [versions to choose from](#card-conflicts-q-51). A deck's page says when it was imported or moved, and that earlier progress came with it |

- **Not offered:** exporting a selection of several decks, or a single deleted deck. Deleted decks are in the library export.
- An export of decks pasted under Save status is recognised and sent here, and the reverse.

## Synchronization, compaction and rollback

### Reading

- Order: **import, control, content, progress.** The import area comes before every area that its facts may [move to](#settling); in another order a deck, or its deletion, can be missed. **Corrected in step 2:** the approved order began with control, but deletion marks move there. [A test](../tests/deck-import-safety.test.js) showed a deleted deck as active.
- The completion record sorts before its parts (`k` generation 0, parts 1), so a reader that sees the record meets every part.
- **An import counts only if every part its record lists is known.** Otherwise nothing of it is shown, it is reported like an unfinished one, and an export names all its decks as `incomplete`. A later read that finds the rest shows all of it; the same file completes it too. What an open page has shown stays, and so does what another whole record shows. **Corrected 2026-12-30** after [independent QA](validation.md#correction-a-record-with-missing-parts): missing parts were taken for settled.
- Parts without a record are never merged, counted in Progress or exported. They count only as used space.
- The subscription covers the new collection too. A notification only starts a read: it can come before the other parts, or before its document is stored at all.
- Existing compaction does not touch the import area. It may compact later work on an imported deck as usual, because facts merge whatever document holds them.

### Settling

Moves the facts of **finished** imports into the ordinary documents, so that they are stored once and compacted like the rest:

1. For one deck, progress before content: write ordinary checkpoints with the facts of its parts, read them back and compare, as [compaction](storage.md#compaction) does.
2. Delete exactly those parts. The completion record stays, about 200 bytes for each import, so that a part arriving late is recognised and changes nothing.

It never touches unfinished imports or decks whose deletion is undecided.

**Off, behind its own approval.** The compaction approved on 2026-12-29 deletes documents of the three existing collections only. Settling deletes documents of a fourth, so it gets its own entry, `settle`, in the platform's [lock](storage.md#activation-q-49), closed until it has passed automated tests and a run on a test area of the platform, and the owner approves it. Import is complete without it.

**Today there is no such entry and no code that settles** (step 2 was not to change the locks). A missing entry means locked, and nothing deletes a document of the import area, whatever is switched on ([tested](../tests/deck-import.test.js)). Step 6 adds the entry together with the code. **It also has to store a mark of its own for the parts it moved,** read before them: without one, parts that are gone count as missing, and their decks as incomplete.

### Storage growth

| Limit [P] | Value | When reached |
|---|---|---|
| File | 30 MB, as for unsaved work | Refused |
| Progress in one file, unpacked | 64 million characters: about 9 MB in the file | Refused, also at export ([effect](#size-of-a-library)) |
| Unfinished imports together | 10 MB and 1,000 documents | Finish one with its file, or import single decks |
| Import area as a whole | 20 MB and 2,000 documents | No further import until settled |
| Workspace | A new import must leave it below **80%** of its capacity, in bytes and in documents, counting everything stored or waiting and the import itself ([decided](#hard-and-best-effort-limits)). The user's own decks and cards go on to the [90% level](storage.md#capacity-safeguards) | Refused before writing |

#### Size of a library

Estimates from simulated study of 50-card decks, measured in Node on a desktop. **Not measured on a phone or on the platform.**

| | Classic, Reverse | Multiple choice, half of it rated |
|---|---|---|
| In the file, for each answer | about 120 bytes | about 170 bytes |
| Answers in one file, at most | about 77,000 | about 57,000 |
| Reached with 20 answers a day | after 10 years | after 8 years |
| Reached with 200 answers a day | after 13 months | after 9 months |

- **Study history sets the limit, not cards:** a deck of 50 short cards takes about 15 KB, 200 such decks 3 MB. Only a library of very full decks reaches 30 MB through its cards.
- **Beyond the limit the whole library can't be exported in one file.** Its decks still can, one by one, and separate files [combine exactly](#principles). The app says so.
- **A single deck beyond the limit can't be exported at all** ([concern 10](#open-concerns)).
- An import is limited further by the 10 MB and 1,000 documents above. Each deck needs at least two documents.

#### Rules

- The import area counts in the usage estimate, finished or not.
- An import with nothing new writes nothing.
- MB means 1,000,000 bytes here, as for the workspace.
- **An import that has begun can always be finished** with its file, up to 96% of the workspace instead of 80%; if only its record is missing, without any limit. Otherwise two imports cut short at the same time refused to finish because of each other, for good (found and corrected 2026-12-30).
- **Unfinished imports can't be removed.** That would be a new kind of deletion, which is not approved. The limits keep them bounded; finishing one always works.

#### Hard and best-effort limits

**The limits that all devices share are not strict** (reviewed 2026-12-30). A device checks them once, on what it has just read, before its first write. Two devices that start at the same time do not see each other's import.

| | Limit |
|---|---|
| **Hard,** checked by the device that imports | The file (30 MB, unpacking); one import (10 MB, 1,000 documents); one document (200 KiB) |
| **Hard,** kept by the platform | Its quota, 100 MB or 25,000 documents. Documented, [not observed](validation.md#pv-10-results) |
| **Best effort,** for all devices together | Unfinished imports, the import area, the 80% limit, and the [number and size of decks](storage.md#retention-and-limits) |

- **By how much:** a shared limit can be passed by what other imports under way still have to write, at most 10 MB and 1,000 documents for each. With two devices: up to 30 MB in the import area, and a workspace just under 90 MB or 21,000 documents (84%). A third at the same moment: just under 100 MB.
- **What it can't do:** change, replace or remove anything stored, or show part of an import. Paths come from the content, and an import deletes nothing. The next import on any device sees everything and is refused.
- **If the platform is full:** the import ends with `storage_full` and stays hidden; the same file finishes it once there is room. The user's own work that no longer fits is reported as not confirmed, with Retry and Export, as [always](storage.md#saving-and-failure). Compaction needs room for its checkpoint first; without it, it removes nothing.
- **What remains:** three or more imports started at the same time in a workspace close to 80%, or two together with much other saving, can use up the space kept for upkeep and deletion. No study can be saved then, and nothing in the app can free much space while permanent deletion and settling are locked.

**Why not strict:** storage has no transactions and no conditional writes. A device could store a reservation, read again, and withdraw if the sum is too high; that would hold under the same [undocumented property](#open-concerns) as restoring a deck. But a reservation left by a closed page would take up space for good: removing it needs either a new kind of deletion or a clock, and neither is approved. It would also not cover ordinary saves. Checking again during an import makes it worse: both devices could stop halfway, with nothing finished and the space used.

**Accepted by the owner on 2026-12-30:** the shared limits stay best effort, with the bound above, and IE-09 is read as "for each device, on what it has read". For more margin a new import must leave the workspace below 80% instead of 90%, so that two simultaneous ones stay below 90%. Finishing an import that has begun is unchanged.

### Rollback

Normal documents and their schema version do not change, so builds from before this feature open the workspace and leave the import area alone.

| Situation in such an older build | Result |
|---|---|
| Decks that were not imported | Unchanged |
| Imported, not settled | Not shown. Back in a newer build: complete |
| The same, and studied since | Shown as history without content, with Delete. If the user deletes it there, a newer build asks whether to keep the deck: its cards were never seen by that deletion |
| Settled | Shown as usual |

**Rule:** once an Artifact may hold imports, go back only to a build that reads the import area. Every release with import therefore comes with a [rollback build](../deploy/claude/README.md#release-candidate-with-import-and-export) of the same code with **new imports switched off**; an import that was cut short waits there for a later version. Existing copies made by others do not roll back, because they receive no versions.

**Before permanent deletion is ever unlocked,** it has to cover the import area as well; until then a deck removed for good could leave its cards there.

## Copies made before this feature

An older copy cannot export its decks: its export holds unsaved work only. Its owner can ask Claude, in a chat of the same account, to save the stored documents as a file. [Tested once](validation.md#legacy-export-from-an-existing-copy), on a Free account. The app shows this message to copy [P]:

> This is my own artifact: [link]. Read its saved data without changing the data or the artifact. In my private area, read every document in app/control, app/content and app/progress, including all pages. Create a file with the documents unchanged: {"documents": [[path, document], …], "counts": {…}}. Each path starts with "app/". Copy the data with your tools; don't retype, summarize or invent anything. In "counts", give the number of documents the database reports for each collection. If this isn't possible, say why and stop.

It is a second input to the same import, always recognised as such and without a checksum: the same deck ids, preview, saving and update rules. In addition:

- only these three collections; the original workspace's id is ignored
- sort keys may be missing and are not used, because the import writes parts of its own; the database's own version numbers and times are not needed
- a deck without content and without study is one whose creation was cut short: it is named (`unfinished`) and left out
- `counts` are compared if present; missing progress, damaged documents or progress that does not encode to the same text refuse the file
- **the user compares** the cards, wrong answers, sessions, answers and recall with the old copy, and confirms, before anything is written. This is the main protection: [most changes to card text, and lost answers of a deck that was never compacted, can't be detected](validation.md#legacy-export-from-an-existing-copy)
- `counts` was not part of the message that was tested
- the deck is labelled as moved from an older copy, and the app advises keeping that copy until the result is checked

This is a rescue, not a promise: it depends on Claude's tools and on the account's plan.

## Card conflicts (Q-51)

Updating a deck makes conflicts more likely. Limited by the owner to the essentials:

- **Included:** open a conflicting card, see both versions (question and answer as one unit, or "deleted"), select one, confirm; or decide later. The wrong answers of the chosen version come with it. Uses `resolveCard`.
- **Not included:** time or device of an edit (TD-01), merging, keeping both, choosing for several cards at once.
- **Added with the assignment of step 4** (owner, 2026-12-30): versions with the same question and answer but different wrong answers are told apart.

**As built** (steps 3 and 4, 2026-12-30; [tests](validation.md#card-conflicts-q-51-dck-04-step-3)); wording and placement approved 2026-12-30:

- A notice on the deck's page opens the first undecided card. "Compare versions" is also at each such card and in its menu; in place of Edit if the texts differ, beside it if only the wrong answers do.
- Every version is listed with question, answer and wrong answers, more than two if there are more. The comparison names what differs and what is the same. None is chosen beforehand.
- One text with several lists of wrong answers gives one version for each list, so one choice settles both.
- **Notes** (source passage, confidence, report) can't be edited in the app and never make a conflict; different ones are both kept.
- "Decide later", Escape and the close button write nothing.
- If the card changed on another device meanwhile, nothing is replaced; the user is asked to look again.
- **Learning progress:** the chosen version keeps it only if it is known to have been earned on that meaning: the card never had another one, or the version is itself the change of meaning. Otherwise the card starts again as new, and the comparison says so first. **Corrected in this step:** before, progress earned on one device's new meaning moved to the other version. The stored facts don't say which text a revision belongs to, so a card whose meaning was changed at some earlier time also starts again, even after two small corrections. **Approved by the owner on 2026-12-30.** A choice between wrong answers alone never touches progress.
- Sessions and answers stay in the history in every case.
- Two devices that choose differently at the same moment: a conflict again, nothing lost.
- With [full storage](storage.md#capacity-safeguards) a text can't be chosen, as no card can be edited; the deletion can.

## Acceptance criteria

| ID | Criterion |
|---|---|
| IE-01 | A library exported and imported into an empty workspace shows the same decks, cards, wrong answers, notes, conflicts, mastery, due dates, history and unfinished session |
| IE-02 | Any order and repetition of exports of one deck, also with study in between or on both sides, ends in the same state. No answer or session counts twice |
| IE-03 | New answers in a session that is already here are added, once |
| IE-04 | Stopped after any single write, nothing of the import is visible and existing decks are unchanged; the same file completes it, also on another device |
| IE-05 | A deck that is here changes only after the user confirmed its preview. An older file undoes nothing. No import deletes or restores a deck |
| IE-06 | Damaged, hostile, edited, oversized and newer files change nothing and give a reason. Unpacking stays within its limit |
| IE-07 | No partial export without a confirmation that names what is missing; the file and the preview say that it is partial |
| IE-08 | An export made while another device saves is complete for one moment, or refused. It never holds unconfirmed work |
| IE-09 | An import that would pass a limit is refused before the first write. Hidden parts never exceed theirs |
| IE-10 | A build from before this feature leaves imports untouched and other decks unchanged. After going forward again everything is there, also after a deletion made meanwhile |
| IE-11 | Synchronization and compaction on two devices during an import, at every step, lose and double nothing |
| IE-12 | Permanent deletion stays locked. `settle` is closed, and refuses to run on real data |
| IE-13 | Every released format version, and the format of older copies, still imports |
| IE-14 | Both versions of a conflicting card can be seen and one chosen, with keyboard and touch, on phone and desktop |

## Implementation sequence

Each step needs its own assignment.

| # | Step | Done when |
|---|---|---|
| 1 | **Built 2026-12-30.** `core/transfer.js`: format, strict check, older copies' format, preview figures; sample files with made-up data. Pure | IE-06, IE-13 |
| 2 | **Built 2026-12-30** ([as built](#step-2-as-built)). Workspace: export from a stable read; import area, hidden saving, limits. `exportDecks`, `planImport`, `importDecks` | IE-01 to IE-05, IE-08 to IE-12, in simulation |
| 3 | **Built 2026-12-30** ([as built](#card-conflicts-q-51)). Card conflict screen | IE-14, in simulation |
| 4 | **Built 2026-12-30** ([as built](#step-4-as-built)). Export and import screens, wording of every [refusal](#step-2-as-built), label, notice, message for older copies | IE-07, and the others through the screens, in simulation |
| 5 | **Automated part done 2026-12-30:** full `npm test`, package, rollback build, [assessment of IE-01 to IE-14](validation.md#acceptance-criteria). Open: [manual checks](claude-app-validation.md#ninth-round-import-and-export-dck-04); publishing, with its own approval | [Below](#validation) |
| 6 | Settling: build, automated tests, platform run on a test area, its own approval. After the release | IE-11 again, with settling |

## Validation

**Automated**, by risk: every order of exports; a stop after every write; two devices with compaction; the build from before this feature against new data; a changed or lost value in files.

**Reused, not repeated:** files and text on both devices ([R-03, R-04](claude-app-validation.md#seventh-round-results)), adapter behaviour ([PV-10](validation.md#pv-10-results)), compaction ([stage 6](validation.md#stage-6-run-1-on-the-platform)).

**Manual**, on the release candidate in private Artifacts, before the public one is updated: [four checks and the approval of the screens](claude-app-validation.md#ninth-round-import-and-export-dck-04).

**Not covered:** large libraries on the platform (D-b), transfer to ChatGPT, a Free account on a phone.

## Open concerns

| # | Concern | Until settled |
|---|---|---|
| 1 | Settling needs its own validation and approval | Finished imports stay in the import area, stored once more for each update of the same deck, within the limits |
| 2 | The space of abandoned imports can't be freed | Bounded by the limits |
| 3 | Export, completion and reading order rely on one [undocumented property](storage.md#unverified-platform-dependencies): a confirmed write is in every read that starts later | Observed, no counter-example. The same dependency as restoring a deck |
| 4 | A file from an older copy can hold undetected changes, and that route may stop working on Free accounts | The user compares before confirming |
| 5 | The limits are not measured on the platform, least of all on a phone | [P]. Not measured in step 5 either; [listed as untested](beta-acceptance.md#never-tested-on-the-real-platform) |
| 6 | Progress dated in the future (PRG-08) is imported as it is | As for synchronization today |
| 7 | ~~No checksum~~ | Closed 2026-12-30: the owner approved one, and it is built |
| 8 | Two devices adding cards apart can exceed the deck limits, and so can renaming a full deck. The check refuses such a deck | The export names it and the reason; deleting cards helps |
| 9 | An answer to a card that never reached storage makes a deck incomplete, and the export refuses it | Named with its reason (`incomplete`); the other decks can be exported without it. **Kept as it is** (owner, 2026-12-30) |
| 10 | One deck with more than about 57,000 answers can't be exported | Rare: nine months of 200 answers a day in one deck. The unpacking limit can be raised without a new format version, once a phone has been measured. **Limits kept** (owner, 2026-12-30) |
| 11 | `app/import` is a new collection, used on the platform with one small deck only. It is read twice for an export, and checking a large file holds up the page ([times](validation.md#export-and-import-in-the-workspace-dck-04-step-2)) | Works for one small deck (E-01 to E-04); large files are untested |
| 12 | Opening permanent deletion would leave the cards of an imported deck in the import area ([tested](../tests/deck-import.test.js)) | The lock stays closed |
| 13 | The storage limits shared by all devices are [best effort](#hard-and-best-effort-limits) | Bounded; **accepted** (owner, 2026-12-30), with 80% for new imports |
| 14 | Choosing a version can restart a card that need not have been, if its meaning was ever changed before | Safe side: no progress on text it was not earned on. **Accepted** (owner, 2026-12-30) |
| 15 | Wrong answers changed on one device are dropped if another device changed the question or answer meanwhile: they belong to the text that was replaced ([rule](storage.md#reconciliation)) | As for synchronization today. The card is left out of multiple choice until it has new ones |
| 16 | The screens were never used with a screen reader; a large file holds up the page while it is checked | On the desktop and the iPhone: passed (E-01 to E-04) |
| 17 | A finished import with a missing part is announced as "not finished", and its new decks have no name in the export warning | Wording only; the remedy it names, the same file, is right |
