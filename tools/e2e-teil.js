#!/usr/bin/env node
'use strict';
// Führt einen Teil der Browser-Tests aus: node tools/e2e-teil.js 2/5. Verteilt ganze Dateien so, dass alle Teile ähnlich lange dauern.
// Nodes eigener Schalter --test-shard verteilt nach Namen, dann stehen die langen Dateien leicht im selben Teil und reißen das Zeitlimit des CI.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const wurzel = path.resolve(__dirname, '..');
// Gemessene Sekunden je Datei (23.12.2026, drei gleichzeitig ohne Grafikkarte). Es zählt nur das Verhältnis. Neue Dateien gelten als mittel, bis sie hier stehen.
const DAUER = { ansprechen: 42, aufraeumen: 2, auftraege: 74, bach: 45, ballspiel: 88, 'burg-und-besuch': 69, erreichbar: 37, fassung: 84, 'feierabend-reihen': 162, feierabend: 146, figuren: 40, handy: 150, huehner: 52, kontakt: 36, ladebudget: 64, laden: 195, 'licht-menue': 109, licht: 239, maus: 105, 'nahbild-ersatz': 130, nahbild: 103, 'lamm-und-grenzstein': 107, 'reihen-glocke': 173, 'reihen-herde': 121, 'reihen-wege': 236, reihen: 164, schwalben: 95, shader: 94, spielstand: 399, stimme: 41, webstuhl: 129, wegweisung: 35, wirtstisch: 115, zeigersperre: 41 }, MITTEL = 110;
const dauer = name => DAUER[name] ?? MITTEL;
const summe = teil => teil.reduce((s, name) => s + dauer(name), 0);

// Die längste Datei zuerst, jede in den bis dahin kürzesten Teil.
function verteile(namen, anzahl) {
  const teile = Array.from({ length: anzahl }, () => []);
  for (const name of [...namen].sort((a, b) => dauer(b) - dauer(a) || (a < b ? -1 : 1))) teile.reduce((a, b) => summe(b) < summe(a) ? b : a).push(name);
  return teile;
}
const dateien = () => fs.readdirSync(path.join(wurzel, 'tests/e2e')).filter(n => n.endsWith('.test.js')).map(n => n.slice(0, -8));

if (require.main === module) {
  const [, teil, anzahl] = (/^(\d+)\/(\d+)$/.exec(process.argv[2]) || []).map(Number);
  if (!(teil >= 1 && teil <= anzahl)) { console.error('Aufruf: node tools/e2e-teil.js 2/5'); process.exit(2); }
  const namen = verteile(dateien(), anzahl)[teil - 1];
  console.log('Teil ' + teil + ' von ' + anzahl + ': ' + (namen.join(', ') || 'keine Datei'));
  if (namen.length) process.exit(spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=600000', ...namen.map(n => 'tests/e2e/' + n + '.test.js')], { cwd: wurzel, stdio: 'inherit' }).status ?? 1);
}

module.exports = { DAUER, dateien, summe, verteile };
