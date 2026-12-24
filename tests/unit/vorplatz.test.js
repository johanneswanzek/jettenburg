'use strict';
// Vorplatz der Dorfstraße 4: Boden und Gras lesen dieselbe Form, und sie liegt vor der Torseite des Hauses.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lies = datei => fs.readFileSync(path.resolve(__dirname, '../../src', datei), 'utf8');
const wiese = lies('wiese.js'), welt = lies('welt.js'), ort = lies('ort.js');
const zahlen = (text, muster) => {
  const m = text.match(muster);
  assert.ok(m, 'nicht gefunden: ' + muster);
  return m.slice(1).map(Number);
};

test('Vorplatz: eine Form für Boden und Halme', () => {
  assert.equal((wiese + welt).match(/float vorplatz\(vec2 p\)/g)?.length, 1, 'genau eine Definition');
  assert.match(welt, /float nearDoor=vorplatz\(p\);/, 'der Boden nutzt sie');
  assert.match(wiese, /float w=.*vorplatz\(ort\)/, 'die Halme nutzen sie');
  assert.match(wiese, /float steht=.*texture2D\(sperre,karte\).*vorplatz\(stelle\)/, 'die Büschel nutzen sie und meiden Häuser und Hindernisse');
});

test('Vorplatz: liegt vor der Torseite der Dorfstraße 4', () => {
  const [x, z, nx, nz, vorn] = zahlen(wiese, /vorplatz\(vec2 p\)\{vec2 s=p-vec2\((.+?),(.+?)\);return max\(abs\(dot\(s,vec2\((.+?),(.+?)\)\)-(.+?)\)/);
  const [hausX, hausZ] = zahlen(ort, /\['Dorfstraße 4',(.+?),(.+?),/);
  const [winkel] = zahlen(ort, /place\(3,(.+?),w,d/);
  const [tiefe] = zahlen(ort, /function numberFour\(\)\{\s*const w=.+?,d=(.+?),/);
  assert.deepEqual([x, z], [hausX, hausZ], 'Mitte des Hauses');
  assert.ok(Math.abs(nx - Math.sin(winkel)) < .005 && Math.abs(nz - Math.cos(winkel)) < .005, 'Richtung der Torseite: ' + [nx, nz]);
  assert.ok(vorn > tiefe / 2 && vorn < tiefe / 2 + 1.5, 'Abstand der Mitte: ' + vorn);
});
