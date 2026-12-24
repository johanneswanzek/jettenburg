'use strict';
// Wächter für die festen Referenzansichten (tools/referenzansichten.json), die tools/schnappschuss.js --referenz abläuft.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { namensMaengel } = require('../../tools/referenzliste.js');

const ansichten = JSON.parse(fs.readFileSync(path.join(__dirname, '../../tools/referenzansichten.json'), 'utf8'));
const ganz = (n, von, bis) => Number.isInteger(n) && n >= von && n <= bis;
const zahl = n => typeof n === 'number' && Number.isFinite(n);

test('Referenzansichten: Liste mit mindestens acht Einträgen', () => {
  assert.ok(Array.isArray(ansichten));
  assert.ok(ansichten.length >= 8, 'nur ' + ansichten.length + ' Einträge');
});

test('Referenzansichten: Namen sind eindeutig und als Dateiname brauchbar', () => {
  assert.deepEqual(namensMaengel(ansichten), []);
});

test('Referenzansichten: fehlende, falsche und doppelte Namen fallen auf', () => {
  for (const name of [undefined, null, 1, '', 'Kirche', 'a/b', '../a']) assert.equal(namensMaengel([{ name }]).length, 1, JSON.stringify(name));
  assert.equal(namensMaengel([{ name: 1 }, { name: '1' }]).length, 1, 'die Zahl ist der Mangel, nicht der Text');
  assert.match(namensMaengel([{ name: 'kirche' }, { name: 'rathaus' }, { name: 'kirche' }])[0], /Eintrag 2.*doppelt/);
  assert.equal(namensMaengel([null]).length, 1);
  assert.equal(namensMaengel({}).length, 1);
  assert.deepEqual(namensMaengel([{ name: 'kirche' }, { name: 'dorfstrasse-4' }]), []);
});

test('Referenzansichten: jeder Eintrag hat genau eine Ortsangabe', () => {
  for (const a of ansichten) {
    const angaben = ['ort', 'person', 'x'].filter(k => a[k] !== undefined);
    assert.equal(angaben.length, 1, a.name + ': genau eine von ort, person, x');
    if (a.ort !== undefined) assert.ok(ganz(a.ort, 0, 9), a.name + ': ort 0 bis 9');
    if (a.person !== undefined) assert.ok(ganz(a.person, 0, 5), a.name + ': person 0 bis 5');
    if (a.x !== undefined) assert.ok(zahl(a.x) && zahl(a.z), a.name + ': x und z als Zahlen');
    else assert.equal(a.z, undefined, a.name + ': z nur mit x');
    for (const k of ['yaw', 'pitch']) if (a[k] !== undefined) assert.ok(zahl(a[k]), a.name + ': ' + k + ' als Zahl');
  }
});

// Bilder gehören nicht ins Repo: Die Ordnerprüfung von --referenz endet vor dem Browserstart mit Exit 1 und legt nichts an.
test('--referenz lehnt Ordner im Repo ab, ohne etwas anzulegen', () => {
  const { spawnSync } = require('node:child_process');
  const os = require('node:os');
  const wurzel = path.resolve(__dirname, '../..');
  const werkzeug = path.join(wurzel, 'tools/schnappschuss.js');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-referenz-'));
  try {
    const link = path.join(temp, 'link');
    let symlink = true;
    try { fs.symlinkSync(wurzel, link, 'dir'); } catch { symlink = false; }
    const faelle = ['.', '..bilder', 'neu-referenz-test/a', wurzel, path.join(wurzel, 'docs', 'neu-referenz-test')];
    if (symlink) faelle.push(path.join(link, 'neu-referenz-test'));
    for (const ordner of faelle) {
      const r = spawnSync(process.execPath, [werkzeug, '--referenz', ordner], { cwd: wurzel, encoding: 'utf8', timeout: 20000 });
      assert.equal(r.status, 1, ordner + ': Exit 1 erwartet, war ' + r.status + '\n' + r.stderr);
      assert.match(r.stderr, /liegt im Repo/, ordner);
    }
    for (const spur of ['..bilder', 'neu-referenz-test', 'docs/neu-referenz-test']) assert.equal(fs.existsSync(path.join(wurzel, spur)), false, spur + ' wurde angelegt');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
    for (const spur of ['..bilder', 'neu-referenz-test', 'docs/neu-referenz-test']) fs.rmSync(path.join(wurzel, spur), { recursive: true, force: true });
  }
});

test('schnappschuss.js meldet Schalter, die nichts bewirken oder sich ausschließen', () => {
  const { spawnSync } = require('node:child_process');
  const werkzeug = path.join(__dirname, '../../tools/schnappschuss.js');
  const faelle = [
    [['--ort', '0', '--warte', 'abc'], /--warte braucht eine Zahl/], [['--nur', 'kirche'], /--nur wirkt nur zusammen mit --referenz/],
    [['--referenz', '../r', '--menue'], /--menue und --referenz/], [['--referenz', '../r', '--liste'], /--liste und --referenz/],
    [['--menue', '--qualitaet', 'hoch'], /--menue und --qualitaet/], [['--ort', '2', '--yaw', '1'], /--ort und --yaw/],
    [['--wrate', '3'], /Unbekannter Schalter --wrate/], [['--referenz', '../r', '--warte', '3'], /--referenz und --warte/],
    [['--weg', '1,2,3/4', '--out', '../w'], /--weg braucht zwei Blicke/], [['--weg', '1,2,3,/4,5,6,7', '--out', '../w'], /--weg braucht zwei Blicke/],
    [['--weg', '1,2,3,4/5,6,7,8', '--out', 'docs/neu-referenz-test'], /liegt im Repo/], [['--weg', '1,2,3,4/5,6,7,8'], /--weg braucht mit --out/],
    [['--weg', '1,2,3,4/5,6,7,8', '--schritte', '1', '--out', '../w'], /--schritte braucht eine ganze Zahl ab 2/]
  ];
  for (const [schalter, meldung] of faelle) {
    const r = spawnSync(process.execPath, [werkzeug, ...schalter], { encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 1, schalter.join(' ') + ': Exit 1 erwartet, war ' + r.status);
    assert.match(r.stderr, meldung, schalter.join(' '));
  }
});
