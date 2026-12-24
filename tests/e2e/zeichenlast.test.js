'use strict';
// Messanzeige (?messung=1), Zählung aller Durchgänge und Budgets der Zeichenlast aus tools/referenzansichten.json.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const ansichten = require('../../tools/referenzansichten.json');
const { oeffneSpiel } = require('./harness.js');

const stelle = async (spiel, a) => {
  await spiel.page.evaluate(o => o.ort === undefined ? jettenburg.versetze({ x: o.x, z: o.z, yaw: o.yaw, pitch: o.pitch }) : jettenburg.besuche(o.ort), a);
  await bilder(spiel, 2);
};
// Zeichenlast in aufeinanderfolgenden Bildern.
const bilder = (spiel, anzahl) => spiel.page.evaluate(n => new Promise(fertig => {
  const werte = [];
  const lies = () => { werte.push(jettenburg.zeichenlast()); werte.length < n ? requestAnimationFrame(lies) : fertig(werte); };
  requestAnimationFrame(lies);
}), anzahl);
// Die Dorfdinge laden erst nach dem Start und zählen mit.
const dingeDa = page => page.waitForFunction(() => jettenburg.dinge().stand === 'da', null, { timeout: 120000 });
const qualitaet = (spiel, wert) => spiel.stelle('quality', wert);

let spiel;
after(async () => { await spiel?.schliessen(); });

test('sparsam: Anzeige nur mit ?messung=1, Ansichten im Budget, Schatten in jedem vierten Bild', async () => {
  spiel = await oeffneSpiel({ mobil: true, breite: 844, hoehe: 390, kerne: 4, zeitlimit: 180000 });
  const { page } = spiel;
  assert.equal(await page.locator('#messung').count(), 0);
  await page.goto(new URL('?messung=1', page.url()).href, { timeout: 180000 });
  // Erst mit den feinen Netzen steht die volle Zeichenlast.
  await page.waitForFunction(() => !document.getElementById('start').disabled && !jettenburg.nachladen().offen, null, { timeout: 180000 });
  await spiel.betreten();
  await dingeDa(page);
  await qualitaet(spiel, 'low');
  await page.waitForFunction(() => /Bilder\/s \d/.test(document.getElementById('messung')?.textContent));
  const text = await page.locator('#messung').innerText();
  for (const teil of [/Bildzeit \d+ ms/, /Dreiecke [\d.]+ · Aufrufe [\d.]+/, /Texturen \d+/, /Auflösung \d,\d\d · knapp (ja|nein) · Fassung sparsam/, /Bild 844 × 390 · DPR 1/, /Kopieren/]) assert.match(text, teil);
  // Der Knopf hält die Berührung bei sich und legt alles in einer Zeile ab.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.tap('#messung button');
  await page.waitForFunction(async () => /^Bilder\/s .+ · Bild 844 × 390 · DPR 1$/.test(await navigator.clipboard.readText()));

  // Lehnt die Zwischenablage ab, bleibt der Text zum Kopieren von Hand markiert, auch über das nächste Schreiben hinaus.
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('gesperrt')); });
  await page.tap('#messung button');
  await page.waitForFunction(() => getSelection().toString().includes('Bilder/s'));
  await page.evaluate(() => jettenburg.messbilder(.25, 5));
  assert.match(await page.evaluate(() => getSelection().toString()), /Bilder\/s[^]*DPR 1/);
  // Am Handy hebt kein Tipp die Markierung auf. „Kopieren“ markiert trotzdem den neuesten Stand, und nach 15 Sekunden läuft die Anzeige weiter.
  const markiert = await page.evaluate(() => getSelection().toString());
  // Die Bildzeit ist vorgegeben: Langsame Rechner zeichnen Bilder über 1 Sekunde, die nicht zählen.
  await page.evaluate(() => jettenburg.messbilder(.25, 5));
  await page.tap('#messung button');
  await page.waitForFunction(alt => getSelection().toString().includes('Bilder/s') && getSelection().toString() !== alt, markiert);
  await page.waitForFunction(() => getSelection().isCollapsed);

  for (const name of ['kirche', 'dorfbrunnen-nah', 'ochsen']) {
    const a = ansichten.find(e => e.name === name);
    await stelle(spiel, a);
    const werte = await bilder(spiel, 4);
    const dreiecke = Math.max(...werte.map(w => w.dreiecke)), aufrufe = Math.max(...werte.map(w => w.aufrufe));
    console.log(name, dreiecke, aufrufe);
    assert.ok(dreiecke <= a.budget?.dreiecke, `${name}: ${dreiecke} Dreiecke, Budget ${a.budget?.dreiecke}`);
    assert.ok(aufrufe <= a.budget?.aufrufe, `${name}: ${aufrufe} Aufrufe, Budget ${a.budget?.aufrufe}`);
  }

  await stelle(spiel, ansichten.find(e => e.name === 'dorfbrunnen-nah'));
  const aufrufe = (await bilder(spiel, 4)).map(w => w.aufrufe).sort((a, b) => a - b);
  assert.ok(aufrufe[3] > aufrufe[2] * 1.2, 'genau ein Bild mit Schatten: ' + aufrufe);
  assert.ok(aufrufe[2] < aufrufe[0] * 1.2, 'die anderen drei ohne: ' + aufrufe);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('voll: die Zeichenlast zählt alle Durchgänge', async () => {
  await spiel.schliessen();
  spiel = null;
  spiel = await oeffneSpiel({ kerne: 8, breite: 640, hoehe: 360, zeitlimit: 180000 });
  await spiel.betreten();
  await dingeDa(spiel.page);
  await qualitaet(spiel, 'high');
  await stelle(spiel, ansichten.find(e => e.name === 'dorfbrunnen-nah'));
  const [w] = await bilder(spiel, 1);
  console.log('voll', w.dreiecke, w.aufrufe, w.texturen);
  assert.equal(w.sparsam, false);
  assert.ok(w.aufrufe > 100, 'Aufrufe: ' + w.aufrufe);
  assert.ok(w.dreiecke > 100000, 'Dreiecke: ' + w.dreiecke);
});
