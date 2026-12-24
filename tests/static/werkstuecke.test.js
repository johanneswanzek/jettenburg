'use strict';
// Prüft die Werkstücke aus Blender (data/werkstuecke.js) und ihre Karten ohne Blender und ohne Browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const wurzel = path.resolve(__dirname, '../..');
function lade(datei, name) {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.join(wurzel, datei), 'utf8') + '\n;globalThis.__wert=' + name + ';', sandbox, { filename: datei });
  return sandbox.__wert;
}
const WERKSTUECKE = lade('data/werkstuecke.js', 'WERKSTUECKE'), schluessel = Object.keys(WERKSTUECKE);

function entpacke(text, Typ) {
  const roh = Buffer.from(text, 'base64');
  assert.equal(roh.length % 2, 0, 'ganze 16-Bit-Werte');
  return new Typ(roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.length));
}

// Eckpunkte in Metern, je drei ein Dreieck.
function punkte(key) {
  const { hoehe, teile } = WERKSTUECKE[key];
  return teile.flatMap(([, v, f]) => {
    const e = entpacke(v, Int16Array);
    return Array.from(entpacke(f, Uint16Array), i => [0, 1, 2].map(k => e[i * 8 + k] / 1e4 * hoehe));
  });
}

test('Werkstücke sind vollständig und ihre Geometrie ist gültig', () => {
  assert.ok(schluessel.length >= 1, 'mindestens ein Werkstück');
  for (const key of schluessel) {
    const { hoehe, teile } = WERKSTUECKE[key];
    assert.ok(hoehe > 0, key + ': Höhe');
    assert.ok(teile.length >= 1, key + ': mindestens ein Teil');
    let unten = Infinity, oben = -Infinity, dreiecke = 0;
    for (const [name, v, f] of teile) {
      const ecken = entpacke(v, Int16Array), index = entpacke(f, Uint16Array), anzahl = ecken.length / 8;
      assert.ok(anzahl >= 3 && Number.isInteger(anzahl), name + ': acht Werte je Ecke');
      assert.ok(index.length >= 3 && index.length % 3 === 0, name + ': drei Indizes je Dreieck');
      assert.ok(index.every(i => i < anzahl), name + ': Index zeigt auf eine vorhandene Ecke');
      dreiecke += index.length / 3;
      for (let i = 0; i < ecken.length; i += 8) {
        unten = Math.min(unten, ecken[i + 1]); oben = Math.max(oben, ecken[i + 1]);
        const laenge = Math.hypot(ecken[i + 3], ecken[i + 4], ecken[i + 5]) / 1e4;
        assert.ok(Math.abs(laenge - 1) <= .05, name + ', Ecke ' + i / 8 + ': Normale hat Länge ' + laenge.toFixed(3));
        for (const wert of [ecken[i + 6], ecken[i + 7]]) assert.ok(wert >= 0 && wert <= 4096, name + ', Ecke ' + i / 8 + ': Texturkoordinate ' + wert);
      }
    }
    assert.ok(Math.abs(oben - unten - 1e4) <= 2, key + ': y-Spanne ' + (oben - unten) + ' statt 10000');
    assert.ok(dreiecke <= 12000, key + ': ' + dreiecke + ' Dreiecke');
  }
});

test('Flächen der Werkstücke zeigen nach außen', () => {
  // Das Spiel zeichnet Werkstücke einseitig. Falscher Umlaufsinn macht sie unsichtbar.
  for (const key of schluessel) for (const [name, v, f] of WERKSTUECKE[key].teile) {
    const e = entpacke(v, Int16Array), index = entpacke(f, Uint16Array);
    let falsch = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 8, index[i + 1] * 8, index[i + 2] * 8];
      const u = [0, 1, 2].map(k => e[b + k] - e[a + k]), w = [0, 1, 2].map(k => e[c + k] - e[a + k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (n.reduce((s, x, k) => s + x * (e[a + 3 + k] + e[b + 3 + k] + e[c + 3 + k]), 0) < 0) falsch++;
    }
    assert.equal(falsch, 0, name + ': Dreiecke gegen die Normale');
  }
});

// Zählt aus der Sicht eines Auges die Bildpunkte, deren vorderste Fläche von hinten zu sehen ist.
// ecken: Punkte in Metern, je drei ein Dreieck. Alle Punkte liegen vor dem Auge.
function rueckseiten(ecken, auge, ziel, feld = 360) {
  const minus = (a, b) => a.map((v, i) => v - b[i]), skalar = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const eins = a => a.map(v => v / Math.hypot(...a));
  const vor = eins(minus(ziel, auge)), rechts = eins(kreuz(vor, [0, 1, 0])), hoch = kreuz(rechts, vor);
  const bild = ecken.map(p => { const d = minus(p, auge), t = skalar(d, vor); return [skalar(d, rechts) / t, skalar(d, hoch) / t, 1 / t]; });
  const weite = Math.max(...bild.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) * 1.01;
  for (const p of bild) { p[0] = (p[0] / weite + 1) * feld / 2; p[1] = (p[1] / weite + 1) * feld / 2; }
  const naehe = new Float64Array(feld * feld), hinten = new Uint8Array(feld * feld);
  for (let i = 0; i < bild.length; i += 3) {
    const [a, b, c] = [bild[i], bild[i + 1], bild[i + 2]], flaeche = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(flaeche) < 1e-9) continue;
    const [x0, x1, y0, y1] = [0, 1].flatMap(k => [Math.ceil(Math.min(a[k], b[k], c[k]) - .5), Math.floor(Math.max(a[k], b[k], c[k]) - .5)]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5;
      const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / flaeche, v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / flaeche;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const n = u * a[2] + v * b[2] + (1 - u - v) * c[2], platz = y * feld + x;
      if (n > naehe[platz]) { naehe[platz] = n; hinten[platz] = flaeche < 0 ? 1 : 0; }
    }
  }
  return hinten.reduce((n, h) => n + h, 0);
}

test('Werkstücke haben von keiner Seite ein Loch', () => {
  // Wer durch eine offene Stelle schaut, sieht die Rückseite der gegenüberliegenden Wand. Einseitig gezeichnet ist dort nichts.
  for (const key of schluessel) {
    const ecken = punkte(key);
    const grenze = k => [Math.min(...ecken.map(p => p[k])), Math.max(...ecken.map(p => p[k]))];
    const [x, y, z] = [0, 1, 2].map(grenze), mitte = [x, y, z].map(g => (g[0] + g[1]) / 2);
    const abstand = Math.hypot(x[1] - x[0], y[1] - y[0], z[1] - z[0]) / 2 + .4, offen = [];
    for (let i = 0; i < 24; i++) for (const auge of [.4, 1, 1.65]) {
      const w = i * Math.PI / 12, ort = [mitte[0] + abstand * Math.cos(w), auge, mitte[2] + abstand * Math.sin(w)];
      const n = rueckseiten(ecken, ort, mitte);
      if (n) offen.push(i * 15 + '° in ' + auge + ' m: ' + n);
    }
    assert.deepEqual(offen, [], key + ': Bildpunkte mit Rückseite je Blickrichtung und Augenhöhe');
  }
});

// Kleinster Abstand eines Dreiecks zum Ursprung in der Ebene, 0 wenn es ihn überdeckt. Punkte als [x, z].
function abstandZurMitte(ecken) {
  const strecken = ecken.map((a, i) => [a, ecken[(i + 1) % 3]]);
  const seiten = strecken.map(([a, b]) => a[0] * b[1] - a[1] * b[0]);
  if (seiten.some(s => s !== 0) && (seiten.every(s => s >= 0) || seiten.every(s => s <= 0))) return 0;
  return Math.min(...strecken.map(([a, b]) => {
    const d = [b[0] - a[0], b[1] - a[1]], lang = d[0] * d[0] + d[1] * d[1];
    const t = lang ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / lang)) : 0;
    return Math.hypot(a[0] + t * d[0], a[1] + t * d[1]);
  }));
}

test('Dorfbrunnen lässt den Schacht frei und hält die Maße', () => {
  assert.equal(abstandZurMitte([[-2, -2], [2, -2], [0, 2]]), 0, 'ein Dreieck über der Mitte zählt als Abdeckung');
  assert.equal(abstandZurMitte([[-2, 1], [2, 1], [0, 3]]), 1, 'eine Kante zählt näher als ihre Enden');

  assert.ok(WERKSTUECKE.dorfbrunnen, 'data/werkstuecke.js enthält dorfbrunnen');
  const ecken = punkte('dorfbrunnen'), hoehen = ecken.map(p => p[1]), oben = Math.max(...hoehen), unten = Math.min(...hoehen);
  assert.ok(oben >= .925 && oben <= .955, 'höchster Stein auf ' + oben.toFixed(3) + ' m');
  assert.ok(unten >= -.07 && unten <= -.03, 'unterster Punkt auf ' + unten.toFixed(3) + ' m');
  const aussen = Math.max(...ecken.map(p => Math.hypot(p[0], p[2])));
  assert.ok(aussen <= 1.6, 'Außenradius ' + aussen.toFixed(3) + ' m');
  assert.ok(ecken.length / 3 <= 4500, ecken.length / 3 + ' Dreiecke');

  let frei = Infinity;
  for (let i = 0; i < ecken.length; i += 3) {
    const dreieck = ecken.slice(i, i + 3);
    if (dreieck.some(p => p[1] > .7)) frei = Math.min(frei, abstandZurMitte(dreieck.map(p => [p[0], p[2]])));
  }
  assert.ok(Number.isFinite(frei), 'oberhalb des Wassers stehen Steine');
  assert.ok(frei >= 1.1, 'oberhalb des Wassers sind nur ' + frei.toFixed(3) + ' m um die Mitte frei');
});

// Abstände vom Start, in denen ein Strahl entlang einer Achse Dreiecke trifft, gleich von welcher Seite.
function treffer(ecken, start, achse, laenge) {
  const [u, v] = [0, 1, 2].filter(k => k !== achse), weiten = [];
  for (let i = 0; i < ecken.length; i += 3) {
    const [a, b, c] = ecken.slice(i, i + 3), kante = (p, q) => (q[u] - p[u]) * (start[v] - p[v]) - (q[v] - p[v]) * (start[u] - p[u]);
    const [wa, wb, wc] = [kante(b, c), kante(c, a), kante(a, b)], summe = wa + wb + wc;
    if (Math.abs(summe) < 1e-12 || Math.min(wa, wb, wc) < 0 && Math.max(wa, wb, wc) > 0) continue;
    const weite = ((wa * a[achse] + wb * b[achse] + wc * c[achse]) / summe - start[achse]) / Math.sign(laenge);
    if (weite >= 0 && weite <= Math.abs(laenge)) weiten.push(weite);
  }
  return weiten.sort((a, b) => a - b);
}

test('Brunnendach trägt und lässt den Giebel offen', () => {
  // Beide Hälften, wie market() in src/welt.js sie aufstellt. Höhen ab Brunnenboden.
  const haelfte = punkte('brunnendach'), dach = [...haelfte, ...haelfte.map(([x, y, z]) => [-x, y, -z])];
  assert.ok(haelfte.length / 3 <= 6000, haelfte.length / 3 + ' Dreiecke je Hälfte');
  const [x, y, z] = [0, 1, 2].map(k => dach.reduce(([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])], [Infinity, -Infinity]));
  assert.ok(Math.abs(x[1] - x[0] - 4.4) <= .03, 'Länge ' + (x[1] - x[0]).toFixed(3));
  assert.ok(Math.abs(z[1] - z[0] - 2.68) <= .08, 'Tiefe ' + (z[1] - z[0]).toFixed(3));
  assert.ok(y[0] > 2.6, 'tiefster Punkt ' + y[0].toFixed(3) + ', die Welle dreht bei 2,02');
  assert.ok(Math.abs(y[1] - 4.35) <= .02, 'First ' + y[1].toFixed(3));
  // Die Pfosten in market() sind 0,18 × 0,22 m stark und enden bei 3,39. Der Sattel liegt über der ganzen Fläche auf.
  for (const pfosten of [-1.44, 1.44]) for (const dx of [-.085, 0, .085]) for (const dz of [-.105, 0, .105]) {
    const [weite] = treffer(dach, [pfosten + dx, 3.2, dz], 1, .4);
    assert.ok(weite >= .16 && weite <= .19, 'Sattel über dem Pfosten bei ' + pfosten + ': ' + weite);
  }
  for (const seite of [-1, 1]) {
    for (const dz of [-.2, 0, .2]) assert.deepEqual(treffer(dach, [seite * 2.3, 3.53, dz], 0, -seite * .5), [], 'Giebel frei bei z ' + dz);
    for (const hoehe of [3.42, 3.68]) for (const dz of [-.24, .24]) assert.deepEqual(treffer(dach, [seite * 2.3, hoehe, dz], 0, -seite * .5), [], 'Ecke des Fensters');
    assert.ok(treffer(dach, [seite * 2.3, 4, .003], 0, -seite * .5).length, 'das Firstholz steht im Giebel');
  }
});

test('Werkstücke haben ihre wirkliche Größe', () => {
  // hoehe streckt das ganze Stück. Ein falscher Wert fällt sonst erst im Bild auf. Ein neues Werkstück trägt hier seine Höhe in Metern ein.
  const SOLL = { brunnendach: 1.6172, dorfbrunnen: .993, laufbrunnen: 2.38, markttisch: .9329 };
  assert.deepEqual(Object.fromEntries(schluessel.map(key => [key, WERKSTUECKE[key].hoehe])), SOLL);
});

test('jedes Teil hat seine drei Karten', () => {
  for (const key of schluessel) for (const [name] of WERKSTUECKE[key].teile) for (const art of ['farbe', 'normal', 'orm']) {
    const datei = 'assets/textures/' + name + '_' + art + '.webp', voll = path.join(wurzel, datei);
    assert.ok(fs.existsSync(voll), datei + ' fehlt');
    const inhalt = fs.readFileSync(voll);
    assert.equal(inhalt.toString('latin1', 0, 4), 'RIFF', datei);
    assert.equal(inhalt.toString('latin1', 8, 12), 'WEBP', datei);
    assert.ok(inhalt.length <= 600 * 1024, datei + ' ist ' + Math.round(inhalt.length / 1024) + ' KB groß');
  }
});

test('Werkstücke und Modellskripte gehören eins zu eins zusammen', () => {
  const skripte = fs.readdirSync(path.join(wurzel, 'werkstatt/blender/modelle')).filter(n => n.endsWith('.py')).map(n => n.slice(0, -3));
  assert.deepEqual([...schluessel].sort(), skripte.sort());
  const MODELS = lade('data/formen.js', 'MODELS');
  for (const key of schluessel) assert.ok(!(key in MODELS), key + ' gibt es schon in MODELS, beide landen in assets');
});

test('bauen.py lässt vorhandene Ausgaben unangetastet', t => {
  // Der Abbruch kommt vor dem Laden von Blender, deshalb genügt Python.
  const python = ['python3', 'python'].find(p => spawnSync(p, ['-c', 'import sys; sys.exit(sys.version_info < (3, 9))']).status === 0);
  if (!python) { assert.ok(!process.env.CI, 'im CI muss Python vorhanden sein'); return t.skip('Python fehlt'); }
  for (const name of ['werkstuecke.js', 'werk_' + schluessel[0] + '_farbe.webp', schluessel[0] + '_soll.png']) {
    const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'werkstuecke-'));
    try {
      fs.writeFileSync(path.join(ziel, name), 'schon da');
      const lauf = spawnSync(python, ['werkstatt/blender/bauen.py', ziel], { cwd: wurzel, encoding: 'utf8', timeout: 20000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
      assert.equal(lauf.status, 1, name + ': ' + lauf.stderr);
      assert.match(lauf.stderr, /nicht leer/, name);
      assert.deepEqual(fs.readdirSync(ziel), [name]);
      assert.equal(fs.readFileSync(path.join(ziel, name), 'utf8'), 'schon da');
    } finally { fs.rmSync(ziel, { recursive: true, force: true }); }
  }
});
