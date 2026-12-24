'use strict';
// Stimmen hinter Hauswänden: Ein fremdes Zwiegespräch klingt um die Ecke leiser und dumpfer, ein eigenes Gespräch nie.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

test('Kirchenecke dämpft das Zwiegespräch von Konrad und Elsbeth', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    // Ohne Ton endet eine Zeile nur nach Spielzeit. Mit Ton endet sie in Echtzeit, bei langsamen Bildern vor der letzten Lesung.
    await spiel.page.route('**/v13.mp3', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: '' }));
    await spiel.page.keyboard.press('Enter');
    await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
    // Das erste Treffen der beiden beginnt bei t = 28 s. Der Spieler wartet südlich der Kirche.
    await spiel.page.evaluate(() => { jettenburg.versetze({ x: -11.8, z: 5 }); jettenburg.spule(27.5 - jettenburg.zustand().t); });
    // Solange die Schriftrolle des Auftrags offen ist, schweigen die Bewohner.
    await spiel.page.waitForFunction(() => { document.getElementById('questScroll')?.remove(); return jettenburg.stimme()?.zeile === 13; }, null, { timeout: 120000 });
    // Liest an einem Punkt nach zwei Bildern, damit das Spiel den Abstand neu gerechnet hat.
    const lies = (x, z) => spiel.page.evaluate(o => new Promise(fertig => {
      jettenburg.versetze(o);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const p = jettenburg.personen()[2];
        fertig({ ...jettenburg.stimme(), abstand: Math.hypot(p.x - o.x, p.z - o.z), fest: jettenburg.steheFest() });
      }));
    }), { x, z });
    const frei = await lies(-11.8, 5), ecke = await lies(-11.2, 3.55), wieder = await lies(-11.8, 5);
    for (const o of [frei, ecke, wieder]) { assert.equal(o.zeile, 13); assert.equal(o.fest, false, JSON.stringify(o)); }
    assert.ok(Math.abs(frei.abstand - ecke.abstand) < .3, frei.abstand + ' und ' + ecke.abstand);
    assert.deepEqual([frei.gedaempft, ecke.gedaempft, wieder.gedaempft], [false, true, false], JSON.stringify([frei, ecke]));
    assert.ok(frei.frequenz > 5000, 'frei: ' + frei.frequenz);
    assert.equal(ecke.frequenz, 1800);
    assert.ok(ecke.pegel < .55 * frei.pegel && ecke.pegel > .35 * frei.pegel, ecke.pegel + ' zu ' + frei.pegel);
    // Ein selbst begonnenes Gespräch bleibt klar und mittig.
    await spiel.page.evaluate(() => jettenburg.ueberspringe());
    await spiel.beginneGespraech(2, { anhalten: true });
    const eigen = await spiel.page.evaluate(() => jettenburg.stimme());
    assert.deepEqual([eigen.gedaempft, eigen.frequenz, eigen.pan], [false, 14700, 0]);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('fehlende oder kaputte Aufnahme hält kein Gespräch auf, der Text bleibt lesbar', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    await spiel.page.route('**/v0.mp3', r => r.fulfill({ status: 404, body: '' }));
    await spiel.page.route('**/v1.mp3', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: 'kein Ton' }));
    await spiel.betreten();
    for (const [stufe, person, anfang] of [[0, 0, 'He, wart mal!'], [1, 2, 'Ah, das riecht gut!']]) {
      const gespraech = await spiel.beginneGespraech(person);
      assert.ok(gespraech.sprecher, 'Stufe ' + stufe);
      assert.ok(gespraech.text.startsWith(anfang), gespraech.text);
      await spiel.page.waitForFunction(s => { jettenburg.spule(.5); return jettenburg.zustand().stage === s; }, stufe + 1, { timeout: 120000 });
    }
    assert.deepEqual(spiel.protokoll.fehler.filter(f => !/404/.test(f)), []);
  } finally { await spiel.schliessen(); }
});
