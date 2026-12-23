'use strict';
// Das Ansprechen im Unterbau hängt nicht davon ab, ob zwischen dem Finden der Person und dem Druck auf die Aktionstaste Bilder vergehen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

test('Ansprechen gelingt, auch wenn die Person gleich nach dem Finden außer Reichweite ist', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    const { page } = spiel;
    await spiel.betreten();
    // Stellt einen langsamen Rechner nach: Nach dem Warten des Unterbaus steht die Figur wieder am Anfang, ohne Agnes als Gegenüber.
    const warte = page.waitForFunction.bind(page);
    page.waitForFunction = async (...angaben) => {
      const ergebnis = await warte(...angaben);
      await page.evaluate(() => jettenburg.versetze({ x: -36, z: -14 }));
      await warte(() => !jettenburg.gegenueber(0), null, { timeout: 90000 });
      return ergebnis;
    };
    const gespraech = await spiel.beginneGespraech(0);
    page.waitForFunction = warte;
    assert.equal(gespraech.zeile, 0, 'Agnes spricht ihre erste Zeile');
    assert.equal(gespraech.direct, true);
    assert.match(gespraech.sprecher, /Agnes/);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
