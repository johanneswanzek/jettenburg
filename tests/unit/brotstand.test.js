'use strict';
// Ein Blech, fünfzehn Sohlen: Agnes' Brote als Gitter, ohne Browser und ohne three.js. Dieselbe Datei lädt das Spiel.
const test = require('node:test');
const assert = require('node:assert/strict');
const { BROT_PLATTE, laibForm, laibGitter, laibLiegt } = require('../../tools/module.js').fuehreAus(require.resolve('../../src/brotstand.js'), ['BROT_PLATTE', 'laibForm', 'laibGitter', 'laibLiegt']);
const { STUFEN } = require('../../src/auftragsdaten.js');

const PLAETZE = [-2, -1, 0, 1, 2].flatMap(j => [-1, 0, 1].map(k => [j, k]));
const besonders = (j, k) => j === 0 && k === 1;
const FASSUNGEN = [false, true];
const achse = (g, q) => g.positionen.filter((_, i) => i % 3 === q);
const spanne = werte => Math.max(...werte) - Math.min(...werte);
// Halbe Maße der Tischplatte aus bench() in src/welt.js: 2,52 m mal 0,93 m, Oberkante 0,84 + 0,11 / 2.
const PLATTE = { x: 1.26, z: .465 };

test('Ein Blech, fünfzehn Sohlen: jedes Gitter ist gültig, geschlossen und liegt auf', () => {
  assert.equal(BROT_PLATTE, .84 + .11 / 2);
  for (const sparsam of FASSUNGEN) for (const [j, k] of PLAETZE) {
    const ort = 'Platz ' + [j, k] + (sparsam ? ', sparsam' : ''), g = laibGitter(j, k, besonders(j, k), sparsam), ecken = g.positionen.length / 3;
    assert.deepEqual([g.normalen.length, g.farben.length, g.uv.length], [3 * ecken, 3 * ecken, 2 * ecken], ort);
    for (const feld of ['positionen', 'normalen', 'farben', 'uv']) assert.ok(g[feld].every(Number.isFinite), ort + ': ' + feld + ' endlich');
    assert.ok(g.farben.every(v => v >= 0), ort + ': keine negative Farbe');
    assert.ok(g.indizes.every(i => Number.isInteger(i) && i >= 0 && i < ecken), ort + ': gültige Indizes');
    for (let i = 0; i < ecken; i++) assert.ok(Math.abs(Math.hypot(...g.normalen.slice(3 * i, 3 * i + 3)) - 1) < 1e-6, ort + ': Normale ' + i + ' hat Länge 1');
    assert.ok(Math.abs(Math.min(...achse(g, 1))) <= .0005, ort + ': die Sohle liegt auf der Platte');
    // Jede Kante gehört genau zwei Dreiecken, in beiden Richtungen. Sonst sähe man in den Laib hinein.
    const stelle = i => g.positionen.slice(3 * i, 3 * i + 3).map(v => Math.round(v * 1e7)).join(), kanten = new Map();
    let volumen = 0;
    // Zwei Gitterlinien, die sich kreuzen, falten die Kruste übereinander.
    const zeile = (besonders(j, k) ? (sparsam ? 18 : 28) : (sparsam ? 10 : 14)) + 1, x = achse(g, 0);
    for (let i = zeile; i < ecken; i++) assert.ok(x[i] > x[i - zeile], ort + ': Falte an Ecke ' + i);
    for (let i = 0; i < g.indizes.length; i += 3) {
      const [a, b, c] = g.indizes.slice(i, i + 3), [p, q, r] = [a, b, c].map(n => g.positionen.slice(3 * n, 3 * n + 3));
      volumen += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) { const s = stelle(u) + '|' + stelle(v); kanten.set(s, (kanten.get(s) || 0) + 1); }
    }
    for (const [s, zahl] of kanten) {
      assert.equal(zahl, 1, ort + ': Kante doppelt ' + s);
      assert.ok(kanten.has(s.split('|').reverse().join('|')), ort + ': offene Kante ' + s);
    }
    assert.ok(volumen > .003 && volumen < .008, ort + ': die Flächen zeigen nach außen, Rauminhalt ' + volumen);
  }
});

test('Maße, Drehung und Platz: alle Laibe liegen ganz auf der Platte und berühren sich nicht', () => {
  for (const sparsam of FASSUNGEN) {
    const kaesten = PLAETZE.map(([j, k]) => {
      const f = laibForm(j, k), g = laibGitter(j, k, besonders(j, k), sparsam), ort = 'Platz ' + [j, k];
      const [x, y, z] = [0, 1, 2].map(q => achse(g, q));
      assert.ok(spanne(x) >= .32 && spanne(x) <= .36, ort + ': Länge ' + spanne(x));
      assert.ok(spanne(z) >= .19 && spanne(z) <= .22, ort + ': Breite ' + spanne(z));
      assert.ok(spanne(y) >= .115 && spanne(y) <= .145, ort + ': Höhe ' + spanne(y));
      assert.ok(Math.abs(f.dreh) <= .055, ort + ': Drehung ' + f.dreh);
      assert.deepEqual([f.x, f.z], [.44 * j, .28 * k]);
      const weltX = [], weltZ = [];
      for (const ex of [Math.min(...x), Math.max(...x)]) for (const ez of [Math.min(...z), Math.max(...z)]) {
        weltX.push(f.x + ex * Math.cos(f.dreh) + ez * Math.sin(f.dreh)); weltZ.push(f.z + ez * Math.cos(f.dreh) - ex * Math.sin(f.dreh));
      }
      assert.ok(Math.max(...weltX.map(Math.abs)) < PLATTE.x && Math.max(...weltZ.map(Math.abs)) < PLATTE.z, ort + ': alle Ecken auf der Platte');
      return { ort, x0: Math.min(...weltX), x1: Math.max(...weltX), z0: Math.min(...weltZ), z1: Math.max(...weltZ) };
    });
    for (const a of kaesten) for (const b of kaesten) if (a !== b)
      assert.ok(a.x1 < b.x0 || b.x1 < a.x0 || a.z1 < b.z0 || b.z1 < a.z0, a.ort + ' stößt an ' + b.ort);
  }
});

test('drei Kerben je Laib, nur am besonderen sind alle offen und die mittlere ist länger', () => {
  for (const [j, k] of PLAETZE) {
    const { schnitte } = laibForm(j, k), offen = schnitte.map(s => s.offen);
    assert.equal(schnitte.length, 3);
    if (besonders(j, k)) {
      assert.deepEqual(offen, [1, 1, 1]);
      assert.ok(Math.abs(schnitte[1].halb / schnitte[0].halb - 1.25) < 1e-9 && schnitte[0].halb === schnitte[2].halb, 'die mittlere Kerbe ist um ein Viertel länger');
    } else assert.equal(offen.filter(o => o <= .5).length, 1, 'Platz ' + [j, k] + ': eine Kerbe ist fast zugebacken');
  }
  // Die Kerben stecken im Umriss: Auf dem Scheitel liegt der Grund mehrere Millimeter tiefer als die Ränder links und rechts davon.
  const g = laibGitter(0, 1, true), scheitel = Array.from({ length: 45 }, (_, i) => g.positionen.slice(3 * (i * 29 + 14), 3 * (i * 29 + 14) + 2));
  const hoehen = (von, bis) => scheitel.filter(([x]) => x > von && x < bis).map(([, y]) => y);
  for (const { x } of laibForm(0, 1).schnitte) {
    const grund = Math.min(...hoehen(x - .012, x + .012)), rand = [hoehen(x - .034, x - .008), hoehen(x + .008, x + .034)].map(l => Math.max(...l));
    assert.ok((rand[0] + rand[1]) / 2 - grund > .006, 'Kerbe bei ' + x + ' ist ' + ((rand[0] + rand[1]) / 2 - grund) + ' m tief');
  }
});

test('die Krustenkarte liegt auch an den runden Enden ohne grobe Verzerrung auf', () => {
  for (const sparsam of FASSUNGEN) for (const [j, k] of PLAETZE) {
    const g = laibGitter(j, k, besonders(j, k), sparsam);
    let flaeche = 0, verzogen = 0;
    for (let i = 0; i < g.indizes.length; i += 3) {
      const ecken = g.indizes.slice(i, i + 3), [p, q, r] = ecken.map(n => g.positionen.slice(3 * n, 3 * n + 3)), [a, b, c] = ecken.map(n => g.uv.slice(2 * n, 2 * n + 2).map(v => v * .4));
      if (Math.min(p[1], q[1], r[1]) < .012) continue;
      // Streckung der Karte auf dem Dreieck: Verhältnis der beiden Hauptdehnungen.
      const u = q.map((v, n) => v - p[n]), v = r.map((w, n) => w - p[n]), [s, t] = [[b[0] - a[0], b[1] - a[1]], [c[0] - a[0], c[1] - a[1]]];
      const det = s[0] * t[1] - s[1] * t[0], du = u.map((w, n) => (w * t[1] - v[n] * s[1]) / det), dv = u.map((w, n) => (v[n] * s[0] - w * t[0]) / det);
      const e = Math.hypot(...du) ** 2, f = du.reduce((n, w, m) => n + w * dv[m], 0), h = Math.hypot(...dv) ** 2, wurzel = Math.sqrt((e - h) ** 2 / 4 + f * f);
      const kreuz = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      flaeche += kreuz;
      if (!(Math.sqrt(((e + h) / 2 + wurzel) / ((e + h) / 2 - wurzel)) <= 4)) verzogen += kreuz;
    }
    assert.ok(verzogen / flaeche < .035, 'Platz ' + [j, k] + (sparsam ? ', sparsam' : '') + ': ' + verzogen / flaeche + ' der Kruste mehr als 4:1 verzogen');
  }
});

test('Dreiecke bleiben im Budget, dieselbe Eingabe ergibt dasselbe Gitter', () => {
  for (const [sparsam, hoechstens] of [[false, 10400], [true, 5200]]) {
    const zahl = PLAETZE.reduce((n, [j, k]) => n + laibGitter(j, k, besonders(j, k), sparsam).indizes.length / 3, 2);
    assert.ok(zahl <= hoechstens, zahl + ' Dreiecke');
  }
  for (const [j, k] of PLAETZE) assert.deepEqual(laibGitter(j, k, besonders(j, k)), laibGitter(j, k, besonders(j, k)));
  assert.notDeepEqual(laibGitter(-1, 0).positionen, laibGitter(1, 0).positionen, 'kein Laib gleicht dem anderen');
});

test('der Laib fehlt genau ab der Übergabe durch Agnes, ohne diesen Schritt bleibt die Auslage voll', () => {
  assert.deepEqual(STUFEN.map((_, i) => laibLiegt(i, STUFEN)), STUFEN.map((_, i) => i === 0));
  assert.equal(laibLiegt(STUFEN.length, STUFEN), false, 'auch nach dem Abschluss');
  // Die Übergabe wird gesucht, nicht gezählt.
  const spaeter = [{ art: 'stationen' }, { art: 'gespraech', person: 0, zeile: 2 }, { art: 'gespraech', person: 2, zeile: 0 }, ...STUFEN];
  assert.deepEqual([0, 1, 2, 3, 4].map(s => laibLiegt(s, spaeter)), [true, true, true, true, false]);
  const ohne = STUFEN.filter(s => s.zeile !== 0);
  for (let s = 0; s <= ohne.length; s++) assert.equal(laibLiegt(s, ohne), true);
});
