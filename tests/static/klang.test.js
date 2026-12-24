'use strict';
// Musik- und Klangdateien gegen src/klangplan.js und Quellen.txt: Nichts fehlt, nichts liegt ungenutzt herum, alles hat eine Herkunft.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { MUSIK, KLAENGE } = require('../../src/klangplan.js');
const { STUFEN } = require('../../src/auftragsdaten.js');
const { NEBEN } = require('../../src/reihen.js');

const wurzel = path.resolve(__dirname, '../..');
const dateien = fs.readdirSync(path.join(wurzel, 'assets/audio')).map(n => n.replace(/\.mp3$/, ''));
const quellen = fs.readFileSync(path.join(wurzel, 'Quellen.txt'), 'utf8');

test('jede Musik- und Klangdatei steht im Klangplan und umgekehrt', () => {
  const soll = [...Object.keys(MUSIK), ...Object.entries(KLAENGE).flatMap(([n, k]) => Array.from({ length: k.fassungen }, (_, i) => 'K_' + n + i))];
  assert.deepEqual(soll.filter(n => !dateien.includes(n)), [], 'fehlende Dateien');
  const ander = /^(v\d+|r-[\w-]+|a-[\w-]+|Schritt\d+|Glocke|Holz|Wiese|Wasser)$/;
  assert.deepEqual(dateien.filter(n => !ander.test(n) && !soll.includes(n)), [], 'Dateien ohne Eintrag');
});

test('mindestens 15 neue Klänge, jedes Stück und jeder Klang steht in Quellen.txt', () => {
  assert.ok(Object.keys(KLAENGE).length >= 15);
  assert.deepEqual(Object.values(MUSIK).filter(titel => !quellen.includes('„' + titel + '“')), [], 'Stücke ohne Herkunft');
  assert.deepEqual(Object.keys(KLAENGE).filter(n => !new RegExp('\\b' + n + '\\b').test(quellen)), [], 'Klänge ohne Herkunft');
});

test('jede Handlung der Questreihen klingt, und alle Klänge der Auftragsstationen gibt es', () => {
  for (const s of STUFEN) if (s.klang !== undefined) assert.ok(s.klang in KLAENGE, s.aufgabe + ': ' + s.klang);
  for (const [id, a] of Object.entries(NEBEN)) for (const stufe of Object.values(a.stufen)) for (const z of stufe.ziele || []) if (z.ort) {
    assert.ok(z.klang, id + ' ist stumm: ' + z.aktion);
    assert.ok(z.klang in KLAENGE, id + ': ' + z.klang);
    assert.ok((z.fassung ?? 0) < KLAENGE[z.klang].fassungen, id + ': ' + z.klang + ' ' + z.fassung);
  }
});

test('beim Klopfen klingt nur der morsche Balken hohl', () => {
  // Fassung 2 von „Balken“ ist hohl. Ohne feste Fassung fiele das Los, und ein gesunder Balken klänge morsch.
  const balken = NEBEN.burg.stufen.suche.ziele.filter(z => z.klang === 'Balken');
  assert.deepEqual(balken.map(z => [z.ding === 'balkenMorsch', z.fassung === 2, z.fassung >= 0]), [[true, true, true], [false, false, true], [false, false, true]]);
});
