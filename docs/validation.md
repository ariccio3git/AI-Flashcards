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

## Coverage by persona

| ID | Persona and check | Result | Basis |
|---|---|---|---|
| T-01 | Owner: generate and flip | Pass | V01–V05 |
| T-02 | Owner: save to Claude storage and restore | Pass | V01–V05 |
| T-03 | Anonymous: opens, samples work, generation status | Pass for access and samples; no AI | V06–V08, V17 |
| T-04 | Free account: generation and saving | Fail on original; Pass in duplicate | Table above |
| T-05 | Separate paid account | Not Tested | |
| T-06 | Visitor browser storage survives reload | Not Tested | |
| T-07 | Export: download and clipboard | Owner Pass; Free duplicate download Pass; visitor clipboard Not Tested | V01–V05, V19 |
| T-08 | Smartphone browser and Claude app | Not Tested | |
| T-09 | Web search returns source links | Not Tested | Not in the prototype |
| T-10 | Own copy: AI and storage | Pass (Free account) | Table above |

## Remaining validation

| ID | To check | Why it matters |
|---|---|---|
| T-08 | Phone: open the link, study, sign in, duplicate, generate | PLT-04, UX-01; LinkedIn visitors are often on phones |
| T-05 | Second paid account: duplicate, generate, save | PLT-07 |
| T-07 | Clipboard export for a visitor and in a duplicate | DCK-04 fallback |
| T-11 | Import a previous export, including into a newer copy | A-05; import is not built yet |
| T-12 | Long pasted material, larger card counts, and a Free account's usage limit | GEN-02, GEN-03 |
| T-09 | Web search: source links, and whether declaring it affects public sharing or duplication | AIQ-04 |
| T-06 | Browser storage in the Artifact | Only needed if the design uses it |

How to run them: [test-instructions.md](test-instructions.md).

## Automated and service checks

`npm test`, Node 26, headless Microsoft Edge: **15 of 15 Pass** on the prototype.

| Group | Covers |
|---|---|
| Core (5) | Response validation, prompt quoting, deck round trip and rejection |
| Browser, no Claude (5) | Unavailable features disabled and labelled; sample deck; browser storage across reload on `file://`; clipboard reports its outcome (it was blocked there, and the text was selected instead); no sideways scroll at 360, 768, 1280 px |
| Browser, **simulated** Claude (4) | Generate, save, reload, download; invalid reply; refusals shown; `null` capabilities |

Service check on the prototype database, run with a temporary record that was then deleted: a write to the private area was refused at `view` level and succeeded at `interact` level; a read at `view` level succeeded.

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
