// TD-03: can a storage lease tell the time without trusting the device clock?
// Feasibility test code. Not part of the application, and not to be reused in it.
//
// THE ASSUMPTION UNDER TEST, not a verified fact: the platform sets a lease's
// `expiresAt` to its own time plus the length that was asked for. If so,
//     expiresAt - requested length = the platform's time when it granted the lease,
// which is some moment between sending the request and receiving the answer.
//
// Everything here is a pure function of recorded values, or gets its clocks passed in.
// `raw` is what was observed and is never changed; `calc` is what we make of it.
(function (root) {
  "use strict";

  // Thresholds of this feasibility test only. Not production requirements.
  const LIMITS = Object.freeze({
    compareMs: 5000, // two times count as the same up to here
    roundTripMs: 5000, // slower answers are not used
    gapMs: 5000, // a visible page that did nothing for this long was probably asleep
    sleepMs: 5 * 60000, // TR-03 needs a sleep of at least this long
    stepMs: 10 * 60000, // TR-02 needs a clock change of at least this much
  });
  const LEASE = Object.freeze({ min: 1000, max: 600000 }); // documented; other values are changed silently

  // An RFC 3339 time as milliseconds, with fractions; null for anything else. Stricter
  // than Date.parse, which also accepts other formats and rolls over impossible dates.
  function parseStamp(text) {
    if (typeof text !== "string") return null;
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.(\d{1,9}))?(?:Z|([+-])(\d\d):(\d\d))$/.exec(text);
    if (!m) return null;
    const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number);
    const whole = Date.UTC(year, month - 1, day, hour, minute, second);
    if (new Date(whole).toISOString().slice(0, 19) !== text.slice(0, 19)) return null;
    if (Number(m[9] || 0) > 23 || Number(m[10] || 0) > 59) return null;
    const zone = m[8] ? (m[8] === "-" ? -1 : 1) * (Number(m[9]) * 60 + Number(m[10])) * 60000 : 0;
    return whole + (m[7] ? Number(`0.${m[7]}`) * 1000 : 0) - zone;
  }

  const finite = (...values) => values.every((value) => typeof value === "number" && Number.isFinite(value));

  // raw: { requestedMs, reply, error, timedOut, monoStart, monoEnd, wallStart, wallEnd,
  //        onlineStart, onlineEnd, visibleStart, visibleEnd, epochStart, epochEnd }
  // Returns { accepted, reasons, roundTripMs, leaseMoment, reference, uncertaintyMs,
  // differenceMs }. Values are filled in where they can be worked out, also for an
  // answer that is not accepted. differenceMs > 0: the device clock is ahead.
  function interpret(raw, limits = LIMITS) {
    const reasons = [];
    const calc = { accepted: false, reasons, roundTripMs: null, leaseMoment: null, reference: null, uncertaintyMs: null, differenceMs: null };
    const { requestedMs, reply } = raw;

    if (!Number.isInteger(requestedMs) || requestedMs < LEASE.min || requestedMs > LEASE.max) reasons.push("bad_request");
    if (raw.error) reasons.push(`error:${raw.error.code}`);
    else if (raw.timedOut) reasons.push("no_answer_in_time");
    else if (!reply || typeof reply !== "object") reasons.push("no_reply");
    else {
      // A refused lease shows somebody else's expiry, whose length is not ours.
      if (reply.acquired !== true) reasons.push("lease_refused");
      if (reply.expiresAt === undefined || reply.expiresAt === null) reasons.push("no_expiry");
      else if (parseStamp(reply.expiresAt) === null) reasons.push("bad_expiry");
    }

    if (!finite(raw.monoStart, raw.monoEnd, raw.wallStart, raw.wallEnd) || raw.monoEnd < raw.monoStart) reasons.push("bad_timing");
    else {
      calc.roundTripMs = raw.monoEnd - raw.monoStart;
      if (calc.roundTripMs > limits.roundTripMs && !raw.timedOut) reasons.push("too_slow");
      // The two clocks disagree about how long it took: a clock change or a sleep.
      if (Math.abs((raw.wallEnd - raw.wallStart) - calc.roundTripMs) > 1000) reasons.push("clocks_disagree");
    }
    if (raw.onlineStart === false || raw.onlineEnd === false) reasons.push("offline");
    if (raw.visibleStart === false || raw.visibleEnd === false) reasons.push("page_hidden");
    if (raw.epochStart !== raw.epochEnd) reasons.push("interrupted"); // asked before an interruption, answered after it

    const expiry = reply && typeof reply === "object" ? parseStamp(reply.expiresAt) : null;
    if (expiry !== null && calc.roundTripMs !== null && reply.acquired === true && !reasons.includes("bad_request")) {
      calc.leaseMoment = expiry - requestedMs;
      calc.uncertaintyMs = calc.roundTripMs / 2;
      calc.reference = calc.leaseMoment + calc.uncertaintyMs; // the best guess for the moment the answer arrived
      calc.differenceMs = raw.wallEnd - calc.reference;
    }
    calc.accepted = reasons.length === 0;
    return calc;
  }

  // Carries the last accepted reading forward with the monotonic clock, and stops
  // relying on it whenever that may be wrong. States: "none", "current", "suspended".
  // Only a new accepted reading makes it current again.
  function createTracker({ mono, wall, visible = () => true, limits = LIMITS, load = "", onEvent = () => {} }) {
    let anchor = null; // the last accepted reading
    let event = null; // the open suspension
    let epoch = 0; // rises at every interruption; an answer from an earlier one is stale
    let pendingMark = null;
    let last = { mono: mono(), wall: wall(), visible: visible() };
    let count = 0;
    const seen = new Set(); // expiry times already used

    const predicted = (at = mono()) => anchor.reference + (at - anchor.mono);
    const drift = (m, w) => (w - anchor.wall) - (m - anchor.mono);
    const state = () => (!anchor ? "none" : event ? "suspended" : "current");

    function suspend(reason) {
      epoch += 1;
      if (!anchor) return;
      const m = mono();
      const w = wall();
      if (event) {
        if (!event.reasons.includes(reason)) event.reasons.push(reason);
        onEvent(event);
        return;
      }
      event = {
        id: `${load}e${++count}`, load, reasons: [reason], mark: pendingMark,
        anchor: { ...anchor }, deviceTime: w, mono: m, driftMs: drift(m, w), recovered: null,
      };
      pendingMark = null;
      onEvent(event);
    }

    // Notices clock changes and sleep. Call it often, and before relying on anything.
    function tick() {
      const now = { mono: mono(), wall: wall(), visible: visible() };
      const step = (now.wall - last.wall) - (now.mono - last.mono);
      const gap = now.mono - last.mono;
      const wasVisible = last.visible;
      last = now;
      if (Math.abs(step) > limits.compareMs) suspend("clock_change_or_sleep"); // cannot tell which
      else if (anchor && !event && Math.abs(drift(now.mono, now.wall)) > limits.compareMs) suspend("clock_change_or_sleep");
      if (now.visible && wasVisible && gap > limits.gapMs) suspend("page_stopped");
    }

    return {
      state, tick, suspend,
      epoch: () => epoch,
      // An answer already on its way no longer counts, but the reference stays.
      interrupt() { epoch += 1; },
      // What the tester is about to do. Kept with the next suspension.
      mark(kind) {
        tick();
        if (state() !== "current") return false;
        pendingMark = { kind, reference: predicted(), deviceTime: wall() };
        return true;
      },
      // The time now, or null with the reason. Never an estimate that is in doubt.
      current() {
        tick();
        if (state() !== "current") return { reference: null, why: state() };
        return { reference: predicted(), uncertaintyMs: anchor.uncertaintyMs, ageMs: mono() - anchor.mono, reading: anchor.id };
      },
      // Judges one answer and takes it as the new reference if it is accepted.
      offer(raw) {
        tick();
        const calc = interpret({ ...raw, epochEnd: epoch }, limits);
        if (calc.leaseMoment !== null) {
          if (seen.has(raw.reply.expiresAt)) calc.reasons.push("repeated_answer");
          seen.add(raw.reply.expiresAt);
          // The platform's time cannot run backwards between two requests of ours.
          if (anchor && calc.leaseMoment < anchor.leaseMoment) calc.reasons.push("older_than_previous");
        }
        calc.accepted = calc.reasons.length === 0;
        if (!calc.accepted) return calc;
        const next = {
          id: raw.id, reference: calc.reference, leaseMoment: calc.leaseMoment, uncertaintyMs: calc.uncertaintyMs,
          differenceMs: calc.differenceMs, mono: raw.monoEnd, wall: raw.wallEnd,
        };
        if (event) {
          event.recovered = {
            reading: raw.id,
            // How far the monotonic clock fell behind the platform, for example asleep.
            lagMs: calc.reference - predicted(raw.monoEnd),
            // How far the device clock moved against the monotonic one.
            stepMs: drift(raw.monoEnd, raw.wallEnd),
            sinceMarkMs: event.mark ? calc.reference - event.mark.reference : null,
          };
          onEvent(event);
          event = null;
        }
        anchor = next;
        return calc;
      },
    };
  }

  /* ---------- findings: do the recorded values meet a test's criteria? ---------- */
  //
  // A finding is { met, failed, checks: [{ text, state, detail }] }, state being "yes",
  // "no" or "open". It is help for the tester, never a result: only the tester marks
  // Pass, Fail or Not Tested.
  // readings: [{ raw, calc, purpose, load }], oldest first. events: from the tracker.

  const check = (text, state, detail = "") => ({ text, state: state === true ? "yes" : state === false ? "no" : state, detail });
  const finding = (checks) => ({
    checks, met: checks.length > 0 && checks.every((c) => c.state === "yes"), failed: checks.some((c) => c.state === "no"),
  });
  const seconds = (ms) => `${(ms / 1000).toFixed(3)} s`;
  const accepted = (readings) => readings.filter((r) => r.calc.accepted);
  // Going backwards or repeating is a property of the platform's answer, so it counts
  // against it. Slow or interrupted answers say nothing either way.
  const backwards = (readings) => readings.filter((r) => ["repeated_answer", "older_than_previous"].some((why) => r.calc.reasons.includes(why)));

  // Per device: 5 readings with a short lease and 1 with a long one, before and after a
  // reload. That two devices agree follows if each agrees with its own correct clock.
  function baseline(readings, { automaticTime = false } = {}, limits = LIMITS) {
    const mine = readings.filter((r) => r.purpose === "baseline");
    const good = accepted(mine);
    const loads = [...new Set(mine.map((r) => r.load))];
    const complete = loads.filter((load) => good.filter((r) => r.load === load && r.raw.requestedMs === LEASE.min).length >= 5
      && good.some((r) => r.load === load && r.raw.requestedMs === LEASE.max));
    const off = good.filter((r) => Math.abs(r.calc.differenceMs) > limits.compareMs);
    const differences = good.map((r) => r.calc.differenceMs);
    const spread = good.length ? Math.max(...differences) - Math.min(...differences) : 0;
    const back = backwards(mine);
    const none = good.length ? null : "open";
    return finding([
      check("This device is on automatic time (you confirm)", automaticTime ? "yes" : "open"),
      check("5 short and 1 long lease accepted, before and after a reload", complete.length >= 2 ? "yes" : "open", `${complete.length} of 2 page loads complete`),
      check("Every accepted reading is within 5 s of the device clock", none || !off.length, good.length ? `differences ${seconds(Math.min(...differences))} to ${seconds(Math.max(...differences))}` : ""),
      check("Short and long leases give the same time", none || spread <= limits.compareMs, good.length ? `spread ${seconds(spread)}` : ""),
      check("The platform's time never ran backwards or repeated", mine.length ? !back.length : "open", back.map((r) => r.raw.id).join(", ")),
    ]);
  }

  // The device clock was moved while the page stayed open. The monotonic clock says what
  // the time should be, so the new readings either agree with it or follow the device.
  // Then again after a reload, where the difference must still be the known one.
  function independence(readings, events, { witness = false } = {}, limits = LIMITS) {
    const mine = readings.filter((r) => r.purpose === "wrong-clock");
    const first = new Map(mine.map((r) => [r.raw.id, r]));
    const change = events.filter((e) => e.recovered && first.has(e.recovered.reading) && Math.abs(e.recovered.stepMs) >= limits.stepMs).at(-1);
    if (!change) {
      // If the platform followed a clock that was moved back, no reading would be accepted,
      // so the change would never count as measured. That must not look like "not done yet".
      const back = backwards(mine);
      return finding([
        check("The device clock was moved by 10 minutes or more, with this page open", "open", "none measured yet"),
        ...(back.length ? [check("The platform's time never ran backwards or repeated", false, back.map((r) => r.raw.id).join(", "))] : []),
      ]);
    }
    const { anchor, recovered: { stepMs } } = change;
    const begin = readings.indexOf(first.get(change.recovered.reading));
    const since = mine.filter((r) => readings.indexOf(r) >= begin);
    const open = accepted(since).filter((r) => r.load === change.load);
    const reloaded = accepted(since).filter((r) => r.load !== change.load);
    // How far each reading is from where it should be if the device clock has no influence.
    const error = (r) => (r.load === change.load
      ? r.calc.reference - (anchor.reference + (r.raw.monoEnd - anchor.mono))
      : (anchor.differenceMs + stepMs) - r.calc.differenceMs);
    const errors = [...open, ...reloaded].map(error);
    const follows = errors.filter((e) => Math.abs(e - stepMs) <= limits.compareMs).length;
    const right = (list) => list.every((r) => Math.abs(error(r)) <= limits.compareMs);
    const worst = errors.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
    const back = backwards(since);
    return finding([
      check("The device clock was moved by 10 minutes or more, with this page open", "yes", `by ${seconds(stepMs)}`),
      check("5 readings accepted with the wrong clock", open.length >= 5 ? "yes" : "open", `${open.length} of 5`),
      check("They give the right time, not the device's", !open.length ? "open" : right(open), follows ? `${follows} reading(s) follow the device clock` : `largest error ${seconds(worst)}`),
      check("A reading after a reload with the wrong clock is right too", !reloaded.length ? "open" : right(reloaded), `${reloaded.length} accepted`),
      check("The platform's time never ran backwards or repeated", !back.length, back.map((r) => r.raw.id).join(", ")),
      check("The other device, on automatic time, was within 5 s at the same moment (you confirm)", witness ? "yes" : "open"),
    ]);
  }

  // needs: ["clock", "sleep"] on the laptop, ["sleep"] on the iPhone.
  function interruptions(readings, events, needs, limits = LIMITS) {
    const checks = needs.map((kind) => {
      const marked = events.filter((e) => e.mark && e.mark.kind === kind);
      const done = marked.filter((e) => e.recovered && (kind === "clock"
        ? Math.abs(e.recovered.stepMs) > limits.compareMs
        : e.recovered.sinceMarkMs >= limits.sleepMs));
      const text = kind === "clock" ? "A clock change stopped the old reference, and a new reading replaced it" : "A sleep of 5 minutes or more did the same";
      return check(text, done.length ? "yes" : "open", done.length
        ? done.map((e) => `${e.reasons.join(" + ")}; clock moved ${seconds(e.recovered.stepMs)}, monotonic clock fell behind ${seconds(e.recovered.lagMs)}`).join(" | ")
        : marked.length ? "started, not finished" : "not done yet");
    });
    // The device's difference changed between two readings, and nothing was noticed.
    const missed = [];
    const good = accepted(readings).filter((r) => r.purpose !== "renewal");
    good.forEach((r, i) => {
      const before = good[i - 1];
      if (!before || before.load !== r.load || events.some((e) => e.recovered && e.recovered.reading === r.raw.id)) return;
      if (Math.abs(r.calc.differenceMs - before.calc.differenceMs) > limits.compareMs + r.calc.uncertaintyMs + before.calc.uncertaintyMs) missed.push(r.raw.id);
    });
    checks.push(check("No jump went unnoticed", good.length > 1 ? !missed.length : "open", missed.join(", ")));
    return finding(checks);
  }

  // The latest offline attempt counts; earlier ones stay in the evidence.
  function offline(readings) {
    const attempts = readings.filter((r) => r.purpose === "offline");
    const latest = attempts.at(-1);
    if (!latest) return finding([check("A reading was tried with the connection off", "open")]);
    const after = readings.slice(readings.indexOf(latest) + 1).filter((r) => r.purpose === "reconnected");
    const late = latest.raw.lateReply;
    const other = attempts.filter((r) => r.calc.accepted !== latest.calc.accepted).length;
    return finding([
      check("A reading was tried with the connection off", "yes", `the browser said ${latest.raw.onlineStart ? "online" : "offline"}${other ? `; ${other} earlier attempt(s) ended differently` : ""}`),
      check("It gave no reference", !latest.calc.accepted, latest.calc.accepted ? "accepted: either the connection was not off (then mark Not Tested and repeat) or a stale answer was used" : latest.calc.reasons.join(", ")),
      check("A late answer was not used", !late || !late.reply || !readings.some((r) => r.calc.accepted && r.raw.reply.expiresAt === late.reply.expiresAt), late ? `it came after ${seconds(late.monoEnd - latest.raw.monoStart)} and was kept as evidence only` : "none came"),
      check("After reconnecting, a new reading was accepted", accepted(after).length ? "yes" : "open", `${after.length} tried`),
    ]);
  }

  const api = { LIMITS, LEASE, parseStamp, interpret, createTracker, baseline, independence, interruptions, offline, check, finding };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.StageC = root.StageC || {}).timeReference = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
