'use strict';
// Was nach dem Startknopf kommt: grobe Fassung sofort, volle danach, auch wenn das Netz zwischendurch ausfällt.
const test = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

for (const [fassung, kerne, endung] of [['volle', 8, '_nah'], ['sparsame', 4, '_handy']]) test(fassung + ' Fassung, Netzausfall nach dem Startknopf: Das Spiel läuft mit groben Netzen weiter und holt die feinen nach', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne, nurStart: true, ohneBild: true, vorab: () => {
    // Nur die feinen Netze und die Dorfdinge fallen aus, bis der Test das Netz freigibt.
    const echt = window.fetch;
    window.netzWeg = true;
    window.fetch = (ziel, ...rest) => window.netzWeg && String(ziel).endsWith('.bin') ? Promise.reject(new TypeError('Failed to fetch')) : echt(ziel, ...rest);
  } });
  try {
    const { page } = spiel, punkte = () => page.evaluate(() => jettenburg.kleidernetze());
    await page.waitForFunction(() => jettenburg.nachladen().versuche >= 2);
    await spiel.betreten();
    const grob = await punkte();
    assert.ok(grob.length === 2 && grob.every(k => k.nah === k.fern), JSON.stringify(grob));
    await page.evaluate(() => { window.netzWeg = false; });
    await page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 90000 });
    const fein = await punkte();
    assert.ok(fein.every(k => k.nah > (kerne === 8 ? 2 : 1.2) * k.fern && k.puppen > 0 && k.passend === k.puppen), JSON.stringify(fein));
    assert.deepEqual(spiel.protokoll.antworten.map(a => a.pfad.split('/').pop()).filter(n => n.endsWith('.bin')).sort(), ['dinge.bin', ...['frau', 'mann'].map(art => 'gewand_' + art + endung + '.bin')]);
    assert.equal(await page.evaluate(() => jettenburg.dinge().stand), 'da', 'Dorfdinge nach dem Ausfall');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
