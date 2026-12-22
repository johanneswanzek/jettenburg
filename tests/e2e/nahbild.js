'use strict';
// Gemeinsame Hilfen der Nahbild-Tests. Sie sind auf zwei Dateien verteilt, weil das Zeitlimit im CI je Datei gilt.
const { oeffneSpiel } = require('./harness.js');

// Betritt das Dorf in einem kleinen Fenster mit voller Bildqualität. „Dorf betreten“ liegt bei 320 × 180 unter der Fußzeile, die Eingabetaste wirkt trotzdem.
// Die Stimmen kommen leer an: Sonst beendet ihr Ende in Echtzeit das Gespräch, und wie viele Bilder es bekommt, hinge am Rechner.
async function betrittFuerNahbild(kerne) {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne });
  try {
    await spiel.page.route(/\/v\d+\.mp3$/, weg => weg.fulfill({ status: 200, contentType: 'audio/mpeg', body: '' }));
    await spiel.page.keyboard.press('Enter');
    await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
    await spiel.stelle('quality', 'high');
    return spiel;
  } catch (fehler) { await spiel.schliessen(); throw fehler; }
}
// Lässt Spielzeit verstreichen und liest danach Bild für Bild die Kamera und die Werte der Nachbearbeitung: ein Bild oder alle bis zum Ende der Kamerafahrt.
const bilderNach = (spiel, sekunden, bisEnde) => spiel.page.evaluate(([s, ganz]) => new Promise(fertig => {
  const bilder = [];
  let zuletzt = jettenburg.zustand().sceneTime;
  jettenburg.spule(s);
  const lies = () => {
    const z = jettenburg.zustand();
    if (z.sceneTime > zuletzt) { zuletzt = z.sceneTime; bilder.push({ t: z.t, film: z.film, ...jettenburg.kamerabild() }); }
    if (!bilder.length || ganz && bilder.at(-1).film) requestAnimationFrame(lies); else fertig(bilder);
  };
  requestAnimationFrame(lies);
}), [sekunden, bisEnde]);
const folgebild = async (spiel, sekunden = 0) => (await bilderNach(spiel, sekunden, false))[0];
// Mittlere Helligkeit der Zeichenfläche, gelesen im selben Bild, in dem das Spiel sie gemalt hat. Danach ist sie leer.
// Der Bildpuffer der Nachbearbeitung hat verkleinerte Stufen. Fehlen sie nach dem Anlegen, bleibt das Bild schwarz.
const helligkeit = spiel => spiel.page.evaluate(() => new Promise(fertig => requestAnimationFrame(() => {
  const g = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d');
  g.drawImage(document.getElementById('game'), 0, 0, 64, 36);
  const d = g.getImageData(0, 0, 64, 36).data;
  fertig(d.reduce((summe, w, i) => i % 4 < 3 ? summe + w : summe, 0) / (64 * 36 * 3));
})));
const VOLLES_NAHBILD = 2.4;   // Sekunden nach Beginn: Der Schnitt kommt spätestens nach 2,26.

module.exports = { betrittFuerNahbild, bilderNach, folgebild, helligkeit, VOLLES_NAHBILD };
