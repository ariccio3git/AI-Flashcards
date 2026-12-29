// A stand-in for the documented `db` and `user` capabilities (runtime contract
// 0.2.111), for the Artifact adapter. It shows how our code behaves if the platform
// does what its documentation says. It verifies nothing about the platform.
"use strict";

const freeze = (value) => {
  if (value && typeof value === "object") Object.values(value).forEach(freeze);
  return Object.freeze(value);
};
// As documented: by document id, or by a field, with documents that lack it last.
const byId = ([a], [b]) => (a < b ? -1 : 1);
const byKey = ([, a], [, b]) => (a === undefined || b === undefined ? (a === undefined) - (b === undefined) : a < b ? -1 : 1);
const fail = (code) => Object.assign(new Error(code), { code });

function createPlatform() {
  const docs = new Map(); // path -> JSON text
  const listeners = new Set();
  const calls = [];
  const put = (path, text) => {
    const type = docs.has(path) ? "modified" : "added";
    docs.set(path, text);
    for (const listener of [...listeners]) listener(type, path);
  };
  const drop = (path) => {
    if (!docs.has(path)) return;
    for (const listener of [...listeners]) listener("removed", path);
    docs.delete(path);
  };

  // One open page. before(call) may be async and may throw a platform error.
  // sample: a stand-in for asking Claude, or null where that is not possible.
  function page(uid, { before = () => {}, sample = null, downloads = null } = {}) {
    const mine = { cached: false, pending: new Set() };
    const snapshot = (path, extra = {}) => ({
      id: path.split("/").pop(),
      exists: docs.has(path),
      data: () => (docs.has(path) ? freeze(JSON.parse(docs.get(path))) : undefined),
      metadata: { fromCache: mine.cached, hasPendingWrites: mine.pending.has(path), ...extra },
    });
    const call = async (name, path, work) => {
      calls.push(`${name} ${path}`);
      await before({ name, path });
      return work();
    };
    const doc = (path) => {
      if (path.split("/").length % 2) throw new TypeError("odd number of segments");
      return {
        get: () => call("get", path, () => snapshot(path)),
        set: (data) => call("set", path, () => {
          const text = JSON.stringify(data);
          if (Buffer.byteLength(text) > 256 * 1024) throw fail("invalid_argument");
          put(path, text);
        }),
        delete: () => call("delete", path, () => drop(path)),
      };
    };
    const inside = (collection) => [...docs.keys()].filter((path) => path.slice(0, path.lastIndexOf("/")) === collection);
    const query = (collection, { after = null, limit = 1000, ordered = false } = {}) => ({
      where: (field, op, value) => {
        if (field !== "k" || op !== ">") throw new Error("not used by the adapter");
        return query(collection, { after: value, limit, ordered });
      },
      orderBy: () => query(collection, { after, limit, ordered: true }),
      limit: (n) => query(collection, { after, limit: n, ordered }),
      get: () => call("query", collection, () => {
        if (limit < 1 || limit > 1000) throw fail("invalid_argument");
        const found = inside(collection).map((path) => [path, JSON.parse(docs.get(path)).k])
          .filter(([, k]) => after === null || k > after)
          .sort(ordered ? byKey : byId)
          .slice(0, limit).map(([path]) => snapshot(path));
        return { docs: found, size: found.length, metadata: { fromCache: mine.cached, hasPendingWrites: false } };
      }),
      onSnapshot(next, error) {
        const send = (type, paths, extra) => next({
          docs: [], metadata: { fromCache: false, hasPendingWrites: false },
          docChanges: () => paths.map((path) => ({ type, doc: { ...snapshot(path, extra), data: ((d) => () => d)(snapshot(path).data()) } })),
        });
        send("added", inside(collection), { fromCache: true }); // a copy from an earlier visit
        send("modified", inside(collection)); // repeated by the definite answer
        const listener = (type, path) => { if (path.slice(0, path.lastIndexOf("/")) === collection) send(type, [path]); };
        listener.end = (code) => { listeners.delete(listener); error(fail(code)); };
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    });
    return {
      ...mine,
      state: mine,
      claude: {
        use: async (name) => {
          if (name === "sample") return sample;
          if (name === "downloads") return downloads;
          if (uid === null) return null;
          return { db: { doc, collection: (path) => ({ ...query(path), doc: (id) => doc(`${path}/${id}`) }) }, user: { id: async () => uid } }[name] ?? null;
        },
      },
    };
  }
  return { docs, calls, page, listeners, fail };
}

module.exports = { createPlatform };
