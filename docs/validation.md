# Validation and feasibility

Result values: **Pass**, **Fail**, **Not Tested**. Evidence levels:

- **Documented**: stated by an official source. Not proof that it works for us.
- **Verified**: observed by us. The scope of each observation is stated.

## Current state (2026-12-21)

| Capability | State |
|---|---|
| Card validation, flip, navigation, deck round trip | Verified locally |
| Browser storage save and reload | Verified locally (Edge, `file://`). **Not** verified inside an Artifact |
| Page behaviour on AI, storage and download success and refusal | Verified locally against a **simulated** `claude` object |
| Private Artifact created with `sample`, `db`, `user`, `downloads` declared | Verified (platform service) |
| Storage rule: `view` level cannot write its own private area | Verified (platform service, role-limited call by the owner) |
| Native AI generation | **Requires published-environment testing**, including by the owner |
| `db` save and reload from the page, download, clipboard inside the Artifact | **Requires published-environment testing** |
| Anything seen by an external visitor | **Requires published-environment testing** |

No capability has failed in testing. Claude Code had no browser access to the claude.ai page, so nothing that needs the page running there has been run.

Prototype (private, owner only): <https://claude.ai/artifact/RoQkN852vqq5AzdoVevJwU>, version `1797888576-3f8e`, runtime contract 0.2.111.

## Local test results

`npm test`, Node 26, headless Microsoft Edge: **15 of 15 Pass**.

| Group | Covers | Result |
|---|---|---|
| Core (5) | Response validation, prompt quoting, deck round trip and rejection | Pass |
| Browser, no Claude (5) | Unavailable features disabled and labelled; sample deck; browser storage across reload; clipboard reports its outcome; no sideways scroll at 360, 768, 1280 px | Pass |
| Browser, simulated Claude (4) | Generate, save, reload, download; invalid reply; refusals shown; `null` capabilities | Pass |

The clipboard write was **blocked** on `file://` in headless Edge, and the page fell back to selecting the text. That says nothing about the Artifact frame.

## Platform service check

Run with the database tools against the prototype, using a temporary record that was then deleted.

| Call | Level | Outcome |
|---|---|---|
| Write `data/users/<owner id>/rule-check` | `view` | Refused (not found) |
| Same write | `interact` | Succeeded |
| Read it | `view` | Succeeded |

This confirms the rule. That an outside link visitor is placed at `view` is still only Documented (F-06).

## Published-environment tests

How to run them: [test-instructions.md](test-instructions.md).

| ID | Persona and check | Result | Comment / evidence |
|---|---|---|---|
| T-01 | Owner: generate 3 cards, flip | Not Tested | |
| T-02 | Owner: save to Claude storage, reload, load | Not Tested | Rule level checked, page path not run |
| T-03 | Signed-out visitor: opens, sample deck, generation status | Not Tested | |
| T-04 | Free account: generation and saving | Not Tested | |
| T-05 | Other paid account: generation and saving | Not Tested | |
| T-06 | Visitor: browser storage survives reload | Not Tested | |
| T-07 | Download and copy export, owner and visitor | Not Tested | |
| T-08 | Smartphone browser and Claude app | Not Tested | |
| T-09 | Web search returns source links | Not Tested | Not in this prototype |
| T-10 | Signed-in visitor makes their own copy; AI and storage in the copy | Not Tested | |

Screenshots go in `docs/evidence/`. Remove names, email addresses and account details before committing: this repository is intended to be public.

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

## Findings (Documented)

| ID | Topic | Finding | Source |
|---|---|---|---|
| F-01 | AI without API keys | A page declares `sample` and calls Claude with no API key. The call spends the **viewer's** usage and asks their consent first. Input cap 256 KiB; no custom system prompt; rate-limited. | S3, S5 |
| F-02 | Code vs chat artifacts | See the comparison below. | S1–S3, S5 |
| F-03 | Deployment path | Claude Code publishes local HTML and supporting files to a claude.ai URL; republishing updates the same URL. Requires a paid plan. | S1, S5 |
| F-04 | Public sharing | A Pro owner can share with "Anyone with the link"; most such artifacts open without sign-in. New artifacts start private. The owner changes sharing on claude.ai. | S1, S2, S5 |
| F-05 | **AI for link visitors** | For link visitors outside the owner's organization, or signed out, "connected apps or Claude don't work". On Pro, "outside your organization" means anyone other than the owner. | S2 |
| F-06 | **Storage for link visitors** | Outside visitors get read-only access to `db` at most; signed-out visitors get no data. | S5, S2 |
| F-07 | Storage for permitted users | Private area `data/users/<id>/`. 100 MB and 25,000 documents **per artifact, shared by all users**; 256 KiB per document. | S3, S5 |
| F-08 | Free accounts | Cannot publish from Claude Code. Whether Free viewers can use storage is contradictory within S3. | S1, S3 |
| F-09 | Cost | Publishing and viewer AI use add no charge to the owner. | S1, S3 |
| F-10 | Export | Page-initiated downloads are blocked; the `downloads` capability is unavailable to outsiders. Clipboard writes work from a click. | S1, S5 |
| F-11 | References | `sample` can run web search and return source URLs where the view supports it. | S5 |
| F-12 | Page restrictions | No external `fetch`; scripts only from listed CDNs; no `alert`/`confirm`/`prompt`. `localStorage` may be missing or throw, and stays in one browser. | S1, S5 |
| F-13 | Privacy and data loss | Database rules are not encryption. Unpublishing or deleting permanently deletes stored data. | S2, S4, S5 |
| F-14 | Mobile | Artifacts can be viewed in mobile apps; sharing settings cannot be changed there. `sample` and `db` in the apps are not clearly stated. | S2, S3 |
| F-15 | GitHub as source of truth | Feasible: publishing reads local files. No built-in git sync. Stored user data is not in git. | S1 |
| F-16 | **Visitor's own copy** | Explore lets any signed-in plan "Make your own version", and one passage says a signed-in viewer of a publicly shared artifact can copy it. Whether this applies to a Pro owner's link, and whether AI and storage work in the copy, is not stated. | S6 |

## Legacy chat artifacts compared with new artifacts

For external visitors the documented capabilities **do differ materially**, but the legacy behaviour is not available to this project.

| External visitor | Legacy published chat artifact | New artifact (Claude Code or current chat) |
|---|---|---|
| Open without an account | Yes (S2) | Yes, for most (S2) |
| AI features | Offered after sign-up, on the visitor's own usage (S2) | Does not work by link (S2). Conflicting: S3 says users "sign in … and interact with their own instance", and S6 says some public artifacts let signed-in viewers use Claude |
| Persistent storage | Published artifacts only, 20 MB text (S3); visitor writes not stated | Read at most (S2, S5, S6) |
| Copy to own account | Yes, on consumer plans (S2) | Unclear (F-16) |
| Can still be created | **No**, not since 2026-09-16 (S3) | Yes |

Whether an existing legacy artifact can have its code replaced is not stated. It only matters if the owner has one; see Q-07.

## Risks

| ID | Risk | Impact | Response |
|---|---|---|---|
| R-01 | Link visitors cannot use AI generation (F-05) | GEN-*, DCK-03, AIQ-* fail for the LinkedIn audience | T-03 to T-05, T-10; decision Q-01 |
| R-02 | Link visitors cannot save to platform storage (F-06) | PLT-06 fails for visitors | Browser storage (T-06); decision Q-02 |
| R-03 | No file download for visitors (F-10) | DCK-04 degraded | Copy-to-clipboard export (T-07) |
| R-04 | Shared 100 MB / 25,000-document ceiling (F-07) | Storage fills as users grow | One document per deck; cap history |
| R-05 | Platform rules are new, changing and inconsistent (F-02) | Rework | Test rather than assume; isolate platform calls |
| R-06 | Model-generated errors presented as facts | Learner harm, reputation | Review before save, uncertainty labels, sourced-only references |
| R-07 | Unpublish or delete destroys stored data (F-13) | Irrecoverable loss | Never unpublish without export and approval |
| R-08 | No off-machine backup until a remote exists | Loss of work | See playbook, Backup and recovery |
