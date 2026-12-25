'use strict';
// Regen in der Nacht, volle Fassung. Eigene Datei, weil sie lange braucht: Ohne Grafikkarte dauert das erste gezeichnete Bild
// im Chrome des CI bis zu 170 s, auf main ebenso (gemessen am 24.12.2026 mit Version 153). Danach sind es rund 10 s je Bild.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const PLATZ = { x: -37.2, z: -17.6, yaw: -.841, pitch: -.02 };

test('volle Fassung: Regen in der Nacht läuft ohne Shaderfehler', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 8, zeitlimit: 360000 }), { page } = spiel;
  try {
    await spiel.betreten();
    const vorher = await page.evaluate(o => { jettenburg.versetze(o); jettenburg.setzeWetter('regen'); jettenburg.stelleUhr(23); return jettenburg.gezeichnet(); }, PLATZ);
    await page.waitForFunction(n => jettenburg.himmelBereit() && jettenburg.regen().karten > 0 && jettenburg.gezeichnet() > n + 2, vorher);
    assert.equal(await page.evaluate(() => jettenburg.licht().name), 'nacht');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
