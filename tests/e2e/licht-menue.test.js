'use strict';
// Lichtwahl im Menü „Steuerung & Klang“. Eigene Datei, weil licht.test.js sonst über das Zeitlimit von 10 Minuten je Datei läuft.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');
const { STIMMUNGEN } = require('../../src/lichtstimmung.js');

const nah = (a, b, toleranz = 1e-3) => Math.abs(a - b) <= toleranz;

// Licht und Dunst stehen auf den Werten der Stimmung. `liest` belegt, dass der Shader der Himmelskugel den gemeinsamen Wert benutzt.
async function pruefeWahl(spiel, name) {
  const { licht, dunst, feld } = await spiel.page.evaluate(() => ({ licht: jettenburg.licht(), dunst: jettenburg.luft(), feld: document.getElementById('licht').value }));
  const soll = STIMMUNGEN[name], laenge = Math.hypot(...soll.sonneVersatz);
  assert.equal(feld, name, 'Auswahlfeld');
  assert.equal(licht.name, name);
  assert.equal(licht.sonneFarbe, soll.sonneFarbe, 'Farbe der Sonne');
  assert.ok(nah(licht.sonneStaerke, soll.sonneStaerke), 'Stärke der Sonne');
  soll.sonneVersatz.forEach((v, i) => {
    assert.ok(nah(licht.sonne[i], v), 'Sonnenversatz ' + 'xyz'[i] + ': ' + licht.sonne[i] + ' statt ' + v);
    assert.ok(nah(dunst.sonne['xyz'[i]], v / laenge), 'Dunst ' + 'xyz'[i] + ': ' + dunst.sonne['xyz'[i]] + ' statt ' + v / laenge);
  });
  assert.equal(dunst.liest, true, 'der Shader der Himmelskugel liest die Sonne des Dunstes');
}

test('Licht im Menü: Wahl, Dunst, Spielstand und Vorrang der Adresse', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
  const gespeichert = async () => (await spiel.gespeichert()).settings.licht;
  try {
    await spiel.betreten();
    await spiel.pausieren();
    // Eine andere Bildqualität leert die Zeichenfläche. In der Pause wird das stehende Bild sofort neu gemalt.
    const hell = await spiel.page.evaluate(() => {
      const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const mitte = () => {
        probe.clearRect(0, 0, 16, 16); probe.drawImage(document.getElementById('game'), 0, 0, 16, 16);
        return probe.getImageData(0, 0, 16, 16).data.reduce((s, v, i) => i % 4 < 3 ? s + v : s, 0) / 768;
      };
      const feld = document.getElementById('quality'), vorher = feld.value, werte = {};
      feld.value = 'low'; feld.dispatchEvent(new Event('change', { bubbles: true })); werte.bildqualitaet = mitte();
      feld.value = vorher; feld.dispatchEvent(new Event('change', { bubbles: true }));
      return werte;
    });
    for (const [weg, wert] of Object.entries(hell)) assert.ok(wert > 20, weg + ': das Bild in der Pause ist leer (Helligkeit ' + wert + ')');
    // Das Bild des Abendhimmels lädt erst beim Wechsel. Kommt es später, malt die Pause noch einmal.
    let freigeben;
    const gehalten = new Promise(f => { freigeben = f; });
    await spiel.page.route('**/himmel_abend.webp', async route => { await gehalten; await route.continue(); });
    // Der Lader von three.js legt je Ladevorgang ein img-Element an. Gezählt werden die für den Abendhimmel.
    await spiel.page.evaluate(() => {
      const echt = document.createElementNS;
      window.bilder = [];
      document.createElementNS = function (...a) { const e = echt.apply(this, a); if (a[1] === 'img') window.bilder.push(e); return e; };
    });
    // Hin und zurück, solange das Bild noch lädt: Es wird trotzdem nur einmal geholt und verarbeitet.
    await spiel.stelle('licht', 'abend');
    await spiel.stelle('licht', 'nachmittag');
    await spiel.stelle('licht', 'abend');
    assert.equal(await spiel.page.evaluate(() => window.bilder.filter(b => b.src.includes('himmel_abend')).length), 1, 'das Himmelsbild lädt nur einmal');
    const gemalt = await spiel.page.evaluate(() => jettenburg.gezeichnet());
    freigeben();
    await spiel.page.waitForFunction(vorher => jettenburg.gezeichnet() > vorher && jettenburg.luft().bild.startsWith('himmel_abend'), gemalt);
    await pruefeWahl(spiel, 'abend');
    assert.equal(await gespeichert(), 'abend');
    await spiel.neuLaden();
    await pruefeWahl(spiel, 'abend');

    // Ein Link mit ?licht= gilt, überschreibt aber die eigene Wahl nicht.
    const { page } = spiel;
    await page.goto(new URL('?licht=nachmittag', page.url()).href, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 180000 });
    await spiel.betreten();
    await spiel.pausieren();
    await pruefeWahl(spiel, 'nachmittag');
    assert.equal(await gespeichert(), 'abend');

    await spiel.stelle('licht', 'abend');
    await spiel.stelle('licht', 'nachmittag');
    assert.equal(await gespeichert(), 'nachmittag');
    await pruefeWahl(spiel, 'nachmittag');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
