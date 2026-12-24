'use strict';
// Questreihe „Die stumme Glocke“: dieselben Aufträge in anderer Folge mit den anderen Antworten.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const [KONRAD, ELSBETH, VEIT, LENE, VELTIN, JODOK] = [2, 3, 4, 5, 7, 8];
let spiel;
before(async () => { spiel = await oeffneSpiel({ breite: 320, hoehe: 180 }); });
after(async () => { await spiel?.schliessen(); });

const reihen = () => spiel.page.evaluate(() => jettenburg.reihen());
const enthaelt = (texte, teil) => assert.ok(texte.some(t => t.includes(teil)), '„' + teil + '“ fehlt in: ' + texte.join(' | '));
const sichtbar = async (id, stufe, k) => (await reihen()).gegenstaende.find(o => o.id === id && o.stufe === stufe && o.k === k).sichtbar;
async function beginneMit(auftraege, schalter = []) {
  const fertig = Object.fromEntries(auftraege.map(id => [id, { weg: ['angebot', 'fertig'], erledigt: [] }]));
  const stand = { v: 1, settings: { silent: true }, progress: { 'stage': 3, done: [], player: { x: -36, z: -14, yaw: 0, pitch: 0 }, reihen: { auftraege: fertig, schalter, dinge: {}, verfolgt: null } } };
  // Beim Verlassen sichert das Spiel noch einmal. Der gewünschte Stand muss deshalb als letzter geschrieben werden.
  await spiel.page.evaluate(text => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, text)); }, JSON.stringify(stand));
  await spiel.neuLaden();
  await spiel.betreten();
}

test('erst die Burg, dann der Besuch: glatter Balken, Wachs und ein offenes Wort ändern Rede und Dorf', async () => {
  await beginneMit(['riemen'], ['lene-gedeckt']);
  await spiel.fuehreGespraech(VEIT);
  enthaelt(await spiel.fuehreGespraech(ELSBETH), 'Mauern gesehen');
  const balken = async () => (await reihen()).gegenstaende.filter(o => o.id === 'burg');
  const vorher = await balken();
  await spiel.tueAmOrt('burg', 1);
  assert.deepEqual(await balken(), vorher, 'Anklopfen räumt den morschen Balken nicht weg');
  await spiel.tueAmOrt('burg', 2);
  await spiel.tueAmOrt('burg', 3);
  await spiel.fuehreGespraech(VEIT);
  await spiel.fuehreGespraech(JODOK);
  await spiel.tueAmOrt('burg', 0);
  await spiel.fuehreGespraech(ELSBETH);
  await spiel.fuehreGespraech(VELTIN);
  await spiel.tueAmOrt('burg', 0);
  assert.deepEqual([await sichtbar('burg', 'ablegen', 0), await sichtbar('burg', 'ablegen', 1), await sichtbar('burg', 'holen', 1)], [true, false, true], 'der Balken mit dem Zeichen bleibt auf der Burg');
  await spiel.fuehreGespraech(LENE);
  await spiel.fuehreGespraech(VEIT);
  await spiel.tueAmOrt('besuch', 0);
  const texte = await spiel.fuehreGespraech(JODOK, 1);
  assert.ok(!texte.some(t => t.includes('nach Hammel')), 'Wachs riecht nicht');
  const { lauf, laufende } = await reihen();
  assert.deepEqual(laufende, []);
  assert.ok(lauf.schalter.includes('jodok-konrad') && !lauf.schalter.includes('talg') && !lauf.schalter.includes('balken-ahn'));
  assert.deepEqual(spiel.protokoll.fehler, []);
});
