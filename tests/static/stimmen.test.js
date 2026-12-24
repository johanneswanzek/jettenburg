'use strict';
// Jede gesprochene Zeile gegen Besetzung und Messprotokoll aus werkstatt/stimmen: Text, Stimme, Dauer und Lautheit der Aufnahme passen zum Spiel.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { sprecher, zeilen } = require('../../werkstatt/stimmen/zeilen.js');

const wurzel = path.resolve(__dirname, '../..');
const lies = name => JSON.parse(fs.readFileSync(path.join(wurzel, 'werkstatt/stimmen', name), 'utf8'));
const besetzung = lies('besetzung.json'), aufnahmen = lies('aufnahmen.json');

test('jede Person hat eine eigene, vollständig beschriebene Stimme', () => {
  assert.deepEqual(sprecher.filter(p => !besetzung[p]), [], 'nicht besetzt');
  assert.deepEqual(Object.keys(besetzung).filter(p => !sprecher.includes(p)), [], 'besetzt, aber stumm');
  for (const [name, r] of Object.entries(besetzung)) {
    assert.match(r.voice_id, /^[A-Za-z0-9]{20}$/, name);
    for (const feld of ['stimme', 'alter', 'sprechweise']) assert.ok(r[feld]?.length > 2, name + ': ' + feld);
    assert.equal(r.regie.length, 2, name + ': zwei Regieworte');
  }
  // Strenger als nötig: Nicht nur in derselben Szene, im ganzen Dorf klingen keine zwei gleich.
  const kennungen = Object.values(besetzung).map(r => r.voice_id);
  assert.equal(new Set(kennungen).size, kennungen.length, 'eine Stimme für zwei Personen');
});

test('jede Zeile ist mit ihrem heutigen Text aufgenommen und gemessen', () => {
  const alt = zeilen.filter(z => aufnahmen[z.datei]?.text !== z.text).map(z => z.datei);
  assert.deepEqual(alt, [], 'Text geändert oder nie gemessen: python3 werkstatt/stimmen/stimmen.py offen');
  assert.deepEqual(Object.keys(aufnahmen).filter(n => !zeilen.some(z => z.datei === n)), [], 'Aufnahmen ohne Zeile');
  // Eine Prüfsumme und nicht die Größe: Bei fester Bitrate ist auch eine lautere Fassung gleich groß.
  const anders = zeilen.filter(z => crypto.createHash('sha256').update(fs.readFileSync(path.join(wurzel, 'assets/audio', z.datei + '.mp3'))).digest('hex').slice(0, 16) !== aufnahmen[z.datei].sha256).map(z => z.datei);
  assert.deepEqual(anders, [], 'Datei seit der Messung ausgetauscht: python3 werkstatt/stimmen/stimmen.py messen');
});

test('alle Stimmen liegen höchstens 2 LU auseinander, die Dauer passt zur Aufnahme', () => {
  const laut = Object.values(aufnahmen).map(a => a.lufs);
  assert.ok(Math.max(...laut) - Math.min(...laut) <= 2, Math.min(...laut) + ' bis ' + Math.max(...laut) + ' LUFS');
  for (const { datei, dauer } of zeilen) if (dauer !== undefined) assert.ok(Math.abs(aufnahmen[datei].dauer - dauer) < .2, datei + ': ' + dauer + ' s im Spiel, ' + aufnahmen[datei].dauer + ' s aufgenommen');
});
