# Validation and feasibility

**Summary, 2026-12-30.** This is the full record, in the order of the work; each section describes the state at its date.

| Subject | Result | Where |
|---|---|---|
| Public beta, release checks | 5 of 5 Pass, by the owner, online | [Acceptance](beta-acceptance.md#results) |
| Automated tests, last full run | 823: 809 passed, 14 skipped, 0 failed; mostly simulated | [Release candidate](#correction-a-record-with-missing-parts), [tests since](#correction-a-deck-that-is-not-offered-covered-the-page) |
| Automatic compaction | On for Claude. Stage 6: 12 Pass, 2 Not Tested; accepted within its scope | [Stage 6](#stage-6-run-1-on-the-platform), [activation](#activation-of-automatic-compaction) |
| Import and export | Pass for small decks, after one correction | [Manual checks](claude-app-validation.md#ninth-round-import-and-export-dck-04) |
| Offline recovery on the iPhone | **Fail,** cause unresolved | [TD-11](#offline-recovery-failure-on-the-iphone-td-11) |
| Test Artifacts | Deleted, evidence archived with gaps | [Cleanup](#artifact-cleanup-227) |
| Production validation | **Open:** no item is closed as a whole | [Required](#required-production-validation), [deferrals](beta-acceptance.md#deferrals) |
| Security and privacy of the repository | **Public since 2026-12-31 UTC,** before all checks were done. Every push now needs approval and is [checked](#public-push-workflow-2284). No secrets or private data found in the whole history; some readiness checks are open | [Final verification](#final-security-verification-2282-2283), [audit](#repository-security-and-privacy-audit-222) |

The Artifacts of the tests below, and the older private Artifact of the app, were [deleted on 2026-12-30](#artifact-cleanup-227). "Private Artifact" and "test Artifact" in earlier sections mean these; what the sections say about them holds for their date. Only the [public beta](#the-beta-artifact) is left.

Result values: **Pass**, **Fail**, **Not Tested**. Evidence types:

- **Documented**: stated by an official source. Not proof that it works for us.
- **User-reported manual acceptance**: performed by hand by the owner and reported on 2026-12-21. Not independently executed or witnessed by Claude, and not automated.
- **Automated / service check**: run by Claude. The scope is stated.

## Conclusion (2026-12-21)

The duplication workflow is feasible for the tested accounts, and is the [approved architecture](architecture.md). On the original public page, anonymous visitors can study samples; a signed-in Free visitor had no AI, personal storage or file download. In a duplicate, the Free account generated cards, saved them and downloaded a file.

## Manual acceptance (user-reported)

Prototype version `1797888576-3f8e`, runtime contract 0.2.111, at `claude.ai/artifact/RoQkN852vqq5AzdoVevJwU` ([deleted](#artifact-cleanup-227)). No screenshots are stored in the repository.

| ID | Check | Result |
|---|---|---|
| V01–V05 | Owner: all tests, including native generation, card interaction, persistent storage, file download, clipboard | Pass (reported as a group) |
| V06 | Anonymous public access | Pass |
| V07 | Anonymous AI generation | Unavailable: accepted platform limitation |
| V08 | Sign-in option offered to anonymous visitor | Available |
| V17 | Anonymous sample deck study | Pass |
| V18 | Owner data isolation | Pass, within the tested scenario |
| V19 | File download from the Free account's duplicate | Pass |

Also reported, without a V-ID:

| Check | Result |
|---|---|
| Original Artifact, signed-in Free visitor: AI generation, personal storage, file download | Unavailable |
| Free account duplicates the Artifact | Pass |
| Native AI generation in the duplicate (three valid Power BI flashcards) | Pass |
| Saved cards restored after reopening the duplicate from the user's library | Pass |

## Later confirmations (product-owner-confirmed, historical)

Stated by the product owner in the Step 1.4 assignment as previously confirmed manual results, recorded 2026-12-21. When they were performed, and the device, browser and account, were not stated. Claude did not rerun or witness them, and no screenshots are held.

| ID | Check | Result |
|---|---|---|
| V20 | Public access | Pass |
| V21 | Mobile usability | Pass |
| V22 | Persistent storage | Pass |
| V23 | Mobile AI generation | Pass |

These refer to the feasibility prototype, not to the design prototype.

## Manual validation of the design prototype

Performed and reported by the product owner; recorded 2026-12-21 (D, M, R, F) and 2026-12-22 (G). Claude did not witness any of it. The check descriptions behind the IDs were not supplied, apart from the subjects of G01–G03, G05 and G08.

| IDs | Scope | Result | Prototype version |
|---|---|---|---|
| D01–D09 | Desktop visual | 9 Pass | Build A |
| M01–M09 | Mobile visual, **browser emulation only** (no physical phone) | 9 Pass | Build A |
| R01–R08 | Refinements | 8 Pass | Build B |
| F01–F15 | Functional | 15 Pass | Build B |
| G01–G10 | Checks of the Step 1.5.9 corrections and additions | 10 Pass | Build C |

**Total: 51 reported manual passes, across three prototype versions.** They were not all run against the final build: only G01–G10 apply to build C.

- **Build A:** the prototype as first delivered (Step 1.4), before the appearance toggle and multiple-choice refinements. Reported in Step 1.5.3. It was never committed and was overwritten by build B, so it cannot be reproduced.
- **Build B:** after the refinements (Step 1.5.3), uncommitted. SHA-256 of `index.html`, `styles.css`, `data.js` and `app.js` in `design-prototype/`, concatenated in that order: `07ebe5aa5a1d07b05de54afff69e3525686693568d8dc4045074d9b61d6eb054`.
- R01–R08 and F01–F15 were reported in Step 1.5.6. In Step 1.5.9 the owner confirmed that F01–F15 were tested against the refined prototype, after the appearance and multiple-choice improvements (build B).
- **Build C:** after the Step 1.5.9 corrections, first committed in `6a136a5`, version `0.5.9-prototype`. SHA-256 computed as for build B: `c0034698e931376837cfaf9144bc553e8e0c0da107ea123c0dad14d85c065381`. Only G01–G10 apply to it; the other passes belong to builds A and B. The owner confirmed on 2026-12-22 (Step 1.5.12) that G01–G10 were run on build C.

Build A was accepted visually subject to two refinements. The multiple-choice distractor quality problem was corrected in build B and **manually revalidated** by the owner.

The owner states that screenshot evidence was supplied for the multiple-choice problem, for observations OBS-01 and OBS-02, and, in the ChatGPT conversation, for G04, G06, G07 and G08. None is stored in this repository or was seen by Claude. No screenshot evidence is claimed for other checks.

### G01 to G03, G05 and G08

| ID | Manually validates | Result |
|---|---|---|
| G01 | DEF-02 correction | Pass |
| G02 | DEF-01 correction | Pass |
| G03 | Search correction (OBS-02) | Pass |

**G05:** distractor generation (simulated), manual editing and validation passed owner testing.

**G08:** 90-day dashboard figures, transcribed from the owner's report of their screenshots.

| Metric | Baseline | First import | Duplicate import |
|---|---|---|---|
| Study sessions | 25 | 27 | 27 |
| Cards reviewed | 237 | 243 | 243 |
| Successful recalls | 173 | 178 | 178 |
| Total cards | 38 | 42 | 46 |
| Cards mastered | 15 | 15 | 15 |
| Cards due | 12 | 13 | 14 |

The duplicate import preserved card state (cards and due count rose again) without counting historical activity twice (sessions, reviews and recalls did not change). This is simulated import in the prototype, not file handling or real storage.

### Observations

| ID | Observation | Status |
|---|---|---|
| OBS-01 | A request about SQL returned biology cards | Known prototype limitation: generation always returns the same mock set |
| OBS-02 | Searching "Solar" showed "No decks match" while the Solar system sample deck stayed visible: search covered personal decks only | **Corrected in build C**, automated test passes; owner check G03 Pass |

### Defects

Found by reading build B's code after F01–F15. Both were **reproduced on unchanged build B by failing automated tests** before any code change, then corrected in build C. The same tests now pass: both defects are reproduced, corrected and regression tested. Owner manual checks: DEF-01 by G02 Pass, DEF-02 by G01 Pass.

| ID | Reproduced on build B | Root cause | Correction |
|---|---|---|---|
| DEF-01 | Editing the shown card: no option was marked correct. Editing a card not yet shown: `Cannot read properties of null (reading 'map')` | Options were cached per card for the whole session and never rebuilt when the card changed; an edited card had no distractors left to build from | A changed card drops its cached options. Unanswered and no longer eligible, or deleted: it leaves the session with a notice. Answered: the recorded view is kept and no rating can be added |
| DEF-02 | After answering, Skip then Previous left all four options enabled | An answer was stored only when rated, and moving to another card cleared the selection. An unrated wrong answer was also never counted | The first answer or rating is stored per session and card at once, locked, and counted once, in all modes |

## Coverage by persona

| ID | Persona and check | Result | Basis |
|---|---|---|---|
| T-01 | Owner: generate and flip | Pass | V01–V05 |
| T-02 | Owner: save to Claude storage and restore | Pass | V01–V05 |
| T-03 | Anonymous: opens, samples work, generation status | Pass for access and samples; no AI | V06–V08, V17 |
| T-04 | Free account: generation and saving | Fail on original; Pass in duplicate | Table above |
| T-05 | Separate paid account | **Not Tested**: no second paid account available | Release limitation REL-01 |
| T-06 | Visitor browser storage survives reload | Not Tested | |
| T-07 | Export: download and clipboard | Owner Pass; Free duplicate download Pass; visitor clipboard Not Tested | V01–V05, V19 |
| T-08 | Smartphone browser and Claude app | Pass; device and app coverage not recorded | V20–V23 |
| T-09 | Web search returns source links | Not Tested | Not in the prototype |
| T-10 | Own copy: AI and storage | Pass (Free account) | Table above |

## Remaining validation

| ID | To check | Why it matters |
|---|---|---|
| T-05 | Second paid account: duplicate, generate, save. No account available (REL-01) | PLT-07 |
| T-07 | Clipboard export for a visitor and in a duplicate | DCK-04 fallback |
| T-11 | Import a previous export, including into a newer copy | A-05; import is [built](import-export.md#step-4-as-built), tested in simulation only |
| T-12 | Long pasted material, larger card counts, and a Free account's usage limit | GEN-02, GEN-03 |
| T-13 | Real storage: document size limit with non-Latin text, write rate during study, loading and failure behaviour, the capacity estimates, inconsistent documents | [storage-analytics.md](storage-analytics.md) |
| T-09 | Web search: source links, and whether declaring it affects public sharing or duplication | AIQ-04 |
| T-06 | Browser storage in the Artifact, across reload and force-close. Still Not Tested as such: in Stage C evidence survived a reload on both devices, and later [went missing on the iPhone](#lost-evidence), cause unknown | Now needed: [recovery of unsaved work](storage.md#unsaved-work) uses it |

How they were run on the feasibility prototype, since deleted: [test-instructions.md](test-instructions.md).

## Automated and service checks

`npm test`, Node 26, headless Microsoft Edge: **15 of 15 Pass** on the feasibility prototype: 5 core tests, 9 browser checks and 1 parent test that wraps them. These are separate from the [design prototype tests](#design-prototype-build-c).

| Group | Covers |
|---|---|
| Core (5) | Response validation, prompt quoting, deck round trip and rejection |
| Browser, no Claude (5) | Unavailable features disabled and labelled; sample deck; browser storage across reload on `file://`; clipboard reports its outcome (it was blocked there, and the text was selected instead); no sideways scroll at 360, 768, 1280 px |
| Browser, **simulated** Claude (4) | Generate, save, reload, download; invalid reply; refusals shown; `null` capabilities |

Service check on the prototype database, run with a temporary record that was then deleted: a write to the private area was refused at `view` level and succeeded at `interact` level; a read at `view` level succeeded.

### Design prototype, build C

`node --test design-prototype/smoke.test.js` with screenshots, same setup: **35 of 35 Pass**. All storage, workspace, import and AI behaviour in it is simulated, so **this validates the interface only, not production behaviour or the platform**. The prototype has not been published.

| Group | Covers |
|---|---|
| Pure (6) | Metric reconciliation; multiple-choice structure, invalid sets and answer position; simulated scheduling rules; comparison of accented, symbolic and non-Latin text |
| Browser behaviour | Appearance; sections and personas; study modes; DEF-01 and DEF-02 regressions; locked answers; search; answer-option editing; card changes; failed, full and retried saves; workspace states; inconsistent documents; export and import; reporting; version |
| Layout | No sideways scroll, control under 44 px, overlapping controls or clipped text on the new screens at 360, 390, 768 and 1440 px, and on the main screens also at 375 and 1920 px, light and dark; contrast of main text color pairs at least 4.5:1 |

**Manual inspection by Claude:** contact sheets of the screenshots at 1440 and 390 px in light and dark. Screenshots are written to `design-prototype/screenshots/` (git ignores it); `new-*` files show the screens added or changed in build C.

**Not tested:** real phones and safe areas; browsers other than Edge; screen readers and a full accessibility audit; keyboard-only operation of the new dialogs; anything involving real storage, files or AI.

### State at design closure (2026-12-22)

Latest reported results: design prototype **35 of 35 Pass**, feasibility prototype **15 of 15 Pass**. They were not rerun for the documentation-only closure: the build C hash still matches, and `prototype/` and `tests/` are unchanged from commit `f5a1883`.

## Production engine (Step 1.6.1)

Automated, run by Claude on 2026-12-22 with Node 26.13.1 on Windows: `node --test tests/engine.test.js`, **45 of 45 Pass** after the DEF-03 correction. Before it, the 37 tests then present passed, as did `npm test` (those 37 plus the 15 feasibility prototype tests), **52 of 52**. `npm test` was not rerun after the correction: it changed only `src/core/session.js` and `tests/engine.test.js`, which the feasibility prototype does not use. The separate design prototype tests (35) were not rerun: `design-prototype/` is unchanged.

| Covered | Detail |
|---|---|
| Worked examples | E1 to E23 of [learning-model.md](learning-model.md#worked-examples), all Pass. E17 (skip) holds by design: a skipped card is never passed to the engine |
| Scheduling | Every rating on new, early, due, overdue and lapsed cards; steps capped at 5 |
| Mastery and multiple choice | Reset by Again and Hard; unrated, later-rated and refused ratings |
| Integrity | Invalid events and states, repeats, arguments never modified, closed and open ratings after a JSON round trip |
| Modes | Reverse ratings and recall; one card state moved by all three modes |
| Dates and loading | Month, year and leap boundaries, a daylight-saving change, stored dates read in another time zone, loading as browser scripts (simulated with `node:vm`, not run in a browser) |

**Status: complete at the engine level.** Accepted by ChatGPT QA (reported by the product owner, 2026-12-22). After acceptance, only rule-status labels in source comments changed; the 45 engine tests were run again and passed.

- **Decisions:** Q-28 (P1 to P12, U1, U2) and Q-29 to Q-31 approved and closed ([requirements.md](requirements.md#approved-decisions-2026-12-22-step-161)). No material conflict found with the approved historical analytics ([engine.md](engine.md#analytics-compatibility-p1)).
- **Outstanding:** browser and Artifact execution; [PRG-08](requirements.md#future-requirements) future-dated progress recovery; Study missed again (approved, not built). Since then, Step 1.6.2 settled Q-32 and Q-33 and stores the option order.
- **Next steps:** [roadmap.md](roadmap.md).

### DEF-03: a restored card could be rated again

| | |
|---|---|
| Found | Step 1.6.1 acceptance review; reproduced by a probe on the uncorrected engine |
| Defect | Answer a multiple-choice card, edit it, restore the original content: the pending rating was accepted, against the approved rule |
| Root cause | Eligibility only compared current content with what was answered |
| Correction | `noteCardChange` closes the pending rating when the change is made |
| Evidence | With the check removed from a scratch copy, 3 of the 45 tests fail; with it, all pass |
| Remaining | **Not validated in a production interface**, which does not exist. Every production card change must call `noteCardChange`; centralized handling and end-to-end tests are [required safeguards](engine.md#integration-expectations) |

This covers the logic only. The engine has not been run in a browser or an Artifact (outstanding: PV-04, PV-06), and no screen or analytics uses it yet. The storage layer does, tested in memory only. PRG-01 on-screen session progress is not implemented.

## Production storage layer (Step 1.6.2)

Automated, run by Claude on 2026-12-23 with Node on Windows: `tests/*.test.js`, **178 of 178 Pass**, after the Q-44, Q-48 and Q-49 changes.

| Suite | Tests | Covers |
|---|---|---|
| storage | 55 | Merging, conflicts, sessions, scheduling across devices, damaged data, limits |
| compaction | 15 | Exact encoding, verification, size limits, interruption at every step, random interleavings of several devices, late and reappearing documents |
| deletion | 18 | Restoring, explicit permanent deletion, renewed confirmation, marker verification, stale and simultaneous devices, interruption, history removal |
| saving | 20 | Retry and backoff, unsaved work across launches, workspace isolation, capacity, defects found in the architecture review |
| artifact-adapter | 10 | Paging past 1,000 documents during changes, caching, error codes, subscriptions, activation locks, private test area |
| engine | 45 | Unchanged |
| core, browser | 15 | Feasibility prototype, unchanged |

- **All storage behaviour is simulated**, including the Artifact adapter, which ran against a stand-in written from the documentation. This tests the algorithm, not persistence, capacity, error codes, rate limits or real concurrency.
- **Safeguard check:** each of 21 safeguards was removed in a scratch copy. Tests caught 18; tests were added for the other 3, which are now caught. For permanent deletion and the locks, 17 more were removed one at a time; all 17 were caught.
- **Equivalence:** compaction left history, mastery and schedules identical in random multi-device histories. Folding into totals was not built ([why](storage.md#history-folding-stopped)).
- Not rerun, as nothing they use changed: the design prototype and harness smoke tests.

The previous version of this layer passed 104 of 104 (59 storage, 45 engine) on 2026-12-22, yet the architecture review found [six defects](storage.md#integrity-defects-f1-to-f9) in it. The corrected version was accepted by the product owner as an implementation checkpoint on 2026-12-23 ([scope](requirements.md#step-162-checkpoint-acceptance-2026-12-23)). **It is not production-validated:** PV-10 to PV-16 are outstanding, and compaction and permanent deletion stay locked.

## Platform foundation (Step 1.6.3, Stage B)

Automated, run by Claude on 2026-12-23 with Node on Windows: 313 tests, **299 Pass, 0 Fail, 14 not applicable**. [Accepted](requirements.md#stage-b-acceptance-2026-12-23) by the product owner the same day, for the simulated scope only. **Nothing ran on a platform**: the Claude adapter ran against a stand-in written from the documentation. No manual test was needed.

| Suite | Tests | Covers |
|---|---|---|
| Existing files | 178, all Pass | Unchanged expectations. Only the list of files in the browser-loading test grew by one |
| adapter-contract-claude | 47 | 22 contract cases for user data and again for the private test area; sort key |
| adapter-contract-memory | 46, 14 of them not applicable | The same cases, for the store and for one simulated device. The memory adapter has no users, cache, unconfirmed writes, unknown errors, ended subscriptions or page |
| adapter-contract-broken | 28 | 25 faulty adapters, each noticed by the cases it should fail; every case notices at least one |
| platform | 10 | Capability states, Claude and memory platforms, user identifiers, earlier unsaved work, locks |
| platform-boundaries | 4 | No platform call in shared code; planted ones are found |

- **User identifiers:** six were recorded from the code before the change, and are identical after it. A saved copy of unsaved work under its old name was found, sent once and removed.
- **Safeguard check:** 24 faults were put into scratch copies of the real adapters and helpers. Tests caught 23; the other does not change behaviour. One was caught only after the stand-in was corrected to sort by document id when no order is asked for, as documented.
- **Locks:** compaction and permanent deletion are `false` in `maintenance.js`, which is unchanged, and refused through the platform interface.
- **Still open:** all PV checks, PV-10 first. How the real platform orders documents, reports errors and answers from its cache is assumed from its documentation, except where [observed](#extended-synchronization-feasibility-step-162). Since then partly checked on the platform: [Stage C](#stage-c-time-reference-and-real-adapter-step-163).

## Stage C: time reference and real adapter (Step 1.6.3)

Two separate checks on one private test page, run by the product owner on 2026-12-24 on a Windows laptop and a physical iPhone, with one account and made-up data: **TD-03** (can a storage lease tell the time?) and **PV-10** (does the real Artifact adapter keep its [contract](storage.md#adapter-contract)?). Method and criteria: [harness README](../feasibility/stage-c-harness/README.md). [Accepted](requirements.md#stage-c-acceptance-2026-12-24) with the limits below.

| Published page | |
|---|---|
| Artifact | "Stage C — Storage & Time Reference Validation", `claude.ai/artifact/VdW5U9yLjRTXQ5Bx3c8yJS` ([deleted](#artifact-cleanup-227)), private, owner only |
| Version and contract | `1798122156-98f7`, runtime contract 0.2.111, capabilities `db` and `user` |
| Build | `0764b4efaf40`, from production source `e32a858` |
| SHA-256, local `index.html` | `a72b9cc7fc407fd69a94dc69e2e9fd673f585022d1074430976ad3b1788f76aa` |
| SHA-256, published HTML | `7c414e19a9769b4082d636ef207fb98c453dab8002e044d77c5b3d66f75e523b` |

**Publication exception:** the published HTML is not byte-identical to the local build. Only the title differs. The difference was verified before the tests, and the product owner accepted it.

**Automated, local:** harness 65 of 65 Pass; `npm test` 299 Pass, 0 Fail, 14 not applicable. Rerun by Claude on 2026-12-24 with the same totals. These are simulated evidence.

### Where the evidence comes from

| Source | What it supports | Seen by Claude |
|---|---|---|
| Owner's manual run, screenshots and four final reports, reviewed by ChatGPT QA | The results and figures in the next two tables | **No.** Recorded as supplied |
| Test documents still stored in the Artifact, with the platform's own time of writing (read-only, 2026-12-24) | [Partial confirmation](#confirmed-from-the-stored-documents) | Yes |

### TD-03 results

| Test | Laptop | iPhone | Reported |
|---|---|---|---|
| TR-S Simulated cases | Pass | Pass | 23 of 23 on each. Simulated evidence only |
| TR-01 Baseline | Pass | Pass | Laptop: -65 to +109 ms from the device clock, spread 174 ms. iPhone: -8 to +38 ms, spread 46 ms, two page loads |
| TR-02 Wrong clock | Pass | Witness | Laptop clock 1167.514 s ahead. 5 readings before and 5 after a reload, largest error 71 ms, no reversal or repetition. iPhone witness about 28 ms |
| TR-03 Interruptions | Pass | Pass (sleep only) | Clock changes in both directions noticed; sleep recovered on both. On the iPhone the wall clock and the monotonic clock parted by 656.757 s. New readings replaced the suspended ones |
| TR-04 Offline | Pass | Pass | No reference offline; recovered online. The laptop refused an answer that came after 12.525 s; the iPhone received none |

The first laptop readings were taken before automatic time was confirmed. The baseline was repeated with it on. The page keeps the earlier readings, so the laptop figures cover both.

**Conclusion: feasible, by observation.** Lease expiry minus the length asked for gave the platform's time within a fraction of a second on both devices, also with a device clock 19 minutes wrong. **The platform documents `expiresAt`, not this use of it.** It is no service guarantee and can change without notice, so production code needs a path without a reference, and the check is repeated before each release (R-15). Nothing is built: Q-56 is not implemented and TD-04 is open ([what remains](requirements.md#technical-dependencies)).

### PV-10 results

| Test | Laptop | iPhone |
|---|---|---|
| PV10-01 Opening | Pass | Pass |
| PV10-02 Saving and reading one document | Pass | Pass |
| PV10-03 Paging, 200 and 205 documents | Pass | Laptop only, as planned |
| PV10-04 Size and error codes | Pass | Laptop only, as planned |
| PV10-05 Production write path | Pass | Laptop only, as planned |
| PV10-06 The other device's document | Pass | Pass |
| PV10-07 Subscription | Pass | Pass |
| PV10-08 Offline | Pass | Pass |
| PV10-09 Removing one document | Pass | Pass |
| PV10-10 Return to the app | Pass | Pass |

All ten executable cases passed, seven of them on both devices.

PV10-09 removed only test documents that it had just created, with the owner's explicit approval. No production data was deleted, and both maintenance locks stayed on.

**Three kinds of coverage, not to be mixed:**

| Kind | Covers |
|---|---|
| Simulated | All 22 [contract cases](storage.md#contract-tests), including every error code |
| Real platform (this run) | The ten tests above, for one account. Of the nine error codes only `invalid_argument` and `unavailable` were seen |
| Production validation | Still open: PV-11 to PV-16. E17 and E18 are unchanged. This run says nothing about them |

**Not Tested on the real platform:**

| ID | Scenario | Why |
|---|---|---|
| PV10-G1 | Separation of users | Needs a second account and sharing; belongs with PV-06. Since then [seen with one Free account](beta-acceptance.md#results) (2026-12-29) |
| PV10-G2 | Full store (`quota_exceeded`) | Needs 25,000 documents or 100 MB |
| PV10-G3 | Too many requests (`resource_exhausted`) | Limit undocumented; provoking it could disturb the account |
| PV10-G4 | Withdrawn or changed capabilities (`revoked`, `not_granted`, `capability_disabled`, `capability_removed`, `transform_error`) | Only the platform can cause them |
| PV10-G5 | Unknown error codes | Cannot be caused on purpose |
| PV10-G6 | A list that breaks off between two pages | Needs the connection to drop at that moment |

### Exported status and accepted result

The final reports do not show every accepted result. Both are recorded here. No accepted test needs repeating.

| Test | In the final report | Accepted | Basis |
|---|---|---|---|
| Laptop TR-01 | Comment holds the iPhone's figures by mistake | Pass, with the laptop figures above | Recorded readings |
| Laptop PV10-07 | Pass withdrawn | Pass | The report's log shows the completed test. Listening again for PV10-09 replaced its evidence ([cause](#lost-evidence)) |
| iPhone TR-S | Not Tested; no simulated results kept | Pass | Earlier screenshots, reviewed by ChatGPT |
| iPhone TR-01 | Not Tested; automatic time not confirmed, 0 of 2 page loads complete | Pass | Earlier screenshots, reviewed by ChatGPT |
| iPhone TR-02 | Not Tested; witness not confirmed | Witness only, no result of its own | A laptop test |
| iPhone TR-03, TR-04 | Pass | Pass | The report itself |
| iPhone PV10-01, 02, 06 to 10 | Not Tested | Pass | Earlier screenshots, reviewed by ChatGPT |
| iPhone PV10-03 to 05 | Not Tested | Not run there, on purpose | Passed on the laptop |
| PV10-G1 to G6 | Not Tested | **Not Tested** | [Reasons](#pv-10-results) |

**The two iPhone reports**, as supplied by the product owner: run 1, page `ypivh2`, build `0764b4efaf40`. The browser gave iOS 18.7, Claude 1.261221.51 and WebKit 605.1.15. Exported on 2026-12-24 at 21:13:01 (TD-03) and 21:13:16 UTC (PV-10). The log begins at 19:37:26.998 UTC with the eight readiness checks, all met. The PV-10 log holds nothing else but offline and online events. The earlier raw evidence is missing and has not been reconstructed.

### Confirmed from the stored documents

Read by Claude from the Artifact's database. Pages cannot see these times of writing, so they do not depend on the lease method.

| Subject | Found |
|---|---|
| TR-02 | Ten wrong-clock readings, five in each of two page loads. The device time was 1167.2 to 1167.4 s ahead of the platform's in each one checked (first and last of both loads). The iPhone's witness reading falls between the two loads |
| TR-01, iPhone | Two complete sets of leases from two page loads, 31 s apart |
| TR-03 | Laptop back on the right time after the change. Gaps between readings that fit the sleeps: 44 minutes on the laptop, 14 on the iPhone |
| TR-04 | Neither offline reading left a document. The laptop's late answer was therefore probably a failure, not a lease granted late. Refusing a late *granted* lease rests on simulation |
| PV10-02 (iPhone), 06, 07 | The expected documents of each device |
| PV10-08 | On both devices the document saved offline exists, written once |

Not examined: PV10-01, 03, 04, 05, 09 and 10. The Artifact held 312 small documents (0.3 MB); 93 of them were [archived](#artifact-cleanup-227) before it was deleted on 2026-12-30. The basic, error and offline documents of PV-10 are not among them.

### Offline saves that failed and still arrived

In PV10-08 a save made offline was answered with `unavailable` on both devices, yet the document was there after reconnecting. PV10-08 accepts this, because the contract allows it: **a failed answer means "not confirmed", never "not stored".** What follows for the application: [storage.md](storage.md#unconfirmed-writes).

### Lost evidence

Two separate problems of the test page. Neither is a loss of stored data: the test documents of both devices are still in the Artifact.

**Laptop PV10-07: cause established.** Each start of listening replaces the test's recorded checks. Without them the page takes a pass back by design. PV10-09 needs the same listener.

**iPhone: moment established, cause unknown.** Results, evidence and log are kept only in the browser's `localStorage`.

| | |
|---|---|
| Known | It worked at first: TR-01 passes only with the evidence of two page loads together. Documents show three iPhone page loads: from 14:53:06, from 14:53:37 (last write 15:39) and from 19:37 UTC |
| Established by the reports | The third page load (`ypivh2`) started without the earlier results, evidence and log. So they were gone, or out of reach, between the second load's last use and 19:37 UTC, not during the later tests |
| Excluded | By the code: a new build (there was one); another PV-10 run (TD-03 is not filed by run); the log limit of 800 lines (it shortens only the log). By the reports: "Start over", which would have left its own first line in the log; an older open copy, which would have left older entries, not none |
| Still possible | The app or iOS cleared the storage, or gave the page a new one; the earlier loads ran elsewhere, such as in Safari (the last one ran in the Claude app); the storage could not be read at that moment, which the page treats as empty |
| Misleading | The readiness check for keeping evidence was met on that same page load |

**Weaknesses of the page, whatever the cause:** its check "This browser keeps evidence across a reload" shows only that writing raised no error. Missing evidence looks the same as a test never run. Each open copy writes its whole state over the other's. The platform documents browser storage as something that "may be missing" and is not for "state that must last" (page guide, read 2026-12-24).

**For the application:** [unsaved work](storage.md#unsaved-work) uses the same browser storage, so the same loss could affect it. It does not affect confirmed data, sessions or history, which are on the platform. No loss of application data was observed or tested in Stage C; [later it was](#offline-recovery-failure-on-the-iphone-td-11) (TD-11, R-16).

**For later tests** (PV-11 to PV-16, above all PV-13, and the [private maintenance test](#private-maintenance-test)):

- Evidence goes to platform storage, in an area of its own, or is copied out **before** every reload, force-close or longer break. Never only in the browser.
- Missing evidence is shown as missing, not as Not Tested. A new attempt never replaces an earlier one.
- PV-13 records which of three things brought work back: the platform's own Restore (E11), the app's local copy, or a write that had arrived anyway. It is run after a short and a long break, in the same app, and checks from the other device.

## Cross-device feasibility (Step 1.6.2)

**User-reported manual testing** by the product owner on 2026-12-22 (Mountain Time). Claude did not witness it. Private Artifact "Storage Sync Test Harness", `claude.ai/artifact/QPE9CpdSd29nppqTvMf1fV` ([deleted](#artifact-cleanup-227)), version `1797984116-ea6b`, runtime contract 0.2.111, capabilities `db` and `user`. A Windows laptop with Claude Desktop and a physical iPhone with the Claude app, same account. All 14 manual checks passed within the tested scope, and all nine stages were marked Pass.

| Stage | Observed | Not established |
|---|---|---|
| 1. Same data on both devices | Same workspace; fresh, non-cached reads; cross-device reads in 148 and 144 ms | |
| 2. Offline and confirmation | Offline read returned `unavailable`; offline write stayed pending and was confirmed after reconnection (38.912 s); confirmed independently on the laptop | A limit on how late a write can arrive |
| 3. Resume a session | Laptop answered 3 cards; iPhone loaded the session at card 4 and answered; laptop loaded at card 5; answers and identity kept | |
| 4. Leases | Acquired; second device refused while held; acquired after expiry; a `set` did not end the lease; renewal to 1 s let the other device in early | Lease persistence after `update` was not tested separately |
| 5. Live updates | Foreground notifications both ways, about 193 and 190 ms; cache and pending flags visible | Behaviour after sleep; collection subscriptions |
| 6. Simultaneous writes | A stale whole-document `set` lost updates; independent field updates kept both devices' changes, sequentially and near-simultaneously | Transactional behaviour; safety of same-field conflicts |
| 7. Capacity | 204,797-byte Latin and 204,795-byte non-Latin documents accepted intact; 263,163 bytes refused with `invalid_argument`, previous document intact. 100 documents of about 50 KiB read on both devices (about 4.9 MiB), as confirmed by the owner; logs independently show the first 20 | Full production capacity |
| 8. Interrupted write | App force-closed mid-sequence; version 4 recovered intact on both devices, confirmed by a fresh instance | |
| 9. Rate | 15 of 15 lease-read-write cycles 1 s apart, 23.001 s, about 532 ms an operation, no errors | The maximum rate |

These results establish underlying platform behaviour, not the correctness of production synchronization, which uses its own code and a different layout. What still rests on assumption: [storage.md](storage.md#unverified-platform-dependencies).

## Extended synchronization feasibility (Step 1.6.2)

**User-reported manual testing** by the product owner, on a laptop and a physical iPhone; adjudicated status recorded 2026-12-23. Not witnessed by Claude. Observations, scope limits and reasons: [sync-feasibility.md](sync-feasibility.md#results). They are observations, not platform guarantees.

| Status | Tests |
|---|---|
| Passed | E01, E02, E03, E04, E06, E07, E09, E10, E11, E16, E19, E21, E22, E23, E25, E26 |
| Passed, reduced scope | E14, E17, E24 |
| Partial | E18: all facts kept, but overlap not demonstrated |
| Eliminated as redundant | E08, E12, E13, E15 |
| Closed as unnecessary | E05, E20. E20 is a harness defect, **not a pass** |

## Outbox retry timing (TD-10)

Automated, run by Claude on 2026-12-24 with Node on Windows, with a pre-commit review the same day. **Simulated clocks, timers and platform answers: nothing ran on a platform or a phone, and no device clock was changed.** [Accepted](requirements.md#td-10-acceptance-2026-12-24) by the product owner as an implementation; validation on the real platform is outstanding. Rules: [storage.md](storage.md#device-clock-in-the-outbox).

| Run | Before TD-10 | Now |
|---|---|---|
| `npm test`, existing tests | 313: 299 Pass, 0 Fail, 14 not applicable | The same, no existing test changed |
| [outbox-clock.test.js](../tests/outbox-clock.test.js), new, part of `npm test` | First 22: 6 Pass, **16 Fail** | 27 Pass |
| `npm test` in all | 313: 299 Pass | 340: 326 Pass, 0 Fail, 14 not applicable |
| Stage C harness | 65 of 65 Pass | 66 of 66 Pass |
| Design prototype | Not run | 35: 34 Pass, 1 optional skipped (screenshots) |
| ChatGPT feasibility | Not run | 17 of 17 Pass |
| Synchronization harnesses | Not run | 7 of 7 Pass |
| **All suites** | | **450 Pass, 0 Fail, 14 not applicable, 1 optional skipped** |

- **Reproduced first**, on the unchanged code: one and four unanswered writes, a write after a rate limit, "Retry", and `waitingMs` (-1,196,000 ms instead of 4,000), each with a clock set back 20 minutes.
- **Also found and corrected:** each return to the app repeated rate-limited writes at once, without their delay, and a delay from an earlier attempt could cut a later one short.
- **Found by the review and corrected:** after a rate limit, a clock set forward or a return could still repeat the next attempt early if that attempt had no answer or failed otherwise; and a late success of a write sent before the limit counted as its end. Both have tests that failed first.
- **Random runs:** 60 fixed sequences of clock changes, sleep, returns and late answers are part of `npm test`. 10,000 were run once without a broken rule.
- **Safeguard check:** 25 safeguards were removed or weakened one at a time in a scratch copy; the tests caught all 25.

**Stage C page.** Its test compared the page with the present `src/` and therefore failed after any change there. It now rebuilds the page from the commit it was made from (`e32a858`, from git) and compares every byte, the build id and the [recorded SHA-256](#stage-c-time-reference-and-real-adapter-step-163). The page is unchanged and `build.js` can no longer overwrite it. In a scratch copy, changes to the page, the harness files, the recorded commit and the recorded hash were all noticed. PV-10 covers the outbox of `e32a858`, not this correction. A harness test that failed when started from a path with a lower-case drive letter was corrected too.

**On the platform, 2026-12-24:** saves without an answer were repeated and stored once on both devices, with a clock change made inside the app ([A8](#early-maintenance-validation-step-163)).

**Still Not Tested, each needs its own authorization:**

| Pending on real devices | Why simulation is not enough |
|---|---|
| An unanswered save, then sleep on an iPhone and a laptop, then return: stored once, status correct | How the running clock, timers and return events behave during sleep |
| The same with a changed device clock | As above |
| Many unanswered attempts for the same document | Whether the platform merges, limits or delays them |

## Restore against permanent deletion

Automated, run by Claude on 2026-12-24 with Node on Windows. **Simulated storage and devices: nothing ran on a platform.** [Accepted](requirements.md#acceptance-of-the-permanent-deletion-safeguards-2026-12-24) by the product owner as an implementation. The checks on the real platform are at the end of this section. Rules: [storage.md](storage.md#restore-against-permanent-deletion).

**The defect was reproduced first**, on the unchanged code: R1 to R3 failed, 3 of 3. A marker that arrived after the restoration removed every content document, in R2 the history too, and in R3 a later deletion that could still be restored.

| ID | Scenario | Result |
|---|---|---|
| R1 | A late marker after a restoration, with new edits, answers and unsaved work | Pass |
| R2 | The same, with removal of history requested | Pass |
| R3 | Restored, deleted again, then the old marker arrives | Pass |
| R4 | Every order of the deciding steps on two devices, without and with a fault (555 orders); 300 random histories on three devices with paged reads, compaction and late arrivals | Pass |
| R5 | Stopping at each request of either side, then another device takes over | Pass |
| R6 | A device that was away restores before and after the removal | Pass |
| R7 | Each of the four new steps arrives late, or its reply is lost | Pass |
| R8 | An unseen change before and after the removal begins | Pass |
| R9 | An undecided deck: nothing removed; confirmed again; recovered as a new deck | Pass |
| R10 | Markers stored, or merged by compaction, during a paged read | Pass |
| R11 | Storage that hides a confirmed write | Pass: noticed and reported. It cannot be prevented |

Also covered: unreadable and old-format markers, repeated presses, partial removal, compaction of settled and open cases.

| Run | Before | Now |
|---|---|---|
| `npm test` | 340: 326 Pass, 0 Fail, 14 not applicable | 386: **372 Pass, 0 Fail**, 14 not applicable |
| Other suites | 124 Pass, 0 Fail, 1 optional skipped | 124 Pass, 0 Fail, 1 optional skipped: Stage C harness 66, design prototype 34, ChatGPT feasibility 17, synchronization harnesses 7 |

- **Existing tests changed** where the approved behaviour did, in four files: restoring is asynchronous, a restoration pressed offline is refused instead of queued, two facts are written before anything is removed, and pressing again after a lost reply finishes the deletion.
- **Random runs:** 36,000 further histories, without a violation in the final version. Three earlier ones were traced: the check had counted text as unseen that the deletion had seen in a newer version. The check was corrected, not the code.
- **Safeguard check:** safeguards were removed one at a time in a scratch copy. The first round missed 15 of 42; tests were added or redundant code was removed. The tests now catch all 43.
- **Found by that check and corrected:** when two devices had each deleted the deck, restoring one deletion could report success although the other had a marker.
- **Contract tests:** a 23rd case, confirmed writes are visible to later reads, and a 26th faulty adapter that breaks it.
- The Stage C page and its evidence are unchanged (SHA-256 checked again). Its [harness test](../feasibility/stage-c-harness/logic.test.js) now lists the 23rd contract case as added after the accepted run, which says nothing about it. PV-10 covers the code of `e32a858`, not this change.

**Minimum validation on the real platform: all four passed once on 2026-12-24** ([A6, H1 and H2](#early-maintenance-validation-step-163)). Permanent deletion stays locked:

| Check | Why simulation is not enough |
|---|---|
| About 20 automated rounds in which laptop and iPhone restore and delete the same deck at nearly the same moment: never both, no card missing from a restored deck | Shows whether confirmed writes are visible to later reads under real conditions. **The whole design rests on this** |
| A marker sent in airplane mode that arrives after the deck was restored and studied elsewhere | Whether and when the platform delivers it |
| Force-close after the marker, and again during removal, then reopen on the other device | Real interruption (PV-12) |
| An undecided deck: recover the cards, then delete it for good | The recovery path, end to end |

## Early maintenance validation (Step 1.6.3)

**Real platform**, run by the product owner on 2026-12-24 (02:18 to 02:47 UTC on the 25th) with the [maintenance test harness](../feasibility/maintenance-harness/README.md), on a Windows laptop (Edge) and a physical iPhone (Claude app), one account, made-up data only. Build `9e9357a2ce81`, production source `2d3d867`.

**10 Pass, 1 Fail, 3 Not Tested.** Both maintenance locks stay closed. A pass describes these trials on this build; it guarantees nothing about the platform.

| Test | Result | What was observed |
|---|---|---|
| A1 Locks, guard, isolation | Pass | |
| A2 Two devices study one deck | Pass | 4 saves under way at once on each; all 12 cards counted once; each device's confirmed saves seen by the other |
| A3 Compaction by hand | Pass | 26 documents became 1; same content on both devices |
| A4 Compaction on both devices | Pass | Overlapping removals in rounds 1 and 2, study during compaction in round 3; 20 of 20 answers |
| A5 Delete, restore, delete for good, late card | Pass | |
| A6 Restore against permanent deletion | Pass | 20 rounds, never both; in 17 both requests were stored before either was decided. The undecided deck was recovered |
| A7 Large library | Pass | 10.1 MB, 52 decks, 105 documents: loaded whole on the iPhone in 1.2 s |
| A8 Saves without an answer | Pass | At most 3 attempts, at least 30 s apart, stored once. The clock change was made inside the app |
| H1 Three force-closes | Pass | During compaction, after the marker, during removal: nothing lost, all finished after reopening |
| H2 Late deletion marker | Pass | Sent offline, arrived after the restoration, removed nothing |
| **H3 Offline study, force-close, reopen, Restore declined** | **Fail** | 0 of 5 answers came back ([below](#offline-recovery-failure-on-the-iphone-td-11)) |
| H4 Sleep, H5 real clock change | Not Tested | Not run |
| H6 Offline study, next day, with Restore | Not Tested | Only the laptop's helper had started |

**An earlier run stays recorded as a Fail:** build `0ab538f36f51` failed A4 the same day ([details](../feasibility/maintenance-harness/README.md#run-1)). The retest passed with `visible` met in all rounds and equal fingerprints before and after rounds 1 and 2. This supports a harness fault as the cause of the first failure. It does not prove it, because that build did not record what the iPhone had read.

**Evidence:** 427 records of this build, all marked `platform`, with no number missing; the results above were worked out again from them with the harness's own rules. All 427 were read again from the private Artifact into the [archive](#artifact-cleanup-227) before it was deleted. The earlier local copy (SHA-256 `6e7e0b16b0d71bae6ec10e35991ca77c3adbce8d1882c5341e8a50cc0ce2b897`) was never in the repository and was not found again. "Force-closed", "offline" and "Restore declined" are the person's or the browser's word.

### Offline recovery failure on the iPhone (TD-11)

**Observed; cause unresolved. Not a confirmed defect of the production code.**

| | |
|---|---|
| What happened | The iPhone page recorded 5 answers in Airplane mode and was force-closed. Reopened less than 5 minutes later, it was offered Restore, which was declined as the test requires |
| Lost | All 5 answers. None had reached the platform, and no copy was in the browser's storage when the page looked, before the app code started |
| Also gone | The page's own note in the same storage, written without any production code |
| Pattern | Each page load leaves a mark in browser storage. On the iPhone it was missing at **all 4 reopenings**, 3 of them after the force-closes of H1, which needed no Airplane mode |
| Not noticed by the app | After reopening, the status said that nothing was waiting. The user would not learn of the loss |
| Not affected | Confirmed data |

- **Most consistent with** browser storage that does not outlive a force-close in the Claude app on the iPhone. That fits the [evidence lost in Stage C](#lost-evidence).
- **Not excluded:** the copies were never made. The page kept that number only in the note that disappeared.
- **Not known:** whether Restore would have brought the answers back here (it did in [E11](sync-feasibility.md#results)); whether storage survives a reload without a force-close, a longer break or another browser; how the laptop behaves.
- **A next test** has to record outside the browser how many copies were made and read back, and compare reload, force-close, Restore accepted and Restore declined. It has [interim results](#td-11-interim-results-2026-12-27).

#### TD-11 diagnosis: prepared

**Published privately on 2026-12-27 and run in part: [interim results](#td-11-interim-results-2026-12-27). TD-11 stays unresolved.** The [diagnosis page](../feasibility/td11-harness/README.md) has five tests: reload (L1), force-close online (L2), offline with Restore declined (L3) and accepted (L4), and overnight (L5, which is H6). The README holds what each outcome points to, and the manual plan.

- **Copies are counted outside the browser before the page is left:** on the platform in L1 and L2, as a code the person writes down in L3 to L5.
- **Found by reading the code before the run:** the app sends 4 saves at once. If offline saves wait without an answer, a fifth answer is only in the app's own copy. If that copy is lost, Restore could bring back 4 of 5.

| Automated check (2026-12-24, **simulated platform**) | Result |
|---|---|
| Causes told apart: refused, not made, confirmed too early, lost by reload, by force-close or only offline, new origin, only localStorage, only the copies, not used by the app | Pass |
| Not Tested with a reason, repeats, evidence after the loss of all browser storage, refusal of used Artifacts, no removals, code check ([21 tests](../feasibility/td11-harness/logic.test.js) with the row above) | Pass |
| The built page in Edge, with real localStorage, IndexedDB and reload; a force-close is imitated by emptying the storage ([2 tests](../feasibility/td11-harness/page.test.js)) | Pass |
| Platform boundaries and interface (14 tests); the page of the maintenance run is unchanged | Pass |

Build `1c7b5b47fb67`, production source `2d3d867`, SHA-256 `f96f42307d42e1f69a5511e9baf469aeb9395bd6e4df2937ea80f4477a0ea329`. `npm test` was not repeated as a whole: `src/` and `tests/` are unchanged.

| Publication | |
|---|---|
| Artifact | "TD-11 Offline Recovery Diagnosis", `claude.ai/artifact/2TZTpshzkvaZmekNHcwbvo` ([deleted](#artifact-cleanup-227)), new, visible to the owner only |
| Version and contract | `1798400310-576b`, runtime contract **0.2.113**, capabilities `db` and `user` only. H3 failed on 0.2.111: if TD-11 does not recur, the newer runtime is one possible reason |
| Source | Commit `2570b37`. The served page differs only in its `<title>`; with the committed title put back, the SHA-256 is the one above. Served file: `86dda79b5ae06569b31cc3204cb947c9c7612933fae17ab9326013b5e05fa096` |

#### TD-11 interim results (2026-12-27)

**Real platform, reported by the product owner; L5 is pending.** Build `1c7b5b47fb67`, runtime contract 0.2.113. Claude did not witness the run and has not evaluated its records.

**Since 2026-12-30:** L5 was never completed and is **Not Tested**. The page was [deleted](#artifact-cleanup-227); its 42 evidence records are archived, not evaluated. Another run needs a new test Artifact, with its own approval.

| Test | Where | Result | Answers back |
|---|---|---|---|
| L1 Reload, online | iPhone, Claude app | Pass | 5 of 5 |
| L2 Force-close, online | iPhone, Claude app | **Fail** | 0 of 5 |
| L2, comparison | iPhone, Safari | **Fail** | 0 of 5 |
| L2, comparison | Windows, Claude Desktop | Pass | 5 of 5 |
| L3 Offline, force-close, Restore declined | iPhone, Claude app | **Fail** | 0 of 5 |
| L4 Offline, force-close, Restore accepted | iPhone, Claude app | **Fail** | 4 of 5 |
| L5 Overnight (H6) | iPhone, Claude app | Pending | Code `5554070-653` |

**L2, the page's own marks:** all three (localStorage, sessionStorage, IndexedDB) were there before closing. Those in localStorage and IndexedDB were gone afterwards in both iPhone environments and survived on Windows.

- **Points to** browser storage on this iPhone that does not outlive a force-close. Offline work is not needed for the loss, a reload does not cause it, and it is not limited to the Claude app.
- **Against a fault in the app's copying:** the page's own marks, written without production code, disappeared too.
- **L4 fits the expectation** that Restore brings back only the 4 saves already handed to the platform. The report has to confirm which path each answer took.
- **L5 code:** 5 answers, 5 copies made and kept, 4 handed to the platform, none confirmed, all three marks present, no storage error. It describes the state before closing, not a result.
- **Not established:** why the storage is emptied, whether it always happens, and other iPhones or iOS versions. Single trials on one iPhone. **TD-11 stays open** until the owner accepts a cause; nothing is fixed and maintenance stays locked.

#### TD-11 within online use (2026-12-28)

Read from the code and the evidence above. **No diagnostic test was repeated, and nothing new was observed on a platform.** TD-11 stays open.

| Kind | Finding |
|---|---|
| Defect, confirmed and corrected | The app showed no save status: unconfirmed work looked like saved work |
| Defect, confirmed and corrected | No Retry and no Export on screen |
| Defect, confirmed and corrected | Held work was never sent and never shown; unreadable copies were skipped silently; export mixed held and current work; discard removed all of it (TD-02) |
| Defect, confirmed and corrected | A half-arrived deck promised that the rest would arrive, also when it never could |
| Platform limitation, observed once per case | On one iPhone, browser storage did not outlive a force-close, in the Claude app and in Safari (L2). The copy of unsaved work cannot be relied on there |
| Unresolved | Why the storage is emptied; other devices and versions; L5 (overnight); whether a write still arrives after the app closed; whether the app is ended in the background while saving; whether an Artifact lets the page ask before closing |

**What the app promises now:** it says when work is not confirmed and offers to keep a file. **It does not recover work lost at a close**, and full offline study stays deferred.

### Save status, Retry and Export (Milestone 18)

2026-12-28, Windows 11, headless Microsoft Edge, Node 26. Automated, run by Claude. **Simulated platform, storage, failures and downloads**: nothing was published, no phone was used, no PV item is closed.

| Suite | Result |
|---|---|
| Whole suite, `npm test` | 558 passed, 0 failed, 14 not applicable ([after the QA corrections](#qa-corrections-to-cfd5768)) |
| [save-recovery.test.js](../tests/save-recovery.test.js): levels, lost and late answers, Retry, import twice and after combining, interrupted deck creation, unknown origin, held work, the Claude file adapter | Passed |
| [save-status.test.js](../tests/save-status.test.js): refused, unanswered and full storage, study meanwhile, export, decline, text fallback, recovery, held work, phone and both appearances | Passed |

- One run had one older browser test time out while loading a page; it passed alone and in both runs after. One Generate test failed in the baseline run of `e0c7ad4`, and a second one in a later run, because the simulated reply arrived before the test looked; both now hold the reply.
- **Not covered:** real persistence and timing, a real file on a desktop or iPhone, closing the app, screen readers.

#### QA corrections to cfd5768

2026-12-28, after the independent QA. Same conditions: simulated, nothing published, no phone.

| Finding | Correction | Regression |
|---|---|---|
| "All changes saved" while held work remained | Every level mentions held work, also after "Decide later" | Levels; screen |
| A pending save in a session showed no warning | "Saving… keep app open" at once, in reserved room | Nothing moves at 360×740, 844×390 and 667×375 |
| `keepHeld()` could recover entries the user never saw | It takes the reviewed paths only. The other workspace's id is no longer taken over, which would have let later entries pass as own; held entries without any id are no longer taken as own. Held-work changes now redraw the screen | Also after a reload; screen; listener |
| The manual plan did not interrupt saving online | [R-06](claude-app-validation.md#r-06-online-interruption-with-delayed-saves) with a [test build](../deploy/claude/README.md#test-build) | Package and browser: hold, release, production build refuses the switch |

## Application shell and My Decks (Step 1.6.3)

2026-12-27, Windows 11, headless Microsoft Edge, Node 26. Automated, run by Claude. **Local only:** the memory platform, and the Claude adapter on a simulated platform. Nothing was published, no real platform or phone was used, and no PV item is closed.

| Suite | Result |
|---|---|
| [app.test.js](../tests/app.test.js): the page in a browser, 18 scenarios | 19 of 19 passed |
| All other suites except the prototype: storage, engine, platform, boundaries, and the new [samples](../tests/samples.test.js) and [screen model](../tests/ui-model.test.js) | 375 passed, 0 failed, 14 not applicable |
| [browser.test.js](../tests/browser.test.js): the feasibility prototype | 10 of 10 passed |

Covered: all four sections, landing page signed in and signed out, slow, failed and lost workspaces, appearance, decks and cards by hand, deleting and restoring, changes from another device, limits, keyboard use, and layout at 360, 767, 768, 1023 and 1280 px in both appearances (no sideways scroll, controls of at least 44 px with a name, contrast of the colour tokens).

**Found and corrected:** the workspace did not tell its listeners that a first read had succeeded when nothing was stored, so a new user could have stayed at "loading". One condition in `sync()`; the new tests fail without it.

### Owner's local acceptance test

Reported by the product owner on 2026-12-27 for checkpoint `fa32c20`. User-reported: not witnessed by Claude. Browser, window sizes and screenshots were not stated.

| Checked | Result |
|---|---|
| Appearance | Pass |
| Responsive layout | Pass |
| Deck and card management | Pass |
| Deleting and restoring decks | Pass |
| All three sample decks | Pass |

No usability issues were reported. **Local validation only:** it shows nothing about a real platform, saving, synchronization or a physical phone. It closes no PV item, and TD-11 stays unresolved.

**Not Tested:** a real Artifact (including the viewer's own theme), a physical iPhone and its safe areas, screen readers, a full accessibility audit, browsers other than Edge, and a library of many full decks.

## Study screens (Step 1.6.3)

2026-12-27, Windows 11, headless Microsoft Edge, Node 26. Automated, run by Claude. **Local only:** the memory platform, and the Claude adapter on a simulated platform. Nothing was published, no real platform or phone was used, and no PV item is closed. **Provisionally accepted by the owner** the same day, for checkpoint `7b1d116`. The owner did not report which manual tests were done, and not every one was; nothing is recorded as a manual Pass.

| Suite | Result |
|---|---|
| [study.test.js](../tests/study.test.js): studying in a browser, 9 scenarios | 10 of 10 passed |
| [study-model.test.js](../tests/study-model.test.js): answer options, scope, resuming, results, missed cards | 9 of 9 passed |
| Full `npm test`, with the earlier suites | 437 tests: 423 passed, 0 failed, 14 not applicable |
| One session per mode from `src/index.html` opened as a file, with real mouse clicks, at 360 and 1280 px | All 15 cards answered and finished; no control covered, no sideways scroll, no console error |

Covered: the three modes by pointer and keyboard, ratings and their being final, finishing, ending, pausing, resuming (also after a reload on the simulated platform), study missed again, due cards, changes made elsewhere during a session, sample study signed out with nothing stored, lost access, and layout at 360, 768 and 1280 px in both appearances. Screenshots were looked at by Claude and not kept.

Two earlier app scenarios changed with the features: the Study placeholder is gone, and sample decks now have a Study button.

**Found and corrected while testing:** a "Session paused" message could cover Continue after a quick resume, and the buttons under a card moved up after a rating.

**Not Tested:** a real Artifact, a physical iPhone (touch, safe areas), screen readers, a full accessibility audit, browsers other than Edge, two real devices in one session, and a long session on a large deck. Nothing here shows that answers are saved on the platform; TD-11 is unresolved.

## Generate and study guides (Steps 1.6.4 and 1.6.5)

2026-12-27, Windows 11, headless Microsoft Edge, Node 26. Automated, run by Claude. **Everything the AI wrote was simulated** ([dev/simulated-ai.js](../dev/simulated-ai.js)), and so was storage. Nothing was published, no real Claude reply, Artifact or phone was used, and no PV item is closed.

| Suite | Result |
|---|---|
| [generate.test.js](../tests/generate.test.js): the workflow in a browser, 10 scenarios | 11 of 11 passed |
| [generate-documents.test.js](../tests/generate-documents.test.js): study guides in a browser under a page policy like the documented one, 5 scenarios | 6 of 6 passed |
| [generation](../tests/generation.test.js), [quality](../tests/quality.test.js), [extract](../tests/extract.test.js): requests, replies, hints, files | 20 of 20 passed |
| Full `npm test`, with the earlier suites | 463 passed, 0 failed, 14 skipped of 477 |

**Simulated, so it shows only how our side behaves:** the form and its settings, review, regeneration, the check of meaning, new and existing decks, eight kinds of failure, cancelling, replies that are short or cut off, and the Claude adapter with documented error codes.

**Real, but local:** reading files. PDFs printed by Edge, made-up DOCX and TXT files, and refusal of scanned, locked, damaged, oversized and other files. Also tried once, not in the suite: a DOCX and a PDF made by Word itself, with a table, a text box and tracked changes; a Word file with a password; a 300-page PDF (0.5 seconds on this computer); and a page that may not start workers, where PDFs were still read.

**Found and corrected while testing:** two controls with the same name; card numbers in control names that were out of date after a removal; a "usage limit" that could be reported as an unreadable reply.

**Not Tested here.** Some of it has since [passed by hand](#manual-validation-on-claude).

| What | Why it matters |
|---|---|
| Any real Claude reply: relevance, correctness, plausible wrong answers, honest confidence, obeying the card count | PV-01, PV-02. The quality of the cards is unknown |
| A document that tries to give Claude instructions, with the real Claude | Only our side is tested: it stays quoted data |
| The permission prompt, real usage limits, and generation in a duplicate and on a Free account | T-12, PLT-07 |
| Choosing a file inside a real Artifact, on desktop and in the Claude app on the iPhone; loading the PDF reader there, also in a duplicate; memory and speed on the phone with large files | GEN-04. The documentation says that file fields, own files and workers work (F-17, F-18); not observed |
| Screen readers, a full accessibility audit, browsers other than Edge | PV-07 |

## Claude package (private development build)

2026-12-27, Windows 11, headless Microsoft Edge, Node 26. Automated, run by Claude, on build `a5eaffd90f1a`: 36 files, 2.2 MB. **Local only.** The platform, its storage and every AI answer were stand-ins. Nothing was published, no real Artifact, Claude reply or phone was used, and no PV item is closed.

| Suite | Result |
|---|---|
| [deploy-claude.test.js](../tests/deploy-claude.test.js): content of the package, and the package itself in a browser, 7 scenarios | 10 of 10 passed |
| Full `npm test`, with the earlier suites | 473 passed, 0 failed, 14 skipped of 487 |

| Checked | How | Result |
|---|---|---|
| Content | Compared with `src/`; simulated AI, memory platform and private test refused | Production files unchanged, nothing for development |
| File paths | Served from the package folder only | No missing file |
| Capabilities | Compared with the documentation of contract 0.2.113 (F-19 to F-22); options of each AI request recorded | `sample`, `db`, `user` are enough. The adapter's calls and error codes match the documentation |
| PDF reader | Under a policy and sandbox like the documented ones | Runs in a real worker; without workers it still reads |
| PDF, DOCX, TXT | The three [test files](../deploy/claude/test-files/) of the manual plan | Complete text, then cards from the stand-in |
| No Claude, signed out, no AI, no browser storage | Stand-ins | Each says what is missing; the sample decks work |

**Found and corrected:** on an iPhone the header, study sessions and dialogs would have lain under the top bar of the Claude app (F-21). The new check fails with the old styles.

**Limit found:** in a frame without an origin of its own, a PDF can't be read, and the app says so; DOCX and TXT work. Artifacts have kept browser storage in earlier runs, which suggests that their frame has an origin. Since then the PDF was read on both devices ([V-04](claude-app-validation.md#results)).

**Not tested here:** everything that needs the platform; since then [passed by hand](#manual-validation-on-claude), within limits. Large files on the phone, duplicates and other accounts are in neither.

PDF.js 6.5.438 was the newest version on npm that day, with no advisory listed there.

### Private publication

2026-12-27, 18:59 to 19:00 local time, approved by the owner. Service checks by Claude through the Artifact server. **These checks say what is stored, not that the application works;** for that see [below](#manual-validation-on-claude). No PV item is closed.

| Item | Value |
|---|---|
| Link | `claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn` ([deleted](#artifact-cleanup-227)) |
| Slug | `70848699-06d9-455f-9a24-b63c5328f635`, new |
| Build and commit | `a5eaffd90f1a`, from `350a969` |
| Versions | `1798423157-47dd` (files), `1798423225-5e16` (capabilities declared; live) |

| Check | Result |
|---|---|
| Visibility, before the capabilities were declared and after | Pass: `read: owner`; the link fails for everyone but the owner |
| Files: size and SHA-256 of each, in both versions | Pass: 36 of 36 match the build, none missing or extra |
| Build id in the stored `start.js` | Pass: `a5eaffd90f1a` |
| Capabilities, read back | Pass: exactly `sample`, `db` and `user`, without options; contract 0.2.113 |
| Existing Artifacts | Pass: all 9 have the version and date they had before |

A first call was refused by the owner, because the prompt showed a slug that we had not sent ([observation](../deploy/claude/README.md#the-slug-in-the-approval-prompt)). It created nothing.

### Manual validation on Claude

**V-01 to V-08: Pass**, reported by the owner on 2026-12-28 for build `a5eaffd90f1a`, on a desktop and an iPhone ([results and limits](claude-app-validation.md#results)). User-reported. First use of the application with the real Claude, its storage and a phone.

It shows that generation, upload, saving online, synchronization and resuming worked for one account. **It does not complete production validation:** no PV item is closed, saving under failures was not tested, and TD-11 stays unresolved.

## UX improvements (UI-1 to UI-8)

2026-12-28, Windows 11, headless Microsoft Edge, Node 26. Automated, run by Claude: all improvements but UI-4. **Local only:** the memory platform, a simulated platform and a simulated AI. Nothing was published, no phone was used, and no PV item is closed.

| Suite | Result |
|---|---|
| Full `npm test`, run twice, build `e8096ac2a4fa` (commit `4e0db60`) | 486 passed, 0 failed, 14 skipped of 500 |
| After the QA correction, build `05385de0102d`: study, Generate, Claude package and platform boundary suites only | 41 passed, 0 failed |

| Checked | How |
|---|---|
| UI-1, UI-2 | Empty form after a completed generation; a waiting review is kept; "Clear inputs" asks, and keeps the review |
| UI-3 | Both a Classic and a multiple-choice session with short cards, before and after answering, at 390×750, 360×700, 768×1024, 1280×800, and sideways 844×390 and 667×375: nothing to scroll, nothing drawn over, the bottom buttons and the options don't move. A double tap rates and reveals nothing extra |
| UI-5, UI-6 | One row at 360, 390, 844 and 1280 px; one legend, on My Decks only |
| UI-7, UI-8 | Color, height and initial per rating; each card's rating as text in Edge's accessibility tree; skipped and unrated gray; button order, keys 1–4 and E G H A; stored ratings unchanged in meaning |
| Regressions | Study, Generate, deck pages and the Claude package as before; layout at 360 to 1280 px in both appearances. Screenshots were looked at by Claude and not kept |

**Found and corrected while testing:** a pixel of page scroll from a hidden status element; a double-tap guard that also caught the first tap just after opening. In the tests only: two "Cancel" steps of [generate.test.js](../tests/generate.test.js) raced a 40 ms simulated reply and failed in full runs, also on the unchanged checkpoint `71e8ead`.

**QA correction, the same day.** The progress segments were hidden from screen readers, which only got the totals; each card's rating is now given as text that is not seen. The two "Cancel" tests asserted before the late reply had arrived; they now hold the reply, release it after cancelling and assert once the page has dealt with it. Both failed when the page's guard against late replies was removed for one run.

**Not Tested** by these: a real Artifact, a physical iPhone (touch, safe areas, the Claude app's own bars), screen readers, browsers other than Edge. Long cards, large text settings, a notice above the card or a screen lower than those above can still need scrolling. The [manual tests](claude-app-validation.md#second-round-ux-improvements) are open.

### Private update

2026-12-28, 20:05 UTC, approved by the owner for checkpoint `2604544` and build `05385de0102d`: a new version of the [same Artifact](#private-publication). Service checks by Claude through the Artifact server. **They say what is stored, not that the application works:** nobody has opened the new version yet, and no PV item is closed.

| Item | Value |
|---|---|
| Version | `1798423225-5e16` (before) → `1798488338-2eef` (live) |
| Sent | The 7 files that differ: `start.js`, `ui/app.js`, `ui/generate.js`, `ui/pages.js`, `ui/study-model.js`, `ui/study.js`, `ui/styles.css`. The other 29 were kept, the PDF reader among them |

| Check | Result |
|---|---|
| Before: checkpoint on both sides, rebuilt id, live version, read value `owner`, capabilities | Pass, all as approved |
| Before: the 7 live files against a rebuild of the rollback reference | Pass: identical; the rebuild gave `a5eaffd90f1a` |
| After: size and SHA-256 of every file against the build | Pass: 36 of 36, none missing or extra |
| Build id in the stored `start.js` | Pass: its SHA-256 is that of the built file, which names `05385de0102d` |
| Visibility | Pass: `read: owner`; the link fails for everyone but the owner |
| Capabilities, read back | Pass: exactly `sample`, `db` and `user`, without options; contract 0.2.113 |
| Stored data | 116 documents, 110,124 bytes, before and after. Counts only: no document was read or written |

## Second-round results and refinements (UI-9 to UI-12)

2026-12-28. **Owner-reported, build `05385de0102d`** ([tests](claude-app-validation.md#second-round-ux-improvements)): U-01, U-02, U-03, U-05 and U-06 passed on desktop and iPhone, U-04 on desktop and iPhone upright, and U-07 passed. **U-04 failed on the iPhone held sideways**; what was seen was not recorded, so the new layout follows the owner's [specification](requirements.md#approved-decisions-2026-12-28-second-round-of-manual-tests-and-refinements), not a diagnosis.

Automated, run by Claude on build `6323500e50ed`, headless Microsoft Edge, memory and simulated platform. No phone or tablet was used.

| Checked | Result |
|---|---|
| Study, app, Claude package, Generate (both suites), study model, interface model, platform boundary and hook suites | 98 passed, 0 failed |
| UI-9, UI-10 | Legend order without a title; five segments of 4 px without letters, four rating colors and gray; counts and screen-reader text as before |
| UI-11 | With emulated touch at 844×390, 932×430, 667×375, 568×320 and 844×340, two of them with safe-area insets: one column; answers and ratings each in one row; buttons in one row from 667 px; nothing outside the safe area or under 44 px; nothing to scroll with short cards from 375 px high; long answers in two columns |
| Tablet | With emulated touch at 1180×1000, 1180×820, 1024×1366 and 768×1024 the session takes the width up to 1100 px and the full height; without touch, 1180×1000 keeps the desktop's 820×832 |
| UI-12 | At 1280, 390 and 844 px the button is at the top of a running session; switching keeps the session, the card on screen and the keys; also on the results |
| Rendered layouts | Screenshots of phone landscape, tablet, upright, desktop, My Decks and results were looked at by Claude and not kept |

**Found and corrected while testing:** the Exit button reached past the narrower edge of a phone held sideways.

**Limits:** emulation is not an iPhone or a tablet, and the Claude app's own bars take height that was only approximated. Long cards, long answers, large text or a notice can need scrolling. A tablet used with a trackpad counts as a desktop. The [manual tests](claude-app-validation.md#third-round-refinements) are open.

### Private update of the refinements

2026-12-28, 21:07 UTC, authorized by the owner with the assignment: build `6323500e50ed` from the pushed commit `d2910e4`, a routine update of the [same Artifact](#private-publication). Service checks by Claude through the Artifact server. **They say what is stored, not that the application works:** nobody has opened the new version yet, and no PV item is closed.

| Item | Value |
|---|---|
| Version | `1798488338-2eef` (before) → `1798492056-d837` (live) |
| Sent | The 5 files that differ: `start.js`, `ui/app.js`, `ui/pages.js`, `ui/study.js`, `ui/styles.css`. The other 31 were kept |

| Check | Result |
|---|---|
| Before: pushed checkpoint, rebuilt id, live version, read value `owner`, capabilities, the 5 live files against a rebuild of the previous version | Pass |
| After: size and SHA-256 of every file against the build | Pass: 36 of 36, none missing or extra |
| Visibility and capabilities, read back | Pass: `read: owner`; exactly `sample`, `db` and `user`; contract 0.2.113 |
| Stored data | 184 documents, 153,186 bytes, before and after (116 and 110,124 before the owner's second-round tests). Counts only: no document was read or written |
| Approval | No prompt: the hook accepted the [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact), observed for the first time |

The [rollback reference](../deploy/claude/README.md#rollback-reference) is unchanged, and its version is still in the Artifact's history.

## Third-round results and final refinements (UI-13, UI-14)

2026-12-28. **Owner-reported, build `6323500e50ed`** ([tests](claude-app-validation.md#third-round-refinements)): W-01 and W-03 passed on desktop and iPhone; W-02 passed on desktop and on the iPhone upright and sideways. A tablet was **not tested**.

Automated, run by Claude on build `3ae6bc3e9044`, headless Microsoft Edge, memory and simulated platform: the same suites as [before](#second-round-results-and-refinements-ui-9-to-ui-12), 99 passed, 0 failed.

| Checked | Result |
|---|---|
| UI-13 | A deck with one card of each state: bars New, Learning, Mastered from the left on the deck page and on My Decks; the deck page's counts and the bar's spoken label in the same order |
| UI-14 | With emulated touch at 844×390, 932×430, 667×375, 844×340 and 568×320, some with safe-area insets, with and without a paused session, for a deck that also shows the multiple-choice note: no scrolling, each group in one row, controls at least 44 px, inside the safe area. At 568×240 it scrolls and Start can be reached |
| Rendered layouts | Dialog screenshots sideways and upright, and both mastery pages, were looked at by Claude and not kept |

**Limits:** emulation is not an iPhone, and the height the Claude app leaves was only approximated. A long deck name, large text or a lower screen can still make the dialog scroll. The [manual tests](claude-app-validation.md#fourth-round-final-refinements) are open. [REL-02](requirements.md#release-limitations) is open.

### Private update of the final refinements

2026-12-28, 21:32 UTC, authorized by the owner with the assignment: build `3ae6bc3e9044` from the pushed commit `160b4b0`, a routine update of the [same Artifact](#private-publication). Service checks by Claude through the Artifact server. **They say what is stored, not that the application works:** nobody has opened the new version yet, and no PV item is closed.

| Item | Value |
|---|---|
| Version | `1798492056-d837` (before) → `1798493546-f428` (live) |
| Sent | The 3 files that differ: `start.js`, `ui/pages.js`, `ui/styles.css`. The other 33 were kept |

| Check | Result |
|---|---|
| Before: pushed checkpoint, rebuilt id, live version, read value `owner`, capabilities, the 3 live files against a rebuild of the previous version | Pass |
| After: size and SHA-256 of every file against the build | Pass: 36 of 36, none missing or extra |
| Visibility and capabilities, read back | Pass: `read: owner`; exactly `sample`, `db` and `user`; contract 0.2.113 |
| Stored data | 234 documents, 182,959 bytes, before and after. Counts only: no document was read or written |
| Approval | No prompt: a [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) accepted by the hook |

The [rollback reference](../deploy/claude/README.md#rollback-reference) is unchanged, and its version is still in the Artifact's history.

## Final validation of the refinements

2026-12-28. **Owner-reported, build `3ae6bc3e9044`** ([tests](claude-app-validation.md#fourth-round-final-refinements)): X-01 passed on desktop and iPhone; X-02 passed with the iPhone sideways, with and without a paused session, and upright. User-reported, not witnessed by Claude. The owner [accepted the milestone](requirements.md#ux-refinements-and-study-experience-closed-2026-12-28) within the tested online scope. No PV item is closed, a tablet is not tested, and REL-02 is open.

## Progress dashboard (Step 1.6.6)

2026-12-28. PRG-02 and PRG-05 to PRG-07. **Simulated storage and fixed dates; nothing here ran on Claude or a phone.**

| Check | Result |
|---|---|
| Figures from made-up data with known results ([progress.test.js](../tests/progress.test.js), 12 tests): empty data, weighted recall, the ends of 7, 30 and 90 days, weeks, mastery and due, sample decks, deleted, restored and permanently deleted decks, unreadable progress, two devices, 205 sessions of one deck, compaction, order | Pass |
| The page in Edge ([progress-app.test.js](../tests/progress-app.test.js), 7 cases): empty, visitor and unreachable states, the filter, synchronization, history, charts by keyboard and pointer, widths 360 to 1280 px and 844 px sideways | Pass |
| `npm test` | 529 tests: 515 passed, 14 skipped, 0 failed |
| Screenshots at those widths, light and dark | Looked at by Claude; two layout faults found and corrected |

**Found by independent QA and corrected the same day:** with decks but no assessment, the page showed only its empty state, without the mastery and due counts and without the warnings about unreadable data. Related: an empty or unreadable deck could be counted as zero. Both are covered by 5 new cases in [progress.test.js](../tests/progress.test.js) and 3 in [progress-app.test.js](../tests/progress-app.test.js) (17 and 10 now). `npm test` afterwards: 537 tests, 523 passed, 14 skipped, 0 failed.

**Limits**

- A session dated after today (a wrong device date, or travel) counts in no period and is not listed until that date. PRG-08 is not built.
- Study history follows the range, so sessions older than 90 days are kept but shown on no screen. The owner [accepted this limit](requirements.md#approved-decisions-2026-12-28-milestone-17-closed) for the public beta (2026-12-28).
- Not checked: screen readers, a touch screen, Safari, the real platform, a very large history on a phone.

### Private update with the Progress dashboard

2026-12-28, 22:11 UTC, authorized with the assignment: build `4cd18b6ac1ef` from the pushed commit `1ace86c`, a routine update of the [same Artifact](#private-publication). Service checks by Claude through the Artifact server. **They say what is stored, not that the application works:** nobody has opened the new version yet, and no PV item is closed.

| Item | Value |
|---|---|
| Version | `1798493546-f428` (before) → `1798495903-e589` (live) |
| Sent | The 8 files that differ: `index.html`, `start.js`, `core/resolve.js`, `ui/app.js`, `ui/pages.js`, `ui/styles.css` and the new `ui/progress.js` and `ui/progress-model.js`. The other 30 were kept |

| Check | Result |
|---|---|
| Before: pushed checkpoint, live version, read value `owner`, capabilities, live files against the build | Pass: only those 8 differed or were new, none to remove |
| After: SHA-256 of the files against the build | Pass: 38 of 38, none missing or extra |
| Visibility and capabilities, read back | Pass: `read: owner`; exactly `sample`, `db` and `user`; contract 0.2.113 |
| Stored data | 236 documents, 184,040 bytes, before and after. Counts only: no document was read or written |
| Approval | No prompt: a [routine update](../deploy/claude/README.md#a-new-version-of-the-artifact) |

The [rollback reference](../deploy/claude/README.md#rollback-reference), build `3ae6bc3e9044`, is unchanged, and its version is in the Artifact's history.

### Private update after the QA correction

2026-12-28, 22:17 UTC, authorized by the owner: build `0b0a0c560470` from the pushed commit `65aa13d`, a routine update of the [same Artifact](#private-publication). Service checks by Claude; **nobody has opened this version yet**.

| Item | Value |
|---|---|
| Version | `1798495903-e589` (before) → `1798496267-dd0c` (live) |
| Sent | `start.js`, `ui/progress.js`, `ui/progress-model.js`. The other 35 were kept |
| Before | Live version, read value `owner`, live files against the build: only those 3 differed |
| After | SHA-256 of all 38 files against the build: Pass. `read: owner`; exactly `sample`, `db` and `user`; contract 0.2.113 |
| Stored data | 236 documents, 184,040 bytes, before and after (counts only) |

The [rollback reference](../deploy/claude/README.md#rollback-reference) is unchanged.

## Card order and mastery explanations (STU-07, UI-15)

2026-12-28. **Owner-reported:** the Progress checks P-01 to P-06 [passed](claude-app-validation.md#fifth-round-progress-dashboard) on a desktop and an iPhone, build `0b0a0c560470`, before these changes. **The rows below are automated, with simulated storage; nothing here ran on Claude or a phone.**

| Check | Result |
|---|---|
| STU-07, without a browser ([study-model.test.js](../tests/study-model.test.js)): every possible draw for 1 to 4 cards gives each order exactly once; in all three modes a session keeps card and answer order when resumed by a second and a third device | Pass |
| STU-07 in Edge ([study.test.js](../tests/study.test.js)): all modes, Due today and Study missed again take a shuffled order; resuming does not reshuffle | Pass |
| UI-15 in Edge ([legend.test.js](../tests/legend.test.js)): all three legends; descriptions in the accessibility tree; hover, click, Tab, Enter, Escape, emulated taps at 390, 360 and 844 px; 44 px controls; each text is its own item's where the legend wraps; nothing moves | Pass |
| Regression: every test file except the unaffected [progress.test.js](../tests/progress.test.js) | 529 tests: 515 passed, 14 skipped, 0 failed. One earlier run failed once in the generation test, which these changes don't touch, on a message shown only briefly; it then passed three times alone and in the final run |
| Screenshots of the explanations, phone widths and desktop, both appearances | Looked at by Claude |

**Owner-reported afterwards:** S-01 to S-05 [passed](claude-app-validation.md#sixth-round-card-order-and-mastery-explanations), all 8 applicable checks, build `21aba68bab0d`, online.

The learning rules, stored data format and storage code are unchanged: the study screens choose the order, which a session already stored. Not checked: screen readers, a real touch screen, Safari.

### Private update with card order and explanations

2026-12-29, 00:06 UTC, authorized by the owner: build `21aba68bab0d` from the pushed commit `79a903a`, a routine update of the [same Artifact](#private-publication). Service checks by Claude; **nobody has opened this version yet**.

| Item | Value |
|---|---|
| Version | `1798496267-dd0c` (before) → `1798502805-7f13` (live) |
| Sent | `start.js`, `ui/app.js`, `ui/pages.js`, `ui/progress.js`, `ui/study-model.js`, `ui/study.js`, `ui/styles.css`. The other 31 were kept |
| Before | Live version, read value `owner`, live files against the build: only those 7 differed |
| After | SHA-256 of all 38 files against the build: Pass. `read: owner`; exactly `sample`, `db` and `user`; contract 0.2.113 |
| Stored data | 337 documents, 255,507 bytes, before and after (counts only) |

The [rollback reference](../deploy/claude/README.md#rollback-reference) is unchanged.

### Private update with save status, and the test Artifact

2026-12-29, 03:58 to 04:00 UTC, authorized by the owner ([decision](requirements.md#approved-decisions-2026-12-28-compaction-validation-and-publication)), both from the pushed commit `a941a51`. Service checks by Claude; **nobody has opened either version yet**.

| Item | Private Artifact | Test Artifact (new) |
|---|---|---|
| Link | `claude.ai/artifact/EtrxsEyiDgGFG8WDGpR9Vn` ([deleted](#artifact-cleanup-227)) | `claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW` ([deleted](#artifact-cleanup-227)) |
| Build | `ab18ec7654b4` | `dd69c67cc2f7` (TEST) |
| Version | `1798502805-7f13` → `1798516706-74bd` (capability only) → `1798516717-d998` (live) | `1798516802-2403` (live) |
| Sent | 12 changed or new files; the other 28 were kept | All 41 files |
| SHA-256 of every file against the build | Pass, 40 files | Pass, 41 files |
| Capabilities | `sample`, `db`, `user`, `downloads` | The same |
| Read value | `owner` | `owner` |
| Contract | 0.2.113 | 0.2.113, set to match (it was given 0.2.114 when first declared) |
| Stored data (counts only) | 461 documents, 337,524 bytes, before and after | None |

`storage/maintenance.js` is the same in both as before: compaction and permanent deletion are locked. The [rollback reference](../deploy/claude/README.md#rollback-reference) is unchanged.

### Save status checks on the platform (Milestone 18)

2026-12-29, **owner-reported**: all [14 checks](claude-app-validation.md#seventh-round-results) Pass. R-01 to R-05 on build `ab18ec7654b4`, R-06 A and B on the test build `dd69c67cc2f7`, each on a desktop and an iPhone.

**Accepted scope:** the owner's account, these two devices, made-up data, short interruptions on one day. The save status, Retry, export as a file and as text, adding it back without duplicates, and normal saving behaved as expected.

**Limitations:**

- **TD-11's cause is unresolved.** All unconfirmed ratings came back in these runs (R-05: 2 of 2; R-06 A: 3 of 3), where the [earlier run](#td-11-interim-results-2026-12-27) with saves held back had 0 of 5. A loss that does not repeat is not a fix.
- **No guaranteed persistent offline recovery.** Unconfirmed work may still be lost when the app closes, and the app goes on saying so.
- A save held in the test build never reaches the platform, so a save arriving late was not tested.
- Simulated only: refused or full storage, lost access, a read-only workspace, unsent work of unknown origin.
- Not tested: a long break, a clock change, a tablet, screen readers, other accounts or browsers.

No PV item is closed by this; PV-05, PV-13 and PV-15 gain evidence within this scope.

## Maintenance locks per platform (TD-08)

2026-12-29, run by Claude on Windows. **Simulated; no platform was used, nothing was published or unlocked, and no PV item is closed.** The [lock](storage.md#activation-q-49) moved from one setting for all platforms into each platform's adapter.

| Check | Result |
|---|---|
| Whole suite | 583 tests: 569 passed, 0 failed, 14 not applicable |
| [maintenance-locks.test.js](../tests/maintenance-locks.test.js), new | 10 passed. Every combination of approval and switch; platforms side by side; missing, unknown and malformed approvals; approvals passed in by the application; automatic upkeep; disposable storage |
| [Package check](../tests/deploy-claude.test.js) | 13 ways to open the lock are refused by the production build and the test build, and one more in the test build's own file |
| Harness logic tests | 134 of 134 passed; all three recorded pages still match their sources |

The harness tests in Node get the Claude lock under its old name ([lock.js](../feasibility/lock.js)), because the recorded pages must not change. Their builders look for the old lock, so no new page can be built from this source or later. The package check reads text: it catches mistakes and unapproved changes, not deliberate disguise. Both [published builds](#private-update-with-save-status-and-the-test-artifact) still hold the earlier lock, also closed.

## Stage 6 test build

2026-12-29, assignment 19.2, corrected after independent QA the same day ([findings](#corrections-after-qa)). **Accepted by the owner, and [run once on the platform](#stage-6-run-1-on-the-platform). Nothing unlocked, no PV item closed.** It runs [stage 6](#private-maintenance-test) on the application itself ([package](../deploy/claude/README.md#stage-6-build), [manual sequence](claude-app-validation.md#eighth-round-automatic-compaction-stage-6)).

**How it works.** The app's files are unchanged. [Test files](../deploy/claude/test-build/) beside them give the app a disposable [test area](storage.md#activation-q-49) instead of the user's storage.

| Part | What it does |
|---|---|
| Areas | `private-test/s6-<run>` for the app, `…-originals` with an untouched copy of every document the app wrote, `…-evidence` for what happened, `s6-runs` for the list of runs. A new run never touches an earlier one |
| Isolation | Every path outside `private-test/s6-` is refused before the platform is asked. If the area cannot be opened, the app gets no storage at all. Copies of unsaved work have their own scope. AI is not passed on |
| Switches | `compaction` and `automatic`, off except while a step needs them. `purge` is fixed at `false` |
| Workload | The app's own workspace and scheduler, with fixed answers and dates: 5 decks, 3 modes, edits, notes, a deleted and a restored deck, and a session that stays open; about 150 documents at first and 228 answers at the end |
| Compaction | Started by the app itself, with its real threshold (20 documents) and wait (30 to 90 s). The test only tells the app that it came back to the foreground |
| Comparison | What is stored against (1) the originals, fact by fact and as a user sees it, (2) the same work done in memory, (3) the open app, (4) the other device. Covers decks, cards, schedules, mastery, history, analytics and open sessions |
| Force-close | Compaction stops after exactly 3 removals until the app is closed. After reopening, the test compares at once, then lets the next automatic run finish |
| Overlap | Each device stops before its first removal and goes on only after it read the other's note. That both compacted at once is shown by this order, not by clocks |
| Save status | Looked at four times a second against the writes that have no answer yet. Each page stores its figures with every comparison and result, right before the force-close, and at once when something is wrongly called saved. The report counts all pages, closed ones too |
| Enough to judge it | In each of the nine steps that save: at least 5 looks while saving, during at least 5 different saves, and 5 looks when all was saved. Less is Not Tested |
| Stop | A lost or changed fact stops both devices for good, and all data stays. Before each removal, checkpoint and save the app's storage reads the shared mark; without an answer nothing is removed or written |
| Verdict | Made from the stored evidence. A failed comparison, devices that differ, or a false "saved" on any page is a Fail, with or without the mark and also if the tester ended the run |

A document is removed only when its copy is in the originals. This makes removals slower than in the released app.

### Stage 6 build in the test Artifact

2026-12-29, 22:18 UTC, authorized by the owner for this build and this Artifact only. Service checks by Claude, before anybody had opened this version.

| Item | Before | After |
|---|---|---|
| Link | `claude.ai/artifact/YMJTcy9YQbNerud9fu4GgW` ([deleted](#artifact-cleanup-227)) | The same |
| Build | `dd69c67cc2f7` | `28b5a5c60cf9`, from the pushed commit `2d63b89` |
| Version | `1798516802-2403` | `1798582712-7479` (live) |
| Files | 41 | 45: 5 changed, 5 new, `test/hold.js` removed, the other 35 kept |
| SHA-256 of every file against the build | Not repeated: [checked when it was made](#private-update-with-save-status-and-the-test-artifact) | Pass, 45 files |
| Capabilities, contract | `sample`, `db`, `user`, `downloads`; 0.2.113 | The same |
| Read value | `owner` | `owner` |
| Stored data (counts only) | 27 documents, 16,851 bytes | The same |

The package was equal to a fresh build of the commit, with both maintenance locks closed. The main Artifact was not touched: still version `1798516717-d998`, the [rollback reference](../deploy/claude/README.md#rollback-reference) `ab18ec7654b4`.

### Stage 6, run 1 on the platform

2026-12-29, 22:21 to 22:47 UTC, build `28b5a5c60cf9`, made-up data, a Windows desktop and a physical iPhone, online. Run and reported by the owner; Claude read the stored evidence and [made the report again](evidence/stage-6-run-1.md), with the same result.

**Verdict of the test: Incomplete.** 14 steps: 12 Pass, **2 Not Tested**, 0 Fail. The owner [accepted the compaction evidence](requirements.md#approved-decisions-2026-12-29-milestone-19-closed) within the tested scope, without a full repeat. This does not turn the verdict or the two steps into a Pass.

| What | Result |
|---|---|
| First automatic compaction | 154 → 44 documents |
| Learning facts | All 23 comparisons equal. At the end 228 answers, 30 ratings and 258 schedule entries, the same on both devices and in the untouched originals |
| Both devices compacting at once | Pass. Both had verified checkpoints and had removed nothing yet; 57 documents replaced by both; 100 → 45 |
| One device studying while the other compacts | In both directions, no fact lost, both devices the same |
| Closing during compaction | After 3 removals on each device. Nothing lost on reopening, and the next automatic run finished: 70 → 44 on the desktop, 97 → 57 on the iPhone |
| Permanent deletion | Locked throughout |
| Save status | Never seen to say "saved" wrongly. **Not judged in two steps** (below) |

**Not Tested, both on the desktop, both for the save status only.** The data comparisons of these steps held.

| Step | Seen while saving | During saves | Seen when all was saved | Needed |
|---|---|---|---|---|
| Both devices compact at once | 21 | 18 | 2 | 5 of each |
| Studying while the first device compacts | 0 | 0 | 454 | 5 of each |

Likely reason, inferred from the counts: the desktop page was mostly not in view from about 22:28 to 22:34. The test looks four times a second, but from 22:28 to 22:31 it looked only 39 times in 221 seconds, with nothing on screen each time, and then 13 times in 138 seconds. So what the desktop shows about saving during these two moments is unknown.

**Limits**

- One session of 25 minutes, one account, two devices, online, about 350 documents in all. Not covered: several days of use, offline work, a very large library (PV-11), a full store, permanent deletion.
- The test build, not a release build: removals are slower, because each is checked first, and AI is off.
- The desktop page was closed, not its process ended by force. The iPhone app was force-closed.

### Results (simulated)

| Check | Result |
|---|---|
| Whole suite | 615 tests: 601 passed, 0 failed, 14 not applicable |
| [stage6.test.js](../tests/stage6.test.js), new | 30 passed (20 before the QA corrections), three further repeats too. Whole runs on two devices; six planted losses and changes, all stopped; no test area; a page closed at many points; the four findings below. With each correction undone, a test failed (seven variants) |
| [stage6-app.test.js](../tests/stage6-app.test.js), new | Passed. The package in Edge under the documented policy, both devices, both force-closes, the report. With saves of the [measured length](sync-feasibility.md) (575 ms, scaled), the fewest in a step were 35 looks during 13 saves |
| [Package check](../tests/deploy-claude.test.js) | All three builds keep the lock closed. The production build refuses every test file, maintenance switches and test areas; no test build may ask for permanent deletion |
| Harness logic tests | 134 of 134 passed |

### Corrections after QA

| Finding | Correction |
|---|---|
| 1. What a page saw of the save status was lost at the force-close | Stored before the sheet asks for it, and counted in the step and the verdict. Without that note the step is Not Tested |
| 2. A Pass was possible without having seen the status during a save. **This had happened:** the simulated runs of 19.2 passed with none | The minimum above, for each step |
| 3. A stop by the other device was noticed only between steps and while waiting | The mark is read before each removal, checkpoint and save |
| 4. A failed comparison without the stop mark could end in a Pass; after reopening it was even taken as passed | The mark is stored first, then the comparison. Either alone is a Fail, and stops the run when it is opened again |

Found with them: a page closed after the finishing compaction, but before its result, made that step a wrong Fail. It now goes by the stored comparisons.

### Limits of the stage 6 build

- **A stop does not call back what is under way.** A request sent before the mark was stored, or between reading it and sending, can still complete: on each device at most one removal or checkpoint, and up to four saves. No fact is lost by it: a removed document has its copy in the originals.
- If the page is closed at another moment than asked for, what it saw since its last note is unknown. A false "saved" is stored at once, but that note can be cut off too.
- 20 to 30 minutes on the platform was calculated from earlier save times. Run 1 took 25.
- The report cannot tell a force-close from another way of closing: the tester has to say so.
- Not covered: several days of use, offline work, a very large library (PV-11), documents about deletion in numbers that would be compacted, permanent deletion.

**Found on the way, not changed:** decks last studied on the same day appear in the order in which they were read, so their order can differ between devices and after compaction. No fact changes; the comparison ignores this order.

## Release candidate: UI-4 and activation rehearsal

2026-12-29, run by Claude on Windows, headless Microsoft Edge. **Simulated: nothing was published or unlocked, and no PV item is closed.**

| Check | Result |
|---|---|
| Whole suite, in four groups side by side | 617 tests: 603 passed, 0 failed, 14 not applicable |
| UI-4 in the package | No development title, notice or footer. The notice for storage that keeps nothing stays, and so does the save status. The package check refuses a development flag |
| Sample decks (Q-55) | All 45 cards read again for correctness. Two changed: the smallest planet gave way to Saturn's rings, because two cards had the answer Mercury, which Reverse cannot tell apart; "right after" lunes. Tested: no answer twice in a deck |
| Activation rehearsal, since the activation [activation.test.js](../tests/activation.test.js) | Passed. The package with compaction switched on in a temporary copy only: 102 → 8 documents by itself; decks, schedules, history and the open session the same; the deleted deck restorable; permanent deletion locked. The package as built compacts nothing, and [build.js](../deploy/claude/build.js) refuses the change |
| Going back | The storage code of the [rollback build](../deploy/claude/README.md#rollback-reference) read those 8 documents with the same result and went on studying. Run once, by a script that is not kept |
| A save refused as documented for outside visitors | "Saving failed", never "saved" (same script) |
| PDF.js 6.5.438 | The newest version on npm; `npm audit` lists nothing. Later than the fix for [CVE-2026-16633](https://osv.dev/vulnerability/CVE-2026-16633) (6.2.108) |

**Read on the same day:**

- Contract 0.2.114 (S5): a signed-in visitor from outside the owner's organization can read shared data but never save. Whether such a visitor gets an id, and so whether the app shows the visitor page, is not clearly stated. The prototype showed no personal storage there; to be seen on the link.
- [S6](https://support.claude.com/en/articles/18944521-use-explore-to-find-and-make-your-own-artifacts): the button on an Artifact's page is "Duplicate", and "Saved data is copied only from your organization's artifacts". So a stranger's copy should start empty. The visitor texts now name the button. Whether it exists in the phone apps, and whether copies are updated, is not stated.
- The Artifacts run contract 0.2.113.

### Activation of automatic compaction

2026-12-29, after the owner's [approval](requirements.md#approved-decisions-2026-12-29-public-beta-release). **Automated and simulated;** the platform follows in the [checks](beta-acceptance.md#checks).

| Check | Result |
|---|---|
| Whole suite, in four groups side by side | 618 tests: 604 passed, 0 failed, 14 not applicable |
| [activation.test.js](../tests/activation.test.js) | Passed: the package itself, unchanged, 102 → 8 documents, nothing lost, the deleted deck restorable |
| Locks | Claude: compaction open, permanent deletion refused even when switched on. The production and both test builds refuse every other lock or switch. Tests that had expected compaction to be refused were changed on purpose |
| Harness logic tests | 134 of 134 passed, with the closed lock of their time ([lock.js](../feasibility/lock.js)) |

### The beta Artifact

2026-12-30 UTC, with the owner's [approval](requirements.md#approved-decisions-2026-12-29-public-beta-release): build `42fc459039bc` in a [new Artifact](https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz). Checked by Claude: visible to the owner only; all 40 files have the SHA-256 of the build; the four capabilities; database empty (0 documents). The older private Artifact is still at version `1798516717-d998`. Not opened by Claude: how it runs is for the [checks](beta-acceptance.md#checks).

**Public since 2026-12-29** (local date): shared by the owner, then version `1798588852-ab8d`. All five [release checks](beta-acceptance.md#results) passed, owner-reported.

**Updated 2026-12-30 UTC** for DEF-04, with the owner's [approval](requirements.md#milestone-20-reopened-for-def-04-2026-12-29): build `7cfc8510d390` from commit `6e7b6fe`, version `1798598875-a8a3`. Two files changed, `ui/styles.css` and `start.js` (the build id). Checked by Claude: all 40 live files have the SHA-256 of the build; same link, still public, the same four capabilities and contract; database the same size before and after (5 documents, 21,734 bytes). The maintenance settings are in files that did not change. The older private Artifact is still at version `1798516717-d998`. The release checks were made on the earlier build and not repeated.

**Updated 2026-12-30, 23:11 UTC,** with deck import and export, and the owner's approval: build `f1eec91bb066` from commit `87d85f4`, version `1798672273-a044`. Compared by Claude before and after:

| | Before | After |
|---|---|---|
| Version | `1798598875-a8a3` | `1798672273-a044` |
| Files | 40 | 46: 6 new, 16 changed, none removed; all with the SHA-256 of the build |
| Stored documents | 12 (26,761 bytes) | 12 (26,761 bytes): content, versions and times identical |
| Sharing, capabilities, contract, database rules | Public; the four; 0.2.113; defaults | The same |
| Locks in the package | Compaction open, permanent deletion closed | The same |

The other four Artifacts kept their versions and stayed private. Not opened by Claude. **Final live check by the owner the same day: Pass,** all five checks confirmed on this build and version, no open concerns. The [release checks](beta-acceptance.md#results) of the first build were not repeated.

**Updated 2026-12-31, 02:48 UTC,** licensing only (22.8.1), with the owner's approval: build `fba60c8aa7b9` from commit `2e87e98`, version `1798685339-f5bf`. Compared by Claude before and after:

| | Before | After |
|---|---|---|
| Version | `1798672273-a044` | `1798685339-f5bf` |
| Files | 46 | 47: the [notices for the code inside PDF.js](#third-party-code-in-pdfjs) new, `start.js` changed (only the build id), none removed; all with the SHA-256 of the build |
| Stored documents, count only | 14 (28,493 bytes) | 14 (28,493 bytes) |
| Sharing, capabilities, contract | Public; the four; 0.2.113 | The same |

No stored content was read. The two Artifacts of other projects kept their versions. Not opened by Claude. **Live check by the owner: Pass,** on this build and version; 22.8.1 is closed. Application tests were not repeated, because no application code changed.

### Existing duplicate after the update

2026-12-30, **owner-reported** with screenshots, which the owner holds; Claude has not seen them. The Free account's [duplicate from check 5](beta-acceptance.md#results), made before the DEF-04 update, was opened again after it. Nothing was published or changed for this.

| Check | Result |
|---|---|
| Build in the public beta | `7cfc8510d390` |
| Build in the existing duplicate | `42fc459039bc`: **it did not receive the update** |
| Deck in the duplicate | Still there: "tide-clock", 10 cards, 5 due, 0 mastered |
| Progress in the duplicate | Still there: 1 session, 10 cards reviewed, 50% recall |

**Holds for this one duplicate, this Free account and this one update only.** Not shown: paid accounts, copies inside an organization, later updates, or whether an update offers itself some other way. The data stayed in a copy that was *not* updated, so this says nothing about data in a copy that is.

### Legacy export from an existing copy

**Pass within the tested scope**, recorded by the owner on 2026-12-30. The question: can an ordinary Free user get decks out of a copy that has no export, without developer tools?

The owner sent one message in a claude.ai chat, signed in as the Free account that owns the [duplicate](#existing-duplicate-after-the-update). Claude there read the saved documents and offered a file (8,347 bytes, SHA-256 `f0e2c7babf6df2c8…`). Reading the copy is **owner-reported**; the file was checked by Claude Code in a simulated workspace, with the application's own storage code. Made-up content. The file is not in the repository.

| Check | Result |
|---|---|
| Documents | 1 control, 1 content, 1 progress, as reported |
| Figures | "tide-clock", 10 cards, 5 due on 2026-12-30, 0 mastered, 1 session, 10 reviewed, 50% recall: as on the screen of the copy |
| Card texts | All 10 match the original deck (**owner-confirmed**) |
| Wrong answers | Three on every card, all usable |
| Schedule and events | 10 answers and 5 ratings, each linked to its card, session and record; every due date follows from the rules |
| Completeness | The app had compacted 23 progress documents into one; its facts encode to exactly the same text again. The unused record numbers match a replay of such a session |
| Loading beside another deck, twice, then studying on | Nothing doubled, nothing lost |
| The database's version numbers and times, missing in the file | Not needed: the app never reads them |
| Personal data | No address or account id, only the random workspace id |

**Limits:**

- One small deck, one Free account, one reading. Not tested: several pages of documents, larger or uncompacted libraries, other accounts. **There is no import yet:** loading was simulated.
- **Damage can go unnoticed.** With one value changed at a time, the checks noticed 478 of 554 changes in progress, but 27 of 117 in card content. In a simulated deck that was never compacted, 17 of 23 losses of a single document went unnoticed, 5 of them answers. So a user has to compare.
- [S7](https://academy.claude.com/tutorials/build-custom-artifacts-with-claude) says that Claude can be asked about saved entries in a chat, but also, like [S3](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them), that saving needs a paid plan (R-12). The route may stop working.

### Design probes for import and export

2026-12-30, by Claude, for the [design of DCK-04](import-export.md). Simulated storage, made-up data, scripts that are not kept. **They test ideas, not the feature,** which is not built.

| Probe | Result |
|---|---|
| Adding a file's facts under the same deck id | 8 orders of repeated, separate and later exports all end like the source. Study on both sides in one session: a card answered twice counts once |
| Older file after newer edits; edits on both sides | Nothing undone; a conflict with both versions |
| Hidden import stopped after each write, for a new and an existing deck | Nothing visible; the same file completes it every time |
| Export while another device saves | One read lacked a card; reading until two reads agree was complete |
| Rollback to the present build with an import that is not settled | Other decks unchanged, the imported one not shown, complete in the newer build. Studied, then deleted in the old build: `deletion_conflict` with all cards |
| [Settling](import-export.md#settling) stopped at each of 7 points; a part arriving late | Always identical; settled decks also show in the present build |
| Reading the ordinary documents before the import area | **A deck was missed:** the import area has to be read first |
| An edited file under the same export id | **Overwrote a document:** paths have to come from the content |
| A file of 464 bytes with hostile packed data | Expanded to about a million values: unpacking needs a limit |

### File format and check (DCK-04, step 1)

2026-12-30, automated, [transfer.test.js](../tests/transfer.test.js) and [transfer-changes.test.js](../tests/transfer-changes.test.js), made-up data. The checksum, lost saves and frozen rules were added the same day. **It tests the file only:** no storage, screen, browser or platform is involved, and the app does not use it yet. Of the [acceptance criteria](import-export.md#acceptance-criteria) it covers IE-13 and the file part of IE-06; for IE-05 only the figures of the preview.

| Check | Result |
|---|---|
| [Sample files](../tests/fixtures/transfer/) of an export and of an older copy | The same four decks. In an empty simulated workspace: the same cards, conflict, notes, schedule, history, open session and pending rating |
| 40 random histories of three devices | Exported and read back exactly, or refused because the deletion is undecided |
| Checksum | Equal to that of Node for texts of every length around a block, and to the definition; the same for the same content in any layout. Missing, malformed and wrong ones are refused |
| One value changed, removed or of another type, everywhere in the export (over 4,000 files), and single characters of its text | **Every one refused** |
| The same with a new checksum, and in the older copy | Never an error. More than 90% refused; the rest is card text and other values that [can't be known](import-export.md#check), or is reported |
| Saves lost at random from 40 real histories, 200 cases | Accepted, accepted with `gaps`, or `incomplete`; **never taken for damage** |
| Saves that fail in a simulated workspace: a card edit, an earlier answer, a new card, the answer of a rating | Reported or `incomplete`, as [described](import-export.md#check). References that no lost save explains: refused as `invalid` |
| Frozen scheduling rules | Equal to the scheduler in 20,000 steps, every step with every outcome. An app with other intervals still reads both samples, and decks with results of both kinds |
| Hostile files: about 50 named cases | Refused with a reason |
| Files that expand, refer to themselves or are nested millions deep | Refused in time. **Found on the way:** 4 MB of nested lists blocked the check for 6 s; it now looks at the depth first |
| Size, measured in Node on a desktop | 9.3 MB with 72,000 answers: 3 s, about 150 MB of memory. 12.4 MB: refused at the unpacking limit. **Not measured on a phone** |

The unpacking limit is a new option of the [encoding](../src/core/archive.js); without it, stored documents are read as before.

### Export and import in the workspace (DCK-04, step 2)

2026-12-30, automated, 52 tests in [deck-export.test.js](../tests/deck-export.test.js), [deck-import.test.js](../tests/deck-import.test.js) and [deck-import-safety.test.js](../tests/deck-import-safety.test.js). **Simulated storage and devices, made-up data, in Node.** Not covered: a real platform, a phone, large libraries there, any screen.

| Criterion | What was done |
|---|---|
| IE-01 | The sample library into an empty workspace and beside another deck; read again on another device; exported again with the same facts |
| IE-02, IE-03 | Every order of three exports, with repetitions; study on both sides in one session; 40 random histories; a second import writes nothing |
| IE-04 | Stopped at every write, in three ways: nothing arrives, the answer is lost, the write arrives later. Each time nothing visible, then completed on another device with only the missing writes |
| IE-05 | Older files, edits on both sides, decks deleted here or in the file, a preview that is overtaken before the start and at the last step, a deck deleted after the last check |
| IE-08 | Another device studies, compacts or imports at every single read: the file always holds one state that was stored |
| IE-09 | Each limit, one unit below and exactly at it; nothing written when refused |
| IE-10 | A stand-in for the older build in the tests. **Once also the real build `4c0a928`** on the same storage: other decks unchanged, compaction, study and a deletion there, everything back afterwards |
| IE-11 | Study, edits and compaction on two devices at every step; an open device never sees a part of an import; two devices importing at once; parts already moved, as settling will do |
| IE-12 | With every switch on, nothing in the import area is deleted; Claude's lock is unchanged |
| Do the tests notice faults? | 20 faults planted one at a time in a copy: 17 noticed at first, all 20 after three tests were added |
| Whole suite | 762 tests: 748 passed, 14 skipped for the reasons they state, none failed |

**Found on the way:** the approved [reading order](import-export.md#reading) could miss a deletion once settling exists. Corrected.

**Review of simultaneous imports and full storage** (2026-12-30, [deck-import-capacity.test.js](../tests/deck-import-capacity.test.js), 5 tests; simulated, also the quota):

| Check | Result |
|---|---|
| Two devices start at once, each just within a limit | Both finish; the limit is passed by at most one import. Everything stored is unchanged; the next import is refused before its first write |
| Two imports cut short at once, at every write, finished in either order | **Failed in `b59a4aa`:** both were refused for good, even with only the record missing. Corrected: both finish |
| Storage that refuses what does not fit, filled up at 25 points during two imports, study and compaction | Each import whole or hidden, nothing stored changed, unsaved answers reported and exportable, everything complete once there is room |
| Return from an older build, with the real source of the released beta (`6e7b6fe`) and of `4c0a928`, on the simulated Claude adapter; once, by a script that is not kept | After three visits with compaction there: every imported deck, its history and its open session are back, also in a build with new imports switched off. Further import, study and another visit: the same |

**Times**, Node on a desktop, one deck with 10,000 answers that was never compacted (1.1 MB file): export 2.2 s, preview 0.5 s, import 1.7 s. The page can't react during parts of this. **Not measured on a phone.**

### Card conflicts (Q-51, DCK-04 step 3)

2026-12-30, automated. **Simulated storage and devices; the screen in Edge, sizes and touch emulated.** Not covered: a real platform, a physical phone, a screen reader, a conflict made by an import through the screens ([step 4](#import-and-export-screens-dck-04-step-4)).

| Subject | What was done |
|---|---|
| Threshold of new imports | At, just below and above 80%, in bytes and in documents, beside existing decks: refused before the first write, while cards can still be added and edited. Two imports cut short at once stay below 90%, and both finish between 80% and 96%. With the old 90% two of these tests fail |
| Choosing, [card-conflict.test.js](../tests/card-conflict.test.js), 9 tests | Deferral over reload, compaction and export; deletion against edit; wrong answers; an unfinished session; two devices choosing at once; full storage |
| Learning progress | 180 combinations of corrections, changes of meaning, deletions and study on two devices, each version chosen: progress never on another meaning, history unchanged, a restart always said beforehand; also when the progress arrives after the choice. **Failed on the code before this step** |
| Screen (IE-14), [app.test.js](../tests/app.test.js), 3 new tests | Both versions, decide later, choose, delete, a change arriving while the comparison is open; keyboard only; a tap; the longest texts at 360, 768 and 1280 px, light and dark |
| Suites run | 26 files that the change can affect, 488 tests: all passed. The full `npm test` is part of step 5 |

**Added with step 4:** versions that differ in wrong answers (2 new tests, 1 rewritten; [card-conflict.test.js](../tests/card-conflict.test.js) now has 11). Each list can be kept, also none, without touching progress.

### Import and export screens (DCK-04, step 4)

2026-12-30, automated. **The simulated Claude platform in Edge, made-up data; sizes, files and downloads emulated.** Not covered: the real platform, a physical phone, a screen reader, a large library through the screens, a file really made by Claude from an older copy.

| Subject | What was done |
|---|---|
| Export and import, [transfer-app.test.js](../tests/transfer-app.test.js), 9 scenarios | The whole library into an empty copy, the same there and after a reload (IE-01); one deck; copying as text; declined download; partial export (IE-07); unconfirmed work; update only if chosen and confirmed, a conflict it makes settled on screen (IE-05); deck deleted here; overtaken preview; unusable files (IE-06); older copy with comparison (IE-13); a platform without older copies |
| Interruptions, [transfer-recovery.test.js](../tests/transfer-recovery.test.js), 7 scenarios | Progress and save status against what is stored; stop and continue; app closed and reopened; failed save, silent storage, lost last answer; no connection (IE-04); too little room, with cards still added by hand (IE-09) |
| Layout | Every state at 360, 768 and 1280 px, light and dark: no overflow, touch sizes; keyboard only. A selection of the pictures looked at by Claude |
| Wording, [transfer-model.test.js](../tests/transfer-model.test.js), 6 tests | Every code of the workspace has its own words; room for an import against room for cards |
| Suites run | 39 of 47 files, those the change can affect: 701 tests passed, none failed. The full `npm test` is part of step 5 |

**Found on the way: the page could freeze.** After a failed save, Retry followed by an export or a wait for saving, before the retry was answered, looped for ever. The wait is older than this feature, but no screen of the released beta uses it, so its users are not affected; the export came with step 2. Corrected in [outbox.js](../src/storage/outbox.js), with a [regression test](../tests/deck-export.test.js) that failed before.

### Release candidate with import and export (DCK-04, step 5)

2026-12-30, by Claude. **Superseded the same day by the [correction](#correction-a-record-with-missing-parts): candidate `222df72ac46b` and rollback build `1291a19b6c8e`, and these by a [second one](#correction-a-deck-that-is-not-offered-covered-the-page).** The table is for candidate `ab4086d65e76` and rollback build `5562622fb59f`, both from commit `62859a8` ([packages](../deploy/claude/README.md#release-with-import-and-export)). Simulated platform, Edge on a desktop. **Nothing here ran on the real platform or on a phone, and nothing was published.**

| Check | Result |
|---|---|
| Full `npm test` | At `53b7886`: 807 tests, 793 passed. At `62859a8`: **814 tests, 800 passed, 0 failed.** 14 skipped both times: cases of the adapter contract that the memory adapter can't have, each with its reason |
| Imports beside save recovery and compaction, [transfer-recovery-work.test.js](../tests/transfer-recovery-work.test.js), 4 new tests | An unsaved answer to an imported deck comes back after closing; unsaved work survives an update of its deck and counts once, from the browser or a file; work of unknown origin blocks nothing and is not exported; back to the rollback build with a finished and an unfinished import, study and compaction there, forward again: nothing lost |
| Rollback package, [rollback-package.test.js](../tests/rollback-package.test.js), 3 new tests | Differs from the candidate in one setting and the build id; keeps every check of the package; both packages in the browser, back and forward |
| Real beta package `7cfc8510d390`, candidate, rollback, beta, candidate, on one storage; once, by a script that is not kept | Decks made in the beta are unchanged in all of them. The beta shows an imported deck only as history without content, [as designed](import-export.md#rollback); after going forward it is complete |
| Changes to compaction since the beta | Read line by line: they only leave the import area alone |
| The [manual plan](claude-app-validation.md#ninth-round-import-and-export-dck-04) | Gone through once with the package and the real file, so its labels and figures are those of the app |

**Found and corrected:** in a build with new imports switched off, the notice of an unfinished import asked for the file again and led to a page that refuses it. It now says that a later version can finish it. No other defect was found in this step.

#### Correction: a record with missing parts

Independent QA of `017ed1f` asked whether a fresh workspace shows part of an import if it reads the completion record but not every part. **Confirmed in simulation, and corrected in `1281f79`.** Never seen on the platform. The record is written only after all parts are confirmed and read back, so it takes a read that misses a stored document, or a lost one.

| Before the correction, one part missing | Shown, without a notice | Export |
|---|---|---|
| Study progress of a deck | The deck without that study | **Called complete** |
| Cards of a deck that was here before | The deck without the change | **Called complete** |
| Cards of a new deck | History without content | Named as incomplete |
| The deletion of a deck | **The deleted deck as active** | **Called complete** |

| Check after it, [deck-import-missing.test.js](../tests/deck-import-missing.test.js), 8 new tests | Result |
|---|---|
| Every combination of missing parts of an import of three decks, in a fresh workspace | Nothing of it shown, all three decks reported, then all of it once the parts are there, one by one, also on an open page by itself |
| Export in each of these cases, also from a device that still holds the whole import in memory | Never complete: the three decks are named; other decks can be exported |
| An import that was visible | Stays on the open device |
| Records that share parts | What a whole one shows stays, the other adds nothing until it is whole |
| The same file again, on the same or another day, also near the storage limit | Writes only what is missing and completes it; also [on the screen](../tests/transfer-recovery.test.js) |
| Decks studied since the import | Hidden cards are not exported without a word; everything back with the missing part |

- **Also corrected:** with an unreadable record, an export left out an update of a deck that was here and called itself complete.
- **Changed test:** one simulated settling, which does not exist, and expected that missing parts are no fault. It now expects the export to refuse.
- 10 faults planted in the correction, one at a time: all noticed.
- **Full `npm test` at `1281f79`: 823 tests, 809 passed, 0 failed,** the same 14 skipped. The runs with the real packages, the real file of an older copy and the manual plan were repeated with the new builds: the same results.
- Unchanged: maintenance locks, compaction, platform code, file format and what is stored.

#### The candidate in two private Artifacts

2026-12-30, with the owner's approval, for the [manual checks](claude-app-validation.md#ninth-round-import-and-export-dck-04): build `222df72ac46b`, contract 0.2.113 as in the public beta.

| | [Migration TEST A](#artifact-cleanup-227) | [Migration TEST B](#artifact-cleanup-227) |
|---|---|---|
| Slug | `fa3f6130-b1bb-48c9-8330-730e92f9dad5` | `c39ad9b1-3b52-4a7d-bb53-d4e0534c1d8c` |
| Version | `1798667852-3da5` | `1798667854-9578` |

Checked by Claude for both: visible to the owner only; the four capabilities, default database rules; 0 documents; 45 of 46 files with the SHA-256 of the build. `index.html` differs only in its title, which the server replaces with the name of the Artifact (the expected hash was computed and matches). The locks are those of the build: compaction open, permanent deletion closed. The public beta, the older private Artifact and the test Artifact still have their earlier versions. **Not opened by Claude:** how the app runs there is for the manual checks.

#### Correction: a deck that is not offered covered the page

Found by the owner in [E-03](claude-app-validation.md#ninth-round-import-and-export-dck-04) on the desktop with build `222df72ac46b`; cause suggested by independent QA. **Reproduced in simulation, and corrected in `87d85f4`.** The released beta has no imports and is not affected.

- **Cause:** the row of a deck that is not offered had the class `lines`, which is the overlay of the recall chart: absolute, as large as its container. Outside a chart that is the window. The row lay invisibly over the page and took every press; its text stood over the navigation. Nothing was frozen, and no data was touched.
- **Also affected:** files with some decks offered and some not, so their check boxes could not be pressed either.
- **Reload:** in simulation it helps until the same file is chosen again. The owner reported that it did not help; whether the file was chosen again is not known.
- **Why the tests missed it:** they called the controls directly and looked for the text, not where it was. The layout pictures did not include this state.
- **Correction:** the row has a class of its own, `not-offered`. The chart's rules are unchanged.
- **Also changed,** asked for by the owner: "My decks are in an older copy without export" is now "Import from an older version of AI Flashcards".

| Check | Result |
|---|---|
| New test in [transfer-app.test.js](../tests/transfer-app.test.js), at 1280 and 360 px: nothing offered, and one deck of two; real mouse presses on the navigation, check box and buttons; each text inside its row; no control covered; again after a reload | Passes. With the defect put back it fails, at the navigation and, tried separately, at the position |
| Chart, new check in [progress-app.test.js](../tests/progress-app.test.js): line and points lie exactly over the plot | Passes before and after the correction |
| Related suites: transfer, progress, legend, app, interface model, platform boundaries, both packages | 112 tests, 0 failed. **The full `npm test` was not repeated** |
| E-01 to E-04 on the new package with the real file, simulated platform, with real presses after the same file again | Passed |

New builds: candidate `f1eec91bb066`, rollback `f303a9eafe46`.

**The candidate is in A and B** since 2026-12-30, 22:38 UTC, with the owner's approval:

| | Migration TEST A | Migration TEST B |
|---|---|---|
| Version, before → after | `1798667852-3da5` → `1798670297-2dc2` | `1798667854-9578` → `1798670299-8933` |
| Stored documents, before → after | 9 → 9 (12,858 bytes both times) | 8 → 8 (16,983 bytes both times) |

- All 17 documents were read before and after: the same content, document versions and times. The open conflict in B (`98` and `97`) is among them.
- 45 of 46 files have the SHA-256 of the build; `index.html` differs only in its title, as before.
- Unchanged: the four capabilities, contract 0.2.113, default database rules, visible to the owner only, the locks in the package. The public beta and the two older Artifacts still have their versions.
- Not opened by Claude. **The owner retested it there the same day: E-03 Pass.**

#### The real export of an older copy

The [file of 2026-12-30](#legacy-export-from-an-existing-copy) (SHA-256 `f0e2c7ba…`), only read, with isolated simulated storage. The reference was the code of the build that the copy runs, `42fc459039bc`, rebuilt from its commit with the same build id, reading the same documents.

| Compared | Result |
|---|---|
| Deck, cards, wrong answers, notes, order | 1 deck, 10 cards, three wrong answers each: **no difference**, and every text is word for word in the file |
| Scheduling | Learning state and due date of all 10 cards: no difference. 5 due on 2026-12-30, 0 mastered |
| Study history | 1 session, 10 answers, 50% recall: no difference, as on the screen of the copy |
| Safeguards | Marked as an older copy; refused until compared, nothing written before; labelled "Moved here from an older copy" |
| Afterwards | The same file has nothing new; exported in the new format, imported elsewhere, studied there and brought back: 11 answers, once each; the same after compaction and in the rollback build |

One small deck. The [limits of such files](import-export.md#copies-made-before-this-feature) stay. The file is not in the repository.

#### Acceptance criteria

**All 14 are met in simulation.** On the real platform only what the last column names passed, in the [manual checks](claude-app-validation.md#ninth-round-import-and-export-dck-04) of 2026-12-30, for one small deck. "Not planned" means Not Tested there.

| ID | In simulation | On the real platform |
|---|---|---|
| IE-01 | Pass | Pass (E-01, E-02) |
| IE-02 | Pass, also random histories | In part: the same file twice, Pass (E-03, retest) |
| IE-03 | Pass | Not planned |
| IE-04 | Pass, stopped at every write | Not planned: can't be timed by hand |
| IE-05 | Pass | Pass (E-03, retest) |
| IE-06 | Pass | Not planned: the check does not use the platform. In Edge and Node only, not in the iPhone's browser |
| IE-07 | Pass | Not planned: needs a damaged deck or failed saves |
| IE-08 | Pass | Not planned. Rests on an [undocumented property](storage.md#unverified-platform-dependencies) |
| IE-09 | Pass; shared limits [best effort](import-export.md#hard-and-best-effort-limits) | Not planned: needs a nearly full workspace |
| IE-10 | Pass, also with the real packages | Not planned. No rollback was ever made on the platform |
| IE-11 | Pass, without settling, which is not built | In part: two devices, one workspace, Pass (E-02) |
| IE-12 | Pass; the package check refuses an open lock | Nothing to do by hand |
| IE-13 | Pass, **also with a real file of an older copy** | Pass (E-01) |
| IE-14 | Pass, keyboard and emulated touch | Pass on the iPhone (E-04) |

### Open defects of the public beta

| ID | Defect | State |
|---|---|---|
| DEF-04 | On the session results screen the "Save status" link overlaps the light/dark button. Reported by the owner on 2026-12-29, build `42fc459039bc`. Cosmetic. Reproduced at every width tested, phones included: the button floats in the top right corner, and the save line above the results left no space for it | **Fixed** in build `7cfc8510d390` with one style rule. **Closed 2026-12-29:** the owner's visual check passed on the desktop, on the live build; the phone was not reported. [Regression test](../tests/save-status.test.js), failing before and passing after: 9 sizes from 320 to 1920 px, saved and warning, no overlap, real clicks on both controls. Simulated platform, in Edge |

## Repository security and privacy audit (22.2)

2026-12-30, at `916b210`, by Claude; read-only. Question: can this repository be made public with its history (PLT-03)?

**Closed 2026-12-30:** ChatGPT reviewed checkpoint `01dc799` on GitHub and accepted the remediation. The verdict is unchanged.

**Verdict: Ready after remediation and completion of outstanding checks.** This does not clear the repository for public release. What is open is in the [launch checklist](roadmap.md#repository-publication-checklist); making it public needs the owner's approval.

**Recommendation:** keep this repository and its complete history. Nothing was found that would have to be removed. A sanitized copy would break harnesses that read old commits and leave the 33 commits cited in the files without a target.

| Checked | How | Result |
|---|---|---|
| Baseline | git, and GitHub asked without signing in | Clean `main`, equal to GitHub; private (404); 218 tracked files, 85 commits, one branch, no tags, no pull request refs |
| Secrets | Own scanner: patterns for common keys, tokens, private keys and passwords, and a search for random-looking text, over all 922 file versions in the history, deleted and renamed files included. Hits read by hand | None. One key-like text is a deliberate fake in a test |
| Personal data | The same file versions searched for addresses, phone numbers, user folders, account ids, places, devices and plans; commit messages for addresses, paths and secrets | None that is private. The owner's name is there on purpose (license, commits). Time zone, device types and plan types stay visible |
| Commit addresses | Author and committer of every commit | GitHub `noreply` address in all 85 |
| Email correction of 2026-12-21 | Local record of pushes; the two replaced commits requested from GitHub | Made before the first push; GitHub does not have them |
| Files only in the history | List of all paths ever committed | Two old handoffs and one test, harmless. No backup, log, screenshot or package was ever committed |
| Test data | Read; both transfer fixtures made again from the test code | Made up; fixtures identical |
| Linked Artifacts | Sharing state of all nine | Public: the beta and the [feasibility prototype](test-instructions.md). Seven are visible to the owner only |
| Protections | `.gitignore` and [push-main.js](../tools/push-main.js) read | Adequate while private. The script stops once the repository is public ([proposed transition](workflow-optimization.md#push-workflow-of-the-public-repository)) |
| Third-party code | PDF.js files compared with the npm package `pdfjs-dist` 6.5.438 | Identical. License included; notices for bundled components were missing |

**Reported by ChatGPT's independent review:** the checkpoint, private visibility, file and commit counts, `noreply` addresses and single branch confirmed; no issues, pull requests, Actions runs or Actions artifacts, and no releases returned.

**Limits**

- No dedicated secret scanner was installed. Patterns and reading can miss a secret of an unusual form.
- Not seen: draft releases, collaborators, deploy keys, connected apps, and the repository and account settings. The local backup was not opened.
- Not run: the tests from a fresh clone, which PLT-03 requires.
- It holds for `916b210`. Later commits need their own check before publication.
- Publication can't be fully undone: others may have made copies.

**Remediation**

- Done: [notices](../src/vendor/pdfjs/THIRD-PARTY-NOTICES.txt) for everything found in the [review of the PDF.js files](#third-party-code-in-pdfjs). PDF.js itself is unchanged.
- Done: the live beta holds these notices since the [licensing-only update](#the-beta-artifact) of 2026-12-31 UTC (22.8.1).
- Everything else: [launch checklist](roadmap.md#repository-publication-checklist).

### Third-party code in PDF.js

2026-12-30. The source maps of the npm package `pdfjs-dist` 6.5.438 name every source file in its two bundles: 267 in `pdf`, 322 in `pdf.worker`. They belong to the readable build; the package has none for the minified files that we use, which come from the same release. All files were searched for copyright, license and origin comments, and the licenses were read at their upstream projects.

| Component | In | License |
|---|---|---|
| core-js 3.51.0; webpack 5.112.2 runtime | Both | MIT |
| Brotli decoder (Google) | Worker | MIT |
| JavaScript that loads qcms, with the notice of qcms | Worker | MIT |
| JavaScript that loads OpenJPEG | Worker | BSD 2-Clause |
| Emscripten runtime, in the OpenJPEG and JBIG2 parts | Worker | MIT |
| Adobe Glyph List, as data | Worker | BSD 3-Clause |
| MurmurHash3 (Opera); part of Snap.svg (Adobe) | Both | Apache 2.0 |
| Flate stream (Glyph & Cog); jpgjs; Shumway XML parser; JavaScript that loads JBIG2; wasm-bindgen output | Worker | Apache 2.0 |
| Input smoothing, based on Google Ink | `pdf` | Apache 2.0 |
| Content-Disposition parser (Rob Wu) | `pdf` | Upstream MPL 2.0; the author also contributed it to PDF.js |

- **Not applicable:** the compiled OpenJPEG, JBIG2 and qcms libraries, QuickJS, and the fonts, character maps and color profiles of the package. None of those files is here.
- **Adobe Glyph List:** PDF.js does not name this origin. 4,200 of the 4,281 entries of Adobe's list are in its table with the same value, so the notice is included.
- **Left as upstream has it:** PDF.js calls one step of its JPEG decoder a port of the method in Poppler, a GPL project, and publishes the file under the Apache License 2.0. Its font width tables name no source. We found no notice to add for either.
- This is a careful review, not legal advice. Origins that PDF.js does not mention can be missed.

## Recruiter experience verification (22.3)

**Closed 2026-12-30.** Owner-reported, on the live public beta, build `f1eec91bb066`. Claude did not observe the checks.

| Check | Visitor | Result |
|---|---|---|
| RE-01 | Signed out | **Pass** |
| RE-02 | Interested recruiter with a free Claude account | **Pass** |

- Owner's comments: none. Devices, browsers and single steps were not reported.
- ChatGPT reviewed a screenshot that shows the signed-out instructions and the access to the sample decks. It is not in the repository, and Claude has not seen it.
- **Scope:** these two visitors, once each. It closes no PV item and says nothing about other accounts, paid plans, devices, or import and export on a free account.

## Visual demonstration materials (22.5)

2026-12-30, by Claude. The owner supplied the media and approved the video. This checks the files, not the application.

| File | Shows | Size | Before |
|---|---|---|---|
| [progress-dashboard.png](images/progress-dashboard.png) | Progress, 2468 × 1561 | 123,721 bytes | 160,628 |
| [generate-cards.png](images/generate-cards.png) | Generate, 2494 × 1561 | 105,637 bytes | 139,453 |
| [my-decks.png](images/my-decks.png) | My Decks, 2495 × 1561 | 90,509 bytes | 117,469 |
| [multiple-choice-study.png](images/multiple-choice-study.png) | Multiple choice, 1365 × 1377 | 53,364 bytes | 68,511 |
| [ai-flashcards-portfolio-demo.mp4](video/ai-flashcards-portfolio-demo.mp4) | Demonstration, 1:38, 1920 × 1080, H.264 and AAC | 7,964,781 bytes | Unchanged |

- **Pictures:** compressed without loss; every pixel is the same as in the originals. The metadata that named the screenshot tool was removed.
- **Video:** an exact copy of the approved file, SHA-256 `fcdd2df19be84846c85a230134a585873a2af430c861d797fbf307346d2c654e`.
- **Private data:** none seen. All four pictures were looked at, and the video at one frame every two seconds, with a comparison every 0.2 seconds for changes in between. They show sample or example decks, an invented study guide, the owner's name in the title and the public beta link. The video metadata names only the encoding software.
- **Content:** the build shown is the released one, `f1eec91bb066`. The captions claim nothing about offline work, ChatGPT or production readiness.
- **Not checked:** the sound was not listened to, only decoded, over the full length. The owner's checks on GitHub are below.
- **Video player in the README** (scope extension approved by the owner, 2026-12-30): the README holds the address of a [copy uploaded to GitHub](https://github.com/user-attachments/assets/93c07915-9ce3-46c5-9375-e9a06d44dc38), alone on its line, so that GitHub can show a player. The MP4 in the repository stays as a download. Signed in, it passed for the owner (M-05). **Not Tested:** signed out. Claude could not open the uploaded copy to compare it with the approved file. Signed out, its address answers 404 today, while the repository is private; whether that changes with publication is not known, so signed-out playback must be [checked after publication](roadmap.md#repository-publication-checklist).
- **QA by ChatGPT:** Conditional Pass (2026-12-30). The corrections asked for are made. A Generate picture without the mouse pointer and the notice on unsaved cards was not found, so the current one stays. The length of the README is accepted.

**On GitHub, signed in.** Reported by the owner on 2026-12-30, for commit `4d6d405`; Claude did not observe it.

| Check | Subject | Result |
|---|---|---|
| M-01 | The four screenshots | **Pass** |
| M-02 | The video file, opened from the README link | Presentation needed improvement; led to the player in the README |
| M-03 | The architecture diagram | **Pass** |
| M-04 | Light and dark mode | **Pass** |
| Preview | The uploaded video, in the preview of a draft issue | **Pass,** it played. The draft was cancelled, not submitted |
| M-05A | The player appears in the README | **Pass** |
| M-05B | The video plays with sound | **Pass**; playing to the end was not verified |
| M-05C | The download works | **Pass** |
| Signed out | Player, pictures and diagram | **Not Tested** until the repository is public |

The owner reported M-05A to M-05C for commit `aa6566b`.

**22.5 closed by the owner on 2026-12-30.** Signed-out playback stays a [publication gate](roadmap.md#repository-publication-checklist). A video inside the application is no longer required.

**Soundtrack.** Stated by the owner on 2026-12-30:

- Instrumental music, generated with OpenAI Sound in ChatGPT for this demonstration. It is AI-generated, not a human recording.
- No existing commercial recording was downloaded or incorporated.
- Publishing it on GitHub and LinkedIn is considered consistent with OpenAI's [Terms of Use](https://openai.com/policies/terms-of-use/), subject to applicable law and third-party rights. This is not legal advice.

Claude read these terms on 2026-12-30 (effective January 1, 2026). Between the user and OpenAI, and as far as the law permits, the user owns the output; it may not be unique, and it must not be presented as made by a human. The policies that they link to were not read. No separate license terms are set for the pictures and the video; that would need the owner's approval.

## Artifact cleanup (22.7)

2026-12-30 local time (2026-12-31 UTC), by Claude. The owner approved exactly these 11 deletions, and accepted the permanent loss of the personal decks, study progress and history in no. 11. **All 11 deleted.** Deleting cannot be undone.

**Closed 2026-12-30:** the owner approved the cleanup and the repository changes after ChatGPT's QA review.

| # | Artifact | Identifier | Last version | Evidence kept in the archive |
|---|---|---|---|---|
| 1 | Migration TEST A | `fa3f6130-b1bb-48c9-8330-730e92f9dad5` | `1798670297-2dc2` | All 9 documents |
| 2 | Migration TEST B | `c39ad9b1-3b52-4a7d-bb53-d4e0534c1d8c` | `1798670299-8933` | All 9 documents |
| 3 | AI Flashcards TEST (R-06, then stage 6) | `fde0eeee-c698-4637-9abc-0d44ce5a4f87` | `1798582712-7479` | All 511 documents |
| 4 | TD-11 Offline Recovery Diagnosis | `0bce7b7f-475c-415f-ab27-e1b428e2ae58` | `1798400310-576b` | 42 of 93: all evidence records |
| 5 | Maintenance Test Harness, accepted run | `851f2e0b-79e7-46f7-bc31-70f541710e13` | `1798164786-1ad5` | 427 of 730: all evidence records |
| 6 | Maintenance Test Harness, first run | `4b5e6409-6e3b-4c0d-b7b1-b8bdf5ad78fe` | `1798158901-b341` | 117 of 147: all evidence records |
| 7 | Stage C, storage and time reference | `e7d893db-06df-4b1f-b701-37f79991f21b` | `1798122156-98f7` | 93 of 312: clock readings, shared and live documents |
| 8 | Storage Sync Test Harness | `bd5ca69c-5658-4548-8984-59728f5c7d88` | `1797984116-ea6b` | 7 of 107: all but the filler of the size test |
| 9 | Extended Storage Sync Test Harness | `abaaf17c-5b86-474a-9dc2-03614a81ef0c` | `1797995589-e25e` | All 1,114 documents, and the laptop's report |
| 10 | Flashcard feasibility check (was public) | `c8d62d20-4b93-4091-bad9-605949bb0353` | `1797888576-3f8e` | Its 1 document |
| 11 | AI Flashcards, private development | `70848699-06d9-455f-9a24-b63c5328f635` | `1798516717-d998` | **None.** The owner's decks were not exported |

**Before:** the archive and its second copy were identical and matched their SHA-256 list; title, identifier and version of every target matched the reviewed list. The archive holds 2,330 made-up test documents. It is private and outside this repository; its list, `SHA256SUMS.txt`, has the SHA-256 `1ad4089a1e58a639e9548c4be02b16a5970e7d06653cb53e269a0beeed5a1e62`.

**After:**

| Check | Result |
|---|---|
| Artifacts of this project in the owner's account | One: the public beta. Two Artifacts of other projects were not touched |
| Public beta, before and after | Unchanged: version `1798672273-a044`, contract 0.2.113, four capabilities, public, 14 documents (28,493 bytes) |
| Its 46 files | Same SHA-256 values before and after, equal to build `f1eec91bb066` |

These are service checks; the app was not opened. Copies in other accounts, such as the [Free account's duplicate](#existing-duplicate-after-the-update), cannot be seen from here.

**Evidence limitations accepted by the owner**

- The reports copied by hand from Stage C, the first sync harness and the iPhone in the extended harness were not found. Their results are only in the documents.
- Of Stage C, the basic, error and offline documents of PV-10 were not archived.
- What was only in the browsers' own storage is gone.
- The earlier local copy of the maintenance evidence was not found; the archive has the same 427 records, read again.

**Not resolved by this.** No result changes, and nothing is passed or closed by the deletion:

- TD-11: cause unknown. L5 (H6, overnight) was never completed; H4 (sleep) and H5 (real clock change) were not run.
- Stage 6: run 1 stays Incomplete, with two steps Not Tested (D-a).
- E18 stays Partial. E20 is a fault of the harness, not a pass.
- PV10-G1 to G6 stay Not Tested, and no PV item is closed as a whole.
- The rollback package `f303a9eafe46` was never tried on the platform.

Any of these tests now needs a new test Artifact, with its own approval.

**Repository:** the exceptions for single Artifacts are gone from the [permission hook](workflow-optimization.md#configuration-changes), so every publication asks; `deploy/claude/artifact.json`, the version record of no. 11, is removed. No application code changed. Hook tests: 9 of 9 passed. The rest of the tests were not run again.

## Final security verification (22.8.2, 22.8.3)

2026-12-31 UTC, by Claude, at `5226429`; read-only. **Closed:** accepted by ChatGPT, with the global Git email corrected. The repository was already public when this was done; the order of events and the limits below stay as they are.

**What happened, in order**

1. 22.2 set the checks to be done **before** publication ([checklist](roadmap.md#repository-publication-checklist)).
2. The last push, of `5226429`, was at 02:51 UTC. Right after it GitHub still answered 404 to a visitor.
3. The owner made the repository public by hand, ahead of the plan. GitHub shows a change of the repository at 02:56 UTC, which fits; the exact time was not seen.
4. **Not yet done at that moment:** the check of the commits since `916b210`, the tests from a fresh clone, the decision on the push workflow, the global Git email, and the final readiness review (22.8).
5. The commits were checked afterwards, below. Nothing was found that would have had to stay private.

GitHub's public event list also has a "made public" event dated 2026-12-21, 22:56 UTC, the minute the repository was created. We can't explain it. Every routine push since 2026-12-27 went through only because a visitor got 404 then. The owner's GitHub security log shows each change of visibility.

**Seen from outside, signed out**

| Check | Result |
|---|---|
| Visibility | Public, MIT license recognized, `main` is the only branch, no tags |
| Synchronization | Local `main`, `origin/main` and GitHub `main` at `5226429`, working tree clean |
| Issues, pull requests, releases, forks, Actions runs | None |
| Branch protection, rulesets | None, as the owner reported |
| Pictures | The four files are delivered, identical to the repository |
| Video player | The page holds a player, and its address delivers the approved file (same SHA-256). The address written in the README answers 404 by itself |
| Diagram | The page holds it as a Mermaid diagram |

How the page **looks** signed out, and whether the video plays, was not seen: both stay on the [checklist](roadmap.md#repository-publication-checklist).

**Settings, reported by the owner;** Claude can't see them:

- No collaborators, deploy keys or webhooks. The only installed GitHub App is the ChatGPT Codex Connector.
- Actions disabled; no Actions secrets or variables.
- No branch protection rules or rulesets. No issues, pull requests or releases.
- Secret Protection and push protection on; no open secret scanning alerts.
- Both email privacy settings on.

**Git email**

| Where | Address |
|---|---|
| This repository | GitHub `noreply` |
| Global | **Not** a `noreply` address at the check. Changed to GitHub `noreply` the same day, with the owner's approval; a new repository on this computer now uses it |
| Author and committer of all 93 commits | GitHub `noreply` |

**Audit of the content**

| Checked | How | Result |
|---|---|---|
| The 8 commits `916b210..5226429` | All 67 file versions that they added, later changed or deleted ones included, and their messages. Patterns for keys, tokens, passwords, addresses, phone numbers, local paths, user folders, platform ids, the private archive and Artifacts of other projects; a search for random-looking text; a direct search for the private email address | None |
| The complete public history | The same patterns over all 984 text file versions and 93 messages | None. The hits are test values, such as a deliberate fake key, and wording, such as a check named "pass" |
| The scanner | Planted values | Found |
| Portfolio media | Metadata of the 4 pictures and the video; what they show was [looked at in 22.5](#visual-demonstration-materials-225), and the files are the same | Only size and resolution, and the names of the encoders |
| Documents, workflow and licensing changes | Included above. `deploy/claude/artifact.json`, since deleted, held only the id and version of a deleted Artifact | Nothing private |
| Files that do not belong here | Archive files, ignored files | None |

**Visible to everyone, not a finding:** the owner's name, the time zone of the commits, ids of deleted Artifacts, and the [known gaps](workflow-optimization.md#known-limitations) of the permission prompts, which concern only Claude Code on the owner's computer.

**Limits:** patterns and reading can miss a secret of an unusual form. The sound of the video was not listened to. Copies that others may have made since publication can't be seen or recalled.

**Open:** the [checklist](roadmap.md#repository-publication-checklist) and the [push workflow](workflow-optimization.md#push-workflow-of-the-public-repository). PLT-03 is not met yet: it also asks for a fresh clone that passes the tests.

## Public push workflow (22.8.4)

2026-12-31 UTC, by Claude, on `5226429`. **Accepted by ChatGPT for commit and a controlled live check; that check, the first real push, is outstanding.** What it does: [push workflow](workflow-optimization.md#push-workflow-of-the-public-repository). **No real push was made, and GitHub was only read.**

[push-main.test.js](../tests/push-main.test.js): **13 of 13 passed.** Throwaway repositories, a folder in place of GitHub, simulated answers about the repository.

| Subject | Cases |
|---|---|
| Push | Clean commits arrive; no tag, no other branch and no force, though git was configured for all three; nothing to push |
| GitHub's answer | Stops at 404, 301, 403, 429, 500, private, unclear, another name, no network |
| Local state | Stops at another branch, a changed tree, another, second or rewritten address |
| History | Stops at rewritten history and at newer commits on GitHub, also when the local record is old |
| Addresses | Private, look-alike and other addresses of author and committer, below the last commit |
| Content | Keys, credentials, email, phone, user ids, folders and names of the computer: in files, messages, file names, binary and UTF-16 files; removed again later; hidden by git attributes or replacement objects; in a merge. The value is never repeated |
| Files | Ignored ones added by force, and kinds that never belong here, also when removed again |
| Harmless | Made-up values, reserved addresses and ordinary code pass; lines that are already public are not reported again |
| Hook | Asks for 36 forms of a push or of `gh`, and for unreadable input; 13 ordinary commands are left alone |
| Rules | No `allow` rule for a shell command is left; the `ask` rules and the hook are in place |

[ask-artifact.test.js](../tests/ask-artifact.test.js), changed for the second hook: 9 of 9 passed.

**On the real history:** the content check found nothing in the eight commits since `916b210`. Over all 93 commits it had one hit, a piece of minified PDF.js code that looks like an address; the rule was corrected.

**Rehearsal** with the pending changes of 22.8.2 to 22.8.4 in a scratch copy, with a folder as GitHub: the first try was refused, because of an address in the new test file itself. Corrected; the second passed.

**Not tested:** a push to the real GitHub with this script; the new rules and the hook inside Claude Code; GitHub's own push protection and email setting. The [known gaps](workflow-optimization.md#known-limitations) stay.

## Required production validation

None of this is established by the design milestone: the design prototype simulates AI, storage and files. **No item is closed as a whole; for the public beta the owner accepted the [five release checks](beta-acceptance.md#results) and the [deferrals](beta-acceptance.md#deferrals) (2026-12-29).** PV-10 passed in part, and the storage part of PV-11, PV-12 and PV-14 to PV-16 [passed on a test page](#early-maintenance-validation-step-163); PV-13 failed there in part. They concern the **Claude deployment**; ChatGPT needs its own validation in [Step 1.7](roadmap.md#17-chatgpt-deployment), and no result carries over. The step in which each is checked: [roadmap.md](roadmap.md).

| ID | To validate | Related |
|---|---|---|
| PV-01 | Real AI generation and topic relevance, from a topic, notes and study guides of each type, in the application. **Worked for the owner** ([V-02, V-03, V-05](claude-app-validation.md#results)); relevance and quality not measured | GEN-01 to GEN-04, OBS-01 |
| PV-02 | Requested card count is met or the shortfall stated; distractor quality. Open: the count is [not confirmed](claude-app-validation.md#results) for one deck | GEN-03, STU-05, T-12 |
| PV-03 | Actual storage capacity and persistence | PLT-06, T-13 |
| PV-04 | Scheduling and analytics correctness in production code. Scheduling logic: [tested](#production-engine-step-161). Analytics: [tested in simulation](#progress-dashboard-step-166); on the platform: outstanding | PRG-02 to PRG-07 |
| PV-05 | Import, export and data recovery with real files and storage. Decks: [passed for one small deck](claude-app-validation.md#ninth-round-import-and-export-dck-04), [not tested](beta-acceptance.md#never-tested-on-the-real-platform) beyond that | DCK-04, T-07, T-11 |
| PV-06 | Claude Artifact integration, including publication, signed-out access and duplication (a duplicate should start with an empty private area). **Passed for the public beta** (checks 4 and 5): signed out, and one Free account with its duplicate. A paid account is not tested (REL-01) | PLT-02, PLT-07 |
| PV-07 | Accessibility audit, and testing on physical mobile devices | UX-01, UX-02 |
| PV-08 | Concurrency (two tabs or devices) and rate limits: see PV-14 | T-13 |
| PV-09 | Production synchronization and resumption on the platform: made up of PV-10 to PV-16 | PLT-09, STU-06, Q-41 |
| PV-10 | The real Artifact adapter: reading, paging, saving, subscriptions, error codes. **Basic checks passed** on 2026-12-24 ([results](#pv-10-results)); PV10-G1 to G6 are Not Tested | PLT-06 |
| PV-11 | Loading a large library (about 10 MB) on a physical iPhone. **Passed on the test page** (A7); open in the app | T-13 |
| PV-12 | Force-closing the app during compaction and during permanent deletion. **Passed on the test page** (H1). In the app, during automatic compaction: [passed in run 1](#stage-6-run-1-on-the-platform), test build | Q-44, Q-49 |
| PV-13 | Offline study, force-close, reopen: with and without choosing Restore, after a short and a long break ([evidence rules](#lost-evidence)). On the iPhone, short break: **Fail** without Restore (0 of 5, twice) and with Restore (4 of 5) ([TD-11 interim results](#td-11-interim-results-2026-12-27)). Long break: pending | STU-06, TD-11 |
| PV-14 | Two devices studying one deck with several saves in flight. **Passed on the test page** (A2). In the app, live synchronization and resuming [passed online](claude-app-validation.md#results); both devices in one session at the same time: [passed](beta-acceptance.md#results) (check 3) | PLT-09, Q-47 |
| PV-15 | A confirmed save is visible on the other device, and the save status shown is accurate. **Passed on the test page** (A2, A4, A8), but after H3 the status showed no sign of the lost answers. In the app, changes [reached the other device online](claude-app-validation.md#results); its save status [passed for the owner](#save-status-checks-on-the-platform-milestone-18), online and with short interruptions. During compaction it was [Not Tested in two desktop steps](#stage-6-run-1-on-the-platform) | PLT-09 |
| PV-16 | Safe activation of compaction and permanent deletion: the [private maintenance test](#private-maintenance-test). Stages 1 to 5 passed. Stage 6: [run once](#stage-6-run-1-on-the-platform), Incomplete, compaction evidence accepted by the owner. Compaction: activated and [passed](beta-acceptance.md#results) in the released build (check 2). Permanent deletion: locked, open | Q-44, Q-49 |

### Private maintenance test

**Stages 1 to 5 passed on 2026-12-24 ([results](#early-maintenance-validation-step-163)), after a first run that [failed in A4](../feasibility/maintenance-harness/README.md#run-1). Stage 6 was [run once](#stage-6-run-1-on-the-platform) on 2026-12-29: Incomplete (12 Pass, 2 Not Tested, 0 Fail), its compaction evidence accepted by the owner.** Required before compaction or permanent deletion is unlocked, and before public release (Q-49). It was run [early in Step 1.6.3](roadmap.md#early-maintenance-validation), so that a failure is found while the design can still change. Every further run needs its own approval.

Setup: a new private Artifact with made-up data only, on a laptop and a physical iPhone. The [maintenance test harness](../feasibility/maintenance-harness/README.md) opens the workspace with `openPrivateTest` ([configuration](storage.md#activation-q-49)). It covers stages 1 to 5, PV-11, PV-12, the storage part of PV-13 to PV-15, and the open TD-10 and TD-11 checks. Instead of `slowDeletes` it stops at an exact point for the force-close. Go on to the next stage only if the last one passed; at any lost fact, stop and keep the data.

| Stage | Switches | Pass if |
|---|---|---|
| 1. Baseline | None | Saving, paging, reloading and two-device study work in the test area (PV-10, PV-14, PV-15). Compaction and permanent deletion are refused |
| 2. Compaction by hand | `compaction`, `eager` | Decks, history, schedules and the open session are the same before and after, on both devices |
| 3. Interruption | and `slowDeletes` | After a force-close partway, nothing is lost; the next run finishes (PV-12) |
| 4. Two devices | as 2 | Both compact while the other studies; nothing is lost or counted twice. Record start and end times: E18 stays partial unless two runs really overlapped |
| 5. Permanent deletion | `purge` | Restore works. Permanent deletion removes the content, keeps history, survives a force-close, and an offline device's late card is hidden and then swept. An unseen change asks again. The four checks of [restore against permanent deletion](#restore-against-permanent-deletion) pass |
| 6. Automatic | `compaction`, `automatic` | Stage 2 to 4 results hold with automatic compaction, in one focused session, with an accurate save status |

Stage 6 was changed by the owner on 2026-12-28 ([decision](requirements.md#approved-decisions-2026-12-28-compaction-validation-and-publication)): it had been "over several days of ordinary study", with `purge` too. Extended-duration testing is deferred, not passed. Automatic sweeping is not covered, as permanent deletion stays locked.

A pass shows what happened in these trials, not a platform guarantee, and unlocks nothing by itself. After the final results in Step 1.6.7 the owner decides on compaction and permanent deletion separately ([activation](storage.md#activation-q-49)).

Also still open: T-05 (second paid account, REL-01; Q-26 deferred until publication), T-06 and T-09.

## ChatGPT feasibility

**FT-1: Pass**, accepted by the product owner on 2026-12-23. [Result and limits](chatgpt-feasibility.md#result), [automated checks](chatgpt-feasibility.md#automated-validation), [manual tests](chatgpt-feasibility.md#manual-acceptance). FT1-M1 to M3 are user-reported; the confirmation codes of M1 and M2 match the server log. The optional FT1-M4 (Free account) is Not Tested. FT-1 validates no public distribution, storage, sign-in, isolation or hosting, and changes none of the checks PV-01 to PV-16.

The accepted Claude feasibility results are unchanged, including the partial result of [E18](sync-feasibility.md#results).

## Platform limitations

| ID | Limitation | Basis |
|---|---|---|
| L-01 | No AI generation for anonymous visitors (accepted) | V07; F-05 |
| L-02 | On the original page, a signed-in Free visitor has no AI, personal storage or file download | User-reported; F-05, F-06, F-10 |
| L-03 | Existing copies may not receive updates automatically (accepted) | Architecture decision; [observed once](#existing-duplicate-after-the-update): a Free account's duplicate did not receive the DEF-04 update |
| L-04 | AI use counts against the user's own plan and its limits | F-01 |
| L-05 | Stored data lives in the platform, not in git, and is lost if the Artifact holding it is deleted | F-13 |
| L-06 | No external network requests from the page | F-12 |

## Risks

| ID | Risk | Impact | Response |
|---|---|---|---|
| R-04 | 100 MB / 25,000-document ceiling per artifact, and a per-collection quota (F-07) | Every save is a document, so a heavy user reaches the ceiling in months without compaction ([cost](storage.md#measured-cost)) | Capacity safeguards built; accept compaction before release (Q-49) |
| R-05 | Platform rules are new, changing and inconsistently documented | Duplication or capabilities could stop working | Re-run duplication tests before each release; isolate platform calls |
| R-06 | Model-generated errors presented as facts | Learner harm, reputation | Review before save, uncertainty labels, sourced-only references |
| R-07 | Unpublish or delete destroys stored data | Irrecoverable loss | Never unpublish without export and approval. Accepted once by the owner, for the [older private Artifact](#artifact-cleanup-227) |
| R-08 | Off-machine copy covers only what has been pushed | Loss of recent work | Push after each milestone; see playbook, Backup and recovery |
| R-09 | Old copies keep old defects, and data may be stranded | Users miss fixes | Export/import across versions; visible version number |
| R-11 | That a confirmed write is durable and visible to every later read rests on observation, not a documented guarantee. No counter-example in the [platform trials](#early-maintenance-validation-step-163) | Loss of work believed saved; a deck could be both restored and permanently deleted | Export; re-test before each release |
| R-10 | Duplication is an unfamiliar step | Visitors give up | Clear in-app instructions; test on phones |
| R-12 | The help page (S3, read again 2026-12-23) lists Artifact storage for Pro, Max, Ultra, Team and Enterprise, on web and Claude Desktop. Our tests saw it work on a Free account and on phones | Free or iPhone users might lose saving | Tested again for the release: saving worked in a Free account's copy and on the owner's iPhone. Not tested: a Free account on a phone |
| R-13 | ChatGPT plugins, Sites and sign-in are new, and their documentation disagrees on eligible plans | The ChatGPT route may be unavailable or change | FT-1 passed for one Plus account and a private plugin; public approval and other plans are open (Q-57, Q-63). No commitment to a host; Claude work does not depend on it |
| R-14 | A ChatGPT deployment that saves data probably needs hosting | Recurring cost and responsibility for users' data | Not authorized; owner decisions Q-58 to Q-61 |
| R-15 | The time reference for PRG-08 works by observation only: the platform does not document it ([TD-03](#td-03-results)) | A platform change could make it wrong or unavailable | Production code works without a reference and never replaces it with the device clock; repeat the check before each release |
| R-16 | **Occurred in a test:** offline answers were [lost on the iPhone](#offline-recovery-failure-on-the-iphone-td-11) after a force-close with Restore declined. Browser storage was empty at every reopening, cause unresolved | Work not yet confirmed when the app closes can be lost without the user being told | Never call the copy safe. Settle TD-11 before the save status and recovery screens are built |

R-01 (no AI by link) and R-02 (no storage by link) were observed and are handled by the duplication workflow. R-03 (no download) does not apply in a duplicate (V19).

## Sources (read 2026-12-21)

| Ref | Source |
|---|---|
| S1 | [Claude Code: Share session output as artifacts](https://code.claude.com/docs/en/artifacts) |
| S2 | [Help Center: Share artifacts](https://support.claude.com/en/articles/9547008-share-artifacts) |
| S3 | [Help Center: What are artifacts and how do I use them?](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them) |
| S4 | [Help Center: Artifacts admin guide (Team and Enterprise)](https://support.claude.com/en/articles/16994751-artifacts-admin-guide-for-team-and-enterprise-plans) |
| S5 | Artifact platform capability specification, runtime contract 0.2.111, as served to the Claude Code session. No public URL. F-17 to F-22: contract 0.2.113 and page guide, read 2026-12-27. |
| S6 | [Help Center: Use Explore to find and make your own artifacts](https://support.claude.com/en/articles/18944521-use-explore-to-find-and-make-your-own-artifacts) |
| S7 | [Claude Academy: Build and share tools in Claude with custom artifacts](https://academy.claude.com/tutorials/build-custom-artifacts-with-claude), read 2026-12-30 |

S1–S4, S6 and S7 were read through an automated fetch and summary tool, so re-open the page before relying on exact wording.

## Documentation findings

| ID | Topic | Finding | Source |
|---|---|---|---|
| F-01 | AI without API keys | A page declares `sample` and calls Claude with no API key. The call spends the viewer's usage and asks consent first. Input cap 256 KiB; no custom system prompt; rate-limited. | S3, S5 |
| F-03 | Deployment path | Claude Code publishes local files to a claude.ai URL; republishing updates the same URL. Requires a paid plan. | S1, S5 |
| F-04 | Public sharing | A Pro owner can share with "Anyone with the link"; new artifacts start private. | S1, S2, S5 |
| F-05 | AI for link visitors | "Connected apps or Claude don't work" for link visitors outside the owner's organization; on Pro that is anyone but the owner. | S2 |
| F-06 | Storage for link visitors | Outside visitors get read-only access to `db` at most; signed-out visitors get no data. | S5, S2 |
| F-07 | Storage limits | 100 MB and 25,000 documents per artifact; 256 KiB per document. | S3, S5 |
| F-09 | Cost | Publishing and viewer AI use add no charge to the owner. | S1, S3 |
| F-10 | Export | Page-initiated downloads are blocked; `downloads` is unavailable to outsiders. | S1, S5 |
| F-11 | References | `sample` can run web search and return source URLs where the view supports it. | S5 |
| F-12 | Page restrictions | No external `fetch`; scripts only from listed CDNs; no `alert`/`confirm`/`prompt`; `localStorage` may be missing. | S1, S5 |
| F-13 | Privacy and data loss | Database rules are not encryption. Unpublishing or deleting permanently deletes stored data. | S2, S4, S5 |
| F-15 | GitHub as source of truth | Feasible: publishing reads local files. No built-in git sync. | S1 |
| F-16 | Visitor's own copy | Signed-in users can copy a publicly shared artifact. The documentation was unclear for this case; manual testing confirmed it for a Free account. | S6 |
| F-17 | Choosing files | File fields and dropped files work in a page. | S5 |
| F-18 | Own files | A page published from files may load its own scripts, modules and workers by relative path. Requests to other hosts are blocked. | S5 |
| F-19 | Asking Claude | `sample.json(prompt, options)` returns parsed JSON; up to 256 KiB of text; the first text can take up to two minutes; a couple of calls at once; failures carry a code; repeated prompts are answered from a cache for five minutes unless switched off. Never to be repeated by code. | S5 |
| F-20 | AI availability | `use("sample")` gives `null` where it cannot run; a declined permission lasts until the page is loaded again. | S5 |
| F-21 | Phone edges | The Claude iOS app draws a page with `viewport-fit=cover` under its top bar, so the page needs safe-area padding. | S5 |
| F-22 | Publishing with capabilities | A new page is published first, then its capabilities are declared. A new version reloads every open page. | S5 |

Legacy chat artifacts had offered AI to external visitors (S2), but none can be created since 2026-09-16 (S3), so they were not an option.
