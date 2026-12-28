// Made-up documents for tests: real file formats, invented content.
"use strict";
const zlib = require("node:zlib");

// files: { name: text or Buffer }. stored: without compression.
function zip(files, { stored = false, encrypted = false } = {}) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content);
    const data = stored ? raw : zlib.deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(encrypted ? 1 : 0, 6);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt32LE(zlib.crc32(raw), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(Buffer.byteLength(name), 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    local.copy(central, 6, 4, 30);
    central.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data);
    directory.push(central, Buffer.from(name));
    offset += 30 + Buffer.byteLength(name) + data.length;
  }
  const list = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, list, end]);
}

const xml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const paragraph = (text) => `<w:p w:rsidR="00A1"><w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
const RELS = (target) => `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${target}"/></Relationships>`;
// body: WordprocessingML, or a list of paragraphs as text.
function docx(body, { target = "word/document.xml", ...options } = {}) {
  const content = Array.isArray(body) ? body.map(paragraph).join("") : body;
  return zip({ "[Content_Types].xml": "<Types/>", "_rels/.rels": RELS(target),
    [target]: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${content}</w:body></w:document>` }, options);
}

// A PDF whose password nobody entered: encrypted, with check values that fit no password.
function lockedPdf() {
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>",
    `<</Filter/Standard/V 1/R 2/P -4/O<${"11".repeat(32)}>/U<${"22".repeat(32)}>>>`];
  let out = "%PDF-1.4\n";
  const at = objects.map((object, i) => { const start = out.length; out += `${i + 1} 0 obj\n${object}\nendobj\n`; return start; });
  const table = out.length;
  out += `xref\n0 5\n0000000000 65535 f \n${at.map((start) => `${String(start).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${out}trailer\n<</Size 5/Root 1 0 R/Encrypt 4 0 R/ID[<${"33".repeat(16)}><${"33".repeat(16)}>]>>\nstartxref\n${table}\n%%EOF`);
}

// As the browser hands it over.
const asFile = (name, content) => {
  const bytes = Buffer.from(content);
  return { name, size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer };
};

module.exports = { zip, docx, paragraph, lockedPdf, asFile };
