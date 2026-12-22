'use strict';
// Volle und sparsame Fassung: Die Zahl der gemeldeten Kerne entscheidet, welche das Spiel baut. Darauf verlässt sich tools/schnappschuss.js.
// Was ein Teil des Dorfs je Fassung zeigt, prüft seine eigene Datei in tests/e2e/fassung/. Alle teilen sich die beiden Seitenaufrufe hier.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { oeffneSpiel } = require('./harness.js');

// Je Datei: `lies(spiel, qualitaet)` holt die Werte aus dem Spiel, `voll(werte)` und `sparsam(werte)` prüfen sie.
const ordner = path.join(__dirname, 'fassung');
const teile = fs.readdirSync(ordner).sort().map(datei => ({ datei, ...require(path.join(ordner, datei)) }));

async function pruefe(t, kerne, qualitaet, fassung, erwarte) {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne, vorab: () => { window.vorabMarke = 'gesetzt'; } });
  try {
    const f = await spiel.page.evaluate(() => ({ kerne: navigator.hardwareConcurrency, marke: window.vorabMarke, ...jettenburg.fassung() }));
    assert.equal(f.kerne, kerne);
    assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
    erwarte(f);
    for (const teil of teile) await t.test(teil.datei, async () => teil[fassung](await teil.lies(spiel, qualitaet)));
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
}

test('mit acht gemeldeten Kernen baut das Spiel die volle Fassung', t => pruefe(t, 8, 'high', 'voll', f => {
  assert.equal(f.sparsam, false);
  assert.ok(f.schattenkarte > 1536, 'Schattenkarte: ' + f.schattenkarte);
}));

test('mit vier gemeldeten Kernen baut das Spiel die sparsame Fassung', t => pruefe(t, 4, 'auto', 'sparsam', f => {
  assert.equal(f.sparsam, true);
  assert.equal(f.schattenkarte, 1536);
}));
