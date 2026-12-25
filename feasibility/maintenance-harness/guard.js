// Stands between the production code and the platform's database. Whatever the tests or
// the production code do, a request reaches the platform only if it is about one
// document or collection of the one test area this guard was made for.
// It is also where the tests hold a request back, hide an answer or count attempts, so
// that the production code above it runs unchanged. Test code, not part of the app.
(function (root) {
  "use strict";

  const node = typeof module !== "undefined" && module.exports;
  const AREA = /^mh-[1-9]-[a-z][0-9]-[1-9][0-9]?(-[li])?$/;
  const INSIDE = /^app\/(content|progress|control)(?:\/([A-Za-z0-9_~-]{1,200}))?$/;
  // For one page load, all tests together. A full run needs less than half.
  const LIMITS = Object.freeze({ writes: 4000, bytes: 40e6, deletes: 1000 });
  const newBudget = (limits = LIMITS) => ({ ...limits });

  // hooks.before(request): awaited before the request is sent.
  // hooks.after(request, answer): awaited after it succeeded and before the answer is passed on.
  // A request is { op: "get" | "list" | "set" | "delete", kind, id, data, attempt }.
  function createGuard({ claude, area, budget = newBudget(), hooks = {}, onRefuse = () => {} }) {
    if (!AREA.test(area)) throw new TypeError(`Not a test area of this harness: ${area}`);
    // sets: attempts by document. confirmed: only what the platform has answered.
    const stats = { sets: new Map(), confirmed: new Set(), deleted: [], underWay: 0, most: 0, refused: [] };

    // The outbox gives up on this code at once instead of repeating it.
    function refuse(why) {
      stats.refused.push(why);
      onRefuse(why);
      throw Object.assign(new Error(`Refused by the test guard: ${why}`), { code: "invalid_argument" });
    }
    function parse(uid, path, wantsId) {
      const base = `data/users/${uid}/private-test/${area}/`;
      const found = typeof path === "string" && path.startsWith(base) ? INSIDE.exec(path.slice(base.length)) : null;
      if (!found || !!found[2] !== wantsId) refuse("a path outside this test's area");
      return { kind: found[1], id: found[2] };
    }

    async function request(what, send) {
      if (hooks.before) await hooks.before(what);
      const answer = await send();
      if (hooks.after) await hooks.after(what, answer);
      return answer;
    }

    const guarded = (db, uid) => {
      const query = (inner, at) => ({
        where: (...a) => query(inner.where(...a), at),
        orderBy: (...a) => query(inner.orderBy(...a), at),
        limit: (n) => query(inner.limit(n), at),
        get: () => request({ op: "list", ...at }, () => inner.get()),
        onSnapshot: (...a) => inner.onSnapshot(...a),
      });
      return Object.freeze({
        collection: (path) => query(db.collection(path), parse(uid, path, false)),
        // No update, no lease: the production adapter uses neither.
        doc(path) {
          const at = parse(uid, path, true);
          const inner = db.doc(path);
          return Object.freeze({
            get: () => request({ op: "get", ...at }, () => inner.get()),
            async set(data) {
              const bytes = JSON.stringify(data).length;
              if (budget.writes < 1 || budget.bytes < bytes) refuse("more writes than a run needs");
              budget.writes -= 1;
              budget.bytes -= bytes;
              const key = `${at.kind}/${at.id}`;
              const attempt = (stats.sets.get(key) || 0) + 1;
              stats.sets.set(key, attempt);
              stats.underWay += 1;
              stats.most = Math.max(stats.most, stats.underWay);
              try {
                return await request({ op: "set", ...at, data, attempt }, async () => {
                  await inner.set(data);
                  stats.confirmed.add(key);
                });
              } finally {
                stats.underWay -= 1;
              }
            },
            async delete() {
              if (budget.deletes < 1) refuse("more removals than a run needs");
              budget.deletes -= 1;
              return request({ op: "delete", ...at }, async () => {
                await inner.delete();
                stats.deleted.push(`${at.kind}/${at.id}`);
              });
            },
          });
        },
      });
    };

    return {
      stats,
      claude: Object.freeze({
        async use(name) {
          if (name !== "db" && name !== "user") return null;
          const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
          const uid = db && user ? await user.id() : null;
          if (!uid) return null;
          return name === "user" ? Object.freeze({ id: async () => uid }) : guarded(db, uid);
        },
      }),
    };
  }

  const api = { createGuard, newBudget, AREA, LIMITS };
  if (node) module.exports = api;
  else (root.MH = root.MH || {}).guard = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
