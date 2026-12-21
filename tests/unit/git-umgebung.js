'use strict';
// Leere git-Konfiguration für Tests, damit sie keine Einstellungen des Rechners lesen.
// Es ist eine echte Datei, denn der Gerätename des Nullgeräts ist unter Windows kein Pfad, den Git als GIT_CONFIG_GLOBAL annimmt.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-git-'));
const konfig = path.join(ordner, 'gitconfig');
fs.writeFileSync(konfig, '');
process.on('exit', () => { try { fs.rmSync(ordner, { recursive: true, force: true }); } catch (e) { /* Aufräumen ist best effort */ } });

const LEER = { GIT_CONFIG_GLOBAL: konfig, GIT_CONFIG_NOSYSTEM: '1' };
module.exports = { LEER };
