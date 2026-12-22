'use strict';
// Wo die Hintergrundunschärfe des Nahbilds nicht gilt: im freien Gang, im Ersatz mit 48° und in der sparsamen Fassung.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { betrittFuerNahbild, bilderNach, folgebild, helligkeit, VOLLES_NAHBILD } = require('./nahbild.js');

test('Freier Gang und Ersatz mit 48° bleiben ohne Nahbild-Gewicht', async () => {
  const spiel = await betrittFuerNahbild(8);
  try {
    const { page } = spiel;
    const frei = await folgebild(spiel);
    assert.deepEqual([frei.pfad, frei.fokus, frei.schaerfe, frei.gewicht], ['nachbearbeitung', 0, 0, 0], 'freier Gang');
    assert.ok(frei.puffer[0] >= 320 && frei.puffer[1] >= 180, 'Puffer: ' + frei.puffer);
    const hell = await helligkeit(spiel);
    assert.ok(hell > 20, 'freier Gang ist gemalt, Helligkeit ' + hell);
    // Eine neue Fenstergröße legt den Bildpuffer ohne Gewicht neu an.
    await page.setViewportSize({ width: 360, height: 200 });
    await page.waitForFunction(b => jettenburg.kamerabild().puffer[0] > b, frei.puffer[0]);
    await folgebild(spiel);
    const neu = await helligkeit(spiel);
    assert.ok(neu > 20, 'neu angelegter Puffer ist gemalt, Helligkeit ' + neu);

    // Wer Jakob über den Brunnen hinweg anspricht, bekommt keinen freien Platz für das Nahbild, sondern den Ersatz mit 48°.
    // Dort bleibt alles beim Alten: kein Gewicht, und der alte Filter endet beim Verlassen weiter bei .7.
    // Das kommt früh nach dem Laden: Jakob steht nur rund die ersten 30 s Spielzeit am Brunnen. Später fehlt der Ersatz, oder Jakob geht gerade weg.
    await page.evaluate(() => { const p = jettenburg.personen()[1]; jettenburg.versetze({ x: p.x, z: p.z - 3.35, yaw: Math.PI, pitch: 0 }); });
    await page.waitForFunction(() => jettenburg.gegenueber(1));
    await page.evaluate(() => jettenburg.benutze());
    const ersatz = await folgebild(spiel, VOLLES_NAHBILD);
    assert.equal(ersatz.winkel, 48);
    assert.equal(ersatz.gewicht, 0);
    assert.ok(ersatz.schaerfe > 1, 'alter Filter: ' + ersatz.schaerfe);
    const verlassen = await bilderNach(spiel, 9, true);
    for (const b of verlassen) {
      const anteil = (65 - b.winkel) / 17;   // vom freien Blick (65°) zum Ersatz (48°)
      assert.equal(b.gewicht, 0);
      assert.equal(b.schaerfe > 0, anteil > .7, 'Anteil ' + anteil + ': ' + b.schaerfe);
    }
    assert.ok(verlassen.some(b => b.film && b.winkel < 65 && b.schaerfe === 0), 'Bilder unter der Schwelle');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('Sparsame Fassung behält im Nahbild den bisherigen Filter', async () => {
  const spiel = await betrittFuerNahbild(4);
  try {
    await spiel.beginneGespraech(0);
    const nah = await folgebild(spiel, VOLLES_NAHBILD);
    assert.equal(nah.winkel, 33);
    assert.equal(nah.pfad, 'nachbearbeitung', 'hohe Qualität schaltet die Nachbearbeitung auch hier ein');
    assert.equal(nah.gewicht, 0);
    assert.equal(nah.schaerfe, nah.fokus);
    // In der üblichen Automatik läuft hier gar keine Nachbearbeitung.
    await spiel.stelle('quality', 'auto');
    const direkt = await folgebild(spiel);
    assert.deepEqual([direkt.film, direkt.pfad, direkt.gewicht], [true, 'direkt', 0]);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
