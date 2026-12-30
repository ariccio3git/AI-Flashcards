# AI Flashcards

A flashcard app for any subject: generate cards from a topic or your own study material, review them before saving, and study with spaced repetition.

**Status: public beta, released 2026-12-29: <https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz>.** Tested online with a few accounts and devices; [what was checked and what is deferred](docs/beta-acceptance.md). The UI/UX design milestone is complete, and the first production parts, the [scheduling and mastery engine](docs/engine.md) and the [storage layer](docs/storage.md) (with sync, session resumption and recovery of unsaved work; accepted as an implementation; tested in memory, and its basic platform access in one private test), are built. Navigation, three sample decks, managing your own decks and cards, studying in three modes, and generating cards from a topic, notes or a study guide, and the progress dashboard, are built. An earlier private build passed the owner's [manual tests](docs/claude-app-validation.md#results) on a desktop and an iPhone while online. Platform feasibility was tested with a throwaway [prototype](prototype/), and the design was validated with an [interactive design prototype](design-prototype/) that uses mock data and simulated behaviour. Import and export of decks, with their study progress, are part of the beta since 2026-12-30, [checked with one small deck](docs/beta-acceptance.md#update-with-import-and-export). [Part of the production validation](docs/validation.md#required-production-validation) is still open.

## How it will work

One application, with two planned deployments: a Claude Artifact first, then a ChatGPT version. A private test showed that ChatGPT can create cards for the app on the user's own plan; how the ChatGPT version will be offered is not decided. In the Claude version:

| You want to | You need |
|---|---|
| Study the sample decks | Just the link |
| Generate and save your own cards | A Claude account: make your own copy of the app and allow it to use Claude |

Your copy is your workspace. AI generation uses your own Claude plan's usage.

Good to know:

- Without signing in, AI generation is not available.
- A copy may not update when the app does. You can export your decks and import them into a newer copy, with their progress. Copies made before 2026-12-31 may not have the export yet: look for "Import or export" under My Decks.
- It is a beta: work online, and wait for "All changes saved" before closing.

## Planned features

- Generate flashcards from a topic, pasted text or an uploaded document (Word, text-based PDF or plain text), with chosen count, difficulty, focus and detail
- Classic, reverse and multiple-choice study, with confidence ratings
- Deck editing, restoring deleted decks, import and export (built)
- Progress tracking and spaced repetition
- Sync across your devices, and resume an unfinished study session (built in the data layer; not yet validated on the platform)
- Responsive, accessible interface
- Moving a whole workspace between the Claude and ChatGPT versions

Order and scope of the work: [roadmap](docs/roadmap.md).

## Development

Run `npm start` and open the address it prints to try the app, including generating cards and uploading a study guide. **The AI there is simulated:** it writes made-up cards. Nothing is saved: decks and study progress are gone after a reload. Opening `src/index.html` directly also works, without generating.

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

[MIT](LICENSE) © 2026 Anthony Riccio. [PDF.js](src/vendor/pdfjs/README.md) by Mozilla is included under the Apache License 2.0.
