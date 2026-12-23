'use strict';
// Prüfung und Nachziehen der Importe (tools/importe.js) an einem kleinen Repo aus drei Modulen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { nachziehen, pruefe } = require('../../tools/importe.js');
const { reihenfolge } = require('../../tools/module.js');

function probe(t, src) {
  const wurzel = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-importe-'));
  t.after(() => fs.rmSync(wurzel, { recursive: true, force: true }));
  const dateien = { 'data/dorf.js': 'const D={};\n', ...Object.fromEntries(Object.entries(src).map(([n, c]) => ['src/' + n, "'use strict';\n// Probe.\n" + c])) };
  for (const [name, inhalt] of Object.entries(dateien)) { fs.mkdirSync(path.dirname(path.join(wurzel, name)), { recursive: true }); fs.writeFileSync(path.join(wurzel, name), inhalt); }
  return { wurzel, lies: name => fs.readFileSync(path.join(wurzel, 'src', name), 'utf8') };
}

test('zieht fehlende Importe und Exporte nach, auch in Dateien mit Windows-Zeilenenden', t => {
  const { wurzel, lies } = probe(t, {
    'a.js': 'const eins=1;let zwei=2;\r\nexport {eins};\r\n',
    'b.js': "import './a.js';\nfunction drei(eins){return eins+zwei+D.x}\n",
    'c.js': "import './b.js';\nimport {eins} from './a.js';\ndrei(eins+zwei+Math.PI);\n"
  });
  assert.deepEqual(pruefe(wurzel).funde.sort(), ['src/b.js: zwei aus ./a.js ist nicht importiert', 'src/c.js: drei aus ./b.js ist nicht importiert', 'src/c.js: zwei aus ./a.js ist nicht importiert']);
  nachziehen(wurzel);
  assert.deepEqual(pruefe(wurzel).funde, []);
  assert.match(lies('a.js'), /export \{eins,zwei\};\r\n$/);
  assert.match(lies('b.js'), /^'use strict';\n\/\/ Probe\.\nimport '\.\/a\.js';\nimport \{zwei\} from '\.\/a\.js';\n/, 'der erste Import bleibt vorn');
  assert.match(lies('c.js'), /import \{eins,zwei\} from '\.\/a\.js';\nimport \{drei\} from '\.\/b\.js';/);
  assert.deepEqual(nachziehen(wurzel), [], 'ein zweiter Lauf ändert nichts');
});

test('meldet Tippfehler, überflüssige Importe und Zuweisungen an fremde Namen', t => {
  const { wurzel } = probe(t, { 'a.js': 'let eins=1;const zwei=2;\nexport {eins,zwei};\n', 'b.js': "import {eins,fehlt,zwei} from './a.js';\neins=5;gibtesnicht();fehlt();if(typeof gibtesnichtsicher==='function'||typeof spaeter==='function')spaeter();\n" });
  const { funde } = pruefe(wurzel);
  for (const wort of ['gibtesnicht gibt es nirgends', 'hat kein fehlt', 'Import zwei ist überflüssig', 'eins gehört ./a.js und lässt sich hier nicht setzen']) assert.ok(funde.some(f => f.includes(wort)), wort + ': ' + funde.join(' | '));
  assert.equal(funde.length, 4);
});

test('nennt bei einem Konflikt im Quelltext Datei und Zeile', t => {
  const { wurzel } = probe(t, { 'a.js': 'const eins=1;\n<<<<<<< HEAD\nexport {eins};\n' });
  assert.throws(() => pruefe(wurzel), /src\/a\.js: .*\(4:0\)/);
});

test('meldet einen Namen, den zwei Module vergeben', t => {
  const { wurzel } = probe(t, { 'a.js': 'const MASS=1;\nexport {MASS};\n', 'b.js': "import './a.js';\nconst MASS=2;\nexport {MASS};\n" });
  assert.deepEqual(pruefe(wurzel).funde, ['src/a.js: MASS gibt es schon in b.js, jeder Name darf nur einmal vorkommen']);
});

test('findet die Reihenfolge auch von einem Einstieg in Windows-Schreibweise', t => {
  const { wurzel } = probe(t, { 'a.js': 'const eins=1;\n', 'b.js': "import './a.js';\n" });
  assert.deepEqual(reihenfolge(wurzel, 'src\\b.js'), ['src/a.js', 'src/b.js']);
});
