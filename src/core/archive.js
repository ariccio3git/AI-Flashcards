// Checkpoints: cutting merged facts into documents within the size limit, and a
// compact, exact encoding for study history. Rules: docs/storage.md "Compaction".
//
// The encoding loses nothing: unpack(pack(x)) equals x. Summing old answers up
// instead would not be exact, because a late answer can still change which one
// stands, and with it the schedule. Pure: nothing is read or written here.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("./documents.js") : root.Flashcards.documents;
  const { isObject, copy, canonical } = D;

  /* ---------- encoding ---------- */

  // A value becomes: a string -> its index in the table of strings; a number -> its
  // text; true, false, null -> themselves; a list -> [-1, ...items]; an object whose
  // set of keys recurs -> [shape, ...values]; another object -> [-2, key, value, ...];
  // an object that recurs whole -> [-3, index in the table of values].
  // Strings are sorted and each stores only what differs from the one before.
  function pack(value) {
    const strings = new Set();
    const shapes = new Map(); // keys -> times seen
    const values = new Map(); // canonical text -> times seen
    const keysOf = (object) => Object.keys(object).filter((key) => object[key] !== undefined).sort();
    const texts = new Map(); // object -> its canonical text

    (function count(item) {
      if (typeof item === "string") strings.add(item);
      else if (Array.isArray(item)) item.forEach(count);
      else if (isObject(item)) {
        const keys = keysOf(item);
        keys.forEach((key) => strings.add(key));
        const shape = JSON.stringify(keys);
        shapes.set(shape, (shapes.get(shape) || 0) + 1);
        // Only small flat objects, such as card states, recur whole.
        if (keys.length && keys.every((key) => typeof item[key] !== "object")) {
          const text = canonical(item);
          texts.set(item, text);
          values.set(text, (values.get(text) || 0) + 1);
        }
        keys.forEach((key) => count(item[key]));
      }
    })(value);

    const table = [...strings].sort();
    const at = new Map(table.map((text, i) => [text, i]));
    const shapeAt = new Map([...shapes].filter(([, times]) => times > 1).map(([shape], i) => [shape, i]));
    const valueAt = new Map([...values].filter(([, times]) => times > 1).map(([text], i) => [text, i]));

    function encode(item, whole = true) {
      if (typeof item === "string") return at.get(item);
      if (typeof item === "number") return JSON.stringify(item);
      if (Array.isArray(item)) return [-1, ...item.map((entry) => encode(entry))];
      if (!isObject(item)) return item;
      if (whole && valueAt.has(texts.get(item))) return [-3, valueAt.get(texts.get(item))];
      const keys = keysOf(item);
      const shape = shapeAt.get(JSON.stringify(keys));
      return shape === undefined
        ? [-2, ...keys.flatMap((key) => [at.get(key), encode(item[key])])]
        : [shape, ...keys.map((key) => encode(item[key]))];
    }

    let previous = "";
    const shortened = table.map((text) => {
      let shared = 0;
      while (shared < 35 && shared < previous.length && previous[shared] === text[shared]) shared += 1;
      previous = text;
      return shared.toString(36) + text.slice(shared);
    });
    return {
      strings: shortened,
      shapes: [...shapeAt.keys()].map((shape) => JSON.parse(shape).map((key) => at.get(key))),
      values: [...valueAt.keys()].map((text) => encode(JSON.parse(text), false)),
      data: encode(value),
    };
  }

  // The packed value. Throws if it is damaged.
  // budget: { left }, about how many more characters may come out, for a file of unknown
  // origin: a few hundred bytes can stand for gigabytes. It is used up while unpacking,
  // and may be shared by several calls. Beyond it, this throws with code "too_large".
  function unpack({ strings, shapes, values, data }, budget = { left: Infinity }) {
    const spend = (size) => {
      budget.left -= size + 8; // 8 for what surrounds a value, so that empty ones count too
      if (budget.left < 0) throw Object.assign(new Error("Too large once unpacked."), { code: "too_large" });
    };
    let previous = "";
    const table = strings.map((text) => {
      previous = previous.slice(0, parseInt(text[0], 36)) + text.slice(1);
      spend(previous.length);
      return previous;
    });
    const string = (index) => {
      if (typeof table[index] !== "string") throw new Error("Damaged checkpoint.");
      spend(table[index].length);
      return table[index];
    };
    function decode(item) {
      if (typeof item === "number") return string(item);
      spend(typeof item === "string" ? item.length : 0);
      if (typeof item === "string") return JSON.parse(item);
      if (!Array.isArray(item)) return item;
      const [tag, ...rest] = item;
      if (tag === -1) return rest.map((entry) => decode(entry));
      if (tag === -3) return decode(values[rest[0]]);
      const out = Object.create(null);
      if (tag === -2) {
        for (let i = 0; i < rest.length; i += 2) out[string(rest[i])] = decode(rest[i + 1]);
        return out;
      }
      if (shapes[tag].length !== rest.length) throw new Error("Damaged checkpoint.");
      shapes[tag].forEach((key, i) => { out[string(key)] = decode(rest[i]); });
      return out;
    }
    return decode(data);
  }

  // A stored document with any encoded facts written out. A damaged one is returned
  // without them and without its header, so that it is reported as damaged.
  function open(doc) {
    if (!isObject(doc) || doc.packed === undefined) return doc;
    const { packed, ...header } = doc;
    try {
      return { ...header, ...unpack(packed) };
    } catch {
      return { schemaVersion: header.schemaVersion };
    }
  }

  /* ---------- cutting facts into documents ---------- */

  // The smallest parts that make sense on their own. Merged, they are `facts` again.
  // The first holds what belongs to the whole deck.
  function pieces(kind, facts) {
    const { cards = copy({}), sessions = copy({}), ...rest } = facts;
    const out = [];
    if (kind !== "progress") {
      for (const [id, card] of Object.entries(cards)) out.push({ cards: { [id]: card } });
      return [rest, ...out].map(copy);
    }
    const bySession = new Map(); // session -> card -> records
    const loose = [];
    for (const [cardId, records] of Object.entries(cards)) {
      if (!Object.keys(records).length) loose.push({ cards: { [cardId]: {} } });
      for (const [id, record] of Object.entries(records)) {
        const piece = { cards: { [cardId]: { [id]: record } } };
        if (!record || !record.session || !sessions[record.session]) loose.push(piece);
        else {
          const of = bySession.get(record.session) || bySession.set(record.session, new Map()).get(record.session);
          of.set(cardId, [...(of.get(cardId) || []), piece]);
        }
      }
    }
    for (const [id, session] of Object.entries(sessions)) {
      const { answers, ratings, ...head } = session;
      if (answers) head.answers = {};
      if (ratings) head.ratings = {};
      out.push({ sessions: { [id]: head } });
      const records = bySession.get(id) || new Map();
      for (const cardId of new Set([...Object.keys(answers || {}), ...Object.keys(ratings || {}), ...records.keys()])) {
        const piece = copy({ sessions: { [id]: {} } });
        if (answers && cardId in answers) piece.sessions[id].answers = copy({ [cardId]: answers[cardId] });
        if (ratings && cardId in ratings) piece.sessions[id].ratings = copy({ [cardId]: ratings[cardId] });
        for (const record of records.get(cardId) || []) D.absorb(piece, record);
        out.push(piece);
      }
    }
    return [rest, ...out, ...loose].map(copy);
  }

  // Facts cut into as few bodies as needed, each no larger than `limit` once
  // `dress` has turned it into a document. Null if one part alone is too large.
  function split(kind, facts, dress, limit = D.LIMITS.documentBytes) {
    const fits = (body) => D.byteSize(dress(body)) <= limit;
    if (fits(facts)) return [facts];
    const join = (parts) => parts.reduce((all, part) => D.absorb(all, part), copy({}));
    const cut = (parts) => {
      const body = join(parts);
      if (fits(body)) return [body];
      if (parts.length < 2) return null;
      const middle = parts.length >> 1;
      const left = cut(parts.slice(0, middle));
      const right = left && cut(parts.slice(middle));
      return right && [...left, ...right];
    };
    return cut(pieces(kind, facts));
  }

  const api = { pack, unpack, open, pieces, split };
  if (node) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).archive = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
