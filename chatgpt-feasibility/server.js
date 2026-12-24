// FT-1: a minimal MCP server for one test. Synthetic data only.
// Listens on this computer only, stores nothing, reads one page file, calls nobody.
"use strict";

// Drops the environment, so no key or token in it can be used or leaked.
// Windows needs SystemRoot (its own folder) for secure random numbers.
for (const name of Object.keys(process.env)) if (name.toLowerCase() !== "systemroot") delete process.env[name];

const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const T = require("@modelcontextprotocol/sdk/types.js");
const { COUNT, TOPIC_MAX, CARD_SCHEMA, checkDelivery, checkReview } = require("./cards.js");

const HOST = "127.0.0.1";
const PORT = process.argv[2] === undefined ? 8787 : Number(process.argv[2]);
const MAX_BODY = 256 * 1024;
const MAX_PER_MINUTE = 120;
const STOP_AFTER = 2 * 60 * 60 * 1000;
const ORIGINS = ["https://chatgpt.com", "https://chat.openai.com"];
const PAGE_URI = "ui://ft1/review.html";
const PAGE = {
  uri: PAGE_URI,
  mimeType: "text/html;profile=mcp-app",
  text: readFileSync(path.join(__dirname, "review.html"), "utf8"),
  _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } },
};

const topic = { type: "string", minLength: 1, maxLength: TOPIC_MAX, description: "What the cards are about." };
const cards = (description) => ({ type: "array", minItems: 1, maxItems: COUNT.max, items: CARD_SCHEMA, description });
const object = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const noauth = [{ type: "noauth" }];

const TOOLS = [
  {
    name: "review_flashcards",
    title: "Review flashcards",
    description: "Use this when the user asks for flashcards. Write the cards yourself, then send them all here in one call. "
      + "They are checked and shown to the user in an interactive review page. Do not repeat the cards in the chat. "
      + "If cards are refused, correct them and send the complete set again.",
    inputSchema: object({
      topic,
      requestedCount: { type: "integer", minimum: COUNT.min, maximum: COUNT.max, description: "How many cards the user asked for." },
      cards: cards("The flashcards, as many as requestedCount."),
    }),
    outputSchema: object({
      topic: { type: "string" },
      requestedCount: { type: "integer" },
      cards: { type: "array", items: CARD_SCHEMA },
      rejected: { type: "array", items: object({ position: { type: "integer" }, reasons: { type: "array", items: { type: "string" } } }) },
      missing: { type: "integer" },
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { resourceUri: PAGE_URI, visibility: ["model"] }, securitySchemes: noauth },
  },
  {
    name: "submit_review",
    title: "Submit reviewed flashcards",
    description: "Called by the review page when the user accepts the cards. Returns a confirmation; nothing is stored.",
    inputSchema: object({ topic, cards: cards("The cards the user kept, as edited.") }),
    outputSchema: object({ count: { type: "integer" }, code: { type: "string" }, received: { type: "array", items: CARD_SCHEMA } }),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { visibility: ["app"] }, securitySchemes: noauth },
  },
];

const reply = (text, structuredContent) => ({ content: [{ type: "text", text }], structuredContent });
const refusal = (problems) => ({ isError: true, content: [{ type: "text", text: `Not accepted:\n- ${problems.join("\n- ")}` }] });

const HANDLERS = {
  review_flashcards(input) {
    const result = checkDelivery(input);
    if (!result.ok) return refusal(result.problems);
    const { ok, ...data } = result;
    const lines = [`${data.cards.length} of ${data.requestedCount} cards are shown to the user for review.`];
    for (const r of data.rejected) lines.push(`Card ${r.position} was refused: ${r.reasons.join(" ")}`);
    if (data.missing) lines.push("Correct what is refused or missing and send the complete set again.");
    return reply(lines.join("\n"), data);
  },
  submit_review(input) {
    const result = checkReview(input);
    if (!result.ok) return refusal(result.problems);
    const code = createHash("sha256").update(JSON.stringify(result.cards)).digest("hex").slice(0, 8);
    return reply(`Received ${result.cards.length} reviewed cards. Confirmation ${code}.`, { count: result.cards.length, code, received: result.cards });
  },
};

// Counts and outcomes only, never card text.
const log = (...parts) => console.log(new Date().toISOString().slice(11, 19), ...parts);

function createMcp() {
  const mcp = new Server({ name: "flashcards-ft1", version: "0.1.0" }, {
    capabilities: { tools: {}, resources: {} },
    instructions: "A feasibility test with made-up data. When the user asks for flashcards, write them and call review_flashcards once.",
  });
  mcp.setRequestHandler(T.ListToolsRequestSchema, () => ({ tools: TOOLS }));
  mcp.setRequestHandler(T.ListResourcesRequestSchema, () => ({ resources: [{ uri: PAGE.uri, name: "Flashcard review", mimeType: PAGE.mimeType, _meta: PAGE._meta }] }));
  mcp.setRequestHandler(T.ReadResourceRequestSchema, ({ params }) => {
    if (params.uri !== PAGE_URI) throw new T.McpError(T.ErrorCode.InvalidParams, "Unknown resource.");
    return { contents: [PAGE] };
  });
  mcp.setRequestHandler(T.CallToolRequestSchema, ({ params }) => {
    if (!Object.hasOwn(HANDLERS, params.name)) throw new T.McpError(T.ErrorCode.InvalidParams, "Unknown tool.");
    const result = HANDLERS[params.name](params.arguments);
    log(params.name, result.isError ? "refused" : `ok, ${(result.structuredContent.cards || result.structuredContent.received).length} cards`,
      result.structuredContent?.code || "");
    return result;
  });
  return mcp;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { req.removeAllListeners("data"); req.resume(); reject(Object.assign(new Error("Request too large."), { status: 413 })); } else chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { reject(Object.assign(new Error("Not valid JSON."), { status: 400 })); }
    });
    req.on("error", reject);
  });
}

function fail(res, status, message, headers = {}) {
  log("refused", status, message);
  if (res.headersSent) return res.end();
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message } }));
}

let minute = 0;
let used = 0;
function tooMany() {
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) { minute = now; used = 0; }
  return ++used > MAX_PER_MINUTE;
}

async function handle(req, res) {
  // The tunnel must present itself as this address; a browser tricked into calling it does not.
  const port = server.address().port;
  if (![`${HOST}:${port}`, `localhost:${port}`].includes(req.headers.host)) return fail(res, 403, "Host not allowed.");
  if (req.headers.origin !== undefined && !ORIGINS.includes(req.headers.origin)) return fail(res, 403, "Origin not allowed.");
  if (req.url !== "/mcp") return fail(res, 404, "Not found.");
  if (tooMany()) return fail(res, 429, "Too many requests.", { "retry-after": "60" });
  // No sessions and no event streams: one JSON answer per request.
  if (req.method !== "POST") return fail(res, 405, "Only POST is supported.", { allow: "POST" });
  if (Number(req.headers["content-length"]) > MAX_BODY) return fail(res, 413, "Request too large.", { connection: "close" });

  const body = await readBody(req);
  const mcp = createMcp();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { transport.close(); mcp.close(); });
  await mcp.connect(transport);
  await transport.handleRequest(req, res, body);
}

const server = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
  handle(req, res).catch((error) => fail(res, error.status || 500, error.status ? error.message : "Internal error."));
});
server.maxConnections = 50;

function stop(reason) {
  log("stopping:", reason);
  server.close(() => process.exit(0));
  server.closeAllConnections();
}
process.on("SIGINT", () => stop("Ctrl+C"));
process.on("SIGTERM", () => stop("terminated"));
setTimeout(() => stop("two-hour limit"), STOP_AFTER).unref();

server.on("error", (error) => { console.error("Could not start:", error.code || error.message); process.exit(1); });
server.listen(PORT, HOST, () => log(`FT-1 ready at http://${HOST}:${server.address().port}/mcp. Press Ctrl+C to stop.`));
