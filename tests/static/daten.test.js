'use strict';
// Prüft Erzähldaten und Tondateien ohne Browser. Fängt die häufigsten Fehler beim Ergänzen von Dialogen und Aufträgen ab.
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
const D = lade('data/dorf.js', 'D'), KAT = lade('data/kataster.js', 'KAT');
const ton = name => fs.existsSync(path.join(wurzel, 'assets/audio', name + '.mp3'));

test('jede Dialogzeile hat Sprecher, Text, Dauer und Tondatei', () => {
  assert.equal(D.durations.length, D.lines.length, 'eine Dauer je Zeile');
  D.lines.forEach(([sprecher, text], i) => {
    assert.ok(Number.isInteger(sprecher) && sprecher >= 0 && sprecher < D.people.length, 'Zeile ' + i + ': Sprecher ' + sprecher + ' unbekannt');
    assert.ok(typeof text === 'string' && text.trim().length > 3, 'Zeile ' + i + ': Text fehlt');
    assert.ok(D.durations[i] > .5 && D.durations[i] < 15, 'Zeile ' + i + ': Dauer unplausibel');
    assert.ok(ton('v' + i), 'assets/audio/v' + i + '.mp3 fehlt');
  });
});

test('jede Stimmdatei gehört zu einer Dialogzeile', () => {
  // Stimmen lädt das Spiel erst bei Bedarf. Der Browser-Test sieht deshalb keine verwaiste Datei.
  const verwaist = fs.readdirSync(path.join(wurzel, 'assets/audio')).filter(name => /^v\d+\.mp3$/.test(name) && Number(name.slice(1, -4)) >= D.lines.length);
  assert.deepEqual(verwaist, [], 'Stimmdateien ohne Zeile in D.lines');
});

test('Zwiegespräche verweisen auf Zeilen der beiden Gesprächspartner', () => {
  assert.equal(D.talks.length, D.people.length / 2, 'ein Gesprächspaar je zwei Bewohner');
  D.talks.forEach((runden, paar) => runden.forEach(runde => runde.forEach(id => {
    assert.ok(D.lines[id], 'Zeile ' + id + ' existiert');
    assert.ok([2 * paar, 2 * paar + 1].includes(D.lines[id][0]), 'Zeile ' + id + ' gehört nicht zu Paar ' + paar);
  })));
});

test('Auftragstabelle verweist nur auf vorhandene Zeilen und Personen', () => {
  const { STUFEN, PLAUDERN } = require('../../src/auftragsdaten.js');
  const verweise = [...STUFEN.filter(s => s.art === 'gespraech'), ...PLAUDERN];
  assert.ok(verweise.length >= 8, 'Gespräche gefunden');
  for (const { person, zeile } of verweise) {
    assert.ok(Number.isInteger(person) && person >= 0 && person <= 5, 'Person ' + person + ' ist keine sprechende Bewohnerin');
    assert.ok(D.lines[zeile], 'Zeile ' + zeile + ' existiert');
    assert.equal(D.lines[zeile][0], person, 'Zeile ' + zeile + ' spricht Person ' + person);
    assert.ok(ton('v' + zeile), 'assets/audio/v' + zeile + '.mp3 fehlt');
  }
});

test('Bewohner sind vollständig beschrieben', () => {
  assert.equal(D.people.length % 2, 0, 'Bewohner treten paarweise auf');
  for (const [name, beruf, farbe, start, , treff, , ziel] of D.people) {
    assert.ok(name && beruf, 'Name und Beruf');
    assert.match(farbe, /^[0-9a-f]{6}$/);
    for (const punkt of [start, treff, ziel]) assert.ok(punkt.length === 2 && punkt.every(Number.isFinite), name + ': Koordinaten');
  }
  assert.equal(new Set(D.people.map(p => p[0])).size, D.people.length, 'Namen sind eindeutig');
});

test('feste Klänge sind vorhanden', () => {
  const namen = ['Haerten', 'Laute', 'Wiese', 'Wasser', 'Glocke', 'Holz', ...Array.from({ length: 12 }, (_, i) => 'Schritt' + i)];
  for (const name of namen) assert.ok(ton(name), name + '.mp3 fehlt');
  // Die Zahl der Rufe steht in src/spiel.js. Hier genügt, dass die Reihe lückenlos ist.
  const rufe = fs.readdirSync(path.join(wurzel, 'assets/audio')).filter(n => /^ruf\d+\.mp3$/.test(n)).length;
  for (let i = 0; i < rufe; i++) assert.ok(ton('ruf' + i), 'ruf' + i + '.mp3 fehlt (Reihe hat Lücken)');
});

test('Kataster ist plausibel', () => {
  assert.ok(KAT.buildings.length > 300 && KAT.roads.length > 80, 'Gebäude und Wege vorhanden');
  for (const [id, , , umriss] of KAT.buildings) assert.ok(Number.isInteger(id) && umriss.length >= 3, 'Gebäude ' + id);
  for (const [, breite, punkte] of KAT.roads) assert.ok(breite > 0 && punkte.length >= 2, 'Weg mit Breite und Verlauf');
  assert.match(fs.readFileSync(path.join(wurzel, 'data/kataster.js'), 'utf8').slice(0, 200), /OpenStreetMap/, 'ODbL-Hinweis bleibt am Dateianfang');
});

test('Quellenverzeichnis nennt die Lizenzdateien an ihrem Ort', () => {
  const quellen = fs.readFileSync(path.join(wurzel, 'Quellen.txt'), 'utf8');
  for (const datei of ['vendor/THREE-LICENSE.txt', 'assets/fonts/cinzel-OFL.txt', 'assets/fonts/alegreya-OFL.txt']) {
    assert.ok(fs.existsSync(path.join(wurzel, datei)), datei + ' fehlt');
    assert.ok(quellen.includes(datei), 'Quellen.txt nennt ' + datei);
  }
});
