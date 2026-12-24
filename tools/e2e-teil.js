#!/usr/bin/env node
'use strict';
// Führt einen Teil der Browser-Tests aus: node tools/e2e-teil.js 2/5. Verteilt ganze Dateien so, dass alle Teile ähnlich lange dauern.
// Nodes eigener Schalter --test-shard verteilt nach Namen, dann stehen die langen Dateien leicht im selben Teil und reißen das Zeitlimit des CI.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const wurzel = path.resolve(__dirname, '..');
// Gemessene Sekunden je Datei (23.12.2026, im CI). Es zählt nur das Verhältnis. Neue Dateien gelten als mittel, bis sie hier stehen.
const DAUER = { ansprechen: 32, aufraeumen: 1, auftraege: 150, bach: 71, ballspiel: 20, 'burg-und-besuch': 62, erreichbar: 13, fassung: 132, feierabend: 57, 'feierabend-reihen': 52, figuren: 31, handy: 297, huehner: 27, kontakt: 105, ktx: 228, ladebudget: 123, 'lamm-und-grenzstein': 30, laden: 168, licht: 390, 'licht-menue': 85, markttuch: 54, maus: 36, musik: 170, nachladen: 50, nahbild: 255, 'nahbild-ersatz': 238, reihen: 40, 'reihen-gans': 135, 'reihen-glocke': 260, 'reihen-herde': 30, 'reihen-wege': 48, schwalben: 22, shader: 157, spielstand: 92, stimme: 21, tageslauf: 260, 'tageslauf-bild': 135, 'tageslauf-morgen': 144, tasche: 90, webstuhl: 33, wegweisung: 30, wetter: 156, wirtstisch: 33, zeichenlast: 260, zeigersperre: 14, zurufe: 60 }, MITTEL = 85;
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
