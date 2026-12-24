// PV-10 on the platform: the production storage adapter against the real Artifact
// storage. Independent of TD-03. Feasibility test code, not part of the application.
//
// The adapter is src/storage/artifact-adapter.js itself, copied into the page unchanged
// by build.js. The checks follow docs/storage.md "Adapter contract" and its test cases
// (tests/support/adapter-contract.js); `contract` names them. How the platform itself
// behaves was tested before (docs/sync-feasibility.md) and is not tested again.
//
// It works only in the adapter's own test area, private-test/pv10-<run>/. It passes no
// maintenance setting anywhere, so compaction and permanent deletion stay off.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { createArtifactAdapter } = node ? require("../../src/storage/artifact-adapter.js") : root.Flashcards.artifactAdapter;
  const { createWorkspace } = node ? require("../../src/storage/workspace.js") : root.Flashcards.workspace;
  const D = node ? require("../../src/core/documents.js") : root.Flashcards.documents;

  const PAGE = 200; // the adapter's own page size
  const PARALLEL = 4; // as the production outbox
  const TOO_LARGE = 256 * 1024 + 1; // bytes of text, over the documented limit
  const WAIT = 30000; // ms before a call counts as unanswered

  const check = (text, ok, detail = "") => ({ text, state: ok === null ? "open" : ok ? "yes" : "no", detail: String(detail) });
  const same = (a, b) => a !== undefined && b !== undefined && D.canonical(a) === D.canonical(b);

  // claude: the platform's object. page: the window, or null. client: random, one per
  // page load. device(): "laptop" and so on. store: as in td03.js.
  function createPv10({ claude, page = null, run, client, device, delay, store, redact = (t) => t, onChange = () => {}, log = () => {}, wait = WAIT }) {
    const evidence = store.load() || {}; // case id -> { checks, at }
    const testArea = `pv10-${run}`;
    let attempts = 0;
    // Every attempt uses names of its own, so an earlier one cannot make it pass or fail.
    const attempt = () => `${client}${++attempts}`;

    const open = async (options = {}) => {
      const adapter = await createArtifactAdapter({ claude, page, testArea, ...options });
      if (!adapter) throw new Error("the adapter found no personal storage");
      // The one thing that must hold before anything is written.
      if (adapter.disposable !== true) throw new Error("this is not a test area");
      return adapter;
    };
    let shared = null;
    const adapter = () => (shared ||= open());

    function record(id, checks, { add = false } = {}) {
      const before = add && evidence[id] ? evidence[id].checks.filter((c) => !checks.some((n) => n.text === c.text)) : [];
      const clean = checks.map((c) => ({ ...c, detail: redact(c.detail) }));
      evidence[id] = { checks: [...before, ...clean], by: `${device()}/${client}` };
      for (const c of clean) log(`${id}: ${c.state === "yes" ? "met" : c.state === "no" ? "NOT MET" : "open"}: ${c.text}${c.detail ? ` (${c.detail})` : ""}`);
      store.save(evidence);
      onChange();
      return evidence[id];
    }

    // What a call did, never thrown: { value } or { code, message } or { unanswered }.
    async function outcome(call) {
      const work = (async () => {
        try {
          return { value: await call() };
        } catch (error) {
          return { code: error && error.code, message: redact(String((error && error.message) || error)), failed: true };
        }
      })();
      return Promise.race([work, delay(wait).then(() => ({ unanswered: true }))]);
    }
    const said = (o) => (o.unanswered ? `no answer in ${wait / 1000} s` : o.failed ? `${o.code}: ${o.message}` : "succeeded");
    async function must(call) {
      const o = await outcome(call);
      if (o.failed || o.unanswered) throw Object.assign(new Error(said(o)), { code: o.code });
      return o.value;
    }

    // A made-up document whose content follows from its id, so that any device can tell
    // whether it arrived unchanged.
    const body = (id, extra = {}) => ({
      synthetic: true, schemaVersion: 1, deckId: "pv10", k: D.sortKey(0, id),
      text: `Zoë 学生 🎓 " \\ \n ${id}`, list: [1, null, { deep: [] }], zero: 0, no: false, none: null, ...extra,
    });
    const ids = (found) => found.map(([id]) => id).sort();

    // Runs a step of a case. If it breaks off, the case's evidence says so.
    const UNFINISHED = "The test ran to its end";
    const step = (id, work) => async (...given) => {
      if (evidence[id]) evidence[id].checks = evidence[id].checks.filter((c) => c.text !== UNFINISHED);
      try {
        return await work(...given);
      } catch (error) {
        if (!error.advice) record(id, [check(UNFINISHED, false, error.message)], { add: true });
        throw error;
      }
    };
    const advise = (text) => { throw Object.assign(new Error(text), { advice: true }); };

    /* ---------- cases one device can run ---------- */

    async function opening() {
      const [one, two] = [await open(), await open()];
      const uid = await (await claude.use("user")).id();
      record("PV10-01", [
        check("The production adapter opens personal storage", true),
        check("It is a test area, apart from the app's data", one.disposable === true, testArea),
        check("The scope is the same each time", !!one.scope && one.scope === two.scope),
        check("The scope does not reveal the user id", !one.scope.includes(uid)),
      ]);
    }

    async function basics() {
      const store = await adapter();
      const at = `app/basic-${attempt()}`;
      const checks = [
        check("A missing document is undefined", (await must(() => store.get(`${at}/none`))) === undefined),
        check("An empty collection is an empty list", same(await must(() => store.list(at)), [])),
      ];
      const mine = body("a");
      const saving = store.set(`${at}/a`, mine);
      mine.text = "changed after the call";
      await must(() => saving);
      const first = await must(() => store.get(`${at}/a`));
      checks.push(check("What is saved is read back unchanged", same(first, body("a"))));
      first.text = "changed after reading";
      checks.push(check("Stored documents are not shared with the caller", same(await must(() => store.get(`${at}/a`)), body("a"))));
      await must(() => store.set(`${at}/a`, body("a")));
      checks.push(check("Repeating a write leaves one document", same(await must(() => store.list(at)), [["a", body("a")]])));
      const other = { synthetic: true, k: D.sortKey(0, "a"), fresh: 2 };
      await must(() => store.set(`${at}/a`, other));
      checks.push(check("A write replaces the whole document", same(await must(() => store.get(`${at}/a`)), other)));
      record("PV10-02", checks);
    }

    // The boundaries of the production page size: one full page, then a little more.
    async function paging(stopped = () => false, progress = () => {}) {
      const store = await adapter();
      const small = await open({ pageSize: 50 });
      const at = `app/paging-${attempt()}`;
      const expected = [];
      const checks = [];
      for (const upTo of [PAGE, PAGE + 5]) {
        const waiting = [];
        for (let i = expected.length; i < upTo; i++) {
          // Neither ids nor writes are in sort-key order, and generations differ.
          const id = `n${String((i * 73) % 211).padStart(3, "0")}`;
          waiting.push([id, body(id, { k: D.sortKey(i % 3, id) })]);
          expected.push(id);
        }
        const worker = async () => {
          for (let next = waiting.shift(); next && !stopped(); next = waiting.shift()) {
            await must(() => store.set(`${at}/${next[0]}`, next[1]));
            progress(expected.length - waiting.length, PAGE + 5);
          }
        };
        await Promise.all(Array.from({ length: PARALLEL }, worker));
        if (stopped()) advise("Stopped by you. Nothing was judged.");
        for (const [name, reader] of [["200, as in production", store], ["50", small]]) {
          const found = await must(() => reader.list(at));
          const whole = same(ids(found), expected.slice().sort()) && found.every(([id, doc]) => doc.text === body(id).text);
          checks.push(check(`${upTo} documents, pages of ${name}: each once and complete`, whole, `${found.length} listed`));
          const keys = found.map(([, doc]) => doc.k);
          checks.push(check(`${upTo} documents, pages of ${name}: in order of the sort key`, keys.every((k, i) => !i || keys[i - 1] < k)));
        }
      }
      record("PV10-03", checks);
    }

    async function errors() {
      const store = await adapter();
      const at = `app/errors-${attempt()}`;
      const text = "x".repeat(D.LIMITS.documentBytes - 300);
      await must(() => store.set(`${at}/largest`, { synthetic: true, k: D.sortKey(0, "largest"), text }));
      const back = await must(() => store.get(`${at}/largest`));
      const big = await outcome(() => store.set(`${at}/too-large`, { synthetic: true, k: D.sortKey(0, "too-large"), text: "x".repeat(TOO_LARGE) }));
      const path = await outcome(() => store.set(at, body("x")));
      const page1001 = await open({ pageSize: 1001 });
      const query = await outcome(() => page1001.list(at));
      record("PV10-04", [
        check("A document of the largest approved size (200 KiB) is kept whole", back !== undefined && back.text === text),
        check("One the platform cannot hold is refused as invalid_argument", big.code === "invalid_argument", said(big)),
        check("The refused document was not stored", (await must(() => store.get(`${at}/too-large`))) === undefined),
        check("A wrong path is refused as invalid_argument", path.code === "invalid_argument", said(path)),
        check("A query the platform refuses fails as invalid_argument, not as an empty list", query.code === "invalid_argument", said(query)),
      ]);
    }

    // The production write path: what the workspace writes goes through this adapter and
    // is read back by a second workspace. Shows nothing about PV-14, PV-15 or PV-16.
    async function production() {
      const inner = await adapter();
      const written = new Map();
      let twice = 0;
      const store = { ...inner, set(path, doc) {
        const text = D.canonical(doc);
        if (written.has(path) && written.get(path) !== text) twice += 1;
        written.set(path, text);
        return inner.set(path, doc);
      } };
      const launch = async (on) => {
        const ws = createWorkspace({ adapter: on, today: () => "2027-03-05", appVersion: "stage-c-harness" });
        const { state } = await must(() => ws.load());
        if (state !== "ready") throw new Error(`the workspace is ${state}`);
        return ws;
      };
      const saved = async (result) => {
        if (!(result.ok ?? result.status === "recorded")) throw new Error(`refused: ${JSON.stringify(result.problems || result.code)}`);
        if (await must(() => result.saved) !== "confirmed") throw new Error("not saved");
      };
      const deckId = `d${attempt()}`;
      const cards = ["c1", "c2", "c3"].map((id) => ({ id, front: `Question ${id}?`, back: `Answer ${id}` }));
      const ws = await launch(store);
      await saved(ws.createDeck({ deckId, name: "Synthetic deck", cards }));
      await saved(ws.startSession(deckId, { id: `s${deckId}`, mode: "classic" }));
      for (const { id } of cards) await saved(ws.recordAssessment(`s${deckId}`, id, { rating: "good" }));
      await saved(ws.renameDeck(deckId, "Synthetic deck, renamed"));
      const other = await launch(await open());
      const keys = [...written.values()].map((text) => JSON.parse(text).k);
      record("PV10-05", [
        check("Every document was written once", twice === 0 && written.size >= 6, `${written.size} documents`),
        check("Each has a sort key of its own", new Set(keys).size === keys.length && keys.every((k) => /^\d{6}~./.test(k))),
        check("A second workspace reads the same deck", other.get(deckId)?.name === "Synthetic deck, renamed" && other.get(deckId).cards.length === 3),
        check("and the same history", other.history(deckId).totals.answered === 3, `${other.history(deckId).totals.answered} of 3 assessments`),
        check("Compaction and permanent deletion were off", ws.status().canDeleteForever === false && (await ws.compact()).code === "disabled" && (await ws.sweep()).code === "disabled"),
      ]);
    }

    /* ---------- cases with two devices ---------- */

    const SHARED = "app/shared";
    const from = (id) => id.split("_")[0];
    async function leave() {
      const id = `${device()}_${attempt()}`;
      await must(async () => (await adapter()).set(`${SHARED}/${id}`, body(id)));
      record("PV10-06", [check(`Left a document from the ${device()}`, true, id)], { add: true });
    }
    async function find() {
      const found = await must(async () => (await adapter()).list(SHARED));
      const theirs = found.filter(([id]) => from(id) !== device());
      record("PV10-06", [
        check("A document from the other device is listed", theirs.length > 0 || null, theirs.map(([id]) => id).join(", ") || "none yet"),
        check("Every listed document arrived unchanged", found.length ? found.every(([id, doc]) => same(doc, body(id))) : null, `${found.length} compared`),
      ], { add: true });
    }

    const LIVE = "app/live";
    let listening = null;
    async function listen() {
      const store = await adapter();
      if (listening) listening.stop();
      const known = new Set(ids(await must(() => store.list(LIVE))));
      const heard = new Map();
      const now = { known, heard, removed: new Set(), stopped: false, ended: null, stop: () => {} };
      listening = now; // first: the platform may report at once, before subscribe returns
      now.stop = store.subscribe(LIVE, (id, doc) => {
        const word = doc === undefined ? "removed" : known.has(id) ? "already there" : "new";
        if (doc === undefined) now.removed.add(id);
        else if (!known.has(id)) heard.set(id, doc);
        log(`PV10-07: heard ${id}: ${word}${now.stopped ? " AFTER STOPPING" : ""}`);
        if (now.stopped) now.after = true;
        live();
      }, (code) => {
        now.ended = code;
        live();
      });
      live();
    }
    function live(extra = []) {
      const theirs = [...listening.heard].filter(([id]) => from(id) !== device());
      record("PV10-07", [
        check("A new document from the other device was reported", theirs.length > 0 || null, theirs.map(([id]) => id).join(", ") || "listening"),
        check("It was reported unchanged", theirs.length ? theirs.every(([id, doc]) => same(doc, body(id))) : null),
        check("The subscription did not end by itself", listening.ended === null, listening.ended || ""),
        ...extra,
      ], { add: extra.length > 0 || listening.stopped });
      if (listening.removed.size) {
        const others = [...listening.removed].filter((id) => from(id) !== device());
        record("PV10-09", [check("The other device's removal was reported", others.length > 0 || null, others.join(", "))], { add: true });
      }
    }
    async function addLive() {
      const id = `${device()}_${attempt()}`;
      await must(async () => (await adapter()).set(`${LIVE}/${id}`, body(id)));
      log(`PV10-07: added ${id}`);
    }
    function stopListening() {
      if (!listening) advise("This device is not listening.");
      listening.stop();
      listening.stopped = true;
      log("PV10-07: stopped listening");
      onChange();
    }
    // After stopping, the other device adds one more: it is stored, and was not reported.
    async function afterStopping() {
      if (!listening || !listening.stopped) advise("Stop listening first.");
      const found = ids(await must(async () => (await adapter()).list(LIVE)));
      const unheard = found.filter((id) => from(id) !== device() && !listening.known.has(id) && !listening.heard.has(id));
      live([check("Nothing is reported after stopping", listening.after ? false : unheard.length > 0 || null, unheard.length ? `${unheard.join(", ")} was added later and not reported` : "the other device has not added one yet")]);
    }

    /* ---------- connection and return ---------- */

    let waiting = null;
    async function offline(online) {
      const store = await adapter(); // opened before, while online
      const at = `app/offline-${attempt()}`;
      const checks = [check("The connection was off", online ? null : true, online ? "the browser says it is online" : "")];
      const read = await outcome(() => store.get("app/shared/none"));
      const list = await outcome(() => store.list(SHARED));
      checks.push(check("Reading fails as unavailable and is not answered from a cache", read.code === "unavailable", said(read)));
      checks.push(check("Listing fails the same way, never as a short or empty list", list.code === "unavailable", said(list)));
      const state = { at, done: null };
      waiting = state;
      store.set(`${at}/late`, body("late")).then(() => { state.done = "confirmed"; }, (error) => { state.done = `failed: ${error.code}`; })
        .then(() => { log(`PV10-08: the save made offline is ${state.done}`); });
      await delay(1500);
      const own = await outcome(() => store.get(`${at}/late`));
      checks.push(check("A save made offline is not reported as confirmed", state.done !== "confirmed", state.done || "still waiting"));
      checks.push(check("Its document is not reported as stored", own.failed === true, said(own)));
      record("PV10-08", checks);
    }
    async function reconnected() {
      if (!waiting) advise("Run the offline step first, and do not reload in between.");
      const store = await adapter();
      const read = await outcome(() => store.list(SHARED));
      for (let i = 0; i < 60 && !waiting.done; i++) await delay(1000);
      const stored = await outcome(() => store.get(`${waiting.at}/late`));
      record("PV10-08", [
        check("Reading works again after reconnecting", !read.failed && !read.unanswered, said(read)),
        // Both ends are allowed: the contract asks only that the answer is true.
        check("What the save reported is true", waiting.done === null ? null
          : waiting.done === "confirmed" ? same(stored.value, body("late")) : "value" in stored, `${waiting.done || "still waiting"}; the document is ${stored.value === undefined ? "not there" : "there"}`),
      ], { add: true });
    }

    // Removes one document that this very call created, in PV-10's own area. This is the
    // adapter's delete(), not the app's permanent deletion of a deck.
    async function removal() {
      const store = await adapter();
      const id = `${device()}_${attempt()}`;
      const path = `${LIVE}/${id}`;
      await must(() => store.set(path, body(id)));
      await delay(1000); // so that a listening device hears of it first
      await must(() => store.delete(path));
      const gone = await must(() => store.get(path));
      const again = await outcome(() => store.delete(path));
      record("PV10-09", [
        check("The document this test created is gone", gone === undefined, id),
        check("It is no longer listed", !ids(await must(() => store.list(LIVE))).includes(id)),
        check("Removing it twice succeeds", !again.failed && !again.unanswered, said(again)),
      ], { add: true });
    }

    let returning = null;
    async function watchReturn() {
      const store = await adapter();
      if (returning) returning.stop();
      const now = { calls: 0, stopped: false, after: 0 };
      const stop = store.onResume(() => {
        now[now.stopped ? "after" : "calls"] += 1;
        log("PV10-10: the app returned");
        returned();
      });
      now.stop = stop;
      returning = now;
      returned();
    }
    const returned = () => record("PV10-10", [
      check("The return to the app was reported", returning.calls > 0 || null, `${returning.calls} time(s)`),
      check("After stopping it is no longer reported", returning.after ? false : returning.checked ? true : null),
    ]);
    function stopReturn() {
      if (!returning) advise("Start watching for the return first.");
      returning.stop();
      returning.stopped = true;
      log("PV10-10: stopped watching for the return");
      onChange();
    }
    // Called by the page when it is shown again: only then does silence mean something.
    function shown() {
      if (!returning || !returning.stopped) return;
      returning.checked = true;
      returned();
    }

    // Do the recorded checks meet the case's criteria on this device? Help for the
    // tester, never a result. What a case needs and has not seen yet is listed as open.
    function finding(id) {
      const checks = evidence[id] ? evidence[id].checks.slice() : [];
      for (const text of REQUIRED[id]) if (!checks.some((c) => c.text === text)) checks.push(check(text, null, "not done yet"));
      return { checks, met: checks.every((c) => c.state === "yes"), failed: checks.some((c) => c.state === "no") };
    }

    return {
      testArea, evidence, finding, open: adapter,
      opening: step("PV10-01", opening), basics: step("PV10-02", basics), paging: step("PV10-03", paging),
      errors: step("PV10-04", errors), production: step("PV10-05", production),
      leave: step("PV10-06", leave), find: step("PV10-06", find),
      listen: step("PV10-07", listen), addLive: step("PV10-07", addLive),
      stopListening: step("PV10-07", stopListening), afterStopping: step("PV10-07", afterStopping),
      offline: step("PV10-08", offline), reconnected: step("PV10-08", reconnected), removal: step("PV10-09", removal),
      watchReturn: step("PV10-10", watchReturn), stopReturn: step("PV10-10", stopReturn), shown,
      forget() {
        for (const id of Object.keys(evidence)) delete evidence[id];
        store.save(evidence);
        onChange();
      },
    };
  }

  // The last thing each case has to show. A case that breaks off never gets there.
  const REQUIRED = Object.freeze({
    "PV10-01": ["The scope does not reveal the user id"],
    "PV10-02": ["A write replaces the whole document"],
    "PV10-03": [`${PAGE + 5} documents, pages of 50: each once and complete`],
    "PV10-04": ["A query the platform refuses fails as invalid_argument, not as an empty list"],
    "PV10-05": ["Compaction and permanent deletion were off"],
    "PV10-06": ["A document from the other device is listed", "Every listed document arrived unchanged"],
    "PV10-07": ["A new document from the other device was reported", "Nothing is reported after stopping"],
    "PV10-08": ["Its document is not reported as stored", "What the save reported is true"],
    "PV10-09": ["The document this test created is gone", "The other device's removal was reported"],
    "PV10-10": ["The return to the app was reported", "After stopping it is no longer reported"],
  });

  // Parts of the contract that a private Artifact cannot show. They stay Not Tested.
  const GAPS = Object.freeze([
    { id: "PV10-G1", title: "Users never see each other's documents", contract: "users", why: "Needs a second account in the same Artifact, so it needs sharing. Belongs with PV-06." },
    { id: "PV10-G2", title: "quota_exceeded: a full store refuses writes and can be read", contract: "full, errors", why: "Needs 25,000 documents or 100 MB. Simulated only." },
    { id: "PV10-G3", title: "resource_exhausted: too many requests", contract: "errors", why: "The limit is not documented, and no earlier test reached it. Provoking it could disturb the account." },
    { id: "PV10-G4", title: "revoked, not_granted, capability_disabled, capability_removed, transform_error", contract: "errors, ended", why: "Only the platform can cause them, by withdrawing access or changing its version." },
    { id: "PV10-G5", title: "An unknown error code counts as unavailable", contract: "unknown-errors", why: "Cannot be caused on purpose. Simulated only." },
    { id: "PV10-G6", title: "A list that fails halfway is a failure, never a shorter list", contract: "partial", why: "The connection would have to drop between two pages. PV10-08 covers a list that fails from the start." },
  ]);

  const api = { createPv10, REQUIRED, GAPS };
  if (node) module.exports = api;
  else (root.StageC = root.StageC || {}).pv10 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
