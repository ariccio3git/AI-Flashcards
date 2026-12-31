# TD-11 diagnosis

**The Artifact was [deleted on 2026-12-30](../../docs/validation.md#artifact-cleanup-227); this page is kept as history.** One private test page that was to find out why offline answers were [lost on the iPhone](../../docs/validation.md#offline-recovery-failure-on-the-iphone-td-11). Made-up data only. **Status: [published privately](../../docs/validation.md#td-11-diagnosis-prepared) on 2026-12-27 and run in part ([interim results](../../docs/validation.md#td-11-interim-results-2026-12-27)), L5 never completed. TD-11 is unresolved.** It fixes nothing and unlocks nothing.

It runs the committed production files unchanged, with the guard and evidence store of the [maintenance harness](../maintenance-harness/README.md), also unchanged.

## Tests

Each records 5 answers in the production workspace, leaves the page and looks at what is left **before** the app's code starts.

| ID | What | Answers it |
|---|---|---|
| L1 | Online, reload | Are copies made? Does browser storage outlive a reload? |
| L2 | Online, force-close | Does it outlive a force-close, without any offline work? |
| L3 | Airplane mode, force-close, Restore **declined** | H3 again, now with the number of copies known |
| L4 | Airplane mode, force-close, Restore **accepted** | What does Restore bring back? |
| L5 | As L4, reopened after at least 8 hours | H6 |

**Copies counted before leaving.** H3 kept that number only in the storage that disappeared. Here, in L1 and L2, the saves are held back below the production adapter: they stay unconfirmed while the evidence goes to the platform. In L3 to L5 nothing can be stored, so the page shows a **code** to screenshot and type in after reopening. Its check digits belong to that one attempt.

## What the results point to

| Copies before leaving | After reopening | Points to |
|---|---|---|
| Missing, browser reported an error | | The browser refuses storage |
| Missing, no error | | Application code |
| Missing, a save was "confirmed" offline | | The platform confirms too early |
| 5 | Copies gone, page's own mark in localStorage kept | Application code |
| 5 | Both gone, other origin | A new storage at each opening |
| 5 | Both gone, IndexedDB kept | localStorage only |
| 5 | All gone in L1 | Storage does not outlive a page load |
| 5 | All gone in L2, kept in L1 | The force-close |
| 5 | Kept in L2, gone in L3 to L5 | Offline, Restore or the length of the break |
| 5 | Kept, but not all answers back | Application code |

Also recorded: errors the production code swallows, how many answers were handed to the platform, and which arrived through it. **To watch in L4 and L5:** the app sends 4 saves at once. If offline saves simply wait, the fifth answer is only in the app's copy, and Restore cannot bring it back.

**Pass:** all 5 answers came back. **Fail:** at least one was lost, in any attempt. **Not Tested:** the test did not take place as described. A finding from single trials points to a cause; it does not prove it.

## Evidence

- On the platform, in `mh-evidence/<place>`: added to, never changed or removed. Nothing depends on browser storage except what is being tested.
- "Copy the report" gives every record as text. Save it outside the Artifact after each session.
- The page refuses to start if a maintenance lock is open, or in an Artifact with other data or another build's records. A corrected build needs a new Artifact.
- It cannot remove documents: its budget for removals is 0.

## Commands

```
node feasibility/td11-harness/build.js            build index.html from the last commit of src/
node feasibility/td11-harness/build.js --check    compare it with its sources
node --test "feasibility/td11-harness/*.test.js"  simulated tests, under a minute; needs Microsoft Edge
```

Commit the page before publishing it: results belong to one build. Publish as a **new, private** Artifact with the capabilities `db` and `user` only, runtime contract 0.2.111 or the one then current (record it).

## Manual plan (after approval to publish)

Page: `claude.ai/artifact/2TZTpshzkvaZmekNHcwbvo` ([deleted](../../docs/validation.md#artifact-cleanup-227))

About 15 minutes on the iPhone in the Claude app, then one night. **Before every test:** open the page in the Claude app, choose "iPhone, Claude app", press Check and start, wait for "Ready." After reopening do the same, then press the same test button again. For each test note Pass, Fail or Not Tested, a comment, and a screenshot of the result.

**L1 Reload.** Prerequisite: online.
1. Press L1. Wait until the page asks for a reload (about 40 seconds). Press Reload.
2. Continue L1. Answer "I reloaded it".

Expected: "L1 is finished" and a result. Pass / Fail / Not Tested: ____ Comment: ____ Screenshot: ____

**L2 Force-close online.** Prerequisite: online, L1 finished.
1. Press L2. Wait until the page asks you to close the app.
2. Close the app completely, wait a minute, open the page again.
3. Continue L2. Answer how you left, and whether Restore was offered (decline it if so).

Expected: "L2 is finished" and a result. Pass / Fail / Not Tested: ____ Comment: ____ Screenshot: ____

**L3 Restore declined.** Prerequisite: L2 finished.
1. Press L3. When asked, turn Airplane mode on, Wi-Fi off too, and return to the page.
2. Take a screenshot of the code. Close the app completely, still in Airplane mode. Wait a minute.
3. Turn Airplane mode off. Open the page. **Decline** Restore.
4. Continue L3. Type the code and answer the questions.

Expected: "L3 is finished" and a result. Pass / Fail / Not Tested: ____ Comment: ____ Screenshots: code ____ result ____

**L4 Restore accepted.** Prerequisite: L3 finished. As L3 with the button L4, but **accept** Restore.

Expected: "L4 is finished" and a result; Not Tested if Restore was not offered. Pass / Fail / Not Tested: ____ Comment: ____ Screenshots: code ____ result ____

**L5 Overnight (H6).** Prerequisite: L4 finished, in the evening. As L4 with the button L5, but reopen after at least 8 hours. Airplane mode may go off once the app is closed; do not open the app until then.

Expected: "L5 is finished" and a result. Pass / Fail / Not Tested: ____ Comment: ____ Screenshots: code ____ result ____

**Then, on the laptop:** open the page, choose "Laptop", press Check and start, then Copy the report. Save it as a file. This also counts the stored answers from the second device. Do it after L4 and again after L5.

**Only if L2 loses the copies:** run L2 once in Safari on the iPhone ("iPhone, Safari") and once on the laptop. That tells the Claude app from iOS and from the platform. Otherwise leave it out. Do not repeat a test that has a result; a repeat never hides a Fail.

## Known limits

- "Closed completely" and the answer about Restore are the person's word. "Offline" is the browser's.
- Holding saves back online resembles a missing answer, not a lost connection. L3 covers the real case.
- The page waits 30 seconds between making the copies and leaving. A loss caused by closing sooner is not covered.
- Each attempt leaves its marks and unconfirmed copies in the browser under names of its own.
- Reading IndexedDB creates an empty database there. It holds only this page's marks.
