'use strict';
// Das Dorf lebt ohne Zutun: Tiere an ihren Höfen, kleine Ereignisse ziehen vorbei, nichts steckt fest oder taucht sichtbar auf.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');
const { ARBEITSPLAETZE } = require('../../src/tagesplan.js');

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
  assert.deepEqual(tiere.filter(o => o.fest && !o.unterwegs), []);
});

test('jede Arbeit findet im fertigen Dorf ihren Platz nah am gedachten Ort', async () => {
  const plaetze = await spiel.page.evaluate(() => jettenburg.regie().plaetze);
  const weit = ARBEITSPLAETZE.filter(p => { const q = plaetze.find(o => o.id === p.id); return !q || Math.hypot(q.x - p.x, q.z - p.z) > 13; });
  assert.deepEqual(weit, []);
});

test('Ereignisse mit Tieren ziehen vorbei, und kein Tier taucht vor den Augen des Spielers auf', async () => {
  const { ereignisse, spruenge } = await spiel.page.evaluate(() => {
    const spruenge = [];
    let vorher = jettenburg.regie().tiere;
    for (let k = 0; k < 1500; k++) {
      jettenburg.rechne(.2);
      const { tiere } = jettenburg.regie();
      tiere.forEach((o, i) => {
        const v = vorher[i];
        if (Math.hypot(o.x - v.x, o.z - v.z) < 2) return;
        // Ein Sprung ist erlaubt, wenn der Spieler weder den alten noch den neuen Ort sieht.
        if (v.sichtbar || o.sichtbar) spruenge.push([o.art, k]);
      });
      vorher = tiere;
    }
    return { ereignisse: jettenburg.regie().ereignisse, spruenge };
  });
  assert.deepEqual(spruenge, []);
  assert.ok(Object.keys(ereignisse).length >= 2, JSON.stringify(ereignisse));
});
