'use strict';
// Lichtstimmung: ohne Angabe gilt der Nachmittag, mit ?licht=abend die tiefe, warme Sonne. Ein Browser je Stimmung.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');
const { STIMMUNGEN } = require('../../src/lichtstimmung.js');

const nah = (a, b, toleranz = 1e-3) => Math.abs(a - b) <= toleranz;

// Der Glanz im Wasser kommt aus derselben Richtung wie das Sonnenlicht.
function pruefeRichtung(licht) {
  const laenge = Math.hypot(...licht.sonne);
  licht.sonne.forEach((v, i) => assert.ok(nah(licht.sonneRichtung[i], v / laenge, .01), 'Sonnenglanz ' + 'xyz'[i] + ': ' + licht.sonneRichtung[i] + ' statt ' + v / laenge));
}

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
    soll.sonneVersatz.forEach((v, i) => assert.ok(nah(licht.sonne[i], v), 'Sonnenversatz ' + 'xyz'[i] + ': ' + licht.sonne[i] + ' statt ' + v));
    pruefeRichtung(licht);
    assert.deepEqual(spiel.protokoll.fehler, [], 'Konsole bleibt frei von Fehlern');
    return licht;
  } finally { await spiel.schliessen(); }
}

test('ohne Angabe gilt der Nachmittag', async () => { await pruefe('', 'nachmittag'); });
test('?licht=abend setzt Sonne, Belichtung und Nebel des Abends', async () => { await pruefe('?licht=abend', 'abend'); });

test('Sonnenglanz im Wasser folgt dem Lichtwechsel', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
  try {
    await spiel.betreten();
    // Der Ortswechsel führt die Sonne nach. Erst danach steht sie an der Stelle der neuen Stimmung.
    const { unbekannt, vorher, nachher, abend } = await spiel.page.evaluate(() => {
      const vorher = jettenburg.licht().sonneRichtung;
      const unbekannt = jettenburg.setzeLicht('gibtesnicht'), nachher = jettenburg.licht().sonneRichtung;
      jettenburg.setzeLicht('abend');
      jettenburg.besuche(2);
      return { unbekannt, vorher, nachher, abend: jettenburg.licht() };
    });
    assert.equal(unbekannt, false);
    assert.deepEqual(nachher, vorher, 'ein unbekannter Name lässt die Richtung stehen');
    assert.equal(abend.name, 'abend');
    assert.ok(!nah(abend.sonneRichtung[1], vorher[1], .1), 'die Sonne steht am Abend tiefer');
    STIMMUNGEN.abend.sonneVersatz.forEach((v, i) => assert.ok(nah(abend.sonne[i], v), 'die Sonne ist nachgeführt'));
    pruefeRichtung(abend);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
