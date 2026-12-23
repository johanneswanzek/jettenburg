'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { DAUER, dateien, summe, verteile } = require('../../tools/e2e-teil.js');

test('jede Browser-Testdatei läuft in genau einem Teil, und die Teile dauern ähnlich lange', () => {
  const teile = verteile(dateien(), 5), dauern = teile.map(summe);
  assert.deepEqual(teile.flat().sort(), dateien().sort());
  assert.ok(Math.max(...dauern) <= 1.3 * summe(dateien()) / 5, 'Ein Teil ist zu lang: ' + dauern.join(', '));
  assert.deepEqual(verteile(dateien().reverse(), 5), teile, 'Die Verteilung hängt nicht von der Reihenfolge im Dateisystem ab');
  for (const name of Object.keys(DAUER)) assert.ok(dateien().includes(name), 'DAUER in tools/e2e-teil.js nennt ' + name + ', das es nicht gibt');
});

test('eine neue Datei ohne Messwert wird verteilt, ein falscher Aufruf bricht ab', () => {
  assert.deepEqual(verteile(['spielstand', 'ganzneu'], 2), [['spielstand'], ['ganzneu']]);
  for (const teil of ['', '0/5', '6/5', '2']) assert.equal(spawnSync(process.execPath, [require.resolve('../../tools/e2e-teil.js'), teil]).status, 2, teil);
});
