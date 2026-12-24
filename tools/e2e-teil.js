#!/usr/bin/env node
'use strict';
// Führt einen Teil der Browser-Tests aus: node tools/e2e-teil.js 2/5. Verteilt ganze Dateien so, dass alle Teile ähnlich lange dauern.
// Nodes eigener Schalter --test-shard verteilt nach Namen, dann stehen die langen Dateien leicht im selben Teil und reißen das Zeitlimit des CI.
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('node:test');
const { spec } = require('node:test/reporters');

const wurzel = path.resolve(__dirname, '..');
// Gemessene Sekunden je Datei (24.12.2026, im CI, Lauf 51589795282 auf main). Es zählt nur das Verhältnis. Neue Dateien gelten als mittel, bis sie hier stehen.
const DAUER = { ansprechen: 37, aufraeumen: 1, auftraege: 87, bach: 86, ballspiel: 24, 'burg-und-besuch': 85, dinge: 115, erreichbar: 24, fassung: 152, feierabend: 60, 'feierabend-reihen': 68, figuren: 35, handlungen: 148, handy: 227, huehner: 45, kontakt: 108, ktx: 225, ladebudget: 113, 'lamm-und-grenzstein': 49, laden: 185, licht: 332, 'licht-menue': 79, markttuch: 52, maus: 35, musik: 209, nachladen: 97, nahbild: 271, 'nahbild-ersatz': 251, reihen: 47, 'reihen-gans': 179, 'reihen-glocke': 226, 'reihen-herde': 42, 'reihen-wege': 96, schwalben: 26, shader: 130, spielstand: 89, steuerung: 106, stimme: 49, tasche: 357, webstuhl: 44, wegweisung: 38, wirtstisch: 44, zeichenlast: 267, zeigersperre: 19, zurufe: 60 }, MITTEL = 85;
const GLEICHZEITIG = 2, ZEITLIMIT = 1500000;
const dauer = name => DAUER[name] ?? MITTEL;
const summe = teil => teil.reduce((s, name) => s + dauer(name), 0);

// Die längste Datei zuerst, jede in den bis dahin kürzesten Teil.
function verteile(namen, anzahl) {
  const teile = Array.from({ length: anzahl }, () => []);
  for (const name of [...namen].sort((a, b) => dauer(b) - dauer(a) || (a < b ? -1 : 1))) teile.reduce((a, b) => summe(b) < summe(a) ? b : a).push(name);
  return teile;
}
const dateien = () => fs.readdirSync(path.join(wurzel, 'tests/e2e')).filter(n => n.endsWith('.test.js')).map(n => n.slice(0, -8));

// Zwei Dateien zugleich: Eine allein lastet die vier Kerne nicht aus. run() behält die Reihenfolge, `node --test` sortiert nach Namen, dann käme leicht die längste zuletzt.
function starte(pfade, { zeitlimit = ZEITLIMIT, ausgabe = process.stdout } = {}) {
  const lauf = run({ files: pfade, concurrency: GLEICHZEITIG, timeout: zeitlimit }).on('test:fail', () => { process.exitCode = 1; });
  lauf.compose(spec).pipe(ausgabe);
  return lauf;
}

if (require.main === module) {
  const [, teil, anzahl] = (/^(\d+)\/(\d+)$/.exec(process.argv[2]) || []).map(Number);
  if (!(teil >= 1 && teil <= anzahl)) { console.error('Aufruf: node tools/e2e-teil.js 2/5'); process.exit(2); }
  const namen = verteile(dateien(), anzahl)[teil - 1];
  console.log('Teil ' + teil + ' von ' + anzahl + ': ' + (namen.join(', ') || 'keine Datei'));
  if (namen.length) starte(namen.map(n => path.join(wurzel, 'tests/e2e', n + '.test.js')));
}

module.exports = { DAUER, dateien, starte, summe, verteile };
