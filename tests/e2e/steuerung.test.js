'use strict';
// Gehen und Kamera am Rechner und mit dem Gamepad: Anlauf, Wippen, ruhige Kamera, Empfindlichkeit, Speichern der Einstellungen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneSpiel({ vorab: () => { window.pad = null; navigator.getGamepads = () => [window.pad]; } }); await spiel.betreten(); });
after(() => spiel?.schliessen());

// Freie Wiese am Südrand, dort stehen keine Dorfdinge: `sekunden` Spielzeit lang vorwärts, je Bild ein Messwert.
const laufe = (tasten, sekunden) => spiel.page.evaluate(([codes, s]) => new Promise(fertig => {
  jettenburg.versetze({ x: 100, z: 340, yaw: 0, pitch: 0 });
  const druck = art => codes.forEach(code => window.dispatchEvent(new KeyboardEvent(art, { code })));
  druck('keydown');
  const werte = [], ab = jettenburg.zustand().t;
  const miss = () => {
    const z = jettenburg.zustand(), g = jettenburg.gang();
    werte.push({ t: z.t - ab, hoehe: z.kameraHoehe, winkel: jettenburg.kamerabild().winkel, ...g });
    if (z.t - ab < s) requestAnimationFrame(miss); else { druck('keyup'); fertig(werte); }
  };
  requestAnimationFrame(miss);
}), [tasten, sekunden]);
const spanne = (w, k) => Math.max(...w.map(o => o[k])) - Math.min(...w.map(o => o[k]));

test('Gehen und Laufen: rascher Antritt, der Lauf baut sich auf, die Kamera lebt', async () => {
  const w = await laufe(['ShiftLeft', 'KeyW'], 2.4), ende = w.at(-1);
  assert.ok(ende.tempo > 4.3 && ende.tempo < 4.8, 'Lauftempo ' + ende.tempo);
  assert.ok(w.find(o => o.t > .15).tempo > 1.2, 'der erste Schritt kommt sofort');
  assert.ok(w.filter(o => o.t < .3).every(o => o.tempo < 4), 'der Lauf baut sich auf');
  assert.ok(ende.weite > 3, 'das Bild weitet sich beim Laufen');
  assert.ok(spanne(w, 'hoehe') > .02, 'die Kamera wippt');
  await spiel.page.waitForFunction(() => jettenburg.gang().tempo < .02 && jettenburg.gang().weite === 0, null, { timeout: 120000 });
});

const ruhig = async text => {
  const w = await laufe(['ShiftLeft', 'KeyW'], 1.6);
  assert.ok(w.at(-1).tempo > 4, text + ': gelaufen wird trotzdem');
  assert.ok(spanne(w, 'hoehe') < 1e-6, text + ': kein Wippen');
  assert.ok(w.every(o => !o.rollen && !o.nicken && !o.weite && o.winkel === w[0].winkel && o.federn.every(f => !f)), text + ': keine Kamerabewegung');
};
test('verringerte Bewegung im System nimmt Wippen, Neigung und Weitung heraus', async () => {
  await spiel.page.emulateMedia({ reducedMotion: 'reduce' });
  await ruhig('System');
  const h = await spiel.page.evaluate(() => { jettenburg.spieleHandlung('klopfen', null, .02); return [jettenburg.handlung().kontakt, jettenburg.gang().federn]; });
  assert.deepEqual(h, [true, [0, 0, 0]], 'die Hand steht sofort in ihrer Haltung, ohne Stoß auf die Kamera');
  await spiel.page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('„Kamerabewegung: Ruhig“ tut dasselbe', async () => {
  await spiel.stelle('bewegung', 'aus');
  await ruhig('Einstellung');
  await spiel.stelle('bewegung', 'an');
});

test('Gamepad: links gehen, rechts umsehen, der Hinweis nennt die Taste A, Start pausiert', async () => {
  const { page } = spiel;
  const setze = (achsen, gedrueckt = []) => page.evaluate(([a, g]) => {
    window.pad = { connected: true, mapping: 'standard', axes: a, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: g.includes(i), value: +g.includes(i) })) };
  }, [achsen, gedrueckt]);
  await page.evaluate(() => jettenburg.versetze({ x: 100, z: 340, yaw: 0, pitch: 0 }));
  await setze([0, -1, 0, 0]);
  await page.waitForFunction(() => jettenburg.zustand().z < 338, null, { timeout: 120000 });
  await setze([0, 0, 1, 0]);
  await page.waitForFunction(() => jettenburg.zustand().yaw > .4, null, { timeout: 120000 });
  await setze([0, 0, 0, 0]);
  await page.waitForFunction(() => { jettenburg.stelleVorPerson(0); return /^A\s+·\s+Agnes/.test(document.getElementById('use').textContent); }, null, { timeout: 120000 });
  await setze([0, 0, 0, 0], [9]);
  await page.waitForFunction(() => !jettenburg.zustand().playing);
  await setze([0, 0, 0, 0]);
  await page.waitForTimeout(200);
  await setze([0, 0, 0, 0], [0]);
  await page.waitForFunction(() => jettenburg.zustand().playing);
  await page.evaluate(() => { window.pad = null; });
});

test('Umsehen, Kamerabewegung und Vibration überstehen das Neuladen', async () => {
  for (const [id, wert] of [['umsehen', '80'], ['bewegung', 'aus'], ['vibration', 'aus']]) await spiel.stelle(id, wert);
  await spiel.neuLaden();
  assert.deepEqual(await spiel.page.evaluate(() => ['umsehen', 'bewegung', 'vibration'].map(i => document.getElementById(i).value)), ['80', 'aus', 'aus']);
  assert.deepEqual(spiel.protokoll.fehler, []);
});
