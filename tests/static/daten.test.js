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

// Wo der Dateiname einer Textur vom Namen der Quelle abweicht: Grundname → Wort, das in Quellen.txt stehen muss.
const HERKUNFT = [
  [/^(kaufmann|kittel|leinen|tracht|wams|wirt)$/, 'https://grab3d.com/models/characters/'],
  [/^mh_(blue|braue|brown|green|kopf\d|kurz|lang|welle)$/, 'makehuman_system_assets'], [/^werk_(laufbrunnen|brunnendach)$/, 'Laufbrunnen in der Brunnenstraße und Ziegeldach des Marktbrunnens'], [/^werk_dorfbrunnen$/, 'werk_dorfbrunnen_'], [/^werk_markttisch$/, 'werk_markttisch_'],
  [/^obj_eimer\d$/, 'wooden_bucket_01'], [/^obj_fass\d$/, 'wooden_barrels_01'], [/^obj_gras\d$/, 'grass_medium_01'], [/^obj_kiste\d$/, 'wooden_crate_01'], [/^obj_korb\d$/, 'wicker_basket_01'],
  [/^obj_krug\d$/, 'jug_01'], [/^obj_leiter\d$/, 'wooden_ladder'], [/^obj_licht\d$/, 'wooden_lantern_01'], [/^obj_strauch\d$/, 'shrub_02'], [/^obj_topf\d$/, 'ceramic_pot'],
  [/^pfl_ampfer$/, 'shrub_sorrel_01'], [/^pfl_farn$/, 'fern_02'], [/^pfl_immergruen$/, 'periwinkle_plant'], [/^pfl_klee$/, 'weed_plant_02'], [/^pfl_loewenzahn$/, 'dandelion_01'],
  [/^pfl_nessel$/, 'nettle_plant'], [/^pfl_ringelblume$/, 'flower_ursinia']
];
function ohneHerkunft(dateien, quellen) {
  return dateien.filter(datei => {
    const name = datei.replace(/\.webp$/, '').replace(/_(n|arm|farbe|relief|stoff|normal|orm)$/, '').replace(/^ph_/, '');
    const wort = HERKUNFT.find(([muster]) => muster.test(name))?.[1] ?? name;
    return !new RegExp('(^|[^\\w-]|ph_)' + wort.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + (/\w$/.test(wort) && !wort.endsWith('_') ? '(?=[^\\w-]|$)' : '')).test(quellen);
  });
}
test('jede Textur hat eine Herkunft in Quellen.txt', () => {
  const quellen = fs.readFileSync(path.join(wurzel, 'Quellen.txt'), 'utf8');
  // Auch Namen, die nur mit einem bekannten beginnen oder als Teil eines anderen Wortes vorkommen, brauchen einen Eintrag.
  const fehlt = ['unbekannt_01_n.webp', 'pfl_distel.webp', 'obj_fassade_neu.webp', 'mh_neu.webp', 'stone.webp'];
  assert.deepEqual(ohneHerkunft(fehlt, quellen), fehlt, 'die Prüfung erkennt Fehlendes');
  assert.deepEqual(ohneHerkunft(fs.readdirSync(path.join(wurzel, 'assets/textures')), quellen), [], 'Quelle in Quellen.txt eintragen, bei abweichendem Namen dazu HERKUNFT ergänzen');
});

test('Quellenverzeichnis nennt die Lizenzdateien an ihrem Ort', () => {
  const quellen = fs.readFileSync(path.join(wurzel, 'Quellen.txt'), 'utf8');
  for (const datei of ['vendor/THREE-LICENSE.txt', 'assets/fonts/cinzel-OFL.txt', 'assets/fonts/alegreya-OFL.txt']) {
    assert.ok(fs.existsSync(path.join(wurzel, datei)), datei + ' fehlt');
    assert.ok(quellen.includes(datei), 'Quellen.txt nennt ' + datei);
  }
});
