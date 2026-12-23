'use strict';
// Questreihe „Fremde Herde“: das Lamm, zwei Aufträge zugleich, falsche Blüten und eine falsche Aussage mit Folgen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

const [AGNES, JAKOB, KONRAD, ELSBETH, VEIT, UTZ, CASPAR] = [0, 1, 2, 3, 4, 9, 10];
let spiel;
before(async () => { spiel = await oeffneOhneBild(); });
after(async () => { await spiel?.schliessen(); });

const reihen = () => spiel.page.evaluate(() => jettenburg.reihen());
const enthaelt = (texte, teil) => assert.ok(texte.some(t => t.includes(teil)), '„' + teil + '“ fehlt in: ' + texte.join(' | '));
async function beginneMit(auftraege, schalter = []) {
  const fertig = Object.fromEntries(auftraege.map(id => [id, { weg: ['angebot', 'fertig'], erledigt: [] }]));
  const stand = { v: 1, settings: { silent: true }, progress: { 'stage': 3, done: [], player: { x: -36, z: -14, yaw: 0, pitch: 0 }, reihen: { auftraege: fertig, schalter, dinge: {}, verfolgt: null } } };
  // Beim Verlassen sichert das Spiel noch einmal. Der gewünschte Stand muss deshalb als letzter geschrieben werden.
  await spiel.page.evaluate(text => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, text)); }, JSON.stringify(stand));
  await spiel.neuLaden();
  await spiel.betreten();
}

const aufgabe = async id => (await reihen()).laufende.find(o => o.id === id)?.aufgabe;
const sichtbar = async (id, stufe) => (await reihen()).gegenstaende.find(o => o.id === id && o.stufe === stufe).sichtbar;

test('das Lamm: Spuren führen zur Brunnenstraße, der Riemen geht zurück an Konrad', async () => {
  await beginneMit(['riemen']);
  assert.ok((await reihen()).angebote.includes('lamm'));
  assert.ok(!(await reihen()).angebote.includes('stein'), 'der Stein wartet, bis der Schäfer bekannt ist');
  enthaelt(await spiel.fuehreGespraech(UTZ), 'mit schwarzem Ohr');
  await spiel.tueAmOrt('lamm', 2);
  enthaelt(await spiel.fuehreGespraech(AGNES), 'in den Mehlsack geniest');
  assert.equal(await sichtbar('lamm', 'fangen'), true);
  await spiel.tueAmOrt('lamm', 0);
  assert.equal(await sichtbar('lamm', 'fangen'), false, 'das Lamm ist auf dem Arm');
  enthaelt(await spiel.fuehreGespraech(UTZ, 0), 'Aus dem Kirchturm?');
  enthaelt(await spiel.fuehreGespraech(KONRAD), 'einen für die Hose');
  assert.equal((await reihen()).lamm, 'strick', 'das Lamm steht mit einem Strick bei der Herde');
  const { angebote } = await reihen();
  assert.ok(angebote.includes('klauen') && angebote.includes('stein'));
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Klauen und Stein laufen zugleich, gelbe Blüten und die Aussage gegen den Schäfer haben Folgen', async () => {
  await beginneMit(['riemen', 'besuch', 'burg', 'lamm']);
  await spiel.fuehreGespraech(UTZ);
  enthaelt(await spiel.fuehreGespraech(CASPAR), 'drei Schritt zu weit');
  enthaelt(await spiel.fuehreGespraech(ELSBETH), 'Hahnenfuß');
  await spiel.tueAmOrt('klauen', 0);
  await spiel.tueAmOrt('klauen', 0);
  await spiel.tueAmOrt('klauen', 2);
  await spiel.tueAmOrt('stein', 3);
  await spiel.tueAmOrt('stein', 4);
  enthaelt(await spiel.fuehreGespraech(ELSBETH, 1), 'Auf deine Verantwortung');
  await spiel.fuehreGespraech(JAKOB);
  // Veit ist nicht gefragt: Seine Antwort fehlt, die erste belastet den Schäfer.
  enthaelt(await spiel.fuehreGespraech(CASPAR, 0), 'drei Gulden');
  assert.ok((await reihen()).lauf.schalter.includes('schuld-utz'));
  assert.equal(await aufgabe('stein'), 'Grab den Grenzstein am Hollbach aus');
  const stein = stufe => sichtbar('stein', stufe);
  assert.deepEqual([await stein('graben'), await stein('setzen')], [true, false]);
  await spiel.tueAmOrt('stein', 0);
  await spiel.tueAmOrt('stein', 0);
  assert.deepEqual([await stein('graben'), await stein('setzen')], [false, true]);
  for (const k of [0, 1, 2]) await spiel.tueAmOrt('klauen', k);
  const abschied = await spiel.fuehreGespraech(UTZ);
  enthaelt(abschied, 'als wär der Wolf da');
  enthaelt(abschied, 'Ich bleib keinem was schuldig');
  enthaelt(await spiel.fuehreGespraech(CASPAR), 'damit keiner lügen kann');
  assert.deepEqual((await reihen()).laufende, []);
  const { dinge } = await spiel.page.evaluate(() => jettenburg.tasche());
  assert.deepEqual([dinge.heller, dinge.wolle, dinge.kraut, dinge.sud, dinge.grenzstein], [5, 1, undefined, undefined, undefined], 'Lohn in der Tasche, Mitgebrachtes abgegeben');
  enthaelt(await spiel.fuehreGespraech(UTZ), 'den ich nie angerührt hab');
  // Wer Veit nie gefragt hat, erfährt auch im Geplauder nichts von seiner Schuld.
  const veit = await spiel.fuehreGespraech(VEIT);
  assert.ok(veit.length && !veit.some(t => t.includes('zahlt der Schäfer für mich')), veit.join(' | '));
  assert.deepEqual(spiel.protokoll.fehler, []);
});
