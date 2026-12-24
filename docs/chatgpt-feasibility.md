# ChatGPT feasibility

What is known about running AI Flashcards with ChatGPT, what is not, and the first test, FT-1. The architecture is approved ([D-11](architecture.md#platform-independence-d-11)); the ChatGPT route, hosting and accounts are not decided.

**Status: FT-1 is complete and accepted as Pass by the product owner (2026-12-23).** [Result and limits](#result). The tunnel and server are stopped and the plugin is removed. The harness and its checks stay in [chatgpt-feasibility/](../chatgpt-feasibility/) for reference.

## What is known

Read in OpenAI's documentation on 2026-12-23. **Nothing in this table has been observed by us**, except the [account prechecks](#requirements) and what the [manual tests](#manual-acceptance) showed (both user-reported). These products are new, and their pages sometimes disagree.

| ID | Documented | Source |
|---|---|---|
| G-01 | A ChatGPT plugin can offer tools from a server (MCP) and show an interactive page in the conversation. ChatGPT itself writes the content it passes to a tool, so the server needs no AI key | [Plugin interface](https://developers.openai.com/plugins/build/chatgpt-ui) |
| G-02 | Someone can add their own server privately, without directory review. It needs an HTTPS address or an OpenAI tunnel. The pages read do not say which plans allow it | [Connect to ChatGPT](https://developers.openai.com/plugins/deploy/connect-chatgpt) |
| G-03 | Plugins are available on web, desktop and mobile; some interactive views may be limited to some devices | [Plugins](https://learn.chatgpt.com/docs/plugins) |
| G-04 | A public plugin needs review, a verified identity, a stable public server and a privacy policy. Selling digital goods or subscriptions inside it is not allowed | [Review](https://developers.openai.com/plugins/deploy/app-review), [guidelines](https://developers.openai.com/plugins/plugin-guidelines) |
| G-05 | A plugin's page is not a place for lasting data; that belongs on a server | [Plugin interface](https://developers.openai.com/plugins/build/chatgpt-ui) |
| G-06 | "Sign in with ChatGPT" can let an app use the user's plan. Hosted and paid apps must apply for access. The open-source route is for software running on the user's own machine, and no iPhone route is described. Pages disagree on eligible plans | [Overview](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt), [open source](https://developers.openai.com/siwc/token-sharing-open-source), [plans](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) |
| G-07 | ChatGPT Sites (beta) hosts web apps with a database, sign-in by email identity and public access. No way for visitors of a public site to pay for AI with their own plan is described. Hosting is free until 2027-01-31, then uses the owner's plan credits. The site's owner is responsible for visitors' data | [Sites](https://learn.chatgpt.com/docs/sites), [cost](https://learn.chatgpt.com/docs/sites/usage-and-cost), [terms](https://openai.com/policies/chatgpt-sites-terms/) |

**Assumed when FT-1 was designed, not documented** (the manual tests now support it for one account and 8 cards; larger sets are untested): a privately added plugin works in the iPhone app with its interactive page; ChatGPT reliably fills a structured request for 5 to 30 cards with three wrong options each; the page works the same on both devices.

A Claude Artifact cannot offer ChatGPT sign-in or generation (F-12, L-06), so ChatGPT needs its own deployment.

## FT-1: cards from ChatGPT to the application

**Question:** can a user's own ChatGPT write structured flashcards, hand them to our software for checking, and let the user review them, on a computer and an iPhone, with no AI paid for by the owner?

**Not covered:** saving, accounts, user isolation, hosting, public release, study. A pass says nothing about them.

### Minimal architecture

```
ChatGPT conversation (user's own plan)
  "Make 8 flashcards about the water cycle"
        | ChatGPT writes the cards and calls
        v
tool: review_flashcards ----> check (no AI, no storage) ----> review page in the conversation
                                 |                              edit, remove, accept
                                 v invalid                            |
                              reasons back to ChatGPT                 v
                                                      tool: submit_review -> count and confirmation

Owner's laptop: small Node server <--- temporary HTTPS address <--- ChatGPT
```

| Part | Content |
|---|---|
| `review_flashcards` | Input: topic, requested count, cards (`front`, `back`, three `distractors`). Returns the accepted cards, a reason for each rejected one, and any shortfall. Marked read-only. If the request itself or every card is invalid, it returns only the reasons |
| Check | [Approved field limits](storage-analytics.md#content-document); 5 to 30 cards requested; no empty text; exactly three wrong options, distinct from each other and from the answer. Unknown fields and oversized requests are refused |
| Review page | One HTML page with no external resources: list, edit, remove, accept |
| `submit_review` | Receives the reviewed cards, checks them again, and returns the count, a confirmation code and the received cards, which the page shows. Offered to the page only, not to ChatGPT. Stores nothing |

Throwaway code in [chatgpt-feasibility/](../chatgpt-feasibility/), with its own `package.json`. It reads the approved limits and card checks from `src/core/documents.js` and changes nothing in `src/`. It is not reused in production. Its rule for equal answer options belongs to this test only; the production rule is still open ([TD-06](requirements.md#technical-dependencies)).

### Requirements

| Need | Detail |
|---|---|
| ChatGPT account | The owner's, with the option to add a custom server. **Prechecked by the owner (2026-12-23, user-reported):** their ChatGPT Plus account shows Add custom MCP server, with Server URL or Tunnel, and OAuth, No authentication, or both |
| Devices | Laptop with a browser; iPhone with the ChatGPT app, same account |
| Software | Node 25 or later (installed: 26.13.1). Packages, in the test folder only and pinned: `@modelcontextprotocol/sdk` 1.32.3, and for the checks `@modelcontextprotocol/ext-apps` 1.7.5. Microsoft Edge and MCP Inspector for checks. `cloudflared` 2026.12.2 for the connection, the standalone program from Cloudflare's GitHub releases, checksum and signature verified |
| HTTPS address | A temporary tunnel to the laptop. Proposed: a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), documented as needing no account. It carries no streamed (SSE) responses, so the server answers in plain JSON; ChatGPT accepted that in FT1-M1 and M2 |
| Alternative address | [OpenAI's Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels). It needs an OpenAI Platform organization and a runtime API key for the tunnel program, so it needs separate approval |

**Permissions to give:** in ChatGPT, accept the warning for an unreviewed server, and confirm tool calls when asked. The server asks for no account, file, location or contact access.

**Approved and done (2026-12-23):** the tunnel program, the temporary address and the private plugin. The address is closed and the plugin removed. Running the test again needs new approval.

**Cost:** none expected beyond the owner's existing ChatGPT plan. No paid hosting. If anything asks for payment or an upgrade, stop and report.

**Safety:** the address has no sign-in, so anyone who learns it could call the server. It therefore holds synthetic data only, listens only on the laptop itself, limits request size, writes no files, and runs only during the test.

### Setup

Two terminals are needed. The address is public while the tunnel runs, so close it as soon as testing ends.

1. In the folder `chatgpt-feasibility`, run `npm ci --ignore-scripts`, then `npm test`. Continue only if everything passes.
2. Start the server: `npm start`. It shows `FT-1 ready at http://127.0.0.1:8787/mcp`.
3. In the second terminal, open the temporary address:

   ```
   cloudflared tunnel --no-autoupdate --url http://127.0.0.1:8787 --http-host-header 127.0.0.1:8787
   ```

   It shows an address ending in `.trycloudflare.com`. The last option is needed because the server answers only to its own address. Repeat the Inspector part of FT1-A2 through this address before going on.
4. In a browser, open <https://chatgpt.com/plugins>, choose the plus button, then **Add custom MCP server**, and enter:

   | Field | Value |
   |---|---|
   | Name | Flashcards FT-1 |
   | Description | Private test. Checks flashcards written in the chat and shows them for review. Made-up data only. |
   | Connection | Server URL |
   | URL | The address from step 3, followed by `/mcp` |
   | Authentication | No authentication |

   Read and accept the warning, choose **Create as a plugin**, and install it. ChatGPT should list one tool for itself, `review_flashcards`; it may also show `submit_review`, which the page uses.

The server window shows one line for each delivery and each acceptance, with counts and the confirmation code but no card text.

**If something goes wrong:** a line "refused 403" in the server window means that the address or origin was not accepted; note it and stop. If ChatGPT cannot connect, note its message. Restarting the tunnel gives a new address, so the plugin must then be removed and added again.

### Shutting down

Do this after testing, or at once if anything looks wrong.

1. Tunnel window: Ctrl+C. The public address stops working.
2. Server window: Ctrl+C. Nothing was stored. If it is forgotten, the server stops by itself two hours after it was started.
3. ChatGPT: open <https://chatgpt.com/plugins>, open Flashcards FT-1, and uninstall and delete it. The exact labels have not been checked.
4. Delete the test conversations if you wish. They hold only made-up cards.

### Automated validation

Run on 2026-12-23 with Node 26.13.1 and Microsoft Edge on Windows: `npm test` in the test folder, **17 of 17 pass**, and MCP Inspector 2.20.0 on the local address, 5 of 5 commands. The chat was simulated. The Inspector commands were repeated through the tunnel, 5 of 5. The application's own tests were not run.

| ID | Check | Result |
|---|---|---|
| FT1-A1 | Valid cards are accepted; each invalid case (empty, too long, two or four options, duplicate options, option equal to the answer, wrong count, unknown field, oversized request) is refused with a reason | **Pass** |
| FT1-A2 | Both tools and the page are listed and callable with MCP Inspector, locally and through the tunnel | **Pass**, locally and through a Cloudflare Quick Tunnel |
| FT1-A3 | The review page shows, edits, removes and submits cards with a simulated host, at laptop and iPhone widths; card text containing HTML is shown as text | **Pass**, in Edge. An iPhone's own browser was not used |
| FT1-A4 | The server has no API key in its code or environment and makes no outgoing request | **Pass** |

Also checked: other addresses, origins, paths and methods are refused; requests over 256 KB and more than 120 a minute are refused; the server cannot be reached through the laptop's network address; the messages of the page and the tool descriptions follow the published MCP Apps schemas. Through the tunnel: trusted HTTPS, validation, submission, and the refusals of other origins, paths, methods, oversized requests and too many requests.

**Only a real connection can show** that ChatGPT accepts plain JSON answers, fills the tool correctly, shows the page, lets the page submit, and does the same on an iPhone; and what counts toward the plan.

### Manual acceptance

Three tests are required and one is optional. For each, record the result, a comment and a screenshot that shows no personal data.

#### FT1-M1: Generate and review on a computer

- **Prerequisites:** [setup](#setup) done, on the laptop.
- **Steps:**
  1. Start a new conversation, type `@` and choose Flashcards FT-1.
  2. Send: "Make 8 flashcards about the water cycle, each with three wrong options."
  3. Allow the tool if asked.
  4. In the review page, edit one card, remove another, and accept.
- **Expected:** 8 cards appear in the review page, not only as chat text. After accepting, the page says "The server received 7 cards" with a confirmation code and shows the edited text; the server window shows the same code.
- **Result:** ☑ Pass ☐ Fail ☐ Not Tested (user-reported, 2026-12-23)
- **Comment and screenshot:** 8 cards about the water cycle; first answer edited, second card removed, 7 submitted. Confirmation `8cf30ef3`, found in the server log with 7 cards. No screenshot received.

#### FT1-M2: The same on iPhone

- **Prerequisites:** FT1-M1 done; ChatGPT app signed in to the same account.
- **Steps:** repeat FT1-M1 in the app, with the topic "the phases of the Moon".
- **Expected:** as in FT1-M1. Text is readable and the buttons work without zooming or sideways scrolling.
- **Result:** ☑ Pass ☐ Fail ☐ Not Tested (user-reported, 2026-12-23)
- **Comment and screenshot:** physical iPhone, 8 cards about the solar system (a different topic from the one planned; no effect on the test); edit, removal and submission worked, 7 cards, edited answer kept. Confirmation `95c2a2d7`, found in the server log with 7 cards. No screenshot received.

#### FT1-M3: Who pays, and what is required

- **Prerequisites:** FT1-A4 passed; FT1-M1 done.
- **Steps:**
  1. Note the plan. (Add custom MCP server is offered on Plus: prechecked.)
  2. Note every warning, approval or limit shown.
  3. Look at the usage shown in ChatGPT's settings, and check that no API charge appeared if an OpenAI Platform account exists.
- **Expected:** cards were written although the server has no AI access, and no API charge appeared. An unchanged usage meter is not a failure: some chats are [documented](https://help.openai.com/en/articles/20001625) as not counted.
- **Result:** ☑ Pass ☐ Fail ☐ Not Tested (2026-12-23)
- **Comment and screenshot:**
  - *Verified by us:* the server has no AI library, key or outgoing request (FT1-A4), so the cards were written in ChatGPT. No developer-funded AI and no paid infrastructure were used; the tunnel needed no account or payment.
  - *Reported by the owner:* tested with ChatGPT Plus; no separate OpenAI API billing account or API key; no payment prompts and no additional charges.
  - *Not measured:* how much of the subscription's allowance the test used.

#### FT1-M4: A Free account (optional)

- **Prerequisites:** a second ChatGPT account on the Free plan that already exists. Do not create one.
- **Steps:** repeat the setup and FT1-M1 with it.
- **Expected:** no fixed expectation; record what is offered and what is refused. Pass if the workflow completes.
- **Result:** ☐ Pass ☐ Fail ☑ Not Tested
- **Comment and screenshot:** optional; it did not block acceptance.

### Acceptance

| Outcome | Condition |
|---|---|
| **Pass** | FT1-A1 to A4 and FT1-M1 to M3 pass |
| **Partial** | All of these pass except FT1-M2 |
| **Fail** | FT1-M1 or FT1-M3 fails after one correction of our own mistakes |
| **Not Tested** | It cannot be run, for example because the plan does not offer custom servers |

FT1-M4 does not affect the outcome. A pass covers one account, privately. It does not show that a public plugin would be approved, or which other plans can use it.

### Result

**Pass, accepted by the product owner on 2026-12-23.** FT1-A1 to A4 and FT1-M1 to M3 passed.

**Shown:** ChatGPT writes structured cards on the user's own plan, hands them to our software, and the user reviews, edits and submits them inside ChatGPT, through a private plugin, on one Plus account, on a computer and a physical iPhone, with no AI paid for by the developer.

**Not shown:**

| Subject | Stays open in |
|---|---|
| Public plugin approval and distribution | Q-57, Q-63 |
| Other ChatGPT plans | Q-63; FT1-M4 Not Tested |
| Largest number of cards in one delivery. The tests used 8; up to 30 passed only in local checks | PLT-12, Step 1.7 |
| Production sign-in and user isolation | Q-59, FT-3 |
| Lasting storage, synchronization and recovery | Q-58, FT-2, FT-4 |
| Production hosting and its cost | Q-58 |
| Privacy, retention and monetization | Q-60 to Q-62 |
| Card quality and correctness; the complete application | Step 1.7 |

### Alternatives considered if it had not passed

Kept because some may still arise with other plans, devices or larger deliveries. The Claude deployment continues in every case.

| Problem | Meaning | Alternatives |
|---|---|---|
| Custom servers not offered on the plan | No conclusion about the workflow | Test with an account that already has it; ask OpenAI |
| ChatGPT cannot reach the server | Usually the tunnel, not the workflow | OpenAI's tunnel, with approval for its key |
| Cards arrive malformed or incomplete | Structured delivery is unreliable | Smaller batches; let ChatGPT correct from the reasons returned; paste or file import |
| No interactive page, or not on iPhone | Review cannot happen in ChatGPT there | Review in a separate web app; approve in chat text; computer only |
| Generation needs an owner key | Conflicts with PLT-05 | Apply for Sign in with ChatGPT; the user's own API key; no ChatGPT release |

## Later tests

Proposed; each needs its own assignment. Run them before Step 1.7 is designed in detail.

| ID | Question |
|---|---|
| FT-2 | Can a candidate host keep write-once documents as the [adapter contract](storage.md#adapter-contract) requires, and at what cost? |
| FT-3 | Is each user's data isolated, with a reliable identity? |
| FT-4 | Do sign-in and recovery of unsaved work survive closing the app on an iPhone? |
| FT-5 | What does OpenAI require of a free, open-source, publicly hosted app? (A question to OpenAI, sent by the owner) |

Unresolved decisions on hosting, sign-in, privacy, retention, monetization and eligibility: [Q-57 to Q-63](requirements.md#open-questions).
