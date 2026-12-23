'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { baueOffline } = require('../../werkstatt/offline.js');

const skript = 'window.buchstaben = String.raw`</ScRiPt> <!-- <script>`;';
const stile = 'p::before { content: "</StYle>" }';
const quellen = 'Jettenburg · A & B <!-- </pre></template> -->';

function probe(t) {
  const wurzel = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-offline-'));
  t.after(() => fs.rmSync(wurzel, { recursive: true, force: true }));
  const dateien = {
    'index.html': '<!doctype html><html><head><link rel="icon" href="data:,">'
      + '<link rel="stylesheet" href="src/spiel.css"><link rel="stylesheet" href="src/auftrag.css"></head>'
      + '<body class="probe"><script>window.folge = ["inline"];</script>'
      + '<script src="vendor/three.min.js"></script><script src="data/dorf.js"></script>'
      + '<link rel="modulepreload" href="src/welt.js"><link rel="modulepreload" href="src/ende.js">'
      + '<script type="module" src="src/ende.js"></script><a href="https://example.com/">Quelle</a></body></html>',
    'src/spiel.css': '@font-face{font-family:Probe;src:url( ../assets/fonts/test%20schrift.woff2 )}',
    'src/auftrag.css': stile,
    'assets/fonts/test schrift.woff2': Buffer.from([0, 1, 2, 255]),
    'assets/fonts/cinzel-OFL.txt': 'Cinzel-Lizenz',
    'assets/fonts/alegreya-OFL.txt': 'Alegreya-Lizenz',
    'assets/textures/wand.webp': Buffer.from([0, 255]),
    'assets/modelle/rock.bin': Buffer.from([1, 2]),
    'assets/audio/Schritt.mp3': Buffer.from([255, 0]),
    'assets/modelle/form.bin': Buffer.from([1, 2]),
    'vendor/three.min.js': 'window.folge.push("three");',
    'vendor/THREE-LICENSE.txt': 'Three-Lizenz',
    'data/dorf.js': skript,
    'data/netze.json': '{"a":1}',
    'src/welt.js': 'const wand = window.bundle["wand.webp"];\nexport {wand};\n',
    'src/ende.js': "import {wand} from './welt.js';\nwindow.folge.push(wand, window.bundle['form.bin']); window.ende = '</body>';\n",
    'Quellen.txt': quellen
  };
  for (const [name, inhalt] of Object.entries(dateien)) {
    const ziel = path.join(wurzel, name);
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    fs.writeFileSync(ziel, inhalt);
  }
  return wurzel;
}

test('bettet Ressourcen und Module ein und erhält Reihenfolge und Lizenztexte', t => {
  const html = baueOffline(probe(t));
  assert.match(html, /url\("data:font\/woff2;base64,AAEC\/w=="\)/);
  assert.match(html, /href="data:,"/);
  assert.match(html, /href="https:\/\/example\.com\/"/);
  assert.doesNotMatch(html, /(?:src|href)="(?:vendor|data|src|assets)\//);
  const css = html.match(/href="data:text\/css;charset=utf-8;base64,([^"]+)"/)[1];
  assert.equal(Buffer.from(css, 'base64').toString('utf8'), stile);

  const sandbox = { window: {} };
  for (const [, base64, inline] of html.matchAll(/<script(?: src="data:text\/javascript;charset=utf-8;base64,([^"]+)")?>([\s\S]*?)<\/script>/g)) {
    vm.runInNewContext(base64 ? Buffer.from(base64, 'base64').toString('utf8') : inline, sandbox);
  }
  assert.deepEqual(Array.from(sandbox.window.folge), ['inline', 'three', 'data:image/webp;base64,AP8=', 'data:application/octet-stream;base64,AQI=']);
  assert.equal(sandbox.window.buchstaben, '</ScRiPt> <!-- <script>');
  assert.equal(sandbox.window.ende, '</body>');
  assert.equal(sandbox.window.bundle['Schritt.mp3'], 'data:audio/mpeg;base64,/wA=');
  assert.equal(sandbox.window.bundle['netze.json'], 'data:application/json;base64,eyJhIjoxfQ==');
  assert.equal(sandbox.window.bundle['rock.bin'], 'data:application/octet-stream;base64,AQI=');
  const hinweise = html.match(/<template id="offline-lizenzen"><pre>([\s\S]*?)<\/pre><\/template>/)[1];
  assert.ok(hinweise.includes('Jettenburg · A &amp; B &lt;!-- &lt;/pre&gt;&lt;/template&gt; --&gt;'));
  for (const name of ['Quellen.txt', 'Three-Lizenz', 'Cinzel-Lizenz', 'Alegreya-Lizenz']) {
    assert.ok(hinweise.includes(name), name);
  }
});

test('meldet fehlende oder außerhalb gelegene Eingaben', t => {
  const wurzel = probe(t);
  const css = path.join(wurzel, 'src/spiel.css');
  fs.writeFileSync(css, '@font-face{font-family:Probe;src:url(../assets/fonts/fehlt.woff2)}');
  assert.throws(() => baueOffline(wurzel), /ENOENT.*fehlt\.woff2/);

  fs.writeFileSync(css, '@font-face{font-family:Probe;src:url(../../fremd.woff2)}');
  assert.throws(() => baueOffline(wurzel), /nicht unterstützte Datei.*fremd\.woff2/);
});

test('CLI arbeitet relativ zum Aufruf und schützt vorhandene Dateien', t => {
  const wurzel = probe(t);
  const werkstatt = path.join(wurzel, 'werkstatt');
  fs.mkdirSync(werkstatt);
  const cli = path.join(werkstatt, 'offline.js');
  fs.copyFileSync(require.resolve('../../werkstatt/offline.js'), cli);
  fs.mkdirSync(path.join(wurzel, 'tools'));
  fs.copyFileSync(require.resolve('../../tools/module.js'), path.join(wurzel, 'tools/module.js'));
  const cwd = path.join(wurzel, 'src');
  const name = 'Offline Probe.html';
  const ziel = path.join(cwd, name);
  const aufrufen = () => spawnSync(process.execPath, [cli, name], { cwd, encoding: 'utf8' });

  fs.rmSync(path.join(wurzel, 'vendor/THREE-LICENSE.txt'));
  const unvollstaendig = aufrufen();
  assert.equal(unvollstaendig.status, 1, unvollstaendig.stderr);
  assert.match(unvollstaendig.stderr, /THREE-LICENSE\.txt/);
  assert.equal(fs.existsSync(ziel), false);

  fs.writeFileSync(path.join(wurzel, 'vendor/THREE-LICENSE.txt'), 'Three-Lizenz');
  const erstellt = aufrufen();
  assert.equal(erstellt.status, 0, erstellt.stderr);
  assert.equal(fs.readFileSync(ziel, 'utf8'), baueOffline(wurzel));

  fs.writeFileSync(ziel, 'Vorhandene Datei');
  const wiederholung = aufrufen();
  assert.equal(wiederholung.status, 1, wiederholung.stderr);
  assert.match(wiederholung.stderr, /existiert bereits/);
  assert.equal(fs.readFileSync(ziel, 'utf8'), 'Vorhandene Datei');
});
