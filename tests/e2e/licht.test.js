'use strict';
// Lichtstimmung: ohne Angabe gilt der Nachmittag, mit ?licht=abend die tiefe, warme Sonne. Ein Browser je Stimmung.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');
const { STIMMUNGEN } = require('../../src/lichtstimmung.js');

const nah = (a, b, toleranz = 1e-3) => Math.abs(a - b) <= toleranz;

async function pruefe(abfrage, name) {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360, abfrage });
  try {
    await spiel.betreten();
    // Die Sonne wird beim Betreten und nach jeder Strecke von 8 Metern nachgeführt. Der Versatz bleibt in jedem Fall der der Stimmung.
    await spiel.page.evaluate(() => jettenburg.besuche(2));
    const soll = STIMMUNGEN[name];
    const licht = await spiel.page.evaluate(() => jettenburg.licht());
    assert.equal(licht.name, name);
    assert.equal(licht.sonneFarbe, soll.sonneFarbe, 'Farbe der Sonne');
    assert.ok(nah(licht.sonneStaerke, soll.sonneStaerke), 'Stärke der Sonne');
    assert.ok(nah(licht.belichtung, soll.belichtung), 'Belichtung');
    assert.ok(nah(licht.nebelDichte, soll.nebelDichte, 1e-6), 'Nebeldichte');
    assert.equal(licht.umgebung, true, 'Himmelslicht (scene.environment) ist nach dem Laden gesetzt');
    soll.sonneVersatz.forEach((v, i) => assert.ok(nah(licht.sonne[i], v), 'Sonnenversatz ' + 'xyz'[i] + ': ' + licht.sonne[i] + ' statt ' + v));
    assert.deepEqual(spiel.protokoll.fehler, [], 'Konsole bleibt frei von Fehlern');
    return licht;
  } finally { await spiel.schliessen(); }
}

test('ohne Angabe gilt der Nachmittag', async () => { await pruefe('', 'nachmittag'); });
test('?licht=abend setzt Sonne, Belichtung und Nebel des Abends', async () => { await pruefe('?licht=abend', 'abend'); });

// Helligkeit des fertigen Bildes: Mittelwert und Anteil reinweißer Bildpunkte. Gelesen wird die Zeichenfläche im selben Bild, in dem
// das Spiel sie gemalt hat, denn danach ist sie leer. Eine Aufnahme von Playwright wartet auf viele Bilder und überschreitet ohne
// Grafikkarte auf einem langsamen Rechner ihre 30 Sekunden. Vorher vergehen einige Bilder, weil die Schatten nur in jedem vierten neu entstehen.
async function bildwerte(spiel) {
  const png = await spiel.page.evaluate(() => new Promise(fertig => {
    let offen = 8;
    const naechstes = () => {
      if (--offen > 0) requestAnimationFrame(naechstes);
      else fertig(document.getElementById('game').toDataURL('image/png'));
    };
    requestAnimationFrame(naechstes);
  }));
  return spiel.page.evaluate(async daten => {
    const bild = new Image(); bild.src = daten; await bild.decode();
    const c = document.createElement('canvas'); c.width = bild.width; c.height = bild.height;
    const g = c.getContext('2d'); g.drawImage(bild, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let summe = 0, weiss = 0;
    for (let i = 0; i < d.length; i += 4) { summe += d[i] + d[i + 1] + d[i + 2]; if (Math.min(d[i], d[i + 1], d[i + 2]) >= 253) weiss++; }
    return { mittel: summe / (d.length / 4 * 3), weiss: weiss / (d.length / 4) };
  }, png);
}

test('sparsame Fassung: Der Himmel brennt nicht aus, und das Himmelslicht übersteht einen Kontextverlust', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360, kerne: 4 });
  try {
    await spiel.betreten();
    assert.equal(await spiel.page.evaluate(() => jettenburg.fassung().sparsam), true);
    await spiel.page.evaluate(() => {
      const q = document.getElementById('quality'); q.value = 'low'; q.onchange();
      jettenburg.foto(true); jettenburg.besuche(0);
    });
    await spiel.page.waitForTimeout(1500);
    const vorher = await bildwerte(spiel);
    assert.ok(vorher.mittel > 20, 'die Zeichenfläche ist gemalt, Helligkeit ' + vorher.mittel);
    assert.ok(vorher.weiss < .01, 'reinweißer Anteil mit Blick zur Sonne: ' + vorher.weiss);
    await spiel.page.evaluate(() => new Promise(fertig => {
      const c = document.getElementById('game'), e = c.getContext('webgl2').getExtension('WEBGL_lose_context');
      c.addEventListener('webglcontextrestored', () => fertig(), { once: true });
      c.addEventListener('webglcontextlost', () => setTimeout(() => e.restoreContext(), 100), { once: true });
      e.loseContext();
    }));
    await spiel.page.waitForTimeout(4000);
    const nachher = await bildwerte(spiel);
    assert.ok(Math.abs(nachher.mittel - vorher.mittel) < 6, 'Helligkeit ' + vorher.mittel + ' wird nach dem Kontextverlust ' + nachher.mittel);
  } finally { await spiel.schliessen(); }
});
