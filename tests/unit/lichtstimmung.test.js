'use strict';
// Lichtstimmungen: dasselbe Modul läuft im Browser. Der Standard darf nicht unbemerkt wandern.
const test = require('node:test');
const assert = require('node:assert/strict');
const { STIMMUNGEN, LUFTWERTE, STANDARD_STIMMUNG, stimmungAus, stimmungGenannt } = require('../../src/lichtstimmung.js');

test('alle Stimmungen haben dieselben Felder', () => {
  assert.deepEqual(Object.keys(STIMMUNGEN).sort(), ['abend', 'morgen', 'nachmittag', 'nacht']);
  const felder = Object.keys(STIMMUNGEN.nachmittag).sort();
  for (const [name, s] of Object.entries(STIMMUNGEN)) {
    assert.deepEqual(Object.keys(s).sort(), felder, name);
    for (const [feld, wert] of Object.entries(s)) {
      if (feld === 'sonneVersatz') assert.ok(Array.isArray(wert) && wert.length === 3 && wert.every(Number.isFinite), name + '.sonneVersatz');
      else assert.ok(Number.isFinite(wert) && wert >= 0, name + '.' + feld + ' ist eine Zahl');
    }
  }
});

// Abgestimmt auf das Zielbild „Klarer Nachmittag“ (#340). Wer die Werte ändert, vergleicht vorher Bilder.
test('der Standard ist der Nachmittag mit genau diesen Werten', () => {
  assert.equal(STANDARD_STIMMUNG, 'nachmittag');
  const n = STIMMUNGEN.nachmittag;
  assert.equal(n.belichtung, 2.02);
  assert.equal(n.nebelFarbe, 0xe9dfc6);
  assert.equal(n.nebelDichte, .0071);
  assert.equal(n.sonneFarbe, 0xffe6bd);
  assert.equal(n.sonneStaerke, 8.4);
  assert.deepEqual(n.sonneVersatz, [39, 43, -34]);
  assert.equal(n.himmelOben, 0xb8ceff);
  assert.equal(n.himmelUnten, 0xe8c39a);
  assert.equal(n.himmelStaerke, .46);
  assert.equal(n.aufhellerFarbe, 0xffefd2);
  assert.equal(n.aufhellerStaerke, .16);
  assert.equal(n.himmelToenung, 0xe4efff, 'Klarer Nachmittag: blaues Himmelsbild wie im Zielbild');
  assert.equal(n.spiegelToenung, 0xffffff, 'Spiegelung unverändert');
  assert.equal(n.rauchFarbe, 0xdbd6c6);
  assert.equal(n.schattenWeite, 38);
});

test('jede Stimmung hat Luft und Himmel mit denselben Feldern', () => {
  assert.deepEqual(Object.keys(LUFTWERTE).sort(), Object.keys(STIMMUNGEN).sort());
  const felder = Object.keys(LUFTWERTE.nachmittag).sort();
  for (const [name, w] of Object.entries(LUFTWERTE)) {
    assert.deepEqual(Object.keys(w).sort(), felder, name);
    for (const feld of ['kuehl', 'warm', 'glut']) assert.ok(w[feld].length === 3 && w[feld].every(n => Number.isFinite(n) && n >= 0), name + '.' + feld);
    for (const feld of felder.filter(f => !['kuehl', 'warm', 'glut', 'himmelBild'].includes(f))) assert.ok(Number.isFinite(w[feld]), name + '.' + feld);
  }
});

test('der Abend steht tiefer in der Sonne als der Nachmittag', () => {
  const winkel = ([x, y, z]) => Math.atan2(y, Math.hypot(x, z));
  assert.ok(winkel(STIMMUNGEN.abend.sonneVersatz) < winkel(STIMMUNGEN.nachmittag.sonneVersatz) / 1.5);
  assert.ok(STIMMUNGEN.abend.schattenWeite >= STIMMUNGEN.nachmittag.schattenWeite, 'lange Schatten brauchen mindestens so viel Schattenbereich');
});

test('stimmungAus wählt aus der Adresse und fällt auf den Nachmittag zurück', () => {
  assert.equal(stimmungAus('?licht=abend'), 'abend');
  assert.equal(stimmungAus('?x=1&licht=abend'), 'abend');
  assert.equal(stimmungAus('?licht=nachmittag'), 'nachmittag');
  for (const suche of ['', '?', '?licht=', '?licht=mitternacht', '?licht=ABEND', '?licht=constructor', '?licht=__proto__', '?Licht=abend', undefined, null, 5])
    assert.equal(stimmungAus(suche), 'nachmittag', String(suche));
});

test('stimmungGenannt nennt nur vorhandene Stimmungen', () => {
  assert.equal(stimmungGenannt('?licht=abend'), 'abend');
  for (const suche of ['', '?licht=', '?licht=mond', '?licht=constructor', undefined])
    assert.equal(stimmungGenannt(suche), null, String(suche));
});
