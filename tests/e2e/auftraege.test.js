'use strict';
// Spielt alle Aufträge vom ersten Gespräch bis zum Abschluss durch, am Tag und noch einmal nachts bei Regen, und prüft die Auftragstabellen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneSpiel(); await spiel.betreten(); });
after(async () => { await spiel?.schliessen(); });

test('Auftragstabellen sind in sich stimmig', async () => {
  const t = await spiel.page.evaluate(() => jettenburg.auftraege());
  t.aufgaben = t.aufgaben.length;
  assert.equal(t.aufgaben, t.finale + 1, 'ein Aufgabentext je Stufe plus Abschlusstext');
  for (let stufe = 0; stufe < t.finale; stufe++) {
    const orte = t.stationen[stufe];
    if (orte) assert.ok(orte.length > 0 && orte.every(o => o.name && o.aktion), 'Stufe ' + stufe + ': Stationen mit Name und Aktion');
    else assert.ok(Number.isInteger(t.personen[stufe]) && t.personen[stufe] < t.bewohner, 'Stufe ' + stufe + ': weder Person noch Station');
  }
  // Ein Schreibfehler im Namen eines Gegenstands fiele sonst nicht auf.
  for (const [stufe, da] of [[4, true], [8, false], [9, true]]) assert.ok(t.stationen[stufe].every(o => o.gegenstand === da), 'Stufe ' + stufe + ': Gegenstand');
  assert.equal(t.kapitel[0].erste, 0, 'erstes Kapitel beginnt bei Stufe 0');
  t.kapitel.forEach((k, i) => {
    assert.ok(k.titel && k.lohn, 'Kapitel ' + i + ' hat Titel und Lohn');
    if (i) assert.ok(k.erste > t.kapitel[i - 1].erste && k.erste < t.finale, 'Kapitel beginnen aufsteigend');
  });
  for (const orte of Object.values(t.stationen)) for (const o of orte)
    assert.ok(o.x > -224 && o.x < 228 && o.z > -184 && o.z < 347, o.name + ' liegt innerhalb der Welt');
});

async function spieleDurch() {
  const { page } = spiel;
  const verlauf = [];
  for (let schritt = 0; schritt < 40; schritt++) {
    const vorher = await spiel.zustand();
    if (vorher.stage === vorher.finale) break;
    const person = await page.evaluate(() => jettenburg.zustand().stationen.length ? null : jettenburg.auftraege().personen[jettenburg.zustand().stage]);
    if (person === null) {
      const erledigt = await spiel.erledigeStationen();
      assert.ok(erledigt > 0, 'Stufe ' + vorher.stage + ': Stationen erledigt');
      verlauf.push(vorher.stage + ': ' + erledigt + ' Station(en)');
    } else {
      const gesprochen = await spiel.sprichMit(person);
      assert.equal(gesprochen.direct, true, 'Stufe ' + vorher.stage + ': Gespräch beginnt');
      assert.ok(gesprochen.text.length > 3 && gesprochen.sprecher.length > 3, 'Untertitel und Sprecher werden angezeigt');
      verlauf.push(vorher.stage + ': ' + gesprochen.sprecher);
    }
    const nachher = await spiel.zustand();
    assert.equal(nachher.stage, vorher.stage + 1, 'Stufe ' + vorher.stage + ' schaltet weiter (Verlauf: ' + verlauf.join(' | ') + ')');
  }
  const ende = await spiel.zustand();
  assert.equal(ende.stage, ende.finale, 'Abschluss erreicht');
  await page.waitForFunction(() => document.getElementById('goal').textContent === jettenburg.zustand().aufgabenText);
  assert.equal(await page.evaluate(() => document.getElementById('pointer').textContent), '', 'nach dem Abschluss zeigt kein Wegweiser mehr');
  assert.deepEqual(spiel.protokoll.fehler, [], 'keine Fehler während des Durchlaufs');
}

test('alle Aufträge lassen sich der Reihe nach erfüllen', spieleDurch);

test('Auftragsbuch führt nach dem Abschluss alle Stufen als erledigt', async () => {
  const { page } = spiel;
  await page.evaluate(() => jettenburg.ueberspringe());
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => document.getElementById('tagebuch').open);
  const buch = await page.evaluate(() => ({
    kapitel: document.querySelectorAll('#eintraege .chapterEntry').length,
    erledigt: document.querySelectorAll('#eintraege .done').length,
    offen: document.querySelectorAll('#eintraege .current').length,
    erwartet: { kapitel: jettenburg.auftraege().kapitel.length, stufen: jettenburg.zustand().finale }
  }));
  assert.equal(buch.kapitel, buch.erwartet.kapitel);
  assert.equal(buch.erledigt, buch.erwartet.stufen);
  assert.equal(buch.offen, 0);
});

test('die Hauptgeschichte lässt sich auch nachts bei Regen lösen', async () => {
  const { page } = spiel;
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('tagebuch').open);
  await spiel.neuLaden();
  await page.click('#fresh');
  await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing && jettenburg.zustand().stage === 0);
  await page.evaluate(() => { jettenburg.stelleUhr(23); jettenburg.setzeWetter('regen'); });
  await spieleDurch();
  assert.deepEqual(await page.evaluate(() => [jettenburg.licht().name, jettenburg.uhr().wetter.regen]), ['nacht', 1]);
});
