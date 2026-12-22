'use strict';
// Hintergrundunschärfe im Nahbild des Gesprächs: Schnitt, Ausklang, Abbruch, direkter Bildweg und reduzierte Bewegung.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { betrittFuerNahbild, bilderNach, folgebild, helligkeit, VOLLES_NAHBILD } = require('./nahbild.js');

test('Gegenschnitt trennt Agnes vom Markt', async () => {
  const spiel = await betrittFuerNahbild(8);
  try {
    const { page } = spiel;
    // Halbtotale, Schnitt, Nahbild.
    await spiel.beginneGespraech(0);
    const halbtotale = await folgebild(spiel, 1);
    assert.equal(halbtotale.winkel, 42);
    assert.equal(halbtotale.gewicht, 0, 'vor dem Schnitt');
    assert.ok(halbtotale.schaerfe > 2, 'der alte Filter arbeitet in der Halbtotale weiter: ' + halbtotale.schaerfe);
    const nah = await folgebild(spiel, VOLLES_NAHBILD - 1);
    assert.equal(nah.winkel, 33);
    assert.equal(nah.pfad, 'nachbearbeitung');
    assert.equal(nah.gewicht, 1, 'der Schnitt übernimmt sofort das volle Gewicht');
    assert.ok(nah.fokus > .5 && nah.fokus < 1.5, 'Fokus auf dem Gesicht: ' + nah.fokus);
    assert.equal(nah.schaerfe, nah.fokus);
    const nahHell = await helligkeit(spiel);
    assert.ok(nahHell > 20, 'Nahbild ist gemalt, Helligkeit ' + nahHell);
    assert.ok(Math.hypot(...nah.ort.map((w, i) => w - halbtotale.ort[i])) > .5, 'die Kamera hat geschnitten');

    // Die Zeile läuft aus. Das Gewicht fällt über 0,42 s ohne Sprung, auch nicht bei .7, wo der alte Filter endet.
    const ausklang = [nah, ...await bilderNach(spiel, 4, true)];
    const start = ausklang[1].t;
    for (let i = 1; i < ausklang.length; i++) {
      const rest = Math.max(0, 1 - (ausklang[i].t - start) / .42), soll = rest * rest * (3 - 2 * rest);
      assert.ok(Math.abs(ausklang[i].gewicht - soll) < 1e-6, 'Bild ' + i + ' nach ' + (ausklang[i].t - start) + ' s: Gewicht ' + ausklang[i].gewicht + ' statt ' + soll);
      assert.equal(ausklang[i].schaerfe > 0, soll > 0, 'der Fokus bleibt bis zum Ende: Bild ' + i);
    }
    assert.ok(ausklang.filter(b => b.gewicht > 0 && b.gewicht <= .7).length >= 2, 'Zwischenwerte unter der alten Schwelle: ' + ausklang.map(b => b.gewicht.toFixed(2)));
    const ende = ausklang.at(-1);
    assert.deepEqual([ende.film, ende.fokus, ende.gewicht], [false, 0, 0]);

    // Das nächste Gespräch beginnt ohne den alten Fokus. Überspringen löscht Fokus und Gewicht mit dem nächsten Bild.
    await spiel.beginneGespraech(0);
    const zweites = await folgebild(spiel);
    assert.deepEqual([zweites.film, zweites.fokus, zweites.gewicht], [true, 0, 0]);
    assert.equal((await folgebild(spiel, VOLLES_NAHBILD)).gewicht, 1);
    // Ohne Nachbearbeitung zeichnet das Spiel im selben Nahbild direkt.
    await spiel.stelle('quality', 'low');
    const direkt = await folgebild(spiel);
    assert.deepEqual([direkt.film, direkt.pfad, direkt.schaerfe, direkt.gewicht], [true, 'direkt', 0, 0]);
    await spiel.stelle('quality', 'high');
    assert.equal((await folgebild(spiel)).gewicht, 1);
    await page.evaluate(() => jettenburg.ueberspringe());
    const abbruch = await folgebild(spiel);
    assert.deepEqual([abbruch.film, abbruch.fokus, abbruch.schaerfe, abbruch.gewicht], [false, 0, 0, 0]);

    // Mit reduzierter Bewegung gibt es keinen Schnitt und kein Gewicht.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await spiel.beginneGespraech(0);
    const ruhig = await folgebild(spiel, VOLLES_NAHBILD);
    assert.deepEqual([ruhig.film, ruhig.winkel, ruhig.gewicht], [true, 42, 0]);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
