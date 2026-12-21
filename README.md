# AI Flashcards

A flashcard app for any subject: generate cards from a topic or your own study material, review them before saving, and study with spaced repetition.

**Status: design approved, application not built yet.** Platform feasibility has been tested with a throwaway [prototype](prototype/).

## How it will work

The app runs as a Claude Artifact.

| You want to | You need |
|---|---|
| Study the sample decks | Just the link |
| Generate and save your own cards | A Claude account: make your own copy of the app and allow it to use Claude |

Your copy is your workspace. AI generation uses your own Claude plan's usage.

Good to know:

- Without signing in, AI generation is not available.
- A copy may not update when the app does. Export your decks to move them to a newer copy.

## Planned features

- Generate flashcards with chosen count, difficulty, focus and detail
- Classic, reverse and multiple-choice study, with confidence ratings
- Deck editing, import and export
- Progress tracking and spaced repetition
- Responsive, accessible interface

## Development

Run the tests with `npm test` (Node 22 or later and Microsoft Edge; no packages to install).

- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Feasibility and validation](docs/validation.md)
- [Project playbook](docs/project-playbook.md)

Repository: <https://github.com/ariccio3git/AI-Flashcards>

## License

[MIT](LICENSE) © 2026 Anthony Riccio
