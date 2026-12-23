'use strict';
// Bewegungen der eigenen Hand (src/handlung.js): Jede Handlung kommt rasch ins Bild, hält unterwegs nicht an und verlässt es wieder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { HANDLUNGEN, handpose } = require('../../src/handlung.js');
const { STUFEN } = require('../../src/auftragsdaten.js');
const { NEBEN } = require('../../src/reihen.js');

test('Schlüsselbilder laufen von 0 bis zur Dauer, der Kontakt liegt dazwischen', () => {
  assert.ok(Object.keys(HANDLUNGEN).length >= 8);
  for (const [art, { dauer, kontakt, schlaege, bilder }] of Object.entries(HANDLUNGEN)) {
    const zeiten = bilder.map(b => b[0]);
    assert.equal(zeiten[0], 0, art);
    assert.equal(zeiten.at(-1), dauer, art);
    assert.ok(zeiten.every((t, i) => !i || t > zeiten[i - 1]), art + ' ist nicht aufsteigend');
    for (const t of schlaege || [kontakt]) assert.ok(t > 0 && t < dauer, art);
    if (schlaege) assert.equal(schlaege[0], kontakt, art);
  }
});

test('die Pose geht genau durch ihre Schlüsselbilder und bleibt ohne Sprung', () => {
  for (const [art, { dauer, bilder }] of Object.entries(HANDLUNGEN)) {
    for (const [t, ort, dreh, griff] of bilder) {
      const p = handpose(art, t);
      [...ort, ...dreh, griff].forEach((w, i) => assert.ok(Math.abs([...p.ort, ...p.dreh, p.griff][i] - w) < 1e-9, art + ' bei ' + t));
    }
    for (let t = 0; t < dauer; t += .01) {
      const a = handpose(art, t).ort, b = handpose(art, t + .01).ort;
      assert.ok(Math.hypot(...a.map((w, i) => w - b[i])) < .06, art + ' springt bei ' + t.toFixed(2));
    }
    assert.deepEqual(handpose(art, -1), handpose(art, 0));
    assert.deepEqual(handpose(art, dauer + 9), handpose(art, dauer));
  }
});

test('jede Handlung hat eine Bewegung, einen Stoß und außer dem Abstützen einen Klang', () => {
  for (const [art, d] of Object.entries(HANDLUNGEN)) {
    assert.equal(d.kopf.length, 2, art);
    if (art !== 'abstuetzen') assert.ok(d.klang, art + ' ist stumm');
  }
});

test('die Aufträge nennen nur Handlungen, die es gibt', () => {
  for (const s of STUFEN) if (s.handlung) assert.ok(HANDLUNGEN[s.handlung], s.handlung);
});

test('jeder Ort der Questreihen nennt eine Bewegung der Hand', () => {
  const orte = Object.values(NEBEN).flatMap(({ stufen }) => Object.values(stufen).flatMap(({ ziele }) => ziele)).filter(z => z.ort);
  assert.ok(orte.length > 0);
  for (const { ort, aktion, handlung } of orte) assert.ok(HANDLUNGEN[handlung], ort + ', ' + aktion + ': ' + handlung);
});
