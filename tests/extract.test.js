// The text of TXT and Word files (GEN-04), with made-up files. PDF needs a browser:
// generate-documents.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { extract, LIMITS, PROBLEMS } = require("../src/files/extract.js");
const { zip, docx, paragraph, asFile } = require("./support/documents.js");

const read = async (name, content, options) => (await extract(asFile(name, content), options)).text;
const refused = (name, content, code, options) => assert.rejects(extract(asFile(name, content), options), (error) => { assert.equal(error.code, code, name); assert.equal(error.message, PROBLEMS[code]); return true; });

test("plain text in the encodings that occur, tidied but not rewritten", async () => {
  assert.equal(await read("a.txt", "Año\r\n\r\n\r\n\r\n10⁻³ ≥ 2\t日本語  x\u00a0y \n\n"), "Año\n\n10⁻³ ≥ 2 日本語 x y");
  assert.equal(await read("a.TXT", Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("Zoë")])), "Zoë");
  assert.equal(await read("a.txt", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Zoë 学", "utf16le")])), "Zoë 学");
  assert.equal(await read("a.txt", Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from("Zoë", "utf16le").swap16()])), "Zoë");
  assert.equal(await read("a.txt", Buffer.from([0x5a, 0x6f, 0xeb, 0x20, 0x93, 0x68, 0x69, 0x94])), "Zoë “hi”", "an older Windows file");
});

test("a Word file: paragraphs, breaks, tables, entities; nothing deleted, nothing twice", async () => {
  const run = (text) => `<w:r><w:t>${text}</w:t></w:r>`;
  const cell = (text) => `<w:tc>${paragraph(text)}</w:tc>`;
  const body = [
    paragraph("Osmosis & <diffusion>"), "<w:p/>",
    `<w:p>${run("One")}<w:r><w:tab/><w:t>two</w:t><w:br/><w:t>three &#233;&#x2265;</w:t></w:r></w:p>`,
    `<w:p>${run("Kept ")}<w:del w:id="1"><w:r><w:delText>gone</w:delText></w:r></w:del><w:moveFrom w:id="2">${run("moved")}</w:moveFrom>${run("too.")}</w:p>`,
    `<w:tbl><w:tr>${cell("Term")}${cell("")}${cell("Meaning")}</w:tr><w:tr>${cell("ATP")}${cell("x")}${cell("Energy")}</w:tr></w:tbl>`,
    `<w:p><mc:AlternateContent><mc:Choice><w:txbxContent>${paragraph("Boxed")}</w:txbxContent></mc:Choice><mc:Fallback><w:txbxContent>${paragraph("Boxed")}</w:txbxContent></mc:Fallback></mc:AlternateContent></w:p>`,
    '<w:p><w:r><w:instrText> HYPERLINK "https://example.org" </w:instrText></w:r></w:p>',
  ].join("");
  assert.equal(await read("a.docx", docx(body)), "Osmosis & <diffusion>\n\nOne two\nthree é≥\nKept too.\nTerm | | Meaning\nATP | x | Energy\n\nBoxed");
  assert.equal(await read("a.docx", docx(["Stored"], { stored: true })), "Stored");
  assert.equal(await read("odd.docx", docx(["Elsewhere"], { target: "word/document2.xml" })), "Elsewhere");
  assert.equal(await read("wrong-name.txt", docx(["The content decides"])), "The content decides");
});

test("every other file gets its own message", async () => {
  const old = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]);
  await refused("old.doc", old, "old_word");
  await refused("locked.docx", old, "password");
  await refused("locked.docx", docx(["x"], { encrypted: true }), "password");
  await refused("sheet.xlsx", zip({ "_rels/.rels": '<Relationship Type="x/officeDocument" Target="xl/workbook.xml"/>', "xl/workbook.xml": "<x/>" }), "unsupported");
  await refused("archive.zip", zip({ "a.txt": "hello" }), "unsupported");
  await refused("picture.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1]), "unsupported");
  await refused("picture.txt", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1]), "unsupported");
  await refused("rich.txt", "{\\rtf1 hello}", "unsupported");
  await refused("a.md", "# Notes", "unsupported");
  await refused("a.docx", "not a zip", "damaged");
  await refused("a.pdf", "not a pdf", "damaged");
  const whole = docx(["A text that is long enough to be cut."]);
  await refused("a.docx", whole.subarray(0, whole.length - 30), "damaged");
  const broken = Buffer.from(whole);
  broken.fill(0xff, 330, 420);
  await assert.rejects(extract(asFile("a.docx", broken)), (error) => error.code in PROBLEMS);
  await refused("a.txt", "", "empty");
  await refused("a.txt", " \n -- ", "empty");
  await refused("a.docx", docx([""]), "empty");
  await assert.rejects(extract({ name: "cloud.txt", size: 5, arrayBuffer: async () => { throw new Error("NotReadableError"); } }), { code: "damaged" });
});

test("sizes are limited, also of what a small file unpacks to", async () => {
  await assert.rejects(extract({ name: "a.pdf", size: LIMITS.fileBytes + 1, arrayBuffer: () => assert.fail("not even read") }), { code: "too_big" });
  const bomb = docx(`<w:p><w:r><w:t>${"0".repeat(LIMITS.xmlBytes + 1)}</w:t></w:r></w:p>`);
  assert.ok(bomb.length < 100000);
  await refused("bomb.docx", bomb, "too_big");
  const long = await extract(asFile("a.txt", "word ".repeat(LIMITS.characters / 5 + 10)));
  assert.deepEqual([long.cut, long.text.length <= LIMITS.characters], [true, true]);
});

test("PDF: scanned and unreadable text are told apart, and reading can be stopped", async () => {
  const pdf = (text, pages = 1) => ({ readPdf: async () => ({ text, pages, without: 0, cut: false }) });
  await refused("a.pdf", "%PDF-1.7", "scanned", pdf(" 1 \n 2 ", 2));
  await refused("a.pdf", "%PDF-1.7", "garbled", pdf("\ue001\ue002\ue003 a b ".repeat(40)));
  await refused("a.pdf", "%PDF-1.7", "damaged", { readPdf: async () => { throw new Error("internal"); } });
  assert.equal(await read("a.pdf", "%PDF-1.7", pdf("The o\ufb03cial \u2f47 is long enough for one page.")), "The official 日 is long enough for one page.");
  const control = new AbortController();
  await assert.rejects(extract(asFile("a.pdf", "%PDF-1.7"), { signal: control.signal, readPdf: async () => { control.abort(); throw new Error("stopped"); } }));
});
