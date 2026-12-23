'use strict';
// Gegenstände und Tasche: Regeln fürs Tragen, Anlegen, Verbrauchen, Lesen alter und beschädigter Taschen.
const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../../src/gegenstaende.js');
const fs = require('node:fs');
const path = require('node:path');
const { STUFEN } = require('../../src/auftragsdaten.js');

const mit = (...ids) => { const t = g.leereTasche(); for (const id of ids) g.gib(t, id); return t; };

test('jeder Gegenstand ist vollständig beschrieben', () => {
  for (const [id, d] of Object.entries(g.DINGE)) {
    assert.ok(d.name && d.text, id + ': Name und Text');
    assert.ok(d.art in g.ARTEN, id + ': Art ' + d.art);
    assert.ok(d.text.length <= 88, id + ': Text mit ' + d.text.length + ' Zeichen');
    if (d.platz) assert.ok(d.platz in g.PLAETZE, id + ': Platz ' + d.platz);
    if (d.art === 'auftrag') assert.ok(!d.platz && !d.staerkt, id + ': ein Auftragsgegenstand geht nur durch den Auftrag verloren');
    if (d.art === 'waffe' || d.art === 'kleidung') assert.ok(d.platz, id + ' lässt sich anlegen');
    assert.equal(!!d.staerkt, d.art === 'speise', id + ': genau Speisen stärken');
    if (d.beide) assert.equal(d.platz, 'rechts', id);
  }
  for (const [schluessel, f] of Object.entries(g.FUNDORTE)) {
    assert.ok(f.ding in g.DINGE, schluessel);
    assert.notEqual(g.DINGE[f.ding].art, 'auftrag', schluessel + ' liegt nicht einfach herum');
  }
});

test('geben und nehmen zählt, nimmt ganz oder gar nicht und räumt den Platz am Körper', () => {
  const t = g.leereTasche();
  g.gib(t, 'apfel', 3);
  assert.equal(g.nimm(t, 'apfel', 4), false);
  assert.equal(g.anzahl(t, 'apfel'), 3, 'nichts genommen');
  assert.equal(g.nimm(t, 'apfel', 3), true);
  assert.deepEqual(t.dinge, {});
  g.gib(t, 'beil', 2); g.legeAn(t, 'beil');
  g.nimm(t, 'beil'); assert.equal(g.traegt(t, 'beil'), true, 'das zweite bleibt in der Hand');
  g.nimm(t, 'beil'); assert.deepEqual(t.an, {});
  g.gib(t, 'apfel', 500); assert.equal(g.anzahl(t, 'apfel'), g.STAPEL);
});

test('ein unbekannter Gegenstand fällt laut auf', () => {
  for (const [id, n] of [['zauberstab', 1], ['toString', 1], ['apfel', 0], ['apfel', 1.5], ['apfel', '2'], [undefined, 1]]) {
    assert.throws(() => g.gib(g.leereTasche(), id, n), /Kein Gegenstand/);
    assert.throws(() => g.nimm(g.leereTasche(), id, n), /Kein Gegenstand/);
  }
  assert.equal(g.hat(g.leereTasche(), 'toString'), false);
});

test('anlegen tauscht am selben Platz, der Spieß braucht beide Hände', () => {
  const t = mit('beil', 'bauernwehr', 'spiess', 'laterne', 'apfel');
  assert.equal(g.legeAn(t, 'apfel'), false, 'ein Apfel ist keine Ausrüstung');
  assert.equal(g.legeAn(t, 'strohhut'), false, 'nur was man hat');
  g.legeAn(t, 'beil'); g.legeAn(t, 'laterne'); g.legeAn(t, 'bauernwehr');
  assert.deepEqual(t.an, { rechts: 'bauernwehr', links: 'laterne' });
  assert.equal(g.hat(t, 'beil'), true, 'das Beil steckt wieder in der Tasche');
  g.legeAn(t, 'spiess');
  assert.deepEqual(t.an, { rechts: 'spiess' });
  g.legeAn(t, 'laterne');
  assert.deepEqual(t.an, { links: 'laterne' });
  assert.equal(g.legeAb(t, 'links'), true);
  assert.equal(g.legeAb(t, 'links'), false);
});

test('Wirkung: Stab und Speise beschleunigen, die Laterne leuchtet', () => {
  const t = g.neueTasche();
  assert.deepEqual(g.wirkung(t), { tempo: 1, licht: false }, 'die Anfangskleidung ändert nichts');
  g.gib(t, 'wanderstab'); g.legeAn(t, 'wanderstab');
  assert.equal(g.wirkung(t).tempo, g.DINGE.wanderstab.tempo);
  assert.ok(g.wirkung(t, true).tempo > g.wirkung(t).tempo);
  g.gib(t, 'laterne'); g.legeAn(t, 'laterne');
  assert.equal(g.wirkung(t).licht, true);
});

test('eine gespeicherte Tasche kommt unverändert zurück', () => {
  const t = g.neueTasche();
  g.gib(t, 'apfel', 4); g.gib(t, 'spiess'); g.legeAn(t, 'spiess');
  t.funde = Object.keys(g.FUNDORTE).slice(0, 2);
  assert.deepEqual(g.liesTasche(JSON.parse(JSON.stringify(t))), t);
});

test('eine beschädigte Tasche verliert nur, was unbrauchbar ist', () => {
  for (const roh of [undefined, null, 7, 'x', [], {}, { dinge: [] }, { dinge: null }]) assert.equal(g.liesTasche(roh), null, JSON.stringify(roh));
  const t = g.liesTasche({ dinge: { apfel: 2, zauberstab: 1, beil: -1, spiess: 1, laterne: 1, leinen: '3' }, an: { rechts: 'beil', links: 'spiess', kopf: 'apfel', __proto__: 1 }, funde: ['gibtesnicht', 5] });
  assert.deepEqual(t, { dinge: { apfel: 2, spiess: 1, laterne: 1 }, an: {}, funde: [] });
  const doppelt = g.liesTasche({ dinge: { spiess: 1, laterne: 1 }, an: { rechts: 'spiess', links: 'laterne' }, funde: 'alle' });
  assert.deepEqual(doppelt.an, { links: 'laterne' }, 'Spieß und Laterne zugleich geht nicht');
});

test('Aufträge: alles, was eine Stufe nimmt, hat eine frühere gegeben', () => {
  const t = g.neueTasche();
  for (const [i, s] of STUFEN.entries()) {
    for (let k = 0; k < (s.orte?.length || 0); k++) g.wendeStationAn(t, s);
    for (const [id, n] of Object.entries(s.nimmt || {})) assert.ok(g.hat(t, id, n), 'Stufe ' + i + ' nimmt ' + n + ' × ' + id);
    g.wendeStufeAn(t, s);
    assert.deepEqual(g.tascheAusStufen(STUFEN, i + 1), t, 'ein alter Stand auf Stufe ' + (i + 1) + ' bekommt dieselbe Tasche');
  }
  assert.deepEqual(t.dinge, { kittel: 1, bundschuhe: 1, fladen: 1, leinen: 1 }, 'am Ende bleibt nur der Lohn');
});

test('ein alter Stand mitten in der Minze hat die schon gepflückten Zweige', () => {
  assert.equal(g.anzahl(g.tascheAusStufen(STUFEN, 4, 2), 'bachminze'), 2);
});

test('fehlt etwas, geht der Auftrag trotzdem weiter', () => {
  const t = mit('bachminze');
  assert.deepEqual(g.wendeStufeAn(t, { nimmt: { bachminze: 3, brotlaib: 1 }, gibt: { minzkrug: 1 } }), { genommen: [['bachminze', 3]], erhalten: [['minzkrug', 1]] });
  assert.deepEqual(t.dinge, { minzkrug: 1 });
  assert.deepEqual(g.wendeStufeAn(t, undefined), { genommen: [], erhalten: [] });
});

test('jeder Gegenstand hat ein Bild, und was man in der Hand hält oder findet, ein Netz', () => {
  const A = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/ausruestung.json'), 'utf8'));
  assert.deepEqual([...A.bilder].sort(), Object.keys(g.DINGE).sort(), 'Bildtafel und Katalog gehören zusammen');
  const gezeigt = [...Object.entries(g.DINGE).filter(([, d]) => ['rechts', 'links', 'kopf'].includes(d.platz)).map(([id]) => id), ...Object.values(g.FUNDORTE).map(f => f.ding)];
  for (const id of gezeigt) assert.ok(A.netze[id], id + ' hat kein Netz');
  let dreiecke = 0;
  for (const [id, [v, f]] of Object.entries(A.netze)) {
    const roh = Buffer.from(v, 'base64'), ecken = roh.length / 16, index = Buffer.from(f, 'base64');
    assert.ok(Number.isInteger(ecken) && ecken > 2, id);
    for (let i = 0; i < index.length; i += 2) assert.ok(index.readUInt16LE(i) < ecken, id + ': Index zeigt ins Leere');
    dreiecke += index.length / 6;
  }
  assert.ok(dreiecke < 14000, dreiecke + ' Dreiecke');
});

test('Dinge aus den ersten Questreihen wandern in die Tasche', () => {
  const t = g.tascheAusStufen([], 0, 0, { weidenruten: 2, zauberstab: 1, mehlprobe: -1, toString: 1 });
  assert.deepEqual(t.dinge, { ...g.neueTasche().dinge, weidenruten: 2 });
  for (const kaputt of [null, 7, 'xy', undefined]) assert.deepEqual(g.tascheAusStufen([], 0, 0, kaputt), g.neueTasche());
});

test('die Questreihen geben und nehmen nur, was es gibt', () => {
  const { NEBEN } = require('../../src/reihen.js');
  const alle = Object.values(NEBEN).flatMap(a => Object.values(a.stufen)).flatMap(s => s.ziele).flatMap(z => [z, ...(z.wahl || [])]).flatMap(z => [...Object.keys(z.gibt || {}), ...Object.keys(z.nimmt || {})]);
  assert.ok(alle.length > 5);
  for (const id of alle) assert.ok(id in g.DINGE, id);
});
