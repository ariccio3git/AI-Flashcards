// Local trial of the whole application: npm start, then open the address it prints.
// Serves src/ on this computer only, with a SIMULATED AI and nothing saved. A server is
// needed because browsers don't load the PDF reader from a page opened as a file.
"use strict";
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "src");
const OWN = { "start.js": path.join(__dirname, "start.js"), "simulated-ai.js": path.join(__dirname, "simulated-ai.js") };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const port = Number(process.env.PORT) || 4173;

http.createServer((request, response) => {
  const name = decodeURIComponent(new URL(request.url, "http://x").pathname).slice(1) || "index.html";
  const file = OWN[name] || path.join(SRC, name);
  const type = TYPES[path.extname(file)];
  if (!type || !(file.startsWith(SRC + path.sep) || OWN[name]) || !fs.existsSync(file)) {
    response.writeHead(404);
    return response.end();
  }
  let body = fs.readFileSync(file);
  if (name === "index.html") body = String(body).replace('<script src="start.js">', '<script src="simulated-ai.js"></script>\n<script src="start.js">');
  response.writeHead(200, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store" });
  return response.end(body);
}).listen(port, "127.0.0.1", () => {
  console.log(`AI Flashcards, local trial with a simulated AI: http://127.0.0.1:${port}/\nStop with Ctrl+C.`);
});
