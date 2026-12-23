'use strict';
// Liest die ES-Module aus src/ ohne Browser: für die Einzeldatei-Fassung (werkstatt/offline.js) und für Tests, die ein Modul allein ausführen.
const fs = require('node:fs');
const path = require('node:path');

const IMPORT = /^import (?:\{[^}]*\} from )?'(\.\/[^']+)';\r?\n/gm, EXPORT = /^export \{[^}]*\};\r?\n?/gm;

// Der Text eines Moduls als gewöhnliches Skript. Importe und Exporte stehen in src/ immer in dieser einen Schreibweise, ein Test wacht darüber.
const alsSkript = text => text.replace(IMPORT, '').replace(EXPORT, '');

// Alle Module ab dem Einstieg in der Reihenfolge, in der der Browser sie ausführt: erst die Importe von oben nach unten, dann das Modul selbst.
function reihenfolge(wurzel, einstieg) {
  const gesehen = new Set(), folge = [];
  (function besuche(datei) {
    if (gesehen.has(datei)) return;
    gesehen.add(datei);
    for (const [, ziel] of fs.readFileSync(path.join(wurzel, datei), 'utf8').matchAll(IMPORT)) besuche(path.posix.join(path.posix.dirname(datei), ziel));
    folge.push(datei);
  // Unter Windows kommt der Einstieg mit umgekehrten Schrägstrichen an.
  })(einstieg.replaceAll('\\', '/'));
  return folge;
}

// Führt ein Modul allein aus und gibt die genannten Namen zurück. `umgebung` steht für das, was es sonst importiert.
function fuehreAus(datei, namen, umgebung = {}) {
  const text = alsSkript(fs.readFileSync(datei, 'utf8'));
  return new Function(...Object.keys(umgebung), text + '\n;return {' + namen.join(',') + '};')(...Object.values(umgebung));
}

module.exports = { alsSkript, fuehreAus, reihenfolge };
