'use strict';
// Rauchtest: Das Dorf lädt fehlerfrei, alle Dateien kommen an und die Bedienung reagiert.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { oeffneSpiel } = require('./harness.js');

const wurzel = path.resolve(__dirname, '../..');
// Dateien, die derzeit kein Modul lädt. Nicht erweitern: Ungenutztes löschen oder einbinden (siehe Issue „Ungenutzte Texturen“).
const BEKANNT_UNGENUTZT = new Set(['assets/textures/cobblestone_floor_05_n.webp', 'assets/textures/worn_plaster_wall.webp', 'assets/textures/worn_plaster_wall_n.webp']);
const STIMME = /assets\/audio\/v\d+\.mp3$/;

let spiel;
before(async () => { spiel = await oeffneSpiel(); });
after(async () => {
  if (!spiel) return;
  try { pruefeAnfragen(spiel.protokoll); } finally { await spiel.schliessen(); }
});

function pruefeAnfragen(protokoll) {
  assert.deepEqual(protokoll.antworten.filter(a => a.status !== 200 && a.status !== 206), [], 'auch späte Antworten sind erfolgreich');
  const abbrueche = protokoll.fehlgeschlagen.filter(f => !(f.grund === 'net::ERR_ABORTED' && f.pfad.endsWith('.mp3')));
  assert.deepEqual(abbrueche, [], 'keine fehlgeschlagenen Anfragen');
}

test('Startseite lädt ohne Fehler', async () => {
  const { page, protokoll } = spiel;
  assert.equal(await page.title(), 'Jettenburg · Der erste Laib');
  assert.equal(await page.evaluate(() => document.getElementById('error').hidden), true, 'WebGL-Fehlerhinweis bleibt verborgen');
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Dorf betreten');
  assert.deepEqual(protokoll.fehler, []);
  assert.deepEqual(protokoll.antworten.filter(a => a.status !== 200 && a.status !== 206), [], 'jede Anfrage wird beantwortet');
});

test('Dorf lässt sich betreten und die Schleife läuft', async () => {
  const { page } = spiel;
  await spiel.betreten();
  const vorher = await page.evaluate(() => jettenburg.zustand().sceneTime);
  await page.waitForFunction(alt => jettenburg.zustand().sceneTime > alt + .2, vorher);
  const z = await spiel.zustand();
  assert.equal(z.playing, true);
  assert.equal(z.stage, 0);
  assert.match(z.aufgabe, /Agnes/, 'erstes Ziel nennt Agnes');
  assert.equal(await page.evaluate(() => jettenburg.personen().length), 6);
  assert.ok(await page.evaluate(() => jettenburg.statistik()), 'Statisten sind angelegt');
});

test('Stimmen laden erst bei Bedarf', async () => {
  const { page, protokoll, warteAufDateien } = spiel;
  const stimmen = () => [...new Set(protokoll.antworten.map(a => a.pfad).filter(pfad => STIMME.test(pfad)))];
  // Angehalten, damit währenddessen kein Zwiegespräch in der Nähe beginnt und seine Zeilen holt.
  await spiel.pausieren();
  const sofort = fs.readdirSync(path.join(wurzel, 'assets/audio')).filter(name => /^(Schritt\d+|ruf\d+|Glocke|Holz|v0)\.mp3$/.test(name)).map(name => 'assets/audio/' + name);
  assert.equal(sofort.length, 25, 'zwölf Schritte, zehn Rufe, Glocke, Holz und die Zeile von Agnes');
  await warteAufDateien(sofort);
  assert.ok(stimmen().length <= 2, 'nach dem Betreten geladen: ' + stimmen().join(', '));

  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  const gesprochen = await spiel.sprichMit(0);
  assert.equal(gesprochen.zeile, 0);
  assert.ok(gesprochen.direct && gesprochen.text.length > 3, 'der Text steht sofort');
  assert.equal((await spiel.zustand()).stage, 1);
  await warteAufDateien(['assets/audio/v1.mp3']);   // Die nächste Auftragszeile kommt mit dem Wechsel der Stufe.
  await page.waitForFunction(() => !jettenburg.zustand().film);
  assert.deepEqual(protokoll.fehler, []);
});

test('alle Texturen und Klänge werden geladen, nichts liegt ungenutzt herum', async () => {
  const { warteAufDateien, protokoll } = spiel;
  const erwartet = ['assets/textures', 'assets/audio'].flatMap(ordner =>
    fs.readdirSync(path.join(wurzel, ordner)).map(name => ordner + '/' + name)
  // Stimmen lädt das Spiel erst bei Bedarf. Dass keine verwaist ist, prüft „jede Stimmdatei gehört zu einer Dialogzeile“ in tests/static/daten.test.js.
  ).filter(pfad => !BEKANNT_UNGENUTZT.has(pfad) && !STIMME.test(pfad));
  await warteAufDateien(erwartet);
  const geladen = new Set(protokoll.antworten.map(a => a.pfad.replace(/^\//, '')));
  const ungenutzt = erwartet.filter(pfad => !geladen.has(pfad));
  assert.deepEqual(ungenutzt, [], 'Dateien ohne Verwendung. Einbinden oder löschen');
  pruefeAnfragen(protokoll);
});

test('Pause, Karte, Auftragsbuch, Fotomodus und Stummschaltung reagieren', async () => {
  const { page } = spiel;
  const offen = id => page.evaluate(i => document.getElementById(i).open, id);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !jettenburg.zustand().playing);
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Weitergehen');
  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);

  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => document.getElementById('tagebuch').open);
  assert.ok(await page.evaluate(() => document.querySelectorAll('#eintraege li').length) >= 2, 'Auftragsbuch zeigt Kapitel und Ziel');
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => !document.getElementById('tagebuch').open && jettenburg.zustand().playing);

  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => document.getElementById('atlas').open);
  assert.equal(await page.evaluate(() => jettenburg.zustand().playing), false, 'Karte pausiert das Spiel');
  const ziel = await page.evaluate(() => jettenburg.orte()[1]);
  await page.evaluate(() => document.querySelectorAll('#visits button')[1].click());
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.equal(await offen('atlas'), false);
  const z = await spiel.zustand();
  assert.ok(Math.hypot(z.spieler.x - ziel.x, z.spieler.z - ziel.z) < .5, 'Karte bringt die Spielfigur nach ' + ziel.name);

  await page.keyboard.press('KeyF');
  assert.equal(await page.evaluate(() => document.body.classList.contains('photo')), true);
  await page.keyboard.press('KeyF');
  assert.equal(await page.evaluate(() => document.body.classList.contains('photo')), false);
  await page.keyboard.press('KeyQ');
  assert.equal(await page.evaluate(() => document.getElementById('mute').classList.contains('silent')), true);
  await page.keyboard.press('KeyQ');
  assert.deepEqual(spiel.protokoll.fehler, [], 'keine Fehler während der Bedienung');
});

test('Sehenswürdigkeiten der Karte liegen begehbar und innerhalb der Welt', async () => {
  const orte = await spiel.page.evaluate(() => jettenburg.orte().map(({ name, x, z, fest }) => ({ name, x, z, fest, innen: x > -224 && x < 228 && z > -184 && z < 347 })));
  assert.ok(orte.length >= 5);
  for (const ort of orte) {
    assert.equal(ort.innen, true, ort.name + ' liegt außerhalb der Welt');
    assert.equal(ort.fest, false, ort.name + ' setzt die Spielfigur in ein Hindernis');
  }
});

test('Testschnittstelle liefert einfache Daten', async () => {
  const d = await spiel.page.evaluate(() => JSON.parse(JSON.stringify({ z: jettenburg.zustand(), p: jettenburg.personen(), a: jettenburg.auftraege(), o: jettenburg.orte() })));
  assert.equal(typeof d.z.stage, 'number');
  assert.equal(typeof d.z.playing, 'boolean');
  assert.equal(typeof d.z.kapitel, 'string');
  assert.equal(d.p.length, 6);
  assert.ok(d.p.every(p => typeof p.name === 'string' && Number.isFinite(p.x) && Number.isFinite(p.z)));
  assert.equal(d.a.aufgaben.length, 11, 'elf Aufgabentexte');
  assert.ok(d.o.length >= 5);
});
