// A SIMULATED AI for tests and local development. It writes no real flashcards: it
// answers our own requests with made-up cards of the right form, so that the screens can
// be tried without an account. It shows nothing about how a real AI behaves.
//
// A topic that contains one of these words plays that case: "simulate limit", "busy",
// "denied", "unavailable", "refused", "offline", "unreadable", "nothing", "short"
// (fewer cards than asked), "cut" (the reply breaks off).
(function (root) {
  "use strict";

  const CASES = { limit: "limit_reached", busy: "busy", denied: "not_allowed", unavailable: "unavailable", refused: "refused", offline: "failed" };
  const line = (prompt, start) => prompt.split("\n").find((one) => one.startsWith(start))?.slice(start.length) ?? null;
  const after = (prompt, heading) => { const lines = prompt.split("\n"); const i = lines.indexOf(heading); return i < 0 ? null : JSON.parse(lines[i + 1]); };

  function write(prompt) {
    const cards = after(prompt, "CARDS:");
    if (cards) {
      return { problems: cards.length > 2 ? [{ card: 3, kind: "options", reason: "Simulated finding: one wrong answer could also be right." }] : [] };
    }
    const material = after(prompt, "STUDY MATERIAL:");
    const topic = after(prompt, "TOPIC:") ?? "your material";
    const again = line(prompt, "The card now (quoted data): ");
    const taken = after(prompt, "These questions exist already (quoted data). Don't ask for the same facts again, not even in other words:") || [];
    const count = again ? 1 : Number(prompt.match(/^Write exactly (\d+)/)[1]);
    const facts = material === null ? [] : (material.match(/[^.!?\n]{25,240}[.!?]?/g) || [material.slice(0, 200)]).map((fact) => fact.trim());
    const from = taken.length + (again ? 1 : 0);
    const list = Array.from({ length: count }, (_, i) => {
      const n = from + i + 1;
      return {
        front: again ? `${JSON.parse(again).front.replace(/ \(rewritten\)$/, "")} (rewritten)` : `Simulated question ${n} about ${[...topic].slice(0, 80).join("")}?`,
        back: `Simulated answer ${n}`,
        wrong: ["A", "B", "C"].map((letter) => `Simulated wrong answer ${n}${letter}`),
        confidence: ["high", "high", "medium", "low"][i % 4],
        unclear: null,
        ...(material === null ? {} : { excerpt: facts[(n - 1) % facts.length] }),
      };
    });
    if (!again && list.length >= 5) { // things for the review to find
      list[1].unclear = "Simulated: two answers could fit.";
      list[4].front = `${list[0].front.slice(0, -1)} ?`;
      if (material !== null) list[3].excerpt = "This passage is not in your material.";
    }
    return { cards: list };
  }

  // delay: milliseconds until the reply is complete.
  function createSimulatedAi({ name = "Simulated AI", delay = 1500 } = {}) {
    const asked = [];
    return {
      name, asked,
      async ask(prompt, { signal, onText = () => {} } = {}) {
        asked.push(prompt);
        const fail = (code, text = "") => Object.assign(new Error(code), { code, text });
        const word = after(prompt, "TOPIC:")?.match(/simulate (\w+)/)?.[1];
        const reply = write(prompt);
        const text = JSON.stringify(reply);
        for (let step = 1; step <= 4; step++) {
          await new Promise((resolve) => { setTimeout(resolve, delay / 4); });
          if (signal?.aborted) throw fail("cancelled");
          if (CASES[word]) throw fail(CASES[word]);
          onText(text.slice(0, Math.ceil((text.length * step) / 4)));
        }
        if (word === "unreadable") throw fail("unreadable", "Sorry, here is some prose instead.");
        if (word === "cut") throw fail("unreadable", text.slice(0, Math.floor(text.length * 0.7)));
        if (word === "nothing") return { cards: [] };
        if (word === "short" && reply.cards.length > 3) reply.cards.length -= 2;
        return reply;
      },
    };
  }

  const api = { createSimulatedAi };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).simulatedAi = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
