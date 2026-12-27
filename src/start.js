// Starts the app for local development: everything is kept in memory and gone after a
// reload. A deployment brings its own start file, which opens its platform.
"use strict";
Flashcards.app.startApp({ development: true, openPlatform: async () => Flashcards.memoryPlatform.openMemoryPlatform() });
