'use strict';
// Prüft die Werkstücke aus Blender (data/werkstuecke.js) und ihre Karten ohne Blender und ohne Browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
