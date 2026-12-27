// The five tests of TD-11. Each records 5 answers through the unchanged production
// workspace, leaves the page, and looks at what came back. Test code, not part of the app.
//
// Online tests (L1, L2): the answers' saves are held back below the production adapter, so
// they stay unconfirmed while the evidence can still be stored on the platform, before the
// page is left. Nothing waits at the platform, so only the app's own copy can bring them back.
// Offline tests (L3 to L5): real Airplane mode. Nothing can be stored then, so the page
// shows its observations as a code, which the person brings back.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const F = root.Flashcards || {};
  const { openPrivateTest } = node ? require("../../src/storage/private-test.js") : F.privateTest;
  const { createArtifactAdapter } = node ? require("../../src/storage/artifact-adapter.js") : F.artifactAdapter;
  const { ACCEPTED } = node ? require("../../src/storage/maintenance.js") : F.maintenance;
  const { createGuard } = node ? require("../maintenance-harness/guard.js") : root.MH.guard;
  const { createEvidence } = node ? require("../maintenance-harness/evidence.js") : root.MH.evidence;
  const { digest, look, answersIn, watched } = node ? require("./browser.js") : root.TD11.browser;
  const { ANSWERS, TESTS, attempts, judge } = node ? require("./judge.js") : root.TD11.judge;

  // Each place keeps its own records. The numbers are the run in evidence.js.
  const PLACES = Object.freeze({
    app: { name: "iPhone, Claude app", device: "iphone", run: "1" },
    safari: { name: "iPhone, Safari", device: "iphone", run: "2" },
    laptop: { name: "Laptop", device: "laptop", run: "3" },
  });
  const SETTLE = 30000; // ms the copies are left alone before the page is left
  const IDS = Array.from({ length: ANSWERS }, (_, i) => `c${i + 1}`);
  const never = () => new Promise(() => {});

  // What an offline page saw, in digits a person can copy, with 3 digits against mistakes.
  const FIELDS = ["answers", "made", "kept", "handed", "confirmed", "marks", "trouble"];
  const checkOf = (area, load, digits) => String(parseInt(digest([area, load, digits]).slice(0, 7), 36) % 1000).padStart(3, "0");
  function toCode(area, load, seen) {
    const marks = (seen.marks.local ? 1 : 0) + (seen.marks.session ? 2 : 0) + (seen.marks.indexedDb ? 4 : 0);
    const digits = FIELDS.map((key) => (key === "marks" ? marks : key === "trouble" ? (seen.refused ? 1 : 0) + (seen.removed ? 2 : 0) : seen[key])).join("");
    return `${digits}-${checkOf(area, load, digits)}`;
  }
  function fromCode(area, load, text) {
    const plain = String(text).replace(/\D/g, "");
    const digits = plain.slice(0, FIELDS.length);
    if (plain.length !== FIELDS.length + 3 || plain.slice(FIELDS.length) !== checkOf(area, load, digits)) return null;
    const [answers, made, kept, handed, confirmed, marks, trouble] = [...digits].map(Number);
    return { answers, made, kept, handed, confirmed, marks: { local: !!(marks & 1), session: !!(marks & 2), indexedDb: !!(marks & 4) }, refused: !!(trouble & 1), removed: !!(trouble & 2), by: "code" };
  }

  // boot: look() from before any other code ran. local(): gives localStorage. marks: { local,
  // session, indexedDb }, see browser.js. ask(question, answers), askCode(question, valid):
  // the person. reload(): reloads the page. speed: 1; higher only in simulated tests.
  function createDiagnosis({
    claude, page = null, boot, local, marks, where, place, load, build, kind, say = () => {}, ask, askCode, reload,
    online, speed = 1, wall = () => Date.now(), mono = () => performance.now(), onChange = () => {}, open = openPrivateTest,
  }) {
    const { device, run } = PLACES[place];
    const budget = { writes: 300, bytes: 2e6, deletes: 0 }; // this page never removes a stored document
    let raw = null;
    let evidence = null;
    const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms / speed); });
    const definite = (found) => { if (!found.metadata || found.metadata.fromCache !== false) throw new Error("Storage did not answer for itself."); return found; };
    const allMarks = async () => ({ local: await marks.local.all(), session: await marks.session.all(), indexedDb: await marks.indexedDb.all() });
    const markedBy = (all, name, value) => Object.fromEntries(Object.entries(all).map(([key, one]) => [key, one.marks[name] === value]));

    // Refuses open locks and an Artifact that is not this build's own. Then notes this load.
    async function preflight() {
      if (ACCEPTED.compaction !== false || ACCEPTED.purge !== false) throw new Error("A production maintenance lock is open. Nothing may run.");
      const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
      const uid = db && user ? await user.id() : null;
      if (!uid) throw new Error("There is no personal storage here.");
      const other = () => { throw new Error("This Artifact already holds other data. Use a new one."); };
      for (const path of ["app/control", "app/content", "app/progress", "stage-c-td03/clocks", "private-test/pv10-1/app/shared", "private-test/pv10-1/app/live"]) {
        if (definite(await db.collection(`data/users/${uid}/${path}`).limit(1).get()).docs.length) other();
      }
      for (let one = 1; one <= 9; one++) {
        const { docs } = definite(await db.collection(`data/users/${uid}/mh-evidence/${one}`).limit(1).get());
        if (docs.some((doc) => doc.data().build !== build)) other();
      }
      raw = { db, uid };
      evidence = createEvidence({ db, uid, run, device, load, build, kind, clock: () => new Date(wall()).toISOString(), pause: sleep, onChange });
      const seen = await allMarks();
      await evidence.add("load", { place, where, boot: { state: boot.state, error: boot.error || null, keys: boot.keys, copies: boot.copies.length, marks: Object.keys(boot.marks) },
        marks: Object.fromEntries(Object.entries(seen).map(([key, one]) => [key, { state: one.state, names: Object.keys(one.marks) }])) });
      onChange();
    }

    /* ---------- one attempt ---------- */

    const areaOf = ({ id, n, from = run }) => `mh-${from}-${id.toLowerCase()}-${n}`;
    // Taken once: what was noted first stands, also after another page load.
    async function once(one, step, make) {
      const name = `${one.id}-${one.n}-${step}`;
      const there = await evidence.seen(name, device);
      return (there || await evidence.signal(name, await make())).data;
    }
    const guardFor = (one, hooks) => createGuard({ claude, area: areaOf(one), budget, hooks });
    const adapterFor = (one) => createArtifactAdapter({ claude: guardFor(one).claude, testArea: areaOf(one) });
    async function workspace(one, { hooks, storage = null } = {}) {
      const ws = await open({
        claude: guardFor(one, hooks).claude, page, storage, run: areaOf(one), today: () => "2027-03-05", appVersion: "td11-harness",
        now: wall, elapsed: () => mono() * speed, delay: (work, ms) => { setTimeout(work, ms / speed); },
      });
      const { state } = await ws.load();
      if (state !== "ready") throw new Error("The connection failed. Press the same button again.");
      return ws;
    }
    const answersOf = (doc) => Object.keys(doc?.sessions?.s1?.answers || {});
    const stored = async (one) => [...new Set((await (await adapterFor(one)).list("app/progress")).flatMap(([, doc]) => answersOf(doc)))].sort();
    const short = ({ unsaved, recoverable, held, failures }) => ({ unsaved, recoverable, held, failures: failures.length });
    const again = (id) => `open this page again, press “Check and start”, then “${id}”`;

    async function begin(one) {
      const { test } = one;
      const area = areaOf(one);
      for (const path of ["control", "content", "progress"]) {
        if (definite(await raw.db.collection(`data/users/${raw.uid}/private-test/${area}/app/${path}`).limit(1).get()).docs.length) throw new Error("The test area is not empty.");
      }
      await once(one, "begun", () => ({ place, origin: where.origin }));
      let studying = false;
      const handed = new Set(); // answers whose save was given to the platform
      const confirmed = new Set(); // and those it called saved
      let storage = null;
      try { storage = local() ? watched(local()) : null; } catch { /* boot has the error */ }
      const ws = await workspace(one, { storage: storage && storage.storage, hooks: { before: async ({ op, data }) => {
        if (op !== "set" || !studying) return;
        if (!test.offline) await never();
        answersOf(data).forEach((id) => handed.add(id));
      }, after: async ({ op, data }) => {
        if (op === "set" && studying) answersOf(data).forEach((id) => confirmed.add(id));
      } } });
      const cards = [...IDS, "c6"].map((id) => ({ id, front: `Question ${id}?`, back: `Answer ${id}` }));
      for (const make of [() => ws.createDeck({ deckId: "d1", name: "Synthetic", cards }), () => ws.startSession("d1", { id: "s1", mode: "classic" })]) {
        const result = await make();
        if (!result.ok || await result.saved !== "confirmed") throw new Error("The test deck was not saved.");
      }
      await ws.flush();
      const { scope } = await adapterFor(one);
      const before = storage ? { ...storage.seen } : null;
      const value = `${area}:${load}`;
      for (const each of Object.values(marks)) await each.put(area, value);

      if (test.offline) {
        await evidence.settled();
        say("Turn Airplane mode on (and Wi-Fi off, if it stays on). Then return to this page.");
        for (const end = mono() + 1800000 / speed; online();) {
          if (mono() > end) throw new Error(`The connection was never off. Close the app, then ${again(one.id)}.`);
          await sleep(250);
        }
        await sleep(2000);
      }
      studying = true;
      const results = IDS.map((id) => ws.recordAssessment("s1", id, { rating: "good" }));
      await sleep(1500);
      const made = answersIn(look(local), scope).length;
      say("Leave this page open and in front for half a minute. It says when to go on.");
      await sleep(SETTLE);
      const seen = {
        answers: results.filter((result) => result.status === "recorded").length,
        made, kept: answersIn(look(local), scope).length, handed: handed.size, confirmed: confirmed.size, marks: markedBy(await allMarks(), area, value),
        refused: !storage || storage.seen.errors.length > 0, removed: !!storage && storage.seen.removed > before.removed,
      };
      if (test.offline) {
        if (online()) throw new Error(`The connection came back too early. Close the app, then ${again(one.id)}.`);
        const later = test.hours ? "Open it again tomorrow, after at least 8 hours" : "Wait a minute";
        say(`CODE ${toCode(area, load, seen)}. Take a screenshot of this code now. Then close the app completely, still in Airplane mode. ${later}. Turn Airplane mode off first, then ${again(one.id)}. If the app offers Restore, ${test.restore === "accept" ? "ACCEPT it" : "DECLINE it"}.`);
        return never();
      }
      await once(one, "armed", () => ({ ...seen, status: short(ws.status()), errors: storage ? storage.seen.errors.slice(0, 5) : ["none"], by: "record" }));
      if (test.leave === "reload") {
        await ask(`The copies are recorded on the platform. Press Reload. If nothing happens, reload with the app's own menu. Do not close the app. Then press “Check and start” and “${one.id}”.`, ["Reload"]);
        reload();
      } else say(`The copies are recorded on the platform. Close the app completely now. Wait a minute, then ${again(one.id)}.`);
      return never();
    }

    async function finish(one) {
      const { test } = one;
      const area = areaOf(one);
      const { scope } = await adapterFor(one);
      say("Looking at what is left, before the app's code starts.");
      // Whether the platform delivers a waiting save by itself or after Restore shows here:
      // the app has not started, so it cannot have sent anything in this page load.
      const reopened = await once(one, "reopened", async () => {
        const now = look(local);
        const left = markedBy(await allMarks(), area, `${area}:${one.load}`);
        let arrived = await stored(one);
        const atOnce = arrived.length;
        for (const end = mono() + 60000 / speed; test.offline && arrived.length < ANSWERS && mono() < end;) {
          await sleep(3000);
          arrived = await stored(one);
        }
        return {
          storage: boot.state, atLoad: answersIn(boot, scope), beforeApp: answersIn(now, scope), otherCopies: boot.copies.filter(([key]) => !key.includes(`.${scope}.`)).length,
          marks: left, arrived, atOnce, origin: where.origin, navigation: where.navigation, hours: Math.round((wall() - Date.parse(one.at)) / 360000) / 10,
        };
      });
      if (test.offline) {
        const code = await askCode("Type the code from the screenshot you took before closing the app.", (text) => !!fromCode(area, one.load, text));
        if (code) await once(one, "armed", () => fromCode(area, one.load, code));
      }
      await once(one, "said", async () => {
        const left = await ask("How did you leave the page?", ["I reloaded it", "I closed the app completely", "In another way"]);
        const restore = test.leave === "reload" ? "It did not" : await ask("Did the app offer Restore when you opened it?", ["It did not", "Yes, and I declined", "Yes, and I accepted"]);
        return { left: { "I reloaded it": "reload", "I closed the app completely": "close" }[left] || "other", restore: { "It did not": "not offered", "Yes, and I declined": "declined" }[restore] || "accepted" };
      });
      say("Starting the app's code. Keep this page open.");
      await once(one, "ended", async () => {
        let storage = null;
        try { storage = local() ? watched(local()) : null; } catch { /* boot has the error */ }
        const ws = await workspace(one, { storage: storage && storage.storage });
        const started = short(ws.status());
        await Promise.race([ws.flush(), sleep(120000)]);
        const status = short(ws.status());
        const fresh = await workspace(one);
        return { recovered: await stored(one), counted: fresh.history("d1")?.totals.answered ?? 0, started, status, copiesLeft: answersIn(look(local), scope).length, beforeApp: reopened.beforeApp.length };
      });
      return `${one.id} is finished. Its records are on the platform.`;
    }

    // Starts a test, or goes on with it after the page was left. One at a time.
    async function test(id) {
      const all = attempts(await evidence.all());
      const going = all.find((one) => one.begun && !one.ended);
      if (going && going.id !== id) return `${going.id} is not finished. Go on with it first.`;
      if (going) return going.load === load ? `${id} has begun in this page. Leave the page as described, then ${again(id)}.` : finish(going);
      return begin({ id, n: all.filter((one) => one.id === id).length + 1, test: TESTS.find((one) => one.id === id) });
    }

    // From storage alone, for every place, on any device. Another place's answers are also
    // counted here, by a read of this device's own.
    async function results() {
      const out = [];
      for (const [key, { name, device: from, run: at }] of Object.entries(PLACES)) {
        const records = await createEvidence({ ...raw, run: at, device: from, load, build, kind, pause: sleep }).all();
        if (!records.length) continue;
        const judged = judge(records);
        for (const shown of key === place ? [] : judged.tests) {
          const done = shown.attempts.filter((one) => one.ended);
          const counts = [];
          for (const one of done) counts.push(`${(await stored({ ...one, from: at })).length} (recorded there: ${one.ended.recovered.length})`);
          if (counts.length) shown.why += ` Answers read by this device: ${counts.join(", ")}.`;
        }
        out.push({ place: key, name, records, ...judged });
      }
      return out;
    }

    return { preflight, test, results, evidence: () => evidence };
  }

  const api = { PLACES, IDS, createDiagnosis, toCode, fromCode };
  if (node) module.exports = api;
  else root.TD11.diagnosis = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
