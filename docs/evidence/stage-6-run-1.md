# Stage 6, run 1: stored evidence

The report of the [stage 6 run](../validation.md#stage-6-run-1-on-the-platform) of 2026-12-29 (UTC). Claude made it again on the same day with the build's own [report.js](../../deploy/claude/test-build/report.js), from the 79 evidence documents in the test Artifact, which were only read. Its "report made" time is that of the last evidence document. Below, only the heading levels are changed. The Artifact was [deleted on 2026-12-30](../validation.md#artifact-cleanup-227). All its 511 documents, with the evidence documents and the untouched originals, are in the private archive outside this repository.

How the app was closed (owner): the desktop page was closed after the iPhone app had been opened; the Claude app on the iPhone was force-closed as instructed.

## Stage 6 report: Incomplete

Run 1, area private-test/s6-1, made-up data only. Study dates count back from 2026-12-29.
Build 28b5a5c60cf9. Started 2026-12-29 22:21:31Z, report made 2026-12-29 22:46:59Z. Times are each device's own clock.
Switches: compaction and automatic, on only while a step needs them. Permanent deletion: no switch, locked.

### Devices
- first: Windows, touch, 720×1280; opened 2 times: 2026-12-29 22:21:31Z (page 47vky7), 2026-12-29 22:25:55Z (page m7kspg)
- second: iPhone, touch, 402×874; opened 3 times: 2026-12-29 22:25:45Z (page dv4gjx), 2026-12-29 22:27:10Z (page panmkq), 2026-12-29 22:45:44Z (page bhw6yn)

### Steps
- Pass | first | making up decks and study, with compaction off | 2026-12-29 22:21:56Z
  - ok: nothing lost or changed: prepared (154 documents, 80 answers)
  - ok: with the switches off nothing is compacted (disabled)
  - ok: permanent deletion is locked (disabled)
  - ok: never called saved without a confirmation (seen 80 times during 152 saves, and 16 times when all was saved)
- Pass | first | automatic compaction | 2026-12-29 22:23:16Z
  - ok: the app compacted by itself (1 runs, 154 → 44 documents)
  - ok: the same fingerprints before and after
  - ok: nothing lost or changed: automatic-after (44 documents, 80 answers)
  - ok: never called saved without a confirmation (seen 0 times during 0 saves, and 318 times when all was saved)
- Pass | first | force-close during compaction | 2026-12-29 22:27:38Z
  - ok: closed in the middle of a compaction, and opened as a new page (3 removed, 70 left; 2026-12-29T22:24:42.779Z to 2026-12-29T22:25:56.553Z)
  - ok: nothing lost or changed: interrupt-first-reopened (70 documents, 104 answers)
  - ok: the next automatic run finished the work (70 → 44 documents)
  - ok: nothing lost or changed: interrupt-first-finished (44 documents, 104 answers)
  - ok: never called saved without a confirmation (seen 30 times during 28 saves, and 721 times when all was saved)
- Pass | first | both devices see the same | 2026-12-29 22:27:42Z
  - ok: nothing lost or changed: meet (44 documents, 104 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 0 times during 0 saves, and 13 times when all was saved)
- Not Tested | first | both devices compact at once | 2026-12-29 22:31:55Z | The save status was seen too rarely to judge it: 21 times while saving, during 18 saves, and 2 times when all was saved. Each must be 5 or more.
  - ok: both had verified checkpoints and removed nothing yet, at the same time (round 1; 57 documents replaced by both)
  - ok: fewer documents afterwards (100 → 45)
  - ok: nothing lost or changed: overlap-1 (45 documents, 144 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 21 times during 18 saves, and 2 times when all was saved)
- Not Tested | first | studying while the first device compacts | 2026-12-29 22:36:04Z | The save status was seen too rarely to judge it: 0 times while saving, during 0 saves, and 454 times when all was saved. Each must be 5 or more.
  - ok: the other device studied while a compaction was half done (2026-12-29T22:35:43.258Z to 2026-12-29T22:35:52.605Z, 12 answers)
  - ok: compaction went on and removed documents (73 → 58 documents, with the new answers)
  - ok: nothing lost or changed: study-a (58 documents, 180 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 0 times during 0 saves, and 454 times when all was saved)
- Pass | first | studying while the second device compacts | 2026-12-29 22:43:24Z
  - ok: studied and saved while the other device compacted (8 answers)
  - ok: nothing lost or changed: study-b (71 documents, 204 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 15 times during 13 saves, and 1744 times when all was saved)
- Pass | first | last comparison | 2026-12-29 22:46:58Z
  - ok: nothing lost or changed: final (57 documents, 228 answers)
  - ok: both devices see the same
  - ok: permanent deletion stayed locked
  - ok: never called saved without a confirmation (seen 0 times during 0 saves, and 852 times when all was saved)
- Pass | second | both devices see the same | 2026-12-29 22:27:42Z
  - ok: nothing lost or changed: meet (44 documents, 104 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 0 times during 0 saves, and 114 times when all was saved)
- Pass | second | both devices compact at once | 2026-12-29 22:31:56Z
  - ok: both had verified checkpoints and removed nothing yet, at the same time (round 1; 57 documents replaced by both)
  - ok: fewer documents afterwards (100 → 45)
  - ok: nothing lost or changed: overlap-1 (45 documents, 144 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 33 times during 28 saves, and 471 times when all was saved)
- Pass | second | studying while the first device compacts | 2026-12-29 22:36:04Z
  - ok: studied and saved while the other device compacted (12 answers)
  - ok: nothing lost or changed: study-a (58 documents, 180 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 15 times during 14 saves, and 791 times when all was saved)
- Pass | second | studying while the second device compacts | 2026-12-29 22:43:25Z
  - ok: the other device studied while a compaction was half done (2026-12-29T22:43:02.491Z to 2026-12-29T22:43:11.246Z, 8 answers)
  - ok: compaction went on and removed documents (84 → 71 documents, with the new answers)
  - ok: nothing lost or changed: study-b (71 documents, 204 answers)
  - ok: both devices see the same
  - ok: never called saved without a confirmation (seen 28 times during 26 saves, and 186 times when all was saved)
- Pass | second | force-close during compaction | 2026-12-29 22:46:55Z
  - ok: closed in the middle of a compaction, and opened as a new page (3 removed, 97 left; 2026-12-29T22:44:36.741Z to 2026-12-29T22:45:46.466Z)
  - ok: nothing lost or changed: interrupt-second-reopened (97 documents, 228 answers)
  - ok: the next automatic run finished the work (97 → 57 documents)
  - ok: nothing lost or changed: interrupt-second-finished (57 documents, 228 answers)
  - ok: never called saved without a confirmation (seen 34 times during 28 saves, and 499 times when all was saved)
- Pass | second | last comparison | 2026-12-29 22:46:58Z
  - ok: nothing lost or changed: final (57 documents, 228 answers)
  - ok: both devices see the same
  - ok: permanent deletion stayed locked
  - ok: never called saved without a confirmation (seen 0 times during 0 saves, and 10 times when all was saved)

### Automatic compactions
device | step | planned | begun | took | checkpoints written | documents removed
first | automatic | 2026-12-29 22:21:58Z, 35 s ahead | 2026-12-29 22:22:34Z | 40 s | 3 | 113
first | interrupt-first | 2026-12-29 22:25:59Z, 84 s ahead | 2026-12-29 22:27:23Z | 13 s | 1 | 27
first | overlap | 2026-12-29 22:28:16Z, 47 s ahead | 2026-12-29 22:29:03Z | 166 s | 2 | 57
second | overlap | 2026-12-29 22:28:15Z, 88 s ahead | 2026-12-29 22:31:23Z | 27 s | 2 | 59
first | study-a | 2026-12-29 22:34:14Z, 84 s ahead | 2026-12-29 22:35:39Z | 22 s | 1 | 30
second | study-b | 2026-12-29 22:41:50Z, 66 s ahead | 2026-12-29 22:42:57Z | 23 s | 1 | 27
second | interrupt-second | 2026-12-29 22:45:49Z, 40 s ahead | 2026-12-29 22:46:29Z | 23 s | 1 | 41
first | force-close | begun 2026-12-29 22:24:38Z, stopped 2026-12-29 22:24:42Z after 1 checkpoints and 3 removals | opened again 2026-12-29 22:25:56Z
second | force-close | begun 2026-12-29 22:44:28Z, stopped 2026-12-29 22:44:36Z after 1 checkpoints and 3 removals | opened again 2026-12-29 22:45:46Z

### Comparisons
Stored facts against untouched originals, against the same work done in memory, and against the open app.
moment | device | result | documents (checkpoints) | originals | KB | sessions, answers, ratings, schedules | facts, decks, cards, schedules, mastery, history, analytics, sessions
prepared | first | equal | 154 (0) | 154 | 68 | 10, 80, 13, 93 | 1wzpmh 1u6cvl 1q1kxy 1u795o mm2nm8 p4x7ay 10miwi 1lm6hp
automatic-before | first | equal | 154 (0) | 154 | 68 | 10, 80, 13, 93 | 1wzpmh 1u6cvl 1q1kxy 1u795o mm2nm8 p4x7ay 10miwi 1lm6hp
automatic-after | first | equal | 44 (3) | 154 | 31 | 10, 80, 13, 93 | 1wzpmh 1u6cvl 1q1kxy 1u795o mm2nm8 p4x7ay 10miwi 1lm6hp
interrupt-first-before | first | equal | 72 (3) | 182 | 47 | 12, 104, 13, 117 | 193515 1u6cvl 1q1kxy fretz7 vh0bk6 2f9011 6wu8ax 1lm6hp
interrupt-first-reopened | first | equal | 70 (3) | 182 | 48 | 12, 104, 13, 117 | 193515 1u6cvl 1q1kxy fretz7 vh0bk6 2f9011 6wu8ax 1lm6hp
interrupt-first-finished | first | equal | 44 (3) | 182 | 33 | 12, 104, 13, 117 | 193515 1u6cvl 1q1kxy fretz7 vh0bk6 2f9011 6wu8ax 1lm6hp
meet | first | equal | 44 (3) | 182 | 33 | 12, 104, 13, 117 | 193515 1u6cvl 1q1kxy fretz7 vh0bk6 2f9011 6wu8ax 1lm6hp
meet | second | equal | 44 (3) | 182 | 33 | 12, 104, 13, 117 | 193515 1u6cvl 1q1kxy fretz7 vh0bk6 2f9011 6wu8ax 1lm6hp
overlap-1-before | first | equal | 100 (3) | 238 | 64 | 16, 144, 21, 165 | 1ijvww 1u6cvl 1q1kxy 1de9vz 1chk1f 705t61 a7uirh 1lm6hp
overlap-1-before | second | equal | 100 (3) | 238 | 64 | 16, 144, 21, 165 | 1ijvww 1u6cvl 1q1kxy 1de9vz 1chk1f 705t61 a7uirh 1lm6hp
overlap-1 | second | equal | 45 (4) | 238 | 49 | 16, 144, 21, 165 | 1ijvww 1u6cvl 1q1kxy 1de9vz 1chk1f 705t61 a7uirh 1lm6hp
overlap-1 | first | equal | 45 (4) | 238 | 49 | 16, 144, 21, 165 | 1ijvww 1u6cvl 1q1kxy 1de9vz 1chk1f 705t61 a7uirh 1lm6hp
study-a-before | first | equal | 73 (4) | 266 | 64 | 18, 168, 21, 189 | 17igj0 1u6cvl 1q1kxy 2i8fmf wx3q5v 1n393q 135i0s 1lm6hp
study-a | first | equal | 58 (3) | 280 | 50 | 19, 180, 21, 201 | huw05x 1u6cvl 1q1kxy j2xy5x 1rzemg 1pafbo ybfg88 1lm6hp
study-a | second | equal | 58 (3) | 280 | 50 | 19, 180, 21, 201 | huw05x 1u6cvl 1q1kxy j2xy5x 1rzemg 1pafbo ybfg88 1lm6hp
study-b-before | second | equal | 84 (3) | 306 | 63 | 21, 196, 27, 223 | 1k3p20 1u6cvl 1q1kxy gxdk7f vpif13 12wi8h 8r9qrt 1lm6hp
study-b | second | equal | 71 (3) | 319 | 59 | 22, 204, 30, 234 | 171m8s 1u6cvl 1q1kxy 92pq05 5j44au ozdp8p 16zx82 1lm6hp
study-b | first | equal | 71 (3) | 319 | 59 | 22, 204, 30, 234 | 171m8s 1u6cvl 1q1kxy 92pq05 5j44au ozdp8p 16zx82 1lm6hp
interrupt-second-before | second | equal | 99 (3) | 347 | 75 | 24, 228, 30, 258 | rqo55c 1u6cvl 1q1kxy ifmw6c 1925dq gkvak1 3ft2yr 1lm6hp
interrupt-second-reopened | second | equal | 97 (3) | 347 | 78 | 24, 228, 30, 258 | rqo55c 1u6cvl 1q1kxy ifmw6c 1925dq gkvak1 3ft2yr 1lm6hp
interrupt-second-finished | second | equal | 57 (3) | 347 | 55 | 24, 228, 30, 258 | rqo55c 1u6cvl 1q1kxy ifmw6c 1925dq gkvak1 3ft2yr 1lm6hp
final | first | equal | 57 (3) | 347 | 55 | 24, 228, 30, 258 | rqo55c 1u6cvl 1q1kxy ifmw6c 1925dq gkvak1 3ft2yr 1lm6hp
final | second | equal | 57 (3) | 347 | 55 | 24, 228, 30, 258 | rqo55c 1u6cvl 1q1kxy ifmw6c 1925dq gkvak1 3ft2yr 1lm6hp

### Save status, by page
- first 47vky7, closed during compaction: 763 looks, status on screen in 761, a save under way in 110, called saved without a confirmation 0 times; at the end: All changes saved

Save status
- first m7kspg: 3587 looks, status on screen in 3520, a save under way in 38, called saved without a confirmation 0 times; at the end: All changes saved

Save status
- second bhw6yn: 293 looks, status on screen in 292, a save under way in 0, called saved without a confirmation 0 times; at the end: All changes saved

Save status
- second panmkq, closed during compaction: 1926 looks, status on screen in 1908, a save under way in 110, called saved without a confirmation 0 times; at the end: All changes saved

Save status

### Save status, by step that saves
device | step | seen while saving | during so many saves | seen when all was saved | enough (5 of each)
first | prepare | 80 | 152 | 20 | yes
first | interrupt-first | 30 | 28 | 723 | yes
first | overlap | 21 | 18 | 2 | NO
first | study-a | 0 | 0 | 456 | NO
first | study-b | 15 | 13 | 1746 | yes
second | overlap | 33 | 28 | 474 | yes
second | study-a | 15 | 14 | 794 | yes
second | study-b | 28 | 26 | 191 | yes
second | interrupt-second | 34 | 28 | 502 | yes

### Not shown by this run
- How the app was closed: the report sees only that a new page was opened. Please add what you did.
- What a page showed about saving after its last note, if it was closed at another moment than asked for.
- Several days of use, offline work, a full or very large library, other accounts and devices, permanent deletion.
- It is one trial, not a guarantee. It unlocks nothing and closes no validation item.
