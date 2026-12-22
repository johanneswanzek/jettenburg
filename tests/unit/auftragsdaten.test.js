'use strict';
// Auftragstabelle und Gesprächsregel ohne Browser. Dieselbe Datei läuft im Browser als klassisches Skript.
const test = require('node:test');
const assert = require('node:assert/strict');
const { AUFTRAEGE, ABSCHLUSS, PLAUDERN, STUFEN, folgeErreicht, gespraechsSchritt } = require('../../src/auftragsdaten.js');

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

// So leitet src/auftrag.js die Werte für den Rest des Spiels ab.
const kapitel = () => { let erste = 0; return AUFTRAEGE.map(a => { const k = [erste, a.titel, a.lohn]; erste += a.stufen.length; return k }) };
const personen = () => STUFEN.map(s => s.art === 'gespraech' ? s.person : null);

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
  assert.deepEqual(personen(), questPeopleAlt);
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
  assert.deepEqual(kapitel(), [
    [0, 'Der erste Laib', 'Ein Stück Zwetschgenfladen'],
    [3, 'Minze am Hollbach', 'Drei Zweige Bachminze'],
    [5, 'Der lose Keil', 'Ein Stück blaues Leinen'],
    [8, 'Durst im Ochsen', 'Ein Platz am Wirtstisch']
  ]);
});

test('elf Aufgabentexte samt Abschluss', () => {
  assert.deepEqual([...STUFEN.map(s => s.aufgabe), ABSCHLUSS], [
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
