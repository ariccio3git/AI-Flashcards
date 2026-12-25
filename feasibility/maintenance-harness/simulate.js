// Two pretended devices on one pretended platform (tests/support/platform.js), and a
// pretended person who does what the page says. For the tests of this harness only: it
// shows that the harness works and notices faults, and nothing about the real platform.
"use strict";
const { createPlatform } = require("../../tests/support/platform.js");
const { createHarness } = require("./scenarios.js");
const { judge } = require("./judge.js");

const UID = "u_SECRETID";
const never = () => new Promise(() => {});
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// latency(device), answerDelay(device): ms before a request takes effect, and after it.
// create: another createHarness, to test an earlier one.
// fault(call): called before every request; may wait, change what is stored, or throw.
// loses(call): true for a save that is confirmed but never stored. misses(call, id): true
// for a stored document that a list leaves out. delivers: whether a save sent offline
// still arrives after the app was closed.
function createWorld({ speed = 60, latency = () => Math.random() * 3, answerDelay = () => 0, create = createHarness, rounds = 8, library = { decks: 4, cards: 5, least: 1 }, delivers = false, fault = () => {}, loses = () => false, misses = () => false, build = "b1", kind = "simulated" } = {}) {
  const platform = createPlatform();
  const world = { platform, fault, loses, misses, delivers, loads: 0 };
  const devices = Object.fromEntries(["laptop", "iphone"].map((name) => {
    const kept = new Map();
    return [name, {
      online: true, clock: 0, waiting: [], kept,
      storage: {
        get length() { return kept.size; },
        key: (i) => [...kept.keys()][i] ?? null,
        getItem: (key) => kept.get(key) ?? null,
        setItem: (key, value) => { kept.set(key, String(value)); },
        removeItem: (key) => { kept.delete(key); },
      },
    }];
  }));
  function connect(name, on) {
    devices[name].online = on;
    if (on) devices[name].waiting.splice(0).forEach((go) => go());
  }

  // One page load. answers: what the person says, by the start of the question.
  function open(name, { run = "1", answers = {}, obeys = () => true, ...more } = {}) {
    const device = devices[name];
    const page = { closed: false, said: [], asksToClose: null };
    const closing = new Promise((resolve) => { page.asksToClose = resolve; });
    const { claude: inner } = platform.page(UID, { before: async (call) => {
      if (page.closed) await never();
      await wait(latency(name));
      await world.fault({ ...call, device: name });
      if (!device.online) {
        if (call.name !== "set") throw platform.fail("unavailable");
        await new Promise((resolve) => { device.waiting.push(resolve); });
        if (page.closed && !world.delivers) await never();
        return;
      }
      if (page.closed) await never();
    } });
    // A closed page runs no code: no answer reaches it, and it changes nothing here.
    const alive = async (call) => { const answer = await call; if (answerDelay(name)) await wait(answerDelay(name)); return page.closed ? never() : answer; };
    const claude = { use: async (what) => {
      const api = await inner.use(what);
      if (what !== "db") return api;
      const query = (one, path) => ({
        where: (...a) => query(one.where(...a), path), orderBy: (...a) => query(one.orderBy(...a), path), limit: (n) => query(one.limit(n), path),
        onSnapshot: (...a) => one.onSnapshot(...a),
        get: async () => { const found = await alive(one.get()); return { ...found, docs: found.docs.filter((doc) => !world.misses({ path, device: name }, doc.id)) }; },
      });
      return { collection: (path) => query(api.collection(path), path), doc(path) {
        const doc = api.doc(path);
        return { get: () => alive(doc.get()), delete: () => alive(doc.delete()), set: (data) => (world.loses({ path, data, device: name }) ? alive(wait(1)) : alive(doc.set(data))) };
      } };
    } };
    const storage = {
      get length() { return device.storage.length; }, key: device.storage.key, getItem: device.storage.getItem,
      setItem: (key, value) => { if (!page.closed) device.storage.setItem(key, value); },
      removeItem: (key) => { if (!page.closed) device.storage.removeItem(key); },
    };
    const person = (text) => {
      page.said.push(text);
      if (!obeys(text)) return;
      const soon = (work) => setTimeout(work, 5);
      if (/^Turn Airplane mode on/.test(text)) soon(() => connect(name, false));
      if (/^Turn Airplane mode off/.test(text)) soon(() => connect(name, true));
      if (/Close the app completely now/.test(text)) soon(() => page.asksToClose(text));
      if (/^(Put the laptop to sleep|Lock the iPhone)/.test(text)) soon(() => { device.clock += 300000; });
      if (/set the laptop's clock back/.test(text)) soon(() => { device.clock -= 1200000; });
    };
    const ask = async (question, choices) => {
      const [, wanted] = Object.entries(answers).find(([start]) => question.startsWith(start)) || [null, 0];
      page.said.push(question);
      return choices[wanted];
    };
    world.loads += 1;
    page.harness = create({
      claude, browserStorage: storage, run, device: name, load: String(100000 + world.loads), build, kind, say: person, ask,
      online: () => device.online, speed, rounds, library, wall: () => Date.now() + device.clock, ...more,
    });
    return Object.assign(page, { closing, close() { page.closed = true; page.harness.stop(); } });
  }

  // Both devices, all automatic tests, or the ones named.
  async function automatic({ ids, laptop = {}, iphone = {} } = {}) {
    const pages = [open("laptop", laptop), open("iphone", iphone)];
    for (const page of pages) await page.harness.preflight();
    const ends = await Promise.all(pages.map((page) => page.harness.automatic(judge, ids ? { ids } : {})));
    const { tests, records } = await pages[0].harness.results(judge);
    pages.forEach((page) => page.close());
    return { ends, records, pages, of: byId(tests) };
  }
  // One test with a person, over as many page loads as it takes.
  async function guided(name, id, { hours = 0, ...options } = {}) {
    for (let loads = 0; loads < 8; loads++) {
      const page = open(name, options);
      await page.harness.preflight();
      const end = await Promise.race([page.harness.guided(id, judge).then((text) => ({ text })), page.closing.then(() => null)]);
      if (end && end.text) {
        page.close();
        return end.text;
      }
      page.close();
      devices[name].clock += hours * 3600000;
      connect(name, true);
      await wait(10);
    }
    throw new Error("The test never ended.");
  }
  // The laptop's page that helps the iPhone, until it is closed.
  async function helping() {
    const page = open("laptop");
    await page.harness.preflight();
    const end = page.harness.assist();
    end.catch(() => {});
    return { ...page, end };
  }
  async function results() {
    const page = open("laptop");
    await page.harness.preflight();
    const { tests, records } = await page.harness.results(judge);
    page.close();
    return { records, of: byId(tests) };
  }
  const byId = (tests) => Object.fromEntries(tests.map((one) => [one.id, one]));
  return Object.assign(world, { devices, connect, open, automatic, guided, helping, results });
}

module.exports = { createWorld, UID, wait };
