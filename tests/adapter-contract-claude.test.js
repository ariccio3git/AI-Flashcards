// Simulated: the Claude adapter on a stand-in for the platform, not on the platform.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { testContract } = require("./support/adapter-contract.js");
const { claudeEnv } = require("./support/adapter-envs.js");

testContract("Claude adapter (simulated)", () => claudeEnv());
testContract("Claude adapter (simulated), private test area", () => claudeEnv({ testArea: "run-1" }));

// Why every document needs `k`: docs/storage.md "Sort key".
test("Claude adapter (simulated): lists are in order of k, and a document without k is not read reliably", async () => {
  const env = claudeEnv();
  const adapter = await env.open();
  const seed = (id, k) => env.platform.docs.set(`data/users/user-a/app/content/${id}`, JSON.stringify(k ? { k } : {}));
  seed("a", "000002~a");
  seed("z", "000000~z");
  const list = async () => (await adapter.list("app/content")).map(([id]) => id);
  assert.deepEqual(await list(), ["z", "a"]);
  seed("bad");
  await assert.rejects(list(), { code: "unavailable" }, "at the end of a full page the list fails");
  seed("m", "000001~m");
  assert.deepEqual(await list(), ["z", "m", "a"], "after a full page it is left out");
});
