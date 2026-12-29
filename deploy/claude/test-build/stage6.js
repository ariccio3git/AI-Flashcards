// TEST BUILD ONLY (build.js --stage6). Runs the private maintenance test, stage 6, on the
// application itself: it gives the app a disposable area instead of the user's storage,
// makes up the study, lets the app's own automatic compaction work, and compares what is
// stored before and after. docs/validation.md "Stage 6 test build".
//
// Four areas, all through the adapter's `testArea` (private-test/<name>/):
//   s6-runs            one document for each run, which both devices read
//   s6-<n>             what the application sees. Compaction works here and nowhere else
//   s6-<n>-originals   an untouched copy of every document the app wrote. Never compacted.
//                      Nothing is removed from s6-<n> before its copy is here
//   s6-<n>-evidence    what happened, written once. The report is made from it, on either
//                      device and after a force-close
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const F = root.Flashcards;
  const D = node ? require("../../../src/core/documents.js") : F.documents;
  const { toLocalDate } = node ? require("../../../src/core/dates.js") : F.dates;
  const { createArtifactAdapter } = node ? require("../../../src/storage/artifact-adapter.js") : F.artifactAdapter;
  const { createMemoryAdapter } = node ? require("../../../src/storage/memory-adapter.js") : F.memoryAdapter;
  const { createRecovery } = node ? require("../../../src/storage/recovery.js") : F.recovery;
  const { describePlatform } = node ? require("../../../src/platform/platform.js") : F.platform;
  const { saveView } = node ? require("../../../src/ui/save-model.js") : F.saveModel;
  const I = node ? require("./integrity.js") : root.Stage6.integrity;
  const W = node ? require("./workload.js") : root.Stage6.workload;
  const { report, failures, statusIn, tooLittle, LOOKS } = node ? require("./report.js") : root.Stage6.report;

  const ENOUGH = 20; // as in maintenance.js: fewer loose documents are left alone
  const STOP_AT = 3; // documents already removed when the app is to be force-closed
  const MINUTE = 60000;
  const SAVED = "All changes saved";
  const STEPS = {
    first: ["prepare", "automatic", "interrupt-first", "meet", "overlap", "study-a", "study-b", "final"],
    second: ["meet", "overlap", "study-a", "study-b", "interrupt-second", "final"],
  };
  const TITLES = {
    prepare: "making up decks and study, with compaction off", automatic: "automatic compaction", "interrupt-first": "force-close during compaction",
    meet: "both devices see the same", overlap: "both devices compact at once", "study-a": "studying while the first device compacts",
    "study-b": "studying while the second device compacts", "interrupt-second": "force-close during compaction", final: "last comparison",
  };

  class Stop extends Error {} // the run is over: nothing more is written or removed
  class NotTested extends Error {} // this step shows nothing; the run goes on

  // Only documents of this test may be reached, whatever the code above asks for. The
  // user's ordinary area, and any other test's, are refused before the platform is asked.
  function fence(claude) {
    return Object.freeze({
      async use(name) {
        if (name !== "db") return claude.use(name);
        const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
        const uid = db && user ? await user.id() : null;
        if (!uid) return null;
        const inside = (path) => {
          if (typeof path !== "string" || !path.startsWith(`data/users/${uid}/private-test/s6-`) || path.includes("..")) {
            throw Object.assign(new TypeError(`Outside the test area: ${path}`), { code: "invalid_argument" });
          }
          return path;
        };
        return Object.freeze({ doc: (path) => db.doc(inside(path)), collection: (path) => db.collection(inside(path)) });
      },
    });
  }

  // ui: status(text, figures), ask({ title, lines, choices: [{ id, label }], strong }) which
  // resolves to a choice, dismiss(), report(text, verdict).
  // bar(): the save status on screen, or null if none is shown. about: the device, in words.
  // pace: 1. Tests shorten every wait with it; the figures of a real run are not touched.
  function createStage6({
    claude, page = null, browserStorage = null, build, ui, bar = () => null, about = "", now = () => Date.now(), pace = 1,
    timer = (work, ms) => setTimeout(work, ms), random = Math.random,
  }) {
    const fenced = fence(claude);
    const pageId = Array.from({ length: 6 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(random() * 31)]).join("");
    const clock = { date: null };
    const iso = (at = now()) => new Date(at).toISOString();
    const sleep = (ms) => new Promise((resolve) => { timer(resolve, Math.max(5, ms * pace)); });

    // The switches of the application's maintenance. Off, except while a step needs them.
    // Permanent deletion has no switch: it cannot be turned on.
    const switches = Object.preventExtensions(Object.defineProperties({}, {
      compaction: { value: false, writable: true, enumerable: true },
      automatic: { value: false, writable: true, enumerable: true },
      purge: { value: false, writable: false, enumerable: true },
    }));

    let run = null; // { n, name, base, build, at }
    let me = null; // "first" or "second"
    let storage = null; // what the application gets
    let area = null; // the same area, without the instruments
    let originals = null;
    let evidence = null;
    let ws = null; // the application's own workspace
    let over = false; // a finished or stopped run: only looking is left
    let halted = null;
    const other = () => (me === "first" ? "second" : "first");

    // Repeats what the platform did not answer or found too much. Anything else is final.
    async function patient(call) {
      for (let wait = 1000, tries = 0; ; wait = Math.min(15000, wait * 2)) {
        try {
          return await call();
        } catch (error) {
          if (!["unavailable", "resource_exhausted"].includes(error?.code) || ++tries > 10) throw error;
          await sleep(wait);
        }
      }
    }

    // Fails closed: no area, or one that is not disposable, means no run and no app.
    async function openArea(name, resume = null) {
      const adapter = await createArtifactAdapter({ claude: fenced, page: resume, testArea: name });
      if (!adapter || adapter.disposable !== true) throw new Error("The disposable test area could not be opened. Nothing was started.");
      return adapter;
    }

    /* ---------- evidence ---------- */

    const known = new Map();
    // Written once: the first one counts. id: "<what>~<device>" where both devices write it.
    async function put(id, data = {}) {
      const had = await seen(id);
      if (had) return had;
      const doc = { k: id, device: me, page: pageId, at: iso(), ...JSON.parse(JSON.stringify(data)) };
      await patient(() => evidence.set(`app/evidence/${id}`, doc));
      known.set(id, doc);
      return doc;
    }
    async function seen(id) {
      if (known.has(id)) return known.get(id);
      const doc = await patient(() => evidence.get(`app/evidence/${id}`));
      if (doc) known.set(id, doc);
      return doc || null;
    }
    const everything = async () => Object.fromEntries(await patient(() => evidence.list("app/evidence")));
    const mine = (what) => `${what}~${me}`;
    const theirs = (what) => `${what}~${other()}`;

    async function stopped() {
      if (halted) return halted;
      halted = await seen("halt");
      if (halted) freeze();
      return halted;
    }
    const alive = () => { if (halted) throw new Stop(halted.reason); };
    // A lost or changed fact: nothing is removed any more, on either device, and all data stays.
    // The mark for both devices goes first, then `record`, what was found. Each is stored
    // even if the other can't be, and either alone makes the run a Fail (report.js).
    async function halt(reason, more = {}, record = null) {
      freeze();
      halted = { reason, ...more };
      try {
        halted = await put("halt", halted);
      } finally {
        await record?.();
      }
      throw new Stop(reason);
    }
    // A comparison that failed stops the run, also if the page that made it was closed
    // before it could say so.
    const failedBefore = (all) => { const [first] = failures(all); return first ? { reason: `A comparison failed earlier: ${first}.` } : null; };
    // Waits for something the other device writes. Null after `ms`; without it, for good.
    async function waitFor(id, ms = Infinity) {
      const from = now();
      for (;;) {
        if (await stopped()) alive();
        const doc = await seen(id);
        if (doc) return doc;
        if ((now() - from) > ms * pace) return null;
        await sleep(1000);
      }
    }
    // Whether a note was made by this page, not by one that was closed since.
    const ours = (doc) => doc?.page === pageId;

    /* ---------- the application's storage ---------- */

    let frozen = false;
    const checkpoints = new Set(); // paths known to be made by compaction
    const raws = new Map(); // originals as last read, by path
    const copied = new Set(); // originals known to have their copy
    const copying = new Set();
    let lostCopy = null;
    const unconfirmed = new Map(); // the user's writes without an answer: path -> since
    let current = null; // the automatic run that is under way
    let hook = null; // onRemove(count, run): awaited before a document is removed
    let ended = [];
    let wakeApp = null;

    function freeze() {
      frozen = true;
      switches.automatic = false;
      switches.compaction = false;
    }
    const learn = (path, raw) => {
      if (raw === undefined) return;
      if (D.generationOf(raw) > 0) checkpoints.add(path);
      else raws.set(path, raw);
    };
    function copy(path, doc) {
      const work = patient(() => originals.set(path, doc)).then(() => { copied.add(path); }, (error) => { lostCopy = error; });
      copying.add(work);
      work.then(() => copying.delete(work));
      return work;
    }
    async function copiesDone() {
      await Promise.all([...copying]);
      if (lostCopy) throw lostCopy;
    }

    // Asked right before each write and each removal, and never answered from memory while
    // the run goes on: the other device may have stopped it. No answer means no. What was
    // already sent when the mark was stored can still arrive (docs/validation.md).
    async function mayRemove() {
      if (await stopped() || frozen) throw Object.assign(new Error("The run is stopped. Nothing is removed."), { code: "unavailable" });
    }
    // The app repeats what got no answer, so this asks once each time. A stop is final.
    async function mayWrite() {
      if (!halted && await evidence.get("app/evidence/halt")) await stopped();
      if (halted) throw Object.assign(new Error("The run is stopped. Nothing is written."), { code: "invalid_argument" });
    }

    function instrument(real) {
      return {
        ...real,
        onResume(callback) {
          wakeApp = callback;
          return real.onResume(callback);
        },
        async get(path) {
          const raw = await real.get(path);
          learn(path, raw);
          return raw;
        },
        async set(path, doc) {
          if (D.generationOf(doc) > 0) {
            await mayRemove();
            await real.set(path, doc);
            checkpoints.add(path);
            if (current) current.checkpoints.push(path);
            return;
          }
          if (over) throw Object.assign(new Error("The run is over."), { code: "unavailable" });
          // Restoring a deck writes on its own, not as a queued change of the user, and the
          // app says that it is restoring instead.
          if (!doc.kept && !doc.restored && !unconfirmed.has(path)) unconfirmed.set(path, now());
          await mayWrite();
          await real.set(path, doc);
          unconfirmed.delete(path);
          copy(path, doc);
        },
        // Only compaction removes documents.
        async delete(path) {
          if (frozen) await mayRemove();
          if (!checkpoints.has(path) && !copied.has(path)) {
            if (await originals.get(path) === undefined) {
              if (!raws.has(path)) throw Object.assign(new Error("There is no copy of this document."), { code: "unavailable" });
              await originals.set(path, raws.get(path));
            }
            copied.add(path);
          }
          if (hook && current) await hook(current.removed.length, current);
          await mayRemove();
          await real.delete(path);
          if (current) current.removed.push(path);
        },
      };
    }

    // The application's timers. Of all its timed work only automatic upkeep returns a
    // promise, so its begin and end can be seen without changing it.
    function delay(work, ms) {
      const planned = now();
      timer(() => {
        const before = current;
        const mineNow = { planned: iso(planned), waited: Math.round(ms), started: iso(), checkpoints: [], removed: [] };
        current = mineNow;
        const result = work();
        if (typeof result?.then !== "function") {
          current = before;
          return;
        }
        const end = () => { mineNow.ended = iso(); if (current === mineNow) current = null; ended.push(mineNow); };
        result.then(end, end);
      }, ms * pace);
    }

    // One automatic compaction by the application: the switches on, and the app told that
    // it came back to the foreground, after which it plans its upkeep 30 to 90 s ahead.
    async function automatic(onRemove = null) {
      alive();
      if (over || frozen || storage?.disposable !== true || area?.disposable !== true) throw new Error("Compaction may only run in the disposable test area.");
      ended = [];
      hook = onRemove;
      switches.compaction = true;
      switches.automatic = true;
      try {
        for (let from = null; !ended.length; await sleep(1000)) {
          if (await stopped()) alive();
          if (!current && (from === null || now() - from > 3 * MINUTE * pace)) { from = now(); wakeApp(); }
        }
        return ended[0];
      } finally {
        switches.automatic = false;
        switches.compaction = false;
        hook = null;
      }
    }

    // Decks with enough loose documents, counted as the application does.
    const waitingGroups = (docs) => {
      const groups = {};
      for (const { kind, deckId, generation, bytes } of docs) {
        if (deckId && !(generation > 0 && bytes > D.LIMITS.documentBytes / 2)) groups[`${kind} ${deckId}`] = (groups[`${kind} ${deckId}`] || 0) + 1;
      }
      return Object.values(groups).filter((count) => count >= ENOUGH).length;
    };
    async function compactAll(onRemove = null) {
      const runs = [];
      for (let i = 0; i < 6; i++) {
        if (!waitingGroups(await patient(() => I.readAll(area)))) break;
        ui.status(`${TITLES[step]}: the app compacts by itself within 90 seconds`);
        runs.push(await automatic(removedIn(runs) ? null : onRemove));
      }
      return runs;
    }
    const removedIn = (runs) => runs.reduce((sum, one) => sum + one.removed.length, 0);

    /* ---------- work and comparison ---------- */

    let step = null;

    async function work(name, round = 1) {
      const unit = W.unitId(name, round);
      if (await seen(`work-${unit}`)) return;
      ui.status(`${TITLES[step]}: studying (made up)`);
      await ws.sync();
      const operations = await W.perform(ws, unit, run.base, clock, alive);
      await settled();
      await put(`work-${unit}`, { unit, operations });
      // Up to 10 s to see that all is called saved now. If it isn't, the step says so.
      const had = watched.saved;
      for (let i = 0; i < 20 && watched.saved - had < LOOKS; i++) await sleep(500);
    }
    async function settled() {
      await ws.flush();
      const { unsaved, failures } = ws.status();
      if (unsaved || failures.length) throw new Error("Some made-up work was not saved.");
      await copiesDone();
    }

    // What the units of work must have led to, worked out in memory without compaction.
    let expected = { units: "", seen: null };
    async function replay(units) {
      if (expected.units === units.join()) return expected.seen;
      const local = { date: null };
      const memory = I.createWorkspace({ adapter: createMemoryAdapter(), today: () => local.date || run.base, appVersion: "stage-6-replay", delay: () => {} });
      await memory.load();
      for (const unit of units) await W.perform(memory, unit, run.base, local);
      expected = { units: units.join(), seen: I.repeatable(I.snapshot(memory, run.base)) };
      return expected.seen;
    }

    // Compares what is stored now with (1) the untouched originals, fact by fact and as a
    // user sees it, (2) the same work done in memory, (3) the open application. Any
    // difference stops the run. Only called while neither device writes.
    // A comparison already made before the page was closed stands: its moment has passed.
    async function verify(label) {
      alive();
      const earlier = await seen(mine(`check-${label}`));
      if (earlier && !earlier.ok) await halt(`A learning fact is lost or changed (${label}).`, { differences: earlier.differences });
      if (earlier) return earlier;
      ui.status(`${TITLES[step]}: comparing`);
      await settled();
      const stored = await patient(() => I.readAll(area));
      const kept = await patient(() => I.readAll(originals));
      // A document that is still there but was not copied, for example because the app was
      // closed in between. It is an original itself, so copying it hides nothing.
      const have = new Set(kept.map((doc) => doc.path));
      const late = stored.filter((doc) => !doc.generation && !have.has(doc.path));
      for (const doc of late) await patient(() => originals.set(doc.path, doc.raw));
      const [a, b] = [I.factsOf([...kept, ...late]), I.factsOf(stored)];
      const units = Object.values(await everything()).filter((doc) => doc.unit).map((doc) => doc.unit).sort((x, y) => W.orderOf(x) - W.orderOf(y));
      const sync = await ws.sync();
      const [before, after] = [I.snapshot(await I.viewOf([...kept, ...late], run.base), run.base), I.snapshot(await I.viewOf(stored, run.base), run.base)];
      const open = I.snapshot(ws, run.base);
      const [planned, repeated] = [await replay(units), I.repeatable(after)];

      const found = [
        ...a.problems.concat(b.problems).map((one) => `unreadable: ${one}`),
        ...I.differences(a.merged, b.merged).map((one) => `facts: ${one}`),
        ...I.AREAS.flatMap((name) => [
          ...I.differences(before[name], after[name]).map((one) => `${name}: ${one}`),
          ...I.differences(planned[name], repeated[name]).map((one) => `${name}, against the plan: ${one}`),
          ...I.differences(after[name], open[name]).map((one) => `${name}, in the open app: ${one}`),
        ]),
      ];
      if (sync.state !== "ready") found.push(`the app's workspace is ${sync.state}`);
      const result = {
        label, ok: !found.length, documents: stored.length, checkpoints: stored.filter((doc) => doc.generation).length,
        bytes: stored.reduce((sum, doc) => sum + doc.bytes, 0), originals: kept.length + late.length, late: late.length, facts: b.count,
        prints: { facts: I.print(b.merged), ...Object.fromEntries(I.AREAS.map((name) => [name, I.print(after[name])])) },
        differences: found.slice(0, 12), units: units.length, status: saveStatus(),
      };
      ui.status(`${TITLES[step]}: compared`, { documents: stored.length });
      const record = () => put(mine(`check-${label}`), result);
      if (found.length) await halt(`A learning fact is lost or changed (${label}).`, { differences: result.differences }, record);
      await record();
      return result;
    }
    // The other device compared the same moment: it must have found the same.
    async function same(label, own) {
      const their = await waitFor(theirs(`check-${label}`));
      if (!their.ok) await halt(`A learning fact is lost or changed on the other device (${label}).`, { differences: their.differences });
      if (I.text(their.prints) !== I.text(own.prints)) await halt(`The two devices do not see the same (${label}).`, { differences: I.differences(own.prints, their.prints) });
      return true;
    }

    /* ---------- the save status ---------- */

    // "All changes saved" must never stand on the screen while a write has no answer.
    // The page draws a moment after a change, so a claim counts if it stays for over a
    // second and is there at two looks in a row.
    // What counts as having watched it: `saving`, looks at which the screen said something
    // else while a write had no answer, over how many different writes (`saves`), and
    // `saved`, looks at which it called everything saved and that was so. By step, because
    // each step that saves needs enough of them (report.js).
    const none = () => ({ looks: 0, shown: 0, pending: 0, saving: 0, saves: 0, saved: 0, wrong: 0 });
    const watched = { ...none(), last: null, steps: {} };
    const watchedWrites = new Set();
    let noted = null; // storing the first wrong claim of this page
    let previous = new Set();
    function lookAtStatus() {
      if (over || !ws) return;
      const status = ws.status();
      const view = saveView({ access: status.state, persistent: true, status }).text;
      const said = bar();
      const waiting = new Set([...unconfirmed].filter(([, since]) => now() - since > 1000).map(([path]) => path));
      const count = (name, by = 1) => { for (const one of [watched, watched.steps[step || "start"] ||= none()]) one[name] += by; };
      const claims = (said || "").includes(SAVED);
      count("looks");
      if (said) count("shown");
      if (unconfirmed.size) count("pending");
      if (claims && !unconfirmed.size && view === SAVED) count("saved");
      if (said && !claims && unconfirmed.size) {
        const fresh = [...unconfirmed.keys()].filter((path) => !watchedWrites.has(path));
        fresh.forEach((path) => watchedWrites.add(path));
        count("saving");
        count("saves", fresh.length);
      }
      const stays = claims && [...waiting].some((path) => previous.has(path));
      if (stays || (view === SAVED && unconfirmed.size)) {
        count("wrong");
        watched.last = { at: iso(), screen: said, model: view, unconfirmed: unconfirmed.size };
        // At once: the page may be closed before its next result.
        noted ||= put(mine(`wrong-${pageId}`), { step, status: saveStatus() }).catch(() => { noted = null; });
      }
      previous = claims ? waiting : new Set();
    }
    const saveStatus = () => JSON.parse(JSON.stringify({ ...watched, atEnd: bar() })); // as it is now

    /* ---------- the steps ---------- */

    const check = (name, ok, detail = "") => ({ name, ok: !!ok, detail: String(detail) });
    const compared = (one) => check(`nothing lost or changed: ${one.label}`, one.ok, `${one.documents} documents, ${one.facts.answers} answers`);

    async function interrupt() {
      const reached = await seen(mine("reached"));
      if (!reached) {
        await work(step);
        const before = await verify(`${step}-before`);
        let skipped = false;
        const runs = await compactAll(async (count, one) => {
          if (count !== STOP_AT) return;
          // First what this page has seen so far: it is about to be closed.
          await put(mine(`status-${pageId}`), { step, status: saveStatus() });
          await put(mine("reached"), { removed: one.removed, checkpoints: one.checkpoints, started: one.started, documents: before.documents });
          ui.status(`${TITLES[step]}: now`);
          await ui.ask({
            strong: true, title: "Force-close the app now",
            lines: ["Compaction is stopped in the middle: some documents are removed, the others are not.",
              "Desktop: close this browser tab. iPhone: swipe the Claude app away in the app switcher.",
              "Then open this Artifact again. The test goes on by itself."],
            choices: [{ id: "skip", label: "I can't: skip this (Not Tested)" }],
          });
          skipped = true;
          await put(mine("skipped"));
        });
        if (skipped) throw new NotTested("The force-close was skipped.");
        throw new NotTested(`Compaction removed only ${removedIn(runs)} documents, so there was nothing to interrupt.`);
      }
      if (reached.page === pageId || await seen(mine("skipped"))) throw new NotTested("The app was not closed at the interruption.");
      const back = await put(mine("reopened"));
      const found = await verify(`${step}-reopened`);
      const there = new Set((await patient(() => I.readAll(area))).map((doc) => doc.path));
      const partly = reached.checkpoints.length > 0 && reached.checkpoints.every((path) => there.has(path)) && !reached.removed.some((path) => there.has(path));
      const runs = await compactAll();
      const after = await verify(`${step}-finished`);
      return {
        runs, checks: [
          check("closed in the middle of a compaction, and opened as a new page", partly, `${reached.removed.length} removed, ${found.documents} left; ${reached.at} to ${back.at}`),
          compared(found),
          // By the stored comparisons: a page closed since may have made the run itself. Only
          // compaction removes documents.
          check("the next automatic run finished the work", after.documents < found.documents, `${found.documents} → ${after.documents} documents`),
          compared(after),
        ],
      };
    }

    // One device compacts and stops after its first removal until the other has studied.
    async function studyDuring(letter, compactor) {
      if (me === compactor) {
        await work(`load-${letter}`);
        const before = await verify(`study-${letter}-before`);
        await put(`loaded-${letter}`);
        let answered = null;
        let held = null;
        const runs = await compactAll(async (count) => {
          if (count !== 1) return;
          held = await put(`holding-${letter}`);
          ui.status(`${TITLES[step]}: stopped in the middle until the other device has studied`);
          answered = await waitFor(`studied-${letter}`, 10 * MINUTE);
        });
        // Both notes are stored before the other one is looked for, so the other device
        // never begins to study unnoticed: nothing is compared while it writes.
        await put(`too-late-${letter}`);
        const during = !!answered && ours(held);
        if (!answered && await seen(`studying-${letter}`)) answered = await waitFor(`studied-${letter}`);
        await put(`compacted-${letter}`, { removed: removedIn(runs) });
        const after = await verify(`study-${letter}`);
        await same(`study-${letter}`, after);
        if (!during || !answered.answers) throw new NotTested("The other device did not study during the compaction.");
        return {
          runs, checks: [
            check("the other device studied while a compaction was half done", held.at < answered.at, `${held.at} to ${answered.at}, ${answered.answers} answers`),
            check("compaction went on and removed documents", removedIn(runs) > 0, `${before.documents} → ${after.documents} documents, with the new answers`),
            compared(after), check("both devices see the same", true),
          ],
        };
      }
      await waitFor(`loaded-${letter}`);
      ui.status(`${TITLES[step]}: waiting for the other device to compact`);
      let result = null;
      for (;;) {
        if (await seen(`compacted-${letter}`)) break;
        if (!(await waitFor(`holding-${letter}`, 2000))) continue;
        await put(`studying-${letter}`);
        if (!(await seen(`studied-${letter}`)) && !(await seen(`work-${W.unitId(`live-${letter}`)}`)) && await seen(`too-late-${letter}`)) {
          await put(`studied-${letter}`, { answers: 0 });
          break;
        }
        const before = I.factsOf(await patient(() => I.readAll(originals))).count.answers;
        await work(`live-${letter}`);
        const answers = I.factsOf(await patient(() => I.readAll(originals))).count.answers - before;
        result = await put(`studied-${letter}`, { answers });
        break;
      }
      await waitFor(`compacted-${letter}`);
      const after = await verify(`study-${letter}`);
      await same(`study-${letter}`, after);
      if (!result) throw new NotTested("The other device was not in the middle of a compaction.");
      return { checks: [check("studied and saved while the other device compacted", result.answers > 0, `${result.answers} answers`), compared(after), check("both devices see the same", true)] };
    }

    const RUN = {
      async prepare() {
        await work("base");
        const before = await verify("prepared");
        const locked = [await ws.compact(), await ws.sweep()].map((one) => one.code);
        const list = (await patient(() => index.list("app/runs"))).filter(([, doc]) => doc.n === run.n);
        if (list.length > 1) await halt("Two devices started this run at once. Start a new one, on one device only.", { kind: "abandoned" });
        return {
          checks: [
            compared(before),
            check("with the switches off nothing is compacted", locked[0] === "disabled" && before.checkpoints === 0, locked[0]),
            check("permanent deletion is locked", locked[1] === "disabled" && !ws.status().canDeleteForever, locked[1]),
          ],
        };
      },
      async automatic() {
        const before = await verify("automatic-before");
        const runs = await compactAll();
        const after = await verify("automatic-after");
        if (!removedIn(runs)) throw new NotTested("The app compacted nothing.");
        const unchanged = Object.keys(before.prints).every((name) => before.prints[name] === after.prints[name]);
        return {
          runs, checks: [
            check("the app compacted by itself", true, `${runs.length} runs, ${before.documents} → ${after.documents} documents`),
            check("the same fingerprints before and after", unchanged), compared(after),
          ],
        };
      },
      "interrupt-first": interrupt,
      "interrupt-second": interrupt,
      async meet() {
        if (me === "first") {
          ui.status(`${TITLES[step]}: open this Artifact on the second device and choose “This is the second device”`);
          await waitFor("joined~second");
        } else {
          ui.status(`${TITLES[step]}: waiting for the first device`);
          await waitFor("result-interrupt-first~first");
        }
        const own = await verify("meet");
        await same("meet", own);
        return { checks: [compared(own), check("both devices see the same", true)] };
      },
      async overlap() {
        const all = [];
        const rounds = [];
        let last = null;
        for (let round = 1; round <= 2; round++) {
          await work(`overlap-${me}`, round);
          await put(mine(`ready-${round}`));
          ui.status(`${TITLES[step]}: waiting for the other device`);
          await waitFor(theirs(`ready-${round}`));
          const before = await verify(`overlap-${round}-before`);
          await same(`overlap-${round}-before`, before);
          let saw = null;
          const runs = await seen(mine(`ran-${round}`)) ? [] : await compactAll(async (count, one) => {
            if (count !== 0 || saw !== null) return;
            const note = await put(mine(`holding-${round}`), { checkpoints: one.checkpoints, started: one.started });
            ui.status(`${TITLES[step]}: waiting for the other device to compact too`);
            saw = !!(await waitFor(theirs(`holding-${round}`), 5 * MINUTE)) && ours(note);
          });
          const my = await put(mine(`ran-${round}`), { saw: saw === true, removed: runs.flatMap((one) => one.removed) });
          const their = await waitFor(theirs(`ran-${round}`));
          last = await verify(`overlap-${round}`);
          await same(`overlap-${round}`, last);
          const gone = new Set(their.removed);
          all.push(...runs);
          rounds.push({ round, both: my.saw && their.saw, common: my.removed.filter((path) => gone.has(path)).length, documents: [before.documents, last.documents] });
          if (my.saw && their.saw) break;
        }
        const good = rounds.find((one) => one.both);
        if (!good) throw new NotTested("The two compactions did not overlap.");
        return {
          runs: all, rounds, checks: [
            // Not from clocks: each device saw the other's note before removing anything,
            // and each note was written after its own checkpoints were verified.
            check("both had verified checkpoints and removed nothing yet, at the same time", true, `round ${good.round}; ${good.common} documents replaced by both`),
            check("fewer documents afterwards", good.documents[1] < good.documents[0], good.documents.join(" → ")), compared(last), check("both devices see the same", true),
          ],
        };
      },
      "study-a": () => studyDuring("a", "first"),
      "study-b": () => studyDuring("b", "second"),
      async final() {
        if (me === "first") {
          ui.status(`${TITLES[step]}: waiting for the force-close on the second device`);
          await waitFor("result-interrupt-second~second");
        }
        const own = await verify("final");
        await same("final", own);
        return { checks: [compared(own), check("both devices see the same", true), check("permanent deletion stayed locked", !ws.status().canDeleteForever && (await ws.sweep()).code === "disabled")] };
      },
    };

    async function steps() {
      for (const name of STEPS[me]) {
        if (await stopped()) alive();
        const failed = failedBefore(await everything());
        if (failed) await halt(failed.reason);
        step = name;
        if (await seen(mine(`result-${name}`))) continue;
        let made;
        try {
          made = await RUN[name]();
        } catch (error) {
          if (!(error instanceof NotTested)) throw error;
          await settled();
          made = { checks: [], why: error.message };
        }
        const { checks, runs = [], rounds = [] } = made;
        // The save status over all pages this step was done on, closed ones too.
        const status = saveStatus();
        const all = { ...(await everything()), now: { device: me, page: pageId, status } };
        const { wrong, saving, saves, saved } = statusIn(all, me, name);
        checks.push(check("never called saved without a confirmation", !wrong, wrong ? `${wrong} times` : `seen ${saving} times during ${saves} saves, and ${saved} times when all was saved`));
        const why = made.why || tooLittle(all, me, name);
        await put(mine(`result-${name}`), {
          step: name, title: TITLES[name], outcome: checks.some((one) => !one.ok) ? "Fail" : why ? "Not Tested" : "Pass", why, checks,
          runs: runs.map((one) => ({ ...one, checkpoints: one.checkpoints.length, removed: one.removed.length })), rounds, status,
        });
      }
      await put(mine("done"));
    }

    // With what this page knows but could not store, or has not stored yet.
    async function text() {
      await noted;
      const all = await everything();
      if (halted && !all.halt) all.halt = { device: me, page: pageId, at: iso(), ...halted };
      if (watched.looks) all.now = { device: me, page: pageId, at: iso(), status: saveStatus() };
      return report({ run, evidence: all, steps: STEPS, titles: TITLES, build, at: iso() });
    }
    async function finish() {
      over = true;
      freeze();
      const made = await text();
      ui.status(halted ? "stopped" : "finished");
      ui.report(made.text, made.verdict);
    }

    async function go() {
      for (;;) {
        try {
          await put(`opened-${pageId}~${me}`, { about, build });
          await steps();
          ui.status("waiting for the other device to finish");
          await waitFor(theirs("done"), 2 * MINUTE);
          return await finish();
        } catch (error) {
          if (error instanceof Stop || halted) return finish();
          const choice = await ui.ask({
            title: "The test is paused", lines: [`${TITLES[step] || "start"}: ${error?.message || error}`, "Nothing is judged from this. Check the connection, then go on."],
            choices: [{ id: "again", label: "Go on" }, { id: "stop", label: "End this run" }],
          });
          lostCopy = null;
          if (choice === "stop") await abandon().catch(() => {});
        }
      }
    }
    const abandon = async () => { await halt("Ended by the tester.", { kind: "abandoned" }); };

    /* ---------- which run, and which device ---------- */

    let index = null;
    const roleKey = (n) => `flashcards-stage6.${n}`;
    const remember = (n, role) => { try { browserStorage?.setItem(roleKey(n), role); } catch { /* asked again after a reload */ } };
    const recall = (n) => { try { return browserStorage?.getItem(roleKey(n)) || null; } catch { return null; } };

    async function chooseRun() {
      index = await openArea("s6-runs");
      const latest = (await patient(() => index.list("app/runs"))).map(([, doc]) => doc).sort((a, b) => a.n - b.n || (a.k < b.k ? 1 : -1)).pop() || null;
      const use = async (found) => {
        run = { n: found.n, name: `s6-${found.n}`, base: found.base, build: found.build, at: found.at };
        [area, originals, evidence] = [await openArea(run.name, page), await openArea(`${run.name}-originals`), await openArea(`${run.name}-evidence`)];
        known.clear();
      };
      const begin = async () => {
        const n = (latest?.n || 0) + 1;
        const k = `${String(n).padStart(4, "0")}~${pageId}`;
        const doc = { k, n, build, base: toLocalDate(new Date(now())), at: iso() };
        await patient(() => index.set(`app/runs/${k}`, doc));
        await use(doc);
        me = "first";
        remember(n, me);
      };
      const START = { id: "start", label: "Start (this is the first device)" };
      const ABOUT = ["Made-up data only, in a separate test area. Your other data is not opened.", "Keep the screen on and this page in front. About 20 to 30 minutes, mostly by itself."];
      if (!latest) {
        await ui.ask({ title: "Automatic compaction test", lines: ABOUT, choices: [START] });
        return begin();
      }
      await use(latest);
      const failed = failedBefore(await everything());
      halted = await seen("halt") || failed;
      const finished = halted || (await seen("done~first") && await seen("done~second"));
      if (finished || latest.build !== build) {
        me = recall(run.n) || "first";
        // For the other device. Without it, what is recorded still makes the run a Fail.
        if (failed) await put("halt", failed).catch(() => {});
        const choice = await ui.ask({
          title: `Run ${run.n} ${halted ? "was stopped" : finished ? "is finished" : "was made by another build"}`, lines: ["Its data and evidence stay as they are."],
          choices: [{ id: "view", label: "Show its report" }, { id: "start", label: "Start a new run (this is the first device)" }],
        });
        if (choice === "start") { halted = null; return begin(); }
        over = true;
        return undefined;
      }
      me = recall(run.n);
      if (!["first", "second"].includes(me)) {
        const joined = !!(await seen("joined~second"));
        me = await ui.ask({
          title: `Run ${run.n} is in progress`, lines: ABOUT,
          choices: [{ id: "second", label: joined ? "This is the second device, opened again" : "This is the second device" }, { id: "first", label: "This is the first device, opened again" }],
        });
        remember(run.n, me);
      }
      return undefined;
    }

    // Stands in for the application's way to open its platform. The user's ordinary
    // storage is never given to the app, and there is no way back to it: without the test
    // area this fails, and the app shows that it can't be reached. No AI is passed on.
    async function openPlatform(open, options) {
      try {
        const real = await open({ ...options, claude: fenced });
        if (!real.storage) throw new Error("There is no personal storage here, so there is no test area. Nothing was started.");
        await chooseRun();
        ui.dismiss();
        if (!over) await put(`joined~${me}`, { about });
        storage = Object.freeze(instrument(area));
        const { name, capabilities } = real;
        return describePlatform({
          name, storage, ai: null, saveFile: real.saveFile, capabilities: { ...capabilities, ai: "unavailable" },
          recovery: browserStorage ? createRecovery({ storage: browserStorage, scope: storage.scope }) : null,
        });
      } catch (error) {
        storage = null;
        ui.status(`not started: ${error?.message || error}`);
        throw error;
      }
    }

    // Stands in for createWorkspace. Only the workspace on the test area gets the
    // switches; any other, such as the one for the sample decks, is made as it was.
    function openWorkspace(create, options) {
      if (!storage || options.adapter !== storage) return create(options);
      ws = create({ ...options, today: () => clock.date || options.today(), maintenance: switches, delay });
      timer(() => { if (over) finish(); else go(); }, 0);
      return ws;
    }

    return {
      openPlatform, openWorkspace, lookAtStatus, switches, text, abandon: () => abandon().catch(() => {}),
      state: () => ({ run, me, step, over, halted, page: pageId, watched: { ...watched } }),
    };
  }

  const api = { createStage6, fence, STEPS, TITLES };
  if (node) module.exports = api;
  else (root.Stage6 = root.Stage6 || {}).engine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
