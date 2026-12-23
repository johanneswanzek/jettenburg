'use strict';
// Questreihe „Das leichte Pfund“, zweiter Weg: grobe Antwort, falsche Ruten, öffentliches Urteil. Dazu Abbruch und Auftragsbuch.
// Eigene Datei, weil das Zeitlimit im CI je Datei gilt.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const [AGNES, JAKOB, KONRAD, ELSBETH, WIRTIN, VELTIN] = [0, 1, 2, 3, 6, 7];
const stand = stufe => JSON.stringify({ v: 1, progress: { 'stage': stufe, done: [], player: { x: -36, z: -14, yaw: 0, pitch: 0 } }, settings: { silent: true } });
let spiel;
before(async () => { spiel = await oeffneSpiel({ breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

const reihen = () => spiel.page.evaluate(() => jettenburg.reihen());
const enthaelt = (texte, teil) => assert.ok(texte.some(t => t.includes(teil)), '„' + teil + '“ fehlt in: ' + texte.join(' | '));
async function beginneBei(stufe) {
  await spiel.speichere(stand(stufe));
  await spiel.neuLaden();
  await spiel.betreten();
}

test('grobe Antwort, falsche Ruten und der Weg über den Stand ändern Rede und Ausgang', async () => {
  await beginneBei(3);
  await spiel.fuehreGespraech(JAKOB);
  enthaelt(await spiel.fuehreGespraech(ELSBETH), 'Knackt sie, lass sie stehen');
  for (const k of [4, 5, 1]) await spiel.tueAmOrt('reifen', k);
  enthaelt(await spiel.fuehreGespraech(JAKOB), 'bissle müd');

  await spiel.fuehreGespraech(AGNES);
  await spiel.fuehreGespraech(KONRAD);
  await spiel.fuehreGespraech(WIRTIN);
  enthaelt(await spiel.fuehreGespraech(VELTIN, 1), 'Pass auf, was du sagst');
  await spiel.fuehreGespraech(AGNES);
  await spiel.fuehreGespraech(WIRTIN);
  enthaelt(await spiel.fuehreGespraech(VELTIN), 'Für dich ist mein Stand zu');
  const vorher = (await reihen()).orte.find(o => o.aktion === 'Großen Stein prüfen');
  assert.equal(vorher.sichtbar, true);
  await spiel.tueAmOrt('probe', 3);
  await spiel.tueAmOrt('probe', 0);
  enthaelt(await spiel.fuehreGespraech(WIRTIN), 'anno vierzehn');
  assert.ok((await reihen()).lauf.schalter.includes('veltin-laut'));
  enthaelt(await spiel.fuehreGespraech(VELTIN), 'Reutlingen');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('ein abgebrochenes Gespräch ändert nichts, das Buch wechselt das verfolgte Ziel', async () => {
  await beginneBei(3);
  await spiel.beginneGespraech(JAKOB);
  await spiel.page.evaluate(() => { jettenburg.blaettere(); jettenburg.ueberspringe(); });
  assert.deepEqual((await reihen()).laufende, [], 'erst die letzte Zeile nimmt den Auftrag an');
  await spiel.fuehreGespraech(JAKOB);
  await spiel.fuehreGespraech(AGNES);
  assert.equal((await reihen()).lauf.verfolgt, 'sack', 'der jüngste Auftrag wird verfolgt');
  await spiel.page.keyboard.press('j');
  const knoepfe = spiel.page.locator('#eintraege .reihe button');
  assert.equal(await knoepfe.count(), 3, 'die alte Kette und beide Aufträge stehen zur Wahl');
  await spiel.page.getByRole('button', { name: 'Reifen für das Fass' }).click();
  const { lauf, ziel } = await reihen();
  assert.equal(lauf.verfolgt, 'reifen');
  assert.equal(ziel, 'Weiden am Hollbach');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
