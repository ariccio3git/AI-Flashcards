# Maintenance test harness

**Both Artifacts were [deleted on 2026-12-30](../../docs/validation.md#artifact-cleanup-227); this page is kept as history.** One private test page for the [early maintenance validation](../../docs/roadmap.md#early-maintenance-validation), on a laptop and a physical iPhone, with made-up data only. **Status: run twice on the platform on 2026-12-24. The [first run](#run-1) stopped with a Fail in A4. In the [retest](#retest) with a corrected build A1 to A8, H1 and H2 passed, H3 failed, and H4 to H6 are Not Tested.** A pass unlocks nothing.

It runs the production files unchanged, taken from a commit, and opens them through `src/storage/private-test.js`. Faults such as a held request or a hidden answer are made below the production adapter, in `guard.js`.

## Tests

| ID | What | Covers | Who |
|---|---|---|---|
| A1 | Locks, guard and isolation | PV-16 stage 1 | Automatic |
| A2 | Two devices study one deck at once | PV-14, PV-15, stage 1 | Automatic |
| A3 | Compaction by hand | Stage 2 | Automatic |
| A4 | Compaction on both devices at once, and during study | Stage 4, E18 | Automatic |
| A5 | Delete, restore, delete for good, late card | Stage 5, Q-44 | Automatic |
| A6 | Restore against permanent deletion: 20 rounds, then an undecided deck | Deletion checks 1 and 4 | Automatic |
| A7 | A library of about 10 MB | PV-11 | Automatic |
| A8 | Saves without an answer; clock set back for the app only | TD-10 | Automatic |
| H1 | Three force-closes: compaction, after the marker, during removal | PV-12, stages 3 and 5, deletion check 3 | iPhone |
| H2 | A deletion marker that arrives after the restoration | Deletion check 2 | iPhone, Airplane mode |
| H3 | Offline study, force-close, reopen soon | PV-13, TD-11 | iPhone, Airplane mode |
| H4 | Sleep while saves have no answer | TD-10 | Both |
| H5 | Real clock set back 20 minutes (optional) | TD-10 | Laptop |
| H6 | Offline study, force-close, reopen the next day | PV-13, TD-11 | iPhone |

The page also lists what it cannot test, always as Not Tested. The deletion checks are those in [validation.md](../../docs/validation.md#restore-against-permanent-deletion).

## Results

- **Fail:** a check was not met, in any attempt. A repeat never hides it. After an automatic failure both devices stop, and nothing is cleaned up.
- **Pass:** every check and condition was met on every device named, with no record missing.
- **Not Tested:** anything else, with the reason: not run, stopped, connection lost, no real overlap, app not force-closed.

Every record says `platform` or `simulated`. Only a hosted page on a platform that is not marked as simulated counts as real; the kinds are never mixed, and simulated results read "Pass (simulated)".

## Run 1

Build `0ab538f36f51`, SHA-256 `b5c8eebcd30d31eb1f90a8c7da12fda618fec23bc214fe84905a173844ac452d`, kept in commit `a3ed4de`. A1 to A3: Pass. **A4: Fail, and it stays a Fail.** All others: Not Tested. Its 117 evidence records are archived unchanged.

- The iPhone did not meet `nothing-lost` in rounds 1 and 2, although every answer and card was there.
- Most likely cause, a fault of the harness: the devices did not wait for each other after the last look of a round. The laptop had begun the next session when the slower iPhone looked. The old page fails in the same way in simulation.
- Not proven: that build did not record what the iPhone had seen, so a late read on the platform is not excluded.

Since then both devices wait for each other: no compaction starts before both have looked, and none goes on alone (Not Tested instead). Every look in A4 is recorded (fingerprint, cards, session, documents, times). `visible` fails if a read lacks a document that the platform had confirmed before it began; it compares document ids, never clocks.

## Retest

Build `9e9357a2ce81`, SHA-256 `c04732170d699cfc0a408db20da2165dd9642d573d7c68f6be8427fd29afc2e9`, kept in commit `0590667`. [Results and evidence](../../docs/validation.md#early-maintenance-validation-step-163). `index.html` is the page of this run: do not rebuild it without keeping that page.

- Its records also say run 1, the page's own number. They are told apart from the first run by the build.
- The page starts no further test with a person in a run that has a Fail. H4 to H6 therefore need run 2: choose it on both devices, repeat only A1, then go on.
- H3 kept the number of copies the app had made only in the browser, where it was lost. A test of TD-11 needs that number in platform storage first.

## Safety

- The page refuses to start if a production lock is open, or if the Artifact already holds app data or Stage C data.
- Every request of the tests goes through a guard that lets through one test area only: `private-test/mh-<run>-<test>-<attempt>`. The guard also limits writes, bytes and removals.
- A test uses an area only if it is empty. Test areas are left as they are afterwards.
- Evidence goes to `mh-evidence/<run>` in platform storage and is read back. It is only ever added to. Nothing depends on the browser's storage, except what H3 and H6 test.

## Commands

```
node feasibility/maintenance-harness/build.js            build index.html from the last commit of src/
node feasibility/maintenance-harness/build.js --check    compare it with its sources
node --test "feasibility/maintenance-harness/*.test.js"  simulated tests, one to two minutes; needs Microsoft Edge
```

Results belong to one build. Commit a page before publishing it, so that it stays available as evidence.

## Running it (after approval)

1. Both: open the page in the Claude app or browser, choose the device and run 1, press Check and start. Turn the screen's auto-lock off if the page asks for it.
2. Both: Run (iPhone: Join) the automatic tests. Leave both pages in front, about 10 minutes.
3. Both: H4. Laptop: H5 if wanted, then automatic time on again.
4. Laptop: Help the iPhone. iPhone: H1, H2, H3, then start H6.
5. Laptop: Copy the report. Stop, if you want to close the page.
6. Next day, after at least 8 hours. Laptop: Check and start, Help the iPhone. iPhone: finish H6. Laptop: Copy the report.

If a test fails, stop and report it. If one is Not Tested, the laptop can plan a new attempt.

## Known limits

- A2 can fail `saved-shown` falsely if a background save that no step waits for (the workspace's own id) gets no answer for a while. Unlikely, and not a sign of a late read: `visible` is not affected. If only `saved-shown` fails, check for this first.
- The guided tests rely on the person's word that the app was force-closed. The page can prove only that it was loaded again.
- "Offline" is what the browser reports.
- H2 needs the platform to deliver a save that was sent offline. If it does not, H2 is Not Tested, not passed.
- A3 to A6 show what happened in these trials. No number of trials proves that a confirmed write is always visible.
