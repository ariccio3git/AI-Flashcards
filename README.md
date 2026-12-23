# AI Flashcards

A flashcard app for any subject: generate cards from a topic or your own study material, review them before saving, and study with spaced repetition.

**Status: application not usable yet.** The UI/UX design milestone is complete, and the first production parts, the [scheduling and mastery engine](docs/engine.md) and the [storage layer](docs/storage.md) (with sync, session resumption and recovery of unsaved work; accepted as an implementation, tested in memory only), are built. There is no production interface. Platform feasibility was tested with a throwaway [prototype](prototype/), and the design was validated with an [interactive design prototype](design-prototype/) that uses mock data and simulated behaviour. Real AI generation, storage and import/export are [still to be validated](docs/validation.md#required-production-validation).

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
- Deck editing, restoring deleted decks, import and export
- Progress tracking and spaced repetition
- Sync across your devices, and resume an unfinished study session (built in the data layer; not yet validated on the platform)
- Responsive, accessible interface

## Development

Run the tests with `npm test` (Node 22 or later and Microsoft Edge; no packages to install).

- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Design specification](docs/design.md)
- [Learning model](docs/learning-model.md)
- [Scheduling and mastery engine](docs/engine.md)
- [Storage and analytics](docs/storage-analytics.md)
- [Storage layer](docs/storage.md)
- [Feasibility and validation](docs/validation.md)
- [Sync feasibility findings](docs/sync-feasibility.md)
- [Project playbook](docs/project-playbook.md)

Repository: <https://github.com/ariccio3git/AI-Flashcards>

## License

[MIT](LICENSE) © 2026 Anthony Riccio
