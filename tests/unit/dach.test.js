'use strict';
// Ziegeldächer: Reihen, Umlaufsinn, Durchhang und die ebene Fassung für Handys.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { REIHE, STUFE, KACHEL, ziegelflaeche, stirnNormalen } = require('../../tools/module.js').fuehreAus(require.resolve('../../src/dach.js'), ['REIHE', 'STUFE', 'KACHEL', 'ziegelflaeche', 'stirnNormalen']);

// Eine Dachhälfte mit 45° Neigung: 4 m lang, 2,4 m abwärts, First oben bei z = 0.
const W = Math.SQRT1_2, n = [0, W, W], lang = 4, tief = 2.4;
const punkt = (x, s) => [x, 5 - s * W, s * W, x, s];
const dach = [punkt(0, 0), punkt(lang, 0), punkt(lang, tief), punkt(0, tief)];
function baue(poly, senke, stufen) {
  const dreiecke = [];
  ziegelflaeche(poly, n, (...ecken) => dreiecke.push(ecken), senke, stufen);
  return dreiecke;
}
const normale = ([a, b, c]) => {
  const u = [0, 1, 2].map(k => b[k] - a[k]), w = [0, 1, 2].map(k => c[k] - a[k]);
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
};
const flaeche = d => Math.hypot(...normale(d)) / 2;
const abstand = e => e[0] * n[0] + (e[1] - 5) * n[1] + e[2] * n[2];

test('Dach: eben bleibt es bei zwei Dreiecken auf der Fläche', () => {
  const d = baue(dach, undefined, false);
  assert.equal(d.length, 2);
  assert.ok(Math.abs(d.reduce((s, t) => s + flaeche(t), 0) - lang * tief) < 1e-9);
  for (const e of d.flat()) assert.ok(Math.abs(abstand(e)) < 1e-9);
});

test('Dach: jede Reihe steigt um eine Stufe und zeigt nach außen', () => {
  for (const poly of [dach, [...dach].reverse()]) {
    const d = baue(poly, undefined, true), auf = d.filter(t => { const m = normale(t), l = Math.hypot(...m); return (m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) / l > .5; });
    const reihen = new Set(auf.map(t => Math.floor(-(t[0][4] + t[1][4] + t[2][4]) / 3 * KACHEL / REIHE)));
    assert.equal(reihen.size, Math.round(tief / REIHE), 'Reihen von First bis Traufe');
    // Von oben ist nichts offen: Die Reihen decken die Dachfläche, und jede steht mit ihrer Stufe ein Stück über die nächste.
    const grund = auf.reduce((s, t) => s + Math.abs(normale(t)[1]) / 2, 0);
    assert.ok(Math.abs(grund - lang * W * (tief + reihen.size * STUFE)) < 1e-6, 'gedeckt: ' + grund);
    for (const e of d.flat()) assert.ok(abstand(e) >= -.0041 && abstand(e) <= STUFE + 1e-9, 'Höhe über der Fläche: ' + abstand(e));
    // Alles andere sind Stirnflächen, sie schauen abwärts zur Traufe.
    for (const t of d) if (!auf.includes(t)) assert.ok(normale(t)[2] > 0, 'Stirn zeigt zur Traufe');
  }
});

test('Dach: der Durchhang senkt die Mitte und lässt die Ecken liegen', () => {
  const senke = (a, s) => .1 * Math.sin(Math.PI * a / lang) * (1 - s / tief), d = baue(dach, senke, true).flat();
  const first = d.filter(e => Math.abs(e[4]) < 1e-9), mitte = first.filter(e => Math.abs(e[0] - lang / 2) < 1.1), rand = first.filter(e => e[0] < 1e-9);
  assert.ok(Math.min(...mitte.map(e => e[1])) < 4.94, 'die Mitte des Firsts hängt');
  for (const e of rand) assert.ok(Math.abs(e[1] - 5) < 1e-9, 'der Giebel hält');
});

test('Dach: ein Dreieck ohne ganze Reihe bleibt heil', () => {
  const d = baue([punkt(0, .05), punkt(1, .05), punkt(.5, .11)], undefined, true);
  assert.ok(d.length >= 1);
  for (const e of d.flat()) assert.ok(e.every(Number.isFinite));
});

test('Dach: Stirnen tragen die Normale ihrer Reihe', () => {
  const d = baue(dach, undefined, true), uv = d.flat().flatMap(e => [e[3], e[4]]);
  const einheit = t => { const m = normale(t), l = Math.hypot(...m); return m.map(v => v / l); };
  const vorher = d.flatMap(t => [0, 1, 2].flatMap(() => einheit(t))), nachher = Float32Array.from(vorher);
  stirnNormalen(uv, nachher);
  let stirnen = 0;
  d.forEach((t, i) => {
    const n1 = [...nachher.slice(i * 9, i * 9 + 3)], stirn = Math.abs(t[0][4] - t[1][4]) < 1e-6 && Math.abs(t[0][4] - t[2][4]) < 1e-6;
    if (stirn) stirnen++;
    assert.ok(n1.every((v, k) => Math.abs(v - (stirn ? einheit(d[0]) : einheit(t))[k]) < 1e-5), 'Dreieck ' + i);
  });
  assert.ok(stirnen >= Math.round(tief / REIHE) * 2, 'Stirnen: ' + stirnen);
});
