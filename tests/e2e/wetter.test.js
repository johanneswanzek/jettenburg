'use strict';
// Regen: Unter Dächern fällt keiner, er kostet fast nichts, und die volle Fassung übersetzt nachts im Regen jeden Shader.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const PLATZ = { x: -37.2, z: -17.6, yaw: -.841, pitch: -.02 }, BROTSTAND = { x: -47.6, z: -17, yaw: 1.57, pitch: 0 };

test('unter dem Tuch des Brotstands regnet es nicht, auf dem Platz schon, dazu kommt höchstens ein Zeichenaufruf', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 4 }), { page } = spiel;
  const unterDach = soll => page.waitForFunction(s => jettenburg.regen().unterDach === s && jettenburg.regen().karten > 0, soll, { timeout: 60000 });
  try {
    await spiel.betreten();
    assert.equal(await page.evaluate(() => jettenburg.regen().karten), 0, 'ohne Regen entsteht keine Höhenkarte');
    await page.evaluate(o => { jettenburg.setzeWetter('regen'); jettenburg.versetze(o); }, BROTSTAND);
    await unterDach(true);
    await page.evaluate(o => jettenburg.versetze(o), PLATZ);
    await unterDach(false);
    // In der Pause steht die Welt still, jede Wahl malt genau ein Bild.
    await page.evaluate(() => jettenburg.setzeWetter(null));
    await spiel.pausieren();
    const last = [];
    for (const art of ['klar', 'regen', 'klar', 'regen']) {
      await spiel.stelle('wetter', art);
      last.push(await page.evaluate(() => { const { dreiecke, aufrufe, sparsam } = jettenburg.zeichenlast(); return { dreiecke, aufrufe, sparsam, sichtbar: jettenburg.regen().sichtbar }; }));
    }
    const [, , klar, regen] = last;
    assert.deepEqual([klar.sparsam, klar.sichtbar, regen.sichtbar], [true, false, true]);
    assert.ok(regen.aufrufe - klar.aufrufe <= 1, 'Aufrufe: ' + klar.aufrufe + ' und ' + regen.aufrufe);
    assert.ok(regen.dreiecke - klar.dreiecke <= 600, 'Dreiecke: ' + klar.dreiecke + ' und ' + regen.dreiecke);
    assert.equal((await spiel.gespeichert()).settings.wetter, 'regen');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('volle Fassung: Regen in der Nacht läuft ohne Shaderfehler', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 8, zeitlimit: 120000 }), { page } = spiel;
  try {
    await spiel.betreten();
    const vorher = await page.evaluate(o => { jettenburg.versetze(o); jettenburg.setzeWetter('regen'); jettenburg.stelleUhr(23); return jettenburg.gezeichnet(); }, PLATZ);
    await page.waitForFunction(n => jettenburg.himmelBereit() && jettenburg.regen().karten > 0 && jettenburg.gezeichnet() > n + 2, vorher);
    assert.equal(await page.evaluate(() => jettenburg.licht().name), 'nacht');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
