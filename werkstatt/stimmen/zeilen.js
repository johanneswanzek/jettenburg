'use strict';
// Alle gesprochenen Zeilen des Spiels als JSON: Datei, Person, Text und die Dauer aus den Spieldaten. Für stimmen.py und tests/static/stimmen.test.js.
const D = require('../quellen/textbuch.json');
const { GAESTE, REDE } = require('../../src/reihen.js');
const { RUFE } = require('../../src/klangplan.js');

const personen = [...D.people.map(p => p[0]), ...GAESTE.map(g => g.name)];
const zeilen = [
  ...D.lines.map(([p, text], i) => ({ datei: 'v' + i, person: personen[p], text, dauer: D.durations[i] })),
  ...Object.entries(REDE).map(([n, [p, text, dauer]]) => ({ datei: 'r-' + n, person: personen[p], text, dauer })),
  // Rufe tragen keine Dauer, ihr Mund folgt dem Ton.
  ...RUFE.map((text, i) => ({ datei: 'ruf' + i, person: i < 4 ? 'Kinder' : 'Passanten', text }))
];
module.exports = { personen, zeilen };
if (require.main === module) console.log(JSON.stringify(zeilen));
