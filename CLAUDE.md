# AI Flashcards

AI-powered flashcard app, intended for deployment as a Claude Artifact with a public GitHub repository (private for now). MIT license.

**Status:** UI/UX design milestone complete (2026-12-22). Production step 1.6.1, the scheduling and mastery engine (`src/core/`), is complete at the engine level; next is the storage layer. Each step needs its own assignment. Every production card change must call `noteCardChange` ([docs/engine.md](docs/engine.md#integration-expectations)). `prototype/` (feasibility) and `design-prototype/` (mock UI) are throwaway: do not reuse or refine them. Plain HTML, CSS and JavaScript (D-03). Items marked [P] are still proposals. Production validation is outstanding ([docs/validation.md](docs/validation.md#required-production-validation)). Tests: `npm test` (needs Microsoft Edge).

Read what the task needs:

- [docs/project-playbook.md](docs/project-playbook.md): roles, approvals, workflow, backup
- [docs/requirements.md](docs/requirements.md): requirement IDs, open questions
- [docs/architecture.md](docs/architecture.md): approved architecture and implementation decisions
- [docs/design.md](docs/design.md): design tokens, pages, metric definitions, design approval status
- [docs/learning-model.md](docs/learning-model.md): scheduling, mastery, recall (approved and proposed rules)
- [docs/engine.md](docs/engine.md): production core modules and integration expectations
- [docs/storage-analytics.md](docs/storage-analytics.md): data model, limits, export (approved and proposed)
- [docs/validation.md](docs/validation.md): platform findings, risks, test results
- [docs/test-instructions.md](docs/test-instructions.md): how to test the prototype as each persona

Always:

- Get owner approval before scope or architecture changes, destructive operations, pushes, external costs, publishing or sharing.
- Don't call a platform capability verified until we have observed it.
- No credentials or personal data in the repository; it is intended to be public.
