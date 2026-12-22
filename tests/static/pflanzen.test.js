'use strict';
// Pflanzen von Poly Haven (data/pflanzen.js): Geometrie heil, im Budget, Karte vorhanden, jede Art wird im Dorf benutzt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const lies = datei => fs.readFileSync(path.join(__dirname, '../..', datei), 'utf8');
const PFLANZEN = vm.runInNewContext(lies('data/pflanzen.js') + '\n;PFLANZEN');
const feld = (text, Typ) => { const b = Buffer.from(text, 'base64'); return new Typ(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('Jede Pflanze ist heil und bleibt im Budget', () => {
  assert.equal(Object.keys(PFLANZEN).length, 7);
  for (const [art, formen] of Object.entries(PFLANZEN)) {
    assert.ok(formen.length >= 2, art + ' hat mehrere Wuchsformen');
    assert.ok(fs.existsSync(path.join(__dirname, '../../assets/textures/pfl_' + art + '.webp')), 'Karte für ' + art);
    // Die sparsame Fassung zeichnet nur die letzte Form, sie muss leichter sein als die übrigen im Mittel.
    const laengen = formen.map(([, , f]) => f.length), leicht = laengen.pop();
    assert.ok(leicht < laengen.reduce((a, b) => a + b, 0) / laengen.length, art + ': letzte Form ist leicht');
    for (const [hoehe, v, f] of formen) {
      const ecken = feld(v, Int16Array), index = feld(f, Uint16Array);
      assert.ok(hoehe > .01 && hoehe < .5, art + ': natürliche Höhe ' + hoehe);
      assert.equal(ecken.length % 8, 0);
      assert.ok(index.length / 3 <= 2700, art + ': ' + index.length / 3 + ' Dreiecke');
      assert.ok(index.every(i => i < ecken.length / 8), art + ': Index zeigt auf eine vorhandene Ecke');
      let oben = 0;for (let i = 1; i < ecken.length; i += 8) oben = Math.max(oben, ecken[i]);
      assert.ok(Math.abs(oben - 10000) <= 1, art + ' hat die Höhe 1');
    }
  }
});

test('Beet und Wiese setzen nur Pflanzen, die es gibt', () => {
  const benutzt = new Set([...(lies('src/alltag.js') + lies('src/gruen.js')).matchAll(/pick\(\[('[a-z]+'(?:,'[a-z]+')*)\]\)/g)].flatMap(m => m[1].replace(/'/g, '').split(',')));
  assert.deepEqual([...benutzt].sort(), Object.keys(PFLANZEN).sort());
});
