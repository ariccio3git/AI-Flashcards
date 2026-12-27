# AI Flashcards

A flashcard app for any subject: generate cards from a topic or your own study material, review them before saving, and study with spaced repetition.

**Status: not published; decks and studying can be tried locally.** The UI/UX design milestone is complete, and the first production parts, the [scheduling and mastery engine](docs/engine.md) and the [storage layer](docs/storage.md) (with sync, session resumption and recovery of unsaved work; accepted as an implementation; tested in memory, and its basic platform access in one private test), are built. Navigation, three sample decks, managing your own decks and cards, and studying in three modes are built and tested locally; generating cards and the progress dashboard are not. Platform feasibility was tested with a throwaway [prototype](prototype/), and the design was validated with an [interactive design prototype](design-prototype/) that uses mock data and simulated behaviour. Real AI generation, storage and import/export are [still to be validated](docs/validation.md#required-production-validation).

## How it will work

One application, with two planned deployments: a Claude Artifact first, then a ChatGPT version. A private test showed that ChatGPT can create cards for the app on the user's own plan; how the ChatGPT version will be offered is not decided. In the Claude version:

| You want to | You need |
|---|---|
| Study the sample decks | Just the link |
| Generate and save your own cards | A Claude account: make your own copy of the app and allow it to use Claude |

Your copy is your workspace. AI generation uses your own Claude plan's usage.

Good to know:

- Without signing in, AI generation is not available.
- A copy may not update when the app does. Export your decks to move them to a newer copy.

## Planned features

- Generate flashcards from a topic, pasted text or an uploaded document (Word, text-based PDF or plain text), with chosen count, difficulty, focus and detail
- Classic, reverse and multiple-choice study, with confidence ratings
- Deck editing, restoring deleted decks, import and export
- Progress tracking and spaced repetition
- Sync across your devices, and resume an unfinished study session (built in the data layer; not yet validated on the platform)
- Responsive, accessible interface
- Moving a whole workspace between the Claude and ChatGPT versions

Order and scope of the work: [roadmap](docs/roadmap.md).

## Development

Open `src/index.html` in a browser to try the current screens. Nothing is saved there: decks and study progress are gone after a reload.

Run the tests with `npm test` (Node 22 or later and Microsoft Edge; no packages to install).

- [Roadmap](docs/roadmap.md)
- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Design specification](docs/design.md)
- [Learning model](docs/learning-model.md)
- [Scheduling and mastery engine](docs/engine.md)
- [Storage and analytics](docs/storage-analytics.md)
- [Storage layer](docs/storage.md)
- [Feasibility and validation](docs/validation.md)
- [Sync feasibility findings](docs/sync-feasibility.md)
- [ChatGPT feasibility](docs/chatgpt-feasibility.md)
- [Project playbook](docs/project-playbook.md)

Repository: <https://github.com/ariccio3git/AI-Flashcards>

## License

[MIT](LICENSE) © 2026 Anthony Riccio
