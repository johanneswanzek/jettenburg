'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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

// Schreibt kleine Testdateien und lässt sie wie das CI laufen. NODE_TEST_CONTEXT muss weg, sonst führt run() innerhalb eines Tests nichts aus.
function lasseLaufen(t, dateien, zeitlimit) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-teil-'));
  t.after(() => fs.rmSync(ordner, { recursive: true, force: true, maxRetries: 5 }));
  const pfade = Object.entries(dateien).map(([name, text]) => { const pfad = path.join(ordner, name + '.test.js'); fs.writeFileSync(pfad, text); return pfad; });
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  // Als Datei statt mit -e: run() gibt die Schalter von Node an die Testdateien weiter.
  const start = path.join(ordner, 'start.js');
  fs.writeFileSync(start, 'require(' + JSON.stringify(require.resolve('../../tools/e2e-teil.js')) + ').starte(' + JSON.stringify(pfade) + ', { zeitlimit: ' + zeitlimit + ' });');
  const { status } = spawnSync(process.execPath, [start], { cwd: ordner, env });
  const protokoll = path.join(ordner, 'protokoll');
  return { status, protokoll: fs.existsSync(protokoll) ? fs.readFileSync(protokoll, 'utf8').trim().split('\n') : [] };
}
const kopf = "const test = require('node:test');\n", gruen = kopf + "test('gut', () => {});\n";

test('ein roter Test, ein Absturz und ein Hänger enden mit Fehler', t => {
  assert.equal(lasseLaufen(t, { a: gruen, b: gruen }, 20000).status, 0);
  assert.equal(lasseLaufen(t, { a: gruen, b: kopf + "test('rot', () => require('node:assert').fail());" }, 20000).status, 1, 'roter Test');
  assert.equal(lasseLaufen(t, { a: gruen, b: 'process.exit(3);' }, 20000).status, 1, 'Absturz');
  assert.equal(lasseLaufen(t, { a: gruen, b: kopf + "test('hängt', () => new Promise(f => setTimeout(f, 60000)));" }, 3000).status, 1, 'Hänger');
});

test('die längste Datei zuerst, zwei zugleich', t => {
  const datei = (name, ms) => kopf + "const melde = was => require('node:fs').appendFileSync(__dirname + '/protokoll', '" + name + " ' + was + '\\n');\ntest('" + name + "', async () => { melde('an'); await new Promise(f => setTimeout(f, " + ms + ")); melde('aus'); });\n";
  const { status, protokoll } = lasseLaufen(t, { c: datei('c', 3000), a: datei('a', 300), b: datei('b', 300) }, 20000);
  assert.equal(status, 0);
  const wann = zeile => { assert.ok(protokoll.includes(zeile), zeile + ' fehlt in ' + protokoll.join(', ')); return protokoll.indexOf(zeile); };
  assert.ok(wann('a aus') < wann('b an'), 'nie drei zugleich: ' + protokoll.join(', '));
  assert.ok(wann('b an') < wann('c aus'), 'zwei zugleich: ' + protokoll.join(', '));
});
