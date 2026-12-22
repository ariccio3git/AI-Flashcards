# Validation and feasibility

Result values: **Pass**, **Fail**, **Not Tested**. Evidence types:

- **Documented**: stated by an official source. Not proof that it works for us.
- **User-reported manual acceptance**: performed by hand by the owner and reported on 2026-12-21. Not independently executed or witnessed by Claude, and not automated.
- **Automated / service check**: run by Claude. The scope is stated.

## Conclusion (2026-12-21)

The duplication workflow is feasible for the tested accounts, and is the [approved architecture](architecture.md). On the original public page, anonymous visitors can study samples; a signed-in Free visitor had no AI, personal storage or file download. In a duplicate, the Free account generated cards, saved them and downloaded a file.

## Manual acceptance (user-reported)

Prototype version `1797888576-3f8e`, runtime contract 0.2.111, at <https://claude.ai/artifact/RoQkN852vqq5AzdoVevJwU>. No screenshots are stored in the repository.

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
| T-11 | Import a previous export, including into a newer copy | A-05; import is not built yet |
| T-12 | Long pasted material, larger card counts, and a Free account's usage limit | GEN-02, GEN-03 |
| T-13 | Real storage: document size limit with non-Latin text, write rate during study, loading and failure behaviour, the capacity estimates, inconsistent documents | [storage-analytics.md](storage-analytics.md) |
| T-09 | Web search: source links, and whether declaring it affects public sharing or duplication | AIQ-04 |
| T-06 | Browser storage in the Artifact | Only needed if the design uses it |

How to run them: [test-instructions.md](test-instructions.md).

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
- **Outstanding:** browser and Artifact execution; [PRG-08](requirements.md#future-requirements) future-dated progress recovery; session lifecycle questions Q-32 and Q-33; Study missed again (approved, deferred); keeping option order (study screen).
- **Next milestone:** storage layer.

### DEF-03: a restored card could be rated again

| | |
|---|---|
| Found | Step 1.6.1 acceptance review; reproduced by a probe on the uncorrected engine |
| Defect | Answer a multiple-choice card, edit it, restore the original content: the pending rating was accepted, against the approved rule |
| Root cause | Eligibility only compared current content with what was answered |
| Correction | `noteCardChange` closes the pending rating when the change is made |
| Evidence | With the check removed from a scratch copy, 3 of the 45 tests fail; with it, all pass |
| Remaining | **Not validated in a production interface**, which does not exist. Every production card change must call `noteCardChange`; centralized handling and end-to-end tests are [required safeguards](engine.md#integration-expectations) |

This covers the logic only. The engine has not been run in a browser or an Artifact (outstanding: PV-04, PV-06), and no screen, storage or analytics uses it yet. PRG-01 on-screen session progress is not implemented, and keeping option order is left to the study screen.

## Required production validation

None of this is established by the design milestone: the design prototype simulates AI, storage and files.

| ID | To validate | Related |
|---|---|---|
| PV-01 | Real AI generation and topic relevance | GEN-01 to GEN-03, OBS-01 |
| PV-02 | Requested card count is met or the shortfall stated; distractor quality | GEN-03, STU-05, T-12 |
| PV-03 | Actual storage capacity and persistence | PLT-06, T-13 |
| PV-04 | Scheduling and analytics correctness in production code. Scheduling logic: [tested](#production-engine-step-161). Analytics and use in the app: outstanding | PRG-02 to PRG-07 |
| PV-05 | Import, export and data recovery with real files and storage | DCK-04, T-07, T-11 |
| PV-06 | Claude Artifact integration, including publication and duplication | PLT-02, PLT-07 |
| PV-07 | Accessibility audit, and testing on physical mobile devices | UX-01, UX-02 |
| PV-08 | Concurrency (two tabs or devices) and rate limits | T-13 |

Also still open: T-05 (second paid account, REL-01; Q-26 deferred until publication), T-06 and T-09.

## Platform limitations

| ID | Limitation | Basis |
|---|---|---|
| L-01 | No AI generation for anonymous visitors (accepted) | V07; F-05 |
| L-02 | On the original page, a signed-in Free visitor has no AI, personal storage or file download | User-reported; F-05, F-06, F-10 |
| L-03 | Existing copies may not receive updates automatically (accepted) | Architecture decision; update behaviour not tested |
| L-04 | AI use counts against the user's own plan and its limits | F-01 |
| L-05 | Stored data lives in the platform, not in git, and is lost if the Artifact holding it is deleted | F-13 |
| L-06 | No external network requests from the page | F-12 |

## Risks

| ID | Risk | Impact | Response |
|---|---|---|---|
| R-04 | 100 MB / 25,000-document ceiling per artifact (F-07) | Affects a heavily used workspace | One document per deck; cap history |
| R-05 | Platform rules are new, changing and inconsistently documented | Duplication or capabilities could stop working | Re-run duplication tests before each release; isolate platform calls |
| R-06 | Model-generated errors presented as facts | Learner harm, reputation | Review before save, uncertainty labels, sourced-only references |
| R-07 | Unpublish or delete destroys stored data | Irrecoverable loss | Never unpublish without export and approval |
| R-08 | Off-machine copy covers only what has been pushed | Loss of recent work | Push after each milestone; see playbook, Backup and recovery |
| R-09 | Old copies keep old defects, and data may be stranded | Users miss fixes | Export/import across versions; visible version number |
| R-10 | Duplication is an unfamiliar step | Visitors give up | Clear in-app instructions; test on phones |

R-01 (no AI by link) and R-02 (no storage by link) were observed and are handled by the duplication workflow. R-03 (no download) does not apply in a duplicate (V19).

## Sources (read 2026-12-21)

| Ref | Source |
|---|---|
| S1 | [Claude Code: Share session output as artifacts](https://code.claude.com/docs/en/artifacts) |
| S2 | [Help Center: Share artifacts](https://support.claude.com/en/articles/9547008-share-artifacts) |
| S3 | [Help Center: What are artifacts and how do I use them?](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them) |
| S4 | [Help Center: Artifacts admin guide (Team and Enterprise)](https://support.claude.com/en/articles/16994751-artifacts-admin-guide-for-team-and-enterprise-plans) |
| S5 | Artifact platform capability specification, runtime contract 0.2.111, as served to the Claude Code session. No public URL. |
| S6 | [Help Center: Use Explore to find and make your own artifacts](https://support.claude.com/en/articles/18944521-use-explore-to-find-and-make-your-own-artifacts) |

S1–S4 and S6 were read through an automated fetch and summary tool, so re-open the page before relying on exact wording.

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

Legacy chat artifacts had offered AI to external visitors (S2), but none can be created since 2026-09-16 (S3), so they were not an option.
