'use strict';
// Volle und sparsame Fassung: Die Zahl der gemeldeten Kerne entscheidet, welche das Spiel baut. Darauf verlässt sich tools/schnappschuss.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

// Öffnet das Spiel mit der genannten Zahl an Kernen, ohne es zu betreten, und liest die Fassung und die Marke aus `vorab`.
async function lies(kerne) {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne, vorab: () => { window.vorabMarke = 'gesetzt'; } });
  try {
    const gelesen = await spiel.page.evaluate(() => ({ kerne: navigator.hardwareConcurrency, marke: window.vorabMarke, ...jettenburg.fassung(), haube: jettenburg.haube() }));
    assert.deepEqual(spiel.protokoll.fehler, []);
    return gelesen;
  } finally { await spiel.schliessen(); }
}

// Die Haube von Agnes hat je Fassung ein eigenes Netz. Beide müssen passen.
function pruefeHaube(h, ueber, unter) {
  assert.ok(h.dreiecke > ueber && h.dreiecke < unter, 'Dreiecke der Haube von Agnes: ' + h.dreiecke);
  assert.ok(Math.abs(h.breite - .254) <= .002, 'Breite: ' + h.breite);
  assert.ok(h.schutz >= .053, 'die Brauen bleiben frei: ' + h.schutz);
}

test('mit acht gemeldeten Kernen baut das Spiel die volle Fassung', async () => {
  const f = await lies(8);
  assert.equal(f.kerne, 8);
  assert.equal(f.sparsam, false);
  assert.ok(f.schattenkarte > 1536, 'Schattenkarte: ' + f.schattenkarte);
  pruefeHaube(f.haube, 2200, 6800);
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
});

test('mit vier gemeldeten Kernen baut das Spiel die sparsame Fassung', async () => {
  const f = await lies(4);
  assert.equal(f.kerne, 4);
  assert.equal(f.sparsam, true);
  assert.equal(f.schattenkarte, 1536);
  pruefeHaube(f.haube, 0, 2200);
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
});
