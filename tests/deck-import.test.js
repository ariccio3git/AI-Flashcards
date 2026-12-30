// Import of decks by the workspace (DCK-04, step 2): what is added, updated and refused.
// IE-02, IE-03, IE-05, IE-06, IE-09, IE-12 of docs/import-export.md. Interruptions and other
// devices: deck-import-safety.test.js. Made-up content; devices and storage are simulated.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../src/core/documents.js");
const I = require("../src/core/import-area.js");
const T = require("../src/core/transfer.js");
const { createArtifactAdapter, MAINTENANCE_APPROVAL } = require("../src/storage/artifact-adapter.js");
const { createWorkspace } = require("../src/storage/workspace.js");
const { createPlatform } = require("./support/platform.js");
const { card, deck, world, pair, confirmed, fresh, sync, totals, cardOf, neverOverwritten } = require("./support/world.js");
const { randomHistory, seeded } = require("./support/history.js");
const { library } = require("./support/library.js");
const { EXPORT, OLDER, changed, part } = require("./support/transfer.js");
const { AREA, plain, shown, exported, planned, offered, add, added, rest, parts, records, writesTo, deletes, study } = require("./support/imports.js");

test.afterEach(neverOverwritten);

const permutations = (list) => (list.length < 2 ? [list] : list.flatMap((one, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((others) => [one, ...others])));
const EAGER = { maintenance: { compaction: true }, capacity: { warn: 0 } };

/* ---------- facts are added once (IE-02, IE-03) ---------- */

test("IE-02 exports of one deck, in any order and repeated, with study in between, end like the source", async () => {
  const source = await pair();
  const files = [await exported(source.a.ws)];
  await study(source.a, "d1", "s1", { c1: "good", c2: "again" });
  files.push(await exported(source.a.ws));
  await confirmed(source.a.ws.editCard("d1", "c3", { back: "Rome" }, "cosmetic"));
  await confirmed(source.a.ws.deleteCard("d1", "c2"));
  source.a.clock.date = "2027-03-08";
  await study(source.a, "d1", "s2", { c1: "easy", c3: "hard" });
  files.push(await exported(source.a.ws));
  const expected = shown(source.a.ws);
  for (const order of permutations([0, 1, 2])) {
    const env = world(500);
    const { ws } = await env.device();
    for (const i of [...order, order[0], order[1]]) await added(ws, files[i]);
    assert.deepEqual(shown(ws), expected, `${order}`);
    assert.deepEqual(shown(await fresh(env)), expected, `${order}, read again`);
    assert.deepEqual(deletes(env.server), []);
  }
});

test("IE-02 IE-03 study on both sides of an export, also in one session, is added once; both sides end the same", async () => {
  const here = await pair();
  await study(here.a, "d1", "s1", { c1: "good" });
  const there = world(500);
  const b = await there.device();
  await added(b.ws, await exported(here.a.ws));
  // The same open session goes on in both workspaces; c2 is answered twice.
  for (const [ws, ratings] of [[here.a.ws, { c2: "easy" }], [b.ws, { c2: "again", c3: "good" }]]) {
    for (const [cardId, rating] of Object.entries(ratings)) await confirmed(ws.recordAssessment("s1", cardId, { rating }));
  }
  await confirmed(b.ws.completeSession("s1"));
  await study(b, "d1", "s9", { c1: "hard" });
  const back = await exported(b.ws);
  const plan = await planned(here.a.ws, back);
  assert.deepEqual([plan.decks[0].here, plan.decks[0].sessions, plan.decks[0].answers], ["present", 1, 2]);
  await added(here.a.ws, back);
  assert.deepEqual(plain(totals(here.a.ws)), { sessions: 2, answered: 4, correct: 3 });
  await added(b.ws, await exported(here.a.ws));
  assert.deepEqual(shown(b.ws), shown(here.a.ws));
  for (const ws of [here.a.ws, b.ws]) assert.equal(await add(ws, back), null, "nothing new any more");
});

test("IE-02 random histories of three devices: what one file misses, another adds, and the result is the history itself", async () => {
  let done = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const env = await randomHistory(seed);
    const whole = await fresh(env);
    const last = await whole.exportDecks();
    if (!last.ok) { assert.equal(last.leftOut?.[0].reason, "undecided", `seed ${seed}`); continue; }
    // An earlier state: only the first documents had been stored.
    const random = seeded(seed * 17);
    const order = env.server.writes.map(({ path }) => path);
    const half = world(700);
    order.slice(0, Math.floor(order.length * (0.4 + random() / 2))).forEach((path) => half.server.seed(path, env.server.peek(path)));
    const { ws } = await half.device();
    if (!ws.get("d1") || ws.list()[0].status !== "ready") continue;
    const result = await add(ws, last.text);
    if (result) assert.equal(result.ok, true, `seed ${seed}: ${JSON.stringify(result)}`);
    const [mine, theirs] = [ws, whole].map((one) => ({ cards: plain(one.get("d1").cards), history: plain(one.history("d1")) }));
    assert.deepEqual(mine, theirs, `seed ${seed}`);
    done += result ? 1 : 0;
  }
  assert.ok(done >= 15, `${done} histories`);
});

test("IE-02 the same file writes nothing the second time, on any device, and the same facts have the same paths from any file", async () => {
  const source = await fresh(await library());
  const text = await exported(source);
  const env = world(900);
  const a = await env.device();
  await added(a.ws, text);
  const stored = env.server.paths();
  assert.equal(records(env.server).length, 1);
  assert.ok(D.byteSize(env.server.peek(records(env.server)[0])) < 900);
  for (const device of [a, await env.device()]) {
    const plan = await planned(device.ws, text);
    assert.deepEqual(plan.decks.map((d) => [d.refusal, d.news]), plan.decks.map(() => ["nothing_new", false]));
    const again = await device.ws.importDecks(plan, { decks: [plan.decks[0].deckId] });
    assert.equal(again.code, "nothing_new");
  }
  assert.deepEqual(env.server.paths(), stored);
  // Another export of the same state, made on a device that read the facts in another order.
  const other = world(950);
  await added((await other.device()).ws, await exported(await fresh({ device: env.device }), { deckIds: ["tides", "harbour", "bells", "ropes"] }));
  assert.deepEqual(parts(other.server), parts(env.server));
  for (const path of parts(env.server)) {
    const { k, ...doc } = env.server.peek(path);
    assert.match(path, /^app\/import\/[a-z]+~[0-9a-f]{32}-\d+$/);
    assert.equal(k, `000001~${path.split("~")[1]}`);
    assert.ok(D.byteSize({ ...doc, k }) <= D.LIMITS.documentBytes);
  }
  assert.match(env.server.peek(records(env.server)[0]).k, /^000000~/, "before every part");
});

/* ---------- updating only on request (IE-05) ---------- */

test("IE-05 a plan changes nothing; only chosen decks are added; a deck that is here is told apart", async () => {
  const text = await exported(await fresh(await library()));
  const env = world(900);
  const a = await env.device();
  await confirmed(a.ws.createDeck(deck({ deckId: "mine", name: "Harbour lights" })));
  const before = env.server.paths();
  const plan = await planned(a.ws, text);
  assert.deepEqual(env.server.paths(), before);
  assert.deepEqual(plan.decks.map((d) => [d.deckId, d.here, d.deleted, d.nameInUse, d.refusal]),
    [["bells", "absent", false, false, null], ["harbour", "absent", false, true, null], ["ropes", "absent", true, false, null], ["tides", "absent", false, false, null]]);
  assert.deepEqual([plan.source, plan.complete, plan.counts.answers], ["export", true, 12]);
  await added(a.ws, text, { decks: ["harbour"] });
  assert.deepEqual(a.ws.list().map((d) => d.deckId).sort(), ["harbour", "mine"]);
  assert.equal(a.ws.list().filter((d) => d.name === "Harbour lights").length, 2, "both stay as they are");
  assert.equal((await planned(a.ws, text)).decks[1].here, "present");

  for (const options of [undefined, {}, { decks: [] }, { decks: "tides" }, { decks: ["tides", "tides"] }, { decks: ["mine"] }]) assert.equal((await a.ws.importDecks(plan, options)).code, "invalid");
  for (const fake of [null, {}, plain(plan)]) assert.equal((await a.ws.importDecks(fake, { decks: ["tides"] })).code, "invalid", "only a plan made here");
});

test("IE-05 an older file undoes nothing; edits on both sides become a conflict; a card deleted there is deleted by the update", async () => {
  const source = await pair();
  const old = await exported(source.a.ws);
  const env = world(500);
  const { ws } = await env.device();
  await added(ws, old);
  await confirmed(ws.editCard("d1", "c1", { front: "Mine?" }, "cosmetic"));
  await confirmed(ws.renameDeck("d1", "My name"));
  const mine = shown(ws);
  assert.equal(await add(ws, old), null);
  assert.deepEqual(shown(ws), mine);

  await confirmed(source.a.ws.editCard("d1", "c1", { front: "Theirs?" }, "cosmetic"));
  await confirmed(source.a.ws.deleteCard("d1", "c2"));
  await confirmed(source.a.ws.addCard("d1", card("c4")));
  const text = await exported(source.a.ws);
  const plan = await planned(ws, text);
  assert.deepEqual(plain(plan.decks[0].cards), { added: 1, changed: 0, removed: 1, conflicts: 1 });
  assert.deepEqual(shown(ws), mine, "only planned");
  await added(ws, text);
  assert.deepEqual(cardOf(ws).conflict.choices.map((choice) => choice.front).sort(), ["Mine?", "Theirs?"]);
  assert.deepEqual(ws.get("d1").cards.map((c) => c.id), ["c1", "c3", "c4"]);
  assert.equal(ws.get("d1").name, "My name");
  await confirmed(ws.resolveCard("d1", "c1", cardOf(ws).conflict.choices[0].id));
  assert.equal(cardOf(await fresh(env)).conflict, null);
});

test("IE-05 no import deletes or restores a deck that is here, and a deleted one has to be restored first", async () => {
  const source = await pair();
  const alive = await exported(source.a.ws);
  await study(source.a, "d1", "s1", { c1: "good" });
  await confirmed(source.a.ws.deleteDeck("d1"));
  const deleted = await exported(source.a.ws);
  await confirmed(await source.a.ws.keepDeck("d1"));
  await study(source.a, "d1", "s2", { c2: "good" });
  const restored = await exported(source.a.ws);

  const env = world(500);
  const { ws } = await env.device();
  await added(ws, alive);
  const plan = await planned(ws, deleted);
  assert.deepEqual([plan.decks[0].here, plan.decks[0].deleted, plan.decks[0].answers], ["present", true, 1]);
  await added(ws, deleted);
  assert.deepEqual([ws.list()[0].status, totals(ws).answered], ["ready", 1], "its study came, its deletion did not");
  assert.ok(parts(env.server).every((path) => env.server.peek(path).kind !== "control"));

  await confirmed(ws.deleteDeck("d1"));
  const refused = await planned(ws, restored);
  assert.deepEqual([refused.decks[0].here, refused.decks[0].refusal], ["deleted", "deleted_here"]);
  assert.equal((await ws.importDecks(refused, { decks: ["d1"] })).code, "deleted_here");
  assert.equal(ws.list()[0].status, "deleted");
  await confirmed(await ws.keepDeck("d1"));
  await added(ws, restored);
  assert.deepEqual([ws.list()[0].status, totals(ws).answered], ["ready", 2]);
});

test("IE-05 a deck that arrives as deleted is hidden, can be restored on any device, and then studied and deleted again", async () => {
  const source = await pair();
  await study(source.a, "d1", "s1", { c1: "good" });
  await confirmed(source.a.ws.deleteDeck("d1"));
  const text = await exported(source.a.ws);
  const env = world(500);
  const a = await env.device();
  await added(a.ws, text);
  assert.equal(a.ws.list()[0].status, "deleted");
  const b = await env.device();
  assert.equal((await b.ws.keepDeck("d1")).ok, true);
  await sync(a);
  for (const ws of [a.ws, b.ws, await fresh(env)]) assert.deepEqual([ws.list()[0].status, ws.get("d1").cards.length, totals(ws).answered], ["ready", 3, 1]);
  await study(a, "d1", "s2", { c2: "good" });
  await confirmed(a.ws.deleteDeck("d1"));
  assert.equal((await fresh(env)).list()[0].status, "deleted");
});

/* ---------- other files (IE-06, older copies) ---------- */

test("IE-06 damaged, edited, other and newer files are refused with the reason, before anything is written", async () => {
  const env = world(900);
  const { ws } = await env.device();
  const newer = changed((file) => { file.formatVersion = 2; });
  for (const [text, code] of [["{", "unreadable"], ["{}", "unsupported"], [EXPORT.replace("Mira", "Mara"), "damaged"], [JSON.stringify(newer), "newer_version"],
    [JSON.stringify(ws.exportUnsaved()), "unsaved_work"], [JSON.stringify(changed((file) => { part(file, "tides", "content").cards.t1.text.gone = { x: 2 }; })), "invalid"],
    // The answers stay, their card is gone: refused for good (owner, 2026-12-30).
    [JSON.stringify(changed((file) => { delete part(file, "tides", "content").cards.t1; })), "incomplete"]]) {
    const result = await ws.planImport(text);
    assert.deepEqual([result.ok, result.code, result.problems.length > 0], [false, code, true]);
  }
  assert.deepEqual(env.server.writes, []);
});

test("IE-06 a file with other values for facts that are here can't update the deck", async () => {
  const env = world(900);
  const { ws } = await env.device();
  await added(ws, EXPORT);
  const text = JSON.stringify(changed((file) => { Object.values(part(file, "tides", "content").cards.t1.text.set)[0].back = "Altered"; }));
  const plan = await planned(ws, text);
  const tides = plan.decks.find((d) => d.deckId === "tides");
  assert.deepEqual([tides.altered, tides.refusal], [true, "altered"]);
  const before = env.server.paths();
  assert.equal((await ws.importDecks(plan, { decks: ["tides"] })).code, "altered");
  assert.deepEqual(env.server.paths(), before);
});

test("DCK-04 the documents of an older copy are added the same way, only after the user compared them, and are labelled", async () => {
  const env = world(900);
  const { ws } = await env.device();
  const plan = await planned(ws, OLDER);
  assert.deepEqual([plan.source, plan.exportedAt], ["older_copy", null]);
  assert.equal((await ws.importDecks(plan, { decks: offered(plan) })).code, "not_compared");
  assert.deepEqual(env.server.writes, []);
  assert.equal((await ws.importDecks(plan, { decks: offered(plan), compared: true })).ok, true);
  assert.deepEqual(plain(ws.get("tides").imports), [{ imported: "2027-03-05", exported: null, source: "older_copy" }]);
  assert.deepEqual(shown(ws), shown(await fresh(await library())));
  assert.equal(await add(ws, EXPORT), null, "an export of the same decks holds nothing new");
});

/* ---------- limits (IE-09) ---------- */

test("IE-09 an import that would pass a limit is refused before the first write, at exactly that limit", async () => {
  const text = await exported(await fresh(await library()));
  const trial = world(900);
  await added((await trial.device()).ws, text);
  const area = trial.server.paths();
  const size = (paths) => paths.reduce((sum, path) => sum + D.byteSize(trial.server.peek(path)), 0);
  const [all, own] = [{ bytes: size(area), documents: area.length }, { bytes: size(parts(trial.server)), documents: parts(trial.server).length }];
  for (const [option, value, code] of [
    ["importLimits", { unfinishedBytes: own.bytes }, "limit_unfinished_imports"], ["importLimits", { unfinishedDocuments: own.documents }, "limit_unfinished_imports"],
    ["importLimits", { areaBytes: all.bytes }, "limit_imports"], ["importLimits", { areaDocuments: all.documents }, "limit_imports"],
  ]) {
    const [key, limit] = Object.entries(value)[0];
    for (const [less, expected] of [[1, code], [0, undefined]]) {
      const env = world(900);
      const { ws } = await env.device({ [option]: { [key]: limit - less } });
      const result = await add(ws, text);
      assert.equal(result.code, expected, `${key} - ${less}`);
      assert.equal(env.server.writes.length, less ? 0 : all.documents);
    }
  }
  // The workspace itself: below 80% after the import, or not at all.
  for (const [capacity, fits] of [
    [{ documents: Math.floor(all.documents / 0.8) + 1 }, true], [{ documents: Math.floor(all.documents / 0.8) }, false],
    [{ bytes: Math.floor(all.bytes / 0.8) + 1 }, true], [{ bytes: Math.floor(all.bytes / 0.8) }, false],
  ]) {
    const env = world(900);
    const { ws } = await env.device({ capacity });
    const result = await add(ws, text);
    assert.equal(result.code, fits ? undefined : "storage_restricted");
    if (!fits) assert.deepEqual(env.server.writes, []);
  }
});

test("IE-09 what other imports left unfinished counts; finishing one with its file always works and makes room", async () => {
  const files = [];
  for (const deckId of ["one", "two"]) {
    const { ws } = await world(800).device();
    await confirmed(ws.createDeck(deck({ deckId, name: deckId })));
    files.push(await exported(ws));
  }
  const trial = world(900);
  await added((await trial.device()).ws, files[0]);
  const bytes = parts(trial.server).reduce((sum, path) => sum + D.byteSize(trial.server.peek(path)), 0);
  for (const importLimits of [{ unfinishedDocuments: 3 }, { unfinishedBytes: Math.round(bytes * 1.5) }]) await unfinished(files, importLimits);
});
async function unfinished(files, importLimits) {
  const env = world(900);
  const { ws } = await env.device({ importLimits });
  env.server.fail({ op: "set", path: `${AREA}~`, times: 1 });
  assert.equal((await add(ws, files[0])).code, "interrupted");
  assert.deepEqual(plain(ws.status().imports), { running: null, unfinished: { decks: ["one"], documents: 2, bytes: ws.status().usage.bytes } });
  const writes = env.server.writes.length;
  assert.equal((await add(ws, files[1])).code, "limit_unfinished_imports");
  assert.equal(env.server.writes.length, writes);
  await added(ws, files[0]);
  assert.equal(env.server.writes.length, writes + 1, "only the record was missing");
  assert.equal(ws.status().imports.unfinished.documents, 0);
  await added(ws, files[1]);
  assert.deepEqual(ws.list().map((d) => d.deckId).sort(), ["one", "two"]);
  assert.equal(ws.status().usage.documents, env.server.paths().length, "the area counts in the estimate");
}

test("IE-09 the limits of decks and of their number hold for an import", async () => {
  const source = await pair();
  await confirmed(source.a.ws.createDeck(deck({ deckId: "gone", name: "Gone" })));
  await confirmed(source.a.ws.deleteDeck("gone"));
  const text = await exported(source.a.ws);
  const env = world(500);
  const { ws } = await env.device();
  for (let i = 0; i < D.LIMITS.decks; i++) ws.createDeck({ deckId: `x${i}`, name: `Deck ${i}`, cards: [] });
  await ws.flush();
  const plan = await planned(ws, text);
  assert.equal((await ws.importDecks(plan, { decks: ["d1"] })).code, "limit_decks");
  assert.equal((await ws.importDecks(plan, { decks: ["gone"] })).ok, true, "a deleted deck does not count");

  // Together the two versions of one deck would hold too many cards.
  const other = world(600);
  const b = await other.device();
  await added(b.ws, text, { decks: ["d1"] });
  const many = (prefix, count) => Array.from({ length: count }, (_, i) => card(`${prefix}${i}`));
  await confirmed(b.ws.addCards("d1", many("b", 100)));
  await confirmed(source.a.ws.addCards("d1", many("a", 98)));
  const full = await planned(b.ws, await exported(source.a.ws));
  assert.equal(full.decks[0].refusal, "limit_cards");
  assert.equal((await b.ws.importDecks(full, { decks: ["d1"] })).code, "limit_cards");
});

test("DCK-04 much history is stored in parts within the document limit, and the open session goes on", async () => {
  const source = world(300);
  const a = await source.device();
  await confirmed(a.ws.createDeck(deck({ cards: Array.from({ length: 50 }, (_, i) => card(`c${i}`)) })));
  for (let n = 0; n < 45; n++) {
    a.clock.date = `2027-0${1 + (n % 9)}-1${n % 10}`;
    a.ws.startSession("d1", { id: `s${n}`, mode: "choice", endCurrent: true });
    for (let i = 0; i < 50; i++) a.ws.recordAssessment(`s${n}`, `c${i}`, { selected: (i + n) % 4 });
  }
  await a.ws.flush();
  const text = await exported(a.ws);
  const env = world(900);
  const { ws } = await env.device();
  await added(ws, text);
  assert.ok(parts(env.server).length >= 3, `${parts(env.server).length} parts`);
  for (const path of env.server.paths()) assert.ok(D.byteSize(env.server.peek(path)) <= D.LIMITS.documentBytes);
  assert.deepEqual(shown(await fresh(env)), shown(a.ws));
  await confirmed(ws.completeSession("s44"));
  // The same facts in another order are cut into the same parts.
  const turned = (value) => (D.isObject(value) ? Object.fromEntries(Object.entries(value).reverse().map(([key, inner]) => [key, turned(inner)])) : value);
  const [one] = T.readFile(text).decks;
  const ids = (from) => I.partsOf(from, { withControl: true }).map(({ id }) => `${AREA}${id}`).sort();
  assert.deepEqual([ids(one), ids({ content: turned(one.content), progress: turned(one.progress), control: one.control })], [parts(env.server), parts(env.server)]);
});

/* ---------- platforms, switches and locks ---------- */

test("DCK-04 the Claude adapter in simulation: export, import in pages of three, and another open page sees it whole", async () => {
  const platform = createPlatform();
  const open = async (user) => {
    const ws = createWorkspace({ adapter: await createArtifactAdapter({ claude: platform.page(user).claude, pageSize: 3 }), today: () => "2027-03-05", appVersion: "1.0.0", delay: () => {} });
    await ws.load();
    return ws;
  };
  const text = await exported(await fresh(await library()));
  const [a, b] = [await open("u1"), await open("u1")];
  const seen = new Set();
  b.subscribe(() => seen.add(b.list().length));
  const stop = b.watch();
  await added(a, text);
  await rest(60);
  stop();
  assert.deepEqual([...seen].filter((count) => count !== 0), [4], "never a part of it");
  for (const ws of [b, await open("u1")]) assert.deepEqual(shown(ws), shown(a));
  assert.deepEqual((await open("u2")).list(), [], "only this user's");
  assert.equal(await exported(await open("u1")).then((again) => T.readFile(again).counts.answers), 12);
});

test("DCK-04 with new imports switched off, as in a rollback build, earlier ones are read, exported and studied", async () => {
  const text = await exported(await fresh(await library()));
  const env = world(900);
  const a = await env.device();
  await added(a.ws, text);
  const { ws } = await env.device({ imports: false });
  assert.deepEqual(shown(ws), shown(a.ws));
  assert.deepEqual([ws.status().canImport, a.ws.status().canImport], [false, true]);
  assert.equal((await ws.planImport(text)).code, "disabled");
  assert.equal((await ws.importDecks(await planned(a.ws, text), { decks: ["tides"] })).code, "disabled");
  assert.equal(T.readFile(await exported(ws)).counts.decks, 4);
});

test("IE-12 nothing deletes a document of the import area, with everything switched on that exists; no lock for settling is open anywhere", async () => {
  const text = await exported(await fresh(await library()));
  const env = world(900);
  const { ws } = await env.device({ maintenance: { compaction: true, purge: true, settle: true, automatic: true }, capacity: { warn: 0 } });
  await added(ws, text);
  for (const [id, rating] of [["bs1", "good"], ["bs2", "again"]]) await study({ ws }, "bells", id, { b1: rating });
  assert.ok((await ws.compact({ groups: 9 })).removed > 0);
  // Permanent deletion of an imported deck, possible in test storage only: it stays gone,
  // but its cards stay in the import area. So this lock must not be opened as it is.
  await study({ ws }, "tides", "tsx", { t1: "good" });
  await confirmed(ws.deleteDeck("tides"));
  assert.equal((await ws.deleteForever("tides", { confirmed: true })).ok, true);
  assert.deepEqual([(await ws.sweep()).removed, (await ws.deleteForever("ropes", { confirmed: true })).ok], [0, true]);
  assert.ok(deletes(env.server).length > 0 && deletes(env.server).every((path) => !path.startsWith(AREA)));
  assert.equal(parts(env.server).filter((path) => path.includes("/tides~")).length, 2);
  const later = await fresh(env);
  assert.deepEqual(["tides", "ropes"].map((id) => [later.list().find((d) => d.deckId === id).status, later.get(id).cards.length]), [["purged", 0], ["purged", 0]]);
  assert.equal((await planned(later, text)).decks.find((d) => d.deckId === "tides").refusal, "deleted_here");
  // Missing means locked (docs/storage.md "Activation").
  assert.deepEqual({ ...MAINTENANCE_APPROVAL }, { compaction: true, purge: false });
});

test("DCK-04 the import area: a part or record that is not as it should be is reported, and hides nothing else", async () => {
  const text = await exported(await fresh(await library()));
  const seeds = async (change) => {
    const env = world(900);
    await added((await env.device()).ws, text);
    change(env.server);
    return (await env.device()).ws;
  };
  const content = (server) => parts(server).find((path) => path.includes("/tides~") && server.peek(path).kind === "content");
  for (const broken of [{ kind: "other" }, { cards: 7 }, { schemaVersion: "1" }]) {
    const ws = await seeds((server) => server.seed(content(server), { ...server.peek(content(server)), ...broken }));
    assert.ok(ws.get("tides").problems.length, JSON.stringify(broken));
    assert.equal(ws.list().find((d) => d.deckId === "harbour").status, "ready");
  }
  const hidden = await seeds((server) => server.seed(records(server)[0], { ...server.peek(records(server)[0]), imported: "someday" }));
  assert.deepEqual(hidden.list(), []);
  assert.equal(hidden.status().imports.unfinished.decks.length, 4);
  const newer = await seeds((server) => server.seed(`${AREA}~x`, { schemaVersion: 2, deckId: "", k: "000000~x" }));
  assert.equal(newer.status().state, "read_only");
  for (const doc of [null, {}, { schemaVersion: 1, deckId: "", parts: [], imported: "2027-03-05", exported: null, source: "export" }]) assert.equal(I.recordOk(doc), false);
});

test("DCK-04 a stored part that differs from what the file gives is damage: it is neither replaced nor used", async () => {
  const text = await exported((await pair()).a.ws);
  const env = world(900);
  env.server.fail({ op: "set", path: `${AREA}~`, times: 1 });
  const { ws } = await env.device();
  assert.equal((await add(ws, text)).code, "interrupted");
  const [path] = parts(env.server);
  env.server.seed(path, { ...env.server.peek(path), extra: 1 });
  const before = writesTo(env.server, AREA);
  const later = await fresh(env);
  assert.equal((await add(later, text)).code, "import_damaged");
  assert.deepEqual([writesTo(env.server, AREA), later.list()], [before, []]);
});
