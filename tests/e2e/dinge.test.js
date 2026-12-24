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
    const { stand, orte, questorte, festes, gaeste } = await page.evaluate(() => ({ stand: jettenburg.dinge(), orte: jettenburg.orte(), questorte: jettenburg.erreichbar().ziele.filter(z => z.art === 'reihenort'), festes: jettenburg.reihenFestes(), gaeste: jettenburg.gaeste() }));
    assert.ok(stand.anzahl > 20000, stand.anzahl + ' Dinge');
    assert.ok(Object.keys(stand.arten).length >= 110, 'viele verschiedene Dinge: ' + Object.keys(stand.arten).length);
    assert.equal(stand.feste, stand.hindernisse, 'jedes feste Ding ist ein Hindernis');
    assert.deepEqual(stand.ausgelassen, [], 'von Hand gesetzte Szenen ohne freien Platz. Stelle in DINGPLAETZE ändern');
    for (const o of orte) {
      const nah = stand.szenen.filter(d => Math.hypot(d.x - o.x, d.z - o.z) < 25).length;
      assert.ok(nah >= 40, o.name + ': nur ' + nah + ' Dinge im Umkreis von 25 m');
    }
    assert.deepEqual(stand.szenen.filter(d => !d.auf && Math.abs(d.y - d.boden) > .02).map(d => d.ding), [], 'schwebt oder versinkt');
    assert.deepEqual(stand.szenen.filter(d => !d.auf && d.szene !== 'marktwagen' && (d.imHaus || d.aufWeg && d.szene !== 'wegkram')).map(d => d.szene + ' ' + d.ding), [], 'steht im Haus oder auf dem Weg');
    assert.deepEqual(stand.vorTuer, [], 'versperrt eine Tür');
    assert.ok(questorte.length >= 8, 'Orte der Questreihen');
    assert.deepEqual(questorte.flatMap(o => stand.szenen.filter(d => !d.auf && !['traufe', 'saum'].includes(d.szene) && Math.hypot(d.x - o.x, d.z - o.z) < 1).map(d => o.name + ': ' + d.ding)), [], 'liegt auf einem Ort einer Questreihe');
    assert.ok(festes.length >= 8 && gaeste.length >= 5, 'Schafe und Auftraggeber');
    assert.deepEqual([...festes, ...gaeste].flatMap(o => stand.szenen.filter(d => Math.hypot(d.x - o.x, d.z - o.z) < .7).map(d => (o.name || 'Fest') + ' ' + o.x + '/' + o.z + ': ' + d.szene + ' ' + d.ding)), [], 'steht in einem Schaf, Grenzstein oder Auftraggeber');
    assert.ok(stand.aufrufe > 5 && stand.dreiecke > 5000, 'am Startplatz sind Dinge zu sehen');
    // Harness-Vorgabe ist die sparsame Fassung: Kleines steckt in verschmolzenen Netzen (kleinkram.js).
    assert.ok(stand.verschmolzen > 5000, 'verschmolzene Dreiecke am Startplatz: ' + stand.verschmolzen);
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
    // Der Spieler steht mitten in einem Karren, den er noch nicht sehen kann.
    await spiel.page.evaluate(() => { const k = jettenburg.dinge().szenen.find(d => d.ding === 'karren'); jettenburg.versetze({ x: k.x, z: k.z }); window.netzDa = true; });
    await warte(spiel.page, 'da');
    const danach = await spiel.page.evaluate(() => jettenburg.dinge());
    assert.ok(danach.feste < danach.hindernisse && danach.feste >= danach.hindernisse - 3, 'alle sperren wieder, außer dem Karren um den Spieler: ' + danach.feste + ' von ' + danach.hindernisse);
    // Blick in eine freie Richtung, dann vorwärts.
    const von = await spiel.page.evaluate(() => {
      const { x, z } = jettenburg.zustand(), frei = (x, z) => { jettenburg.versetze({ x, z }); return !jettenburg.steheFest(); };
      const yaw = Array.from({ length: 24 }, (_, i) => i * Math.PI / 12).find(a => [.5, 1, 1.5, 2].every(d => frei(x - d * Math.sin(a), z - d * Math.cos(a))));
      jettenburg.versetze({ x, z, yaw });
      return { x, z, yaw };
    });
    assert.ok(von.yaw !== undefined, 'eine Richtung ist frei');
    await spiel.page.keyboard.down('KeyW');
    try {
      await spiel.page.waitForFunction(s => { const z = jettenburg.zustand(); return Math.hypot(z.x - s.x, z.z - s.z) > .8; }, von, { timeout: 90000 });
    } finally { await spiel.page.keyboard.up('KeyW'); }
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
