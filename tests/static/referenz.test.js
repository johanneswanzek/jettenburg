'use strict';
// Wächter für die festen Referenzansichten (tools/referenzansichten.json), die tools/schnappschuss.js --referenz abläuft.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ansichten = JSON.parse(fs.readFileSync(path.join(__dirname, '../../tools/referenzansichten.json'), 'utf8'));
const ganz = (n, von, bis) => Number.isInteger(n) && n >= von && n <= bis;
const zahl = n => typeof n === 'number' && Number.isFinite(n);

test('Referenzansichten: Liste mit mindestens acht Einträgen', () => {
  assert.ok(Array.isArray(ansichten));
  assert.ok(ansichten.length >= 8, 'nur ' + ansichten.length + ' Einträge');
});

test('Referenzansichten: Namen sind eindeutig und als Dateiname brauchbar', () => {
  const namen = ansichten.map(a => a.name);
  for (const n of namen) assert.match(String(n), /^[a-z0-9-]+$/, 'Name „' + n + '“');
  assert.equal(new Set(namen).size, namen.length, 'doppelter Name');
});

test('Referenzansichten: jeder Eintrag hat genau eine Ortsangabe', () => {
  for (const a of ansichten) {
    const angaben = ['ort', 'person', 'x'].filter(k => a[k] !== undefined);
    assert.equal(angaben.length, 1, a.name + ': genau eine von ort, person, x');
    if (a.ort !== undefined) assert.ok(ganz(a.ort, 0, 9), a.name + ': ort 0 bis 9');
    if (a.person !== undefined) assert.ok(ganz(a.person, 0, 5), a.name + ': person 0 bis 5');
    if (a.x !== undefined) assert.ok(zahl(a.x) && zahl(a.z), a.name + ': x und z als Zahlen');
    else assert.equal(a.z, undefined, a.name + ': z nur mit x');
    for (const k of ['yaw', 'pitch']) if (a[k] !== undefined) assert.ok(zahl(a[k]), a.name + ': ' + k + ' als Zahl');
  }
});
