'use strict';
// Hände aus data/hand.js: Alle Haltungen teilen sich ein Netz, und zur Faust krümmen sich die Finger wirklich.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HAND = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../data/hand.js'), 'utf8') + ';HAND');
const lies = (wort, Art) => { const b = Buffer.from(HAND[wort], 'base64'); return new Art(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const punkt = lies('punkt', Uint16Array), uv = lies('uv', Uint16Array), dreieck = lies('dreieck', Uint16Array);
const haltung = Object.fromEntries(['offen', 'halb', 'faust'].map(name => [name, lies(name, Int16Array)]));

test('jede Haltung der Hand beschreibt dasselbe Netz', () => {
  const orte = haltung.offen.length / 3;
  for (const [name, liste] of Object.entries(haltung)) assert.equal(liste.length, orte * 3, name);
  assert.equal(uv.length, punkt.length * 2);
  assert.ok(punkt.every(i => i < orte), 'jede Ecke verweist auf einen Ort');
  assert.ok(dreieck.length % 3 === 0 && dreieck.every(i => i < punkt.length), 'jedes Dreieck verweist auf Ecken');
});

test('von offen über halb zur Faust wird die Hand kürzer', () => {
  const weite = liste => Math.max(...[0, 1, 2].map(q => { const w = [...liste].filter((_, i) => i % 3 === q); return Math.max(...w) - Math.min(...w); }));
  const [offen, halb, faust] = ['offen', 'halb', 'faust'].map(name => weite(haltung[name]));
  assert.ok(halb < offen * .97, 'halb ' + (halb / offen).toFixed(2));
  assert.ok(faust < halb * .95 && faust < offen * .8, 'Faust ' + (faust / offen).toFixed(2));
});
