'use strict';
// Das Tuch über dem Brotstand: das Modul läuft hier allein, ohne die übrigen Module. Geprüft wird die Form als reine Rechnung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { tuchPunkt, tuchRaster } = require('../../tools/module.js').fuehreAus(require.resolve('../../src/markttuch.js'), ['tuchPunkt', 'tuchRaster']);

const punkt = (u, v, zeit, ruhig = false) => tuchPunkt(u, v, zeit, ruhig, [0, 0, 0]);
const anU = x => (x + 1.87) / 3.74;
const abstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ZEITEN = Array.from({ length: 281 }, (_, i) => i * .05);
const BREITE = Array.from({ length: 111 }, (_, i) => i / 110);

test('Knoten, Böe, Ruhe: das Raster hat die vorgegebenen Knoten und trifft Nähte und Bindungen', () => {
  for (const [sparsam, spalten, dach, umschlag, dreiecke] of [[false, 66, 16, 6, 2904], [true, 33, 10, 4, 924]]) {
    const { us, vs } = tuchRaster(sparsam);
    assert.equal(us.length, spalten + 1);
    assert.equal(vs.length, dach + umschlag + 1);
    assert.equal(vs[dach], 1, 'die Knickzeile liegt auf dem vorderen Auflager');
    assert.equal(2 * spalten * (vs.length - 1), dreiecke);
    for (const reihe of [us, vs]) for (let i = 1; i < reihe.length; i++) assert.ok(reihe[i] > reihe[i - 1], 'aufsteigend');
    for (const x of [-1.66, 1.66]) assert.ok(us.some(u => Math.abs(u - anU(x)) < 1e-9), 'Knotenspalte an der Bindung ' + x);
    for (let k = 0; k <= 11; k++) assert.ok(us.some(u => Math.abs(u - k / 11) < 1e-9), 'Knotenspalte auf Naht ' + k);
  }
});

test('Knoten, Böe, Ruhe: beide Auflager liegen fest auf den Stangen', () => {
  for (const zeit of ZEITEN) for (const u of BREITE) for (const v of [0, 1]) {
    const [x, y, z] = punkt(u, v, zeit), soll = 2.72 - .33 * z / 1.17 + .052;
    assert.ok(Math.abs(z - (v ? 1.17 : -1.17)) < 1e-9);
    assert.ok(Math.abs(x - (u * 3.74 - 1.87)) < 1e-9);
    // Die vorderen Pfosten stehen 13 mm über die Auflagerlinie hinaus. Nur dort liegt das Tuch höher, sonst stäche das Holz durch.
    if (v === 1 && Math.abs(Math.abs(x) - 1.66) < .24) {
      assert.ok(y >= soll - 1e-9 && y <= soll + .02);
      if (Math.abs(Math.abs(x) - 1.66) <= .064) assert.ok(y > 2.455, 'über dem Pfostenkopf: ' + y);
    } else assert.ok(Math.abs(y - soll) < 1e-9, 'Auflager bei u=' + u + ', t=' + zeit + ': ' + y);
  }
});

test('Knoten, Böe, Ruhe: das Tuch bleibt über Stangen und Streben und hängt dazwischen durch', () => {
  // Gemessen wird das gezeichnete Netz: zwischen den Knotenzeilen verläuft es gerade.
  for (const sparsam of [false, true]) {
    const { us, vs } = tuchRaster(sparsam), dach = vs.filter(v => v <= 1.34);
    for (const zeit of [NaN, ...ZEITEN]) for (const u of us) {
      const zeile = dach.map(v => punkt(u, v, zeit));
      const hoehe = z => { const k = zeile.findIndex(p => p[2] >= z), a = zeile[Math.max(0, k - 1)], b = zeile[k]; return a === b ? b[1] : a[1] + (b[1] - a[1]) * (z - a[2]) / (b[2] - a[2]); };
      for (const z of [-1.17, -1.125]) assert.ok(hoehe(z) > 3.095, 'hintere Stange bei z=' + z + ': ' + hoehe(z));
      for (const z of [1.125, 1.215]) assert.ok(hoehe(z) > 2.435, 'vordere Stange bei z=' + z + ': ' + hoehe(z));
      if (Math.abs(Math.abs(zeile[0][0]) - 1.66) > .12) continue;
      // Über den Stangen selbst (die letzten 10 cm) trägt deren Holz, nicht die Strebe.
      for (let z = -1; z <= 1.05; z += .1) {
        const luft = hoehe(z) - (2.34 + .7 * (1.21 - z) / 2.44 + .052);
        assert.ok(luft > 0 && luft < .04, 'seitliche Strebe bei z=' + z + ': ' + luft);
      }
    }
  }
  const tief = Math.max(...BREITE.map(u => 2.772 - punkt(u, .5, NaN)[1]));
  assert.ok(tief > .06 && tief <= .07 + 1e-9, 'Durchhang der Mitte: ' + tief);
});

test('Knoten, Böe, Ruhe: die Bindungen stehen, der freie Saum folgt der Böe in den genannten Grenzen', () => {
  const ruheMitte = punkt(.5, 2, NaN);
  let aussen = 0, innen = 0, auf = 0, dachHub = 0, mitteWeg = 0;
  for (const zeit of ZEITEN) {
    for (const x of [-1.66, 1.66]) for (const v of [1, 1.3, 1.6, 2])
      assert.ok(abstand(punkt(anU(x), v, zeit), punkt(anU(x), v, NaN)) < .001, 'Bindung ' + x + ' bei t=' + zeit);
    mitteWeg = Math.max(mitteWeg, abstand(punkt(.5, 2, zeit), ruheMitte));
    for (const u of BREITE) {
      const saum = punkt(u, 2, zeit), ruhe = punkt(u, 2, NaN);
      aussen = Math.max(aussen, saum[2] - ruhe[2]); innen = Math.max(innen, ruhe[2] - saum[2]); auf = Math.max(auf, saum[1] - ruhe[1]);
      const hub = punkt(u, .5, zeit)[1] - punkt(u, .5, NaN)[1];
      assert.ok(hub >= -1e-9, 'das Dach sinkt nicht unter die Ruhelage');
      dachHub = Math.max(dachHub, hub);
    }
  }
  assert.ok(mitteWeg >= .05, 'die freie Mitte bewegt sich: ' + mitteWeg);
  assert.ok(aussen > .08 && aussen <= .085 + 1e-9, 'nach außen: ' + aussen);
  assert.ok(auf > .03 && auf <= .032 + 1e-9, 'nach oben: ' + auf);
  assert.ok(innen > .011 && innen <= .012 + 1e-6, 'Gegenbewegung: ' + innen);
  assert.ok(dachHub > .016 && dachHub <= .018 + 1e-9, 'Dachmitte: ' + dachHub);
});

test('Knoten, Böe, Ruhe: die Böe kommt am anderen Ende 0,48 s später an', () => {
  const spitze = x => ZEITEN.filter(t => t < 6).reduce((a, t) => punkt(anU(x), 2, t)[2] > punkt(anU(x), 2, a)[2] ? t : a, 0);
  const spaeter = spitze(1.4) - spitze(-1.4);
  assert.ok(spaeter >= .3 && spaeter <= .45, 'Laufzeit über 2,8 von 3,74 m: ' + spaeter);
});

test('Knoten, Böe, Ruhe: ruhige und ungültige Zeit ergeben dieselbe durchhängende Form, jede Wiederholung dasselbe', () => {
  for (const u of BREITE) for (const v of [0, .2, .5, .9, 1, 1.4, 2]) {
    const ruhe = punkt(u, v, .65, true);
    for (const zeit of [NaN, Infinity, undefined, null]) assert.deepEqual(punkt(u, v, zeit), ruhe, 'Zeit ' + zeit);
    for (const zeit of ZEITEN) assert.deepEqual(punkt(u, v, zeit, true), ruhe);
  }
  const lauf = () => ZEITEN.map(zeit => BREITE.map(u => punkt(u, 2, zeit)));
  assert.deepEqual(lauf(), lauf());
  // Der Übergang in der Entfernung geht stetig von der vollen Auslenkung zur ruhenden Form.
  const [voll, halb, ruhig] = [0, .5, 1].map(r => punkt(.5, 2, .9, r)[2]);
  assert.ok(Math.abs(halb - (voll + ruhig) / 2) < 1e-9);
  const ziel = [0, 0, 0];
  assert.equal(tuchPunkt(.3, .4, 1, false, ziel), ziel, 'der übergebene Puffer kommt zurück');
});

test('Knoten, Böe, Ruhe: die Laternen bleiben frei', () => {
  // Modellgrenzen aus data/formen.js: Die Laternen reichen bis y=2,35 m und nach vorn bis z=1,293 m.
  for (const zeit of [NaN, ...ZEITEN]) for (let x = 1.39; x <= 1.6701; x += .02) for (const s of [-1, 1]) for (let v = 1; v <= 2.0001; v += .02) {
    const [, y, z] = punkt(anU(s * x), Math.min(v, 2), zeit);
    if (y < 2.36) assert.ok(z >= 1.32, 'x=' + s * x + ' y=' + y + ' z=' + z + ' t=' + zeit);
    if (z <= 1.293) assert.ok(y > 2.36, 'über der Laterne: ' + y);
  }
  // Auch das gröbere Netz schneidet die Ecke nicht ab: gerade Stücke zwischen den Knoten.
  for (const sparsam of [false, true]) {
    const { us, vs } = tuchRaster(sparsam), unten = vs.filter(v => v >= 1);
    for (const zeit of ZEITEN) for (const u of us) for (let i = 1; i < unten.length; i++) {
      const a = punkt(u, unten[i - 1], zeit), b = punkt(u, unten[i], zeit);
      if (Math.abs(a[0]) < 1.33 || Math.abs(a[0]) > 1.73 || b[1] >= 2.36) continue;
      const l = Math.max(0, (a[1] - 2.36) / (a[1] - b[1]));
      assert.ok(a[2] + (b[2] - a[2]) * l >= 1.32 && b[2] >= 1.32, 'Netz bei u=' + u);
    }
  }
});
