// TEST BUILD ONLY (build.js --stage6). One text with everything a run showed, made from its
// stored evidence alone, so either device can make it at any time.
(function (root) {
  "use strict";

  const time = (iso) => (iso ? `${iso.slice(0, 19).replace("T", " ")}Z` : "?");
  const seconds = (from, to) => (from && to ? `${Math.round((new Date(to) - new Date(from)) / 1000)} s` : "?");

  // Pass only if every step of both devices passed. A stop is a Fail, unless the tester
  // ended the run. Anything left out is Incomplete, never a Pass.
  function judge(evidence, steps) {
    const results = Object.entries(steps).flatMap(([device, names]) => names.map((name) => evidence[`result-${name}~${device}`]?.outcome || "Not done"));
    if ((evidence.halt && evidence.halt.kind !== "abandoned") || results.includes("Fail")) return "Fail";
    return !evidence.halt && results.every((one) => one === "Pass") ? "Pass" : "Incomplete";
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
    const last = new Map();
    for (const [id, one] of docs) if (id.startsWith("result-") && one.status) last.set(`${one.device} ${one.page}`, one);
    for (const [key, { status }] of last) {
      out.push(`- ${key}: ${status.looks} looks, status on screen in ${status.shown}, a save under way in ${status.pending}, called saved without a confirmation ${status.wrong} times; at the end: ${status.atEnd || "not shown"}`);
    }

    out.push("", "## Not shown by this run",
      "- How the app was closed: the report sees only that a new page was opened. Please add what you did.",
      "- Several days of use, offline work, a full or very large library, other accounts and devices, permanent deletion.",
      "- It is one trial, not a guarantee. It unlocks nothing and closes no validation item.");
    return { verdict, text: out.join("\n") };
  }

  const api = { report, judge };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Stage6 = root.Stage6 || {}).report = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
