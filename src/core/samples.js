// The sample decks (UX-04, Q-55): part of the page, never stored (D-02). Original
// content with three wrong answers written for each question (STU-05). The product owner
// accepts it before public release.
//
// The workspace gets SAMPLE_IDS as reservedDeckIds, so that no stored deck can use one.
(function (root) {
  "use strict";

  // Each row: question, answer, three wrong answers.
  const SOLAR = [
    ["Which planet is closest to the Sun?", "Mercury", "Venus", "Mars", "Earth"],
    ["Which planet is the largest in the Solar System?", "Jupiter", "Saturn", "Neptune", "Uranus"],
    ["Which planet has the largest and brightest rings?", "Saturn", "Jupiter", "Uranus", "Neptune"],
    ["Which planet has the highest average surface temperature?", "Venus", "Mercury", "Mars", "Earth"],
    ["Which planet is the farthest from the Sun?", "Neptune", "Uranus", "Saturn", "Jupiter"],
    ["Which planet spins almost on its side, with its axis tilted by about 98 degrees?", "Uranus", "Neptune", "Saturn", "Jupiter"],
    ["On which planet is Olympus Mons, the tallest volcano on any planet in the Solar System?", "Mars", "Venus", "Earth", "Mercury"],
    ["What is the largest moon in the Solar System?", "Ganymede", "Titan", "Callisto", "Europa"],
    ["Which moon has a thick atmosphere and lakes of liquid methane?", "Titan", "Europa", "Io", "Triton"],
    ["Which moon is the most volcanically active body in the Solar System?", "Io", "Europa", "Enceladus", "Callisto"],
    ["What kind of object has Pluto officially been since 2006?", "Dwarf planet", "Asteroid", "Comet", "Moon"],
    ["Between the orbits of which two planets is the main asteroid belt?", "Mars and Jupiter", "Earth and Mars", "Jupiter and Saturn", "Saturn and Uranus"],
    ["How long does sunlight take to reach Earth?", "About 8 minutes", "About 8 seconds", "About 8 hours", "About 8 days"],
    ["Which two elements make up most of the Sun?", "Hydrogen and helium", "Hydrogen and oxygen", "Helium and carbon", "Oxygen and iron"],
    ["Why does Earth have seasons?", "Earth's axis is tilted as it orbits the Sun.", "Earth is much closer to the Sun in summer.", "The Sun gives off more heat in summer.", "The Moon blocks some sunlight in winter."],
  ];

  const CAPITALS = [
    ["What is the capital of Australia?", "Canberra", "Sydney", "Melbourne", "Perth"],
    ["What is the capital of Brazil?", "Brasília", "Rio de Janeiro", "São Paulo", "Salvador"],
    ["What is the capital of Canada?", "Ottawa", "Toronto", "Montreal", "Vancouver"],
    ["What is the capital of Japan?", "Tokyo", "Osaka", "Kyoto", "Nagoya"],
    ["What is the capital of Kenya?", "Nairobi", "Mombasa", "Kisumu", "Nakuru"],
    ["What is the capital of Morocco?", "Rabat", "Casablanca", "Marrakesh", "Fez"],
    ["What is the capital of New Zealand?", "Wellington", "Auckland", "Christchurch", "Hamilton"],
    ["What is the capital of Nigeria?", "Abuja", "Lagos", "Kano", "Ibadan"],
    ["What is the capital of Norway?", "Oslo", "Bergen", "Trondheim", "Stavanger"],
    ["What is the capital of Pakistan?", "Islamabad", "Karachi", "Lahore", "Peshawar"],
    ["What is the capital of Peru?", "Lima", "Cusco", "Arequipa", "Trujillo"],
    ["What is the capital of Poland?", "Warsaw", "Kraków", "Gdańsk", "Wrocław"],
    ["What is the capital of Portugal?", "Lisbon", "Porto", "Braga", "Coimbra"],
    ["What is the capital of Turkey?", "Ankara", "Istanbul", "Izmir", "Antalya"],
    ["What is the capital of Vietnam?", "Hanoi", "Ho Chi Minh City", "Da Nang", "Hue"],
  ];

  const SPANISH = [
    ["How do you say “good morning” in Spanish?", "Buenos días", "Buenas noches", "Buenas tardes", "Hasta luego"],
    ["How do you say “please” in Spanish?", "Por favor", "De nada", "Gracias", "Lo siento"],
    ["How do you say “thank you” in Spanish?", "Gracias", "Perdón", "Por favor", "De nada"],
    ["How do you say “I don't understand” in Spanish?", "No entiendo", "No tengo", "No quiero", "No puedo"],
    ["How do you ask “Where is the bathroom?” in Spanish?", "¿Dónde está el baño?", "¿Dónde está el banco?", "¿Dónde está la salida?", "¿Dónde está la playa?"],
    ["What does “¿Cuánto cuesta?” mean?", "How much does it cost?", "What time is it?", "Where does it stop?", "How old are you?"],
    ["What does “Me llamo Ana” mean?", "My name is Ana.", "I live with Ana.", "I am looking for Ana.", "I know Ana well."],
    ["What does “ayer” mean?", "Yesterday", "Today", "Tomorrow", "Tonight"],
    ["What does “agua” mean?", "Water", "Milk", "Wine", "Juice"],
    ["What does “pan” mean?", "Bread", "Rice", "Cheese", "Fish"],
    ["What does “hermana” mean?", "Sister", "Mother", "Daughter", "Aunt"],
    ["In a restaurant, what is “la cuenta”?", "The bill", "The menu", "The table", "The tip"],
    ["What is the Spanish word for the number 15?", "Quince", "Cinco", "Catorce", "Cincuenta"],
    ["Which day comes right after “lunes”?", "Martes", "Miércoles", "Jueves", "Domingo"],
    ["What is the opposite of “grande”?", "Pequeño", "Alto", "Largo", "Nuevo"],
  ];

  const deck = (deckId, name, rows) => Object.freeze({
    deckId,
    name,
    cards: Object.freeze(rows.map(([front, back, ...distractors], i) => Object.freeze({
      id: `${deckId}-${i + 1}`, front, back, distractors: Object.freeze(distractors),
    }))),
  });

  const SAMPLES = Object.freeze([
    deck("sample-solar-system", "Solar system", SOLAR),
    deck("sample-world-capitals", "World capitals", CAPITALS),
    deck("sample-everyday-spanish", "Everyday Spanish", SPANISH),
  ]);
  const SAMPLE_IDS = Object.freeze(SAMPLES.map((sample) => sample.deckId));

  const api = { SAMPLES, SAMPLE_IDS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else (root.Flashcards = root.Flashcards || {}).samples = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
