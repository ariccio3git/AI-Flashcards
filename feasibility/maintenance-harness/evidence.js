// What the tests observed, kept in platform storage in an area of its own, never only in
// the browser (docs/validation.md "Lost evidence"). Append-only: there is no function
// that removes a record, and none is written over another. Records are numbered for each
// page load, so a missing one shows. Test code, not part of the app.
//
//   data/users/<user>/mh-evidence/<run>/<device>-<load>-<number>   observations
//   data/users/<user>/mh-evidence/<run>/sig-<name>-<device>        steps, for the other device
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("../../src/core/documents.js") : root.Flashcards.documents;
  const PAGE = 200;

  // kind: "platform" or "simulated"; in every record. pause(ms): a wait.
  function createEvidence({ db, uid, run, device, load, build, kind, clock = () => new Date().toISOString(), pause, onChange = () => {} }) {
    if (!/^[1-9]$/.test(run) || !/^(laptop|iphone)$/.test(device) || !/^[a-z0-9]{6}$/.test(load)) throw new TypeError("Evidence needs a run, a device and a page load.");
    const base = `data/users/${uid}/mh-evidence/${run}`;
    const redact = (text) => String(text).replaceAll(uid, "<user>");
    const clean = (value) => JSON.parse(redact(JSON.stringify(value)));
    const plain = (found) => (found.exists ? JSON.parse(JSON.stringify(found.data())) : null);
    let number = 0;
    let unsaved = 0;
    let last = Promise.resolve();

    async function read(id) {
      const found = await db.doc(`${base}/${id}`).get();
      if (!found.metadata || found.metadata.fromCache !== false) throw Object.assign(new Error("only a cached copy"), { code: "unavailable" });
      return found.metadata.hasPendingWrites ? null : plain(found);
    }
    // Written, then read back from storage. Repeats the same record until that worked.
    async function keep(id, doc) {
      for (let wait = 500; ; wait = Math.min(5000, wait * 2)) {
        try {
          const there = await read(id);
          if (there && D.canonical(there) !== D.canonical(doc)) throw new Error(`Evidence ${id} exists already and is not replaced.`);
          if (!there) await db.doc(`${base}/${id}`).set(doc);
          const back = await read(id);
          if (back && D.canonical(back) === D.canonical(doc)) break;
        } catch (error) {
          if (!error || !["unavailable", "resource_exhausted"].includes(error.code)) throw error;
        }
        await pause(wait);
      }
      return doc;
    }
    // Counts as not stored from the moment it was observed, also while it waits its turn.
    async function counted(work) {
      unsaved += 1;
      onChange();
      try {
        return await work;
      } finally {
        unsaved -= 1;
        onChange();
      }
    }
    const header = (id) => ({ k: id, synthetic: true, run, device, load, build, kind, at: clock() });

    return {
      redact, load, device, run, kind,
      unsaved: () => unsaved,
      // One observation. In order; resolves once it is stored and read back.
      add(type, body = {}) {
        const id = `${device}-${load}-${String(++number).padStart(4, "0")}`;
        const doc = clean({ ...header(id), number, type, ...body });
        const saving = counted(last.then(() => keep(id, doc)));
        last = saving.catch(() => {});
        return saving;
      },
      settled: () => last,
      // A step both devices know by name. Each device can take it once.
      async signal(name, data = {}) {
        const id = `sig-${name}-${device}`;
        return counted(keep(id, clean({ ...header(id), type: "signal", name, data })));
      },
      seen: (name, from) => read(`sig-${name}-${from}`),
      // Everything both devices recorded in this run.
      async all() {
        const out = [];
        for (let after = ""; ;) {
          const found = await db.collection(base).where("k", ">", after).orderBy("k").limit(PAGE).get();
          if (!found.metadata || found.metadata.fromCache !== false) throw Object.assign(new Error("only a cached copy"), { code: "unavailable" });
          out.push(...found.docs.filter((one) => !one.metadata.hasPendingWrites).map(plain));
          if (found.docs.length < PAGE) return out;
          after = found.docs.at(-1).data().k;
        }
      },
    };
  }

  // Numbers that are missing between the first and last record of a page load.
  function gaps(records) {
    const loads = new Map();
    for (const one of records) if (one.number) loads.set(`${one.device}-${one.load}`, [...(loads.get(`${one.device}-${one.load}`) || []), one.number]);
    return [...loads].flatMap(([load, numbers]) => Array.from({ length: Math.max(...numbers) }, (_, i) => i + 1)
      .filter((n) => !numbers.includes(n)).map((n) => ({ load, number: n })));
  }

  const api = { createEvidence, gaps };
  if (node) module.exports = api;
  else (root.MH = root.MH || {}).evidence = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
