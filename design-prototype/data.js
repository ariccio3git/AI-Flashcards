// DESIGN PROTOTYPE - mock data and the metric arithmetic that reads it.
// Nothing here is production code. All numbers on screen come from these records,
// so deck tiles, KPI tiles and charts cannot disagree.
(function (root) {
  "use strict";

  const TODAY = "2026-12-21";
  const DAY = 86400000;
  const dateBack = (days) => new Date(Date.parse(TODAY) - days * DAY).toISOString().slice(0, 10);

  const APP_VERSION = "0.5.9-prototype";
  const LIMITS = { decks: 200, cards: 200 };
  const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);

  // SIMULATION of the approved scheduling rules (docs/learning-model.md), so the
  // due dates and states on screen stay coherent. No time zones, no storage.
  // It is not the production scheduler.
  const LADDER = [1, 3, 7, 14, 30, 60];
  const fresh = () => ({ state: "new", step: -1, dueDate: null, lapse: null, from: null, good: null });
  const progressOf = ({ state, step, dueDate, lapse, from, good }) => ({ state, step, dueDate, lapse, from, good });
  const isDue = (card) => card.state !== "new" && card.dueDate <= TODAY;

  // outcome: again | hard | good | easy | unrated (a correct choice with no rating)
  function schedule(previous, outcome, today = TODAY) {
    const next = { ...previous };
    const rating = outcome === "unrated" ? "hard" : outcome;
    const setStep = (step) => { next.step = step; next.dueDate = addDays(today, LADDER[step]); };
    if (rating === "again") {
      Object.assign(next, { step: 0, dueDate: today, lapse: today, from: null, good: null });
    } else {
      if (previous.lapse === today) setStep(0);
      else if (previous.step < 0) setStep(rating === "easy" ? 1 : 0);
      else if (previous.dueDate <= today) setStep(Math.min(5, previous.step + { hard: 0, good: 1, easy: 2 }[rating]));
      // an early success leaves step and due date alone
      if (outcome === "hard") Object.assign(next, { from: null, good: null });
      else if (outcome === "good" || outcome === "easy") Object.assign(next, { from: previous.from || today, good: today });
    }
    next.state = next.from && next.good > next.from ? "mastered" : "learning";
    return next;
  }

  // Card states by position: the first `mastered` are mastered, the next `learning`
  // are learning, the rest are new. `due` of the studied cards are due today.
  function deck(id, name, pairs, { mastered = 0, learning = 0, due = 0, created = 90, sample = false } = {}) {
    const cards = pairs.map(([front, back, distractors], i) => {
      const progress = fresh();
      if (i < mastered) {
        Object.assign(progress, { state: "mastered", step: 3, dueDate: dateBack(-(2 + (i % 9))), from: dateBack(20), good: dateBack(6) });
      } else if (i < mastered + learning) {
        const last = i % 2 ? null : dateBack(3);
        Object.assign(progress, { state: "learning", step: 1, dueDate: dateBack(-(1 + (i % 3))), from: last, good: last });
      }
      return { id: id + "-" + i, front, back, distractors: distractors.slice(), ...progress };
    });
    for (let i = mastered + learning - 1, n = due; i >= 0 && n > 0; i--, n--) cards[i].dueDate = TODAY;
    return { id, name, cards, created: dateBack(created), sample };
  }

  const BIOLOGY = [
    ["What does the mitochondrion produce?", "ATP, the cell's main energy carrier.",
      ["DNA, the cell's main genetic material.", "Glucose, the cell's main sugar store.", "mRNA, the cell's main protein template."]],
    ["Where is DNA stored in a eukaryotic cell?", "In the nucleus, with a small amount in mitochondria and chloroplasts.",
      ["In the ribosomes, with a small amount in the rough endoplasmic reticulum.", "In the Golgi apparatus, with a small amount in lysosomes and vesicles.", "In the cytoplasm only, loosely coiled in a region called the nucleoid."]],
    ["What do ribosomes do?", "They assemble proteins from amino acids.",
      ["They assemble lipids from fatty acids.", "They copy DNA from free nucleotides.", "They break proteins into amino acids."]],
    ["What surrounds every cell?", "A plasma membrane made of a phospholipid bilayer.",
      ["A rigid wall made of tightly woven cellulose.", "A double envelope pierced by nuclear pores.", "A protein capsid made of repeating subunits."]],
    ["What is osmosis?", "Movement of water across a membrane toward the higher solute concentration.",
      ["Movement of water across a membrane toward the lower solute concentration.", "Movement of solutes across a membrane against their concentration gradient.", "Movement of large particles into a cell by folding its membrane inward."]],
    ["What does the Golgi apparatus do?", "It modifies, sorts and packages proteins and lipids.",
      ["It builds proteins by reading messenger RNA.", "It releases energy by breaking down glucose.", "It copies and repairs the cell's chromosomes."]],
    ["Which organelle carries out photosynthesis?", "The chloroplast.",
      ["The mitochondrion.", "The Golgi apparatus.", "The peroxisome."]],
    ["What is the role of lysosomes?", "They break down waste and worn-out cell parts.",
      ["They store genetic information for the cell.", "They package new proteins for export.", "They capture light energy to make sugars."]],
    ["What distinguishes rough from smooth ER?", "Rough ER has ribosomes on its surface.",
      ["Rough ER has its own circular DNA.", "Rough ER makes most of the cell's lipids.", "Rough ER is separate from the nucleus."]],
    ["What is active transport?", "Movement against a concentration gradient, using energy.",
      ["Movement down a concentration gradient, using no energy.", "Movement down a gradient through a channel protein.", "Movement of water toward a higher solute concentration."]],
    ["What are the phases of mitosis, in order?", "Prophase, metaphase, anaphase, telophase.",
      ["Metaphase, prophase, telophase, anaphase.", "Prophase, anaphase, metaphase, telophase.", "Anaphase, metaphase, prophase, telophase."]],
    ["What is the cytoskeleton?", "A network of protein filaments that shapes and supports the cell.",
      ["A network of folded membranes that makes and moves lipids.", "A layer of cellulose fibres that lies outside the plasma membrane.", "A mesh of nucleic acid strands that organises the chromosomes."]],
    ["Do prokaryotes have a nucleus?", "No. Their DNA sits in a region called the nucleoid.",
      ["No. Their DNA is held inside their mitochondria.", "Yes. Their DNA sits inside a double membrane.", "Yes. Their DNA sits inside a single membrane."]],
    ["What keeps plant cells rigid?", "A cellulose wall and water pressure from the vacuole.",
      ["A chitin wall and air pressure from the chloroplasts.", "A protein coat and salt crystals in the cytoplasm.", "A lipid shell and starch grains packed in the nucleus."]],
    ["What is diffusion?", "Net movement of particles from high to low concentration.",
      ["Net movement of particles from low to high concentration.", "Energy-driven pumping of particles through a membrane.", "Uptake of particles inside vesicles formed by a membrane."]],
    ["How many cells result from meiosis of one cell?", "Four genetically different haploid cells.",
      ["Two genetically identical diploid cells.", "Two genetically different diploid cells.", "Four genetically identical haploid cells."]],
  ];
  const POWERBI = [
    ["What is a measure?", "A DAX calculation evaluated in the current filter context.",
      ["A DAX column computed row by row and stored in the model.", "A DAX table built at refresh and saved as part of the model.", "A Power Query step applied to the data before it loads."]],
    ["What is a calculated column?", "A DAX column computed row by row and stored in the model.",
      ["A DAX result computed per visual and never stored.", "A source column renamed during the Power Query load.", "A summary column that exists only inside one matrix."]],
    ["What does CALCULATE do?", "Evaluates an expression with a modified filter context.",
      ["Evaluates an expression once for every row of a table.", "Returns a table containing only the rows that match.", "Creates a relationship between two tables at query time."]],
    ["What is a star schema?", "Fact tables joined to surrounding dimension tables.",
      ["Dimension tables chained through further lookup tables.", "One wide table holding every fact and attribute.", "Fact tables joined directly to other fact tables."]],
    ["What is Power Query used for?", "Connecting to, cleaning and shaping data before it loads.",
      ["Writing measures that respond to filters in a report.", "Arranging visuals and themes on the report canvas.", "Sharing reports and managing access in a workspace."]],
    ["In basic storage modes, which caches a copy of the data: Import or DirectQuery?", "Import. DirectQuery queries the source at report time.",
      ["DirectQuery. Import queries the source at report time.", "Both. Each keeps a full copy of the data in the model.", "Neither. Both query the source at report time."]],
    ["What is row context?", "The current row a formula is being evaluated for.",
      ["The set of filters applied to the current visual.", "The list of rows selected by a user in a slicer.", "The relationship path between two model tables."]],
    ["What is a slicer?", "An on-report control that filters other visuals.",
      ["A DAX function that splits a table into groups.", "A Power Query step that removes unwanted rows.", "A model setting that limits rows for each user."]],
    ["Why use a date table?", "Time intelligence functions need a continuous set of dates.",
      ["Relationships cannot be created on columns of date type.", "Power Query cannot load dates without a lookup table.", "Visuals cannot sort by date unless the dates are unique."]],
    ["What does RELATED return?", "A value from the one side of a relationship.",
      ["A table from the many side of a relationship.", "A count of rows on both sides of a relationship.", "A filter that reverses a relationship's direction."]],
  ];
  const REVOLUTION = [
    ["In which year did the French Revolution begin?", "1789.",
      ["1776.", "1793.", "1799."]],
    ["What was stormed on 14 July 1789?", "The Bastille, a royal fortress and prison.",
      ["The Tuileries, a royal palace and residence.", "The Conciergerie, a law court and prison.", "The Temple, a medieval fortress and tower."]],
    ["What were the three Estates?", "Clergy, nobility and everyone else.",
      ["Monarch, clergy and the nobility.", "Nobility, merchants and peasants.", "Clergy, soldiers and townspeople."]],
    ["What was the Tennis Court Oath?", "A pledge not to disband until France had a constitution.",
      ["A pledge to defend the king against the crowds of Paris.", "A vow by nobles to give up all of their feudal privileges.", "An oath of loyalty to the state required of every priest."]],
    ["Which 1789 document declared that men are born free and equal in rights?", "The Declaration of the Rights of Man and of the Citizen.",
      ["The Civil Constitution of the Clergy of the Kingdom.", "The August Decrees on the Abolition of Feudal Rights.", "The Cahiers de Doléances of the Third Estate."]],
    ["When was the monarchy abolished?", "September 1792.",
      ["July 1789.", "June 1791.", "January 1793."]],
    ["Who was executed in January 1793?", "Louis XVI.",
      ["Louis XVII.", "Marie Antoinette.", "Georges Danton."]],
    ["What was the Reign of Terror?", "The 1793–94 period of mass arrests and executions.",
      ["The 1789 wave of peasant attacks on manor houses.", "The 1795 campaign of reprisals against former Jacobins.", "The 1799–1804 period of police rule under the Consulate."]],
    ["Which revolutionary leader is most associated with the Reign of Terror?", "Maximilien Robespierre.",
      ["Jacques-Pierre Brissot.", "Jean-Sylvain Bailly.", "Emmanuel-Joseph Sieyès."]],
    ["What ended the Terror?", "The fall of Robespierre in July 1794.",
      ["The execution of the king in January 1793.", "The coup of 18 Brumaire in November 1799.", "The storming of the Tuileries in August 1792."]],
    ["What government followed in 1795?", "The Directory.",
      ["The Consulate.", "The National Convention.", "The Legislative Assembly."]],
    ["Who took power after the coup of 18 Brumaire?", "Napoleon Bonaparte, in 1799.",
      ["Paul Barras, in 1795.", "Louis XVIII, in 1814.", "Louis-Philippe, in 1830."]],
  ];
  const SOLAR = [
    ["Which planet is closest to the Sun?", "Mercury.",
      ["Venus.", "Earth.", "Mars."]],
    ["Which planet is the largest?", "Jupiter.",
      ["Saturn.", "Uranus.", "Neptune."]],
    ["Which planet has the most prominent rings?", "Saturn.",
      ["Jupiter.", "Uranus.", "Neptune."]],
    ["Which planet is known as the red planet?", "Mars.",
      ["Venus.", "Jupiter.", "Mercury."]],
    ["Which planet spins on its side?", "Uranus.",
      ["Neptune.", "Saturn.", "Jupiter."]],
    ["What is the hottest planet?", "Venus.",
      ["Mercury.", "Mars.", "Jupiter."]],
    ["Where is the main asteroid belt?", "Between Mars and Jupiter.",
      ["Between Earth and Mars.", "Between Jupiter and Saturn.", "Between Venus and Earth."]],
    ["What is the farthest planet from the Sun?", "Neptune.",
      ["Uranus.", "Saturn.", "Jupiter."]],
  ];
  const CAPITALS = [
    ["Capital of Japan?", "Tokyo.",
      ["Kyoto.", "Osaka.", "Yokohama."]],
    ["Capital of Canada?", "Ottawa.",
      ["Toronto.", "Montreal.", "Vancouver."]],
    ["Capital of Australia?", "Canberra.",
      ["Sydney.", "Melbourne.", "Perth."]],
    ["Capital of Brazil?", "Brasília.",
      ["Rio de Janeiro.", "São Paulo.", "Salvador."]],
    ["Capital of Kenya?", "Nairobi.",
      ["Mombasa.", "Kisumu.", "Nakuru."]],
    ["Capital of Norway?", "Oslo.",
      ["Bergen.", "Trondheim.", "Stavanger."]],
    ["Capital of Peru?", "Lima.",
      ["Cusco.", "Arequipa.", "Trujillo."]],
    ["Capital of Turkey?", "Ankara.",
      ["Istanbul.", "Izmir.", "Bursa."]],
  ];
  const SPANISH = [
    ["Good morning", "Buenos días",
      ["Buenas tardes", "Buenas noches", "Hasta luego"]],
    ["Thank you", "Gracias",
      ["Por favor", "De nada", "Lo siento"]],
    ["Where is the station?", "¿Dónde está la estación?",
      ["¿Dónde está la farmacia?", "¿Dónde está el banco?", "¿Dónde está el aeropuerto?"]],
    ["How much is it?", "¿Cuánto cuesta?",
      ["¿Qué hora es?", "¿Cómo estás?", "¿Dónde queda?"]],
    ["I don't understand", "No entiendo",
      ["No recuerdo", "No puedo", "No quiero"]],
    ["The bill, please", "La cuenta, por favor",
      ["La carta, por favor", "La sal, por favor", "Un café, por favor"]],
    ["Excuse me", "Perdón",
      ["Gracias", "Adiós", "Vale"]],
    ["See you tomorrow", "Hasta mañana",
      ["Hasta pronto", "Hasta luego", "Hasta el lunes"]],
  ];

  // [days ago, deck id, mode, cards answered, answered correctly]
  const HISTORY = [
    [88, "bio", "classic", 8, 4], [84, "bio", "classic", 10, 6], [80, "pbi", "classic", 6, 3],
    [73, "bio", "reverse", 12, 8], [68, "pbi", "classic", 8, 5], [63, "bio", "choice", 12, 9],
    [57, "bio", "classic", 10, 7], [52, "pbi", "choice", 8, 6], [47, "bio", "classic", 13, 10],
    [41, "pbi", "reverse", 8, 5], [36, "bio", "classic", 12, 9], [31, "bio", "choice", 13, 11],
    [27, "pbi", "classic", 8, 6], [23, "bio", "classic", 11, 8], [19, "frv", "classic", 4, 2],
    [17, "bio", "reverse", 13, 10], [14, "pbi", "classic", 8, 7], [12, "frv", "classic", 6, 3],
    [10, "bio", "classic", 13, 11], [8, "pbi", "choice", 8, 6], [6, "frv", "reverse", 6, 4],
    [5, "bio", "classic", 12, 10], [3, "pbi", "classic", 8, 6], [2, "bio", "choice", 13, 12],
    [1, "frv", "classic", 7, 5],
  ];

  function ownDecks() {
    return [
      deck("bio", "Cell biology", BIOLOGY, { mastered: 9, learning: 4, due: 5, created: 90 }),
      deck("pbi", "Power BI basics", POWERBI, { mastered: 4, learning: 4, due: 3, created: 81 }),
      deck("frv", "French Revolution", REVOLUTION, { mastered: 2, learning: 5, due: 4, created: 20 }),
    ];
  }
  function sampleDecks() {
    return [
      deck("s-solar", "Solar system", SOLAR, { sample: true }),
      deck("s-capitals", "World capitals", CAPITALS, { sample: true }),
      deck("s-spanish", "Everyday Spanish", SPANISH, { sample: true }),
    ];
  }
  function history() {
    return HISTORY.map(([ago, deckId, mode, answered, correct], i) => ({
      id: "h" + i, date: dateBack(ago), deckId, mode, answered, correct,
    }));
  }

  // Multiple choice. A card is usable only with three distractors written for its
  // own question. Options are never borrowed from other cards.
  // Comparison ignores case, spacing and trailing sentence punctuation. Accents
  // and symbols are kept: "año" is not "ano", and "C++" is not "C".
  // These checks are structural: they cannot tell whether a distractor is
  // plausible, or whether it is also a correct answer in other words.
  const normal = (text) => String(text).normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim()
    .replace(/[\s.!?…。！？]+$/u, "");

  // "" when the card is ready, otherwise why it is not.
  function choiceProblem(card) {
    const wrong = (card && Array.isArray(card.distractors) ? card.distractors : []);
    const filled = wrong.filter((text) => typeof text === "string" && normal(text));
    if (!filled.length) return "none";
    if (wrong.length !== 3 || filled.length !== 3) return "incomplete";
    if (!normal(card.back || "")) return "incomplete";
    return new Set([card.back, ...wrong].map(normal)).size === 4 ? "" : "duplicate";
  }
  const validChoices = (card) => choiceProblem(card) === "";

  // Returns the four options in random order (Fisher-Yates), or null.
  function choiceOptions(card, random = Math.random) {
    if (!validChoices(card)) return null;
    const options = [card.back, ...card.distractors];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return options;
  }

  // Mock "AI" suggestions: curated options for known cards, placeholders otherwise.
  function suggest(front, back) {
    const known = [BIOLOGY, POWERBI, REVOLUTION, SOLAR, CAPITALS, SPANISH].flat().find((p) => p[0] === front && p[1] === back);
    return known ? known[2].slice() : ["Example wrong answer 1", "Example wrong answer 2", "Example wrong answer 3"];
  }

  // Shape proposed in docs/storage-analytics.md.
  function buildExport(decks, sessions, { removedHistory = false } = {}) {
    const history = (list) => ({ sessions: list.map(({ id, date, mode, answered, correct }) => ({ id, date, mode, answered, correct })), days: [] });
    const out = {
      format: "ai-flashcards", schemaVersion: 1, appVersion: APP_VERSION, exportedAt: TODAY,
      decks: decks.map((d) => ({
        deckId: d.id, name: d.name, created: d.created,
        cards: d.cards.map((c) => ({ id: c.id, front: c.front, back: c.back, distractors: c.distractors,
          confidence: c.confidence, report: c.report, progress: progressOf(c) })),
        history: history(sessions.filter((x) => x.deckId === d.id)),
      })),
    };
    if (removedHistory) {
      const known = new Set(decks.map((d) => d.id));
      out.removedDecksHistory = history(sessions.filter((x) => !known.has(x.deckId)));
    }
    return out;
  }

  // A file "from another copy", for the import preview.
  function otherCopyFile() {
    const d = deck("d-chem", "Chemistry basics", [
      ["What is the chemical symbol for sodium?", "Na.", ["So.", "Sd.", "S."]],
      ["How many protons does a carbon atom have?", "Six.", ["Four.", "Eight.", "Twelve."]],
      ["What is the pH of pure water at 25 °C?", "7.", ["0.", "5.", "14."]],
      ["What is a covalent bond?", "A shared pair of electrons between two atoms.", []],
    ], { learning: 3, due: 1, created: 12 });
    return buildExport([d], [
      { id: "x1", deckId: "d-chem", date: dateBack(4), mode: "classic", answered: 3, correct: 2 },
      { id: "x2", deckId: "d-chem", date: dateBack(2), mode: "choice", answered: 3, correct: 3 },
    ]);
  }

  // Proposed metric definitions: see docs/design.md.
  function metrics(decks, sessions, range) {
    const from = dateBack(range - 1);
    const inRange = sessions.filter((s) => s.date >= from && s.date <= TODAY);
    const sum = (list, key) => list.reduce((n, x) => n + x[key], 0);

    const weekly = range > 30;
    const size = weekly ? 7 : 1;
    const buckets = [];
    for (let end = 0; end < range; end += size) {
      const first = dateBack(Math.min(end + size, range) - 1);
      const last = dateBack(end);
      const rows = inRange.filter((s) => s.date >= first && s.date <= last);
      const answered = sum(rows, "answered");
      buckets.unshift({ first, last, sessions: rows.length, answered, correct: sum(rows, "correct"),
        recall: answered ? sum(rows, "correct") / answered : null });
    }

    const byDeck = decks.filter((d) => !d.progressMissing).map((d) => {
      const count = (state) => d.cards.filter((c) => c.state === state).length;
      const rows = inRange.filter((x) => x.deckId === d.id);
      const reviewed = sum(rows, "answered");
      return { id: d.id, name: d.name, total: d.cards.length, mastered: count("mastered"),
        learning: count("learning"), new: count("new"), due: d.cards.filter(isDue).length,
        answered: reviewed, correct: sum(rows, "correct"), recall: reviewed ? sum(rows, "correct") / reviewed : null };
    });

    const answered = sum(inRange, "answered");
    return {
      weekly,
      // period metrics
      sessions: inRange.length,
      answered,
      correct: sum(inRange, "correct"),
      recall: answered ? sum(inRange, "correct") / answered : null,
      buckets,
      history: inRange.slice().reverse().sort((a, b) => b.date.localeCompare(a.date)),
      // current snapshot, independent of the date range
      total: sum(byDeck, "total"),
      mastered: sum(byDeck, "mastered"),
      learning: sum(byDeck, "learning"),
      new: sum(byDeck, "new"),
      due: sum(byDeck, "due"),
      byDeck,
    };
  }

  const api = { APP_VERSION, LIMITS, LADDER, fresh, progressOf, schedule, isDue, addDays, choiceProblem, validChoices, choiceOptions, suggest, buildExport, otherCopyFile, TODAY, dateBack, ownDecks, sampleDecks, history, metrics, GENERATED: BIOLOGY.slice(0, 12) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Mock = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
