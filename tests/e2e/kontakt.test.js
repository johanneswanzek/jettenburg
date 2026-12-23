'use strict';
// Kontaktschatten an Kanten: Was vorn liegt, wird von etwas dahinter nicht verdeckt und bleibt bis an seine Kante hell.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

test('Kontaktschatten: die vordere Wand bleibt bis an ihre Kante gleichmäßig hell', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 8 });
  try {
    const werte = await spiel.page.evaluate(() => jettenburg.kontaktprobe());
    assert.ok(werte && werte.length > 1500, 'Bildpunkte auf der vorderen Wand: ' + werte?.length);
    const mitte = werte.slice().sort((a, b) => a - b)[werte.length >> 1], dunkel = werte.filter(w => w < .9 * mitte);
    assert.ok(mitte > 150, 'Die Probe ist gezeichnet, mittlere Helligkeit: ' + mitte);
    assert.equal(dunkel.length, 0, 'dunkle Bildpunkte an der Kante: ' + dunkel.length + ', dunkelster ' + Math.min(...werte) + ' von ' + mitte);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
