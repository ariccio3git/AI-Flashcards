# Stage C test harness: TD-03 and PV-10

**The Artifact was [deleted on 2026-12-30](../../docs/validation.md#artifact-cleanup-227); this page is kept as history.** One private test page for two separate questions:

- **TD-03:** can a storage lease tell the platform's time, whatever the device clock says? (needed by Q-56 / PRG-08)
- **PV-10:** does the real Artifact adapter behave as its [contract](../../docs/storage.md#contract-tests) says? (reading, paging, saving, subscriptions, error codes)

Feasibility code, not part of the application. Nothing in `src/` uses it.

**Status (2026-12-24): published privately, run on a laptop and an iPhone, and accepted. Results, evidence and limits: [validation.md](../../docs/validation.md#stage-c-time-reference-and-real-adapter-step-163).** The rest of this page describes the method as planned before the run.

## Three kinds of statement

| Kind | What belongs here |
| --- | --- |
| **Proposed** | The method: platform time = lease expiry − length asked for + half the round trip, uncertain by half the round trip. The platform documents `expiresAt`, but not that it can be used this way |
| **Simulated** | Everything the tests in this folder show, including TR-S on the page. They prove our own code against a stand-in, and nothing about the platform |
| **Verified on the platform** | By observation, in the [accepted run](../../docs/validation.md#td-03-results), also with a wrong device clock. Not a documented guarantee. Before that run: four leases kept by the [extended harness](../sync-harness-extended/README.md) agree with the method (expiry − length was 26 to 34 ms before the platform's own time of writing), but both devices had correct clocks, so they do not show that the device clock has no influence |

## Files

| File | Content |
| --- | --- |
| **`index.html`** | The page as validated on 2026-12-24. **Evidence: do not rebuild or change it**, nor the files it was made from (`page.html`, `page.js`, `pv10.js`, `td03.js`, `time-reference.js`, `simulated-cases.js`) |
| `build.js` | Verifies `index.html`: puts the production files of its recorded commit (`e32a858`, from git) and the files below together again and compares every byte and the SHA-256. It no longer writes the page |
| `time-reference.js` | Calculation, rejection rules, reference state, criteria. No page, no storage |
| `td03.js` | Takes the lease readings and keeps the evidence |
| `pv10.js` | Runs the production adapter and workspace in PV-10's test area |
| `simulated-cases.js` | TR-S, in Node and on the page |
| `page.html`, `page.js` | Page, readiness check, controls, results, logs, reports |
| `logic.test.js`, `page.test.js` | Automated tests, separate from `npm test` |

Shared by both tests: page, readiness check, lock check, log, report format, build id, device choice. Not shared: storage area, evidence, criteria, results, log contents, report. TD-03 calls the lease itself and does not use the adapter.

```
node feasibility/stage-c-harness/build.js            is index.html still the validated page?
node --test "feasibility/stage-c-harness/*.test.js"  needs Microsoft Edge
npm test                                             the existing regression suite
```

The build id is made from the page's content. **The page keeps the production code of `e32a858`; later changes in `src/` are not in it and not covered by its results.** Testing newer code on the platform needs a new page in a folder of its own, with its own records. Verification needs the git history (not a shallow clone or a ZIP download). `page.test.js` tests this page; `logic.test.js` runs the harness logic with the present `src/`.

## Data and safeguards

| | Area under `data/users/<user>/` |
| --- | --- |
| The application | `app/…`: never read or written |
| TD-03 | `stage-c-td03/clocks/clock-<page load>-<n>`: one new document for each reading |
| PV-10 | `private-test/pv10-<run>/app/…`, chosen by the production adapter's own test-area option |
| Readiness | Reads `stage-c-gate`, which never exists. Writes nothing |

- Made-up data only. The user id is cut out of messages, evidence and reports. The device is called "laptop" or "iphone".
- Loading the page touches no storage. Every write follows a press of a button.
- **Compaction and permanent deletion stay locked.** The page passes no maintenance option to real storage. It shows the locks by trying them against a stand-in without storage. `src/storage/private-test.js`, the only code that can open maintenance for a test, is left out of the page.
- There is no clean-up button. Test documents stay: about 280 small ones for a full run on both devices, under 0.5 MB in all (one has 200 KiB). Removing them later needs its own approval.
- **Pass** can be chosen only on the published page and only while every recorded check is met. If later evidence breaks a check, the pass is taken back. A local rehearsal cannot pass a platform test.
- Evidence is kept in the browser only. **Copy the reports before every reload.** Readiness notices only a browser that refuses to write; the iPhone [lost its evidence later](../../docs/validation.md#lost-evidence) without a warning.

## TD-03 tests

Limits of 5 s are test thresholds, not product requirements. A reading never counts if the lease was refused or failed, the expiry is missing or malformed, the answer took more than 5 s or came late, the page was hidden, the connection was off, or a clock jumped meanwhile. There is no second method and no fallback to the device clock. "Not available" never means "the clock is wrong".

| Test | Where | Expected | Pass | Fail |
| --- | --- | --- | --- | --- |
| TR-01 Baseline | Both | Readings agree with a device on automatic time | 5 leases of 1 s and one of 10 minutes accepted before and after a reload, all within 5 s | One off by more than 5 s, or time runs backwards |
| TR-02 Wrong clock | Laptop, iPhone as witness | The readings keep the right time; the laptop is shown about 20 minutes ahead | 5 readings before and 5 after a reload are right | They follow the device clock |
| TR-03 Interruptions | Laptop: clock and sleep. iPhone: sleep | Each one suspends the reference until a new reading | Every one noticed and recovered, sleep of 10 minutes (at least 5) | A jump went unnoticed |
| TR-04 Offline | Both | No reference offline; one after reconnecting | Nothing accepted offline or late, one accepted afterwards | A reading accepted offline |
| TR-S Simulated | Any | 23 cases met | Simulated evidence only | A case not met |

Start TR-02 with 20 minutes. A larger or opposite offset is tried only if the result is unclear.

## PV-10 tests

| Test | Contract cases | Where |
| --- | --- | --- |
| PV10-01 Opening | disposable, scope | One |
| PV10-02 One document | missing, round-trip, copies, repeat, whole | One |
| PV10-03 Paging, 200 then 205 documents | complete | One |
| PV10-04 Size and error codes | size, errors (`invalid_argument`) | One |
| PV10-05 Production write path | write-once | One |
| PV10-06 The other device's document | round-trip, parallel | Both |
| PV10-07 Subscription | changes | Both, then swap |
| PV10-08 Offline | cached, pending, errors (`unavailable`) | Each |
| PV10-09 Removing one document | delete, changes | Both, then swap |
| PV10-10 Return to the app | resume | Each |

Expected result and criteria are on the page, with each test.

**Reused, not repeated:** the [accepted platform findings](../../docs/validation.md#extended-synchronization-feasibility-step-162) on two-device storage. PV-10 adds only what they lack: the production adapter itself.

**PV10-09 needs the owner's explicit approval before a real run.** The contract requires a working delete, so the test removes one document that it has just created. This is not permanent deletion of a deck, and both locks stay on. Without the approval it stays Not Tested, and so does that part of PV-10.

**Not testable in a private Artifact, always Not Tested:** PV10-G1 separation of users (needs a second account), G2 `quota_exceeded`, G3 `resource_exhausted`, G4 withdrawn access and version errors, G5 unknown error codes, G6 a list that breaks off halfway. The page and the report list them with reasons. The page says nothing about PV-11 to PV-16, E17 or E18.

## Manual run

Needs the approvals below. Use one private Artifact, one account, a laptop and a physical iPhone, both on automatic time.

1. Both: open the page, compare the build id, choose the device and run 1, check readiness. All shared checks must be met.
2. Both: TR-S, then TR-01 with its reload.
3. PV-10: 01 to 05 on the laptop, 01 and 02 on the iPhone, then 06 to 10. Clocks must be right.
4. Both: TR-04. iPhone: TR-03 (sleep).
5. **Last, laptop only:** TR-02, then TR-03. Save other work first, because a wrong clock can disturb sign-ins, sync and certificates.
6. Put the laptop back on automatic time, choose Sync now, and check the time.
7. Both: copy both reports.

If the page or the sign-in stops working with the wrong clock, go to step 6 and leave TR-02 Not Tested. Report TD-03 and PV-10 separately: a failure in one does not decide the other.

## Approvals needed for the run

All four were given for the run of 2026-12-24. A new run needs them again.

1. Publishing `index.html` as a **private** Artifact with the capabilities `db` and `user` only, runtime contract 0.2.111.
2. Real storage writes by the page (about 280 made-up documents).
3. Setting the laptop clock 20 minutes ahead for TR-02.
4. The single removal in PV10-09.

## Known limits

- Listening again (PV10-07, also for PV10-09) replaces PV10-07's recorded checks, so the page takes its pass back. Copy the report first.
- A pass of TD-03 is an observation of undocumented behaviour. The platform could change it.
- A reading says the time, not the time zone. The approved Q-56 behaviour also needs to know when an assessment was made; stored assessments have a date only. That is TD-04 and an owner decision, not part of this test.
- The browser's monotonic clock may stand still during sleep. The page therefore suspends on every interruption and records how far it lagged.
- "Offline" is what the browser reports. A connection that exists but does not work shows up as a late or failed answer.
- Whether renewing a lease moves its expiry is recorded for information only.
