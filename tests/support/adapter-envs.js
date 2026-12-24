// The adapters we have, as environments for adapter-contract.js. All are simulated:
// passing says nothing about a real platform.
"use strict";
const { createMemoryAdapter } = require("../../src/storage/memory-adapter.js");
const { createArtifactAdapter } = require("../../src/storage/artifact-adapter.js");
const { createPlatform } = require("./platform.js");

const KB256 = 256 * 1024;

// asDevice: through a simulated device, or the store itself, as used where nothing can be saved.
function memoryEnv({ asDevice = true } = {}) {
  const server = createMemoryAdapter();
  return {
    open: async () => (asDevice ? server.device() : server),
    testDataOnly: true,
    documentBytes: KB256,
    fail: (code, { after = 0 } = {}) => { for (const op of ["get", "list", "write"]) server.fail({ op, code, after, times: Infinity }); },
    heal: () => server.heal(),
    notApplicable: {
      users: "one store holds one user and has no scope",
      unknownErrors: "failures are injected with contract codes",
      cached: "there is no cache",
      pending: "writes are applied at once",
      endSubscriptions: "nothing ends a subscription",
      resume: "there is no page to return to",
    },
  };
}

function fakeWindow() {
  const target = () => {
    const heard = [];
    return {
      addEventListener: (name, call) => heard.push([name, call]),
      removeEventListener: (name, call) => { const i = heard.findIndex(([n, c]) => n === name && c === call); if (i >= 0) heard.splice(i, 1); },
      send: (name) => heard.slice().forEach(([n, call]) => { if (n === name) call(); }),
    };
  };
  return { ...target(), document: { ...target(), visibilityState: "visible" } };
}

function claudeEnv({ testArea = null } = {}) {
  const platform = createPlatform();
  const page = fakeWindow();
  const pages = [];
  let fault = null;
  const before = () => {
    if (fault && fault.after-- <= 0) throw Object.assign(new Error("injected"), { code: fault.code });
  };
  return {
    async open({ user = "user-a" } = {}) {
      const opened = platform.page(user, { before });
      pages.push(opened.state);
      return createArtifactAdapter({ claude: opened.claude, page, pageSize: 3, testArea });
    },
    testDataOnly: testArea !== null,
    pageSize: 3,
    documentBytes: KB256,
    fail: (code, { after = 0 } = {}) => { fault = { code, after }; },
    heal: () => { fault = null; },
    users: true,
    unknownErrors: true,
    cached: (on) => { for (const state of pages) state.cached = on; },
    pending: (path) => { for (const state of pages) state.pending.add([...platform.docs.keys()].find((full) => full.endsWith(`/${path}`))); },
    endSubscriptions: (code) => { for (const listener of [...platform.listeners]) listener.end(code); },
    resume: () => page.document.send("visibilitychange"),
    platform,
  };
}

module.exports = { memoryEnv, claudeEnv, fakeWindow };
