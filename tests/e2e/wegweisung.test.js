'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

test('Agnes weist bei der ersten Bitte mit der freien Hand zur Kirche', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180 });
  const { page, protokoll } = spiel;
  try {
    await page.route(/\/v\d+\.mp3$/, weg => weg.fulfill({ status: 200, contentType: 'audio/mpeg', body: '' }));
    await spiel.betreten();
    // Auf dem kürzesten Weg vom Start vor Agnes treten und sie ansprechen.
    await page.evaluate(async () => {
      const v = jettenburg.personen()[0], a = Math.atan2(-36 - v.x, -14 - v.z);
      jettenburg.versetze({ x: v.x + 1.8 * Math.sin(a), z: v.z + 1.8 * Math.cos(a), yaw: -a, pitch: 0 });
      await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
      jettenburg.benutze();
    });
    assert.equal(await page.evaluate(() => jettenburg.zustand().film && jettenburg.gespraech().zeile), 0, 'Agnes spricht die erste Zeile');
    const hand = sek => page.evaluate(sek => jettenburg.weisendeHand(sek), sek);
    const unten = await hand(.6), oben = await hand(1.5);
    assert.ok(unten.hoch < -.2, 'vor der Frage unten: ' + unten.hoch);
    assert.ok(oben.hoch > -.03, 'zur Frage auf Schulterhöhe: ' + oben.hoch);
    assert.ok(Math.abs(oben.grad) < 12, 'Hand weist ' + oben.grad + ' Grad neben die Kirche');
    // Wer weniger Bewegung wünscht, sieht die Geste nicht.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const still = await hand(1.7);
    assert.ok(still.hoch < -.1, 'mit weniger Bewegung unten: ' + still.hoch);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const danach = await hand(2.9);
    assert.ok(danach.hoch < -.1, 'beim warmen Laib wieder unten: ' + danach.hoch);
    assert.deepEqual(protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
