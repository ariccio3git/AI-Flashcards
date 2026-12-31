# Development roadmap

The authoritative order, scope and status of production development. Sequence approved by the product owner on 2026-12-23 ([decision](requirements.md#approved-decisions-2026-12-23-step-163-preparation)). Platform independence and Step 1.7 were [added the same day](requirements.md#approved-decisions-2026-12-23-platform-independence). Other documents link here instead of repeating it.

Requirement IDs: [requirements.md](requirements.md). Validation IDs (PV, T, E): [validation.md](validation.md). Each step needs its own assignment, and every publication its own approval.

## Public beta

**Released on 2026-12-29:** <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz> ([decision](requirements.md#approved-decisions-2026-12-29-milestone-20-closed), [results](beta-acceptance.md#results)). The rest of this section is the way there.

**Priority, approved 2026-12-27** ([decision](requirements.md#approved-decisions-2026-12-27-release-priority-and-study-screens)): a functional, Claude-powered public beta to share on LinkedIn, before ChatGPT work. One application for both stays the objective.

**Mandatory** (owner, 2026-12-27): AI generation, study guide upload, [Progress and reliable online saving](requirements.md#approved-decisions-2026-12-27-beta-requirements-and-claude-integration). **Decided 2026-12-28** (Q-65, [decisions](requirements.md#approved-decisions-2026-12-28-public-beta-q-65)): online-first, automatic compaction, risk-based validation. **Target:** January 8, 2027, subject to release readiness.

| Missing | Fact today |
|---|---|
| Private Artifact | [Exists](#private-claude-integration) since 2026-12-27, for the owner only. [Manual validation passed](claude-app-validation.md#results) |
| AI generation ([1.6.4](#164-ai-flashcard-generation)) and study guide upload ([1.6.5](#165-document-upload--importexport)), **mandatory** | Both [worked in the private Artifact](claude-app-validation.md#results), online, for the owner. [Accepted within the tested online scope](requirements.md#ux-refinements-and-study-experience-closed-2026-12-28) (2026-12-28) |
| Progress ([1.6.6](#166-progress--learning-analytics)), **mandatory** | [Built 2026-12-28](validation.md#progress-dashboard-step-166); [owner's checks passed](claude-app-validation.md#fifth-round-progress-dashboard) on a desktop and an iPhone, online. Milestone 17 [closed](requirements.md#approved-decisions-2026-12-28-milestone-17-closed) |
| Reliable online saving, **mandatory** | Save status, Retry and Export built; [owner's checks passed](claude-app-validation.md#seventh-round-results) on a desktop and an iPhone. Milestone 18 [closed](requirements.md#approved-decisions-2026-12-29-milestone-18-closed), [with limits](validation.md#save-status-checks-on-the-platform-milestone-18) |
| Automatic compaction, **mandatory** | [Run once on the platform](validation.md#stage-6-run-1-on-the-platform) in a test build, evidence accepted within its scope; Milestone 19 [closed](requirements.md#approved-decisions-2026-12-29-milestone-19-closed). [Activated](storage.md#activation-q-49) for the new Artifact on 2026-12-29 |
| Release build | Release candidate with UI-4 [built](validation.md#release-candidate-ui-4-and-activation-rehearsal) 2026-12-29, compaction [activated](validation.md#activation-of-automatic-compaction); [all checks passed](beta-acceptance.md#results), released |
| Link access and duplication (PV-06) | [Passed](beta-acceptance.md#results) with a signed-out visitor and one Free account |
| Offline study and offline recovery | **Deferred** (2026-12-28) |

### Proposed release gates [P]

**Historical. Replaced on 2026-12-29 by the accepted [acceptance plan](beta-acceptance.md);** this table is kept as background and shows the state of that time. Proposed 2026-12-28; the owner accepted none of it in this form. A "candidate" is not a deferral until the owner accepts it, one by one. Nothing here is newly passed. [What each PV covers](validation.md#required-production-validation).

| Gate | Proposed beta blocker | Candidate for deferral | Evidence today |
|---|---|---|---|
| PV-01 Real AI generation | One generation from a topic and from each guide type, on the release build in a duplicate | Measured relevance | Worked for the owner (V-02, V-03, V-05), on an earlier build |
| PV-02 Card count and distractors | Requested count met or the shortfall stated | Measured card and distractor quality | One deck's count unconfirmed |
| PV-03 Capacity and persistence | Work persists with compaction on; near a limit the app refuses clearly (simulated) | Filling the real store (PV10-G2) | Reopening and next day (V-07) |
| PV-04 Scheduling and analytics | Progress figures checked on desktop and iPhone | PRG-08 | Scheduling and analytics tested in simulation |
| PV-05 Recovery with real files | Export of unsaved work, and its return, on desktop and iPhone | Deck import and export (DCK-04, [passed for one small deck](claude-app-validation.md#ninth-round-import-and-export-dck-04), released 2026-12-30) | [Passed for the owner](claude-app-validation.md#seventh-round-results) (R-03, R-04) |
| PV-06 Publication and duplication | Link access, signed-out study, a duplicate with an empty private area, separation of users (PV10-G1) | None | Not tested with the application |
| PV-07 Devices and accessibility | All screens usable on desktop and a physical iPhone, also by keyboard | Full audit, screen readers, tablet, other browsers | V-08 passed, before Progress |
| PV-08 and PV-14 Several devices | Two devices study one deck with several saves in flight, in the app | Provoking rate limits (PV10-G3) | Test page (A2); live sync online (V-07) |
| PV-09 Synchronization | Follows PV-10 to PV-16 | None of its own | |
| PV-10 Storage adapter | Failed and unconfirmed saves shown truthfully, for the errors a test can cause | PV10-G2 to G6 (only simulated) | Basic checks passed |
| PV-11 Large library | A large, compacted library opens in the app on the iPhone | Loading near the storage limit | Test page (A7) |
| PV-12 Force-close in maintenance | Force-close during automatic compaction, in the app | During permanent deletion (stays locked) | Test page (H1); in the app, test build ([run 1](validation.md#stage-6-run-1-on-the-platform)) |
| PV-13 Interrupted saves | **Online:** closing or force-closing with unconfirmed work leaves nothing claimed as saved. TD-11 as far as that needs | Offline runs and long break (H4 to H6), with offline recovery | **Fail** on the iPhone: offline, and [online with saves held back](validation.md#td-11-interim-results-2026-12-27) (L2, 0 of 5). Later, online, [passed for the owner](validation.md#save-status-checks-on-the-platform-milestone-18) (R-05, R-06); cause unresolved |
| PV-15 Save status | The status is accurate and a confirmed save shows on the other device | None | [Passed for the owner](claude-app-validation.md#seventh-round-results), online and with short interruptions. During compaction: [2 desktop steps Not Tested](validation.md#stage-6-run-1-on-the-platform) |
| PV-16 Compaction activation | Stage 6 of the [maintenance test](validation.md#private-maintenance-test), in one session and for compaction only, final results for compaction, the owner's approval | Permanent deletion | Stages 1 to 5 passed; stage 6 [run once](validation.md#stage-6-run-1-on-the-platform), Incomplete, compaction evidence accepted |

**Also proposed as blockers, outside PV:**

- The save status with Retry and Export, and the notice for unsaved work of unknown origin (Q-52): without it such work stays unsent and unseen.
- Automatic compaction switched on in the application. TD-08 (a lock per platform) is built.
- A release build: no development flag, title or notice (UI-4).
- The owner's acceptance of the sample decks (Q-55), a check of which Claude plans and devices offer storage (R-12), and a duplication retest (R-05).
- The owner's decision on REL-01 (second paid account).

**Candidates for deferral, outside PV:** choosing between conflicting cards (Q-51), Flag incorrect card (Q-54), reset of unreadable progress, REL-02.

**Order matters for the date [P]:** the save status that stage 6 needs and the compaction evidence were accepted on 2026-12-29; release readiness was next. The beta was released the same day.

## Compaction readiness

As of 2026-12-29. **Complete, kept as a record: compaction was activated for Claude that day, by the owner's approval; items 6 and 7 ended with [checks 1 to 3](beta-acceptance.md#results), all Pass.** What was needed before, in order:

| # | Prerequisite | State |
|---|---|---|
| 1 | An accurate save status, validated on desktop and iPhone | **[Accepted](requirements.md#approved-decisions-2026-12-29-milestone-18-closed) 2026-12-29** |
| 2 | TD-08: a maintenance lock per platform | **[Built](validation.md#maintenance-locks-per-platform-td-08) 2026-12-29**, all locks closed |
| 3 | A way to run stage 6: the application itself, on a private test area, with automatic maintenance on | **[Built](validation.md#stage-6-test-build) and accepted 2026-12-29**, [in the test Artifact](validation.md#stage-6-build-in-the-test-artifact) |
| 4 | Owner decisions on how stage 6 is run | **[Decided](requirements.md#approved-decisions-2026-12-28-compaction-validation-and-publication) 2026-12-28:** one focused session, compaction only; extended-duration testing deferred |
| 5 | [Stage 6](validation.md#private-maintenance-test), one session, including PV-12 in the app | **[Run](validation.md#stage-6-run-1-on-the-platform) 2026-12-29: Incomplete** (12 Pass, 2 Not Tested, 0 Fail). [Accepted](requirements.md#approved-decisions-2026-12-29-milestone-19-closed) within its scope, no full repeat |
| 6 | Final validation (1.6.7) and the owner's [activation approval](storage.md#activation-q-49) | **Done** 2026-12-29, [within limits](beta-acceptance.md#compaction-what-activation-needed) |
| 7 | Release build: lock opened for Claude only, compaction and automatic upkeep switched on in the app, the package check adjusted; validated again, PV-11 included | **[Done](validation.md#activation-of-automatic-compaction)** 2026-12-29. PV-11 in the app is [deferred](beta-acceptance.md#deferrals) (D-b) |

**Calendar to January 8 [P], as planned then:** items 6 and 7 by January 4; January 5–7 spare for a failure and its retest. Items 1 to 5 were done by December 29, ahead of this plan.

## Sequence

| Stage | Work | Steps |
|---|---|---|
| A (done) | Early ChatGPT feasibility test | [FT-1](#ft-1-early-chatgpt-feasibility), before any production interface or AI generation |
| B (done) | Platform foundation and adapter contract tests | First part of [1.6.3](#platform-foundation-first) |
| C (public beta released) | Claude deployment | Rest of 1.6.3, then 1.6.4 to 1.6.8 |
| D (not started) | ChatGPT deployment | [1.7](#17-chatgpt-deployment) |

FT-1 passed on 2026-12-23. Stage B was [accepted](requirements.md#stage-b-acceptance-2026-12-23) the same day.

The table gives the current status. The sections of the single steps further down are records of their time.

| Step | Status |
|---|---|
| 1.6.1 Scheduling and mastery engine | **Complete at the engine level** (2026-12-22): [tested](validation.md#production-engine-step-161) in Node. In use in the application since 2026-12-27 |
| 1.6.2 Storage, synchronization and session persistence | **Accepted as an implementation checkpoint** (2026-12-23, [scope](requirements.md#step-162-checkpoint-acceptance-2026-12-23)), **not production-validated**: [178 of 178 tests](validation.md#production-storage-layer-step-162) passed against simulated storage. In use in the public beta; compaction is [on for Claude](storage.md#activation-q-49) since 2026-12-29, permanent deletion locked |
| [FT-1 ChatGPT feasibility test](#ft-1-early-chatgpt-feasibility) | **Complete, accepted as Pass** (2026-12-23), [within its limits](chatgpt-feasibility.md#result) |
| [1.6.3 Core Application & Artifact Integration](#163-core-application--artifact-integration) | Platform foundation (Stage B) [complete and accepted](#stage-b-result) (2026-12-23), in simulation; in use in the public beta since 2026-12-29. TD-03 and PV-10 [checked on the platform](#stage-c-checks) (2026-12-24), with limits. Early maintenance validation [ran](#early-maintenance-validation) the same day: stages 1 to 5 passed, offline recovery on the iPhone failed (TD-11). The [application shell, sample decks and My Decks](#application-shell-and-my-decks) are built and passed the owner's local acceptance test (2026-12-27). [Study screens](#study-screens) are built and tested locally the same day, and provisionally accepted by the owner. Design decisions approved, [technical dependencies](requirements.md#technical-dependencies) open |
| [1.6.4 AI Flashcard Generation](#164-ai-flashcard-generation) | [Generate and review](#generate-and-study-guides) built 2026-12-27, [worked with the real Claude](claude-app-validation.md#results) and provisionally accepted on 2026-12-28. Regenerating stored cards, flagging and measuring card quality are open |
| [1.6.5 Document Upload & Import/Export](#165-document-upload--importexport) | [Document upload](#generate-and-study-guides) built 2026-12-27; [worked on desktop and iPhone](claude-app-validation.md#results). Import, export and transfer: [released](beta-acceptance.md#update-with-import-and-export) 2026-12-30, tested on the platform with one small deck; not across platforms |
| [1.6.6 Progress & Learning Analytics](#166-progress--learning-analytics) | [Dashboard built](validation.md#progress-dashboard-step-166) 2026-12-28; [owner's checks passed](claude-app-validation.md#fifth-round-progress-dashboard), Milestone 17 [closed](requirements.md#approved-decisions-2026-12-28-milestone-17-closed). PRG-08 and removing a permanently deleted deck's history are open |
| [1.6.7 Production Validation](#167-production-validation) | Done for the public beta as far as the [acceptance plan](beta-acceptance.md) asks; the [deferrals](beta-acceptance.md#deferrals) are open |
| [1.6.8 Public Release](#168-public-release) (Claude) | **Public beta released** 2026-12-29, updated with import and export 2026-12-30. The repository is public since 2026-12-31 UTC; its [checklist](#repository-publication-checklist) is not complete (PLT-03, D-j) |
| [1.7 ChatGPT Deployment](#17-chatgpt-deployment) | Not started |

## FT-1: early ChatGPT feasibility

- **Scope:** a small private test: ChatGPT writes flashcards on the user's own plan, hands them to our software for checking, and the user reviews them, on a computer and an iPhone. Synthetic data only, throwaway code.
- **Specification:** [chatgpt-feasibility.md](chatgpt-feasibility.md#ft-1-cards-from-chatgpt-to-the-application).
- **Result:** Pass, accepted 2026-12-23 ([result and limits](chatgpt-feasibility.md#result)).
- **Still open:** the owner's decision on the ChatGPT route (Q-57), not needed before 1.7. The later tests FT-2 to FT-5 are proposed, before 1.7 is designed in detail.

## 1.6.3 Core Application & Artifact Integration

### Platform foundation first

Built before the screens (PLT-10, [D-11](architecture.md#platform-independence-d-11)):

- One small platform interface for sign-in, AI, storage, synchronization, files and deployment differences
- The general browser code now inside the Claude adapter moved out of it, without changing behaviour (TD-09)
- One set of adapter contract tests, run against the memory adapter and the Claude adapter, and later against the ChatGPT one

No other refactoring, and no ChatGPT adapter in this step.

#### Stage B result

**Complete, accepted by the product owner on 2026-12-23** ([scope](requirements.md#stage-b-acceptance-2026-12-23)). Everything ran locally against simulated storage ([results](validation.md#platform-foundation-step-163-stage-b)).

| Part | Result |
|---|---|
| Contract tests | [One set](storage.md#contract-tests) for the memory adapter, the Claude adapter and any later one |
| Contract text | [Error codes and sort key](storage.md#adapter-contract) written down |
| Shared browser helpers | `onResume` and `scopeOf` moved unchanged; user identifiers are the same |
| Platform object | [Interface](architecture.md#platform-interface) for Claude and in memory. AI and files are only marked, not built |
| Boundary check | [Automated](architecture.md#platform-boundaries) |

**Differs from the proposal:** it said that a document without `k` is left out of the Claude adapter's lists. That holds only for collections longer than one page ([details](storage.md#sort-key)).

**Not included, still open:** the transfer file (TD-07), the data-layer additions TD-01 to TD-06, and `private-test.js`, which opens only the Claude adapter (rest of TD-09). A maintenance lock per platform (TD-08) was added on 2026-12-29.

#### Stage C checks

TD-03 and PV-10 ran on 2026-12-24 in one private Artifact and were [accepted](requirements.md#stage-c-acceptance-2026-12-24) ([results](validation.md#stage-c-time-reference-and-real-adapter-step-163)).

| Check | Result | Still open |
|---|---|---|
| TD-03 | Feasible, by observation; undocumented | Production design; TD-04 before Q-56 can be built |
| PV-10 | Basic checks passed on the real platform | PV10-G1 to G6 |

**Sequence set by the product owner on 2026-12-24.** Each step needs its own assignment.

1. **TD-10 by itself: implementation [accepted](requirements.md#td-10-acceptance-2026-12-24) on 2026-12-24.** The outbox's [clock dependency](storage.md#device-clock-in-the-outbox) is corrected. Repeats passed on the platform; [sleep and a real clock change](validation.md#outbox-retry-timing-td-10) are Not Tested.
2. **Done:** prepare [early maintenance validation](#early-maintenance-validation): the small test page for stages 1 to 5, with PV-11 and PV-12. It keeps its evidence [outside the browser](validation.md#lost-evidence) and includes the checks for [restore against permanent deletion](validation.md#restore-against-permanent-deletion).
3. **Done, with one Fail:** test that page in simulation, then [run it](validation.md#early-maintenance-validation-step-163) with separate approval.

TD-04 can be examined locally at any time. It is needed before Q-56, not before the maintenance test.

**Late deletion marker:** [corrected](storage.md#restore-against-permanent-deletion) on 2026-12-24, before step 2, and passed in the platform run. [Accepted](requirements.md#acceptance-of-the-permanent-deletion-safeguards-2026-12-24) as an implementation the same day.

**Still open:** TD-11, first of all ([interim diagnosis results](validation.md#td-11-interim-results-2026-12-27), L5 never completed); H4 to H6 (sleep, a real clock change, offline study overnight with Restore). The Artifacts of Stage C and of both maintenance runs were [deleted on 2026-12-30](validation.md#artifact-cleanup-227), with the owner's approval. Both maintenance locks stay on.

#### Application shell and My Decks

Built on 2026-12-27, tested locally ([evidence](validation.md#application-shell-and-my-decks-step-163)), and [passed the owner's local acceptance test](validation.md#owners-local-acceptance-test) the same day (checkpoint `fa32c20`). Local validation only.

| Built | Not built yet |
|---|---|
| Shell, navigation, appearance (UX-01 to UX-03, UX-05, UX-06, D-08) | Study ([built afterwards](#study-screens)) |
| Three sample decks of 15 cards, to browse (Q-55) | Studying them (the same) |
| Create, rename, delete, search and sort decks; add, edit and delete cards (DCK-01, DCK-02, DCK-05) | Save status and recovery screens (TD-11), Q-51, Q-52 |
| Deleted decks with Restore (Q-50), as the delete dialog promises it | Its states that only permanent deletion can cause, which is locked |
| Generate and Progress placeholders, landing page (Q-53) | Flag incorrect card (Q-54), Rule 3 (TD-06), reset of unreadable progress, PRG-08 |

#### Study screens

Built on 2026-12-27 against simulated storage, as [approved](requirements.md#approved-decisions-2026-12-27-release-priority-and-study-screens) while TD-11 is unresolved. **Local validation only** ([evidence](validation.md#study-screens-step-163)). [Provisionally accepted](requirements.md#approved-decisions-2026-12-27-generation-and-document-upload) by the owner the same day, without claiming that every manual test was done.

| Built | Not built yet |
|---|---|
| Classic, Reverse and Multiple choice; ratings; all cards or due today (STU-01 to STU-04) | Flag incorrect card (Q-54) |
| Personal and sample decks; sample study is kept in memory only (UX-04, PLT-08, D-02) | Save status and recovery screens (TD-11) |
| Pause, resume, Finish Session, End Session (STU-06, Q-39) | Reset of unreadable progress; choosing between conflicting cards (Q-51) |
| Session progress and recall, deck recall, results, Study missed again (PRG-01, PRG-02, Q-31) | Study history and the Progress dashboard (1.6.6) |
| Equivalent answer options left out of multiple choice (Rule 3, TD-06) | Progress dated in the future (PRG-08) |

#### Private Claude integration

Prepared on 2026-12-27 ([package](../deploy/claude/README.md), [evidence](validation.md#claude-package-private-development-build)). In a [private Artifact](validation.md#private-publication) since the same day. **Milestone closed on 2026-12-28:** the owner reported the manual validation as passed ([results and limits](claude-app-validation.md#results)). This does not complete production validation.

| Order | Gate | State |
|---|---|---|
| 1 | Package with the Claude start file, tested locally under the documented limits | Done |
| 2 | New private Artifact, with the owner's approval | Done ([evidence](validation.md#private-publication)) |
| 3 | [Manual validation](claude-app-validation.md) on desktop and iPhone, with the pending design decisions | Done ([results](claude-app-validation.md#results)) |
| 4 | Owner's decision on Generate | Provisionally accepted, with Study, subject to the improvements below |
| 5 | Owner's decision on what remains for the beta (Q-65) | [Decided](requirements.md#approved-decisions-2026-12-28-public-beta-q-65) 2026-12-28; the [release gates](#proposed-release-gates-p) are proposed |

#### Approved UX improvements

[UI-1 to UI-8](requirements.md#approved-decisions-2026-12-28-manual-validation-and-ux-improvements), approved on 2026-12-28. **Built the same day, except UI-4** ([evidence](validation.md#ux-improvements-ui-1-to-ui-8)); **in the private Artifact** since the same day, with the owner's approval ([evidence](validation.md#private-update)). Later rounds added UI-9 to UI-14; the milestone is [closed and accepted](requirements.md#ux-refinements-and-study-experience-closed-2026-12-28) (2026-12-28). UI-4 waits for the save status, and so for TD-11.

**Gates that remain**

| Gate | Blocks |
|---|---|
| TD-11: cause established, and an owner decision on what the app promises about offline work. [Narrowed 2026-12-28](requirements.md#approved-decisions-2026-12-28-public-beta-q-65): the beta is online-first, so the investigation needs to cover online use | The save status and recovery screens, and any statement that offline work is safe (approved 2026-12-24). The application shell, sample decks, My Decks and, since 2026-12-27, the study screens may be built before |
| PV-13 to PV-15 in the application; TD-10 on sleeping devices | Completion of 1.6.3 |
| Stage 6 of the [private maintenance test](validation.md#private-maintenance-test), TD-08, final validation in 1.6.7 and the owner's approval ([activation gate](storage.md#activation-q-49)) | Opening either maintenance lock |

Before release also: PV10-G1 with PV-06, and an owner decision on how the other five untested PV-10 scenarios are accepted or covered.

**In scope**

- Production application shell and navigation, with the approved design and appearance (UX-01 to UX-03, UX-05, UX-06, D-08)
- Three sample decks of 15 cards and anonymous study (UX-04, PLT-08, Q-55)
- My Decks and manual card management (DCK-01, DCK-02, DCK-05)
- The approved study modes and assessment behaviour (STU-01 to STU-05), including the [answer-option checks not yet built](storage.md#other-limitations)
- Mastery, due counts, session progress and session accuracy where the approved deck and study screens show them (PRG-01 to PRG-04)
- Session persistence and cross-device resumption (STU-06, PLT-09)
- Storage integration (PLT-06), accurate save status, and recovery of unsaved work with Retry and Export
- Unsaved work of unknown origin (Q-52), card conflict resolution (Q-51) and deleted decks with restore (Q-50)
- Finish Session and End Session (Q-39); Study missed again and Flag incorrect card with correction by hand (Q-54)
- Progress dated in the future (PRG-08, Q-56), after TD-04 is settled (TD-03 is [feasible by observation](#stage-c-checks))
- Detection of duplicate answer options (Rule 3)
- Generate and Progress as placeholders, in private development builds only; signed-in users land on My Decks (Q-53)
- Private Artifact integration and validation, including [early maintenance validation](#early-maintenance-validation)

**Excluded:** AI generation, direct document upload, general deck import and export, the Progress dashboard. Export of unsaved work for recovery stays in scope.

**Depends on:** the platform foundation, before the interface is built; the [technical dependencies](requirements.md#technical-dependencies); approval to publish each private Artifact.

**Validation**

| Check | Notes |
|---|---|
| PV-10, PV-13, PV-14, PV-15 | In the private application, on a laptop and a physical iPhone. PV-10's basic checks [passed](#stage-c-checks) on the test page |
| PV-03, PV-11 | Capacity, persistence and a large library. Early, because a failure would change the storage design |
| PV-12, PV-16 | Trial of the maintenance functions: [below](#early-maintenance-validation) |
| PV-04, in part | Scheduling as used by the application; DEF-03 end to end |
| PV-05, in part | Recovery export with a real file |
| PV-06, in part | Private loading only |
| PV-07, in part | The screens built in this step |
| T-06, T-13 | Browser storage for unsaved work; real write rate and failure behaviour |
| Appearance button and the viewer's own theme | [Not tested](design.md#appearance-control) |

**Anonymous access cannot be fully validated in a private Artifact**, because signed-out visitors cannot open one. In this step it is checked only locally; the rest is in 1.6.7.

### Early maintenance validation

Storage and maintenance carry the highest risk, so they are tested as early as practical, not left to 1.6.7. **Synthetic data only.**

1. **Stages 1 to 5 of the [private maintenance test](validation.md#private-maintenance-test), PV-11 and PV-12 passed on 2026-12-24** on a [test page](../feasibility/maintenance-harness/README.md) ([results](validation.md#early-maintenance-validation-step-163)). A first run had [failed in A4](../feasibility/maintenance-harness/README.md#run-1). In the same run, offline recovery on the iPhone failed ([TD-11](validation.md#offline-recovery-failure-on-the-iphone-td-11)).
2. Stage 6 was planned over several days of ordinary study. Since 2026-12-28 it is [one focused session, compaction only](requirements.md#approved-decisions-2026-12-28-compaction-validation-and-publication), [run on 2026-12-29](validation.md#stage-6-run-1-on-the-platform).
3. If a stage fails, stop and resolve it before building more on the affected behaviour.

**A pass here unlocks nothing.** Compaction and permanent deletion stay locked on real data until the [activation gate](storage.md#activation-q-49) in 1.6.7.

## 1.6.4 AI Flashcard Generation

- **Scope:** the Claude generation adapter behind the platform interface, with a shared review list; AI-assisted checks that answer options do not mean the same (Rule 3); the final Generate page and landing behaviour (Q-53, Rule 1); GEN-01 to GEN-03; AI-written answer options (STU-05); regenerating cards (DCK-03); AI quality (AIQ-01 to AIQ-06).
- **Depends on:** 1.6.3; whether search returns usable links (T-09) for AIQ-04.
- **Validation:** PV-01, PV-02, T-09, T-12.

### Generate and study guides

Built on 2026-12-27 ([decision](requirements.md#approved-decisions-2026-12-27-generation-and-document-upload), [evidence](validation.md#generate-and-study-guides-steps-164-and-165)). The AI in these tests was simulated; the real one was [tried by hand](claude-app-validation.md#results) afterwards.

| Built | Not built yet |
|---|---|
| Cards from a topic, pasted notes, or a PDF, DOCX or TXT study guide (GEN-01, GEN-02, GEN-04) | Links to sources (AIQ-04, T-09) |
| Count, difficulty, answer detail, subtopic focus; shortfall stated, missing cards on request (GEN-03) | Starting from a deck's own page |
| Wrong answers for each question (STU-05), and an optional AI check of their meaning (Rule 3) | Wrong answers written by AI for cards added by hand (Q-13) |
| Hints on duplicates, ambiguity, unsupported passages, giveaways; confidence (AIQ-01, AIQ-03, AIQ-06) | Flag incorrect card (Q-54, AIQ-05) |
| Review: edit, remove, regenerate with a reason, restore; then a new or an existing deck (AIQ-02, DCK-03) | Regenerating a card that is already in a deck (rest of DCK-03) |
| New signed-in users start at Generate (Rule 1) | Keeping unfinished reviews over a reload |

## 1.6.5 Document Upload & Import/Export

- **Scope:** document upload (GEN-04), [built](#generate-and-study-guides) and mandatory for the public release; export and import of decks and the whole library (DCK-04, A-05), with the same file for the whole-workspace transfer (PLT-11): **[designed and approved](import-export.md) 2026-12-30, steps 1 to 4 (file format, workspace, card conflict screen of Q-51, export and import screens) built, [released](beta-acceptance.md#update-with-import-and-export) the same day** ([sequence](import-export.md#implementation-sequence)). Checked here between two workspaces, and across platforms in 1.7.
- **Excluded:** scanned PDFs, handwriting, image extraction.
- **Depends on:** the generation workflow of 1.6.4, which the extracted text feeds; for upload on the platform: a private Artifact, to check file selection and the [PDF reader](architecture.md#study-guides-gen-04) there and on the iPhone.
- **Validation:** PV-05, T-07, T-11, and GEN-04 with real files on desktop and iPhone.
- **Test documents:** automated tests use made-up files. The owner's sample study guide is for private testing only: it never goes into the repository or the published sample decks.

## 1.6.6 Progress & Learning Analytics

- **Mandatory for the public beta** (owner, 2026-12-27).
- **Scope:** the Progress dashboard, study history, date filters, deck and overall recall (PRG-02, PRG-05 to PRG-07); how the dashboard presents future-dated progress (PRG-08); removing a permanently deleted deck's history, once permanent deletion is active.
- **Depends on:** 1.6.3 for recorded study; 1.6.5 to check that imports do not count history twice.
- **Validation:** the analytics part of PV-04.

## 1.6.7 Production Validation

Final validation of the complete application **on Claude**. Its results do not count for ChatGPT. Earlier results count where the behaviour has not changed since.

- PV-01 to PV-16: close what is open, and recheck what later steps changed.
- Public access, signed-out study and duplication (PV-06). This needs link sharing, with its own approval.
- Full accessibility audit and physical devices (PV-07).
- **Activation gate:** final PV-16 results, then the owner's explicit approval, separately for compaction and for permanent deletion. Unlocking changes the code, so the unlocked build is checked again before release.

## 1.6.8 Public Release

- **Scope:** publish the application (PLT-02, PLT-04) and make the repository public (PLT-03), each with its own approval.
- **Depends on:** 1.6.7; study guide upload (GEN-04) working on the platform, on desktop and iPhone; no placeholder left; the owner's acceptance of the sample decks (Q-55); a check of which Claude plans and devices offer storage ([R-12](validation.md#risks)); compaction accepted and active, because [the document limit is otherwise reached in months](storage.md#measured-cost); permanent deletion accepted (Q-49); the owner's decision on REL-01 (T-05, Q-26); a duplication retest (R-05).

### Final release checklist

Also for the public beta. More items may be added when the release is prepared.

- [x] **Clean up test Artifacts** (owner, 2026-12-28): [11 deleted on 2026-12-30](validation.md#artifact-cleanup-227), each approved by the owner, after their evidence was archived within accepted limits. The exceptions in the [permission hook](workflow-optimization.md#configuration-changes) are removed. **Never delete the public beta** (R-07).

### Repository publication checklist

From the [audit of 22.2](validation.md#repository-security-and-privacy-audit-222). All were meant to be done before the repository is made public (PLT-03), except where stated. **The owner made it public on 2026-12-31 UTC, before they were complete** ([record](validation.md#final-security-verification-2282-2283)); the open items stay open. The [parts of Milestone 22](requirements.md#approved-decisions-2026-12-30-milestone-22-scope) are assigned one by one.

- [x] **GitHub settings** (owner): collaborators, deploy keys, connected apps, webhooks, Actions settings and secrets, releases, branch rules: [reported by the owner](validation.md#final-security-verification-2282-2283) (2026-12-31 UTC)
- [x] **Account email privacy** (owner): "Keep my email addresses private" and "Block command line pushes that expose my email" are on, reported by the owner (2026-12-31 UTC)
- [x] **Global Git email** (owner): set to the GitHub `noreply` address with the owner's approval, and [checked](validation.md#final-security-verification-2282-2283) (2026-12-31 UTC)
- [x] **Third-party notices** in the repository: [all components found](validation.md#third-party-code-in-pdfjs) (2026-12-30)
- [x] **Notices in the beta:** [published](validation.md#the-beta-artifact) 2026-12-31 UTC and accepted by the owner (22.8.1)
- [x] **Feasibility prototype:** its data reviewed and archived, then [deleted](validation.md#artifact-cleanup-227) in 22.7 (2026-12-30)
- [x] **Internal documents:** [reviewed and corrected](#presentation-of-the-documents-p) in 22.4 (2026-12-30); test-instructions.md marked as history in 22.7
- [ ] **Push workflow:** every push needs the owner's approval. [Built and tested locally](validation.md#public-push-workflow-2284) (22.8.4, 2026-12-31 UTC); accepted by ChatGPT; the first real push is outstanding
- [x] **Soundtrack of the demonstration video:** AI-generated for it, [source and terms recorded](validation.md#visual-demonstration-materials-225) (2026-12-30)
- [x] **Pictures and diagram on GitHub, signed in:** [passed for the owner](validation.md#visual-demonstration-materials-225) (2026-12-30)
- [ ] **Pictures and diagram on GitHub, signed out:** right after publication
- [x] **Video player in the README, signed in:** [passed for the owner](validation.md#visual-demonstration-materials-225) (M-05A to M-05C, 2026-12-30)
- [ ] **Video player in the README, signed out** (publication gate, right after the repository is public and before the LinkedIn project goes online): the same check in a private browser window. If it fails, first upload the video again to the then public repository, with the owner's approval, and use the new address; only if that fails too, keep just the download
- [ ] **LinkedIn project** ([text and media approved](beta-acceptance.md#linkedin-project)): publish after the final launch approval, with the repository public
- [x] **Commits since `916b210`** checked for secrets and personal data: [none found](validation.md#final-security-verification-2282-2283), up to `5226429`, after publication. Later commits need their own check
- [ ] **Fresh clone** of the final commit passes `npm test` (22.8)
- [x] **The owner's decision** to make the repository public: carried out by the owner in person, ahead of 22.9. The final launch approval is still to come
- [x] **Right after publication:** secret scanning and push protection are on, with no open alerts, reported by the owner (2026-12-31 UTC)
- [ ] **Repository viewed signed out** by the owner

### Presentation of the documents [P]

Review of 22.4, 2026-12-30. ChatGPT accepted the README, subject to two minor corrections, made the same day. No evidence or decision was deleted, and headings keep their names, because hundreds of links point to them.

| # | Document | Change | State |
|---|---|---|---|
| 1 | [storage.md](storage.md), [architecture.md](architecture.md), status tables above, [storage-analytics.md](storage-analytics.md), [claude-app-validation.md](claude-app-validation.md) | Status lines older than the beta corrected | Done |
| 2 | [validation.md](validation.md) | Summary at the top | Done |
| 3 | [requirements.md](requirements.md) | Index of the decisions by milestone | Done |
| 4 | [Proposed release gates](#proposed-release-gates-p), [compaction readiness](#compaction-readiness) | Marked as history where they are | Done. Moving them to the end: not done, for the owner to decide |
| 5 | [workflow-optimization.md](workflow-optimization.md) | First line says that it is an internal record | Done |
| 6 | [project-playbook.md](project-playbook.md#backup-and-recovery) | Note on the local backup shortened | Done |
| 7 | [test-instructions.md](test-instructions.md) | Mark as history | Done in 22.7 |
| 8 | Links to private Artifacts | One sentence in [validation.md](validation.md) | Done. Since 22.7 the Artifacts are deleted, and the links lead to the [record](validation.md#artifact-cleanup-227) |
| 9 | [handoff](handoff-public-beta.md), [CLAUDE.md](../CLAUDE.md) | None: they show how the work is directed | Kept |

**Pictures and video (22.5).** In the README since 2026-12-30: the Progress dashboard and the video (player and download) under the introduction, three pictures under Features. Files are in `docs/images/` and `docs/video/`; made-up or sample decks only, no account names, with alternative text ([check](validation.md#visual-demonstration-materials-225)). ChatGPT's QA: Conditional Pass; corrections made. Closed by the owner 2026-12-30.

**GitHub page (owner):** a description, the beta's link and topics. Suggested description: "Flashcard app in Claude: AI card generation, spaced repetition, multi-device sync and progress analytics. Public beta."

## 1.7 ChatGPT Deployment

- **Scope:** the ChatGPT adapters and deployment (PLT-12), reusing the shared core, storage logic and interface; transfer between Claude and ChatGPT (PLT-11); validation; release.
- **Excluded:** live synchronization between platforms; a separate desktop application.
- **Depends on:** the owner's choice of route; owner decisions on hosting, sign-in, privacy, retention and eligibility (Q-57 to Q-61, Q-63), before anything is hosted or any public user's data is stored; the platform interface from 1.6.3; 1.6.8, unless the owner decides to overlap them.
- **Validation:** the adapter contract tests; then storage, synchronization, conflicts, recovery, capacity, user isolation, accessibility and iPhone **again on this platform** ([rule](storage.md#other-platforms)); transfer in both directions with synthetic data. Maintenance needs its own trial and its own approval.
- **Release:** its own approval, with any platform review, policy and cost shown first.

## Open decisions

Statements: [requirements.md](requirements.md#open-questions).

| ID | Needed before |
|---|---|
| Q-57 to Q-61, Q-63 | 1.7 design and hosting |
| Q-62 | Any paid feature |
| ~~Q-64~~ | Closed 2026-12-30: the transfer uses the [import and export file](import-export.md) |
| Q-26 | 1.6.8 |

## What is not repeated

The closed [sync feasibility tests](sync-feasibility.md#results), the 14 cross-device checks and the 51 prototype passes are not run again. Three things are still needed and are not repetition:

- **E18 is only partially validated:** all facts were kept, but two compactions never demonstrably overlapped. Stage 4 of the maintenance test must try to show it.
- **E17** simulated its interruptions; a real force-close is PV-12.
- **Duplication** is retested before each release (R-05).
