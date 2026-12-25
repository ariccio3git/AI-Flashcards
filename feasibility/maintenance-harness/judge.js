// The tests, what each has to show, and the result that follows from the evidence. The
// only place that says Pass, Fail or Not Tested. Test code, not part of the app.
//
//   Fail         any check was not met, in any attempt
//   Pass         every check below is met, on every device named, with whole evidence
//   Not Tested   anything else, always with the reason. An unmet condition (no overlap, no
//                interruption) belongs here: the test did not take place
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const { gaps } = node ? require("./evidence.js") : root.MH.evidence;

  // needs: checks by device. if: conditions by device.
  const both = (...keys) => ({ laptop: keys, iphone: keys });
  const TESTS = Object.freeze([
    { id: "A1", auto: true, title: "Safety: locks, guard and isolation", covers: "PV-16 stage 1", needs: both("locks", "locks-refuse", "guard", "separate", "switches-off") },
    { id: "A2", auto: true, title: "Two devices study one deck at once", covers: "PV-14, PV-15, PV-16 stage 1",
      needs: both("pending-shown", "saved-shown", "visible", "counted-once", "same"), if: both("in-flight") },
    { id: "A3", auto: true, title: "Compaction by hand", covers: "PV-16 stage 2", needs: { laptop: ["removed", "same"], iphone: ["same"] } },
    { id: "A4", auto: true, title: "Compaction on both devices at once, and during study", covers: "PV-16 stage 4, E18",
      needs: both("visible", "nothing-lost", "same"), if: both("overlap-1", "overlap-2", "overlap-3") },
    { id: "A5", auto: true, title: "Delete, restore, delete for good, late card", covers: "PV-16 stage 5, Q-44",
      needs: { laptop: ["restored", "asks-again", "removed", "history", "late-hidden", "late-swept"], iphone: ["restore", "final"] } },
    { id: "A6", auto: true, title: "Restore against permanent deletion: 20 rounds, then an undecided deck", covers: "Deletion safeguards 1 and 4, Q-44",
      needs: both("visible", "never-both", "cards-whole", "answers-true", "undecided", "recovered", "same"), if: both("close-calls") },
    { id: "A7", auto: true, title: "A library of about 10 MB", covers: "PV-11", needs: { laptop: ["written"], iphone: ["loaded", "whole"] }, if: { laptop: ["size"] } },
    { id: "A8", auto: true, title: "Saves without an answer, wall clock set back for the app only", covers: "TD-10",
      needs: both("pending-shown", "bounded", "saved-shown", "counted-once"), if: both("repeated") },
    { id: "H1", title: "Force-close during compaction, after the marker and during removal", covers: "PV-12, PV-16 stages 3 and 5, deletion safeguards 3",
      needs: { iphone: ["compact-whole", "compact-finished", "marker-kept", "marker-finished", "removal-final", "removal-finished", "others-whole"], laptop: ["marker-kept", "same"] },
      if: { iphone: ["compact-closed", "compact-partly", "marker-closed", "marker-partly", "removal-closed", "removal-partly"] } },
    { id: "H2", title: "A deletion marker that arrives after the deck was restored", covers: "Deletion safeguards 2, Q-44",
      needs: { iphone: ["whole", "nothing-swept"], laptop: ["whole", "nothing-swept"] }, if: { iphone: ["offline", "arrived"] } },
    { id: "H3", title: "Offline study, force-close, reopen soon, without Restore", covers: "PV-13, TD-11",
      needs: { iphone: ["recovered", "local-copy", "saved-shown"], laptop: ["visible"] }, if: { iphone: ["offline", "closed", "no-restore"] } },
    { id: "H4", title: "Sleep while saves have no answer", covers: "TD-10", needs: both("bounded", "saved-shown", "counted-once"), if: both("slept", "unanswered") },
    { id: "H5", title: "The laptop's clock set back while saves have no answer", covers: "TD-10",
      needs: { laptop: ["bounded", "saved-shown", "counted-once"] }, if: { laptop: ["clock", "unanswered"] } },
    { id: "H6", title: "Offline study, force-close, reopen the next day, with Restore if offered", covers: "PV-13, TD-11",
      needs: { iphone: ["recovered", "local-copy", "saved-shown"], laptop: ["visible"] }, if: { iphone: ["offline", "closed", "long-break"] } },
  ].map(Object.freeze));

  // What this page cannot show. Always Not Tested, whatever the evidence says.
  const OUTSIDE = Object.freeze([
    { id: "PV-16 stage 6", why: "Automatic maintenance over several days of ordinary study needs the study screen." },
    { id: "PV-16 activation", why: "Needs final validation in Step 1.6.7 and the owner's approval. Nothing here unlocks anything." },
    { id: "PV-13 to PV-15 in the app", why: "The screens, their wording and the way back to a session are not built." },
    { id: "PV-13 on the laptop", why: "Offline study with a force-close is tested on the iPhone only, where evidence was lost before." },
    { id: "PV-03 capacity", why: "10 MB is loaded; the full 100 MB or 25,000 documents are not tried." },
    { id: "TD-10 many attempts", why: "At most three attempts for one document. More would flood the platform on purpose." },
    { id: "PV10-G1 to G6", why: "Need a second account, a full store or faults only the platform can cause." },
    { id: "Lost visibility", why: "That a confirmed write is always visible can be observed, not proven. One counter-example is a Fail." },
  ]);

  const CONDITION = "condition";
  function attempt(test, records, n, broken) {
    const mine = records.filter((one) => one.test === test.id && one.attempt === n);
    const checks = mine.filter((one) => one.type === "check");
    const failed = checks.filter((one) => one.state === "no" && one.sort !== CONDITION);
    if (failed.length) return { result: "Fail", why: failed.map((one) => `${one.device}: ${one.key}${one.detail ? ` (${one.detail})` : ""}`).join("; ") };
    if (!mine.length) return { result: "Not Tested", why: "not run" };
    const unmet = checks.filter((one) => one.state === "no");
    if (unmet.length) return { result: "Not Tested", why: `the condition did not occur: ${unmet.map((one) => `${one.device}: ${one.key}${one.detail ? ` (${one.detail})` : ""}`).join("; ")}` };
    const lost = broken.filter((gap) => mine.some((one) => `${one.device}-${one.load}` === gap.load));
    if (lost.length) return { result: "Not Tested", why: `evidence is missing: ${lost.map((gap) => `${gap.load} no. ${gap.number}`).join(", ")}` };
    const open = [];
    for (const device of ["laptop", "iphone"]) {
      for (const [keys, sort] of [[test.needs[device] || [], "need"], [test.if?.[device] || [], CONDITION]]) {
        for (const key of keys) if (!checks.some((one) => one.device === device && one.key === key && one.state === "yes" && one.sort === sort)) open.push(`${device}: ${key}`);
      }
    }
    const stopped = mine.filter((one) => one.type === "stopped").map((one) => `${one.device}: ${one.why}`);
    if (open.length) return { result: "Not Tested", why: [...stopped, `not shown: ${open.join(", ")}`].join("; ") };
    return { result: "Pass", why: "" };
  }

  // Results of one run. Evidence of another build, or of another kind, is never mixed in.
  function judge(records, { build, kind }) {
    const own = records.filter((one) => one.build === build && one.kind === kind);
    const broken = gaps(own);
    return TESTS.map((test) => {
      const numbers = [...new Set(own.filter((one) => one.test === test.id).map((one) => one.attempt))].sort((a, b) => a - b);
      const attempts = (numbers.length ? numbers : [1]).map((n) => ({ attempt: n, ...attempt(test, own, n, broken) }));
      // A repeat never hides an earlier failure.
      const { result, why, attempt: decided } = attempts.find((one) => one.result === "Fail") || attempts.at(-1);
      return { id: test.id, title: test.title, covers: test.covers, result, why, decided, attempts, kind };
    });
  }
  const label = ({ result, kind }) => (kind === "platform" ? result : `${result} (simulated)`);

  const api = { TESTS, OUTSIDE, judge, label };
  if (node) module.exports = api;
  else (root.MH = root.MH || {}).judge = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
