# Validation and feasibility

Result values: **Pass**, **Fail**, **Not Tested**. Evidence levels:

- **Documented**: stated by an official source. Not proof that it works for us.
- **Verified**: observed by us, with evidence. **Nothing is verified yet.**

## Sources (read 2026-12-21)

| Ref | Source |
|---|---|
| S1 | [Claude Code: Share session output as artifacts](https://code.claude.com/docs/en/artifacts) |
| S2 | [Help Center: Share artifacts](https://support.claude.com/en/articles/9547008-share-artifacts) |
| S3 | [Help Center: What are artifacts and how do I use them?](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them) |
| S4 | [Help Center: Artifacts admin guide (Team and Enterprise)](https://support.claude.com/en/articles/16994751-artifacts-admin-guide-for-team-and-enterprise-plans) |
| S5 | Artifact platform capability specification, runtime contract 0.2.111, as served to the Claude Code session. No public URL. |

S1–S4 were read through an automated fetch and summary tool, so re-open the page before relying on exact wording.

## Findings (all Documented, none Verified)

| ID | Topic | Finding | Source |
|---|---|---|---|
| F-01 | AI without API keys | A page declares the `sample` capability and calls Claude with no API key. The call spends the **viewer's** usage and asks their consent first. Input cap 256 KiB; no custom system prompt; calls are rate-limited. | S3, S5 |
| F-02 | Code vs chat artifacts | Since 2026-09-16, older chat ("legacy") artifacts can no longer be created; they had different publishing rules (public use, copy and save). Those rules must not be assumed for new artifacts. S1 does not compare the two, and does not document AI or database capabilities; those appear in S3 and S5. | S1–S3, S5 |
| F-03 | Deployment path | Claude Code publishes local HTML and supporting files to a claude.ai URL; republishing updates the same URL. Requires a `/login` session on a paid plan. Capabilities are declared per artifact. | S1, S5 |
| F-04 | Public sharing | A Pro owner can share with "Anyone with the link"; most such artifacts open without sign-in. New artifacts start private. Sharing is changed by the owner on claude.ai, not by the publishing tool. | S1, S2, S5 |
| F-05 | **AI for link visitors** | For link visitors outside the owner's organization, or signed out, "connected apps or Claude don't work". On Pro, "outside your organization" means anyone other than the owner. | S2 |
| F-06 | **Storage for link visitors** | The `db` store gives outside visitors read-only access at most; signed-out visitors get no data. Writing their own private area requires Contributor level, which link visitors do not get. | S5, S2 |
| F-07 | Storage for permitted users | Per-user private area `data/users/<id>/`, hidden from the owner under default rules. 100 MB and 25,000 documents **per artifact, shared by all users**; 256 KiB per document. | S3, S5 |
| F-08 | Free accounts | Cannot publish from Claude Code. Whether Free viewers can use storage is contradictory in S3 (text excludes Free, table includes it). | S1, S3 |
| F-09 | Cost | Publishing and viewer AI use add no charge to the owner; publishing sessions use the owner's plan usage. | S1, S3 |
| F-10 | Export / import | Page-initiated downloads are blocked; the `downloads` capability is unavailable to outsiders with the link. File inputs work; clipboard copy works from a click. | S1, S5 |
| F-11 | References | `sample` can run web search and return source URLs, where the view supports it. Uses more of the viewer's limits. Whether it affects link-sharing eligibility is not stated. | S5, S2 |
| F-12 | Page restrictions | No external `fetch`/XHR/WebSocket; scripts only from listed CDNs; no `alert`/`confirm`/`prompt`; 16 MiB+ pages need newer clients. `localStorage` may be missing or throw, and stays in one browser. | S1, S5 |
| F-13 | Privacy and data loss | Database rules are not encryption: the publisher can later loosen them and read stored data (less so for `data/users/`). Unpublishing or deleting the artifact permanently deletes its stored data. Retention policy (privacy.claude.com article 7996866) not yet read. | S2, S4, S5 |
| F-14 | Mobile | Artifacts can be viewed in mobile apps; sharing settings cannot be changed there. Whether `sample` and `db` work in the iOS/Android apps is not clearly stated. | S2, S3 |
| F-15 | GitHub as source of truth | Feasible: publishing reads local files, so git holds the source and the artifact is a deployment target. There is no built-in git sync. Stored user data is not in git. | S1 |

### Conflicts between sources

- S3 says people using an AI artifact "sign in with their Claude account and interact with their own instance". S2 says Claude features do not work for outside link visitors. S2 is specific to link sharing, so plan for S2 until tested.
- Free-plan storage (F-08).

## Risks

| ID | Risk | Impact | Response |
|---|---|---|---|
| R-01 | Public visitors cannot use AI generation (F-05) | GEN-*, DCK-03, AIQ-* fail for the LinkedIn audience | Prototype test T-03/T-04; decision Q-01 |
| R-02 | Public visitors cannot save to platform storage (F-06) | PLT-06 fails for visitors | Browser storage fallback; decision Q-02 |
| R-03 | Export via download unavailable to visitors (F-10) | DCK-04 degraded | Copy-to-clipboard export |
| R-04 | Shared 100 MB / 25,000-document ceiling (F-07) | Storage fills as users grow | Compact one-document-per-deck data; cap history |
| R-05 | Platform rules are new and changing (F-02) | Rework | Isolate platform calls behind adapters; re-check before release |
| R-06 | Model-generated errors presented as facts | Learner harm, reputation | Review before save, uncertainty labels, sourced-only references |
| R-07 | Unpublish or delete destroys stored data (F-13) | Irrecoverable loss | Never unpublish without export and approval |
| R-08 | No off-machine backup until a remote exists | Loss of work | See playbook, Backup and recovery |

## Prototype test plan

Scope is in [architecture.md](architecture.md#minimal-prototype). All results are Not Tested.

| ID | Persona and check | Result | Comment / evidence |
|---|---|---|---|
| T-01 | Owner, desktop: generate 3 cards | Not Tested | |
| T-02 | Owner: save, reload, deck persists (`db`) | Not Tested | |
| T-03 | Signed-out visitor, public link: app opens, sample deck works, generation status | Not Tested | |
| T-04 | Signed-in Free account, public link: generation and saving | Not Tested | |
| T-05 | Signed-in other paid account, public link: generation and saving | Not Tested | |
| T-06 | Visitor: browser storage survives reload | Not Tested | |
| T-07 | Visitor: export by copy, import by paste and file | Not Tested | |
| T-08 | Phone browser and Claude mobile app: layout, generation, storage | Not Tested | |
| T-09 | Web search returns source links, and public-link sharing stays available | Not Tested | |

Screenshots go in `docs/evidence/`. Remove names, email addresses and account details before committing: this repository is intended to be public.
