'use strict';
// Was Dorfplan und kleine Karte zeigen, ohne Browser: Liste der offenen Aufträge, Lage der Marken, Sätze zu den Orten.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CHRONIK, SIEGEL, chronikZeile, himmelsrichtung, planAuftraege, planMarken } = require('../../src/planziele.js');
const { erledige, neuerLauf, stufeVon } = require('../../src/reihenlauf.js');
const { NEBEN } = require('../../src/reihen.js');
const { STUFEN } = require('../../src/auftragsdaten.js');

const BRUNNEN = { x: -36, z: -14 }, BACH = { x: -112, z: 96.4 };
const minze = { titel: 'Minze', aufgabe: 'Pflück Minze', ziele: STUFEN[4].orte.map(([x, z]) => ({ name: 'Hollbach', x, z })) };
// Orte stehen in reihen.js. Personen bekommen hier einen festen Platz.
const ort = (id, k, ziel) => ziel.ort ? { name: ziel.ort.name || ziel.ort, x: ziel.x, z: ziel.z } : { name: 'Person ' + ziel.person, x: 10 * ziel.person, z: -8 * ziel.person };
const mitRuten = () => { const lauf = neuerLauf(); erledige(lauf, 'reifen', 0); assert.equal(stufeVon(lauf, 'reifen'), 'ruten'); return lauf; };
const nummern = marken => [...new Set(marken.flatMap(m => m.nummern))].sort((a, b) => a - b);

test('Acht Stellen am Bach', () => {
  // Ohne Elsbeth, die zu den Weiden freiwillig etwas weiß: Es geht um die Stellen am Bach.
  const liste = planAuftraege(mitRuten(), minze, (id, k, ziel) => ziel.ort ? ort(id, k, ziel) : null, BRUNNEN);
  assert.deepEqual(liste.map(a => [a.nr, a.ziele.length, a.ziele[0].anzahl]), [[1, 1, 3], [2, 1, 5]]);
  assert.deepEqual(liste.map(a => a.verfolgt), [false, true]);
  const marken = planMarken(liste, { k: .99 * 321 / 740, cx: 0, cz: 80 }, 321, 247.3);
  assert.deepEqual(marken.map(m => m.nummern), [[1, 2]]);
});

test('Jede Nummer hat eine Marke, keine zwei überdecken sich', () => {
  const lauf = mitRuten();
  for (const id of ['sack', 'riemen']) erledige(lauf, id, 0);
  for (const [breite, hoehe] of [[321, 247.3], [439.3, 338.4]]) for (const von of [BRUNNEN, BACH]) for (const ganz of [true, false]) {
    const liste = planAuftraege(lauf, minze, ort, von);
    assert.equal(liste.length, 4);
    const ansicht = { k: (ganz ? .99 : 3.64) * breite / 740, cx: ganz ? 0 : von.x, cz: ganz ? 80 : von.z };
    const marken = planMarken(liste, ansicht, breite, hoehe), wo = JSON.stringify({ breite, von, ganz });
    assert.deepEqual(nummern(marken), [1, 2, 3, 4], wo);
    for (const [i, a] of marken.entries()) {
      const halb = a.nummern.length * SIEGEL / 2;
      assert.ok(a.x - halb >= 0 && a.x + halb <= breite && a.y - SIEGEL / 2 >= 0 && a.y + SIEGEL / 2 <= hoehe, 'auf dem Blatt ' + wo);
      for (const b of marken.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= (a.nummern.length + b.nummern.length) * SIEGEL / 2 || Math.abs(a.y - b.y) >= SIEGEL, 'frei ' + wo);
    }
  }
});

test('Außerhalb liegt am Rand', () => {
  const auftrag = (x, z) => [{ nr: 1, verfolgt: true, ziele: [{ x, z }] }], ansicht = { k: 1, cx: 0, cz: 0 };
  const [ost] = planMarken(auftrag(900, 0), ansicht, 300, 200);
  assert.ok(ost.rand && ost.x === 283 && ost.y === 100 && Math.abs(ost.winkel - Math.PI / 2) < 1e-9);
  const [nord] = planMarken(auftrag(0, -900), ansicht, 300, 200);
  assert.ok(nord.rand && nord.y === 17 && Math.abs(nord.winkel) < 1e-9);
  assert.equal(planMarken(auftrag(20, 30), ansicht, 300, 200)[0].rand, false);
});

test('nötige Ziele vor freiwilligen', () => {
  const lauf = neuerLauf();
  const mitFreien = Object.keys(NEBEN).map(id => [id, Object.entries(NEBEN[id].stufen).find(([, s]) => s.ziele.some(z => z.frei && !z.wenn) && s.ziele.some(z => !z.frei && !z.wenn))]).find(([, s]) => s);
  assert.ok(mitFreien, 'es gibt eine Stufe mit nötigen und freiwilligen Zielen');
  const [id, [stufe]] = mitFreien;
  lauf.auftraege[id] = { weg: ['angebot', stufe], erledigt: [] };
  // Freiwilliges liegt hier immer am nächsten.
  const [{ ziele }] = planAuftraege(lauf, null, (_, k, z) => ({ name: 'Ziel ' + k, x: z.frei ? 1 : 100 + k, z: 0 }), { x: 0, z: 0 });
  const frei = ziele.map(z => z.frei);
  assert.ok(frei.includes(true) && frei.includes(false));
  assert.deepEqual(frei, frei.slice().sort((a, b) => a - b));
});

test('acht Himmelsrichtungen', () => {
  assert.deepEqual([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([x, z]) => himmelsrichtung(x, z)),
    ['nördlich', 'nordöstlich', 'östlich', 'südöstlich', 'südlich', 'südwestlich', 'westlich', 'nordwestlich']);
});

test('Jeder Ort hat immer einen Satz', () => {
  const schalter = [...new Set(CHRONIK.flatMap(e => e.wenn?.schalter || []))];
  const laeufe = [neuerLauf(), ...schalter.map(s => ({ ...neuerLauf(), schalter: [s] }))];
  for (let ort = 0; ort < 10; ort++) {
    const letzter = CHRONIK.findLast(e => e.ort === ort);
    assert.ok(letzter && !letzter.wenn && !letzter.ab, 'Ort ' + ort + ' braucht am Ende einen Satz ohne Bedingung');
    for (const lauf of laeufe) for (let stufe = 0; stufe <= 10; stufe++) assert.ok(chronikZeile(lauf, stufe, ort).length > 20);
  }
});

test('Die Sätze folgen den Taten', () => {
  const satz = (ort, fertig, schalter = []) => chronikZeile({ auftraege: Object.fromEntries(fertig.map(id => [id, { weg: ['angebot', 'fertig'], erledigt: [] }])), schalter, verfolgt: null }, 10, ort);
  assert.match(satz(8, ['reifen']), /Fass ist dicht/);
  assert.match(satz(8, ['reifen'], ['ruten-sproede']), /tropft/);
  assert.match(satz(5, ['sack', 'probe'], ['veltin-still']), /Marke vom Amt/);
  assert.match(satz(5, ['sack', 'probe'], ['veltin-laut']), /still geworden/);
});

test('Schalter und Aufträge der Chronik gibt es', () => {
  const gesetzt = new Set(Object.values(NEBEN).flatMap(a => Object.values(a.stufen)).flatMap(s => s.ziele || []).flatMap(z => [...(z.setzt || []), ...(z.wahl || []).flatMap(w => w.setzt || [])]));
  for (const { wenn = {} } of CHRONIK) {
    for (const id of wenn.fertig || []) assert.ok(NEBEN[id], id);
    for (const s of wenn.schalter || []) assert.ok(gesetzt.has(s), s);
  }
});
