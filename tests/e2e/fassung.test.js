'use strict';
// Volle und sparsame Fassung: Die Zahl der gemeldeten Kerne entscheidet, welche das Spiel baut. Darauf verlässt sich tools/schnappschuss.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

// Öffnet das Spiel mit der genannten Zahl an Kernen, ohne es zu betreten, und liest die Fassung und die Marke aus `vorab`.
async function lies(kerne) {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne, vorab: () => { window.vorabMarke = 'gesetzt'; } });
  try {
    const gelesen = await spiel.page.evaluate(() => ({ kerne: navigator.hardwareConcurrency, marke: window.vorabMarke, ...jettenburg.fassung() }));
    gelesen.wiese = await spiel.page.evaluate(() => jettenburg.wiese());
    assert.deepEqual(spiel.protokoll.fehler, []);
    return gelesen;
  } finally { await spiel.schliessen(); }
}

test('mit acht gemeldeten Kernen baut das Spiel die volle Fassung', async () => {
  const f = await lies(8);
  assert.equal(f.kerne, 8);
  assert.equal(f.sparsam, false);
  assert.ok(f.schattenkarte > 1536, 'Schattenkarte: ' + f.schattenkarte);
  assert.equal(f.wiese.gesamt, 55696, 'Büschel der Wiese');
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
});

test('mit vier gemeldeten Kernen baut das Spiel die sparsame Fassung', async () => {
  const f = await lies(4);
  assert.equal(f.kerne, 4);
  assert.equal(f.sparsam, true);
  assert.equal(f.schattenkarte, 1536);
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
});
