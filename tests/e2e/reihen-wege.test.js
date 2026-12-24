'use strict';
// Questreihe „Das leichte Pfund“, zweiter Weg: grobe Antwort, falsche Ruten, öffentliches Urteil. Dazu Abbruch und Auftragsbuch.
// Eigene Datei, weil das Zeitlimit im CI je Datei gilt.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

const [AGNES, JAKOB, KONRAD, ELSBETH, WIRTIN, VELTIN] = [0, 1, 2, 3, 6, 7];
const stand = stufe => JSON.stringify({ v: 1, progress: { 'stage': stufe, done: [], player: { x: -36, z: -14, yaw: 0, pitch: 0 } }, settings: { silent: true } });
let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

const reihen = () => spiel.page.evaluate(() => jettenburg.reihen());
const enthaelt = (texte, teil) => assert.ok(texte.some(t => t.includes(teil)), '„' + teil + '“ fehlt in: ' + texte.join(' | '));
async function beginneBei(stufe) {
  // Beim Verlassen sichert das Spiel noch einmal. Der gewünschte Stand muss deshalb als letzter geschrieben werden.
  await spiel.page.evaluate(text => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, text)); }, stand(stufe));
  await spiel.neuLaden();
  await spiel.betreten();
}

test('grobe Antwort, falsche Ruten und der Weg über den Stand ändern Rede und Ausgang', async () => {
  await beginneBei(3);
  await spiel.fuehreGespraech(JAKOB);
  enthaelt(await spiel.fuehreGespraech(ELSBETH), 'Knackt sie, lass sie stehen');
  // Pause mitten im Griff: Die Rute ist in der Tasche, der Trieb weg und die Hand leer.
  await spiel.page.evaluate(() => jettenburg.stelleVorReihenort('reifen', 4));
  await spiel.page.waitForFunction(a => jettenburg.nah()?.aktion === a, (await reihen()).orte.find(o => o.id === 'reifen' && o.k === 4).aktion, { timeout: 90000 });
  const bruch = await spiel.page.evaluate(() => {
    const { stufe } = jettenburg.reihen().laufende.find(o => o.id === 'reifen'), trieb = () => jettenburg.reihen().gegenstaende.find(o => o.id === 'reifen' && o.stufe === stufe && o.k === 4).sichtbar;
    jettenburg.benutze();
    const imGriff = trieb();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    return { imGriff, danach: trieb(), hand: jettenburg.handlung().sichtbar, ruten: jettenburg.tasche().dinge.weidenruten };
  });
  assert.deepEqual(bruch, { imGriff: true, danach: false, hand: false, ruten: 1 });
  await spiel.page.click('#start');
  await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
  for (const k of [5, 1]) {
    await spiel.tueAmOrt('reifen', k);
    await spiel.page.waitForFunction(() => jettenburg.handlung().ding === 'weidenruten', null, { timeout: 120000, polling: 'raf' });
  }
  const dinge = () => spiel.page.evaluate(() => jettenburg.tasche().dinge);
  assert.equal((await dinge()).weidenruten, 3, 'die Ruten stecken in der Tasche');
  enthaelt(await spiel.fuehreGespraech(JAKOB), 'bissle müd');
  assert.deepEqual([(await dinge()).weidenruten, (await dinge()).daubenbecher], [undefined, 1], 'Jakob tauscht sie gegen den Becher');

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

test('Antworten wählt man mit Tasten oder Zeiger, nie aus Versehen und nie blind', async () => {
  const { page } = spiel;
  await beginneBei(3);
  for (const wer of [AGNES, KONRAD, WIRTIN]) await spiel.fuehreGespraech(wer);
  const frage = async () => {
    await spiel.beginneGespraech(VELTIN);
    await page.evaluate(() => jettenburg.blaettere());
    assert.equal((await page.evaluate(() => jettenburg.antworten())).length, 2);
  };
  await frage();
  assert.ok(await page.locator('#sub').isVisible(), 'die Frage bleibt neben den Antworten stehen');
  await page.keyboard.press('e');
  assert.equal((await page.evaluate(() => jettenburg.antworten())).length, 2, 'E allein wählt nichts');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !jettenburg.zustand().playing);
  assert.equal((await reihen()).laufende.find(o => o.id === 'sack').stufe, 'haendler', 'Pause entscheidet nichts');
  await page.evaluate(() => document.getElementById('start').click());
  await page.waitForFunction(() => jettenburg.zustand().playing);
  if (await page.evaluate(() => !jettenburg.antworten())) await frage();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('e');
  assert.match(await page.locator('#sub').textContent(), /Pass auf, was du sagst/);
  await page.evaluate(() => { jettenburg.blaettere(); jettenburg.ueberspringe(); });
  assert.ok((await reihen()).lauf.schalter.includes('veltin-gewarnt'));
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Taste E blättert in einem mehrzeiligen Gespräch weiter', async () => {
  const { page } = spiel;
  await beginneBei(3);
  await spiel.beginneGespraech(JAKOB);
  const erste = await page.locator('#sub').textContent();
  // Kurz nach Beginn einer Zeile zählt der Druck noch nicht.
  const t = await page.evaluate(() => jettenburg.zustand().t);
  await page.waitForFunction(ab => jettenburg.zustand().t - ab > .5, t, { timeout: 90000 });
  await page.keyboard.press('KeyE');
  assert.notEqual(await page.locator('#sub').textContent(), erste);
  assert.equal((await spiel.zustand()).direct, true, 'das Gespräch geht weiter');
  await page.evaluate(() => jettenburg.ueberspringe());
});

test('Antworten lassen sich mit dem Gamepad wählen, A allein wählt nichts', async () => {
  const { page } = spiel;
  await beginneBei(3);
  for (const wer of [AGNES, KONRAD, WIRTIN]) await spiel.fuehreGespraech(wer);
  await spiel.beginneGespraech(VELTIN);
  await page.evaluate(() => {
    window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.pad];
    jettenburg.blaettere();
  });
  // Drückt und lässt wieder los, dazwischen vergehen Bilder.
  const druecke = knopf => page.evaluate(async i => {
    const bilder = async n => { for (let k = 0; k < n; k++) await new Promise(requestAnimationFrame); };
    window.pad.buttons[i].pressed = true; await bilder(2);
    window.pad.buttons[i].pressed = false; await bilder(2);
  }, knopf);
  await druecke(0);
  assert.equal((await page.evaluate(() => jettenburg.antworten())).length, 2, 'A allein wählt nichts');
  await druecke(13);
  await druecke(13);
  await druecke(0);
  assert.match(await page.locator('#sub').textContent(), /Pass auf, was du sagst/);
  await page.evaluate(() => { navigator.getGamepads = () => []; jettenburg.blaettere(); jettenburg.ueberspringe(); });
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('nach dem Ende der alten Kette führt der Wegweiser zu einem laufenden Auftrag', async () => {
  const lauf = { auftraege: { reifen: { weg: ['angebot', 'ruten'], erledigt: [] } }, schalter: [], dinge: {}, verfolgt: null };
  const roh = JSON.parse(stand(10));
  roh.progress.reihen = lauf;
  await spiel.page.evaluate(text => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, text)); }, JSON.stringify(roh));
  await spiel.neuLaden();
  await spiel.betreten();
  const { lauf: { verfolgt }, ziel } = await reihen();
  assert.equal(verfolgt, 'reifen');
  assert.equal(ziel, 'Weiden am Hollbach');
});
