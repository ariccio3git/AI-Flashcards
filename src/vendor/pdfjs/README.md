# PDF.js

Reads the text of PDF files in the browser. Used only by [files/pdf.js](../../files/pdf.js).

- Source: npm package `pdfjs-dist` 6.5.438, folder `legacy/build`, by Mozilla. Unchanged; only the endings were renamed from `.mjs` to `.js`, so that any host serves them as JavaScript.
- License: Apache License 2.0 ([LICENSE](LICENSE)). The rest of this repository is MIT.
- The built files also contain code of other projects: [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
- Update: replace both files and this version number together, check the notices against the source maps in the npm package, then run `npm test`. PDF.js reads files from strangers, so check for security updates before each release.
