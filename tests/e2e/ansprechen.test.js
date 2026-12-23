'use strict';
// Das Ansprechen im Unterbau hängt nicht davon ab, ob zwischen dem Finden der Person und dem Druck auf die Aktionstaste Bilder vergehen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

test('Ansprechen gelingt, auch wenn die Person gleich nach dem Finden außer Reichweite ist', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    const { page } = spiel;
    await spiel.betreten();
    // Stellt einen langsamen Rechner nach: Nach jedem Aufruf des Unterbaus steht die Figur wieder am Anfang, ohne Agnes als Gegenüber.
    // Gelingt das Ansprechen trotzdem, geschah alles in einem einzigen Aufruf.
    const echt = { warte: page.waitForFunction.bind(page), rufe: page.evaluate.bind(page) };
    const langsam = aufruf => async (...angaben) => {
      const ergebnis = await aufruf(...angaben);
      await echt.rufe(() => jettenburg.versetze({ x: -36, z: -14 }));
      await echt.warte(() => !jettenburg.gegenueber(0), null, { timeout: 90000 });
      return ergebnis;
    };
    page.waitForFunction = langsam(echt.warte); page.evaluate = langsam(echt.rufe);
    const gespraech = await spiel.beginneGespraech(0);
    page.waitForFunction = echt.warte; page.evaluate = echt.rufe;
    assert.equal(gespraech.zeile, 0, 'Agnes spricht ihre erste Zeile');
    assert.equal(gespraech.direct, true);
    assert.match(gespraech.sprecher, /Agnes/);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
