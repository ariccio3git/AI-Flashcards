"use strict";
const { testContract } = require("./support/adapter-contract.js");
const { memoryEnv } = require("./support/adapter-envs.js");

testContract("memory adapter", () => memoryEnv({ asDevice: false }));
testContract("memory adapter, one device", () => memoryEnv());
