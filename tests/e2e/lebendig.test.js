'use strict';
// Das Dorf lebt ohne Zutun: Tiere an ihren Höfen, kleine Ereignisse ziehen vorbei, nichts steckt fest oder taucht sichtbar auf.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => {
  spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 });
  await spiel.betreten();
});
after(async () => { await spiel?.schliessen(); });

test('vier Tierarten leben auf den Höfen, keines steht in einer Wand', async () => {
  const tiere = await spiel.page.evaluate(() => { jettenburg.rechne(20); return jettenburg.regie().tiere; });
  const zahl = art => tiere.filter(o => o.art === art).length;
  assert.ok(zahl('hund') >= 6 && zahl('katze') >= 8 && zahl('gans') >= 14 && zahl('schwein') >= 8, JSON.stringify(['hund', 'katze', 'gans', 'schwein'].map(zahl)));
  assert.equal(zahl('ochse'), 0, 'der Zugochse zeigt sich nur bei seinem Ereignis');
  const fest = await spiel.page.evaluate(async liste => { const { intersects } = await import('/src/welt.js'); return liste.filter(o => !o.unterwegs && intersects(o.x, o.z, .12)); }, tiere);
  assert.deepEqual(fest, []);
});

test('Ereignisse mit Tieren ziehen vorbei, und kein Tier taucht vor den Augen des Spielers auf', async () => {
  const { ereignisse, spruenge } = await spiel.page.evaluate(async () => {
    const { intersects } = await import('/src/welt.js'), { verdeckt } = await import('/src/kollision.js'), spruenge = [];
    let vorher = jettenburg.regie().tiere;
    for (let k = 0; k < 1500; k++) {
      jettenburg.rechne(.2);
      const { tiere } = jettenburg.regie(), p = jettenburg.zustand();
      tiere.forEach((o, i) => {
        const v = vorher[i];
        if (Math.hypot(o.x - v.x, o.z - v.z) < 2) return;
        // Ein Sprung ist erlaubt, wenn der Spieler weder den alten noch den neuen Ort sieht.
        for (const q of [v, o]) if (Math.hypot(q.x - p.x, q.z - p.z) < 70 && !verdeckt(p, q, (x, z) => intersects(x, z, .02))) spruenge.push([o.art, k]);
      });
      vorher = tiere;
    }
    return { ereignisse: jettenburg.regie().ereignisse, spruenge };
  });
  assert.deepEqual(spruenge, []);
  assert.ok(Object.keys(ereignisse).length >= 2, JSON.stringify(ereignisse));
});
