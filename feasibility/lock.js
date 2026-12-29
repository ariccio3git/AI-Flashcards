// For the harness tests in Node only; no page holds this file. The harnesses date from when
// one lock, ACCEPTED in maintenance.js, stood for every platform, and their recorded pages
// must stay as they are. In Node they run the present source, where each platform has its
// own lock (TD-08), so this gives them the lock of Claude, which they are about, under the
// old name. Load it before the harness. A page can no longer be built from newer source:
// the builders look for the old lock and refuse.
"use strict";
const { MAINTENANCE_APPROVAL } = require("../src/storage/artifact-adapter.js");
require("../src/storage/maintenance.js").ACCEPTED = MAINTENANCE_APPROVAL;
module.exports = { ACCEPTED: MAINTENANCE_APPROVAL };
