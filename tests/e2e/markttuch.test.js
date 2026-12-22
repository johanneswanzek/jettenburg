'use strict';
// Das Tuch über dem Brotstand. Eigene Datei, weil es im CI über drei Minuten dauert und das Zeitlimit je Datei gilt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

test('Ein Tuch über dem Brot: der Saum weht, die Bindungen halten, reduzierte Bewegung und Pause beruhigen ihn', async () => {
  const spiel = await oeffneSpiel();
  try {
    await spiel.betreten();
    const { page } = spiel;
    await page.evaluate(() => jettenburg.versetze({ x: -45.9, z: -16.3, yaw: -.965, pitch: .3 }));
    // Schreibt mit, ein Eintrag je Bild, `sekunden` Spielzeit lang. Mit `genug` endet die Aufnahme, sobald die Saummitte so weit gewandert ist.
    const schreibeMit = (sekunden, genug = Infinity) => page.evaluate(([dauer, weg]) => new Promise(fertig => {
      const ab = jettenburg.zustand().sceneTime, reihe = [];
      const weit = () => reihe.some(r => Math.hypot(...r.saum.map((w, i) => w - reihe.at(-1).saum[i])) >= weg);
      const schau = () => {
        reihe.push(jettenburg.markttuch());
        if (jettenburg.zustand().sceneTime - ab < dauer && !weit()) requestAnimationFrame(schau); else fertig(reihe);
      };
      requestAnimationFrame(schau);
    }), [sekunden, genug]);
    const weite = punkte => Math.max(...punkte.flatMap(a => punkte.map(b => Math.hypot(...a.map((w, i) => w - b[i])))));
    // Erst zwei Bilder am neuen Ort, damit die Böe nach der Entfernung wirkt.
    await schreibeMit(.2);
    const reihe = await schreibeMit(7);
    assert.equal(reihe[0].tuecher, 1, 'nur der Brotstand hat das neue Tuch');
    assert.equal(reihe[0].dreiecke, (await page.evaluate(() => jettenburg.fassung().sparsam)) ? 924 : 2904);
    assert.ok(weite(reihe.map(r => r.saum)) >= .05, 'die Saummitte bewegt sich: ' + weite(reihe.map(r => r.saum)));
    for (const i of [0, 1]) assert.ok(weite(reihe.map(r => r.bindungen[i])) < .001, 'Bindung ' + i + ' hält');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await schreibeMit(.2);
    const ruhig = await schreibeMit(1.5);
    assert.equal(weite(ruhig.map(r => r.saum)), 0, 'reduzierte Bewegung: der Saum steht');
    assert.ok(Math.abs(ruhig[0].saum[0] + 46.89) < .03, 'er hängt vor den Laternen: ' + ruhig[0].saum);
    await page.emulateMedia({ reducedMotion: null });
    assert.ok(weite((await schreibeMit(7, .05)).map(r => r.saum)) >= .05, 'danach weht er wieder');

    await spiel.pausieren();
    const [a, b] = await page.evaluate(() => new Promise(fertig => {
      const a = jettenburg.markttuch();
      let bilder = 6;
      const schau = () => --bilder ? requestAnimationFrame(schau) : fertig([a, jettenburg.markttuch()]);
      requestAnimationFrame(schau);
    }));
    assert.deepEqual(b, a, 'bei Pause steht das Tuch');
    await page.click('#start');
    await page.waitForFunction(() => jettenburg.zustand().playing);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
