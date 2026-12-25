'use strict';
// Misst im laufenden Spiel, ob das Bild in einem Übergang der Tageszeiten springt. Gemeinsam für tageslauf-bild und tageslauf-morgen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');
const { lichtZur } = require('../../src/tageszeit.js');
const BLICK = require('../../tools/referenzansichten.json').find(a => a.name === 'dorfbrunnen-nah');

// Uhrzeit, zu der der Übergang [ab, bis] den genannten Anteil erreicht hat.
function stundeBei(ab, bis, anteil) {
  let a = ab, b = bis;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (lichtZur(m).anteil < anteil && m < bis) a = m; else b = m; }
  return a;
}
// 24 Bilder mit je einer Sekunde Spielzeit dazwischen. Je Bild die mittlere Helligkeit von 16 × 9 Kacheln.
async function messe(page, stunde) {
  await page.evaluate(h => jettenburg.stelleUhr(h, 1, true), stunde - 6 / 120);
  await page.waitForFunction(() => jettenburg.himmelBereit(), null, { timeout: 90000 });
  return page.evaluate(() => new Promise((fertig, fehler) => {
    const probe = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }).getContext('2d', { willReadFrequently: true });
    const bilder = [], { karten: vorher, stunde: anfang } = jettenburg.uhr();
    // Der Rückruf hängt hinter der Schleife des Spiels und liest deshalb das Bild, das sie gerade gemalt hat.
    const schritt = () => {
      try {
        probe.drawImage(document.getElementById('game'), 0, 0, 320, 180);
        const { data } = probe.getImageData(0, 0, 320, 180), kacheln = new Array(144).fill(0);
        for (let i = 0; i < data.length; i += 4) { const n = i / 4, x = n % 320, y = (n - x) / 320; kacheln[(y / 20 | 0) * 16 + (x / 20 | 0)] += (data[i] + data[i + 1] + data[i + 2]) / 1200; }
        bilder.push(kacheln);
        if (bilder.length === 25) return fertig({ bilder: bilder.slice(1), karten: jettenburg.uhr().karten - vorher });
        // Die Schleife des Spiels rückt die Uhr je Bild selbst ein Stück. Gerechnet wird nur der Rest bis zur vollen Sekunde, sonst hinge die Messung an der Bildrate.
        jettenburg.rechne(Math.max(0, bilder.length - (jettenburg.uhr().stunde - anfang) * 120));
        requestAnimationFrame(schritt);
      } catch (grund) { fehler(grund); }
    };
    requestAnimationFrame(schritt);
  }));
}
const median = werte => [...werte].sort((a, b) => a - b)[werte.length >> 1];

// uebergaenge: [ab, bis] in Stunden. Der Median über die Kacheln übergeht gehende Personen.
function pruefeUebergaenge(titel, uebergaenge) {
  test(titel, async () => {
    const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 4, uhrLaeuft: true });
    try {
      await spiel.betreten();
      // Feste Qualität: Unter „auto“ wechselt das Spiel auf langsamen Rechnern mitten in der Messung die Auflösung. Das allein ändert das Bild um bis zu 80 % der Grenze.
      await spiel.page.evaluate(({ x, z, yaw, pitch }) => { const wahl = document.getElementById('quality'); wahl.value = 'low'; wahl.onchange(); jettenburg.setzeWetter('klar'); jettenburg.versetze({ x, z, yaw, pitch }); }, BLICK);
      const maengel = [];
      for (const [ab, bis] of uebergaenge) for (const anteil of [.25, .5, .75]) {
        const stunde = stundeBei(ab, bis, anteil), { bilder, karten } = await messe(spiel.page, stunde), wo = stunde.toFixed(2) + ' Uhr';
        if (karten < 1) maengel.push(wo + ': keine neue Umgebungskarte');
        let hell = 0;
        for (let i = 1; i < bilder.length; i++) {
          const mittel = bilder[i - 1].reduce((s, v) => s + v, 0) / 144, sprung = median(bilder[i].map((v, k) => Math.abs(v - bilder[i - 1][k])));
          hell = Math.max(hell, sprung / Math.max(1, .015 * mittel));
          if (sprung > Math.max(1, .015 * mittel)) maengel.push(wo + ', Bild ' + i + ': ' + sprung.toFixed(2) + ' bei Helligkeit ' + mittel.toFixed(1));
        }
        console.log(wo + ': größter Sprung ' + Math.round(100 * hell) + ' % der Grenze, neue Karten ' + karten);
      }
      assert.deepEqual(maengel, []);
      assert.deepEqual(spiel.protokoll.fehler, []);
    } finally { await spiel.schliessen(); }
  });
}
module.exports = { pruefeUebergaenge };
