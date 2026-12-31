# AI Flashcards

**Turn a topic, your notes or a study guide into flashcards, then learn them with spaced repetition.** The app runs inside Claude, Anthropic's AI assistant. You review every generated card before it is saved, and a dashboard shows what you have mastered and what is due.

### [▶ Try the live beta](https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz) (sample decks, no account needed)

- **Status:** public beta since December 29, 2026
- **Technical focus:** data modeling, synchronization between devices, data quality, progress analytics and AI integration
- **My role:** Anthony Riccio, product owner. I led the project from requirements to release, using an [AI-assisted workflow](#how-it-was-built)

**Demo video** (1:38, with on-screen captions and AI-generated music): generating and reviewing cards, studying, progress, document input, and import and export.

https://github.com/user-attachments/assets/93c07915-9ce3-46c5-9375-e9a06d44dc38

[Download the video](docs/video/ai-flashcards-portfolio-demo.mp4) (MP4, 8 MB)

[![Progress dashboard: 3 study sessions, 55 cards reviewed, 80% successful recall and 0 of 30 cards mastered, with charts of reviews and recall, card mastery and results by deck](docs/images/progress-dashboard.png)](docs/images/progress-dashboard.png)

*The Progress dashboard after a few sessions with an example deck.*

## Try it

| You want to | What to do |
|---|---|
| **Study sample decks** | Open the [live beta](https://claude.ai/artifact/5dbf2d9AU3aL64Yu3847Kz). Nothing from the visit is kept |
| **Generate and save your own cards** | Sign in to Claude, open the live beta and select **Duplicate**. In your private copy, open **Generate** and allow the app to use Claude |

Generating uses your own Claude plan's allowance. Stay online, and wait for "All changes saved" before closing.

## Features

- **Generate** cards from a topic, notes, or a PDF, Word or text file, with a chosen number, difficulty, detail and focus
- **Review** each card before saving, with hints on possible duplicates and weak cards
- **Study** in classic, reverse or multiple-choice mode, and resume unfinished sessions
- **Spaced repetition:** your ratings decide when each card is due
- **Progress dashboard:** current mastery and due cards, plus reviews, recall and study history for the last 7, 30 or 90 days
- **Manage** decks: search, sort, edit, delete, restore, import and export
- **Use several devices** with one account, with a visible save status

| Generate cards from a topic | Organize decks |
|---|---|
| [![Generate page while Claude writes 10 cards on Chemistry 101, with options for number of cards, difficulty, answer detail and subtopic](docs/images/generate-cards.png)](docs/images/generate-cards.png) | [![My Decks page with a 30-card deck, The Water Cycle, its due cards and mastery bar, and three sample decks](docs/images/my-decks.png)](docs/images/my-decks.png) |

**Study in multiple-choice mode**

<a href="docs/images/multiple-choice-study.png"><img src="docs/images/multiple-choice-study.png" width="420" alt="Multiple-choice question about how water vapor becomes liquid, with four answers, session progress and rating counts"></a>

## Architecture

The shared application reaches its host only through a small platform interface, with two implementations today: Claude for the live app, memory for tests and local development.

```mermaid
flowchart TB
    user(["User in a browser"]) --> screens

    subgraph app["Shared application, independent of the platform"]
        screens["Screens: decks, study, generate, progress, import and export"]
        reader["Document reader: PDF, Word, text"]
        cards["Card generation: request, checks, review hints"]
        engine["Learning engine: scheduling, mastery, recall"]
        workspace["Workspace: merges stored facts, handles conflicts"]
        transfer["Import and export: versioned, checked file"]
        outbox["Outbox: retries unconfirmed saves"]
        compaction["Automatic compaction"]
    end

    subgraph platform["Platform interface"]
        claude["Claude adapter"]
        memory["Memory adapter: tests and local use"]
    end

    screens --> reader --> cards
    screens --> cards
    screens --> workspace
    screens --> transfer --> workspace
    workspace --> engine
    workspace --> outbox
    workspace --> compaction
    workspace -->|"reads, live updates"| platform
    outbox -->|"saves"| platform
    compaction --> platform
    cards --> platform
    claude --> model[("Claude AI, on the user's plan")]
    claude --> db[("Private storage in the user's copy")]
```

Details: [architecture](docs/architecture.md), [storage design](docs/storage.md).

## Technical highlights

- **Scheduling engine:** pure, separately tested functions with review intervals from 1 to 60 days and an explicit mastery rule. [Rules](docs/learning-model.md#scheduling)
- **Storage and synchronization:** each change is a new, never overwritten document, so repeated or late writes count once. Conflicting edits of a card are both kept until the user chooses. [Design](docs/storage.md#reconciliation)
- **Automatic compaction:** many small documents become verified checkpoints before the originals are removed. In one check on the live platform, 35 documents became 3 with every noted figure unchanged. [Result](docs/beta-acceptance.md#results)
- **Data portability:** a versioned file with checksum and strict validation; importing it twice changes nothing. [Design](docs/import-export.md#principles)
- **AI integration:** study material is passed to the AI as quoted data, not as instructions, and replies are checked before review. [Approach](docs/architecture.md#application-screens)
- **Platform independence:** shared code asks what is available, not where it runs; an automated test checks this. [Interface](docs/architecture.md#platform-interface)

### Transferable data skills

| Skill | Shown here by |
|---|---|
| **Data architecture** | [Append-only data model](docs/storage.md#layout), schema versions, idempotent writes, compaction |
| **Analytics** | [Written metric definitions](docs/learning-model.md#recall) for recall and mastery; figures worked out from stored study data each time they are shown |
| **Data quality** | Validation before import, reconciliation of conflicting changes, damaged data reported instead of guessed |
| **Requirements and evidence** | [Requirement IDs](docs/requirements.md) followed through design, tests and acceptance |

The app uses Claude's document storage. It contains no SQL database, data warehouse or BI tool.

## Technology

- **Application:** HTML, CSS and JavaScript, without a framework, build step or npm dependencies
- **Hosting, storage and AI:** Claude Artifacts
- **PDF reading:** [PDF.js](src/vendor/pdfjs/README.md) by Mozilla
- **Testing:** Node.js test runner and headless Microsoft Edge

## How it was built

I led the end-to-end development of AI Flashcards using an AI-assisted software engineering workflow. I defined the product vision and requirements, directed architectural decisions, managed development milestones, and performed acceptance testing. ChatGPT supported project management, business analysis, architecture and independent QA, while Claude Code implemented the application, including its automated tests and documentation.

Every step had an assignment and needed my approval: [workflow](docs/project-playbook.md), [decisions](docs/requirements.md).

## Testing

| Evidence | Result | Scope |
|---|---|---|
| [Automated](docs/validation.md#correction-a-record-with-missing-parts) | 823 tests: 809 passed, 14 skipped, 0 failed | Last full run, December 30, 2026; mostly on a simulated platform with simulated AI. Two files changed later, covered by [112 related tests](docs/validation.md#correction-a-deck-that-is-not-offered-covered-the-page) |
| [Release checks](docs/beta-acceptance.md#results) | 5 of 5 passed | Manual, live platform: two accounts, desktop and iPhone, online |
| [Import and export](docs/claude-app-validation.md#ninth-round-import-and-export-dck-04) | Passed after one correction | Manual, live platform, small decks |
| [Visitor experience](docs/validation.md#recruiter-experience-verification-223) | 2 of 2 passed | Manual: signed out, and with a free Claude account |

I performed the manual checks. One stopped a release: an invisible element blocked the page. The defect was reproduced, fixed, covered by a new test and checked again.

## Known limitations

This is a beta, not a production-validated product.

- **Online only:** in iPhone tests, unsaved work was lost when the app closed; the cause is [unresolved](docs/validation.md#offline-recovery-failure-on-the-iphone-td-11).
- **Generated cards can be wrong.** Their quality has not been measured.
- **Your copy may not receive updates.** Decks can be exported and imported into a newer copy; copies made before the import and export update lack both.
- **Narrow testing:** few accounts and devices, small decks. [Deferred checks](docs/beta-acceptance.md#deferrals), [open validation](docs/validation.md#required-production-validation)
- **ChatGPT version:** planned, not available. Only a [private feasibility test](docs/chatgpt-feasibility.md#result) was done.

## Run it locally

Needs Node.js 22 or later; the tests also need Microsoft Edge. There is nothing to install.

```
npm start    # opens a local server and prints its address
npm test     # runs the automated tests
```

The local version uses a **simulated AI** that writes made-up cards, and forgets everything after a reload.

The application is in `src/`, its tests in `tests/`, and the Claude packaging in `deploy/claude/`. The prototype and feasibility folders are early experiments, kept as a record.

## Documentation

- **Design:** [architecture](docs/architecture.md), [storage](docs/storage.md), [learning model](docs/learning-model.md), [analytics](docs/storage-analytics.md), [import and export](docs/import-export.md), [interface](docs/design.md)
- **Project:** [requirements and decisions](docs/requirements.md), [roadmap](docs/roadmap.md), [workflow](docs/project-playbook.md)
- **Evidence:** [validation](docs/validation.md), [release acceptance](docs/beta-acceptance.md), [manual tests](docs/claude-app-validation.md)

These are working records: dated entries describe the state at that time.

## License

[MIT](LICENSE) © 2026 Anthony Riccio. PDF.js is under the [Apache License 2.0](src/vendor/pdfjs/LICENSE), with [third-party notices](src/vendor/pdfjs/THIRD-PARTY-NOTICES.txt).
