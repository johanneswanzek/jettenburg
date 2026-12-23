'use strict';
// Harte Grenze für alles, was der Browser holt, bis der Startknopf frei wird. Für Spieler zählt diese Menge, nicht die ganze Auslieferung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { oeffneSpiel } = require('./harness.js');

const wurzel = path.resolve(__dirname, '../..'), MB = 1024 * 1024;
// Stand vom 23.12.2026: 37,4 MB. Die Grenze sinkt mit jedem Paket, das Laden hinter den Start verlegt (#343, #344), Ziel sind 15 MB.
// Angehoben wird sie nicht: Neue Inhalte laden nach dem Start, wie die Stimmen (`hole()` in src/spiel.js).
const GRENZE_MB = 38;

for (const [fassung, kerne] of [['sparsame', 4], ['volle', 8]]) test(fassung + ' Fassung: Bis zum Startknopf bleibt die geladene Menge unter ' + GRENZE_MB + ' MB', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne });
  try {
    // Dateien wie im Repo gezählt, jede einmal. Was gepackt übertragen wird, ist kleiner.
    const groessen = new Map();
    for (const { pfad, status } of [...spiel.protokoll.antworten]) {
      const datei = path.join(wurzel, pfad.endsWith('/') ? pfad + 'index.html' : pfad);
      if (status < 400 && fs.existsSync(datei)) groessen.set(pfad, fs.statSync(datei).size);
    }
    const summe = [...groessen.values()].reduce((a, b) => a + b, 0) / MB;
    console.log(fassung + ' Fassung: ' + summe.toFixed(2) + ' MB in ' + groessen.size + ' Dateien vor dem Startknopf');
    assert.ok(groessen.size > 20 && [...groessen.keys()].some(p => p.includes('vendor/three')), 'die Messung sieht die geladenen Dateien: ' + groessen.size);
    const groesste = [...groessen].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([p, g]) => p + ' ' + (g / MB).toFixed(1)).join(', ');
    assert.ok(summe < GRENZE_MB, summe.toFixed(1) + ' MB vor dem Startknopf. Größte Dateien: ' + groesste);
  } finally { await spiel.schliessen(); }
});
