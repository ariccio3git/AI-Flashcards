# AI Flashcards

AI-powered flashcard app, intended for deployment as a Claude Artifact with a public GitHub repository (private for now). MIT license.

**Status:** feasibility confirmed and architecture approved (users duplicate the public Artifact to get AI and a workspace). No application code yet; `prototype/` is throwaway. Implementation stack not final. Tests: `npm test` (needs Microsoft Edge).

Read what the task needs:

- [docs/project-playbook.md](docs/project-playbook.md): roles, approvals, workflow, backup
- [docs/requirements.md](docs/requirements.md): requirement IDs, open questions
- [docs/architecture.md](docs/architecture.md): approved architecture, proposed implementation
- [docs/validation.md](docs/validation.md): platform findings, risks, test results
- [docs/test-instructions.md](docs/test-instructions.md): how to test the prototype as each persona

Always:

- Get owner approval before scope or architecture changes, destructive operations, pushes, external costs, publishing or sharing.
- Don't call a platform capability verified until we have observed it.
- No credentials or personal data in the repository; it is intended to be public.
