# Extended synchronization feasibility

Step 1.6.2. What the platform was found to do, and what follows for the storage design. **Closed 2026-12-23**; no further harness tests are planned. Design as built: [storage.md](storage.md). Decisions: [requirements.md](requirements.md#approved-decisions-2026-12-23-step-162-architecture-review).

| Label | Meaning |
|---|---|
| Documented | Stated in the `db` capability description for runtime contract 0.2.111, read 2026-12-22. It has no public URL (S5 in [validation.md](validation.md#sources-read-2026-12-21)) |
| Observed | Seen on the platform in a finite number of trials. **Not a guarantee** |

## Documented capabilities

| Topic | The description says | Consequence |
|---|---|---|
| Writes | `set` replaces the whole document; "writes are last-writer-wins; there are no transactions" | No atomic read-check-write |
| Create if absent, conditional writes | "There is no create-if-absent write"; `update` "REQUIRES the document to exist" | Nothing to order saves by |
| `acquire` | Cooperative lease of 1 to 600 s; returns `version` and `expiresAt` | Orders claims, not saves |
| Read results | `id`, `exists`, `data()`, `fromCache`, `hasPendingWrites` | No time, version or sequence |
| Server clock | None documented | No basis for a deadline. Later [observed](validation.md#td-03-results): a lease's expiry gives the time; still undocumented |
| Queries | `where` (up to 10), one `orderBy`, `limit` 1 to 1,000; no cursor | Paging needs a unique sort field |
| Query cost | Filters "scan the collection"; `resource_exhausted` for too many documents; `fromCache: true` also marks "a collection too large to read whole" | Limits not numbered |
| Capacity | 256 KiB per document; 25,000 documents and 100 MB per artifact; a per-collection cap without a number | |
| Rate | Limited; no numbers | |
| Subscriptions | Documents and queries; at most 64; offline "may hear nothing" | |
| Pending writes | A page sees its own as `hasPendingWrites: true` | No statement of what a resolved `set` guarantees, or how long a pending write lives |

The Claude Code database tools show a `version` and `updatedAt` for each document. Pages are not given them.

## Results

**User-reported manual testing** by the product owner, on a Windows laptop and a physical iPhone with one account, in a private Artifact with synthetic data. Claude did not witness it; Claude read the laptop's log. The harness's code is separate from the app's.

| Test | Subject | Status | Observed |
|---|---|---|---|
| E01 | What a read returns | Passed | No server time, version or sequence |
| E02 | Lease versions and server time | Passed | Versions rose across both devices. A clock derived from expiry is an inference, not a guarantee |
| E03, E04 | Concurrent claims, wrong clock | Passed | Claims were exclusive; order of saves stays unproven |
| E05 | Claim made offline | **Closed as unnecessary** | [Reason](#e05-and-e20) |
| E06 | Confirmed writes seen elsewhere | Passed | 20 of 20 |
| E07 | Near-simultaneous writes | Passed | 5 of 5 rounds; both devices saw each other every time |
| E08 | Fresh reopen | Eliminated as redundant | |
| E09 | Confirmed, then closed | Passed | Confirmed writes survived |
| E10 | Closed before confirmation | Passed | 3 of 3 online writes survived a reload |
| E11 | Offline write, app force-closed | Passed | Recovered after choosing Restore. Recovery without Restore is unverified |
| E12, E13 | Paging small collections | Eliminated as redundant | |
| E14 | Past 1,000 documents | **Passed, reduced scope** | 1,050 tiny documents, no gaps or duplicates: 1,873 ms on the laptop, 399 ms on the iPhone. A limit of 1,001 was refused. Says nothing about data volume |
| E15 | Large collection | Eliminated as redundant | Volume is left to [production validation](validation.md#required-production-validation) |
| E16 | Compaction keeps every fact | Passed | |
| E17 | Interrupted compaction | **Passed, reduced scope** | Simulated stops after the checkpoint and after two deletions; a real force-close was not tested |
| E18 | Two devices compact at once | **Partial** | Both attempts kept all facts, but they ran one after the other (13 s apart). Overlap was not demonstrated, whatever the harness's own label says |
| E19 | Late write after compaction | Passed | Survived, at its own path |
| E20 | Late write to a deleted document | **Closed as unnecessary; not a pass** | Blocked by a [harness defect](#e05-and-e20) |
| E21 | Purge while another device is stale | Passed | The marker kept the deck hidden; a second purge removed the late card |
| E22, E23 | Notifications, sleep, reopen | Passed | Added, modified and removed, both ways. Cached and repeated notifications occur |
| E24 | Ordinary study speed | **Passed, reduced scope** | 30 of 30 saved, one every 4 s; median 575 ms, longest 882 ms |
| E25 | Connection lost while studying | Passed | 30 of 30 saved; queue of up to 8; one write took about 34 s |
| E26 | Fast study and a burst | Passed | 30 of 30, one every 2 s; 10 saved together in 631 ms; no throttling |

### E05 and E20

- **E05** tested claiming order while offline. The approved rules never ask which save came first, so no claim is made.
- **E20** tested a late `set` or `update` on a deleted document. No document is ever rewritten or updated now, and E19 and E21 cover late writes at their own paths.
- **E20's defect:** in [the harness page](../feasibility/sync-harness-extended/index.html) the id `h-compact` is used twice, for a section heading and for the "Copy it, then delete it" button. The action was attached to the heading, so the button did nothing. The harness's smoke test looks the element up by the same id and clicked the heading, so it passed.
- The harness is left as it is: not repaired, recreated or redeployed. Its own README still says "not yet run"; this page is authoritative.

## What follows for the design

| Topic | Conclusion |
|---|---|
| <a id="save-ordering"></a>Save ordering | "First confirmed save wins" cannot be supported. Replaced by rules that need no order (Q-47) |
| <a id="compaction"></a>Compaction | Safe with write-once documents if deletion relies only on checkpoints the same run wrote and verified. Needs "confirmed means stored"; needs no bound on late writes. That a query is fresh matters to readers, not to loss-safety, which corrects an earlier version of this page |
| Folding | Not exact while late answers may arrive ([explanation](storage.md#history-folding-stopped)); history stays lossless (Q-48) |
| <a id="physical-deletion"></a>Physical deletion | Possible as "removed from the workspace, and swept again if it reappears". No reliable clock is documented, so no period expires by itself: the user decides (Q-44) |
| Durability | Rests on observation |
| Remaining checks | In the app itself, not a harness: [PV-10 to PV-16](validation.md#required-production-validation) |
