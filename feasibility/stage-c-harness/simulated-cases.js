// TR-S: made-up clocks and answers for time-reference.js. The same cases run in Node
// and in the page, so that the page's own browser is checked too.
// SIMULATED: passing shows that our arithmetic and our refusals work. It shows nothing
// about the platform.
(function (root) {
  "use strict";

  const T = typeof module !== "undefined" && module.exports ? require("./time-reference.js") : root.StageC.timeReference;
  const MINUTE = 60000;
  const START = Date.UTC(2027, 2, 5, 12, 0, 0);

  const expect = (ok, what) => { if (!ok) throw new Error(what); };
  const near = (a, b, within, what) => expect(Math.abs(a - b) <= within, `${what}: ${a}, expected ${b} ± ${within}`);
  const reasons = (calc, ...wanted) => expect(!calc.accepted && wanted.every((w) => calc.reasons.includes(w)), `reasons were "${calc.reasons.join(", ")}", expected "${wanted.join(", ")}"`);

  // A platform with the right time, and a device with clocks of its own.
  function sim({ off = 0, follows = false } = {}) {
    const time = { platform: START, mono: 1000, off, online: true, visible: true };
    const events = [];
    const tracker = T.createTracker({
      mono: () => time.mono, wall: () => time.platform + time.off, visible: () => time.visible,
      onEvent: (event) => { if (!events.includes(event)) events.push(event); },
    });
    const readings = [];
    let n = 0;
    // stops: the monotonic clock stands still, as it may while asleep.
    const pass = (ms, { stops = false } = {}) => {
      time.platform += ms;
      if (!stops) time.mono += ms;
    };
    const awake = (ms) => { for (let left = ms; left > 0; left -= 1000) { pass(Math.min(1000, left)); tracker.tick(); } };
    // One request. there, back: ms on the way. change: overrides what was recorded.
    function ask({ leaseMs = 1000, there = 60, back = 60, during = () => {}, change = {}, purpose = "baseline", load = "" } = {}) {
      const raw = {
        id: `r${++n}`, requestedMs: leaseMs, error: null, timedOut: false, onlineStart: time.online, visibleStart: time.visible,
        epochStart: tracker.epoch(), monoStart: time.mono, wallStart: time.platform + time.off,
      };
      pass(there);
      const said = time.platform + (follows ? time.off : 0) + leaseMs;
      raw.reply = { acquired: true, version: 1, expiresAt: `${new Date(said).toISOString().slice(0, 19)}.${String(said % 1000).padStart(3, "0")}221858Z`, holder: "x" };
      during();
      pass(back);
      Object.assign(raw, { monoEnd: time.mono, wallEnd: time.platform + time.off, onlineEnd: time.online, visibleEnd: time.visible, epochEnd: tracker.epoch() }, change);
      const calc = tracker.offer(raw);
      readings.push({ raw, calc, purpose, load });
      return calc;
    }
    return { time, tracker, events, readings, pass, awake, ask };
  }

  const CASES = [
    ["The reference is the expiry minus the lease length, half the round trip later", () => {
      const s = sim();
      const calc = s.ask({ there: 60, back: 60 });
      expect(calc.accepted, "accepted");
      near(calc.reference, s.time.platform, 1, "reference");
      near(calc.uncertaintyMs, 60, 0, "uncertainty");
    }],
    ["The true time is always inside the uncertainty, however uneven the way there and back", () => {
      for (const [there, back] of [[0, 900], [900, 0], [10, 4000], [4000, 10]]) {
        const s = sim();
        const calc = s.ask({ there, back });
        near(calc.reference, s.time.platform, calc.uncertaintyMs + 1, `${there}/${back}`);
      }
    }],
    ["Leases of 1 s, 30 s and 10 min give the same time", () => {
      for (const leaseMs of [1000, 30000, 600000]) {
        const s = sim();
        near(s.ask({ leaseMs }).reference, s.time.platform, 1, `${leaseMs}`);
      }
    }],
    ["A lease length the platform would change silently is refused", () => {
      for (const leaseMs of [999, 600001, 1500.5, 0, NaN]) reasons(sim().ask({ change: { requestedMs: leaseMs } }), "bad_request");
    }],
    ["A wrong device clock does not move the reference, and its error is measured", () => {
      for (const off of [20 * MINUTE, -20 * MINUTE, 26 * 60 * MINUTE, -3 * 365 * 24 * 60 * MINUTE]) {
        const s = sim({ off });
        const calc = s.ask();
        near(calc.reference, s.time.platform, 1, "reference");
        near(calc.differenceMs, off, 1, "difference");
      }
    }],
    ["A refused lease is not a time", () => {
      const s = sim();
      reasons(s.ask({ change: { reply: { acquired: false, expiresAt: "2027-03-05T12:10:00Z" } } }), "lease_refused");
      expect(s.tracker.state() === "none", "no reference");
    }],
    ["Missing or malformed expiry times are refused", () => {
      reasons(sim().ask({ change: { reply: { acquired: true, version: 1 } } }), "no_expiry");
      for (const expiresAt of ["", "soon", 1798030425271, "2027-03-05", "2027-03-05 12:00:01Z", "2027-02-30T12:00:01Z", "2027-03-05T25:00:01Z", "2027-03-05T12:00:01", "Fri, 05 Mar 2027 12:00:01 GMT", {}]) {
        reasons(sim().ask({ change: { reply: { acquired: true, expiresAt } } }), "bad_expiry");
      }
      for (const reply of [null, undefined, "ok"]) reasons(sim().ask({ change: { reply } }), "no_reply");
    }],
    ["Fractions down to a nanosecond and time zones are read correctly", () => {
      near(T.parseStamp("2026-12-23T13:03:45.402221858Z"), Date.UTC(2026, 11, 23, 13, 3, 45) + 402.221858, 0.001, "nanoseconds");
      near(T.parseStamp("2026-12-23T06:03:45-07:00"), Date.UTC(2026, 11, 23, 13, 3, 45), 0, "zone");
    }],
    ["An error is not a time", () => {
      reasons(sim().ask({ change: { reply: null, error: { code: "unavailable", message: "" } } }), "error:unavailable");
    }],
    ["An answer slower than 5 s is refused, one just inside is used", () => {
      expect(sim().ask({ there: 2000, back: 3000 }).accepted, "5.000 s is used");
      reasons(sim().ask({ there: 2000, back: 3001 }), "too_slow");
    }],
    ["No answer in time leaves no reference", () => {
      const s = sim();
      reasons(s.ask({ change: { reply: null, timedOut: true } }), "no_answer_in_time");
      expect(s.tracker.current().reference === null, "nothing invented");
    }],
    ["Offline there is no reference, which is not the same as a wrong clock", () => {
      const s = sim({ off: 20 * MINUTE });
      s.time.online = false;
      const calc = s.ask({ change: { reply: null, error: { code: "unavailable", message: "" } } });
      reasons(calc, "offline");
      expect(calc.differenceMs === null && calc.reference === null, "nothing is said about the device clock");
      s.time.online = true;
      near(s.ask().differenceMs, 20 * MINUTE, 1, "known after reconnecting");
    }],
    ["An answer that crosses a connection change is refused", () => {
      const s = sim();
      reasons(s.ask({ during: () => s.tracker.interrupt() }), "interrupted");
    }],
    ["A repeated or older answer is refused", () => {
      const s = sim();
      const old = { acquired: true, version: 1, expiresAt: "2027-03-05T11:00:00Z" };
      s.ask();
      const { reply } = s.readings[0].raw;
      s.awake(3000);
      reasons(s.ask({ change: { reply } }), "repeated_answer");
      reasons(s.ask({ change: { reply: old } }), "older_than_previous");
    }],
    ["A clock change during the request is refused", () => {
      const s = sim();
      reasons(s.ask({ during: () => { s.time.off = 20 * MINUTE; } }), "clocks_disagree");
    }],
    ["The reference is carried forward while the page stays awake", () => {
      const s = sim({ off: 7000 });
      s.ask();
      s.awake(10 * MINUTE);
      near(s.tracker.current().reference, s.time.platform, 61, "carried");
    }],
    ["A clock change in either direction suspends the reference until a new reading", () => {
      for (const off of [20 * MINUTE, -20 * MINUTE, 6000]) {
        const s = sim();
        s.ask();
        s.awake(2000);
        s.time.off = off;
        expect(s.tracker.current().reference === null && s.tracker.state() === "suspended", "suspended at once");
        near(s.ask().differenceMs, off, 1, "measured again");
        expect(s.tracker.state() === "current", "restored");
      }
    }],
    ["A correction of a second or two does not suspend it", () => {
      const s = sim();
      s.ask();
      s.time.off = 2000;
      expect(s.tracker.current().reference !== null, "still current");
    }],
    ["A slow drift is noticed too", () => {
      const s = sim();
      s.ask();
      for (let i = 0; i < 20; i++) { s.time.off += 400; s.awake(1000); }
      expect(s.tracker.state() === "suspended", "suspended");
    }],
    ["Sleep suspends the reference, whether or not the monotonic clock went on", () => {
      for (const stops of [true, false]) {
        const s = sim();
        s.ask();
        s.pass(10 * MINUTE, { stops });
        expect(s.tracker.current().reference === null, `suspended (stops: ${stops})`);
        near(s.ask().reference, s.time.platform, 1, "right again");
      }
    }],
    ["Hiding the page suspends the reference, and an answer from before is stale", () => {
      const s = sim();
      s.ask();
      reasons(s.ask({ during: () => s.tracker.suspend("page_hidden") }), "interrupted");
      expect(s.tracker.current().reference === null, "still suspended");
      expect(s.ask().accepted && s.tracker.state() === "current", "only a new reading restores it");
    }],
    ["A refused reading never replaces a good reference", () => {
      const s = sim();
      s.ask();
      const before = s.tracker.current().reading;
      reasons(s.ask({ there: 3000, back: 3000, during: () => s.tracker.tick() }), "too_slow");
      reasons(s.ask({ change: { reply: { acquired: false, expiresAt: "2027-03-05T18:00:00Z" } } }), "lease_refused");
      expect(s.tracker.state() === "current" && s.tracker.current().reading === before, "the earlier one still stands");
      near(s.tracker.current().reference, s.time.platform, 61, "and is still right");
    }],
    ["A platform that only repeats the device clock is recognised (TR-02 would fail)", () => {
      for (const follows of [true, false]) {
        for (const off of [20 * MINUTE, -20 * MINUTE]) {
          const s = sim({ follows });
          s.ask();
          s.time.off = off;
          for (let i = 0; i < 5; i++) { s.awake(1000); s.ask({ purpose: "wrong-clock" }); }
          const found = T.independence(s.readings, s.events);
          expect(found.failed === follows, `follows: ${follows}, ${off}: ${JSON.stringify(found.checks)}`);
        }
      }
    }],
  ].map(([title, run], i) => ({ id: `S${String(i + 1).padStart(2, "0")}`, title, run }));

  // Returns [{ id, title, ok, problem }].
  const runAll = () => CASES.map(({ id, title, run }) => {
    try {
      run();
      return { id, title, ok: true, problem: "" };
    } catch (error) {
      return { id, title, ok: false, problem: error.message };
    }
  });

  const api = { CASES, runAll, sim };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.StageC = root.StageC || {}).simulated = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
