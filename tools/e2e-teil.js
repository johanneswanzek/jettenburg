#!/usr/bin/env node
'use strict';
// Führt einen Teil der Browser-Tests aus: node tools/e2e-teil.js 2/5. Verteilt ganze Dateien so, dass alle Teile ähnlich lange dauern.
// Nodes eigener Schalter --test-shard verteilt nach Namen, dann stehen die langen Dateien leicht im selben Teil und reißen das Zeitlimit des CI.
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('node:test');
const { spec } = require('node:test/reporters');

const wurzel = path.resolve(__dirname, '..');
// Gemessene Sekunden je Datei (24.12.2026, im CI zu zweit, Lauf 51619177214 an PR #418). Es zählt nur das Verhältnis. Neue Dateien gelten als mittel, bis sie hier stehen.
const DAUER = { ansprechen: 42, aufraeumen: 1, auftraege: 300, bach: 119, ballspiel: 26, 'burg-und-besuch': 128, dinge: 168, erreichbar: 33, fassung: 216, feierabend: 126, 'feierabend-reihen': 129, figuren: 63, handlungen: 237, handy: 644, huehner: 76, kontakt: 161, ktx: 286, ladebudget: 161, laden: 321, lebendig: 420, 'lamm-und-grenzstein': 64, licht: 735, 'licht-menue': 224, markttuch: 81, maus: 72, musik: 341, nachladen: 166, nahbild: 268, 'nahbild-ersatz': 576, reihen: 103, 'reihen-gans': 355, 'reihen-glocke': 520, 'reihen-herde': 94, 'reihen-wege': 184, schwalben: 58, shader: 245, spielstand: 181, steuerung: 168, stimme: 75, tageslauf: 500, 'tageslauf-bild': 250, 'tageslauf-morgen': 260, tasche: 492, webstuhl: 70, wegweisung: 40, wetter: 170, 'wetter-voll': 380, wirtstisch: 95, zeichenlast: 419, zeigersperre: 31, zurufe: 87 }, MITTEL = 85;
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
