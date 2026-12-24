'use strict';
// Erreichbarkeit: Wer im Dorf startet, kommt zu Fuß zu jedem Ziel, und keine Figur steht in einer Wand.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

test('alle Ziele sind vom Startpunkt aus zu Fuß erreichbar', async () => {
  // Die Flutfüllung läuft einmal in der Seite und dauert dort ein bis zwei Sekunden.
  const { stand, auftraege, orte, kinder } = await spiel.page.evaluate(() => ({ stand: { ...jettenburg.erreichbar(), gaeste: jettenburg.gaeste().length }, auftraege: jettenburg.auftraege(), orte: jettenburg.orte(), kinder: jettenburg.kinder().flatMap(g => g.kinder).map(k => k.name) }));
  const namen = art => stand.ziele.filter(o => o.art === art).map(o => o.name);
  assert.deepEqual(namen('station'), Object.values(auftraege.stationen).flat().map(o => o.name), 'jede Station ist dabei');
  assert.equal(namen('station').length, 7);
  assert.equal(namen('person').length, 6 + stand.gaeste, 'alle sprechenden Personen und Auftraggeber sind dabei');
  assert.ok(namen('reihenort').length >= 8, 'die Orte der Questreihen sind dabei');
  assert.deepEqual(namen('fund'), await spiel.page.evaluate(() => jettenburg.funde().map(f => f.schluessel)), 'jedes Fundstück ist dabei');
  assert.deepEqual(namen('ort'), orte.map(o => o.name), 'jede Sehenswürdigkeit ist dabei');

  const stelle = o => o.name + ' (' + o.x.toFixed(2) + ', ' + o.z.toFixed(2) + ')';
  // Stationen lassen sich aus 3,1 m auslösen. Näher als 3 m muss die Figur an jedes Ziel herankommen.
  const fern = stand.ziele.filter(o => !(o.abstand <= 3)).map(o => stelle(o) + ': nächste erreichte Stelle ' + o.abstand.toFixed(2) + ' m entfernt');
  assert.deepEqual(fern, [], 'nicht zu Fuß erreichbar, bei ' + stand.erreicht + ' erreichten Stellen');
  // Aufheben geht aus 1,9 m. Das Raster der Füllung ist 0,75 m weit.
  assert.deepEqual(stand.ziele.filter(o => o.art === 'fund' && !(o.abstand <= 1.4)).map(stelle), [], 'Fundstücke außer Reichweite');

  // Haustüren: Was ohne die Dorfdinge offen war, bleibt offen.
  const ohneDinge = await spiel.page.evaluate(() => jettenburg.erreichbar(true).tueren);
  assert.ok(ohneDinge.filter(o => o.abstand <= 1.2).length > 300, 'Haustüren sind dabei');
  assert.deepEqual(stand.tueren.filter((o, i) => ohneDinge[i].abstand <= 1.2 && !(o.abstand <= 1.2)).map(stelle), [], 'Haustüren, die Dorfdinge versperren');

  assert.equal(kinder.length, 4);
  assert.ok(stand.figuren.length > 6 + 20, 'sprechende Personen und Passanten sind dabei');
  for (const kind of kinder) assert.ok(stand.figuren.some(o => o.name === kind), kind + ' fehlt in der Prüfung');
  assert.deepEqual(stand.figuren.filter(o => o.fest).map(stelle), [], 'Figuren in einem Gebäude oder Hindernis');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
