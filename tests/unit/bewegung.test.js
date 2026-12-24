'use strict';
// Haltungen der Menschen im Dorf: weicher Anfang und Schluss, endliche Werte, passende Auswahl (src/bewegung.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { HALTUNGEN, haltung, schliesseSpur, waehleHaltung } = require('../../src/bewegung.js');

const zahlen = w => typeof w === 'number' ? [w] : w && typeof w === 'object' ? Object.values(w).flatMap(zahlen) : [];

test('jede Haltung beginnt und endet bei null und springt nie', () => {
  assert.ok(Object.keys(HALTUNGEN).length >= 20);
  for (const [art, { dauer }] of Object.entries(HALTUNGEN)) {
    const ende = Math.min(dauer, 8), bild = 1 / 60;
    assert.equal(haltung(art, 0).staerke, 0, art);
    if (dauer < Infinity) assert.equal(haltung(art, dauer).staerke, 0, art);
    let vorher = haltung(art, 0);
    for (let t = bild; t <= ende; t += bild) {
      const jetzt = haltung(art, t);
      assert.ok(zahlen(jetzt).every(Number.isFinite), art + ' bei ' + t);
      assert.ok(Math.abs(jetzt.staerke - vorher.staerke) < .06, art + ': Stärke springt bei ' + t.toFixed(2));
      // Eine Hand schafft höchstens rund 3 m/s, jubelnde und klatschende Kinder eingeschlossen.
      for (const seite of ['rechts', 'links']) if (jetzt[seite])
        assert.ok(Math.hypot(...jetzt[seite].ort.map((w, k) => w - vorher[seite].ort[k])) < .05, art + ': Hand springt bei ' + t.toFixed(2));
      vorher = jetzt;
    }
  }
});

test('Finger und Handfläche spannen immer eine Richtung auf', () => {
  for (const art of Object.keys(HALTUNGEN)) for (const t of [.1, 1, 2, 3]) for (const seite of ['rechts', 'links']) {
    const hand = haltung(art, t)[seite];
    if (!hand) continue;
    const [f, p] = [hand.finger, hand.flaeche], laenge = v => Math.hypot(...v);
    const winkel = Math.abs(f.reduce((s, w, k) => s + w * p[k], 0)) / laenge(f) / laenge(p);
    assert.ok(winkel < .8, art + ' ' + seite + ': Finger und Fläche fast gleich gerichtet');
  }
});

test('die Auswahl wechselt ab, passt zur Person und braucht keinen Zufall', () => {
  for (const anlass of ['warten', 'reden', 'hoeren', 'spielen']) for (let person = 0; person < 8; person++) {
    const reihe = Array.from({ length: 24 }, (_, k) => waehleHaltung(anlass, person, k));
    assert.deepEqual(reihe, Array.from({ length: 24 }, (_, k) => waehleHaltung(anlass, person, k)));
    assert.ok(reihe.every(a => a in HALTUNGEN), anlass);
    assert.ok(new Set(reihe).size >= 2, anlass + ' Person ' + person + ': immer dasselbe');
    if (anlass !== 'spielen') assert.ok(reihe.every(a => !HALTUNGEN[a].kind), anlass + ': Kinderspiel bei Erwachsenen');
  }
  const alle = f => Array.from({ length: 60 }, (_, k) => f(k));
  assert.ok(!alle(k => waehleHaltung('hoeren', 2, k, { bartlos: true })).includes('bart'));
  for (const anlass of ['warten', 'reden', 'hoeren']) for (const art of alle(k => waehleHaltung(anlass, k % 7, k, { nurRechts: true })))
    assert.equal(HALTUNGEN[art].pose(1, 0).links, undefined, art + ' braucht die linke Hand, die etwas trägt');
});

test('die Gangspur schließt sich, der nächste Schritt beginnt ohne Ruck', () => {
  const GEWAND = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../data/gewand.js'), 'utf8') + ';GEWAND');
  const grad = (p, q) => 2 * Math.acos(Math.min(1, Math.abs(p.reduce((s, v, k) => s + v * q[k], 0)))) * 180 / Math.PI;
  for (const { gang } of Object.values(GEWAND)) for (const spur of Object.values(gang)) {
    const { r, off } = schliesseSpur(spur), n = r.length - 1;
    r[n].forEach((q, j) => assert.ok(grad(q, r[0][j]) < .2, 'Gelenk ' + j + ': ' + grad(q, r[0][j]).toFixed(1) + ' Grad'));
    off[n].forEach((v, k) => assert.ok(Math.abs(v - off[0][k]) < 1e-9));
    r.forEach((bild, i) => bild.forEach((q, j) => assert.ok(grad(q, spur.r[i][j]) < 11, 'Bild ' + i + ' bleibt nah an der Aufnahme')));
  }
});

test('wer einen Talar trägt, hockt sich nicht hin', () => {
  for (let k = 0; k < 40; k++) assert.notEqual(waehleHaltung('warten', 21, k, { talar: true }), 'schuh');
});
