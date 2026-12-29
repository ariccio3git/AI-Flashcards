// For the harness tests in Node only; no page holds this file. The harnesses date from when
// one lock, ACCEPTED in maintenance.js, stood for every platform and was closed, and their
// recorded pages must stay as they are. They refuse to run with an open lock. So this gives
// them the lock as it was then, under the old name. It says nothing about the present one:
// compaction is open for Claude since 2026-12-29 (src/storage/artifact-adapter.js). Load it
// before the harness. A page can no longer be built from newer source: the builders look
// for the old lock and refuse.
"use strict";
const ACCEPTED = Object.freeze({ compaction: false, purge: false });
require("../src/storage/maintenance.js").ACCEPTED = ACCEPTED;
module.exports = { ACCEPTED };
