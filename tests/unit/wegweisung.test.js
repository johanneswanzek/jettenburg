'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { wegweisung } = require('../../src/wegweisung.js');

const grad = w => w * Math.PI / 180;
// Kirche 30 m entfernt, `ab` Grad neben der Blickrichtung `blick`.
const bei = (sek, ab, blick = 0) => wegweisung(sek, 30 * Math.sin(grad(blick + ab)), 30 * Math.cos(grad(blick + ab)), grad(blick));

test('Wegweisung: Die Hand hebt sich zur Frage nach der Kirche und ist beim Schnitt aufs Gesicht unten', () => {
  for (const sek of [0, .9, 2.3, 5]) assert.equal(bei(sek, 10).staerke, 0, 'bei ' + sek + ' s');
  for (const sek of [1.35, 1.6, 1.85]) assert.equal(bei(sek, 10).staerke, 1, 'bei ' + sek + ' s');
  assert.ok(bei(1.12, 10).staerke > .3 && bei(1.12, 10).staerke < .7, 'weich hinauf');
  assert.ok(bei(2.08, 10).staerke > .3 && bei(2.08, 10).staerke < .7, 'weich hinab');
});

test('Wegweisung: Richtung über die Nahtstelle bei 180 Grad, keine Geste nach hinten', () => {
  for (const blick of [0, 52, 175, -178]) for (const ab of [-10, 10, 35]) {
    const { staerke, richtung } = bei(1.8, ab, blick);
    assert.equal(staerke, 1);
    assert.ok(Math.abs(richtung - grad(ab)) < 1e-9, 'Blick ' + blick + ', Abweichung ' + ab + ': ' + richtung);
  }
  assert.ok(bei(1.8, 65).staerke > .4 && bei(1.8, 65).staerke < .6, 'zwischen 60 und 70 Grad schwächer');
  for (const ab of [71, 90, 180, -90]) assert.deepEqual(bei(1.8, ab), { staerke: 0, richtung: 0 }, ab + ' Grad');
  // Nach rechts müsste der linke Arm quer vor die Brust und ginge durch Mieder und Kragen.
  assert.ok(bei(1.8, -17.5).staerke > .4 && bei(1.8, -17.5).staerke < .6, 'rechts zwischen 10 und 25 Grad schwächer');
  for (const ab of [-26, -35, -50]) assert.deepEqual(bei(1.8, ab), { staerke: 0, richtung: 0 }, ab + ' Grad');
  assert.equal(wegweisung(1.8, 0, .05, 0).staerke, 0, 'Agnes steht am Ziel');
  assert.equal(wegweisung(NaN, 3, 3, 0).staerke, 0);
});
