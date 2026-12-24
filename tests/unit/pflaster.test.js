'use strict';
// Pflaster am Dorfbrunnen: Die Rinne beginnt am Brunnen, liegt auf dem Platz und läuft mit dem Gefälle.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { fuehreAus } = require('../../tools/module.js');

const lade = small => fuehreAus(path.resolve(__dirname, '../../src/pflaster.js'), ['PFLASTER_GLSL', 'MARKTRINNE'], { small });
const [BRUNNEN_X, BRUNNEN_Z] = [-41, -21];
// Wie H(x,z) in src/welt.js nahe am Ort, wandhoehe() in src/fassade.js wiederholt es.
const hoehe = (x, z) => -.016 * (x + 35) - .016 * z + .55 * Math.sin(.037 * x) * Math.sin(.04 * z);

test('Pflaster: die Rinne führt vom Brunnen bergab', () => {
  const { MARKTRINNE } = lade(false), weit = MARKTRINNE.map(([x, z]) => Math.hypot(x - BRUNNEN_X, z - BRUNNEN_Z));
  assert.ok(weit[0] > 1.55 && weit[0] < 1.8, 'sie beginnt am Fuß des Brunnens: ' + weit[0]);
  assert.ok(weit.every((w, i) => !i || w > weit[i - 1]), 'und entfernt sich');
  assert.ok(weit.at(-1) < 12, 'endet auf dem Platz');
  assert.ok(MARKTRINNE.every(([x, z], i) => !i || hoehe(x, z) < hoehe(...MARKTRINNE[i - 1])), 'Wasser läuft bergab');
});

test('Pflaster: nur die volle Fassung rechnet Tiefe', () => {
  const voll = lade(false).PFLASTER_GLSL, sparsam = lade(true).PFLASTER_GLSL;
  assert.ok(!voll.includes('#define SPARSAM'));
  assert.ok(sparsam.includes('#define SPARSAM\n'));
  for (const text of [voll, sparsam]) {
    assert.equal(text.split('{').length, text.split('}').length, 'Klammern gehen auf');
    assert.ok(!/undefined|NaN/.test(text));
  }
});
