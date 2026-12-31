# Project playbook

## Roles

| Who | Owns |
|---|---|
| Owner | Business and architectural decisions, approvals |
| ChatGPT | Planning, requirements, QA oversight; reads GitHub for independent, read-only QA. Any GitHub change needs approval |
| Claude | Implementation, testing and documentation of approved assignments |

## Approval required

Scope changes, architectural changes, destructive operations, [every push](#backup-and-recovery) to the public repository, changing the visibility of the repository, external costs, public deployment (publishing an Artifact, plugin or site, or changing who can see it), external accounts and keys, recurring hosting, and any responsibility for public users' stored data. Accepted decisions are not reopened without material new evidence. Every publication of an Artifact, [a new version of the public beta](../deploy/claude/README.md#a-new-version-of-the-artifact) included, needs the owner's explicit approval in the conversation, and Claude Code asks as well (since 2026-12-30 without exception).

## Working rules

- Repository documents are the durable context. Update the one that owns a fact; link, don't copy.
- One assignment groups implementation, tests, documentation and local commits.
- Prefer automated tests and independent evidence. Ask for manual testing only where a person adds value (real accounts, devices, visual judgement).
- Manual results are Pass, Fail or Not Tested, with a comment and a screenshot where useful, recorded in [validation.md](validation.md).
- Present each manual test separately (owner preference, 2026-12-22), with: prerequisites, exact navigation steps, expected outcomes, Pass / Fail / Not Tested controls, a comment field and screenshot evidence.
- Never commit credentials, private user data or sensitive configuration.
- Reference requirement IDs in commits and tests.

## AI-assisted workflow

Approved by the product owner on 2026-12-24. Measurements and configuration: [workflow-optimization.md](workflow-optimization.md).

- **Model:** Sonnet for routine implementation, Opus for complex or high-risk assignments. Never switch models within a session; adjust the reasoning strength instead.
- **Prompts:** concise and complete on their own, with session name, model, strength, whether to `/clear`, scope, acceptance criteria and approval limits.
- **Reports:** concise. Link changed files and evidence; do not reproduce committed code or whole documents.
- **Testing by risk:**
  - Targeted tests for an isolated change, broader regression for shared logic, and the full `npm test` at relevant milestones.
  - Do not repeat a valid test unless its conditions changed. This never replaces validation that the [roadmap](roadmap.md) or [validation.md](validation.md) requires.
  - Manual tests, where necessary, follow the working rules above.
- **Context:** keep it for the same assignment.
  - Use `/clear` or a fresh session when switching tasks.
  - Review context at 50% and plan a safe handoff at 70%.
  - Start a new numbered session at a milestone boundary or to change models.
- **ChatGPT handoff:** the outgoing ChatGPT session provides only the ChatGPT handoff. The incoming one provides the next Claude prompt.

## Storage maintenance

- Compaction and permanent deletion of decks remove stored documents. Permanent deletion is [locked](storage.md#activation-q-49); compaction is open for Claude since 2026-12-29. Unlocking either on a platform needs the [private maintenance test](validation.md#private-maintenance-test), final production validation and the owner's explicit approval, and is required before public release.
- Each deployment platform needs its own validation and its own approval; one never authorizes another ([rule](storage.md#other-platforms)).
- Each new test Artifact needs its own approval; the earlier ones are [deleted](validation.md#artifact-cleanup-227).
- Never test them on real user data.
- The feasibility harnesses are closed. Remaining platform checks run in the app itself.

## Change flow

1. Confirm the assignment and its requirement IDs.
2. Implement and test.
3. Update documents; record decisions as approved only when the owner approved them.
4. Commit locally with a clean tree. For an approved assignment this needs no separate approval (owner, 2026-12-27). [Every push](#backup-and-recovery) needs the owner's explicit approval (since 2026-12-31 UTC). Rewriting history (also `--amend`), skipping hooks, destructive operations, Artifact publication and storage changes need it too. The [permission rules](workflow-optimization.md#configuration-changes) match this: they do not ask at a plain commit, and ask for every push, amending, skipped hooks and Artifact changes.
5. Report briefly; stop.

## Backup and recovery

Off-machine copy: the GitHub repository <https://github.com/ariccio3git/AI-Flashcards> (`origin`), **public since 2026-12-31 UTC. A push publishes at once and can't be taken back, so each one needs the owner's explicit approval** in the conversation; an approved assignment covers it only if it says to push.

After each milestone: commit, run `node tools/push-check.js`, report what it says, and after the approval push with `node tools/push-main.js` on its own. The [script](../tools/push-main.js) pushes only `main`, never forced, and [stops](workflow-optimization.md#push-workflow-of-the-public-repository) at anything unusual or private. If it stops, report why; do not push another way. A finding in a commit that is not pushed yet is the one case where the commit may have to be made again; that needs approval too, like any rewriting. Never force-push.

A local backup from before the first push also exists. Keep it local and never push from it.

Recovery: clone from `origin`. Undo committed changes with `git revert` rather than rewriting history. Stored user data is not in git: export decks before any change to the stored data shape, and never unpublish or delete an Artifact without approval.
