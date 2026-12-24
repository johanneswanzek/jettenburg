'use strict';
// Wer ruft wann was: Auswahl aus src/ausrufe.js. Der Gruß folgt den Aufträgen, jede Bedingung nennt Aufträge und Schalter, die es gibt.
const test = require('node:test');
const assert = require('node:assert/strict');
const { AUSRUFE, ausruf, ausrufDateien } = require('../../src/ausrufe.js');
const { GAESTE, NEBEN } = require('../../src/reihen.js');

const lauf = (fertig = [], schalter = []) => ({ auftraege: Object.fromEntries(fertig.map(id => [id, { weg: ['angebot', 'fertig'], erledigt: [] }])), schalter, verfolgt: null });
const TAETIGKEITEN = ['holz', 'wasser', 'fegen', 'harken', 'waesche', 'spinnen', 'fuettern', 'flicken', 'laden', 'handeln', 'trinken', 'beten'];
const EREIGNISSE = ['ochsenkarren', 'gaensezug', 'hundkatze', 'wettlauf', 'bote', 'schwein', 'plausch', 'kirchgang'];

test('55 Leute, jeder mit Gruß, Reaktion auf Anrempeln und mindestens drei Ausrufen', () => {
  assert.equal(Object.keys(AUSRUFE).length, 55);
  assert.deepEqual(GAESTE.filter(g => !AUSRUFE[g.name]).map(g => g.name), []);
  const alle = ausrufDateien();
  for (const [name, p] of Object.entries(AUSRUFE)) {
    assert.ok(p.gruss && p.stoss, name);
    assert.ok(alle.filter(a => a.person === name).length >= 3, name);
    if (p.arbeit) assert.ok(TAETIGKEITEN.includes(p.arbeit[0]), name + ': ' + p.arbeit[0]);
    for (const e of Object.keys(p.ereignis || {})) assert.ok(EREIGNISSE.includes(e), name + ': ' + e);
  }
  assert.equal(new Set(alle.map(a => a.text)).size, alle.length, 'kein Text doppelt');
  assert.equal(new Set(alle.map(a => a.datei)).size, alle.length, 'keine Datei doppelt');
  for (const { datei } of alle) assert.match(datei, /^a-[a-z-]+$/);
});

test('die Bedingungen der Taten kennt das Spiel', () => {
  const schalter = new Set();
  JSON.stringify(NEBEN, (k, v) => { if (k === 'setzt') for (const s of [].concat(v)) schalter.add(s); return v; });
  for (const [name, { tat }] of Object.entries(AUSRUFE)) if (tat) {
    const { fertig = [], schalter: an = [], ohne = [] } = tat[1];
    assert.ok(fertig.length + an.length, name + ': Tat ohne Bedingung');
    for (const id of fertig) assert.ok(NEBEN[id], name + ': ' + id);
    for (const s of [...an, ...ohne]) assert.ok(schalter.has(s), name + ': ' + s);
  }
});

test('von einer Tat spricht nur, wer von ihr wissen kann, und nicht jedes Mal', () => {
  for (const [name, { gruss, tat }] of Object.entries(AUSRUFE)) {
    assert.equal(ausruf(name, 'gruss', { lauf: lauf() }).text, gruss, name + ' vor allen Aufträgen');
    if (!tat) continue;
    const erfuellt = lauf(tat[1].fertig, tat[1].schalter);
    assert.deepEqual(ausruf(name, 'gruss', { lauf: erfuellt }), { art: 'tat', datei: ausrufDateien().find(a => a.text === tat[0]).datei, text: tat[0] });
    assert.equal(ausruf(name, 'gruss', { lauf: erfuellt, tatGesagt: true }).text, gruss);
    if (tat[1].ohne) assert.equal(ausruf(name, 'gruss', { lauf: lauf(tat[1].fertig, tat[1].ohne) }).text, gruss, name + ': anderer Ausgang');
  }
});

test('beide Ausgänge der Wasserprobe haben ihre eigenen Stimmen im Dorf', () => {
  const art = (name, schalter) => ausruf(name, 'gruss', { lauf: lauf(['reifen'], schalter) }).art;
  assert.deepEqual(['Lienhart Renz', 'Barbara Küfer'].map(n => art(n, [])), ['tat', 'gruss'], 'biegsame Ruten');
  assert.deepEqual(['Lienhart Renz', 'Barbara Küfer'].map(n => art(n, ['ruten-sproede'])), ['gruss', 'tat'], 'spröde Ruten');
});

test('wer betrogen und bloßgestellt wurde, redet danach', () => {
  const art = (name, fertig, schalter) => ausruf(name, 'gruss', { lauf: lauf(fertig, schalter) })?.art ?? null;
  // Der Sack allein beweist nichts. Erst die Wasserprobe bringt das Mehl zurück.
  for (const name of ['Ursula Schmid', 'Michel Beck', 'Agatha Lutz', 'Matthias Kern']) assert.deepEqual([art(name, ['sack'], []), art(name, ['sack', 'probe'], [])], ['gruss', 'tat'], name);
  // Wer Veltin Stillschweigen zusagt, hört es nicht im Dorf wieder.
  for (const name of ['Endres Dietrich', 'Ulrich Schütz', 'Dietrich Schmid', 'Elsa Kraus']) assert.deepEqual([art(name, ['probe'], ['veltin-still']), art(name, ['probe'], ['veltin-laut'])], ['gruss', 'tat'], name);
  assert.deepEqual([[], ['veltin-still'], ['veltin-gewarnt'], ['veltin-laut'], ['veltin-laut', 'gans-alle']].map(s => art('Veltin Kremer', ['sack'], s)), ['gruss', 'gruss', null, null, 'gruss'], 'Veltin grollt');
  assert.equal(art('Veltin Kremer', ['sack', 'probe'], ['veltin-gewarnt', 'veltin-still']), 'gruss', 'wieder versöhnt');
  // Den Altar mit Talglichtern lobt niemand.
  for (const name of ['Dorothea Schlayer', 'Regina Wolf']) assert.deepEqual([art(name, ['besuch'], ['talg']), art(name, ['besuch'], [])], ['gruss', 'tat'], name);
});

test('dass die Glocke wieder läutet, sagt erst jemand, wenn der Riemen hält', () => {
  const bedingt = Object.entries(AUSRUFE).filter(([, p]) => Array.isArray(p.glocke));
  assert.equal(bedingt.length, 2);
  for (const [name, { glocke }] of bedingt) {
    assert.equal(ausruf(name, 'glocke', { lauf: lauf() }), null, name);
    assert.equal(ausruf(name, 'glocke', { lauf: lauf(['riemen']) }).text, glocke[0]);
  }
});

test('Arbeit und Ereignis passen genau, sonst schweigt die Person', () => {
  assert.equal(ausruf('Jörg Karrer', 'arbeit', { detail: 'holz' }).datei, 'a-joerg-karrer-arbeit');
  assert.equal(ausruf('Jörg Karrer', 'arbeit', { detail: 'beten' }), null);
  assert.equal(ausruf('Agnes Beck', 'ereignis', { detail: 'gaensezug' }).art, 'gaensezug');
  assert.equal(ausruf('Agnes Beck', 'ereignis', { detail: 'bote' }), null);
  assert.equal(ausruf('Agnes Beck', 'glocke'), null);
  assert.equal(ausruf('Niemand', 'gruss'), null);
});
