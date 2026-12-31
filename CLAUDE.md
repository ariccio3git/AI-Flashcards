# AI Flashcards

AI-powered flashcard app: one platform-independent codebase with separate Claude Artifact and ChatGPT deployments ([D-11](docs/architecture.md#platform-independence-d-11)), with a public GitHub repository (public since 2026-12-31 UTC). MIT license.

**Priority** (owner, 2026-12-27): a Claude-powered [public beta](docs/roadmap.md#public-beta) first, **released 2026-12-29** ([results and deferrals](docs/beta-acceptance.md)), with deck import and export since 2026-12-30; one app for Claude and ChatGPT stays the objective. The beta is online-first with automatic compaction ([Q-65 decisions](docs/requirements.md#approved-decisions-2026-12-28-public-beta-q-65), 2026-12-28; [tested once on the platform](docs/validation.md#stage-6-run-1-on-the-platform), activated for Claude on 2026-12-29, for the new beta Artifact).

**Status:** state, order of work and open decisions are in the [handoff](docs/handoff-public-beta.md), the authority on current status; read it before starting development work. Scope: [docs/roadmap.md](docs/roadmap.md). Each step needs its own assignment.

Limits that hold until the owner accepts new evidence:

- Storage (1.6.2) is an accepted implementation checkpoint, **not production-validated** ([assumptions](docs/storage.md#unverified-platform-dependencies)). The platform foundation is tested in simulation only; real-platform passes hold only [within limits](docs/validation.md#stage-c-time-reference-and-real-adapter-step-163). The application passed the owner's [manual tests](docs/claude-app-validation.md#results) online, and the [save status checks](docs/claude-app-validation.md#seventh-round-results) with short interruptions ([limits](docs/validation.md#save-status-checks-on-the-platform-milestone-18)). The [release checks](docs/beta-acceptance.md#results) passed within their scope. No PV item is closed as a whole.
- Offline recovery on the iPhone failed ([TD-11](docs/validation.md#offline-recovery-failure-on-the-iphone-td-11), cause unresolved): do not say that offline work is safe.

Stored documents are written once and never changed (D-06). Permanent deletion is locked; do not unlock it. Compaction is open for Claude only ([activation](docs/storage.md#activation-q-49)); each platform needs its own validation and approval. Platform calls belong only in platform adapters ([boundaries](docs/architecture.md#platform-boundaries), tested); ask `platform.can(...)`, never which platform it is. Every production card change must go through the workspace ([docs/storage.md](docs/storage.md#card-changes)). `prototype/` (feasibility) and `design-prototype/` (mock UI) are throwaway: do not reuse or refine them. The FT-1 harness in `chatgpt-feasibility/` is throwaway too, kept for reference. Plain HTML, CSS and JavaScript (D-03); the one third-party library is PDF.js in `src/vendor/`, unchanged. Uploaded documents and topics are untrusted: only quoted data in a request, never instructions. `dev/` holds the simulated AI and the local trial (`npm start`); nothing it shows counts as real AI validation. `deploy/claude/` makes the [Claude package](deploy/claude/README.md); it publishes nothing. Items marked [P] are still proposals. Tests: `npm test` (needs Microsoft Edge).

Workflow ([playbook](docs/project-playbook.md#ai-assisted-workflow)): keep reports concise and link to files and evidence instead of reproducing them. Test by risk; do not repeat valid tests unless conditions changed. Never switch models within a session.

Read only what the task needs: search `docs/` for the ID or heading, then read that section and the sections it depends on. Read a whole document only when the task needs it, such as an architecture change or a full review. Never guess a rule to save reading. `validation.md`, `requirements.md` and `storage.md` are the largest.

- [project-playbook](docs/project-playbook.md): roles, approvals, workflow, backup; read before any commit or maintenance
- [beta-acceptance](docs/beta-acceptance.md): checks, results and deferrals of the public beta
- [roadmap](docs/roadmap.md): scope, exclusions, validation per step
- [requirements](docs/requirements.md): requirement IDs, open questions
- [architecture](docs/architecture.md): approved architecture, implementation decisions, platform interface
- [design](docs/design.md): design tokens, pages, metric definitions, approval status
- [learning-model](docs/learning-model.md): scheduling, mastery, recall (approved and proposed rules)
- [engine](docs/engine.md): core modules and integration expectations
- [storage-analytics](docs/storage-analytics.md): data model, limits, analytics (approved and proposed)
- [import-export](docs/import-export.md): deck import and export, transfer between platforms, copies without export ([released](docs/beta-acceptance.md#update-with-import-and-export) 2026-12-30, tested on the platform with one small deck)
- [storage](docs/storage.md): storage and sync as built, maintenance, adapter and UI contracts, contract tests
- [sync-feasibility](docs/sync-feasibility.md): findings behind the storage design (closed; `feasibility/` stays as it is)
- [chatgpt-feasibility](docs/chatgpt-feasibility.md): ChatGPT findings, the FT-1 result and its limits
- [validation](docs/validation.md): platform findings, risks, test results
- [claude-app-validation](docs/claude-app-validation.md): manual test plan for the application on Claude
- [test-instructions](docs/test-instructions.md): history, how the deleted feasibility prototype was tested
- [workflow-optimization](docs/workflow-optimization.md): token audit, Claude Code configuration, rollback, limitations

Always:

- A smooth, reliable user experience comes first; backend complexity is justified when it delivers that ([principle](docs/requirements.md#product-principle)).
- Get owner approval before scope or architecture changes, destructive operations, external costs, publishing or sharing, and **every push**: the repository is public, so a push publishes at once. The only way is `node tools/push-main.js`, on its own ([workflow](docs/workflow-optimization.md#push-workflow-of-the-public-repository)).
- Don't call a platform capability verified until we have observed it.
- Test evidence never lives only in browser storage ([why](docs/validation.md#lost-evidence)).
- No credentials or personal data in the repository; it is public, with its whole history.
