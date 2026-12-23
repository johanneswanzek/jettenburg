'use strict';
// Dorfdinge aus Blender: dinge.bin, data/dinge.js und die Szenen in src/dinge.js passen zusammen und bleiben im Budget.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.resolve(__dirname, '../..'), lies = datei => fs.readFileSync(path.join(wurzel, datei), 'utf8');
const DINGE = vm.runInNewContext(lies('data/dinge.js') + ';DINGE');
const quelle = lies('src/dinge.js');
const { SZENEN, PLATTE, STAENDE, listen, PLAETZE } = vm.runInNewContext(
  quelle.slice(quelle.indexOf('const PLATTE'), quelle.indexOf('// Stellen vor den Haustüren')) + ';({SZENEN,PLATTE,STAENDE,PLAETZE,listen:[AM_HAUS,AM_STALL,AN_DER_KIRCHE]})', { pi: Math.PI });
const bin = fs.readFileSync(path.join(wurzel, 'assets/modelle/dinge.bin'));
const kopf = JSON.parse(bin.toString('utf8', 8, 8 + bin.readUInt32LE(4))), ab = 8 + bin.readUInt32LE(4);

test('dinge.bin enthält jedes Ding fein und leicht, mit gültigem Index und den Maßen aus data/dinge.js', () => {
  assert.equal(bin.toString('latin1', 0, 4), 'DING');
  assert.deepEqual(Object.keys(kopf).sort(), Object.keys(DINGE).sort());
  assert.ok(Object.keys(DINGE).length >= 80);
  for (const [name, fassungen] of Object.entries(kopf)) {
    assert.equal(fassungen.length, 2, name);
    const dreiecke = fassungen.map(([ecken, n, index, m, mal], fassung) => {
      const min = [Infinity, Infinity, Infinity], max = min.map(v => -v);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
        const v = bin.readInt16LE(ab + ecken + i * 16 + k * 2) * mal;
        min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v);
      }
      for (let i = 0; i < m; i++) assert.ok(bin.readUInt16LE(ab + index + i * 2) < n, name + ': Index außerhalb');
      if (fassung === 0) for (const [ist, soll] of [[min[0], 0], [max[0], 1], [min[2], 2], [max[2], 3], [max[1], 4]].map(([v, i]) => [v, DINGE[name].m[i]]))
        assert.ok(Math.abs(ist - soll) < .002, name + ': Maß ' + ist + ' statt ' + soll);
      return m / 3;
    });
    assert.ok(dreiecke[1] <= dreiecke[0], name + ': leichte Fassung hat mehr Dreiecke');
    assert.ok(dreiecke[0] <= 6000 && dreiecke[1] <= 3200, name + ': ' + dreiecke + ' Dreiecke');
  }
});

test('Szenen nennen nur vorhandene Dinge, jedes Ding und jede Szene wird benutzt', () => {
  const benutzt = new Set(STAENDE.flatMap(s => s[3].map(d => d[0])));
  for (const [name, zeilen] of Object.entries(SZENEN)) for (const [ding, , , , inhalt] of zeilen) {
    assert.ok(DINGE[ding], name + ': ' + ding);
    benutzt.add(ding);
    if (inhalt) assert.ok(PLATTE[ding] > 0, ding + ' trägt etwas, PLATTE nennt aber keine Höhe');
    for (const [oben, x, z] of inhalt || []) {
      assert.ok(DINGE[oben], name + ': ' + oben);
      benutzt.add(oben);
      const [x0, x1, z0, z1] = DINGE[ding].m;
      assert.ok(x > x0 && x < x1 && z > z0 && z < z1, name + ': ' + oben + ' liegt neben ' + ding);
    }
  }
  assert.deepEqual(Object.keys(DINGE).filter(d => !benutzt.has(d)), [], 'gebaut, aber nirgends aufgestellt');
  const szenen = new Set([...listen.flat(), ...PLAETZE.map(p => p[0])]);
  assert.deepEqual([...szenen].filter(s => !SZENEN[s]), [], 'unbekannte Szene');
  assert.deepEqual(Object.keys(SZENEN).filter(s => !szenen.has(s)), [], 'Szene ohne Platz');
});

test('Was nach dem Start nachlädt, bleibt klein', () => {
  const summe = ['assets/modelle/dinge.bin', ...['farbe', 'normal', 'orm'].map(k => 'assets/textures/dinge_' + k + '.webp')].reduce((s, f) => s + fs.statSync(path.join(wurzel, f)).size, 0);
  assert.ok(summe < 5 * 1024 * 1024, (summe / 1024 / 1024).toFixed(1) + ' MB');
});
