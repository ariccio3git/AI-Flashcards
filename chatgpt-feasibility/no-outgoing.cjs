// Test aid: reports every outgoing connection or name lookup a program tries to make.
"use strict";
const net = require("node:net");
const dns = require("node:dns");
const say = (what) => process.stderr.write(`OUTGOING ${what}\n`);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) { say("connection"); return connect.apply(this, args); };
for (const name of ["resolve", "resolve4", "resolve6"]) { const real = dns[name]; dns[name] = (...args) => { say("lookup"); return real(...args); }; }
