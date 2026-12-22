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
