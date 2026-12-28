// The text of a PDF, read with Mozilla's PDF.js (vendor/pdfjs). It is loaded only when
// the user chooses a PDF, from the app's own files, and works in a worker of its own.
(function (root) {
  "use strict";

  const at = (file) => new URL(`../vendor/pdfjs/${file}`, document.currentScript.src).href;
  const LIBRARY = at("pdf.min.js");
  const WORKER = at("pdf.worker.min.js");

  // See extract.js for the arguments and the result.
  async function readPdf(bytes, { limits, onProgress, signal, problem }) {
    let pdfjs;
    try {
      pdfjs = await import(LIBRARY);
    } catch {
      throw problem("no_reader");
    }
    pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
    // Text only: no fonts are installed, no pictures decoded, no forms or scripts run,
    // and nothing is fetched.
    const task = pdfjs.getDocument({
      data: bytes, disableFontFace: true, useSystemFonts: false, useWasm: false, useWorkerFetch: false, enableXfa: false, verbosity: 0,
    });
    const stop = () => { task.destroy(); };
    signal?.addEventListener("abort", stop);
    try {
      const pdf = await task.promise;
      const pages = Math.min(pdf.numPages, limits.pages);
      const texts = [];
      let size = 0;
      let without = 0;
      for (let number = 1; number <= pages && size <= limits.characters; number++) {
        onProgress({ page: number, pages });
        const page = await pdf.getPage(number);
        const { items } = await page.getTextContent();
        const text = items.map((item) => (item.str || "") + (item.hasEOL ? "\n" : "")).join("");
        if (!/[\p{L}\p{N}]/u.test(text)) without++;
        size += text.length;
        texts.push(text);
        page.cleanup();
      }
      return { text: texts.join("\n\n"), pages: pdf.numPages, without, cut: texts.length < pdf.numPages };
    } catch (error) {
      signal?.throwIfAborted();
      throw problem(error?.name === "PasswordException" ? "password" : "damaged");
    } finally {
      signal?.removeEventListener("abort", stop);
      task.destroy();
    }
  }

  (root.Flashcards = root.Flashcards || {}).pdf = { readPdf };
})(globalThis);
