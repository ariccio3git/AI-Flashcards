# Project playbook

## Roles

| Who | Owns |
|---|---|
| Owner | Business and architectural decisions, approvals |
| ChatGPT | Planning, requirements, QA oversight |
| Claude | Implementation, testing and documentation of approved assignments |

## Approval required

Scope changes, architectural changes, destructive operations, remote pushes, external costs, public deployment (publishing an Artifact or changing who can see it). Accepted decisions are not reopened without material new evidence.

## Working rules

- Repository documents are the durable context. Update the one that owns a fact; link, don't copy.
- One assignment groups implementation, tests, documentation and local commits.
- Prefer automated tests and independent evidence. Ask for manual testing only where a person adds value (real accounts, devices, visual judgement).
- Manual results are Pass, Fail or Not Tested, with a comment and a screenshot where useful, recorded in [validation.md](validation.md).
- Never commit credentials, private user data or sensitive configuration.
- Reference requirement IDs in commits and tests.

## Change flow

1. Confirm the assignment and its requirement IDs.
2. Implement and test.
3. Update documents; record decisions as approved only when the owner approved them.
4. Commit locally with a clean tree.
5. Report briefly; stop.

## Backup and recovery

Current state: one local repository and a local bundle in the sibling folder `AI-Flashcards-backups`, **no off-machine copy**. The bundle made before the 2026-12-21 email rewrite holds the old commit metadata: keep it local and never push from it.

Before substantial implementation, set up one of:

- an approved private remote (preferred), or
- `git bundle create <backup-folder>/ai-flashcards.bundle --all` to a drive or synced folder outside this project, repeated after each milestone and checked with `git bundle verify`.

Recovery: clone from the remote or the bundle. Undo committed changes with `git revert` rather than rewriting history. Stored user data is not in git: export decks before any change to the stored data shape, and never unpublish or delete an Artifact without approval.
