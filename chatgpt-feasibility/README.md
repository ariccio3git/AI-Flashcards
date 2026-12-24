# FT-1 test harness

Throwaway code for one feasibility test. Synthetic data only; not part of the application. Purpose, setup, manual tests and results: [docs/chatgpt-feasibility.md](../docs/chatgpt-feasibility.md).

```
npm ci --ignore-scripts    install the pinned packages into this folder
npm test                   local checks (needs Microsoft Edge)
npm start                  server on this computer only: http://127.0.0.1:8787/mcp
```

Needs Node 25 or later. Stop with Ctrl+C; it also stops by itself after two hours.

| File | Purpose |
|---|---|
| `server.js` | MCP server with two tools and one page |
| `cards.js` | Checks of the cards, using the approved limits from `src/core/documents.js` |
| `review.html` | The review page shown in the conversation |
| `harness.test.js`, `no-outgoing.cjs` | Local checks |
