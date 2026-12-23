'use strict';
// Questreihe „Fremde Herde“: dieselben Aufträge in anderer Folge mit den anderen Antworten.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const [AGNES, JAKOB, ELSBETH, VEIT, UTZ, CASPAR] = [0, 1, 3, 4, 9, 10];
let spiel;
before(async () => { spiel = await oeffneSpiel({ breite: 320, hoehe: 180 }); });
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


test('erst der Stein, dann die Klauen: verschwiegener Riemen, weiße Blüten und die Wahrheit über den Wagen', async () => {
  await beginneMit(['riemen', 'besuch', 'burg']);
  await spiel.fuehreGespraech(UTZ);
  enthaelt(await spiel.fuehreGespraech(ELSBETH), 'halber Salbei');
  await spiel.fuehreGespraech(AGNES);
  await spiel.tueAmOrt('lamm', 0);
  enthaelt(await spiel.fuehreGespraech(UTZ, 1), 'ein schöner Riemen');
  assert.ok((await reihen()).lauf.schalter.includes('riemen-verschwiegen'));
  assert.equal((await reihen()).lamm, 'riemen', 'das Lamm behält den Riemen');
  await spiel.fuehreGespraech(CASPAR);
  await spiel.fuehreGespraech(JAKOB);
  enthaelt(await spiel.fuehreGespraech(VEIT), 'dran hängen geblieben');
  await spiel.tueAmOrt('stein', 4);
  enthaelt(await spiel.fuehreGespraech(CASPAR, 0), 'er zahlt den Umtrunk');
  await spiel.fuehreGespraech(UTZ);
  await spiel.fuehreGespraech(ELSBETH);
  await spiel.tueAmOrt('stein', 0);
  for (const k of [0, 1, 0]) await spiel.tueAmOrt('klauen', k);
  await spiel.neuLaden();
  await spiel.betreten();
  await spiel.tueAmOrt('stein', 0);
  enthaelt(await spiel.fuehreGespraech(ELSBETH), 'Lauter Weißes');
  await spiel.fuehreGespraech(CASPAR);
  for (const k of [2, 1, 0]) await spiel.tueAmOrt('klauen', k);
  enthaelt(await spiel.fuehreGespraech(UTZ), 'sie tritt schon wieder auf');
  assert.deepEqual((await reihen()).laufende, []);
  enthaelt(await spiel.fuehreGespraech(VEIT), 'Den Umtrunk hab ich bezahlt');
  enthaelt(await spiel.fuehreGespraech(UTZ), 'keins hinkt');
  enthaelt(await spiel.fuehreGespraech(UTZ), 'Der Riemen hält');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
