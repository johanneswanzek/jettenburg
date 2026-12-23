#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { alsSkript, reihenfolge } = require('../tools/module.js');

const QUELLEN = [
  'Quellen.txt',
  'vendor/THREE-LICENSE.txt',
  'assets/fonts/cinzel-OFL.txt',
  'assets/fonts/alegreya-OFL.txt'
];

function dataUrl(daten, mime) {
  return 'data:' + mime + ';base64,' + Buffer.from(daten).toString('base64');
}

function htmlText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function baueOffline(wurzel) {
  const lies = datei => fs.readFileSync(path.join(wurzel, datei), 'utf8').replace(/^\uFEFF/, '');

  function lokalerPfad(datei, bezug) {
    const verweis = decodeURIComponent(datei);
    const ziel = path.resolve(wurzel, path.dirname(bezug), verweis);
    const relativ = path.relative(wurzel, ziel);
    if (/[:?#\\]/.test(verweis) || path.isAbsolute(verweis) || path.isAbsolute(relativ)
        || relativ === '..' || relativ.startsWith('..' + path.sep)) {
      throw new Error(`${bezug} verweist auf eine nicht unterstützte Datei „${datei}“`);
    }
    return relativ;
  }

  function schreibeStile(link) {
    if (!/\srel\s*=\s*(?:"stylesheet"|'stylesheet'|stylesheet)(?=[\s/>])/i.test(link)) return link;
    const quelle = /^(<link\s+rel\s*=\s*(?:"stylesheet"|'stylesheet')\s+href\s*=\s*)(?:"([^"]+)"|'([^']+)')\s*\/?\s*>$/i.exec(link);
    if (!quelle) throw new Error('Nicht unterstützter Stylesheet-Link in index.html');
    const datei = lokalerPfad(quelle[2] ?? quelle[3], 'index.html');
    const css = lies(datei).replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi,
      (original, doppelt, einfach, ohne) => {
        const url = doppelt ?? einfach ?? ohne;
        if (/^(data:|#)/i.test(url)) return original;
        const font = lokalerPfad(url, datei);
        if (path.extname(font).toLowerCase() !== '.woff2') {
          throw new Error(`Nicht unterstützte CSS-Ressource in ${datei}: ${url}`);
        }
        return `url("${dataUrl(fs.readFileSync(path.join(wurzel, font)), 'font/woff2')}")`;
      });
    if (/@import\b/i.test(css)) throw new Error(`CSS-Import in ${datei} wird nicht unterstützt`);
    if (/<\/style/i.test(css)) {
      return quelle[1] + '"' + dataUrl(css, 'text/css;charset=utf-8') + '">';
    }
    return '<style>\n' + css + '\n</style>';
  }

  const bundle = Object.create(null);
  for (const [ordner, endung, mime] of [
    ['assets/textures', '.webp', 'image/webp'],
    ['assets/audio', '.mp3', 'audio/mpeg'],
    ['assets/modelle', '.bin', 'application/octet-stream'],
    ['data', '.json', 'application/json']
  ]) {
    const dateien = fs.readdirSync(path.join(wurzel, ordner)).filter(name => path.extname(name).toLowerCase() === endung);
    for (const name of dateien.sort()) {
      bundle[name] = dataUrl(fs.readFileSync(path.join(wurzel, ordner, name)), mime);
    }
  }
  const json = JSON.stringify(bundle).replaceAll('<', '\\u003c');
  const hinweise = QUELLEN.map(datei => htmlText(datei + '\n\n' + lies(datei))).join('\n\n');

  const bodyStart = /<body\b[^>]*>/i;
  const bodyEnde = /<\/body\s*>(?=\s*<\/html\s*>\s*$)/i;
  let html = lies('index.html');
  if (!bodyStart.test(html) || !bodyEnde.test(html)) {
    throw new Error('index.html enthält keinen vollständigen body');
  }
  html = html.replace(bodyStart, tag => tag + '\n<script>window.bundle=' + json + ';</script>');
  html = html.replace(bodyEnde, tag => '<template id="offline-lizenzen"><pre>' + hinweise + '</pre></template>\n' + tag);

  // Bei diesen Folgen kann der HTML-Parser den Skripttext falsch begrenzen.
  // Die Data-URL erhält auch den Wortlaut von Strings und getaggten Templates.
  const alsElement = js => /<\/script|<!--/i.test(js)
    ? `<script src="${dataUrl(js, 'text/javascript;charset=utf-8')}"></script>`
    : '<script>\n' + js + '\n</script>';

  // Module lädt der Browser nicht aus einer Datei. Hier stehen sie als gewöhnliche Skripte in ihrer Reihenfolge.
  // Das geht, weil kein Name in zwei Modulen vorkommt (tests/static/struktur.test.js).
  html = html.replace(/<link rel="modulepreload" href="[^"]+">\n?/g, '');
  html = html.replace(/<link\b[^>]*>/gi, schreibeStile);
  return html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (tag, attribute, inhalt) => {
    if (!/\ssrc\s*=/i.test(attribute)) return tag;
    const modul = /^\s+type="module" src="([^"]+)"$/.exec(attribute);
    if (modul && !inhalt.trim()) return reihenfolge(wurzel, lokalerPfad(modul[1], 'index.html')).map(datei => alsElement(alsSkript(lies(datei)))).join('\n');
    const quelle = /^\s+src\s*=\s*(?:"([^"]+)"|'([^']+)')\s*$/i.exec(attribute);
    if (!quelle || inhalt.trim()) throw new Error('Nicht unterstütztes script-Element in index.html');
    const js = lies(lokalerPfad(quelle[1] ?? quelle[2], 'index.html'));
    return alsElement(js);
  });
}

function ausgeben(argumente) {
  if (argumente.length !== 1 || !argumente[0] || argumente[0] === '--help') {
    const aufruf = 'Aufruf: node werkstatt/offline.js AUSGABE.html';
    if (argumente.length === 1 && argumente[0] === '--help') {
      console.log(aufruf);
      return;
    }
    throw new Error(aufruf);
  }
  const ziel = path.resolve(argumente[0]);
  const html = baueOffline(path.resolve(__dirname, '..'));
  let datei;
  try {
    datei = fs.openSync(ziel, 'wx');
  } catch (fehler) {
    if (fehler.code === 'EEXIST') throw new Error(`Ausgabedatei existiert bereits: ${ziel}`);
    throw fehler;
  }
  try {
    try {
      fs.writeFileSync(datei, html, 'utf8');
    } finally {
      fs.closeSync(datei);
    }
  } catch (fehler) {
    fs.rmSync(ziel, { force: true });
    throw fehler;
  }
  console.log(ziel);
}

if (require.main === module) {
  try {
    ausgeben(process.argv.slice(2));
  } catch (fehler) {
    console.error('Offline-Export: ' + fehler.message);
    process.exitCode = 1;
  }
}

module.exports = { baueOffline };
