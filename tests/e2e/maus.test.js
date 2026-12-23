'use strict';
// Die Maus am Rathaus: abzeichnen, im Auftragsbuch wiederfinden, neu laden, neu beginnen. Eine eigene Datei, weil jedes Neuladen
// Zeit kostet und spielstand.test.js sonst im CI das Zeitlimit je Datei reißt.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

test('Die Maus am Rathaus', async () => {
  const { page } = spiel;
  const ANGEBOT = 'Ritzung abzeichnen';
  const TUER = { x: -15.445, z: -22.624, yaw: .883, pitch: .102 };
  const angebot = () => page.evaluate(() => jettenburg.nah()?.aktion ?? null);
  const stelle = async ort => {
    await page.evaluate(o => jettenburg.versetze(o), ort);
    await page.waitForFunction(a => jettenburg.nah()?.aktion === a, ANGEBOT);
  };
  // Wartet auf ein gerechnetes Bild statt auf Zeit: Erst dann ist das Angebot neu bestimmt.
  const nachBild = async ort => {
    const t0 = await page.evaluate(o => { if (o) jettenburg.versetze(o); return jettenburg.zustand().t; }, ort);
    await page.waitForFunction(t => jettenburg.zustand().t > t, t0);
  };
  const eintraege = async () => {
    let anzahl;
    for (let k = 0; k < 2; k++) {
      await page.evaluate(() => document.getElementById('log').click());
      anzahl = await page.evaluate(() => document.querySelectorAll('#eintraege .fund').length);
      await page.evaluate(() => document.querySelector('dialog[open] .close').click());
    }
    return anzahl;
  };
  const stand = () => page.evaluate(() => { const z = jettenburg.zustand(); return { stage: z.stage, stationen: jettenburg.auftraege().stationen, mausfund: z.mausfund }; });

  await spiel.speichere(JSON.stringify({ v: 1, settings: {}, progress: { stage: 0, done: [], player: TUER } }));
  await spiel.neuLaden();
  await spiel.betreten();
  await nachBild({ x: -15.531, z: -24.577, yaw: 1.65, pitch: .106 });
  assert.notEqual(await angebot(), ANGEBOT, 'von vorn gibt es nichts abzuzeichnen');
  await stelle({ x: -15.138, z: -26.492, yaw: 2.417, pitch: .075 });
  await stelle(TUER);
  assert.equal(await eintraege(), 0);

  const vorher = await stand();
  await page.evaluate(() => jettenburg.benutze());
  assert.deepEqual(await stand(), { ...vorher, mausfund: true }, 'nur der Fund ändert sich');
  assert.equal((await spiel.gespeichert()).progress.mausfund, true, 'er steht sofort im Speicher');
  await nachBild();
  assert.notEqual(await angebot(), ANGEBOT, 'kein zweites Angebot');
  assert.equal(await eintraege(), 1);

  await spiel.pausieren();
  await spiel.neuLaden();
  await spiel.betreten();
  assert.equal((await stand()).mausfund, true);
  assert.equal(await eintraege(), 1, 'auch nach dem Neuladen');

  await spiel.pausieren();
  await page.click('#fresh');
  await page.waitForFunction(() => document.getElementById('neustart').open);
  await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing && !document.getElementById('hud').hidden);
  assert.equal((await stand()).mausfund, false);
  assert.equal(await eintraege(), 0, '„Neu beginnen“ löscht den Fund');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
