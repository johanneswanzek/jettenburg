'use strict';
// Figuren: Sie stehen und gehen auf dem Boden, und ihre Shader übersetzen ohne Fehler.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

let spiel;
before(async () => {
  spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
  await spiel.betreten();
});
after(async () => { await spiel?.schliessen(); });

test('Sohlen berühren im Stand und im Gang den Boden', async () => {
  const { figuren } = await spiel.page.evaluate(() => jettenburg.sohlen());
  assert.equal(figuren.length, 6);
  for (const { name, stand, gang } of figuren)
    // Die Gangspuren allein trügen jede Figur bis 2 cm daneben.
    for (const hoehe of [stand, ...gang]) assert.ok(Math.abs(hoehe) < .006, name + ': Sohle bei ' + (hoehe * 100).toFixed(1) + ' cm');
});

test('unter dem Rock sticht im Gang kein Körper durch den Stoff', async () => {
  const { tief, proben } = await spiel.page.evaluate(() => jettenburg.rockdurchstoss());
  assert.ok(proben > 1000, 'geprüfte Punkte: ' + proben);
  assert.ok(tief < .003, 'Körper steht ' + (tief * 1000).toFixed(0) + ' mm über dem Stoff');
});

test('unter der Schaube stechen Hose und Wams im Stehen und Gehen nicht durch', async () => {
  const { tief, proben } = await spiel.page.evaluate(() => jettenburg.schaubendurchstoss());
  assert.ok(proben > 1000, 'geprüfte Punkte: ' + proben);
  assert.ok(tief < .003, 'Hose oder Wams steht ' + (tief * 1000).toFixed(0) + ' mm über der Schaube');
});

test('unter den Figuren am Startplatz liegen Standflecken, und kein Shader scheitert', async () => {
  const flecken = await spiel.page.evaluate(() => { jettenburg.belebe(.1); return jettenburg.sohlen().flecken; });
  assert.ok(flecken >= 6 && flecken <= 64, flecken + ' Standflecken');
  await spiel.page.evaluate(() => new Promise(fertig => { let n = 3; const bild = () => n-- ? requestAnimationFrame(bild) : fertig(); bild(); }));
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Personen der Questreihen tragen ihr eigenes Gesicht', async () => {
  const leute = await spiel.page.evaluate(() => jettenburg.passanten());
  const gesicht = name => leute.find(o => o.name === name)?.gesicht;
  assert.equal(gesicht('Apollonia Renz'), 'apollonia');
  assert.equal(gesicht('Veltin Kremer'), 'veltin');
});

test('unbedecktes Haar ist auch von oben geschlossen', async () => {
  // Lene trägt nur ein Haarband. Aus Augenhöhe sieht der Spieler Kindern und Frauen auf den Scheitel.
  const anteil = await spiel.page.evaluate(() => jettenburg.scheitel(5));
  assert.ok(anteil > .97, 'Anteil geschlossen: ' + anteil);
});

test('unter dem Kopftuch liegt das Haar eng an, kein Knoten und kein Zopfkranz', async () => {
  const leute = await spiel.page.evaluate(() => jettenburg.passanten());
  const mitTuch = leute.filter(o => o.tuch);
  assert.ok(mitTuch.length > 8, 'Frauen mit Kopftuch: ' + mitTuch.length);
  assert.deepEqual(mitTuch.filter(o => o.frisur !== 'zurück'), []);
  assert.ok(leute.some(o => !o.tuch && o.frisur === 'krone') && leute.some(o => o.frisur === 'zoepfe'), 'unbedeckte Frisuren sind verschieden');
});
