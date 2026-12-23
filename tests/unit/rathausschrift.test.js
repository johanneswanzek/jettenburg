'use strict';
// Schrift über dem Rathaustor: Sie liegt dicht am Putz und zerfällt aus der Ferne nicht.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ort = fs.readFileSync(path.resolve(__dirname, '../../src/ort.js'), 'utf8');

test('Rathausschrift: fett, weicher Rand, höchstens 5 cm vor der Wand', () => {
  assert.match(ort, /const signRathaus=[^]*?g\.font='bold 76px Georgia'/);
  const rand = ort.match(/signRathaus\.alphaTest=([.\d]+);/), lage = ort.match(/draw\(plane,signRathaus,0xffffff,[-.\d]+,[-.\d]+,([-.\d]+),/);
  assert.ok(rand && Number(rand[1]) > 0 && Number(rand[1]) <= .05, 'Grenze der Deckung');
  assert.ok(lage && Number(lage[1]) >= .02 && Number(lage[1]) <= .05, 'Abstand zur Wand');
});
