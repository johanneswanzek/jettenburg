'use strict';
// Jede Karte hat eine aktuelle kleine Fassung für das erste Bild und eine komprimierte für die Grafikkarte (tools/kleine-karten.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { KTX, ORDNER, soll } = require('../../tools/kleine-karten.js');

test('jede Karte hat eine aktuelle kleine Fassung', () => {
  const klein = path.resolve(ORDNER, '../klein');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(klein, 'stand.json'), 'utf8')), soll(), 'Nach jeder neuen, geänderten oder gelöschten Karte: node tools/kleine-karten.js');
  assert.deepEqual(fs.readdirSync(klein).filter(n => n.endsWith('.webp')).sort(), Object.keys(soll()));
  for (const n of Object.keys(soll())) assert.ok(fs.statSync(path.join(klein, n)).size < 60000, n + ' ist für eine kleine Fassung zu groß');
});

test('jede Karte hat eine aktuelle komprimierte Fassung mit allen Verkleinerungsstufen', () => {
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(KTX, 'stand.json'), 'utf8')), soll(), 'Nach jeder neuen, geänderten oder gelöschten Karte: node tools/kleine-karten.js');
  assert.deepEqual(fs.readdirSync(KTX).filter(n => n.endsWith('.ktx2')).map(n => n.replace('.ktx2', '.webp')).sort(), Object.keys(soll()));
  for (const n of Object.keys(soll())) {
    const kopf = fs.readFileSync(path.join(KTX, n.replace('.webp', '.ktx2'))), breite = kopf.readUInt32LE(20), hoehe = kopf.readUInt32LE(24);
    assert.equal(kopf.toString('latin1', 1, 7), 'KTX 20', n);
    assert.ok(breite % 4 === 0 && hoehe % 4 === 0, n + ': Seiten müssen durch 4 teilbar sein, ' + breite + ' × ' + hoehe);
    assert.equal(kopf.readUInt32LE(40), Math.floor(Math.log2(Math.max(breite, hoehe))) + 1, n + ': Verkleinerungsstufen fehlen, komprimierte Karten bekommen im Browser keine');
  }
});

test('keine Karte aus tex() schaltet die Spiegelung ab, komprimierte Karten können das nicht', () => {
  const src = path.resolve(ORDNER, '../../src');
  assert.deepEqual(fs.readdirSync(src).filter(n => /\btex\([^\n]*flipY=false/.test(fs.readFileSync(path.join(src, n), 'utf8'))), []);
});
