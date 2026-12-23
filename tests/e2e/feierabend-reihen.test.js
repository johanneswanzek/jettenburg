'use strict';
// Abend und Questreihen: Ein laufender Auftrag hält den Abend auf, ein erreichter Abend bleibt auch mit neuem Auftrag.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

const JAKOB = 1;
const ZUGANG = { x: 146.01, z: 51.15, yaw: 2.58, pitch: -.12 };
let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

const licht = () => spiel.page.evaluate(() => jettenburg.licht().name);
async function beginneMit(reihen) {
  const stand = { v: 1, settings: { silent: true }, progress: { 'stage': 10, done: [], player: ZUGANG, ...(reihen ? { reihen } : {}) } };
  // Beim Verlassen sichert das Spiel noch einmal. Der gewünschte Stand muss deshalb als letzter geschrieben werden.
  await spiel.page.evaluate(text => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, text), { once: true }); }, JSON.stringify(stand));
  await spiel.neuLaden();
  await spiel.betreten();
}
async function setzDich() {
  await spiel.page.evaluate(o => jettenburg.versetze(o), ZUGANG);
  await spiel.page.waitForFunction(() => jettenburg.nah()?.aktion === 'Platz nehmen', null, { timeout: 90000 });
  await spiel.page.evaluate(() => jettenburg.benutze());
  await spiel.page.waitForFunction(() => jettenburg.zustand().sitzt);
}

test('solange ein Auftrag läuft, bleibt es Nachmittag, danach bringt das Platznehmen den Abend', async () => {
  await beginneMit({ auftraege: { reifen: { weg: ['angebot', 'ruten'], erledigt: [] } }, schalter: [], dinge: {}, verfolgt: 'reifen' });
  assert.equal(await licht(), 'nachmittag');
  await setzDich();
  await spiel.page.evaluate(() => new Promise(f => { let n = 5; const b = () => --n ? requestAnimationFrame(b) : f(); b(); }));
  assert.equal(await spiel.page.evaluate(() => +document.getElementById('abenddunkel').style.opacity), 0, 'kein Übergang bei laufendem Auftrag');
  assert.equal(await licht(), 'nachmittag');

  await spiel.page.evaluate(() => jettenburg.benutze());
  await spiel.page.waitForFunction(() => jettenburg.nah()?.aktion === 'Platz nehmen', null, { timeout: 90000 });
  for (const k of [1, 2, 3]) await spiel.tueAmOrt('reifen', k);
  await spiel.fuehreGespraech(JAKOB);
  assert.deepEqual(await spiel.page.evaluate(() => jettenburg.reihen().laufende), []);
  await setzDich();
  await spiel.page.waitForFunction(() => jettenburg.licht().name === 'abend', null, { timeout: 90000 });
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('ein am Abend angenommener Auftrag dreht die Tageszeit beim Neuladen nicht zurück', async () => {
  await beginneMit(null);
  assert.equal(await licht(), 'abend');
  await spiel.fuehreGespraech(JAKOB);
  assert.equal((await spiel.page.evaluate(() => jettenburg.reihen().laufende)).length, 1);
  await spiel.neuLaden();
  await spiel.betreten();
  assert.equal((await spiel.page.evaluate(() => jettenburg.reihen().laufende)).length, 1, 'der Auftrag ist gespeichert');
  assert.equal(await licht(), 'abend');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
