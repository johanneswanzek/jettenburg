#!/usr/bin/env node
'use strict';
// Prüft Importe und Exporte aller Module in src/ und zieht fehlende nach: node tools/importe.js [--nachziehen].
// Nach dem Einmischen von main oder wenn eine Funktion erstmals aus einem anderen Modul gebraucht wird. tests/static/struktur.test.js ruft dieselbe Prüfung auf.
const fs = require('node:fs');
const path = require('node:path');
// acorn und eslint-scope in einer Datei, damit nichts installiert werden muss. Befehl zum Erneuern: docs/ARCHITEKTUR.md.
const { reihenfolge } = require('./module.js');
const { parse, analyze } = require('./quelltext.min.js');

// Namen, die der Browser mitbringt. Die klassischen Skripte aus vendor/ und data/ kommen unten dazu.
const BROWSER = new Set(['Worker', 'self', 'BASIS', 'window', 'document', 'location', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'matchMedia', 'addEventListener', 'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage', 'Audio', 'Image', 'AudioContext', 'HTMLMediaElement', 'ImageData', 'screen', 'history', 'THREE', 'jettenburg']);
const bekannt = name => BROWSER.has(name) || name in globalThis;

function lies(wurzel) {
  const daten = new Set(), module = new Map();
  for (const name of fs.readdirSync(path.join(wurzel, 'data')).filter(n => n.endsWith('.js')))
    for (const [, wort] of fs.readFileSync(path.join(wurzel, 'data', name), 'utf8').matchAll(/^(?:const|let|var|function) ([\w$]+)/gm)) daten.add(wort);
  for (const name of fs.readdirSync(path.join(wurzel, 'src')).filter(n => n.endsWith('.js'))) {
    const code = fs.readFileSync(path.join(wurzel, 'src', name), 'utf8');
    let baum;
    try {
      baum = parse(code, { ecmaVersion: 'latest', sourceType: 'module', ranges: true });
    } catch (fehler) {
      // Der Parser ist gebündelt: Sein Stapel wäre eine einzige Zeile von 100 KB.
      throw Object.assign(new Error(`src/${name}: ${fehler.message}`), { lesefehler: true });
    }
    const bereiche = analyze(baum, { ecmaVersion: 2022, sourceType: 'module' }), oben = bereiche.globalScope.childScopes[0];
    const importe = new Map(), exporte = new Set(), eigene = new Set();
    for (const teil of baum.body) {
      if (teil.type === 'ImportDeclaration') for (const s of teil.specifiers) importe.set(s.local.name, teil.source.value.slice(2));
      if (teil.type === 'ExportNamedDeclaration') for (const s of teil.specifiers) exporte.add(s.exported.name);
    }
    for (const v of oben.variables) if (!importe.has(v.name)) eigene.add(v.name);
    const frei = new Set(oben.through.map(r => r.identifier.name));
    const benutzt = new Set(oben.variables.filter(v => v.references.length).map(v => v.name));
    const beschrieben = [...new Set(oben.variables.filter(v => importe.has(v.name) && v.references.some(r => r.isWrite())).map(v => v.name))];
    module.set(name, { code, importe, exporte, eigene, frei, benutzt, beschrieben });
  }
  return { daten, module };
}

// Liste von Sätzen, leer heißt in Ordnung. `fehlt` nennt je Modul, was sich nachziehen lässt.
function pruefe(wurzel) {
  const { daten, module } = lies(wurzel), funde = [], fehlt = [];
  const woher = new Map([...module].flatMap(([datei, m]) => [...m.eigene].map(name => [name, datei])));
  // Die Einzeldatei fügt alle Module zu gewöhnlichen Skripten zusammen, dort stößt ein doppelter Name an.
  for (const [datei, m] of module) for (const name of m.eigene) if (daten.has(name) || woher.get(name) !== datei) funde.push(`src/${datei}: ${name} gibt es schon in ${daten.has(name) ? 'data/' : woher.get(name)}, jeder Name darf nur einmal vorkommen`);
  for (const [datei, m] of module) {
    for (const name of m.frei) {
      if (woher.has(name)) { funde.push(`src/${datei}: ${name} aus ./${woher.get(name)} ist nicht importiert`); fehlt.push([datei, name, woher.get(name)]); }
      // `typeof name` fragt nach etwas, das es noch nicht geben muss. Sobald ein Modul es anbietet, meldet die Zeile darüber den fehlenden Import.
      else if (!daten.has(name) && !bekannt(name) && !new RegExp('typeof ' + name.replaceAll('$', '\\$') + '(?![\\w$])').test(m.code)) funde.push(`src/${datei}: ${name} gibt es nirgends`);
    }
    for (const [name, quelle] of m.importe) {
      if (!module.get(quelle)?.eigene.has(name)) funde.push(`src/${datei}: ./${quelle} hat kein ${name}`);
      else if (!module.get(quelle).exporte.has(name)) { funde.push(`src/${datei}: ./${quelle} exportiert ${name} nicht`); fehlt.push([datei, name, quelle]); }
      if (!m.benutzt.has(name)) funde.push(`src/${datei}: Import ${name} ist überflüssig`);
    }
    for (const name of m.beschrieben) funde.push(`src/${datei}: ${name} gehört ./${m.importe.get(name)} und lässt sich hier nicht setzen, dort eine Zeile in setze… ergänzen`);
  }
  return { funde, fehlt };
}

function nachziehen(wurzel) {
  const { fehlt } = pruefe(wurzel), aendere = (datei, tu) => { const ort = path.join(wurzel, 'src', datei); fs.writeFileSync(ort, tu(fs.readFileSync(ort, 'utf8'))); };
  const ergaenzt = (liste, name) => [...new Set([...liste.split(',').map(n => n.trim()).filter(Boolean), name])].sort().join(',');
  for (const [datei, name, quelle] of fehlt) {
    const nl = t => t.includes('\r\n') ? '\r\n' : '\n';
    aendere(quelle, t => /^export \{[^}]*\};/m.test(t) ? t.replace(/^export \{([^}]*)\};/m, (_, l) => 'export {' + ergaenzt(l, name) + '};') : t.replace(/\s*$/, '') + nl(t) + 'export {' + name + '};' + nl(t));
    const zeile = new RegExp("^import \\{([^}]*)\\} from '\\./" + quelle.replace('.', '\\.') + "';", 'm');
    aendere(datei, t => {
      if (zeile.test(t)) return t.replace(zeile, (_, l) => 'import {' + ergaenzt(l, name) + "} from './" + quelle + "';");
      // Hinter den letzten Import: Der erste legt die Reihenfolge der Ausführung fest.
      const letzter = [...t.matchAll(/^import [^\n]*\n/gm)].at(-1), neu = 'import {' + name + "} from './" + quelle + "';" + nl(t);
      const ort = letzter ? letzter.index + letzter[0].length : /^'use strict';\r?\n(?:\/\/[^\n]*\n)*/.exec(t)[0].length;
      return t.slice(0, ort) + neu + t.slice(ort);
    });
  }
  return fehlt;
}

// Eine Zeile modulepreload je Modul in index.html, in der Reihenfolge der Ausführung. Ohne sie fände der Browser die Module erst nacheinander, eines je Hin- und Rückweg.
// Ein Konflikt in diesen Zeilen lässt sich beliebig auflösen: Dieser Befehl schreibt sie neu.
function schreibeVorschau(wurzel) {
  const ort = path.join(wurzel, 'index.html'), alt = fs.readFileSync(ort, 'utf8');
  const zeilen = reihenfolge(wurzel, 'src/spiel.js').map(datei => `<link rel="modulepreload" href="${datei}">\n`).join('');
  const neu = alt.replace(/<link rel="modulepreload" href="[^"]*">\n/g, '').replace('<script src="vendor/', () => zeilen + '<script src="vendor/');
  if (neu !== alt) fs.writeFileSync(ort, neu);
  return neu !== alt;
}

function aufruf() {
  const wurzel = path.resolve(__dirname, '..');
  if (process.argv.includes('--nachziehen')) {
    for (const [datei, name, quelle] of nachziehen(wurzel)) console.log(`src/${datei}: ${name} aus ./${quelle} ergänzt`);
    if (schreibeVorschau(wurzel)) console.log('index.html: Zeilen modulepreload neu geschrieben');
  }
  const { funde } = pruefe(wurzel);
  console.log(funde.length ? funde.join('\n') : 'Importe und Exporte in Ordnung');
  process.exitCode = funde.length ? 1 : 0;
}

if (require.main === module) {
  try {
    aufruf();
  } catch (fehler) {
    if (!fehler.lesefehler) throw fehler;
    console.error('Nicht lesbar: ' + fehler.message);
    process.exitCode = 1;
  }
}

module.exports = { nachziehen, pruefe, schreibeVorschau };
