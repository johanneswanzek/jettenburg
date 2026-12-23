'use strict';
// Questreihe „Das leichte Pfund“: gleichzeitige Aufträge, Antworten mit Folgen, beide Ausgänge, Auftragsbuch und Neuladen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const [AGNES, JAKOB, KONRAD, ELSBETH, , LENE, WIRTIN, VELTIN] = [0, 1, 2, 3, 4, 5, 6, 7];
const stand = stufe => JSON.stringify({ v: 1, progress: { 'stage': stufe, done: [], player: { x: -36, z: -14, yaw: 0, pitch: 0 } }, settings: { silent: true } });
let spiel;
before(async () => { spiel = await oeffneSpiel({ breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

const reihen = () => spiel.page.evaluate(() => jettenburg.reihen());
const aufgaben = async () => Object.fromEntries((await reihen()).laufende.map(o => [o.id, o.aufgabe]));
const enthaelt = (texte, teil) => assert.ok(texte.some(t => t.includes(teil)), '„' + teil + '“ fehlt in: ' + texte.join(' | '));
async function beginneBei(stufe) {
  await spiel.speichere(stand(stufe));
  await spiel.neuLaden();
  await spiel.betreten();
}

test('zwei Aufträge laufen zugleich, überstehen das Neuladen und führen still zum Ende', async () => {
  await beginneBei(0);
  assert.deepEqual((await reihen()).angebote, [], 'der erste Laib bleibt ungestört');

  await beginneBei(3);
  assert.deepEqual((await reihen()).angebote, ['reifen', 'sack']);
  enthaelt(await spiel.fuehreGespraech(JAKOB), 'drei Bund frische Weidenruten');
  enthaelt(await spiel.fuehreGespraech(AGNES), 'Aber leise');
  assert.deepEqual(await aufgaben(), {
    reifen: 'Schneide drei Bund Weidenruten am Hollbach · 0/3', sack: 'Frag zwei Leute nach Veltins Ware · 0/2'
  });

  // Schritte beider Aufträge im Wechsel, in anderer Reihenfolge als im Buch.
  enthaelt(await spiel.fuehreGespraech(WIRTIN), 'Salz, Schmalz, Mehl');
  await spiel.tueAmOrt('reifen', 3);
  enthaelt(await spiel.fuehreGespraech(LENE), 'jede zehnte Flocke');
  await spiel.tueAmOrt('reifen', 1);
  await spiel.neuLaden();
  await spiel.betreten();
  assert.deepEqual(await aufgaben(), {
    reifen: 'Schneide drei Bund Weidenruten am Hollbach · 2/3', sack: 'Stell Veltin Kremer am Friedrichsplatz zur Rede'
  });
  const orte = (await reihen()).orte;
  assert.deepEqual(orte.map(o => o.k), [2, 4, 5].filter(k => k !== 3), 'geschnittene Weiden sind nicht mehr wählbar');
  await spiel.tueAmOrt('reifen', 2);
  enthaelt(await spiel.fuehreGespraech(JAKOB), 'Der Reifen sitzt');

  enthaelt(await spiel.fuehreGespraech(VELTIN, 0), 'So einen Kunden hab ich gern');
  enthaelt(await spiel.fuehreGespraech(AGNES), 'eine alte Waage');
  assert.deepEqual((await reihen()).angebote, ['probe'], 'der dritte Auftrag öffnet sich erst nach dem Säckchen');
  await spiel.fuehreGespraech(WIRTIN);
  enthaelt(await spiel.fuehreGespraech(VELTIN), 'heut Abend liegt er wieder hier');
  await spiel.tueAmOrt('probe', 0);
  enthaelt(await spiel.fuehreGespraech(VELTIN, 0), 'Jeden Heller zahl ich zurück');
  enthaelt(await spiel.fuehreGespraech(WIRTIN), 'Ungefragt');
  const { lauf, laufende } = await reihen();
  assert.deepEqual(laufende, []);
  assert.ok(lauf.schalter.includes('veltin-still') && !lauf.schalter.includes('veltin-laut'));
  enthaelt(await spiel.fuehreGespraech(AGNES), 'Zwei Säcke');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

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
