'use strict';
// Alle gesprochenen Zeilen des Spiels als JSON: Datei, Person, Text und die Dauer aus den Spieldaten. Für stimmen.py und tests/static/stimmen.test.js.
const D = require('../quellen/textbuch.json');
const { GAESTE, REDE } = require('../../src/reihen.js');
const { AUSRUFE, ausrufDateien } = require('../../src/ausrufe.js');

const personen = [...D.people.map(p => p[0]), ...GAESTE.map(g => g.name)];
const sprecher = [...new Set([...personen, ...Object.keys(AUSRUFE)])];
const zeilen = [
  ...D.lines.map(([p, text], i) => ({ datei: 'v' + i, person: personen[p], text, dauer: D.durations[i] })),
  ...Object.entries(REDE).map(([n, [p, text, dauer]]) => ({ datei: 'r-' + n, person: personen[p], text, dauer })),
  // Ausrufe tragen keine Dauer, ihr Mund folgt dem Ton.
  ...ausrufDateien()
];
module.exports = { sprecher, zeilen };
if (require.main === module) console.log(JSON.stringify(zeilen));
