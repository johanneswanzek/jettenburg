'use strict';
// Messanzeige: Schalter in der Adresse und Auswertung der Bildzeiten.
const test = require('node:test');
const assert = require('node:assert/strict');
const { messungAus, messwerte } = require('../../src/messung.js');

test('nur messung=1 schaltet die Anzeige ein', () => {
  assert.equal(messungAus('?messung=1'), true);
  assert.equal(messungAus('?licht=abend&messung=1'), true);
  for (const suche of ['?messung=', '?messung=ja', '', undefined]) assert.equal(messungAus(suche), false, String(suche));
});

test('messwerte mittelt und nimmt für schlecht das längste Hundertstel', () => {
  const w = messwerte([...Array(99).fill(.02), .1]);
  assert.equal(Math.round(w.schlecht * 1000) / 1000, 10);
  assert.equal(Math.round(w.zeit * 1000) / 1000, 20.8);
  assert.equal(Math.round(w.mittel * 100) / 100, 48.08);
  assert.deepEqual(messwerte([]), { mittel: 0, schlecht: 0, zeit: 0 });
});
