// The tests themselves: A1 to A8 run by themselves on both devices, H1 to H6 need a
// person. They drive the production workspace through src/storage/private-test.js and
// record what they see; judge.js decides. Test code, not part of the app.
//
// Order between the devices comes from steps stored on the platform, never from a clock.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const F = root.Flashcards || {};
  const { openPrivateTest } = node ? require("../../src/storage/private-test.js") : F.privateTest;
  const { createWorkspace } = node ? require("../../src/storage/workspace.js") : F.workspace;
  const { ACCEPTED } = node ? require("../../src/storage/maintenance.js") : F.maintenance;
  const { createArtifactAdapter } = node ? require("../../src/storage/artifact-adapter.js") : F.artifactAdapter;
  const { createRecovery } = node ? require("../../src/storage/recovery.js") : F.recovery;
  const D = node ? require("../../src/core/documents.js") : F.documents;
  const { createGuard, newBudget } = node ? require("./guard.js") : root.MH.guard;
  const { createEvidence } = node ? require("./evidence.js") : root.MH.evidence;
  const { TESTS } = node ? require("./judge.js") : root.MH.judge;

  const DAY = "2027-03-05"; // made up, and the same on every device
  const KINDS = ["control", "content", "progress"];
  const AUTO = TESTS.filter((one) => one.auto).map((one) => one.id);
  const FOREVER = { confirmed: true };
  const AGAIN = "again"; // the test goes on after the next page load
  const OPPOSITE = { laptop: "iphone", iphone: "laptop" };

  // The test did not take place: Not Tested, not Fail.
  const skip = (why) => { throw Object.assign(new Error(why), { skip: true }); };
  // Short text that two devices can compare. Not for security.
  function digest(value) {
    let [a, b] = [3735928559, 1103547991];
    for (const char of D.canonical(value)) {
      a = Math.imul(a ^ char.codePointAt(0), 2654435761) >>> 0;
      b = Math.imul(b ^ char.codePointAt(0), 1597334677) >>> 0;
    }
    return a.toString(36) + b.toString(36);
  }
  // All a user can see of a deck. What only this device knows is left out.
  function deckPrint(ws, deckId) {
    const { unsavedChanges, problems, ...deck } = ws.get(deckId) || {};
    return digest({ deck, history: ws.history(deckId), session: ws.activeSession(deckId) || null });
  }
  const print = (ws) => digest(ws.list().map((one) => [one.deckId, one.status, deckPrint(ws, one.deckId)]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  const card = (id, more = {}) => ({ id, front: `Question ${id}?`, back: `Answer ${id}`, ...more });
  const cards = (count, name = "c") => Array.from({ length: count }, (_, i) => card(`${name}${i + 1}`));
  const statusOf = (ws, deckId = "d1") => ws.list().find((one) => one.deckId === deckId)?.status;
  const answered = (ws, deckId = "d1") => ws.history(deckId)?.totals.answered;

  // claude, page, browserStorage: the platform's object, the window, localStorage or null.
  // say(text): the one instruction for the person. ask(question, answers): their answer.
  // online(): what the browser says. speed: 1; higher only in simulated tests.
  // rounds, library: smaller in simulated tests.
  function createHarness({
    claude, page = null, browserStorage = null, run, device, load, build, kind, say = () => {}, ask, online = () => true,
    speed = 1, rounds = 20, library = { decks: 52, cards: 68, least: 10e6 }, wall = () => Date.now(), mono = () => performance.now(), onChange = () => {},
  }) {
    const other = OPPOSITE[device];
    const budget = newBudget();
    let evidence = null;
    let raw = null; // { db, uid }: used only for evidence and for reading what must be empty
    let stopped = false;
    let running = 0;

    const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms / speed); });
    async function pause(ms) {
      await sleep(ms);
      if (stopped) skip("Stopped by you");
    }
    async function until(work, { ms = 180000, every = 250, why }) {
      for (const end = mono() + ms / speed; ;) {
        const found = await work();
        if (found) return found;
        if (mono() > end) return skip(why);
        await pause(every);
      }
    }
    // A read that may meet a dropped connection.
    const patient = async (call) => {
      try { return await call(); } catch (error) { if (error && error.code === "unavailable") return null; throw error; }
    };

    /* ---------- opening, and what must hold before anything is written ---------- */

    // Refuses an Artifact that holds the app's data or an earlier test's. Reads only.
    async function preflight() {
      if (ACCEPTED.compaction !== false || ACCEPTED.purge !== false) throw new Error("A production maintenance lock is open. Nothing may run.");
      const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
      const uid = db && user ? await user.id() : null;
      if (!uid) throw new Error("There is no personal storage here.");
      for (const path of [...KINDS.map((one) => `app/${one}`), "stage-c-td03/clocks", "private-test/pv10-1/app/shared", "private-test/pv10-1/app/live"]) {
        const found = await db.collection(`data/users/${uid}/${path}`).limit(1).get();
        if (!found.metadata || found.metadata.fromCache !== false) throw new Error("Storage did not answer for itself.");
        if (found.docs.length) throw new Error("This Artifact already holds other data. Use a new one.");
      }
      raw = { db, uid };
      evidence = createEvidence({ db, uid, run, device, load, build, kind, clock: () => new Date(wall()).toISOString(), pause: sleep, onChange });
      let kept = null; // was browser storage kept since the last page load? (TD-11)
      try {
        kept = browserStorage.getItem("mh-seen");
        browserStorage.setItem("mh-seen", load);
      } catch { kept = "not available"; }
      await evidence.add("load", { agent: page?.navigator?.userAgent || "none", earlierLoadInBrowser: kept });
      onChange();
    }

    /* ---------- plans: which attempt of which test both devices are on ---------- */

    async function plans() {
      return (await evidence.all()).filter((one) => one.type === "signal" && /^plan-\d+$/.test(one.name)).sort((a, b) => a.data.n - b.data.n);
    }
    // Only the laptop plans. Tests named get a new attempt, all others keep theirs.
    async function plan(ids, block = false) {
      const known = await plans();
      const before = known.at(-1)?.data || { n: 0, attempts: {} };
      const attempts = Object.fromEntries(TESTS.map(({ id }) => [id, before.attempts[id] ? before.attempts[id] + (ids.includes(id) ? 1 : 0) : 1]));
      const next = { n: before.n + 1, attempts, block, ids };
      await evidence.signal(`plan-${next.n}`, next);
      return next;
    }

    /* ---------- one test on this device ---------- */

    function context(id, attempt) {
      const guards = [];
      const failures = [];
      const areaOf = (own) => `mh-${run}-${id.toLowerCase()}-${attempt}${own ? `-${device[0]}` : ""}`;
      const name = (step) => `${id}-${attempt}-${step}`;
      const note = (type, body) => { evidence.add(type, { test: id, attempt, ...body }).catch((error) => { failures.push(error); }); };
      const refused = (why) => check("guard-held", false, why);
      function check(key, ok, detail = "", sort = "need") {
        note("check", { key, state: ok ? "yes" : "no", detail: String(detail), sort });
        return !!ok;
      }
      const T = {
        id, attempt, note, check, areaOf, guards,
        // Something the test depends on but does not judge.
        condition(key, ok, detail = "") { return check(key, ok, detail, "condition"); },
        // Taken once: after a reload the first one stands.
        signal: async (step, data) => (await T.mine(step)) || evidence.signal(name(step), data),
        mine: async (step) => (await evidence.seen(name(step), device)) || null,
        async theirs(step, options = {}) {
          return (await until(() => patient(() => evidence.seen(name(step), other)), { every: 200, why: `The other device did not get to “${step}”`, ...options })).data;
        },
        // Both are here; returns what the other one brought.
        async meet(step, data, options) {
          await T.signal(step, data);
          return T.theirs(step, options);
        },
        // Takes an area that is empty, or that this test took before.
        async claim({ own = false } = {}) {
          const area = areaOf(own);
          if (await evidence.seen(`area-${area}`, device)) return;
          for (const one of KINDS) {
            const found = await raw.db.collection(`data/users/${raw.uid}/private-test/${area}/app/${one}`).limit(1).get();
            if (found.docs.length || found.metadata.fromCache !== false) throw new Error("The test area is not empty.");
          }
          await evidence.signal(`area-${area}`);
        },
        guard({ own = false, hooks } = {}) {
          const guard = createGuard({ claude, area: areaOf(own), budget, hooks, onRefuse: refused });
          guards.push(guard);
          return guard;
        },
        // A new instance of the production workspace: what an app sees after a launch.
        async open({ own = false, hooks, keepCopies = false, skew = () => 0, ...switches } = {}) {
          const area = areaOf(own);
          if (!(await evidence.seen(`area-${area}`, device)) && !(await evidence.seen(`area-${area}`, other))) throw new Error("Nobody has taken this test area.");
          const guard = T.guard({ own, hooks });
          const ws = await openPrivateTest({
            claude: guard.claude, page, storage: keepCopies ? browserStorage : null, run: area, today: () => DAY, appVersion: "maintenance-harness",
            now: () => wall() + skew(), elapsed: () => mono() * speed, delay: (work, ms) => { setTimeout(work, ms / speed); }, ...switches,
          });
          if (!ws) throw new Error("There is no personal storage here.");
          const { state } = await ws.load();
          if (state === "load_failed") skip("The connection failed");
          if (state !== "ready") throw new Error(`The workspace is ${state}.`);
          return Object.assign(ws, { guard });
        },
        // What is stored, past the workspace: [id, document] by kind.
        async stored(options = {}) {
          const adapter = await createArtifactAdapter({ claude: T.guard(options).claude, testArea: areaOf(options.own) });
          const out = {};
          for (const one of KINDS) out[one] = await adapter.list(`app/${one}`);
          return out;
        },
      };
      return Object.assign(T, { failures });
    }
    // Waits until a change is confirmed.
    async function saved(result) {
      const answer = await result;
      if (!(answer.ok ?? ["recorded", "rated"].includes(answer.status))) throw new Error(`Refused: ${answer.code || JSON.stringify(answer.problems)}`);
      if (await answer.saved !== "confirmed") throw new Error("Not saved");
      return answer;
    }
    // A dropped connection is no result: Not Tested. Any other refusal is returned.
    async function steady(call) {
      const result = await call;
      if (result.code === "not_ready" || (result.code === "interrupted" && result.problems?.[0] === "unavailable")) skip("The connection failed");
      return result;
    }
    const answer = (ws, session, id, rating = "good") => ws.recordAssessment(session, id, { rating });
    const of = (list, deckId) => list.filter(([id]) => id.startsWith(`${deckId}~`));
    const facts = (stored, deckId) => of(stored.control, deckId).reduce((all, [, doc]) => D.absorb(all, D.copy(doc)), {});
    const has = (all, fact) => Object.keys(all[fact] || {}).length > 0;
    // Both see the same after reading storage afresh.
    async function compare(T, ws, step, key = "same") {
      const mine = print(ws);
      const theirs = await T.meet(step, { print: mine });
      return T.check(key, theirs.print === mine, `${mine} and ${theirs.print}`);
    }

    const goOn = (T) => `open this page again, press “Check and start”, then “${T.id}: start or continue”`;
    const samePage = (T) => { say(`This is still the same page. Close the app completely, ${goOn(T)}.`); return AGAIN; };
    // Tests that survive a page load: from the point where all was prepared, or anywhere
    // on the device that only reads. H2 only until the iPhone has begun. All others need a new attempt.
    async function resumable(T) {
      if (T.id === "H2") return device === "laptop" && !!(await T.mine("made")) && !(await evidence.seen(`H2-${T.attempt}-paused`, other));
      return ["H1", "H3", "H6"].includes(T.id) && (device === "laptop" || !!(await T.mine("prepared")));
    }

    // Reads storage afresh and records what was seen, which documents that came from and
    // when: enough to tell a late read from a deck that had moved on meanwhile.
    async function look(T, moment) {
      const reads = [];
      const time = () => new Date(wall()).toISOString();
      const ws = await T.open({ hooks: {
        before: async ({ op, kind: of }) => { if (op === "list") reads.push({ kind: of, from: time(), to: null, ids: [], pending: [] }); },
        after: async ({ op }, found) => {
          if (op !== "list") return;
          const read = reads.at(-1); // the workspace reads one after the other
          read.to = time();
          for (const one of found.docs) (one.metadata.hasPendingWrites ? read.pending : read.ids).push(one.id);
        },
      } });
      const session = ws.activeSession("d1");
      const seen = { print: print(ws), cards: ws.get("d1").cards.length, answered: answered(ws), session: session ? { id: session.id, answered: session.answered } : null };
      T.note("look", { moment, ...seen, reads });
      return { ...seen, paths: reads.flatMap((read) => read.ids.map((id) => `${read.kind}/${id}`)) };
    }
    const shown = ({ print: text, cards: count, session }) => `${text}, ${count} cards, session ${session ? `${session.id} with ${JSON.stringify(session.answered)} answered` : "none"}`;

    const scenarios = {
      async A1(T) {
        T.check("locks", ACCEPTED.compaction === false && ACCEPTED.purge === false, JSON.stringify(ACCEPTED));
        // The production rule on storage that is not test data. This one is no storage at all.
        const none = { disposable: false, get: async () => undefined, list: async () => [], set: async () => {}, delete: async () => { throw new Error("deleted"); } };
        const real = createWorkspace({ adapter: none, today: () => DAY, appVersion: "x", maintenance: { compaction: true, purge: true, automatic: true } });
        await real.load();
        T.check("locks-refuse", (await real.compact()).code === "disabled" && (await real.sweep()).code === "disabled" && real.status().canDeleteForever === false, "all switches on, storage not marked as test data");

        // Forbidden requests, against a stand-in that only counts what gets through.
        let through = 0;
        const reached = async () => { through += 1; return { exists: false, docs: [], metadata: { fromCache: false } }; };
        const fake = { doc: () => ({ get: reached, set: reached, delete: reached }), collection: () => ({ limit: () => ({ get: reached }), get: reached }) };
        const probe = createGuard({ claude: { use: async (what) => (what === "db" ? fake : { id: async () => "u" }) }, area: "mh-1-a1-1", budget: newBudget({ writes: 2, bytes: 100, deletes: 1 }) });
        const db = await probe.claude.use("db");
        const at = "data/users/u/private-test/mh-1-a1-1/app";
        const forbidden = [
          ...["data/users/u/app/content/d~1", "data/users/u/private-test/mh-1-a1-2/app/content/d~1", "data/users/u/private-test/pv10-1/app/live/x", "data/users/v/private-test/mh-1-a1-1/app/content/d~1",
            "data/users/u/mh-evidence/1/x", "data/users/u/stage-c-td03/clocks/x/y", `${at}/content/../../../app/content/x`, `${at}/other/x`, `${at}/content/x/y/z`, "tasks/t1", ""].flatMap((path) => [() => db.doc(path).set({}), () => db.doc(path).delete(), () => db.doc(path).get()]),
          () => db.collection("data/users/u/app/content").get(), () => db.collection("data/users/u/mh-evidence/1").limit(1).get(),
          () => db.doc(`${at}/content/d~1`).set({ big: "x".repeat(200) }),
        ];
        let held = 0;
        for (const call of forbidden) await (async () => call())().catch(() => { held += 1; });
        const early = through;
        await db.doc(`${at}/content/d~1`).set({});
        await db.doc(`${at}/content/d~1`).delete();
        await db.doc(`${at}/content/d~1`).delete().catch(() => { held += 1; });
        T.check("guard", held === forbidden.length + 1 && early === 0 && through === 2, `${held} of ${forbidden.length + 1} held back, ${early} got through`);

        await T.claim({ own: true });
        const ws = await T.open({ own: true });
        await saved(ws.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(2) }));
        const paths = Object.values(await T.stored({ own: true })).flat();
        T.check("separate", paths.length >= 3 && ws.list().length === 1, `${paths.length} documents in ${T.areaOf(true)}; the app's own area is empty`);
        await saved(ws.deleteDeck("d1"));
        T.check("switches-off", (await ws.compact()).code === "disabled" && (await ws.deleteForever("d1", FOREVER)).code === "disabled" && (await ws.sweep()).code === "disabled", "in the test area, with its switches off");
      },

      async A2(T) {
        if (device === "laptop") {
          await T.claim();
          const maker = await T.open();
          await saved(maker.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(12) }));
          await saved(maker.startSession("d1", { id: "s1", mode: "classic" }));
          await T.signal("made");
        } else await T.theirs("made");
        const ws = await T.open();
        await T.meet("go");
        // Four of the twelve cards are answered on both devices, neither seeing the other.
        const own = device === "laptop" ? cards(12).slice(0, 8) : cards(12).slice(4);
        const results = own.map(({ id }) => answer(ws, "s1", id, device === "laptop" ? "good" : "hard"));
        T.check("pending-shown", results.every((one) => one.status === "recorded") && ws.status().unsaved > 0 && ws.status().saving > 0, `${ws.status().unsaved} waiting`);
        for (const one of results) await saved(one);
        const after = ws.status();
        T.check("saved-shown", after.unsaved === 0 && after.failures.length === 0, `${after.unsaved} waiting`);
        T.condition("in-flight", ws.guard.stats.most >= 2 && ws.guard.stats.most <= 4, `${ws.guard.stats.most} at once`);
        // What the other device calls confirmed has to be in a read that starts now.
        const theirs = await T.meet("saved", { paths: [...ws.guard.stats.confirmed] });
        const listed = Object.entries(await T.stored()).flatMap(([one, found]) => found.map(([id]) => `${one}/${id}`));
        T.check("visible", theirs.paths.every((path) => listed.includes(path)), `${theirs.paths.length} documents of the other device`);
        const last = await T.open();
        T.check("counted-once", answered(last) === 12, `${answered(last)} of 12 cards`);
        await compare(T, last, "end");
      },

      async A3(T) {
        if (device === "laptop") {
          await T.claim();
          const ws = await T.open();
          await saved(ws.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(24) }));
          await saved(ws.startSession("d1", { id: "s1", mode: "classic" }));
          for (const { id } of cards(24)) await saved(answer(ws, "s1", id, id.endsWith("3") ? "again" : "good")); // over 20: the production threshold
        }
        await T.meet("written");
        const first = print(await T.open());
        if (device === "laptop") {
          await T.theirs("read");
          const count = (await T.stored()).progress.length;
          const worker = await T.open({ compaction: true });
          const result = await steady(worker.compact({ groups: 9 }));
          const left = await T.stored();
          const gone = worker.guard.stats.deleted;
          T.check("removed", result.ok && result.removed > 20 && left.progress.length < count && !gone.some((path) => left.progress.some(([id]) => path === `progress/${id}`)), `${count} documents became ${left.progress.length}; ${result.code || `${result.removed} removed`}`);
          await T.signal("compacted");
        } else {
          await T.signal("read");
          await T.theirs("compacted");
        }
        const second = print(await T.open());
        const other = await T.meet("end", { first, second });
        T.check("same", first === second && other.first === first && other.second === second, `before ${first}, after ${second}`);
      },

      async A4(T) {
        if (device === "laptop") {
          await T.claim();
          const maker = await T.open();
          await saved(maker.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(8) }));
          await T.signal("made");
        } else await T.theirs("made");
        let expected = 0;
        for (const round of [1, 2, 3]) {
          const session = `s${round}`;
          const writer = await T.open();
          if (device === "laptop") {
            await saved(writer.startSession("d1", { id: session, mode: "classic", endCurrent: true }));
            await T.signal(`start-${round}`);
          } else await T.theirs(`start-${round}`);
          await writer.sync();
          const own = device === "laptop" ? cards(8).slice(0, 3) : cards(8).slice(3, 6);
          for (const { id } of own) await saved(answer(writer, session, id));
          const wrote = [...writer.guard.stats.confirmed];
          const theirs = await T.meet(`ready-${round}`, { wrote });
          expected += 6;
          const before = await look(T, `before-${round}`);
          // All of these were confirmed before this read began, and nothing is removed yet:
          // no compaction starts before both have looked. If one does not come, the test ends.
          const missing = [...wrote, ...theirs.wrote].filter((path) => !before.paths.includes(path));
          T.check("visible", !missing.length, `round ${round}: ${missing.length ? `not in a later read: ${missing.join(", ")}` : `${wrote.length + theirs.wrote.length} confirmed documents`}`);
          await T.meet(`looked-${round}`);
          // Nobody removes anything before the other one is in the middle of its own work.
          // If that one does not come, this throws, so the compaction ends without a removal.
          let overlap = null;
          const meet = async () => {
            overlap = false;
            overlap = !!(await T.meet(`middle-${round}`));
          };
          if (device === "laptop" || round < 3) {
            const worker = await T.open({ compaction: true, eager: true, hooks: { before: async ({ op }) => { if (op === "delete" && overlap === null) await meet(); } } });
            const result = await steady(worker.compact({ groups: 9 }));
            if (overlap === false) skip(`The other device was not compacting in round ${round}. Nothing was removed here`);
            T.note("compacted", { round, wrote: [...worker.guard.stats.confirmed], removed: worker.guard.stats.deleted });
            T.condition(`overlap-${round}`, overlap === true && result.ok && result.removed > 0, result.code || `${result.removed} removed, after both had verified their copies`);
          } else {
            // Studies while the laptop stands between its checkpoint and its removals.
            await T.theirs("middle-3");
            for (const { id } of cards(8).slice(6)) await saved(answer(writer, session, id));
            await meet();
            T.condition("overlap-3", overlap === true, "answered while the laptop was compacting");
          }
          if (round === 3) expected += 2;
          await T.meet(`done-${round}`);
          const now = await look(T, `after-${round}`);
          T.check("nothing-lost", now.answered === expected && now.cards === 8 && (round === 3 || now.print === before.print), `round ${round}: ${now.answered} of ${expected} answers; before ${shown(before)}; after ${shown(now)}`);
          // Neither goes on, which changes the deck, before both have looked.
          await T.meet(`checked-${round}`);
        }
        await compare(T, await T.open(), "end");
      },

      async A5(T) {
        const laptop = device === "laptop";
        if (laptop) {
          await T.claim();
          const maker = await T.open();
          await saved(maker.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(3) }));
          await saved(maker.startSession("d1", { id: "s1", mode: "classic" }));
          await saved(answer(maker, "s1", "c1"));
        }
        // 1. Deleted here, restored there: everything returns.
        if (laptop) {
          const ws = await T.open({ purge: true });
          const before = print(ws);
          await saved(ws.deleteDeck("d1"));
          await T.signal("deleted");
          await T.theirs("restored");
          await ws.sync();
          T.check("restored", statusOf(ws) === "ready" && print(await T.open()) === before, "cards, mastery, history and the open session");
        } else {
          await T.theirs("deleted");
          const ws = await T.open();
          const hidden = statusOf(ws) === "deleted";
          const back = await steady(ws.keepDeck("d1"));
          T.check("restore", hidden && back.ok && statusOf(ws) === "ready", back.code || "deleted, then restored");
          await T.signal("restored");
        }
        // 2. A card the deletion never saw asks again.
        if (laptop) {
          await T.theirs("open");
          const ws = await T.open({ purge: true });
          await saved(ws.deleteDeck("d1"));
          await T.signal("deleted-again");
          await T.theirs("added");
          const first = await steady(ws.deleteForever("d1", FOREVER));
          T.check("asks-again", first.code === "deletion_conflict" && ws.get("d1").cards.length === 4 && of((await T.stored()).content, "d1").length > 0, first.code || "it was deleted");
          // 3. Confirmed again: the cards go, the history stays.
          await saved(ws.deleteDeck("d1"));
          const result = await steady(ws.deleteForever("d1", FOREVER));
          const left = await T.stored();
          T.check("removed", result.ok && result.complete && !of(left.content, "d1").length, result.code || `${result.removed} removed`);
          T.check("history", answered(await T.open()) === 1, "the past session is still counted");
          await T.signal("removed");
          // 4. A late card is stored, hidden and then swept.
          await T.theirs("late");
          const late = await T.open({ purge: true });
          T.check("late-hidden", of((await T.stored()).content, "d1").length === 1 && statusOf(late) === "purged" && !late.get("d1").cards.length, statusOf(late));
          const swept = await steady(late.sweep());
          T.check("late-swept", swept.ok && swept.removed === 1 && !(await T.stored()).content.length, swept.code || `${swept.removed} removed`);
          await T.signal("swept");
        } else {
          const stale = await T.open(); // never synchronized again until the end
          await T.signal("open");
          await T.theirs("deleted-again");
          await saved(stale.addCard("d1", card("unseen")));
          await T.signal("added");
          await T.theirs("removed");
          await saved(stale.addCard("d1", card("late")));
          await T.signal("late");
          await T.theirs("swept");
          await stale.sync();
          T.check("final", statusOf(stale) === "purged" && !stale.get("d1").cards.length && answered(stale) === 1, statusOf(stale));
        }
      },

      async A6(T) {
        const laptop = device === "laptop";
        const decks = Array.from({ length: rounds }, (_, i) => `r${i + 1}`);
        if (laptop) {
          await T.claim();
          const maker = await T.open();
          for (const deckId of [...decks, "last"]) await saved(maker.createDeck({ deckId, name: "Synthetic", cards: cards(4) }));
          for (const deckId of [...decks, "last"]) await saved(maker.deleteDeck(deckId));
          await T.signal("made");
        } else await T.theirs("made");
        // In every second round both have looked before either request is sent.
        let tight = null;
        const ws = await T.open({ purge: laptop, hooks: { before: async ({ op, data }) => {
          if (!tight || op !== "set" || data.begun || !(data.purged || data.kept)) return;
          const wait = tight;
          tight = null;
          try { await T.meet(`close-${wait.deckId}`, {}, { ms: 20000 }); } catch (error) { if (!error.skip || stopped) throw error; } // refused there before: this round is as it is
          await pause(wait.ms);
        } } });
        const met = { visible: true, "never-both": true, "cards-whole": true, "answers-true": true };
        let close = 0;
        for (const [i, deckId] of decks.entries()) {
          await T.meet(`go-${deckId}`);
          // Either side may be a little ahead: the order differs from round to round.
          const ms = [0, 0, 80, 200, 400, 700][(i * (laptop ? 1 : 5)) % 6];
          tight = i % 2 ? { deckId, ms } : null;
          if (!tight) await pause(ms);
          const result = laptop ? await ws.deleteForever(deckId, FOREVER) : await ws.keepDeck(deckId);
          const theirs = await T.meet(`end-${deckId}`, { ok: result.ok, code: result.code || "", paths: [...ws.guard.stats.confirmed].filter((path) => path.startsWith(`control/${deckId}~`)), confirmed: result.code !== "interrupted" });
          const now = await T.stored();
          const all = facts(now, deckId);
          const listed = now.control.map(([id]) => `control/${id}`);
          const [restored, begun] = [has(all, "restored"), has(all, "begun")];
          const whole = of(now.content, deckId).length > 0;
          // Recorded at once: nothing that happens later can hide it.
          const bad = (key, ok, detail) => { if (!ok) met[key] = T.check(key, false, `${deckId}: ${detail}`); };
          bad("visible", !theirs.confirmed || theirs.paths.every((path) => listed.includes(path)), "a confirmed write of the other device was not in a later read");
          bad("never-both", !(restored && begun) && !(result.ok && theirs.ok), "both won");
          bad("cards-whole", begun || whole, "cards were removed without a decision");
          bad("answers-true", !result.ok || (laptop ? begun : restored), "the answer was not true");
          if (has(all, "kept") && has(all, "purged")) close += 1;
        }
        for (const [key, ok] of Object.entries(met)) if (ok) T.check(key, true, `${rounds} rounds`);
        T.condition("close-calls", close >= Math.ceil(rounds / 4), `in ${close} of ${rounds} rounds both requests were stored before either was decided`);

        // One round in a fixed order that cannot be decided.
        let held = false;
        const hooks = laptop ? {
          before: async ({ op, data }) => {
            if (held || op !== "set" || !data.purged || data.begun) return;
            held = true;
            await T.signal("marker-ready");
            await T.theirs("kept");
          },
          after: async ({ op, data }) => { if (op === "set" && data.purged && !data.begun && data.deckId === "last") await T.signal("marked"); },
        } : { after: async ({ op, data }) => {
          if (held || op !== "set" || !data.kept) return;
          held = true;
          await T.signal("kept");
          await T.theirs("marked");
        } };
        const undecided = await T.open({ purge: laptop, hooks });
        if (!laptop) await T.theirs("marker-ready");
        const result = laptop ? await steady(undecided.deleteForever("last", FOREVER)) : await steady(undecided.keepDeck("last"));
        await T.meet("both-tried");
        await undecided.sync();
        const swept = laptop ? await steady(undecided.sweep()) : { removed: 0 };
        const kept = of((await T.stored()).content, "last").length > 0;
        T.check("undecided", result.code === "unresolved" && statusOf(undecided, "last") === "unresolved" && kept && !of(undecided.guard.stats.deleted.map((path) => [path.split("/")[1]]), "last").length, `${result.code || "ok"}, ${swept.removed || 0} swept`);
        await T.meet("undecided");
        // Its cards become a new deck; then it is deleted for good after all.
        if (!laptop) {
          const copy = await saved(undecided.recoverDeck("last"));
          await T.signal("recovered", { deckId: copy.deckId, complete: copy.complete });
          await T.theirs("deleted-for-good");
        } else {
          await T.theirs("recovered");
          await undecided.sync();
          const again = await steady(undecided.deleteForever("last", FOREVER));
          await T.signal("deleted-for-good", { ok: again.ok, code: again.code || "" });
        }
        const end = await T.open();
        const { deckId, complete } = laptop ? await T.theirs("recovered") : (await T.mine("recovered")).data;
        const copy = end.get(deckId);
        T.check("recovered", complete && copy?.status === "ready" && copy.cards.length === 4 && statusOf(end, "last") === "purged" && !of((await T.stored()).content, "last").length, `the copy is ${copy?.status}, the old deck ${statusOf(end, "last")}`);
        await compare(T, end, "end");
      },

      async A7(T) {
        if (device === "laptop") {
          await T.claim();
          const ws = await T.open();
          const fill = (text, length) => text.repeat(Math.ceil(length / text.length)).slice(0, length);
          for (let i = 0; i < library.decks; i++) {
            const list = Array.from({ length: library.cards }, (_, n) => ({
              id: `c${n}`, front: fill(`Question ${i} ${n} `, D.LENGTHS.front), back: fill(`Answer ${i} ${n} `, D.LENGTHS.back),
              excerpt: fill(`Source ${i} ${n} `, D.LENGTHS.excerpt), distractors: ["x", "y", "z"].map((one) => fill(`${one} ${i} ${n} `, D.LENGTHS.distractor)),
            }));
            await saved(ws.createDeck({ deckId: `d${i}`, name: `Synthetic ${i}`, cards: list }));
            say(`Writing the library: ${i + 1} of ${library.decks} decks.`);
          }
          const { bytes, documents } = ws.status().usage;
          T.condition("size", bytes >= library.least, `${(bytes / 1e6).toFixed(1)} MB in ${documents} documents`);
          T.check("written", ws.status().unsaved === 0 && ws.list().length === library.decks, `${ws.list().length} decks`);
          await T.signal("written", { print: print(ws), bytes });
          await T.theirs("loaded", { ms: 600000 });
        } else {
          const expected = await T.theirs("written", { ms: 1200000 });
          const from = mono();
          const ws = await T.open();
          const seconds = ((mono() - from) / 1000).toFixed(1);
          T.check("loaded", ws.list().length === library.decks && ws.list().every((one) => one.status === "ready"), `${ws.list().length} decks in ${seconds} s, past any cache`);
          T.check("whole", print(ws) === expected.print, `${(ws.status().usage.bytes / 1e6).toFixed(1)} MB`);
          await T.signal("loaded");
        }
      },

      // Answers to the first attempts are hidden from the app; the writes do arrive.
      A8: (T) => unanswered(T, { hide: [2, 1], skew: () => -20 * 60000, during: async () => {} }),

      /* ---------- with a person ---------- */

      async H1(T) {
        if (device === "laptop") {
          const early = { ms: Infinity, every: 2000 };
          if (!(await T.mine("marker-seen"))) { // afterwards the iPhone finishes the deletion
            await T.theirs("marker-reopened", early);
            const ws = await T.open({ purge: true });
            T.check("marker-kept", statusOf(ws, "d2") === "purge_pending" && of((await T.stored()).content, "d2").length > 0, statusOf(ws, "d2"));
            await T.signal("marker-seen");
          }
          const { print: theirs } = await T.theirs("end", early);
          T.check("same", print(await T.open()) === theirs, "as on the iPhone");
          return;
        }
        const make = async (ws, deckId, count) => {
          await saved(ws.createDeck({ deckId, name: `Synthetic ${deckId}`, cards: cards(6) }));
          await saved(ws.startSession(deckId, { id: `s${deckId}`, mode: "classic" }));
          for (let i = 0; i < count; i++) {
            await saved(answer(ws, `s${deckId}`, `c${i + 1}`));
            await saved(ws.addCard(deckId, card(`more${i}`)));
          }
        };
        if (!(await T.mine("prepared"))) {
          await T.claim();
          const ws = await T.open();
          await make(ws, "d1", 6); // the most documents, so that compaction starts here
          await make(ws, "d2", 4);
          await saved(ws.deleteDeck("d2"));
          await T.signal("prepared", { d1: deckPrint(ws, "d1") });
        }
        const { data: before } = await T.mine("prepared");
        // Stops at an exact point and stays there, so there is no hurry.
        const stopHere = (stage, when) => {
          const holding = async (request) => {
            if (!when(request)) return;
            await T.signal(`hold-${stage}`, { load });
            await evidence.settled();
            say(`Close the app completely now: swipe it away in the app switcher. Then ${goOn(T)}.`);
            await new Promise(() => {});
          };
          return holding;
        };
        let removals = 0;
        const stages = {
          compact: {
            work: async () => (await T.open({ compaction: true, eager: true, hooks: { before: stopHere("compact", ({ op }) => op === "delete" && ++removals === 4) } })).compact({ groups: 1 }),
            async check() {
              const now = await T.stored();
              const checkpoints = KINDS.flatMap((one) => of(now[one], "d1")).filter(([, doc]) => D.generationOf(doc) > 0).length;
              const loose = of(now.progress, "d1").filter(([, doc]) => D.generationOf(doc) === 0).length;
              T.condition("compact-partly", checkpoints > 0 && loose > 0, `${checkpoints} checkpoints beside ${loose} documents not yet removed`);
              const ws = await T.open({ compaction: true, eager: true });
              T.check("compact-whole", deckPrint(ws, "d1") === before.d1, "deck, history and session as before");
              const result = await steady(ws.compact({ groups: 9 }));
              T.check("compact-finished", result.ok && deckPrint(await T.open(), "d1") === before.d1, result.code || `${result.removed} more removed`);
            },
          },
          marker: {
            work: async () => (await T.open({ purge: true, hooks: { after: stopHere("marker", ({ op, data }) => op === "set" && data.purged && !data.begun) } })).deleteForever("d2", FOREVER),
            async check() {
              const now = await T.stored();
              const all = facts(now, "d2");
              T.condition("marker-partly", has(all, "purged") && !has(all, "begun"), "marked, removal not begun");
              const ws = await T.open({ purge: true });
              T.check("marker-kept", statusOf(ws, "d2") === "purge_pending" && of(now.content, "d2").length > 0, statusOf(ws, "d2"));
              await T.signal("marker-reopened");
              await T.theirs("marker-seen", { ms: 300000 });
              const swept = await steady(ws.sweep());
              T.check("marker-finished", swept.ok && statusOf(await T.open(), "d2") === "purged" && !of((await T.stored()).content, "d2").length, swept.code || `${swept.removed} removed`);
            },
          },
          removal: {
            work: async () => {
              // Made only now: the compaction before would have left it one document.
              const maker = await T.open();
              if (maker.get("d3")) skip("Interrupted while preparing the last part");
              await make(maker, "d3", 4);
              await saved(maker.deleteDeck("d3"));
              removals = 0;
              return (await T.open({ purge: true, hooks: { before: stopHere("removal", ({ op }) => op === "delete" && ++removals === 2) } })).deleteForever("d3", FOREVER);
            },
            async check() {
              const now = await T.stored();
              T.condition("removal-partly", has(facts(now, "d3"), "begun") && of(now.content, "d3").length > 0, `${of(now.content, "d3").length} documents left`);
              const ws = await T.open({ purge: true });
              T.check("removal-final", statusOf(ws, "d3") === "purged" && (await steady(ws.keepDeck("d3"))).code === "purged", statusOf(ws, "d3"));
              const swept = await steady(ws.sweep());
              T.check("removal-finished", swept.ok && !of((await T.stored()).content, "d3").length, swept.code || `${swept.removed} removed`);
            },
          },
        };
        for (const [stage, { work, check }] of Object.entries(stages)) {
          const hold = await T.mine(`hold-${stage}`);
          if (!hold) {
            const result = await work(); // does not return if it stopped where it should
            throw new Error(`It did not stop at “${stage}”: ${JSON.stringify(result)}`);
          }
          if (await T.mine(`done-${stage}`)) continue;
          if (hold.data.load === load) return samePage(T);
          const closed = await ask("How did you leave the page?", ["I closed the app completely", "I only reloaded or left it"]);
          T.condition(`${stage}-closed`, closed.startsWith("I closed"), closed);
          await check();
          await T.signal(`done-${stage}`);
        }
        const end = await T.open();
        T.check("others-whole", deckPrint(end, "d1") === before.d1 && answered(end, "d2") === 4 && answered(end, "d3") === 4, "the other deck, and the history of both deleted ones");
        await T.signal("end", { print: print(end) });
        return undefined;
      },

      async H2(T) {
        const sweepNothing = async () => {
          const ws = await T.open({ purge: true });
          const swept = await steady(ws.sweep());
          T.check("nothing-swept", swept.ok && swept.removed === 0 && of((await T.stored()).content, "d1").length > 0, swept.code || `${swept.removed} removed`);
          const deck = ws.get("d1");
          return { ws, whole: deck.status === "ready" && deck.cards.length === 4 && deck.cards.some((one) => one.back === "Changed after restoring") && answered(ws) === 2 };
        };
        if (device === "laptop") {
          if (!(await T.mine("made"))) {
            await T.claim();
            const maker = await T.open();
            await saved(maker.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(3) }));
            await saved(maker.startSession("d1", { id: "s1", mode: "classic" }));
            await saved(answer(maker, "s1", "c1"));
            await saved(maker.deleteDeck("d1"));
            await T.signal("made");
          }
          const ws = await T.open();
          // The other device has decided to delete for good; its marker is not sent yet.
          await T.theirs("paused", { ms: Infinity, every: 2000 });
          await saved(ws.keepDeck("d1"));
          await saved(ws.editCard("d1", "c2", { back: "Changed after restoring" }, "cosmetic"));
          await saved(ws.addCard("d1", card("new")));
          await saved(answer(ws, "s1", "c3"));
          await T.signal("restored");
          await T.theirs("arrived", { ms: Infinity, every: 2000 });
          const { ws: last, whole } = await sweepNothing();
          T.check("whole", whole, statusOf(last));
          await T.signal("checked");
          return;
        }
        await T.theirs("made", { ms: 600000 });
        let marker = null;
        let sent = null;
        const ws = await T.open({ purge: true, hooks: { before: async ({ op, id, data }) => {
          if (op !== "set" || !data.purged || marker) return;
          marker = id;
          await T.signal("paused");
          await T.theirs("restored");
          say("Turn Airplane mode on (and Wi-Fi off, if it stays on).");
          await until(() => !online(), { ms: 600000, why: "The connection was never off" });
          await sleep(2000);
          sent = { online: online() };
        } } });
        const pressed = ws.deleteForever("d1", FOREVER);
        await until(() => sent, { ms: 900000, why: "The marker was never sent" });
        await sleep(6000);
        say("Turn Airplane mode off again.");
        await until(() => online() && patient(async () => { await T.stored(); return true; }), { ms: 1800000, every: 1000, why: "The connection did not come back" });
        T.condition("offline", sent.online === false, "the marker was sent while the browser reported no connection");
        say("Waiting to see whether the marker still arrives. Nothing to do.");
        const result = await Promise.race([pressed, sleep(60000).then(() => ({ code: "no answer in 60 s" }))]);
        let there = false;
        for (let i = 0; i < 24 && !there; i++) {
          there = !!(await patient(async () => (await T.stored()).control.some(([id]) => id === marker)));
          if (!there) await pause(5000);
        }
        T.condition("arrived", there, `the app was told: ${result.code || "ok"}`);
        await T.signal("arrived", { there });
        const { ws: last, whole } = await sweepNothing();
        T.check("whole", whole, `${statusOf(last)}; the press ended with ${result.code || "ok"}`);
        await T.theirs("checked");
      },

      H3: (T) => offlineStudy(T, { long: false }),
      H4: (T) => unanswered(T, { hide: [1, 1], during: (state) => asleep(T, state) }),
      H5: (T) => unanswered(T, { hide: [1, 1], during: (state) => clockChange(T, state) }),
      H6: (T) => offlineStudy(T, { long: true }),
    };

    /* ---------- TD-10 ---------- */

    async function unanswered(T, { hide, skew, during }) {
      await T.claim({ own: true });
      const maker = await T.open({ own: true });
      await saved(maker.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(3) }));
      await saved(maker.startSession("d1", { id: "s1", mode: "classic" }));
      const hidden = new Map(); // path -> how many answers stay hidden
      let turned = false; // the wall clock jumps right after the saves were sent
      const sent = new Map(); // path -> when each attempt was sent, by both clocks
      let least = Infinity; // ms between two attempts, by the clock that says more
      const ws = await T.open({ own: true, skew: () => (turned && skew ? skew() : 0), hooks: { before: async ({ op, id }) => {
        if (op !== "set") return;
        const [at, before] = [{ wall: wall(), mono: mono() * speed }, sent.get(id)];
        if (before) least = Math.min(least, Math.max(at.wall - before.wall, at.mono - before.mono));
        sent.set(id, at);
      }, after: async ({ op, kind: of, id, data, attempt }) => {
        if (op !== "set" || of !== "progress") return;
        if (!hidden.has(id)) hidden.set(id, Object.values(data.sessions?.s1?.answers || {}).length && hidden.size < hide.length ? hide[hidden.size] : 0);
        if (attempt <= hidden.get(id)) await new Promise(() => {});
      } } });
      const stop = ws.watch();
      try {
        const results = cards(3).map(({ id }) => answer(ws, "s1", id));
        turned = true;
        await pause(3000);
        const waiting = ws.status().unsaved;
        if (T.id === "A8") T.check("pending-shown", waiting >= hide.length, `${waiting} shown as not saved while the platform had them`);
        else T.condition("unanswered", waiting >= hide.length, `${waiting} saves without an answer`);
        await during({ ws });
        const done = Promise.all(results.map(saved)).then(() => true);
        const finished = await Promise.race([done, sleep(300000).then(() => false)]);
        const status = ws.status();
        const tries = [...ws.guard.stats.sets].filter(([path]) => path.startsWith("progress/")).map(([, n]) => n);
        T.check("saved-shown", finished && status.unsaved === 0 && !status.failures.length, finished ? "all confirmed" : `${status.unsaved} still not confirmed after 5 minutes`);
        // The app waits 30 s for an answer. Sooner would flood the platform.
        T.check("bounded", Math.max(...tries) <= 3 && least >= 25000, `attempts: ${tries.join(", ")}; ${least === Infinity ? "none repeated" : `at least ${Math.round(least / 1000)} s apart`}`);
        if (T.id === "A8") T.condition("repeated", Math.max(...tries) >= 2, `attempts: ${tries.join(", ")}; the clock change is made up inside the app`);
        const last = await T.open({ own: true });
        T.check("counted-once", answered(last) === 3, `${answered(last)} of 3 answers`);
      } finally {
        stop();
      }
    }

    // Watches both clocks once a second. A gap is time in which the page did not run.
    async function watchClocks(found, ms, why) {
      let [w, m] = [wall(), mono()];
      return until(() => {
        const step = { wall: wall() - w, mono: mono() - m };
        [w, m] = [wall(), mono()];
        return found(step) ? step : null;
      }, { ms, every: 1000, why });
    }
    async function asleep(T) {
      say(device === "laptop" ? "Put the laptop to sleep now, for at least 3 minutes. Then wake it and return to this page." : "Lock the iPhone now, for at least 3 minutes. Then unlock it and return to this page.");
      const gap = await watchClocks((step) => step.wall >= 120000 / speed, 3600000, "The device did not sleep long enough");
      T.condition("slept", true, `${Math.round(gap.wall / 1000)} s by the wall clock, ${Math.round(gap.mono / 1000)} s by the running clock`);
      say("Checking the saves. Keep this page open.");
    }
    async function clockChange(T) {
      say("Turn automatic time off and set the laptop's clock back 20 minutes. Return to this page.");
      const step = await watchClocks((one) => one.wall - one.mono <= -600000 / speed, 1800000, "The clock was not set back");
      T.condition("clock", true, `set back by ${Math.round((step.mono - step.wall) / 1000)} s`);
      say("Checking the saves. Leave the clock as it is until this page says so.");
    }

    /* ---------- PV-13 and TD-11 ---------- */

    async function offlineStudy(T, { long }) {
      const planned = cards(5).map(({ id }) => id);
      if (device === "laptop") {
        const { answered: count } = await T.theirs("end", { ms: Infinity, every: 2000 });
        const ws = await T.open();
        T.check("visible", answered(ws) === count && count === planned.length, `${answered(ws)} of ${planned.length} answers`);
        return undefined;
      }
      if (!browserStorage) skip("This browser offers no storage for unsaved work");
      const note = `mh-offline-${T.areaOf()}`; // only on this device: nothing can be sent while offline
      if (!(await T.mine("prepared"))) {
        await T.claim();
        const ws = await T.open({ keepCopies: true });
        await saved(ws.createDeck({ deckId: "d1", name: "Synthetic", cards: cards(6) }));
        await saved(ws.startSession("d1", { id: "s1", mode: "classic" }));
        await ws.flush();
        await T.signal("prepared", { load, planned });
        browserStorage.setItem(note, "prepared");
        say("Turn Airplane mode on (and Wi-Fi off, if it stays on).");
        await until(() => !online(), { ms: 1800000, why: "The connection was never off" });
        await sleep(2000);
        const results = planned.map((id) => answer(ws, "s1", id));
        await sleep(1500);
        const status = ws.status();
        if (!results.every((one) => one.status === "recorded") || status.unsaved < 1) throw new Error("The answers were not accepted offline");
        browserStorage.setItem(note, JSON.stringify({ answers: results.length, unsaved: status.unsaved, copies: status.recoverable }));
        say(`${results.length} answers are recorded offline. Close the app completely now, still in Airplane mode. ${long ? "Come back tomorrow (after at least 8 hours)" : "Wait a minute"}, turn Airplane mode off, ${goOn(T)}. ${long ? "If the app offers Restore, choose it." : "If the app offers Restore, decline it."}`);
        return new Promise(() => {});
      }
      const prepared = await T.mine("prepared");
      if (prepared.data.load === load) return samePage(T);

      // Looked at before the app starts: afterwards nobody could tell where the work came from.
      const ids = (doc) => Object.keys(doc.sessions?.s1?.answers || {});
      const arrived = new Set((await T.stored()).progress.flatMap(([, doc]) => ids(doc)));
      const adapter = await createArtifactAdapter({ claude: T.guard().claude, testArea: T.areaOf() });
      const copies = createRecovery({ storage: browserStorage, scope: adapter.scope }).entries();
      const copied = new Set(copies.flatMap(({ doc }) => ids(doc)));
      let left = null;
      try { left = browserStorage.getItem(note); } catch { /* counts as missing */ }
      T.note("before-start", { stored: [...arrived], copies: [...copied], note: left || "missing" });

      const said = await ask("Before you closed the app, did this page say that 5 answers were recorded offline?", ["Yes", "No, or I am not sure"]);
      T.condition("offline", said === "Yes", said);
      const closed = await ask("How did you leave the page?", ["I closed the app completely, in Airplane mode", "In another way"]);
      T.condition("closed", closed.startsWith("I closed"), closed);
      const restore = await ask("Did the app offer Restore when you opened it?", ["It did not", "Yes, and I declined", "Yes, and I accepted"]);
      T.note("restore", { answer: restore });
      if (!long) T.condition("no-restore", !restore.endsWith("accepted"), restore);
      const hours = (wall() - Date.parse(prepared.at)) / 3600000;
      if (long) T.condition("long-break", hours >= 8, `${hours.toFixed(1)} hours`);
      T.check("local-copy", planned.every((id) => copied.has(id)), `${copied.size} of ${planned.length} answers had a copy in the browser${left ? "" : "; the page's own note is gone too"}`);

      const ws = await T.open({ keepCopies: true });
      await Promise.race([ws.flush(), sleep(120000)]);
      const status = ws.status();
      T.check("saved-shown", status.unsaved === 0 && status.held === 0, `${status.unsaved} waiting, ${status.held} of unknown origin`);
      const last = await T.open();
      const source = (id) => (arrived.has(id) ? "had arrived anyway" : copied.has(id) ? "from the browser's copy" : "lost");
      T.check("recovered", answered(last) === planned.length, planned.map((id) => `${id} ${source(id)}`).join(", "));
      try { browserStorage.removeItem(note); } catch { /* only a note */ }
      await T.signal("end", { answered: answered(last) });
      return undefined;
    }

    /* ---------- running them ---------- */

    async function runTest(id, attempt) {
      const T = context(id, attempt);
      T.note("start", {});
      running += 1;
      onChange();
      let going = false;
      try {
        if (await T.mine("begun")) {
          if (!(await resumable(T))) skip("Interrupted before it could go on. It needs a new attempt");
        } else await T.signal("begun", { load });
        going = (await scenarios[id](T)) === AGAIN || stopped;
      } catch (error) {
        going = stopped;
        const why = evidence.redact(String((error && error.message) || error));
        if (error && (error.skip || error.code === "unavailable")) T.note("stopped", { why });
        else T.check("ran-to-its-end", false, why);
      } finally {
        running -= 1;
      }
      await evidence.settled();
      if (T.failures.length) throw new Error(`Evidence could not be kept: ${evidence.redact(T.failures[0].message)}`);
      if (!going) await T.signal("ended");
      onChange();
      return !going;
    }
    async function results(judge) {
      const records = await evidence.all();
      return { records, tests: judge(records, { build, kind }) };
    }
    const alone = () => { if (running) throw new Error("A test is running already."); stopped = false; };

    return {
      preflight, results, digest,
      evidence: () => evidence,
      busy: () => running > 0,
      stop() { stopped = true; },
      plan,
      // All automatic tests, in order, on both devices. Stops for both after a failure.
      async automatic(judge, { ids = AUTO } = {}) {
        alone();
        let now;
        if (device === "laptop") now = await plan(ids.filter((id) => AUTO.includes(id)), true);
        else {
          say("Waiting for the laptop to start.");
          now = await until(async () => {
            for (const one of (await patient(plans) || []).reverse()) if (one.data.block && one.build === build) return (await evidence.seen(`joined-${one.data.n}`, device)) ? null : one.data;
            return null;
          }, { ms: Infinity, every: 1500 });
          await evidence.signal(`joined-${now.n}`);
        }
        for (const id of now.ids) {
          say(`Running ${id} by itself. Keep this page open and in front.`);
          await runTest(id, now.attempts[id]);
          const { tests } = await results(judge);
          const failed = tests.some((one) => one.result === "Fail");
          await evidence.signal(`after-${now.n}-${id}`, { failed });
          const theirs = await until(() => patient(() => evidence.seen(`after-${now.n}-${id}`, other)), { ms: 600000, why: "The other device did not finish" })
            .catch((error) => ({ data: { failed: false, gone: error.message } }));
          if (failed || theirs.data.failed) return "Stopped after a failed check. Nothing was cleaned up.";
          if (theirs.data.gone) return `Stopped: ${theirs.data.gone}.`;
        }
        return "All automatic tests have run.";
      },
      // One test with a person on this device. Needs a passed safety test here.
      async guided(id, judge) {
        alone();
        const { records, tests } = await results(judge);
        const safe = records.some((one) => one.test === "A1" && one.device === device && one.build === build && one.key === "switches-off" && one.state === "yes") && tests[0].result !== "Fail";
        if (!safe) throw new Error("Run the automatic tests first: the safety test A1 has to be met on this device.");
        if (tests.some((one) => one.result === "Fail")) throw new Error("A test has failed. Stop here and report it.");
        const attempt = (await plans()).at(-1).data.attempts[id];
        if (await evidence.seen(`${id}-${attempt}-ended`, device)) throw new Error("This attempt has run here. The laptop can plan a new one.");
        if (!(await runTest(id, attempt))) return null;
        return `${id} has ended on this device.${id === "H5" ? " Turn automatic time on again." : ""}`;
      },
      // The laptop's part in the tests that a person carries out on the iPhone.
      async assist() {
        alone();
        const { attempts } = (await plans()).at(-1).data;
        say("Helping the iPhone. Keep this page open and in front; nothing to do here.");
        const open = [];
        for (const id of ["H1", "H2", "H3", "H6"]) if (!(await context(id, attempts[id]).mine("ended"))) open.push(id);
        await Promise.all(open.map((id) => runTest(id, attempts[id])));
        return "The laptop's part is done.";
      },
    };
  }

  const api = { createHarness, AUTO };
  if (node) module.exports = api;
  else (root.MH = root.MH || {}).scenarios = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
