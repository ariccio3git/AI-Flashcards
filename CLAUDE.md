# AI Flashcards

AI-powered flashcard app: one platform-independent codebase with separate Claude Artifact and ChatGPT deployments ([D-11](docs/architecture.md#platform-independence-d-11)), with a public GitHub repository (private for now). MIT license.

**Status:** the scheduling engine (1.6.1) and the storage layer (1.6.2) are built. 1.6.2 is an accepted implementation checkpoint, **not production-validated** ([assumptions](docs/storage.md#unverified-platform-dependencies)). There is no production interface. The ChatGPT feasibility test FT-1 passed ([result and limits](docs/chatgpt-feasibility.md#result)); its harness in `chatgpt-feasibility/` is throwaway, kept for reference. The platform foundation (1.6.3, Stage B: [platform interface](docs/architecture.md#platform-interface), [adapter contract tests](docs/storage.md#contract-tests)) is complete and accepted, tested in simulation only. TD-03 (time reference) and PV-10 (real Artifact adapter) passed on the platform on 2026-12-24, [within limits](docs/validation.md#stage-c-time-reference-and-real-adapter-step-163); Early maintenance validation ran the same day ([results](docs/validation.md#early-maintenance-validation-step-163)): stages 1 to 5 passed on a test page; offline recovery on the iPhone failed (TD-11, cause unresolved); no PV item is closed. Next phase: [handoff](docs/handoff-1.6.3.md). Order, scope and open decisions: [docs/roadmap.md](docs/roadmap.md). Each step needs its own assignment.

Stored documents are written once and never changed (D-06). Compaction and permanent deletion are locked; do not unlock them ([activation](docs/storage.md#activation-q-49)); each platform needs its own validation and approval. Platform calls belong only in platform adapters ([boundaries](docs/architecture.md#platform-boundaries), tested); ask `platform.can(...)`, never which platform it is. Every production card change must go through the workspace ([docs/storage.md](docs/storage.md#card-changes)). `prototype/` (feasibility) and `design-prototype/` (mock UI) are throwaway: do not reuse or refine them. Plain HTML, CSS and JavaScript (D-03). Items marked [P] are still proposals. Tests: `npm test` (needs Microsoft Edge).

Read what the task needs:

- [docs/project-playbook.md](docs/project-playbook.md): roles, approvals, workflow, backup
- [docs/roadmap.md](docs/roadmap.md): steps, scope, exclusions, validation per step
- [docs/handoff-1.6.3.md](docs/handoff-1.6.3.md): state, open decisions and proposed next assignments
- [docs/requirements.md](docs/requirements.md): requirement IDs, open questions
- [docs/architecture.md](docs/architecture.md): approved architecture and implementation decisions
- [docs/design.md](docs/design.md): design tokens, pages, metric definitions, design approval status
- [docs/learning-model.md](docs/learning-model.md): scheduling, mastery, recall (approved and proposed rules)
- [docs/engine.md](docs/engine.md): production core modules and integration expectations
- [docs/storage-analytics.md](docs/storage-analytics.md): data model, limits, export (approved and proposed)
- [docs/storage.md](docs/storage.md): storage and sync as built: layout, merging, sessions, saving, maintenance, adapter and UI contracts
- [docs/sync-feasibility.md](docs/sync-feasibility.md): platform findings behind the storage design (closed; `feasibility/` stays as it is)
- [docs/chatgpt-feasibility.md](docs/chatgpt-feasibility.md): ChatGPT platform findings, the FT-1 test and its limits
- [docs/validation.md](docs/validation.md): platform findings, risks, test results
- [docs/test-instructions.md](docs/test-instructions.md): how to test the prototype as each persona

Always:

- A smooth, reliable user experience comes first; backend complexity is justified when it delivers that ([principle](docs/requirements.md#product-principle)).
- Get owner approval before scope or architecture changes, destructive operations, pushes, external costs, publishing or sharing.
- Don't call a platform capability verified until we have observed it.
- Test evidence never lives only in browser storage ([why](docs/validation.md#lost-evidence)).
- No credentials or personal data in the repository; it is intended to be public.
