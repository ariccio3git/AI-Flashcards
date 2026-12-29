// TEST BUILD ONLY (build.js --stage6). One text with everything a run showed, made from its
// stored evidence alone, so either device can make it at any time.
(function (root) {
  "use strict";

  const time = (iso) => (iso ? `${iso.slice(0, 19).replace("T", " ")}Z` : "?");
  const seconds = (from, to) => (from && to ? `${Math.round((new Date(to) - new Date(from)) / 1000)} s` : "?");

  // The steps in which each device saves work. Only there can the save status be watched
  // while something is being saved.
  const SAVES = {
    first: ["prepare", "interrupt-first", "overlap", "study-a", "study-b"],
    second: ["overlap", "study-a", "study-b", "interrupt-second"],
  };
  // How often it must have been seen in each of them. A save takes about half a second and
  // the page looks four times a second, so a step with its 12 or more saves gives far more.
  const LOOKS = 5;
  const COUNTS = ["looks", "shown", "pending", "saving", "saves", "saved", "wrong"];

  // Comparisons that did not hold, in words: one that failed on a device, or two devices
  // that saw something else at the same moment. Read from the comparisons themselves, so it
  // doesn't matter whether the run was also marked as stopped.
  function failures(evidence) {
    const checks = Object.entries(evidence).filter(([id]) => id.startsWith("check-")).map(([, one]) => one);
    const labels = new Map();
    const found = [];
    for (const one of checks) {
      if (one.ok !== true) found.push(`${one.label}, ${one.device} device`);
      const other = labels.get(one.label);
      if (!other) labels.set(one.label, one);
      else if (Object.keys({ ...one.prints, ...other.prints }).some((name) => one.prints?.[name] !== other.prints?.[name])) found.push(`${one.label}, the devices differ`);
    }
    return found;
  }

  // What every page saw of the save status, closed pages too. Any note may carry the
  // figures of its page up to then; they only grow, so the highest are the last.
  function pagesOf(evidence) {
    const pages = new Map();
    for (const one of Object.values(evidence)) {
      if (!one?.status) continue;
      const { device, page, status } = one;
      const key = `${device} ${page}`;
      if (!(pages.get(key)?.status.looks > status.looks)) pages.set(key, { device, page, status });
    }
    return [...pages.values()];
  }
  function statusIn(evidence, device, step) {
    const sum = Object.fromEntries(COUNTS.map((name) => [name, 0]));
    for (const one of pagesOf(evidence)) if (one.device === device) for (const name of COUNTS) sum[name] += one.status.steps?.[step]?.[name] || 0;
    return sum;
  }
  // Why the save status of a step was not watched enough to judge it, or "".
  function tooLittle(evidence, device, step) {
    if (!SAVES[device].includes(step)) return "";
    const closed = step.startsWith("interrupt") && evidence[`reached~${device}`];
    if (closed && !evidence[`status-${closed.page}~${device}`]?.status) return "What the closed page showed about saving was not stored.";
    const { saving, saves, saved } = statusIn(evidence, device, step);
    return Math.min(saving, saves, saved) >= LOOKS ? ""
      : `The save status was seen too rarely to judge it: ${saving} times while saving, during ${saves} saves, and ${saved} times when all was saved. Each must be ${LOOKS} or more.`;
  }

  // Pass only if every step of both devices passed, with the save status watched enough. A
  // stop, a failed comparison or a false "saved" is a Fail, whatever else is recorded. A
  // run the tester ended, or anything left out, is Incomplete, never a Pass.
  function judge(evidence, steps) {
    const results = Object.entries(steps).flatMap(([device, names]) => names.map((name) => ({ device, name, one: evidence[`result-${name}~${device}`] })));
    if ((evidence.halt && evidence.halt.kind !== "abandoned") || failures(evidence).length || pagesOf(evidence).some(({ status }) => status.wrong > 0)
      || results.some(({ one }) => one?.outcome === "Fail" || one?.checks?.some((check) => !check.ok))) return "Fail";
    return !evidence.halt && results.every(({ device, name, one }) => one?.outcome === "Pass" && !tooLittle(evidence, device, name)) ? "Pass" : "Incomplete";
  }

  // evidence: { id: document }, as stored in the evidence area.
  function report({ run, evidence, steps, titles, build, at }) {
    const verdict = judge(evidence, steps);
    const docs = Object.entries(evidence).sort(([, a], [, b]) => (a.at < b.at ? -1 : 1));
    const out = [
      `# Stage 6 report: ${verdict}`, "",
      `Run ${run.n}, area private-test/${run.name}, made-up data only. Study dates count back from ${run.base}.`,
      `Build ${run.build}${run.build === build ? "" : ` (this report was made by build ${build})`}. Started ${time(run.at)}, report made ${time(at)}. Times are each device's own clock.`,
      "Switches: compaction and automatic, on only while a step needs them. Permanent deletion: no switch, locked.",
    ];
    if (evidence.halt) {
      out.push("", evidence.halt.kind === "abandoned" ? "## Ended early" : "## STOPPED: keep all data",
        `${time(evidence.halt.at)}, ${evidence.halt.device || "?"} device: ${evidence.halt.reason}`, ...(evidence.halt.differences || []).map((one) => `- ${one}`));
    }

    const failed = failures(evidence);
    if (failed.length) out.push("", "## FAILED COMPARISONS: keep all data", ...failed.map((one) => `- ${one}`));

    out.push("", "## Devices");
    for (const device of Object.keys(steps)) {
      const pages = docs.filter(([id, doc]) => id.startsWith("opened-") && doc.device === device).map(([, doc]) => doc);
      out.push(`- ${device}: ${pages[0]?.about || (pages.length ? "?" : "did not take part")}; opened ${pages.length} times${pages.length ? `: ${pages.map((doc) => `${time(doc.at)} (page ${doc.page})`).join(", ")}` : ""}`);
    }

    out.push("", "## Steps");
    for (const [device, names] of Object.entries(steps)) {
      for (const name of names) {
        const one = evidence[`result-${name}~${device}`];
        out.push(`- ${one?.outcome || "Not done"} | ${device} | ${titles[name]}${one ? ` | ${time(one.at)}` : ""}${one?.why ? ` | ${one.why}` : ""}`);
        for (const { name: what, ok, detail } of one?.checks || []) out.push(`  - ${ok ? "ok" : "FAILED"}: ${what}${detail ? ` (${detail})` : ""}`);
      }
    }

    out.push("", "## Automatic compactions", "device | step | planned | begun | took | checkpoints written | documents removed");
    for (const [, one] of docs.filter(([id]) => id.startsWith("result-"))) {
      for (const each of one.runs || []) out.push(`${one.device} | ${one.step} | ${time(each.planned)}, ${Math.round(each.waited / 1000)} s ahead | ${time(each.started)} | ${seconds(each.started, each.ended)} | ${each.checkpoints} | ${each.removed}`);
    }
    for (const [id, one] of docs.filter(([name]) => name.startsWith("reached~"))) {
      out.push(`${one.device} | force-close | begun ${time(one.started)}, stopped ${time(one.at)} after ${one.checkpoints.length} checkpoints and ${one.removed.length} removals | opened again ${time(evidence[`reopened~${id.split("~")[1]}`]?.at)}`);
    }

    out.push("", "## Comparisons", "Stored facts against untouched originals, against the same work done in memory, and against the open app.",
      "moment | device | result | documents (checkpoints) | originals | KB | sessions, answers, ratings, schedules | facts, decks, cards, schedules, mastery, history, analytics, sessions");
    for (const [, one] of docs.filter(([id]) => id.startsWith("check-"))) {
      const { facts, prints } = one;
      out.push(`${one.label} | ${one.device} | ${one.ok ? "equal" : "DIFFERENT"} | ${one.documents} (${one.checkpoints}) | ${one.originals}${one.late ? `, ${one.late} copied late` : ""} | ${Math.round(one.bytes / 1024)} | ${facts.sessions}, ${facts.answers}, ${facts.ratings}, ${facts.schedules} | ${["facts", "decks", "cards", "schedules", "mastery", "history", "analytics", "sessions"].map((name) => prints[name].slice(0, 6)).join(" ")}`);
    }

    out.push("", "## Save status, by page");
    for (const { device, page, status } of pagesOf(evidence)) {
      const closed = evidence[`reached~${device}`]?.page === page ? ", closed during compaction" : "";
      out.push(`- ${device} ${page}${closed}: ${status.looks} looks, status on screen in ${status.shown}, a save under way in ${status.pending}, called saved without a confirmation ${status.wrong} times${status.last ? ` (${JSON.stringify(status.last)})` : ""}; at the end: ${status.atEnd || "not shown"}`);
    }
    out.push("", "## Save status, by step that saves", `device | step | seen while saving | during so many saves | seen when all was saved | enough (${LOOKS} of each)`);
    for (const [device, names] of Object.entries(SAVES)) {
      for (const name of names) {
        const { saving, saves, saved } = statusIn(evidence, device, name);
        out.push(`${device} | ${name} | ${saving} | ${saves} | ${saved} | ${tooLittle(evidence, device, name) ? "NO" : "yes"}`);
      }
    }

    out.push("", "## Not shown by this run",
      "- How the app was closed: the report sees only that a new page was opened. Please add what you did.",
      "- What a page showed about saving after its last note, if it was closed at another moment than asked for.",
      "- Several days of use, offline work, a full or very large library, other accounts and devices, permanent deletion.",
      "- It is one trial, not a guarantee. It unlocks nothing and closes no validation item.");
    return { verdict, text: out.join("\n") };
  }

  const api = { report, judge, failures, statusIn, tooLittle, SAVES, LOOKS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Stage6 = root.Stage6 || {}).report = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
