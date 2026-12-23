'use strict';
// Nachbau: data/dorf.js und data/kataster.js entstehen aus dem Repo allein. Wer nur eine Seite ändert, merkt es hier.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const wurzel = path.resolve(__dirname, '../..');

for (const name of ['dorf', 'kataster']) test('werkstatt/dorf.py baut data/' + name + '.js bytegenau nach', t => {
  const python = ['python3', 'python'].find(p => spawnSync(p, ['-c', 'import sys; sys.exit(sys.version_info < (3, 10))']).status === 0);
  if (!python) { assert.ok(!process.env.CI, 'im CI muss Python ab 3.10 vorhanden sein'); return t.skip('Python ab 3.10 fehlt'); }
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-nachbau-'));
  t.after(() => fs.rmSync(ziel, { recursive: true, force: true }));
  const lauf = spawnSync(python, ['werkstatt/dorf.py', name, ziel], { cwd: wurzel, encoding: 'utf8', timeout: 60000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  assert.equal(lauf.status, 0, lauf.stderr);
  assert.ok(fs.readFileSync(path.join(ziel, name + '.js')).equals(fs.readFileSync(path.join(wurzel, 'data', name + '.js'))),
    'data/' + name + '.js weicht vom Nachbau ab. Quelle in werkstatt/quellen/ und Datendatei gemeinsam ändern: python werkstatt/dorf.py ' + name + ' ORDNER');
});
