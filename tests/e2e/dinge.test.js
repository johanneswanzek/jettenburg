'use strict';
// Dorfdinge: laden nach dem Start, beleben jeden Ort und stehen niemandem im Weg. Ohne Netz bleiben keine unsichtbaren Hindernisse.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const warte = (page, stand) => page.waitForFunction(s => jettenburg.dinge().stand === s, stand, { timeout: 120000 });

test('Dorfdinge stehen im ganzen Dorf, auf dem Boden und frei von Häusern, Türen und Wegen', async () => {
  const spiel = await oeffneSpiel({ breite: 480, hoehe: 270 });
  try {
    const { page, protokoll } = spiel;
    await spiel.betreten();
    await warte(page, 'da');
    const { stand, orte } = await page.evaluate(() => ({ stand: jettenburg.dinge(), orte: jettenburg.orte() }));
    assert.ok(stand.anzahl > 2000, stand.anzahl + ' Dinge');
    assert.ok(Object.keys(stand.arten).length >= 80, 'viele verschiedene Dinge: ' + Object.keys(stand.arten).length);
    assert.equal(stand.feste, stand.hindernisse, 'jedes feste Ding ist ein Hindernis');
    assert.deepEqual(stand.ausgelassen, [], 'von Hand gesetzte Szenen ohne freien Platz. Stelle in PLAETZE ändern');
    for (const o of orte) {
      const nah = stand.szenen.filter(d => Math.hypot(d.x - o.x, d.z - o.z) < 25).length;
      assert.ok(nah >= 8, o.name + ': nur ' + nah + ' Dinge im Umkreis von 25 m');
    }
    assert.deepEqual(stand.szenen.filter(d => !d.auf && Math.abs(d.y - d.boden) > .02).map(d => d.ding), [], 'schwebt oder versinkt');
    assert.deepEqual(stand.szenen.filter(d => !d.auf && d.szene !== 'marktwagen' && (d.imHaus || d.aufWeg)).map(d => d.szene + ' ' + d.ding), [], 'steht im Haus oder auf dem Weg');
    assert.deepEqual(stand.vorTuer, [], 'versperrt eine Tür');
    assert.ok(stand.aufrufe > 5 && stand.dreiecke > 5000, 'am Startplatz sind Dinge zu sehen');
    assert.equal(stand.alte, 0, 'alte Fässer, Kisten, Körbe, Krüge und Eimer tragen die neuen Formen');
    assert.deepEqual(protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('Ohne Formen bleiben keine unsichtbaren Hindernisse, das Spiel läuft weiter und stellt sie später auf', async () => {
  // Der Riegel sitzt vor dem ersten Skript der Seite.
  const spiel = await oeffneSpiel({ breite: 480, hoehe: 270, nurStart: true, ohneBild: true, vorab: () => {
    const hole = window.fetch;
    window.fetch = (adresse, ...rest) => String(adresse).includes('dinge.bin') && !window.netzDa ? Promise.reject(new TypeError('kein Netz')) : hole(adresse, ...rest);
  } });
  try {
    await spiel.betreten();
    await warte(spiel.page, 'fehlt');
    const stand = await spiel.page.evaluate(() => jettenburg.dinge());
    assert.equal(stand.feste, 0);
    assert.ok(stand.alte > 0, 'die alten Formen bleiben stehen');
    assert.equal((await spiel.zustand()).playing, true);
    await spiel.page.evaluate(() => { window.netzDa = true; });
    await warte(spiel.page, 'da');
    const danach = await spiel.page.evaluate(() => jettenburg.dinge());
    assert.equal(danach.feste, danach.hindernisse, 'jedes feste Ding sperrt wieder');
  } finally { await spiel.schliessen(); }
});

test('Die Dorfdinge laden erst nach dem Startknopf, auch wenn man im Menü bleibt', async () => {
  const spiel = await oeffneSpiel({ breite: 160, hoehe: 90, kerne: 4, nurStart: true, ohneBild: true, vorab: () => {
    const hole = window.fetch;
    window.fetch = (adresse, ...rest) => {
      if (String(adresse).includes('dinge.bin')) window.zuFrueh = document.getElementById('start').disabled;
      return hole(adresse, ...rest);
    };
  } });
  try {
    await warte(spiel.page, 'da');
    assert.equal(await spiel.page.evaluate(() => window.zuFrueh), false, 'lädt vor dem Startknopf');
    assert.equal((await spiel.zustand()).playing, false);
  } finally { await spiel.schliessen(); }
});
