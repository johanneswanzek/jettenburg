'use strict';
// Dorfdinge aus Blender: dinge.bin, data/dinge.js und die Szenen in src/dinge.js passen zusammen und bleiben im Budget.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const wurzel = path.resolve(__dirname, '../..'), lies = datei => fs.readFileSync(path.join(wurzel, datei), 'utf8');
const DORFDINGE = vm.runInNewContext(lies('data/dinge.js') + ';DORFDINGE');
const quelle = lies('src/dinge.js');
const { SZENEN, PLATTE, STAENDE, WIRTSMAHL, listen, DINGPLAETZE, dingUmriss, spiegelLage } = vm.runInNewContext(
  quelle.slice(quelle.indexOf('const PLATTE'), quelle.indexOf('// Stellen vor den Haustüren und')) + quelle.slice(quelle.indexOf('// Umriss eines gedrehten'), quelle.indexOf('// Fläche eines Dings am Boden')) + ';({SZENEN,PLATTE,STAENDE,WIRTSMAHL,DINGPLAETZE,dingUmriss,spiegelLage,listen:[AM_HAUS,AM_STALL,AN_DER_KIRCHE,HOEFE,LUECKEN,VOR_ORT,VOR_ZAUN]})', { pi: Math.PI, cos: Math.cos, sin: Math.sin, DORFDINGE });
const bin = fs.readFileSync(path.join(wurzel, 'assets/modelle/dinge.bin'));
const kopf = JSON.parse(bin.toString('utf8', 8, 8 + bin.readUInt32LE(4))), ab = 8 + bin.readUInt32LE(4);

test('dinge.bin enthält jedes Ding fein und leicht, mit gültigem Index und den Maßen aus data/dinge.js', () => {
  assert.equal(bin.toString('latin1', 0, 4), 'DING');
  assert.deepEqual(Object.keys(kopf).sort(), Object.keys(DORFDINGE).sort());
  assert.ok(Object.keys(DORFDINGE).length >= 110);
  for (const [name, fassungen] of Object.entries(kopf)) {
    assert.equal(fassungen.length, 2, name);
    const dreiecke = fassungen.map(([ecken, n, index, m, mal], fassung) => {
      const min = [Infinity, Infinity, Infinity], max = min.map(v => -v);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
        const v = bin.readInt16LE(ab + ecken + i * 16 + k * 2) * mal;
        min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v);
      }
      for (let i = 0; i < m; i++) assert.ok(bin.readUInt16LE(ab + index + i * 2) < n, name + ': Index außerhalb');
      if (fassung === 0) for (const [ist, soll] of [[min[0], 0], [max[0], 1], [min[2], 2], [max[2], 3], [max[1], 4]].map(([v, i]) => [v, DORFDINGE[name].m[i]]))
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
    assert.ok(DORFDINGE[ding], name + ': ' + ding);
    benutzt.add(ding);
    if (inhalt) assert.ok(PLATTE[ding] > 0, ding + ' trägt etwas, PLATTE nennt aber keine Höhe');
    for (const [oben, x, z] of inhalt || []) {
      assert.ok(DORFDINGE[oben], name + ': ' + oben);
      benutzt.add(oben);
      const [x0, x1, z0, z1] = DORFDINGE[ding].m;
      assert.ok(x > x0 && x < x1 && z > z0 && z < z1, name + ': ' + oben + ' liegt neben ' + ding);
    }
  }
  // Zäune, Pflaster, Kraut und der Kram auf den Wegen stehen einzeln, gesetzt von verdichte().
  for (const [, a, b] of lies('src/dichte.js').matchAll(/'(\w+)'|(\w+):[\d.]+/g)) if (DORFDINGE[a || b]) benutzt.add(a || b);
  assert.deepEqual(Object.keys(DORFDINGE).filter(d => !benutzt.has(d)), [], 'gebaut, aber nirgends aufgestellt');
  const szenen = new Set([...listen.flat(), ...DINGPLAETZE.map(p => p[0])]);
  assert.deepEqual([...szenen].filter(s => !SZENEN[s]), [], 'unbekannte Szene');
  assert.deepEqual(Object.keys(SZENEN).filter(s => !szenen.has(s)), [], 'Szene ohne Platz');
});

// Umriss eines Dings als Vieleck, Rundes als Achteck.
function vieleck([ding, x, z, a = 0]) {
  const [x0, x1, z0, z1] = DORFDINGE[ding].m, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, r = (x1 - x0) / 2, t = (z1 - z0) / 2, rund = Math.abs(r - t) < .15 * Math.max(r, t);
  const ecken = rund ? Array.from({ length: 8 }, (_, i) => [mx + r * Math.cos(i * Math.PI / 4), mz + t * Math.sin(i * Math.PI / 4)]) : [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  return ecken.map(([u, v]) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)]);
}
// Wie tief zwei Vielecke ineinanderstecken, 0 oder weniger heißt getrennt.
function tiefe(p, q) {
  let kleinste = Infinity;
  for (const e of [p, q]) for (let i = 0; i < e.length; i++) {
    const [a, b] = e[i], [c, d] = e[(i + 1) % e.length], l = Math.hypot(c - a, d - b), n = [(d - b) / l, (a - c) / l];
    const [s, t] = [p, q].map(v => v.map(([x, z]) => x * n[0] + z * n[1]));
    kleinste = Math.min(kleinste, Math.max(...s) - Math.min(...t), Math.max(...t) - Math.min(...s));
  }
  return kleinste;
}
// Gewollt: Garben lehnen aneinander, Körbe stehen unter dem offenen Trockengestell, der Karren unter dem Dach auf vier Pfosten.
const GEWOLLT = ['garbe garbe', 'trockengestell weidenkorb', 'trockengestell flechtkorb', 'unterstand karren'];
// Flaches wie Streu liegt unter anderem, Gestapeltes (mit eigener Höhe) darüber.
function verkeilt(name, liste, erlaubt) {
  const funde = [], steht = liste.filter(([ding, , , , hoch]) => DORFDINGE[ding].m[4] > .04 && !(hoch > 0));
  steht.forEach((p, i) => steht.slice(i + 1).forEach(q => { const t = tiefe(vieleck(p), vieleck(q)); if (t > erlaubt && !GEWOLLT.includes(p[0] + ' ' + q[0])) funde.push(name + ': ' + p[0] + ' und ' + q[0] + ' ' + Math.round(t * 100) + ' cm'); }));
  return funde;
}

test('Dinge einer Szene stecken nicht ineinander, auch gespiegelt nicht', () => {
  const funde = [];
  for (const [name, zeilen] of Object.entries(SZENEN)) for (const spiegel of [1, -1]) {
    funde.push(...verkeilt(name + (spiegel < 0 ? ' gespiegelt' : ''), zeilen.map(([ding, u, v, a = 0]) => [ding, spiegel < 0 ? spiegelLage(ding, u, a) : u, v - dingUmriss(ding, a * spiegel)[2], a * spiegel]), .05));
    for (const [ding, , , , inhalt] of zeilen) if (inhalt && spiegel > 0) funde.push(...verkeilt(name + ' auf ' + ding, inhalt, .03));
  }
  for (const [x, z, , waren] of STAENDE) funde.push(...verkeilt('Stand ' + x + ' ' + z, waren, .03));
  // Die Platte eines Standes misst 2,52 mal 0,93 m.
  for (const [x, z, , waren] of STAENDE) for (const w of waren) if (vieleck(w).some(([u, v]) => Math.abs(u) > 1.28 || Math.abs(v) > .485)) funde.push('Stand ' + x + ' ' + z + ': ' + w[0] + ' ragt über die Platte');
  // Die Krüge aus wirtschaft() (src/alltag.js) stehen schon auf dem Tisch.
  const krug = [-1, 1].flatMap(i => [-1, 1].map(j => ['steinkrug', .623 * j, .244 * i]));
  funde.push(...verkeilt('Wirtstisch', [...WIRTSMAHL, ...krug], .03));
  assert.deepEqual(funde, []);
});

test('Was nach dem Start nachlädt, bleibt klein', () => {
  const summe = ['assets/modelle/dinge.bin', ...['farbe', 'normal', 'orm'].map(k => 'assets/textures/dinge_' + k + '.webp')].reduce((s, f) => s + fs.statSync(path.join(wurzel, f)).size, 0);
  assert.ok(summe < 7.5 * 1024 * 1024, (summe / 1024 / 1024).toFixed(1) + ' MB');
});
