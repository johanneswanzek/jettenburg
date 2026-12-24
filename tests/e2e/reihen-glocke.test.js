'use strict';
// Questreihe „Die stumme Glocke“: Spuren in freier Folge, Läuten, zwei Aufträge zugleich, sichtbare Folgen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

const [JAKOB, KONRAD, ELSBETH, VEIT, LENE, WIRTIN, VELTIN, JODOK] = [1, 2, 3, 4, 5, 6, 7, 8];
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

for (const nachts of [false, true]) test('der Riemen' + (nachts ? ' nachts bei Regen' : '') + ': zwei von drei Spuren genügen, danach läutet die Glocke und zwei Aufträge warten', async () => {
  await beginneMit([]);
  if (nachts) await spiel.page.evaluate(() => { jettenburg.stelleUhr(23); jettenburg.setzeWetter('regen'); });
  assert.ok((await reihen()).angebote.includes('riemen'));
  enthaelt(await spiel.fuehreGespraech(JODOK), 'läutet nicht mal die Glocke');
  await spiel.fuehreGespraech(KONRAD);
  await spiel.tueAmOrt('riemen', 2);
  enthaelt(await spiel.fuehreGespraech(JAKOB), 'unter der Schürze');
  // Solange die Antworten offen stehen, hört Lene zu und macht keine Arbeitspause vor der Kamera.
  await spiel.beginneGespraech(LENE);
  const anlaesse = await spiel.page.evaluate(i => {
    while (!jettenburg.antworten()) jettenburg.blaettere();
    return Array.from({ length: 20 }, () => { jettenburg.rechne(1); return jettenburg.personen().find(o => o.i === i).anlass; });
  }, LENE);
  assert.ok(!anlaesse.includes('pause'), 'Lene wartet auf die Antwort: ' + anlaesse);
  const dank = await spiel.page.evaluate(() => {
    jettenburg.waehle(1);
    const texte = [];
    for (let k = 0; k < 20 && jettenburg.zustand().direct; k++) { texte.push(document.getElementById('sub').textContent); jettenburg.blaettere(); }
    return texte;
  });
  enthaelt(dank, 'vergess ich dir nicht');
  enthaelt(await spiel.fuehreGespraech(VELTIN), 'Rossleder');
  const vorher = (await spiel.page.evaluate(() => jettenburg.schwalben())).schrecks;
  enthaelt(await spiel.fuehreGespraech(KONRAD), 'mit langen Fingern');
  await spiel.page.waitForFunction(n => jettenburg.schwalben().schrecks > n, vorher, { timeout: 90000 });
  const { angebote } = await reihen();
  assert.ok(angebote.includes('besuch') && angebote.includes('burg'));
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Besuch und Burg laufen zugleich, Talg und Balken mit Zeichen haben sichtbare und hörbare Folgen', async () => {
  await beginneMit(['riemen'], ['lene-mut', 'veltin-laut']);
  await spiel.fuehreGespraech(JODOK);
  await spiel.fuehreGespraech(VEIT);
  enthaelt(await spiel.fuehreGespraech(LENE), 'noch was schuldig');
  await spiel.tueAmOrt('burg', 3);
  assert.equal((await reihen()).laufende.find(o => o.id === 'burg').aufgabe, 'Finde auf der Burg zwei gesunde Balken · 1/2');
  await spiel.tueAmOrt('burg', 1);
  assert.equal((await reihen()).laufende.find(o => o.id === 'burg').aufgabe, 'Finde auf der Burg zwei gesunde Balken · 1/2', 'der morsche zählt nicht');
  await spiel.fuehreGespraech(WIRTIN);
  await spiel.fuehreGespraech(ELSBETH);
  if ((await reihen()).laufende.find(o => o.id === 'besuch').stufe === 'sammeln') await spiel.fuehreGespraech(ELSBETH);
  assert.equal(await sichtbar('besuch', 'schmuecken', 0), false);
  await spiel.tueAmOrt('besuch', 0);
  assert.equal(await sichtbar('besuch', 'schmuecken', 0), true, 'Strauß und Lichter hängen');
  await spiel.tueAmOrt('burg', 2);
  enthaelt(await spiel.fuehreGespraech(VEIT), 'Beil mit drei Kerben');
  await spiel.tueAmOrt('burg', 1);
  // Mit dem Balken auf der Schulter neu laden, dann genau auf der Markierung stehend ablegen.
  await spiel.neuLaden();
  await spiel.betreten();
  assert.deepEqual([await sichtbar('burg', 'holen', 0), await sichtbar('burg', 'holen', 1), await sichtbar('burg', 'ablegen', 1)], [true, false, false]);
  await spiel.page.evaluate(() => { const { x, z } = jettenburg.reihen().orte.find(o => o.id === 'burg' && o.k === 1); jettenburg.versetze({ x, z }); });
  await spiel.page.waitForFunction(() => jettenburg.nah()?.aktion === 'Balken ablegen', null, { timeout: 90000 });
  await spiel.greifeZu();
  assert.deepEqual([await sichtbar('burg', 'ablegen', 0), await sichtbar('burg', 'ablegen', 1)], [false, true], 'nur der gewählte Balken liegt am Turm');
  assert.equal(await spiel.page.evaluate(() => jettenburg.steheFest()), false, 'der Balken hält niemanden fest');
  const stelle = async () => { const { x, z } = await spiel.page.evaluate(() => jettenburg.zustand()); return [x, z].map(n => +n.toFixed(2)); };
  const platz = await stelle();
  await spiel.neuLaden();
  await spiel.betreten();
  assert.deepEqual(await stelle(), platz, 'auf dem Balken gespeichert, dort geht es weiter');
  enthaelt(await spiel.fuehreGespraech(VEIT), 'vom Großvater');
  const texte = await spiel.fuehreGespraech(JODOK, 2);
  enthaelt(texte, 'nach Hammel');
  enthaelt(texte, 'Eine Krähe. Soso');
  assert.deepEqual((await reihen()).laufende, []);
  enthaelt(await spiel.fuehreGespraech(KONRAD), 'Für eine Krähe will er beten');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
