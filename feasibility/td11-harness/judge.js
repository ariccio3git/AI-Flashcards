// What the records say: a result for each test, and which cause they point to. Works from
// the stored records alone. Test code, not part of the app.
//
//   Pass         all 5 answers were there in the end
//   Fail         at least one was lost, in any attempt
//   Not Tested   the test did not take place as described, always with the reason
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const ANSWERS = 5;
  const TESTS = Object.freeze([
    { id: "L1", title: "Reload, online", leave: "reload" },
    { id: "L2", title: "Force-close, online", leave: "close" },
    { id: "L3", title: "Offline, force-close, Restore declined", leave: "close", offline: true, restore: "decline" },
    { id: "L4", title: "Offline, force-close, Restore accepted", leave: "close", offline: true, restore: "accept" },
    { id: "L5", title: "Offline overnight, force-close, Restore accepted (H6)", leave: "close", offline: true, restore: "accept", hours: 8 },
  ].map(Object.freeze));

  // Every attempt at one place, from the steps it stored.
  function attempts(records) {
    const found = new Map();
    for (const one of records) {
      const [, id, n, step] = (one.type === "signal" && /^(L\d)-(\d+)-(\w+)$/.exec(one.name)) || [];
      if (!id) continue;
      const key = `${id}-${n}`;
      if (!found.has(key)) found.set(key, { id, n: Number(n), test: TESTS.find((test) => test.id === id) });
      Object.assign(found.get(key), { [step]: one.data, ...(step === "begun" ? { load: one.load, at: one.at } : {}) });
    }
    return [...found.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.n - b.n));
  }

  // Why an attempt does not count, or null.
  function unmet({ test, begun, armed, reopened, said, ended }) {
    if (!begun || !reopened || !said || !ended) return "not finished";
    if (!armed) return test.offline ? "no valid code from before the app was closed" : "left before the page had recorded the copies";
    if (said.left !== test.leave) return `left in another way (${said.left})`;
    if (test.restore === "decline" && said.restore === "accepted") return "Restore was accepted";
    // Overnight the question is what a user would get, so "not offered" counts there.
    if (test.restore === "accept" && said.restore === "declined") return "Restore was declined";
    if (test.id === "L4" && said.restore === "not offered") return "Restore was not offered";
    if (test.hours && !(reopened.hours >= test.hours)) return `only ${reopened.hours} hours`;
    return null;
  }

  // What became of the app's copies in the browser, the question of TD-11.
  function cause({ begun, armed, reopened, ended }) {
    if (armed.kept < ANSWERS && armed.confirmed) return "confirmed too early";
    if (armed.made < ANSWERS) return armed.refused ? "refused" : "not made";
    if (armed.kept < ANSWERS) return armed.removed ? "removed by the app" : "lost while open";
    if (reopened.storage !== "ok") return "out of reach";
    if (reopened.atLoad.length < ANSWERS) {
      if (reopened.marks.local) return "only the copies";
      if (reopened.origin !== begun.origin) return "new origin";
      return reopened.marks.indexedDb ? "only localStorage" : "all browser storage";
    }
    if (reopened.beforeApp.length < ANSWERS) return "lost after loading";
    if (ended.recovered.length < ANSWERS) return "not used by the app";
    return "kept";
  }
  const WORDS = {
    refused: "The browser refused to store the copies",
    "not made": "The app did not make every copy, and the browser reported no error",
    "confirmed too early": "The platform confirmed a save although the page was offline, so the app dropped its copy",
    "removed by the app": "The app removed copies of answers that were not confirmed",
    "lost while open": "Copies disappeared while the page was open",
    "out of reach": "Browser storage could not be read after reopening",
    "only the copies": "The copies were gone, but the page's own mark in the same storage was there",
    "new origin": "The page came back under another origin, which has its own, empty storage",
    "only localStorage": "localStorage was emptied, IndexedDB was kept",
    "all browser storage": "localStorage and IndexedDB were both emptied",
    "lost after loading": "The copies were there when the page loaded and gone before the app started",
    "not used by the app": "The copies were there, but the app did not bring every answer back",
    kept: "The copies were kept and used",
  };
  const STORAGE = ["new origin", "only localStorage", "all browser storage", "out of reach"];
  const APP = ["not made", "removed by the app", "only the copies", "not used by the app"];

  function judge(records) {
    const all = attempts(records).map((one) => {
      const why = unmet(one);
      if (why) return { ...one, result: "Not Tested", why };
      const { arrived, atLoad } = one.reopened;
      const { recovered } = one.ended;
      const byPlatform = recovered.filter((id) => arrived.includes(id));
      const byCopy = recovered.filter((id) => !arrived.includes(id) && atLoad.includes(id));
      return { ...one, cause: cause(one), byPlatform, byCopy, result: recovered.length === ANSWERS ? "Pass" : "Fail",
        why: `${recovered.length} of ${ANSWERS} came back: ${byPlatform.length} through the platform, ${byCopy.length} from the app's copy. Handed to the platform before closing: ${one.armed.handed}. ${WORDS[cause(one)]}.` };
    });
    const tests = TESTS.map(({ id, title }) => {
      const mine = all.filter((one) => one.id === id);
      const shown = mine.find((one) => one.result === "Fail") || mine.find((one) => one.result === "Pass") || mine.at(-1);
      return { id, title, attempts: mine, result: shown ? shown.result : "Not Tested", why: shown ? shown.why : "not run", cause: shown?.cause, byPlatform: shown?.byPlatform };
    });
    return { tests, finding: finding(Object.fromEntries(tests.map((one) => [one.id, one]))) };
  }

  // The narrowest statement the tests allow. It never closes TD-11.
  function finding({ L1, L2, L3, L4, L5 }) {
    const ran = [L1, L2, L3, L4, L5].filter((one) => one.cause);
    const of = (causes) => ran.filter((one) => causes.includes(one.cause));
    const names = (list) => list.map((one) => one.id).join(", ");
    const out = [];
    if (!ran.length) return ["No finding yet."];
    if (of(["refused"]).length) out.push(`Copies were never stored, because the browser refused (${names(of(["refused"]))}).`);
    for (const one of of([...APP, "confirmed too early", "lost while open", "lost after loading"])) out.push(`${one.id}: ${WORDS[one.cause]}. ${APP.includes(one.cause) ? "This points to the application code." : "Neither the closing nor Restore explains this."}`);
    const lost = of(STORAGE);
    if (lost.length) {
      const how = [...new Set(lost.map((one) => WORDS[one.cause]))].join("; ");
      if (lost.includes(L1)) out.push(`The copies were made, but do not even outlive a reload. ${how}.`);
      else if (lost.includes(L2)) out.push(`The copies were made and are lost by a force-close, without any offline work.${L1.cause === "kept" ? " A reload keeps them." : " A reload is not tested."} ${how}.`);
      else out.push(`The copies were made and lost in ${names(lost)}.${L2.cause === "kept" ? " A force-close online keeps them, so being offline, Restore or the length of the break matters." : " A force-close online is not tested, so the reason stays open."} ${how}.`);
    } else if (L2.cause === "kept" && L3.cause === "kept") out.push("TD-11 was not reproduced: the copies outlived a force-close, online and offline.");
    if (L3.cause && L4.cause) out.push(`Through the platform came ${L3.byPlatform.length} answers with Restore declined and ${L4.byPlatform.length} with Restore accepted.`);
    out.push("Single trials: they point to a cause and do not prove it. TD-11 stays open until the owner accepts a cause.");
    return out;
  }

  const api = { ANSWERS, TESTS, WORDS, attempts, judge };
  if (node) module.exports = api;
  else root.TD11.judge = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
