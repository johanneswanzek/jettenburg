'use strict';
// Auftragstabelle und Gesprächsregel ohne Browser. Dieselbe Datei läuft im Browser als klassisches Skript.
const test = require('node:test');
const assert = require('node:assert/strict');
const { PLAUDERN, STUFEN, KAPITEL, PERSONEN, AUFGABEN, ABSCHLUSS, ABSCHLUSS_KURZ, abschluss, folgeErreicht, gespraechsSchritt } = require('../../src/auftragsdaten.js');

// Die frühere Kette aus use() in src/spiel.js, Wort für Wort. Sie ist die Vorgabe für gespraechsSchritt.
const questPeopleAlt = [0, 2, 0, 3, null, 5, 4, 5, null, null];
function alteRegel(stage, i) {
  let n = i + 3, change = null;
  if (i === 0 && stage === 0) { change = 1; n = 0 }
  else if (i === 2 && stage === 1) { change = 2; n = 1 }
  else if (i === 0 && stage === 2) { change = 3; n = 2 }
  else if (stage >= 3 && i === questPeopleAlt[stage]) { change = stage + 1; n = ({ 3: 6, 5: 28, 6: 29, 7: 8 })[stage] }
  else if (i === 0 && stage >= 3) n = 30;
  else if (i === 2 && stage >= 2) n = 31;
  return { zeile: n, naechste: change };
}

test('jede Kombination aus Stufe und Person wie bisher', () => {
  let faelle = 0;
  for (let stufe = 0; stufe <= 10; stufe++) for (let person = 0; person <= 5; person++) {
    assert.deepEqual(gespraechsSchritt(stufe, person), alteRegel(stufe, person), 'Stufe ' + stufe + ', Person ' + person);
    faelle++;
  }
  assert.equal(faelle, 66);
});

test('Stufen der Art stationen haben keine Auftragsperson', () => {
  const stationen = STUFEN.map((s, i) => s.art === 'stationen' ? i : -1).filter(i => i >= 0);
  assert.deepEqual(stationen, [4, 8, 9]);
  for (const stufe of stationen) {
    assert.equal(STUFEN[stufe].person, undefined, 'Stufe ' + stufe);
    for (let person = 0; person <= 5; person++) assert.equal(gespraechsSchritt(stufe, person).naechste, null, 'Stufe ' + stufe + ', Person ' + person);
  }
  for (const s of STUFEN) assert.ok(['gespraech', 'stationen'].includes(s.art), s.aufgabe);
  assert.deepEqual(PERSONEN, questPeopleAlt);
});

test('nach dem Abschluss wird nur geplaudert', () => {
  assert.equal(STUFEN.length, 10);
  for (const stufe of [STUFEN.length, STUFEN.length + 3]) {
    assert.deepEqual(gespraechsSchritt(stufe, 0), { zeile: 30, naechste: null });
    assert.deepEqual(gespraechsSchritt(stufe, 2), { zeile: 31, naechste: null });
    for (const person of [1, 3, 4, 5]) assert.deepEqual(gespraechsSchritt(stufe, person), { zeile: person + 3, naechste: null });
  }
  assert.deepEqual(PLAUDERN, [{ person: 0, abStufe: 3, zeile: 30 }, { person: 2, abStufe: 2, zeile: 31 }]);
});

test('abgeleitete Kapitel beginnen bei 0, 3, 5, 8', () => {
  assert.deepEqual(KAPITEL, [
    [0, 'Der erste Laib', 'Ein Stück Zwetschgenfladen'],
    [3, 'Minze am Hollbach', 'Drei Zweige Bachminze'],
    [5, 'Der lose Keil', 'Ein Stück blaues Leinen'],
    [8, 'Durst im Ochsen', 'Ein Platz am Wirtstisch']
  ]);
});

test('elf Aufgabentexte samt Abschluss', () => {
  assert.deepEqual(AUFGABEN, [
    'Sprich mit Agnes Beck am Brunnen',
    'Bring Konrad Sauter das Brot zur Kirche',
    'Kehre zu Agnes Beck zurück',
    'Frag Elsbeth nach der Minze',
    'Pflücke drei Zweige am Hollbach',
    'Frag Lene, was am Webstuhl klappert',
    'Bitte Veit um einen Keil aus Eiche',
    'Bring Lene den Eichenkeil',
    'Fülle den Krug am Brunnen in der Brunnenstraße',
    'Schenke an drei Tischen beim Ochsen Minzwasser aus',
    'Alle vier Aufträge erfüllt'
  ]);
});

test('eine Folge gilt erst nach ihrer Stufe', () => {
  const stufe = STUFEN.findIndex(s => s.folge === 'wirtstisch');
  assert.equal(stufe, 9, 'der Platz am Wirtstisch folgt auf den letzten Ausschank');
  assert.deepEqual([stufe - 1, stufe, stufe + 1, stufe + 4].map(s => folgeErreicht(s, 'wirtstisch')), [false, false, true, true]);
  const keil = STUFEN.findIndex(s => s.folge === 'webstuhl-fest');
  assert.equal(keil, 7, 'der Webstuhl ist fest, sobald Lene den Eichenkeil hat');
  assert.deepEqual([0, keil - 1, keil, keil + 1, STUFEN.length].map(s => folgeErreicht(s, 'webstuhl-fest')), [false, false, false, true, true]);
  assert.equal(folgeErreicht(STUFEN.length, 'gibt es nicht'), false);
  assert.equal(folgeErreicht(STUFEN.length, undefined), false, 'Stufen ohne Folge zählen nicht als Treffer');
});

const felder = namen => STUFEN.flatMap((s, i) => namen.some(n => n in s) ? [[i, ...namen.map(n => s[n])]] : []);

test('Stationen wie bisher', () => {
  assert.deepEqual(felder(['ort', 'aktion', 'hoehe', 'gegenstand', 'danach', 'orte']), [
    [4, 'Hollbach', 'Minze pflücken', .98, 'minze', 'weg', [[-119, 96.2], [-112, 94.6], [-105, 98.5]]],
    [8, 'Brunnenstraße', 'Krug füllen', 1.96, undefined, undefined, [[56.58, 31.14]]],
    [9, 'Zum Ochsen', 'Minzwasser ausschenken', 1.63, 'becher', 'da', [[146.09, 53.01], [151.64, 49.12], [141.95, 54.32]]]
  ]);
});

test('Hinweise und Glocke wie bisher', () => {
  assert.deepEqual(felder(['hinweis']), [
    [1, 'Erhalten · Ein warmer Brotlaib'],
    [2, 'Überbracht · Ein warmer Brotlaib'],
    [4, 'Karte · Hollbach'],
    [7, 'Erhalten · Ein Keil aus Eiche'],
    [9, 'Gefüllt · Ein Krug mit frischer Minze']
  ]);
  assert.deepEqual(felder(['glocke']), [[2, 3]]);
});

test('Abschlusstexte folgen der Zahl der Aufträge', () => {
  assert.equal(ABSCHLUSS, 'Alle vier Aufträge erfüllt');
  assert.equal(ABSCHLUSS_KURZ, 'Vier Aufträge erfüllt');
  assert.equal(abschluss(5), 'fünf Aufträge erfüllt');
  assert.equal(abschluss(12), 'zwölf Aufträge erfüllt');
  assert.equal(abschluss(13), '13 Aufträge erfüllt');
});
