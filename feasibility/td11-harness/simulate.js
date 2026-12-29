// A pretended platform, browser and person, with one possible cause of TD-11 at a time.
// It shows that the diagnosis tells the causes apart, and nothing about the real platform.
"use strict";
require("../lock.js");
const { createPlatform } = require("../../tests/support/platform.js");
const { openPrivateTest } = require("../../src/storage/private-test.js");
const { look, markIn } = require("./browser.js");
const { createDiagnosis } = require("./diagnosis.js");

const UID = "u_SECRETID";
const never = () => new Promise(() => {});
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const box = (kept) => ({
  get length() { return kept.size; }, key: (i) => [...kept.keys()][i] ?? null, getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => { kept.set(key, String(value)); }, removeItem: (key) => { kept.delete(key); },
});

// leaving(how, stores): what the browser forgets; how is "reload", "close" or "offline".
// restores: whether accepting Restore delivers what waited. offline: "waits", "refuses" or
// "confirms" a save without a connection. wrap(storage): a faulty browser storage.
// app(options): a faulty production workspace.
function createWorld({ leaving = () => {}, restores = true, offline = "waits", wrap = (storage) => storage, app = openPrivateTest, build = "b1" } = {}) {
  const platform = createPlatform();
  const stores = { local: new Map(), session: new Map(), indexedDb: new Map() };
  const world = { platform, stores, online: true, waiting: [], said: [], loads: 0, skew: 0, origin: "o1" };

  function open(answers, { place = "app", from = build } = {}) {
    const page = { closed: false };
    const left = new Promise((resolve) => { page.leave = resolve; });
    const alive = async (call) => { const answer = await call; return page.closed ? never() : answer; };
    const { claude: inner } = platform.page(UID, { before: async ({ name, path }) => {
      if (page.closed) await never();
      if (world.online) return;
      if (name !== "set" || offline === "refuses") throw platform.fail("unavailable");
      if (offline === "waits") await new Promise((resolve) => { world.waiting.push({ path, resolve }); });
    } });
    const claude = { use: async (what) => {
      const api = await inner.use(what);
      if (what !== "db") return api;
      return { collection: api.collection, doc(path) {
        const doc = api.doc(path);
        return { get: () => alive(doc.get()), delete: () => alive(doc.delete()), set: (data) => {
          // Called saved, though nothing left the device.
          if (!world.online && offline === "confirms") return Promise.resolve();
          return alive(doc.set(data));
        } };
      } };
    } };
    const guarded = (storage) => ({
      get length() { return storage.length; }, key: (i) => storage.key(i), getItem: (key) => storage.getItem(key),
      setItem: (key, value) => { if (!page.closed) storage.setItem(key, value); }, removeItem: (key) => { if (!page.closed) storage.removeItem(key); },
    });
    const storages = Object.fromEntries(Object.entries(stores).map(([name, kept]) => [name, guarded(name === "local" ? wrap(box(kept)) : box(kept))]));
    page.diagnosis = createDiagnosis({
      claude, boot: look(() => storages.local), local: () => storages.local, place, load: String(100000 + ++world.loads), build: from, kind: "simulated", speed: 400,
      marks: Object.fromEntries(Object.entries(storages).map(([name, storage]) => [name, markIn(() => storage)])),
      where: { origin: world.origin, navigation: "navigate" }, online: () => world.online, wall: () => Date.now() + world.skew, open: app,
      reload: () => page.leave("reload"),
      say(text) {
        world.said.push(text);
        if (/^Turn Airplane mode on/.test(text)) setTimeout(() => { world.online = false; }, 2);
        const code = /^CODE (\S+)\./.exec(text);
        if (code) world.code = code[1];
        if (/lose the app completely/.test(text) && !/^The connection/.test(text)) setTimeout(() => page.leave(code ? "offline" : "close"), 2);
      },
      ask: async (question, choices) => {
        const start = Object.keys(answers).find((key) => question.startsWith(key));
        return start ? choices.find((one) => one.startsWith(answers[start])) : choices[0];
      },
      askCode: async (question, valid) => { const typed = "code" in answers ? answers.code : world.code; return typed && valid(typed) ? typed : null; },
    });
    return Object.assign(page, { left, close() { page.closed = true; } });
  }

  // One test from its start to its end. restore: what the person does if it is offered.
  async function run(id, { restore = "declined", left, hours = 0, code, place } = {}) {
    const reload = id === "L1";
    const offered = () => !world.online || world.waiting.length > 0;
    let page = open({}, { place });
    await page.diagnosis.preflight();
    const how = await Promise.race([page.left, page.diagnosis.test(id)]);
    page.close();
    const asked = offered();
    leaving(how, stores, world);
    if (how !== "reload") stores.session.clear();
    world.skew += hours * 3600000;
    world.online = true;
    // Only what the platform still holds can be restored.
    for (const { resolve } of world.waiting.splice(0)) if (restore === "accepted" && restores) resolve();
    await wait(5);
    page = open({ "How did": left || (reload ? "I reloaded" : "I closed"), "Did the app": !asked || restore === "none" ? "It did not" : `Yes, and I ${restore}`, ...(code !== undefined ? { code } : {}) }, { place });
    await page.diagnosis.preflight();
    const end = await page.diagnosis.test(id);
    page.close();
    return end;
  }
  async function results(place = "app") {
    const page = open({}, { place });
    await page.diagnosis.preflight();
    const all = await page.diagnosis.results();
    page.close();
    const mine = all.find((one) => one.place === place);
    return { all, ...mine, of: Object.fromEntries(mine.tests.map((one) => [one.id, one])), text: mine.finding.join(" ") };
  }
  return Object.assign(world, { open, run, results });
}

module.exports = { createWorld, UID, wait, openPrivateTest };
