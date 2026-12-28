// Start file of the local trial (npm start): the memory platform with a simulated AI.
"use strict";
Flashcards.app.startApp({
  development: true,
  openPlatform: async () => Flashcards.memoryPlatform.openMemoryPlatform({ ai: Flashcards.simulatedAi.createSimulatedAi() }),
});
