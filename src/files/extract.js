// The text of a study guide (GEN-04): TXT, DOCX and text-based PDF. Runs in the
// browser; the file is not sent anywhere and not kept. A file is untrusted: sizes are
// limited while reading, nothing in it is run, and the result is plain text only.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;

  const LIMITS = Object.freeze({
    fileBytes: 25 * 1024 * 1024,
    xmlBytes: 40 * 1024 * 1024, // unpacked: a small file can hold gigabytes of zeros
    characters: 600000, // ten parts of the size that fits one request
    pages: 500,
  });
  const ACCEPT = ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

  const MB = LIMITS.fileBytes / 1024 / 1024;
  const PROBLEMS = {
    unsupported: "This kind of file can't be read. Choose a PDF, Word (.docx) or plain text (.txt) file.",
    old_word: "This is an older Word file (.doc). Open it in Word, save it as .docx, and choose that file.",
    password: "This file is protected with a password. Save a copy without the password and choose that one.",
    too_big: `This file is larger than ${MB} MB. Choose a smaller one, or copy the part you need into My notes.`,
    empty: "There is no text in this file.",
    scanned: "This PDF holds almost no text. It is probably scanned: its pages are pictures, which can't be read here. Choose a PDF with text you can select.",
    garbled: "The text in this PDF can't be read, because its letters are stored in an unusual way. Try the original document, or copy the text into My notes.",
    damaged: "This file is damaged or isn't what its name says. Try to open it on your device and save it again.",
    no_reader: "This browser can't read this kind of file. Try a newer browser, or copy the text into My notes.",
  };
  const problem = (code) => Object.assign(new Error(PROBLEMS[code]), { code });

  /* ---------- text ---------- */

  function tidy(text) {
    return text.toWellFormed().replace(/\r\n?|[\u2028\u2029\v\f]/g, "\n").replace(/[\u00a0\t]/g, " ").replace(/[\p{Cc}\u00ad\u200b\ufeff]/gu, (c) => (c === "\n" ? c : ""))
      // Letters that PDFs replace by look-alikes: joined ones such as "ﬁ", and radicals.
      .replace(/[\ufb00-\ufb06\u2e80-\u2fd5]/g, (c) => c.normalize("NFKC"))
      .replace(/ {2,}/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function decodeText(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
    if (bytes.includes(0)) throw problem("unsupported"); // not text
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder("windows-1252").decode(bytes); // older Windows files
    }
  }

  /* ---------- Word: a zip archive with XML inside ---------- */

  function zipEntries(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    const last = Math.max(0, end - 65535);
    while (end >= last && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < last) throw problem("damaged");
    const entries = new Map();
    let at = view.getUint32(end + 16, true);
    for (let i = view.getUint16(end + 10, true); i > 0; i--) {
      if (view.getUint32(at, true) !== 0x02014b50) throw problem("damaged");
      const [nameLength, extra, comment] = [28, 30, 32].map((offset) => view.getUint16(at + offset, true));
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
      entries.set(name, {
        encrypted: (view.getUint16(at + 8, true) & 1) === 1, method: view.getUint16(at + 10, true),
        packed: view.getUint32(at + 20, true), offset: view.getUint32(at + 42, true),
      });
      at += 46 + nameLength + extra + comment;
    }
    return {
      names: [...entries.keys()],
      async read(name) {
        const entry = entries.get(name);
        if (!entry) return null;
        if (entry.encrypted) throw problem("password");
        if (view.getUint32(entry.offset, true) !== 0x04034b50) throw problem("damaged");
        const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
        const data = bytes.subarray(start, start + entry.packed);
        if (data.length !== entry.packed) throw problem("damaged");
        if (entry.method === 0) return new TextDecoder().decode(data);
        if (entry.method !== 8) throw problem("damaged");
        return new TextDecoder().decode(await inflate(data));
      },
    };
  }

  async function inflate(data) {
    let unpacker;
    try {
      unpacker = new DecompressionStream("deflate-raw");
    } catch {
      throw problem("no_reader");
    }
    const writer = unpacker.writable.getWriter();
    writer.write(data).catch(() => {}); // a damaged file is reported by the reader below
    writer.close().catch(() => {});
    const reader = unpacker.readable.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LIMITS.xmlBytes) {
        reader.cancel().catch(() => {});
        throw problem("too_big");
      }
      chunks.push(value);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  }

  const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
  const decodeXml = (text) => text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, decimal, name) => {
    if (name) return ENTITIES[name] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

  // What is shown: not text deleted or moved away under "track changes", and a text box
  // once, although it is stored twice (Fallback, for old versions of Word).
  const HIDDEN = new Set(["del", "moveFrom", "Fallback"]);
  function wordText(xml) {
    const out = [];
    let hidden = 0;
    let inText = 0;
    for (const [, close, name, attributes, alone, text] of xml.matchAll(/<(\/?)(?:[\w.-]+:)?([\w.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g)) {
      if (text !== undefined) {
        if (inText > 0 && !hidden) out.push(decodeXml(text));
      } else if (HIDDEN.has(name)) {
        if (!alone) hidden += close ? -1 : 1;
      } else if (name === "t") {
        if (!alone) inText += close ? -1 : 1;
      } else if (hidden) continue;
      else if (name === "p" && (close || alone)) out.push("\n");
      else if (name === "br" || name === "cr" || name === "txbxContent") out.push("\n");
      else if (name === "tab" && !/\b(?:val|pos)=/.test(attributes)) out.push(" ");
      else if (name === "noBreakHyphen") out.push("-");
      else if (name === "tc" && close) out.push("\t|\t");
      else if (name === "tr" && close) out.push("\t/\t");
    }
    // Table cells: one line for each row.
    return out.join("").replace(/\n*\t\|\t\n*\t\/\t/g, "\n").replace(/\n*\t\|\t/g, " | ").replace(/\t\/\t/g, "\n");
  }

  async function readDocx(bytes) {
    const zip = zipEntries(bytes);
    // The name of the main part can differ; the package says which one it is.
    const rels = await zip.read("_rels/.rels");
    const main = rels && [...rels.matchAll(/<(?:[\w.-]+:)?Relationship\b[^>]*>/g)].map(([tag]) => tag).find((tag) => /Type="[^"]*\/officeDocument"/.test(tag));
    const path = main?.match(/Target="\/?([^"]+)"/)?.[1] || "word/document.xml";
    if (!path.startsWith("word/")) throw problem("unsupported"); // a spreadsheet, a presentation or another archive
    const xml = await zip.read(path);
    if (xml === null) throw problem(zip.names.some((name) => name.startsWith("word/")) ? "damaged" : "unsupported");
    return wordText(xml);
  }

  /* ---------- any file ---------- */

  const begins = (bytes, ...values) => values.every((value, i) => bytes[i] === value);
  // The content decides, because a name can be wrong.
  function kindOf(bytes, name) {
    const ending = (name.match(/\.([^.]+)$/)?.[1] || "").toLowerCase();
    if (new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-")) return "pdf";
    if (begins(bytes, 0x50, 0x4b, 3, 4)) return "docx";
    // Old Office files, and also new ones that are protected with a password.
    if (begins(bytes, 0xd0, 0xcf, 0x11, 0xe0)) throw problem(ending === "docx" ? "password" : ending === "doc" ? "old_word" : "unsupported");
    if (ending === "pdf" || ending === "docx") throw problem("damaged");
    if (ending !== "txt" || begins(bytes, 0x7b, 0x5c, 0x72, 0x74, 0x66)) throw problem("unsupported"); // or RTF
    return "txt";
  }

  // file: { name, size, arrayBuffer() }. readPdf: see pdf.js, passed in so that this
  // file needs no page. onProgress({ page, pages }). Resolves with { text, kind, pages,
  // without, cut }: pages without any text, and whether the end was left out. Rejects
  // with an error whose message is written for the user, or with an AbortError.
  async function extract(file, { readPdf, onProgress = () => {}, signal } = {}) {
    if (file.size > LIMITS.fileBytes) throw problem("too_big");
    let bytes;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      throw problem("damaged"); // moved, deleted, or still in the cloud
    }
    signal?.throwIfAborted();
    if (!bytes.length) throw problem("empty");
    const kind = kindOf(bytes, file.name);
    let found = { pages: null, without: 0, cut: false };
    try {
      if (kind === "pdf") found = await readPdf(bytes, { limits: LIMITS, onProgress, signal, problem });
      else found.text = kind === "docx" ? await readDocx(bytes) : decodeText(bytes);
    } catch (error) {
      if (error?.code in PROBLEMS || signal?.aborted) throw error;
      throw problem("damaged");
    }
    signal?.throwIfAborted();
    const text = tidy(found.text);
    const letters = text.match(/[\p{L}\p{N}]/gu)?.length || 0;
    if (kind === "pdf") {
      const strange = text.match(/[\p{Co}\ufffd]/gu)?.length || 0;
      if (strange > (letters + strange) / 5) throw problem("garbled");
      if (letters < 20 * Math.min(found.pages, 5)) throw problem("scanned");
    }
    if (!letters) throw problem("empty");
    const cut = found.cut || text.length > LIMITS.characters;
    return { ...found, kind, cut, text: text.length > LIMITS.characters ? text.slice(0, LIMITS.characters).toWellFormed() : text };
  }

  const api = { LIMITS, ACCEPT, PROBLEMS, extract };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).extract = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
