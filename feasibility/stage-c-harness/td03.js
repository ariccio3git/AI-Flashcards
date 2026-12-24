// TD-03 on the platform: takes readings and keeps the evidence. Independent of PV-10:
// it calls the platform's lease itself and does not use the storage adapter.
// Feasibility test code, not part of the application.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const T = node ? require("./time-reference.js") : root.StageC.timeReference;

  const AREA = "stage-c-td03"; // beside the app's data and PV-10's, never inside them
  const PURPOSES = ["baseline", "renewal", "wrong-clock", "interruption", "offline", "reconnected"];

  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const freeze = (value) => {
    if (value && typeof value === "object") Object.values(value).forEach(freeze);
    return Object.freeze(value);
  };

  // db, uid: from the platform. client: random, one per page load. device: "laptop" and
  // so on, never a name. mono, wall: the two clocks. delay(ms): resolves later.
  // status(): { online, visible }. store: { load(), save(value) } keeps evidence across
  // a reload. redact: takes the user id out of messages.
  function createTd03({ db, uid, client, device = () => "", build = "", mono, wall, delay, status, store, redact = (t) => t, onChange = () => {}, log = () => {}, limits = T.LIMITS }) {
    const kept = store.load() || {};
    const readings = kept.readings || []; // oldest first, over all page loads
    const events = kept.events || [];
    const save = () => { store.save({ readings, events }); onChange(); };

    const tracker = T.createTracker({
      mono, wall, limits, load: client, visible: () => status().visible,
      onEvent(event) {
        if (!events.includes(event)) events.push(event);
        const { recovered } = event;
        log(recovered ? `reference restored by ${recovered.reading}` : `reference suspended: ${event.reasons.join(" + ")}`);
        save();
      },
    });

    let number = 0;
    const clockDoc = (id) => {
      if (!/^clock-[a-z0-9]+-\d+$/.test(id)) throw new Error("not a clock document of this test");
      return db.doc(`data/users/${uid}/${AREA}/clocks/${id}`);
    };

    // One reading. Every reading uses a clock document of its own, so that no earlier
    // lease can influence it. `on`: use that document again (a renewal, for information).
    async function take(purpose, { leaseMs = T.LEASE.min, on = null } = {}) {
      if (!PURPOSES.includes(purpose)) throw new Error(`unknown purpose: ${purpose}`);
      const id = on || `clock-${client}-${++number}`;
      tracker.tick();
      const before = status();
      const raw = {
        id: on ? `${id}-renewed` : id, document: id, requestedMs: leaseMs, reply: undefined, error: null, timedOut: false,
        onlineStart: before.online, visibleStart: before.visible, epochStart: tracker.epoch(), monoStart: mono(), wallStart: wall(),
      };
      log(`${raw.id}: asking for a lease of ${leaseMs} ms (${purpose})`);

      // The document holds only this. Its time of writing, as the platform records it, can
      // be read later with the owner's tools and compared: a second, independent witness.
      const data = { synthetic: true, test: "TD-03", purpose, device: device(), build, deviceTime: raw.wallStart };
      const answer = (async () => {
        try {
          return { reply: clone(await clockDoc(id).acquire({ holder: client, ttlMs: leaseMs, data })) };
        } catch (error) {
          return { error: { code: (error && error.code) || (error && error.name) || "unknown", message: redact(String((error && error.message) || error)) } };
        }
      })();
      const got = await Promise.race([answer, delay(limits.roundTripMs).then(() => null)]);
      const { monoEnd, wallEnd } = { monoEnd: mono(), wallEnd: wall() };
      const after = status();
      tracker.tick();
      Object.assign(raw, got || { timedOut: true }, {
        monoEnd, wallEnd, onlineEnd: after.online, visibleEnd: after.visible, epochEnd: tracker.epoch(),
      });
      if (raw.reply === undefined) raw.reply = null;

      // How a renewal sets its expiry is a question of its own, so it never becomes the reference.
      const reading = { raw: got ? freeze(raw) : raw, calc: purpose === "renewal" ? T.interpret(raw, limits) : tracker.offer(raw), purpose, load: client };
      readings.push(reading);
      const { calc } = reading;
      log(`${raw.id}: ${calc.accepted ? `accepted, device clock ${calc.differenceMs >= 0 ? "+" : ""}${calc.differenceMs.toFixed(0)} ms ± ${calc.uncertaintyMs.toFixed(0)} ms` : `not used: ${calc.reasons.join(", ")}`}`);
      // Whatever arrives after the limit is evidence only: it is never offered.
      if (!got) {
        answer.then((late) => {
          raw.lateReply = { reply: null, error: null, ...late, monoEnd: mono(), wallEnd: wall() };
          log(`${raw.id}: a late answer came after ${Math.round(raw.lateReply.monoEnd - raw.monoStart)} ms and was not used`);
          save();
        });
      }
      save();
      return reading;
    }

    return {
      AREA, readings, events, tracker, take,
      // 5 short leases and a long one, then a renewal of the long one for information.
      async baseline(stopped = () => false) {
        for (let i = 0; i < 5 && !stopped(); i++) await take("baseline");
        if (stopped()) return;
        const long = await take("baseline", { leaseMs: T.LEASE.max });
        if (!stopped()) await take("renewal", { on: long.raw.document });
      },
      async several(purpose, times, stopped = () => false) {
        for (let i = 0; i < times && !stopped(); i++) await take(purpose);
      },
      forget() {
        readings.length = 0;
        events.length = 0;
        save();
      },
    };
  }

  const api = { createTd03, AREA, PURPOSES };
  if (node) module.exports = api;
  else (root.StageC = root.StageC || {}).td03 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
