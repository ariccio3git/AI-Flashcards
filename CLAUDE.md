# AI Flashcards

AI-powered flashcard app, intended for deployment as a Claude Artifact with a public GitHub repository (private for now). MIT license.

**Status:** UI/UX design milestone complete (2026-12-22). Production step 1.6.1, the scheduling and mastery engine (`src/core/`), is complete at the engine level. Step 1.6.2, storage, synchronization and session persistence (`src/core/`, `src/storage/`), is corrected to the [seven approved decisions](docs/requirements.md#approved-decisions-2026-12-23-step-162-architecture-review) and [accepted as an implementation checkpoint](docs/requirements.md#step-162-checkpoint-acceptance-2026-12-23) (2026-12-23): tested only in memory, **not production-validated** ([assumptions](docs/storage.md#unverified-platform-dependencies)). Stored documents are written once and never changed (D-06). Compaction and permanent deletion are locked until their [platform test](docs/validation.md#private-maintenance-test) is accepted; do not unlock them ([activation](docs/storage.md#activation-q-49)). Each step needs its own assignment. Every production card change must go through the workspace ([docs/storage.md](docs/storage.md#card-changes)). `prototype/` (feasibility) and `design-prototype/` (mock UI) are throwaway: do not reuse or refine them. Plain HTML, CSS and JavaScript (D-03). Items marked [P] are still proposals. Production validation is outstanding ([docs/validation.md](docs/validation.md#required-production-validation)). Tests: `npm test` (needs Microsoft Edge).

Read what the task needs:

- [docs/project-playbook.md](docs/project-playbook.md): roles, approvals, workflow, backup
- [docs/requirements.md](docs/requirements.md): requirement IDs, open questions
- [docs/architecture.md](docs/architecture.md): approved architecture and implementation decisions
- [docs/design.md](docs/design.md): design tokens, pages, metric definitions, design approval status
- [docs/learning-model.md](docs/learning-model.md): scheduling, mastery, recall (approved and proposed rules)
- [docs/engine.md](docs/engine.md): production core modules and integration expectations
- [docs/storage-analytics.md](docs/storage-analytics.md): data model, limits, export (approved and proposed)
- [docs/storage.md](docs/storage.md): storage and sync as built: layout, merging, sessions, saving, maintenance, adapter and UI contracts
- [docs/sync-feasibility.md](docs/sync-feasibility.md): platform findings behind the storage design (closed; `feasibility/` stays as it is)
- [docs/validation.md](docs/validation.md): platform findings, risks, test results
- [docs/test-instructions.md](docs/test-instructions.md): how to test the prototype as each persona

Always:

- A smooth, reliable user experience comes first; backend complexity is justified when it delivers that ([principle](docs/requirements.md#product-principle)).
- Get owner approval before scope or architecture changes, destructive operations, pushes, external costs, publishing or sharing.
- Don't call a platform capability verified until we have observed it.
- No credentials or personal data in the repository; it is intended to be public.
