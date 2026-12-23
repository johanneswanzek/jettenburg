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

// Auf langsamen Rechnern dauert jedes Bild über eine Sekunde. Eine Markierung muss trotzdem nach 15 Sekunden frei werden.
test('eine Markierung wird nach 15 Sekunden Uhrzeit frei, auch wenn kein Bild gezählt wird', t => {
  let uhr = 0, markiert = false;
  const felder = [];
  const element = () => {
    let inhalt = '';
    const e = { style: {}, addEventListener() {}, append() {}, contains: () => true, get textContent() { return inhalt; }, set textContent(w) { inhalt = w; markiert = false; } };
    felder.push(e);
    return e;
  };
  const attrappen = {
    location: { search: '?messung=1' }, document: { createElement: element, body: { append() {} } }, performance: { now: () => uhr },
    getSelection: () => ({ get isCollapsed() { return !markiert; }, anchorNode: null }),
    renderer: { info: { render: { triangles: 1, calls: 1 }, memory: { textures: 1 } } }, factor: 1, knapp: false, small: true, innerWidth: 1, innerHeight: 1, devicePixelRatio: 1
  };
  for (const [name, wert] of Object.entries(attrappen)) Object.defineProperty(globalThis, name, { value: wert, configurable: true, writable: true });
  t.after(() => { for (const name of Object.keys(attrappen)) delete globalThis[name]; });
  const { zeigeMessung } = require('../../src/messung.js');
  zeigeMessung(.02);
  markiert = true;
  zeigeMessung(2);
  uhr = 14000; zeigeMessung(2);
  assert.equal(markiert, true);
  uhr = 15000; zeigeMessung(2);
  assert.equal(markiert, false);
});
