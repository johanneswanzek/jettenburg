'use strict';
// Lichtstimmungen: dieselbe Datei läuft im Browser als klassisches Skript. Der Standard darf nicht unbemerkt wandern.
const test = require('node:test');
const assert = require('node:assert/strict');
const { STIMMUNGEN, STANDARD_STIMMUNG, stimmungAus, stimmungGenannt } = require('../../src/lichtstimmung.js');

test('beide Stimmungen haben dieselben Felder', () => {
  assert.deepEqual(Object.keys(STIMMUNGEN).sort(), ['abend', 'nachmittag']);
  const felder = Object.keys(STIMMUNGEN.nachmittag).sort();
  assert.deepEqual(Object.keys(STIMMUNGEN.abend).sort(), felder);
  for (const [name, s] of Object.entries(STIMMUNGEN)) {
    for (const [feld, wert] of Object.entries(s)) {
      if (feld === 'sonneVersatz') assert.ok(Array.isArray(wert) && wert.length === 3 && wert.every(Number.isFinite), name + '.sonneVersatz');
      else assert.ok(Number.isFinite(wert) && wert >= 0, name + '.' + feld + ' ist eine Zahl');
    }
  }
});

test('der Standard ist der Nachmittag mit genau diesen Werten', () => {
  assert.equal(STANDARD_STIMMUNG, 'nachmittag');
  const n = STIMMUNGEN.nachmittag;
  assert.equal(n.belichtung, 1.42);
  assert.equal(n.nebelFarbe, 0xe9dfc6);
  assert.equal(n.nebelDichte, .0071);
  assert.equal(n.sonneFarbe, 0xffe6bd);
  assert.equal(n.sonneStaerke, 5.2);
  assert.deepEqual(n.sonneVersatz, [39, 43, -34]);
  assert.equal(n.himmelOben, 0xd3e0ff);
  assert.equal(n.himmelUnten, 0xe3c7b2);
  assert.equal(n.himmelStaerke, .62);
  assert.equal(n.aufhellerFarbe, 0xffefd2);
  assert.equal(n.aufhellerStaerke, .22);
  assert.equal(n.himmelToenung, 0xfff7ea, 'Farbe der Himmelskugel wie bisher');
  assert.equal(n.spiegelToenung, 0xffffff, 'Spiegelung unverändert');
  assert.equal(n.rauchFarbe, 0xdbd6c6);
  assert.equal(n.schattenWeite, 38);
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
  for (const suche of ['', '?', '?licht=', '?licht=nacht', '?licht=ABEND', '?licht=constructor', '?licht=__proto__', '?Licht=abend', undefined, null, 5])
    assert.equal(stimmungAus(suche), 'nachmittag', String(suche));
});

test('stimmungGenannt nennt nur vorhandene Stimmungen', () => {
  assert.equal(stimmungGenannt('?licht=abend'), 'abend');
  for (const suche of ['', '?licht=', '?licht=mond', '?licht=constructor', undefined])
    assert.equal(stimmungGenannt(suche), null, String(suche));
});
