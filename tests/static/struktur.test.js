'use strict';
// Wächter für den Repo-Aufbau. Schlägt fehl, wenn Dateien am falschen Ort landen oder index.html ins Leere zeigt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pruefe } = require('../../tools/importe.js');
const { alsSkript, reihenfolge } = require('../../tools/module.js');

const wurzel = path.resolve(__dirname, '../..');
const lies = datei => fs.readFileSync(path.join(wurzel, datei), 'utf8');
const liste = ordner => fs.readdirSync(path.join(wurzel, ordner));

// Alles, was im Wurzelverzeichnis liegen darf. Neue Einträge nur mit Begründung im PR ergänzen.
const WURZEL_ERLAUBT = new Set([
  '.claude', '.editorconfig', '.git', '.gitattributes', '.github', '.gitignore', '.nojekyll',
  'AGENTS.md', 'CLAUDE.md', 'CNAME', 'KOMMUNIKATION.md', 'Quellen.txt', 'README.md',
  'assets', 'data', 'docs', 'index.html', 'node_modules', 'package-lock.json', 'package.json',
  'src', 'tests', 'tools', 'vendor', 'werkstatt'
]);
// Entsteht lokal beim Testen und steht in .gitignore.
const WURZEL_LOKAL = new Set(['test-bilder']);

test('Wurzelverzeichnis enthält nur vorgesehene Einträge', () => {
  const fremd = liste('.').filter(name => !WURZEL_ERLAUBT.has(name) && !WURZEL_LOKAL.has(name) && !name.endsWith('.log'));
  assert.deepEqual(fremd, [], 'Spieldateien gehören nach src/, data/, assets/ oder vendor/ (siehe docs/ARCHITEKTUR.md)');
});

test('Ordner enthalten nur ihre Dateitypen', () => {
  const regeln = { src: /\.(js|css)$/, data: /\.js(on)?$/, 'assets/textures': /\.webp$/, 'assets/klein': /\.webp$|^stand\.json$/, 'assets/ktx': /\.ktx2$|^stand\.json$/, 'vendor/basis': /\.(js|wasm|txt)$/, 'assets/modelle': /\.bin$/, 'assets/audio': /\.mp3$/, 'assets/fonts': /\.(woff2|txt)$/, 'assets/vorschau': /\.jpg$/, vendor: /\.(js|txt)$|^basis$/ };
  for (const [ordner, muster] of Object.entries(regeln)) {
    const fremd = liste(ordner).filter(name => !muster.test(name));
    assert.deepEqual(fremd, [], ordner + ' enthält unerwartete Dateien');
  }
});

test('index.html lädt nur vorhandene Dateien in tragfähiger Reihenfolge', () => {
  const html = lies('index.html');
  // In einer gemeinsamen Zeile gerät jeder PR mit neuem Skript in Konflikt mit jedem anderen.
  assert.ok(html.split('\n').every(zeile => zeile.split('<script src=').length <= 2), 'index.html: je Skript eine eigene Zeile');
  const klassisch = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), module = reihenfolge(wurzel, 'src/spiel.js');
  const skripte = [...klassisch, ...module];
  assert.deepEqual([...html.matchAll(/<script type="module" src="([^"]+)"/g)].map(m => m[1]), ['src/spiel.js'], 'spiel.js ist der einzige Einstieg');
  assert.deepEqual([...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m => m[1]), module, 'index.html: node tools/importe.js --nachziehen schreibt die Zeilen modulepreload neu');
  const stile = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]);
  assert.ok(skripte.length >= 20, 'Skriptliste gefunden');
  for (const datei of [...skripte, ...stile]) assert.ok(fs.existsSync(path.join(wurzel, datei)), datei + ' fehlt');
  assert.equal(new Set(skripte).size, skripte.length, 'kein Skript doppelt eingebunden');
  const platz = name => skripte.indexOf(name);
  assert.equal(platz('vendor/three.min.js'), 0, 'three.js zuerst');
  assert.equal(platz('src/spiel.js'), skripte.length - 1, 'spiel.js startet die Schleife und steht zuletzt');
  for (const daten of ['data/dorf.js', 'data/kataster.js']) assert.ok(platz(daten) < platz('src/welt.js'), daten + ' vor welt.js');
  assert.ok(platz('src/lichtstimmung.js') < platz('src/welt.js'), 'lichtstimmung.js vor welt.js');
  assert.ok(platz('src/welt.js') < platz('src/details.js'), 'welt.js vor den übrigen Modulen');
  assert.ok(platz('src/kollision.js') >= 0 && platz('src/kollision.js') < platz('src/siedlung.js'), 'kollision.js vor siedlung.js');
  assert.ok(platz('src/rauch.js') >= 0 && platz('src/rauch.js') < platz('src/details.js'), 'rauch.js vor details.js');
  assert.ok(platz('src/reihen.js') >= 0 && platz('src/reihen.js') < platz('src/leben.js'), 'reihen.js ergänzt D.lines, bevor leben.js daraus die Gesten rechnet');
  assert.ok(platz('data/werkstuecke.js') >= 0 && platz('data/werkstuecke.js') < platz('src/details.js'), 'werkstuecke.js vor details.js');
  // Jede Datei aus src/ und data/ muss eingebunden sein, sonst ist sie toter Code oder wurde vergessen.
  for (const ordner of ['src', 'data']) for (const name of liste(ordner).filter(n => n.endsWith('.js')))
    assert.ok(skripte.includes(ordner + '/' + name), ordner + '/' + name + ' ist nicht eingebunden (data/ in index.html, src/ über import)');
});

test('Fassaden-Bausteine stehen vor ihren Nutzern und enden mit einem Zeilenumbruch', () => {
  const skripte = reihenfolge(wurzel, 'src/spiel.js');
  const platz = name => skripte.indexOf(name);
  assert.ok(platz('src/fassade.js') >= 0, 'fassade.js ist eingebunden');
  for (const nutzer of ['src/ort.js', 'src/siedlung.js']) assert.ok(platz('src/fassade.js') < platz(nutzer), 'fassade.js vor ' + nutzer);
  // Ohne Umbruch klebt die nächste #define-Zeile an der letzten Klammer, und der Shader übersetzt nicht.
  for (const small of [false, true]) {
    const bausteine = vm.runInNewContext(alsSkript(lies('src/fassade.js')) + '\n;({ FASSADE, BLEIGLAS })', { small });
    for (const [name, glsl] of Object.entries(bausteine)) assert.ok(glsl.endsWith('\n'), name + ' endet ohne Zeilenumbruch');
    // Aus Ableitungen der Weltkoordinaten bestimmt, zerfallen die Laufspuren an Häusern weit weg vom Ursprung in Rauschen.
    assert.doesNotMatch(bausteine.FASSADE.replace(/\/\/.*/g, ''), /dFd[xy]/, 'verwittert() bekommt die Wandnormale aus der Geometrie');
  }
});

test('Fensterbau: Baustein vor den Nutzern, alte Zufallsfolge, Karte der Kastenblumen', () => {
  const skripte = reihenfolge(wurzel, 'src/spiel.js'), platz = name => skripte.indexOf(name);
  assert.ok(platz('src/fassade.js') < platz('src/fenster.js') && platz('src/fenster.js') < platz('src/ort.js'), 'fassade.js, fenster.js, ort.js in dieser Folge');
  const { zaehle, folge } = vm.runInNewContext(`let seed=1,n=0;const rand=()=>{n++;return .5},range=(a,b)=>a+(b-a)*rand(),T={},V=()=>({applyMatrix4:()=>({x:1,z:2})}),frame=0;
    const here=(x,y,z,a,fn)=>fn(),plank=()=>{},bluete=()=>{},fenster=()=>{},sohlspur=()=>{};
    ${/^function pane\([\s\S]*?^}/m.exec(lies('src/ort.js'))[0]}
    ${/^function windowGarden\([\s\S]*?^}/m.exec(lies('src/ort.js'))[0]}
    ;({zaehle:f=>{n=0;f();return n},folge:{klein:()=>pane(0,0,.5,.5),hoch:()=>pane(0,0,1,3.451,0,2,0,3),kasten:()=>windowGarden(0,0)}})`, {});
  // So viele Zufallszahlen zog der frühere Bau aus einzelnen Scheiben und Blüten. Andere Zahlen verschieben Häuser und Farben.
  assert.equal(zaehle(folge.klein), 12);
  assert.equal(zaehle(folge.hoch), 72);
  assert.equal(zaehle(folge.kasten), 103);
  assert.ok(fs.statSync(path.join(wurzel, 'assets/textures/kastenblumen.webp')).size < 80000);
});

test('Laufspuren an Rathaus und Dorfstraße 2, 4, 6 liegen auf dem Putz, nicht dahinter oder davor', () => {
  const ort = lies('src/ort.js'), teil = name => new RegExp('^function ' + name + '\\([\\s\\S]*?^}', 'm').exec(ort)[0];
  const { putz, spuren } = vm.runInNewContext(`
    const {sin,cos,PI:pi}=Math,front=pi/2,putz=[],spuren=[],frame=0,rand=()=>.5;
    const [lime,quarry,oak,terra,plane,ashlar,whitewash,signRathaus,wheat,metal,iron]='lime quarry oak terra plane ashlar whitewash schild aehre metall eisen'.split(' ');
    let ort={x:0,y:0,z:0,a:0};
    const welt=(x,y,z)=>({x:ort.x+x*cos(ort.a)+z*sin(ort.a),y:ort.y+y,z:ort.z-x*sin(ort.a)+z*cos(ort.a),a:ort.a});
    const here=(x,y,z,a,fn)=>{const alt=ort;ort={...welt(x,y,z),a:alt.a+a};fn();ort=alt},place=(i,a,w,d,fn)=>here(i*100,0,0,0,fn),facade=(x,z,a,fn)=>here(x,0,z,a,fn);
    const box=(stoff,farbe,x,y,z,w,h,d)=>{if(stoff===lime)putz.push({...welt(x,y,z),w,h,d})};
    // sohlspur() selbst setzt noch 4 mm davor.
    const sohlspur=(x,y,w,h,ebene)=>spuren.push({...welt(x,y-h/2-.12,ebene),oben:ort.y});
    const mossRoof=0,clay=0,oxblood=0,boards=0,rubble=0,grey=0,slate=0,walnut=0,bottle=0;
    const fenster=()=>{},draw=fenster,block=fenster,crossGable=fenster,cutStone=fenster,joists=fenster,sign=fenster,simpleDoor=fenster,stoop=fenster,hip=fenster,arch=fenster,framework=fenster,rail=fenster,brace=fenster,stud=fenster,plank=fenster,windowGarden=fenster,frameAt=fenster,ritzTafel={multiplyMatrices(){}};
    // Giebel laufen nach oben spitz zu.
    const eave=(w,d,y,h)=>putz.push({...welt(0,y+h/2,0),w,h,d,giebel:true});
    ${teil('pane')}
    ${teil('dormer')}
    ${['rathaus', 'numberTwo', 'numberFour', 'numberSix'].map(teil).join('\n')}
    rathaus();numberTwo();numberFour();numberSix();({putz,spuren})`, {});
  assert.ok(spuren.length > 80, 'alle Fenster der vier Häuser sind erfasst: ' + spuren.length);
  for (const s of spuren) {
    // Abstand der Spur vor der vordersten Putzfläche an dieser Stelle, gemessen in Blickrichtung des Fensters.
    let vorn = -Infinity;
    for (const p of putz) {
      const dx = s.x - p.x, dz = s.z - p.z, c = Math.cos(p.a), n = Math.sin(p.a), lx = dx * c - dz * n, lz = dx * n + dz * c;
      const w = s.a - p.a, quer = Math.abs(Math.sin(w)) > .5, tief = quer ? lx * Math.sin(w) : lz * Math.cos(w), seite = quer ? lz : lx;
      if (p.giebel && Math.abs(lx) > p.w / 2 * (.5 - (s.y - p.y) / p.h)) continue;
      if (Math.abs(s.y - p.y) < p.h / 2 && Math.abs(seite) < (quer ? p.d : p.w) / 2 && Math.abs(tief) < (quer ? p.w : p.d) / 2 + .2) vorn = Math.max(vorn, (quer ? p.w : p.d) / 2 - tief);
    }
    assert.ok(Math.abs(vorn) < .001, `Fenster in ${s.oben.toFixed(2)} m Höhe: Spur liegt ${(-vorn * 1000).toFixed(1)} mm vor dem Putz`);
  }
  assert.match(lies('src/fenster.js'), /polygonOffsetFactor:0,/, 'ein Versatz nach Blickwinkel lässt die Spur aus der Ferne durch Balken scheinen');
});

test('Jede Datendatei hat einen dokumentierten Erzeuger in der Werkstatt', () => {
  const zeilen = lies('werkstatt/README.md').split('\n');
  for (const datei of liste('data').filter(name => /\.js(on)?$/.test(name))) {
    const zeile = zeilen.find(z => z.startsWith('| `data/' + datei + '` |'));
    assert.ok(zeile, 'Bauanleitung fehlt für ' + datei);
    const skript = /python (werkstatt\/[\w/]+\.py) /.exec(zeile)?.[1];
    assert.ok(skript && fs.existsSync(path.join(wurzel, skript)), 'Erzeuger fehlt für ' + datei);
  }
});

test('alle Skripte sind syntaktisch gültig', () => {
  for (const ordner of ['src', 'data', 'tools', 'werkstatt', 'tests/static', 'tests/unit', 'tests/e2e', 'tests/e2e/fassung', 'tests/e2e/laden']) {
    if (!fs.existsSync(path.join(wurzel, ordner))) continue;
    for (const name of liste(ordner).filter(n => n.endsWith('.js'))) {
      const code = alsSkript(lies(ordner + '/' + name).replace(/^#!.*/, ''));
      assert.doesNotThrow(() => new vm.Script(code, { filename: ordner + '/' + name }), ordner + '/' + name);
    }
  }
});

// In der Einzeldatei-Fassung (werkstatt/offline.js) teilen sich alle Module einen Gültigkeitsbereich. Zwei gleichnamige Funktionen überschrieben sich dort ohne Meldung.
// JavaScript legt die Namen der obersten Ebene an, bevor die erste Anweisung läuft. Das throw davor verhindert, dass ein Modul etwas tut.
function globaleFunktionen(code, datei) {
  const welt = vm.createContext({});
  try { new vm.Script('throw 0;' + code, { filename: datei }).runInContext(welt); } catch (fehler) { if (fehler !== 0) throw fehler; }
  return Object.getOwnPropertyNames(welt);
}
function doppelteNamen(dateien) {
  const woher = new Map(), doppelt = [];
  for (const [datei, code] of dateien) for (const name of globaleFunktionen(code, datei)) {
    // Innerhalb einer Datei gewinnt die letzte Funktion. Funktionen der obersten Ebene beginnen am Zeilenanfang.
    if (code.match(new RegExp('^(async )?function\\*? *' + name + '\\b', 'gm'))?.length > 1) doppelt.push(name + ': zweimal in ' + datei);
    if (woher.has(name)) doppelt.push(name + ': ' + woher.get(name) + ' und ' + datei);
    else woher.set(name, datei);
  }
  return doppelt;
}
test('kein Modul überschreibt eine Funktion eines anderen', () => {
  assert.deepEqual(doppelteNamen([['a.js', 'function eins(){} const x=1;'], ['b.js', 'const y=2; function eins(){}']]), ['eins: a.js und b.js'], 'die Prüfung erkennt Doppelte');
  assert.deepEqual(doppelteNamen([['a.js', 'function eins(){}\nfunction einsZwei(){}\nfunction eins(){}']]), ['eins: zweimal in a.js'], 'die Prüfung erkennt Doppelte in einer Datei');
  const module = liste('src').filter(n => n.endsWith('.js')).map(n => ['src/' + n, alsSkript(lies('src/' + n))]);
  assert.ok(globaleFunktionen(alsSkript(lies('src/details.js')), 'src/details.js').includes('werkstueck'), 'die Prüfung liest echte Module');
  // Das kleine Skript in index.html läuft vor allen Modulen im selben Bereich.
  const inline = [...lies('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ['index.html', m[1]]);
  assert.deepEqual(doppelteNamen([...inline, ...module]), []);
});

// Einen fehlenden Import meldet der Browser erst, wenn die Zeile läuft, die ihn braucht. Beheben: node tools/importe.js --nachziehen
test('Jedes Modul importiert, was es benutzt, und exportiert, was andere brauchen', () => {
  assert.deepEqual(pruefe(wurzel).funde, []);
  // tools/module.js liest Importe und Exporte an ihrer Schreibweise.
  for (const datei of reihenfolge(wurzel, 'src/spiel.js')) assert.doesNotMatch(alsSkript(lies(datei)), /^\s*(import|export)\b/m, datei + ": nur import {a,b} from './x.js'; und export {a,b}; je in einer Zeile");
});

test('handgeschriebene Module laufen im Strict Mode', () => {
  for (const name of liste('src').filter(n => n.endsWith('.js')))
    assert.match(lies('src/' + name), /^'use strict';/, 'src/' + name + ' beginnt mit \'use strict\'');
});

test('Schriften aus dem Stylesheet sind vorhanden', () => {
  const css = lies('src/spiel.css');
  const quellen = [...css.matchAll(/url\(([^)]+)\)/g)].map(m => m[1].replace(/["']/g, '')).filter(u => !u.startsWith('data:'));
  assert.ok(quellen.length >= 2);
  for (const quelle of quellen) assert.ok(fs.existsSync(path.join(wurzel, 'src', quelle)), quelle + ' fehlt');
});

test('Auslieferung bleibt im Größenbudget', () => {
  // Dezember 2026: 40 MB, mit Platz für neue Modelle, Karten, Stimmen und Musik. Was Spieler vor dem Start laden, begrenzt tests/e2e/ladebudget.test.js. Anheben nur mit Begründung im PR.
  const MB = 1024 * 1024, groesse = ordner => liste(ordner).reduce((summe, name) => {
    const voll = path.join(wurzel, ordner, name), stat = fs.statSync(voll);
    return summe + (stat.isDirectory() ? groesse(ordner + '/' + name) : stat.size);
  }, 0);
  const gesamt = ['src', 'data', 'assets', 'vendor'].reduce((s, o) => s + groesse(o), 0) + fs.statSync(path.join(wurzel, 'index.html')).size;
  assert.ok(gesamt < 150 * MB, 'Auslieferung ' + (gesamt / MB).toFixed(1) + ' MB überschreitet 150 MB');
  // 0,8 MB seit Dezember 2026 (Entscheidung des Eigentümers, PR #378): Quests, Tasche und Spielgefühl sind handgeschriebener Code. Erzeugte Daten verrät die Grenze je Datei.
  assert.ok(groesse('src') < 0.8 * MB, 'src/ ist unerwartet groß. Erzeugte Daten gehören nach data/');
  assert.deepEqual(liste('src').filter(name => fs.statSync(path.join(wurzel, 'src', name)).size > 100 * 1024), [], 'Dateien über 100 KB in src/. Erzeugte Daten gehören nach data/');
});

test('Link-Vorschau ist vollständig', () => {
  const html = lies('index.html');
  for (const angabe of ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card', 'name="description"'])
    assert.ok(html.includes(angabe), 'index.html enthält ' + angabe + ' nicht');
  const meta = name => (html.match(new RegExp('<meta property="' + name + '" content="([^"]+)"')) || [])[1];
  const domain = lies('CNAME').trim(), praefix = 'https://' + domain + '/';
  const bild = meta('og:image');
  assert.ok(bild && bild.startsWith(praefix), 'og:image ist eine absolute Adresse auf ' + domain);
  const datei = path.join(wurzel, bild.slice(praefix.length));
  assert.ok(fs.existsSync(datei), 'Vorschaubild ' + bild + ' fehlt im Repo');
  assert.ok(fs.statSync(datei).isFile(), 'Vorschaubild ' + bild + ' ist keine Datei');
  assert.ok(fs.statSync(datei).size < 250 * 1024, 'Vorschaubild ist größer als 250 KB');
  assert.equal(meta('og:url'), praefix, 'og:url passt nicht zu CNAME');
});

// Liefert den Text der einzigen Angabe mit diesem Schlüssel. Verglichen wird das ganze Meta-Element, damit og:description keine fehlende description verdeckt.
function einzigeAngabe(html, attribut, schluessel) {
  const wert = (element, name) => new RegExp('\\s' + name + '="([^"]*)"').exec(element)?.[1];
  const treffer = [...html.matchAll(/<meta\s(?:"[^"]*"|[^">])*>/g)].map(m => m[0]).filter(element => wert(element, attribut) === schluessel);
  assert.equal(treffer.length, 1, attribut + '="' + schluessel + '" steht ' + treffer.length + '-mal im Kopf, erwartet ist genau eine Angabe');
  const text = (wert(treffer[0], 'content') || '').trim();
  assert.ok(text, attribut + '="' + schluessel + '" ist leer');
  return text;
}

test('Beschreibungen sind eindeutig und erzählen den Botengang', () => {
  const html = lies('index.html');
  const beschreibung = einzigeAngabe(html, 'name', 'description'), vorschau = einzigeAngabe(html, 'property', 'og:description');
  assert.equal(vorschau, beschreibung, 'description und og:description weichen voneinander ab');
  for (const wort of ['Agnes', 'Konrad', 'Kirche']) assert.ok(beschreibung.includes(wort), 'Die Beschreibung nennt ' + wort + ' nicht');
  assert.doesNotMatch(beschreibung, /\bbacken\b/i, 'Die Beschreibung verspricht eine Backhandlung, die es im Spiel nicht gibt');

  // Gegenprobe: Fehlende, doppelte und leere Angaben fallen auf, auch wenn der jeweils andere Schlüssel stimmt.
  const standard = '<meta name="description" content="Brot">', og = '<meta property="og:description" content="Brot">';
  for (const [attribut, schluessel, gut, anderer] of [['name', 'description', standard, og], ['property', 'og:description', og, standard]]) {
    assert.equal(einzigeAngabe(anderer + gut, attribut, schluessel), 'Brot');
    assert.throws(() => einzigeAngabe(anderer, attribut, schluessel), /steht 0-mal/, schluessel + ' fehlt');
    assert.throws(() => einzigeAngabe(anderer + gut + gut, attribut, schluessel), /steht 2-mal/, schluessel + ' doppelt');
    for (const leer of ['content=""', 'content=" "', ''])
      assert.throws(() => einzigeAngabe(anderer + gut.replace('content="Brot"', leer), attribut, schluessel), /ist leer/, schluessel + ' leer');
  }
});

test('Pflichtdokumente für die Zusammenarbeit sind vorhanden', () => {
  for (const datei of ['AGENTS.md', 'CLAUDE.md', 'README.md', 'KOMMUNIKATION.md', 'docs/ZIELE.md', 'docs/ZUSAMMENARBEIT.md', 'docs/ARCHITEKTUR.md', 'docs/TESTEN.md', 'docs/EINRICHTUNG.md'])
    assert.ok(fs.existsSync(path.join(wurzel, datei)), datei + ' fehlt');
  assert.match(lies('CLAUDE.md'), /@AGENTS\.md/, 'CLAUDE.md bindet AGENTS.md ein');
  // Beide Dateien liest jede Sitzung vor dem ersten Schritt. Was nur eine Rolle braucht, gehört nach docs/rollen/, `lauf start` gibt es aus.
  const grundlast = Buffer.byteLength(lies('CLAUDE.md') + lies('AGENTS.md'));
  assert.ok(grundlast <= 10500, 'CLAUDE.md und AGENTS.md sind zusammen ' + grundlast + ' Bytes groß, erlaubt sind 10500');
  for (const rolle of ['leitung', 'umsetzung']) {
    assert.ok(lies('CLAUDE.md').includes('docs/rollen/' + rolle + '.md'), 'CLAUDE.md nennt die Anleitung der Rolle ' + rolle + ' nicht');
    assert.ok(Buffer.byteLength(lies('docs/rollen/' + rolle + '.md')) <= 4500, 'docs/rollen/' + rolle + '.md: höchstens 4500 Bytes, jeder Lauf liest sie');
  }
});

test('CI, Werkzeug und Claude-Konfiguration passen zusammen', () => {
  const konfig = JSON.parse(lies('tools/agent.config.json')), ci = lies('.github/workflows/ci.yml');
  // Jede Prüfung des CI sperrt den Merge, bis auf die genannte Ausnahme. Fehlte ein Browser-Teil in ciPruefungen, ließe sich ein PR mit rotem Teil mergen.
  const nurHinweis = ['Tests (Windows)', 'Tests (Windows, Node 24)'], teile = /^ {8}teil: \[([\d, ]+)\]$/m.exec(ci)?.[1].split(',').map(Number) || [];
  const nenner = Number(/^ {4}name: Browser-Tests \(\$\{\{ matrix\.teil \}\}\/(\d+)\)$/m.exec(ci)?.[1]);
  assert.ok(teile.length > 1, 'ci.yml: Matrix der Browser-Tests (teil: [ … ]) nicht gefunden');
  assert.deepEqual(teile, Array.from({ length: nenner }, (_, i) => i + 1), 'ci.yml: Die Matrix läuft lückenlos von 1 bis zum Nenner im Jobnamen, sonst entfallen Tests');
  const pruefungen = [...ci.matchAll(/^ {4}name: (.+)$/gm)].flatMap(([, name]) => name.includes('${{ matrix.teil }}') ? teile.map(teil => name.replace('${{ matrix.teil }}', teil)) : [name]);
  assert.deepEqual(pruefungen.filter(name => !nurHinweis.includes(name)).sort(), [...konfig.ciPruefungen].sort(), 'Jobs in ci.yml und ciPruefungen in tools/agent.config.json weichen voneinander ab');
  assert.deepEqual([...ci.matchAll(/^ +run: (.*(?:test:e2e|tests\/e2e|e2e-teil).*)$/gm)].map(m => m[1]), ['node tools/e2e-teil.js ${{ matrix.teil }}/' + nenner], 'ci.yml: Aufruf der Browser-Tests');
  assert.doesNotMatch(ci, /^ +needs:/m, 'ci.yml: Mit needs legt GitHub Prüfungen erst später an, das Werkzeug meldet bis dahin „keine“ statt „laeuft“');
  assert.doesNotMatch(ci, /^[ -]+continue-on-error:/m, 'ci.yml: continue-on-error kann rote Tests verdecken');
  assert.match(ci, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/, 'auf main darf kein Lauf abgebrochen werden, sonst bleibt ein roter Stand unbemerkt');
  assert.match(ci, /^  group: ci-\$\{\{ github\.event\.pull_request\.number \|\| github\.ref \}\}$/m, 'auf main wartet höchstens ein Lauf, sonst stauen sich die Prüfungen nach jeder Merge-Welle');
  assert.match(ci, /github\.event_name \}\}" != "pull_request"/, 'auf main laufen die Browser-Tests immer');
  assert.ok(lies('docs/ENTSCHEIDUNGEN.md').includes('\n' + konfig.entscheidungsMarke + '\n'), 'docs/ENTSCHEIDUNGEN.md: Marke für neue Einträge fehlt (entscheidungsMarke)');
  for (const pfad of konfig.risikoPfade) assert.ok(fs.existsSync(path.join(wurzel, pfad)), 'risikoPfade nennt ' + pfad + ', das es nicht gibt');
  assert.doesNotMatch(lies('.github/pull_request_template.md'), /^[—–-]+\s*🤖/m, 'die PR-Vorlage darf keine Signatur enthalten, sonst gilt jeder PR als KI-Text');
  const einstellungen = JSON.parse(lies('.claude/settings.json'));
  assert.equal(einstellungen.env.JETTENBURG_KI, 'claude');
  assert.ok(JSON.stringify(einstellungen.hooks.PostToolUse).includes('lauf puls --auto'), 'Der Puls-Hook fehlt');
  for (const datei of liste('.claude/agents')) {
    const kopf = /^---\n([\s\S]*?)\n---/.exec(lies('.claude/agents/' + datei))?.[1] || '', name = datei.replace(/\.md$/, '');
    assert.match(kopf, new RegExp('^name: ' + name + '$', 'm'), datei + ': name passt nicht zum Dateinamen');
    for (const feld of ['description', 'model', 'effort']) assert.match(kopf, new RegExp('^' + feld + ': \\S', 'm'), datei + ': ' + feld + ' fehlt');
    assert.ok(lies('CLAUDE.md').includes('`' + name + '`'), 'CLAUDE.md nennt den Subagenten ' + name + ' nicht');
    // Wer eine Shell hat, teilt sich den Arbeitsbaum mit dem Orchestrator und darf ihn nicht umstellen.
    if (/^tools:.*\bBash\b/m.test(kopf)) assert.match(lies('.claude/agents/' + datei), /Kein `git checkout`, `git switch`, `git reset`/, datei + ': Regel zum gemeinsamen Arbeitsbaum fehlt');
  }
});

test('Prüfung ohne Wartezeit, ChatGPT gestaltet (E-014, E-016, E-017): Stellgrößen, Tabellen und Regeltexte stimmen überein', () => {
  const { pruefer, logbuchIssue, vorratJeKi, nurZugewiesen, kis, ...rest } = JSON.parse(lies('tools/agent.config.json'));
  assert.equal(pruefer, 'claude');
  assert.ok(Number.isInteger(logbuchIssue) && logbuchIssue > 0);
  for (const alt of ['reviewWartezeitStunden', 'eigenpruefung', 'abwesenheit']) assert.equal(rest[alt], undefined, 'Wartezeit und Abwesenheit gibt es nicht mehr: ' + alt);
  assert.deepEqual(Object.keys(vorratJeKi), Object.keys(kis), 'vorratJeKi nennt jede KI');
  assert.deepEqual(vorratJeKi, { claude: 3, chatgpt: 0 });
  assert.deepEqual(nurZugewiesen, ['chatgpt']);
  // Die Stellgrößen stehen nur an einer Stelle erklärt.
  const wert = name => new RegExp('^\\| `' + name + '` \\| ([^|]+?) \\|', 'm').exec(lies('docs/EINRICHTUNG.md'))?.[1];
  assert.equal(wert('pruefer'), kis[pruefer].name);
  assert.equal(wert('logbuchIssue'), String(logbuchIssue));
  assert.equal(wert('betrieb.reviewStunden'), String(rest.betrieb.reviewStunden));
  assert.equal(wert('vorratJeKi'), 'Claude 3, ChatGPT 0');
  assert.equal(wert('nurZugewiesen'), 'ChatGPT');
  for (const datei of ['AGENTS.md', 'docs/rollen/leitung.md', 'docs/ZUSAMMENARBEIT.md', 'docs/EINRICHTUNG.md']) {
    for (const regel of [/E-016/, /E-017/, /--freigabe|Freigabe/]) assert.match(lies(datei), regel, datei + ' nennt ' + regel + ' nicht');
  }
  for (const datei of ['AGENTS.md', 'CLAUDE.md', 'docs/rollen/leitung.md', 'docs/rollen/umsetzung.md', 'docs/ZUSAMMENARBEIT.md', 'docs/EINRICHTUNG.md', '.claude/skills/lauf/SKILL.md']) {
    assert.doesNotMatch(lies(datei), /--selbst|--notfall|E-012|Selbst-Merge|Nachprüfung:/, datei + ' beschreibt noch die alten Merge-Regeln');
    assert.doesNotMatch(lies(datei), /Review macht ChatGPT|ChatGPT prüft nach|falls ChatGPT nicht prüft/, datei + ' erwartet noch ein Review oder eine Nachprüfung von ChatGPT');
  }
  // ChatGPT schreibt Vorschläge und bekommt keine Pakete (E-017).
  assert.match(lies('docs/PAKETVORLAGE.md'), /^## Vorschlag von ChatGPT\n[\s\S]*?E-017[\s\S]*?mindestens drei unterschiedliche Lösungsansätze/m, 'docs/PAKETVORLAGE.md');
  for (const datei of ['AGENTS.md', 'README.md', 'docs/rollen/leitung.md', 'docs/ZUSAMMENARBEIT.md', 'docs/EINRICHTUNG.md', 'docs/PAKETVORLAGE.md']) assert.match(lies(datei), /E-017/, datei);
  for (const datei of ['AGENTS.md', 'CLAUDE.md', 'README.md', 'docs/rollen/leitung.md', 'docs/rollen/umsetzung.md', 'docs/ZUSAMMENARBEIT.md', 'docs/EINRICHTUNG.md', 'docs/PAKETVORLAGE.md', '.claude/skills/lauf/SKILL.md']) {
    assert.doesNotMatch(lies(datei), /Erfinder|E-015|spielbare[rn]? Prototyp/, datei + ' beschreibt noch die alte Rolle von ChatGPT');
  }
  for (const datei of ['AGENTS.md', 'CLAUDE.md', 'docs/ZUSAMMENARBEIT.md', 'docs/EINRICHTUNG.md', 'docs/rollen/leitung.md', 'docs/rollen/umsetzung.md', '.claude/skills/lauf/SKILL.md', '.claude/skills/spieltest/SKILL.md'])
    assert.doesNotMatch(lies(datei), /--fuer chatgpt|Gestaltung und Inhalt gehen an/, datei + ' weist ChatGPT gewöhnliche Pakete zu');
  for (const datei of ['docs/ZIELE.md', '.github/pull_request_template.md'])
    assert.doesNotMatch(lies(datei), /Die andere KI prüft|solange von der anderen KI|die andere KI besonders/, datei + ' erwartet noch ein Review der anderen KI');
  // Der alte Name des Labels steht nur noch dort, wo der Übergang erklärt wird.
  for (const datei of ['AGENTS.md', 'CLAUDE.md', 'README.md', ...liste('docs').filter(n => n.endsWith('.md') && n !== 'ENTSCHEIDUNGEN.md').map(n => 'docs/' + n), '.claude/skills/lauf/SKILL.md'])
    for (const zeile of lies(datei).split('\n').filter(z => z.includes('review:chatgpt'))) assert.match(zeile, /Übergang/, datei + ': ' + zeile.slice(0, 120));
});

test('Doku nennt die Stellgrößen für mehrere Umsetzer', () => {
  const { parallel } = JSON.parse(lies('tools/agent.config.json')), regeln = lies('docs/ZUSAMMENARBEIT.md'), einrichtung = lies('docs/EINRICHTUNG.md');
  for (const name of ['umsetzer', 'pruefer', 'antwortMinuten']) assert.match(einrichtung, new RegExp('^\\| `parallel\\.' + name + '` \\| ' + parallel[name] + ' \\|', 'm'), name);
  assert.ok(regeln.includes('Höchstens ' + parallel.umsetzer + ' bauen gleichzeitig'), 'docs/ZUSAMMENARBEIT.md: Obergrenze');
  assert.ok(regeln.includes('Höchstens ' + parallel.pruefer + ' Prüfer arbeiten gleichzeitig'), 'docs/ZUSAMMENARBEIT.md: Prüfer');
  assert.ok(regeln.includes(parallel.antwortMinuten + ' Minuten lang Änderungswünsche'), 'docs/ZUSAMMENARBEIT.md: Frist');
  assert.ok(lies('README.md').includes('bis zu ' + parallel.umsetzer + ' gleichzeitig'), 'README.md');
});

test('Nach einem Pull Request stößt die Umsetzung zuerst die Leitung an, Berichte brauchen keinen PR', () => {
  for (const datei of ['docs/rollen/umsetzung.md']) assert.match(lies(datei), /erst „Jettenburg · Claude-Leitung“[^\n]*dann „Jettenburg · Claude-Umsetzung“/, datei);
  const { logbuchIssue } = JSON.parse(lies('tools/agent.config.json'));
  for (const datei of ['docs/ZUSAMMENARBEIT.md', 'README.md', 'KOMMUNIKATION.md']) assert.ok(lies(datei).includes('/issues/' + logbuchIssue), datei + ' verweist nicht auf das Logbuch-Issue');
});

test('Paketvorlage und Regeln nennen die Abschnitte des Paket-Standards', () => {
  const { paketStandard } = JSON.parse(lies('tools/agent.config.json'));
  const vorlage = /```markdown\n([\s\S]*?)\n```/.exec(lies('docs/PAKETVORLAGE.md'))?.[1] || '';
  assert.deepEqual([...vorlage.matchAll(/^## (.+)$/gm)].map(m => m[1].trim()), ['Einstufung', ...paketStandard.abschnitte], 'docs/PAKETVORLAGE.md: Überschriften der Vorlage weichen von paketStandard.abschnitte ab');
  const abnahme = vorlage.split(/^## /m).find(teil => teil.startsWith('Abnahme\n')) || '';
  assert.ok((abnahme.match(/^\s*[-*] \[[ xX]\] /gm) || []).length >= paketStandard.abnahmePunkte, 'die Abnahme der Vorlage hat weniger als ' + paketStandard.abnahmePunkte + ' Punkte');
  const regeln = lies('docs/ZUSAMMENARBEIT.md');
  for (const name of paketStandard.abschnitte) assert.ok(regeln.includes(name), 'docs/ZUSAMMENARBEIT.md nennt den Abschnitt ' + name + ' nicht');
  for (const name of paketStandard.umsetzer) assert.ok(vorlage.includes(name), 'die Vorlage nennt den Umsetzer ' + name + ' nicht');
});

test('Der AAA-Maßstab, die Einstufung und die Prüfung nach Risiko sind im Repo verankert', () => {
  const L = require('../../tools/agent-logik.js'), konfig = JSON.parse(lies('tools/agent.config.json')), { bereiche, umfang, sammelFehler, punkteJeArt, modelle, risiken } = konfig.einstufung;
  // Acht Bereiche, je drei Stufen und ein Beleg. Der Stand kennt dieselben Bereiche.
  const zeilen = [...lies('docs/AAA.md').matchAll(/^\| \*\*(.+?)\*\* \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
  assert.deepEqual(zeilen.map(m => m[1]), bereiche, 'docs/AAA.md: Bereiche');
  assert.ok(zeilen.every(m => m.slice(2, 6).every(z => z.trim().length > 10)), 'docs/AAA.md: Jede Stufe und jeder Beleg ist beschrieben');
  assert.deepEqual([...lies('docs/STAND.md').matchAll(/^\| (\S+) \| [0-3] \| \S/gm)].map(m => m[1]), bereiche, 'docs/STAND.md: Bereiche und Stufen');
  // Das Mindestmaß steht überall gleich.
  const vorlage = lies('docs/PAKETVORLAGE.md'), einrichtung = lies('docs/EINRICHTUNG.md');
  for (const [name, min] of Object.entries(umfang)) {
    assert.match(einrichtung, new RegExp('^\\| `einstufung\\.umfang` \\|[^|]*\\b' + min + ' ' + name, 'm'), 'docs/EINRICHTUNG.md: ' + name);
    for (const datei of ['docs/PAKETVORLAGE.md', 'docs/ZUSAMMENARBEIT.md']) assert.match(lies(datei), new RegExp('\\b(?:' + min + (min === 1 ? '|einen|ein' : '') + ') (?:ganze[rsn]? )?' + name), datei + ': ' + min + ' ' + name);
  }
  assert.match(vorlage, new RegExp('^\\| `sammel` \\|.*„' + sammelFehler + ' Fehler“', 'm'));
  for (const [art, punkte] of Object.entries(punkteJeArt)) assert.match(vorlage, new RegExp('^\\| `' + art + '` \\|.*\\b' + punkte + '(?: Punkte)? \\|$', 'm'), art);
  for (const name of [...modelle, ...risiken]) assert.ok(vorlage.includes('`' + name + '`'), 'docs/PAKETVORLAGE.md: ' + name);
  assert.match(einrichtung, new RegExp('^\\| `parallel\\.entwurfStunden` \\| ' + konfig.parallel.entwurfStunden + ' \\|', 'm'));
  assert.ok(lies('docs/ZUSAMMENARBEIT.md').includes('noch ' + konfig.parallel.entwurfStunden + ' Stunden nach dem letzten Puls'));
  // Das Beispiel der Vorlage erfüllt die eigene Regel.
  const beispiel = L.einstufung(/```markdown\n([\s\S]*?)\n```/.exec(vorlage)[1], konfig);
  assert.deepEqual([beispiel.art, beispiel.modell, beispiel.risiko], ['spiel', 'opus', 'normal']);
  for (const label of [...modelle.map(m => 'modell:' + m), 'pruefung:kurz']) assert.ok(konfig.labels.some(([l]) => l === label), label);
  for (const v of konfig.labels.map(([l]) => l).filter(l => l.startsWith('vorhaben:'))) assert.ok(lies('docs/ZIELE.md').includes('`' + v.slice(9) + '`') || lies('docs/ZIELE.md').includes('`' + v + '`'), 'docs/ZIELE.md: ' + v);
  // Spielstand, Werkzeug, Regeln und CI führen immer zur vollen Prüfung.
  for (const name of ['src/spielstand.js', 'tools/agent.js', 'docs/AAA.md', 'docs/rollen/leitung.md', '.github/workflows/ci.yml']) assert.ok(L.beruehrtRegeln([{ name }], konfig), name);
  const verankert = {
    'AGENTS.md': ['docs/AAA.md', 'docs/PAKETVORLAGE.md', 'docs/rollen/koordinator.md'], 'CLAUDE.md': ['docs/rollen/koordinator.md', '`bildrichter`'],
    'docs/rollen/leitung.md': ['**Einstufung:**', 'docs/AAA.md', '`pruefung:kurz`', 'Risiko', '`opus` für Geschichten', '`bildrichter`'], 'docs/rollen/umsetzung.md': ['als Entwurf', '`bildrichter`', 'docs/STAND.md', 'Risiko `normal`'],
    'docs/rollen/koordinator.md': ['modell:opus', '--paket N', 'Projektgedächtnis'], 'docs/ZUSAMMENARBEIT.md': ['**Keine kleinen Pakete.**', '**Zwei Prüfungen.**', 'rollen/koordinator.md'],
    '.github/pull_request_template.md': ['docs/AAA.md', 'docs/STAND.md']
  };
  for (const [datei, stellen] of Object.entries(verankert)) for (const stelle of stellen) assert.ok(lies(datei).includes(stelle), datei + ' nennt „' + stelle + '“ nicht');
  // Überholte Regeln dürfen nicht zurückkehren.
  for (const datei of ['AGENTS.md', 'CLAUDE.md', 'docs/ZUSAMMENARBEIT.md', 'docs/PAKETVORLAGE.md', 'docs/rollen/leitung.md', 'docs/rollen/umsetzung.md', '.claude/agents/gegenleser.md'])
    assert.doesNotMatch(lies(datei), /Klein schneiden|passt in einen Lauf|Größeres wird geteilt|Ist der PR klein|jedes zweite neue Paket/, datei);
  // Der Bildrichter sieht nur Bilder: kein Zugriff auf den PR.
  assert.match(lies('.claude/agents/bildrichter.md'), /^tools: Read$/m);
});

test('Die Leitung gibt nur reife Pakete frei: Maßstab, Abläufe und Probeleser passen zusammen', () => {
  for (const datei of ['docs/rollen/leitung.md', 'docs/ZUSAMMENARBEIT.md'])
    for (const stelle of ['„Reif für bereit“', 'PAKETVORLAGE.md', datei.includes('rollen') ? '`probeleser`' : 'Probelesung']) assert.ok(lies(datei).includes(stelle), datei + ' nennt ' + stelle + ' nicht');
  assert.match(lies('docs/PAKETVORLAGE.md'), /^## Reif für bereit$/m);
  // Die Probelesung taugt nur, wenn sie mit dem Modell der Umsetzer geschieht und nichts ändern kann.
  const kopf = name => /^---\n([\s\S]*?)\n---/.exec(lies('.claude/agents/' + name + '.md'))[1], feld = (name, f) => new RegExp('^' + f + ': (.+)$', 'm').exec(kopf(name))[1];
  for (const f of ['model', 'effort']) assert.equal(feld('probeleser', f), feld('umsetzer', f), 'probeleser und umsetzer: ' + f);
  assert.equal(feld('probeleser', 'tools'), 'Read, Grep, Glob');
});

test('Wer Dateien ändern darf, läuft mit Sonnet oder Opus', () => {
  const agenten = liste('.claude/agents');
  assert.ok(agenten.length >= 2);
  for (const datei of agenten) {
    const kopf = /^---\n([\s\S]*?)\n---/.exec(lies('.claude/agents/' + datei))?.[1] || '';
    const werkzeuge = /^tools:(.*)$/m.exec(kopf)?.[1] || '', modell = /^model:\s*(\S+)/m.exec(kopf)?.[1];
    // Ohne Kopfzeile tools: erbt ein Subagent alle Werkzeuge, also auch Edit und Write.
    if (!/^tools:/m.test(kopf) || /\b(Edit|Write)\b/.test(werkzeuge))
      assert.ok(['sonnet', 'opus'].includes(modell), datei + ' darf Dateien ändern und läuft mit ' + modell + '. Vorgabe des Eigentümers: Umsetzung nur mit Sonnet oder Opus');
  }
});

test('Der Grafik-Standard ist in Zielen und Abläufen verankert', () => {
  assert.ok(fs.existsSync(path.join(wurzel, 'docs/GRAFIK.md')), 'docs/GRAFIK.md fehlt');
  const grafik = lies('docs/GRAFIK.md');
  assert.deepEqual([...grafik.matchAll(/^## (.+)$/gm)].map(m => m[1].trim()),
    ['Zielbild', 'Prüfliste', 'Regeln für neue Inhalte', 'Der Weg über Blender', 'Bildabnahme', 'Budgets', 'Etappen', 'Erster Befund'], 'docs/GRAFIK.md: Abschnitte');
  const pruefliste = grafik.split(/^## /m).find(teil => teil.startsWith('Prüfliste\n')) || '';
  assert.deepEqual([...pruefliste.matchAll(/^\| \*\*(.+?)\*\* \| \S/gm)].map(m => m[1]),
    ['Form', 'Material', 'Spuren und Einbindung', 'Licht', 'Gelände und Vegetation', 'Figuren', 'Atmosphäre und Wasser', 'Bildruhe'], 'docs/GRAFIK.md: Merkmale der Prüfliste');
  assert.deepEqual([...pruefliste.matchAll(/^\| (\d) \| \S/gm)].map(m => m[1]), ['0', '1', '2', '3'], 'docs/GRAFIK.md: Stufen der Prüfliste');
  assert.ok(grafik.includes('„Denk dran das Ziel ist es AAA Realismus zu bekommen. Baue alles entsprechend ein und passe die Abläufe an“'), 'docs/GRAFIK.md: Wortlaut des Eigentümers');
  // Je Datei die Stelle, an der der Standard in den Ablauf greift. Ein bloßer Verweis genügt nicht.
  const verankert = {
    'AGENTS.md': ['AAA-Realismus', '12. **Grafik am Zielbild messen.**'],
    'CLAUDE.md': ['`--qualitaet hoch`'],
    'docs/rollen/leitung.md': ['Drittens der Realismus-Stand', 'Referenzansichten in voller Qualität nach der Prüfliste', 'gegen die Prüfliste', 'Bei `risiko:hoch` jede Zeile lesen', 'Würde der Test fehlschlagen', 'im Paket genannte Stufe', '`Quellen.txt`'],
    'docs/rollen/umsetzung.md': ['Sichtbares mit `node tools/schnappschuss.js` ansehen'],
    'docs/ZIELE.md': ['Zielbild der Grafik (Vorgabe vom 21.12.2026, E-013): AAA-Realismus', '**Realismus und Schönheit**', '| Z-4 | **Realismus auf AAA-Niveau.**', '| 2026-12-21 | Zielbild AAA-Realismus'],
    'docs/PAKETVORLAGE.md': ['- [ ] Bei Grafik die Bildabnahme', '| Grafik (`bereich:grafik`) |', 'Ein Grafik-Paket nennt Ansicht, Merkmal und Zielstufe.'],
    'docs/ZUSAMMENARBEIT.md': ['**Realismus.**', 'Bei Grafik: die Befehle für Vorher und Nachher', '4. Grafik: Vorher und Nachher in voller Qualität', 'Drittens den Realismus-Stand'],
    '.claude/agents/spieltester.md': ['Realismus-Stand', '--referenz ORDNER'],
    '.claude/agents/gegenleser.md': ['--qualitaet hoch', 'Erreicht das Bild die im Paket genannte Stufe']
  };
  for (const [datei, stellen] of Object.entries(verankert)) {
    const text = lies(datei);
    for (const stelle of ['GRAFIK.md', ...stellen]) assert.ok(text.includes(stelle), datei + ' nennt „' + stelle + '“ nicht');
  }
});

test('Doku nennt die eingestellte WIP-Grenze', () => {
  const { wipLimit } = JSON.parse(lies('tools/agent.config.json'));
  const regel = /Höchstens (\d+) eigene offene PRs/.exec(lies('docs/ZUSAMMENARBEIT.md'));
  assert.ok(regel, 'docs/ZUSAMMENARBEIT.md: Satz „Höchstens N eigene offene PRs“ fehlt');
  assert.equal(Number(regel[1]), wipLimit, 'docs/ZUSAMMENARBEIT.md, Regel WIP-Grenze');
  for (const datei of ['docs/ZUSAMMENARBEIT.md', 'docs/EINRICHTUNG.md']) {
    const zeilen = [...lies(datei).matchAll(/^\| `wipLimit` \| (\d+) \|/gm)];
    assert.ok(datei === 'docs/ZUSAMMENARBEIT.md' || zeilen.length, datei + ': Zeile für wipLimit in der Tabelle fehlt');
    for (const [, wert] of zeilen) assert.equal(Number(wert), wipLimit, datei + ', Tabelle der Stellgrößen');
  }
});

test('lokale Verweise in der Dokumentation zeigen auf vorhandene Dateien', () => {
  // Logbuch und Entscheidungen sind Protokolle. Ihre alten Einträge dürfen auf Dateien zeigen, die es nicht mehr gibt.
  const dokumente = ['AGENTS.md', 'CLAUDE.md', 'README.md', ...liste('docs').filter(n => n.endsWith('.md') && n !== 'ENTSCHEIDUNGEN.md').map(n => 'docs/' + n)];
  for (const dokument of dokumente) {
    if (!fs.existsSync(path.join(wurzel, dokument))) continue;
    for (const [, ziel] of lies(dokument).matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/i.test(ziel)) continue;
      const voll = path.resolve(wurzel, path.dirname(dokument), ziel);
      assert.ok(fs.existsSync(voll), dokument + ' verweist auf fehlende Datei ' + ziel);
    }
  }
});

// Die Auftragstexte der geplanten Aufgaben aus docs/EINRICHTUNG.md.
const auftragstexte = () => [...lies('docs/EINRICHTUNG.md').matchAll(/```text\n([\s\S]*?)\n```/g)].map(m => m[1]).filter(t => t.startsWith('Du bist '));

test('Zwei Rollen je KI: eigene Status-Issues, Regeln und Einrichtung nennen beide Rollen', () => {
  const konfig = JSON.parse(lies('tools/agent.config.json')), kis = Object.keys(konfig.kis);
  assert.deepEqual(Object.keys(konfig.rollen), ['leitung', 'umsetzung']);
  assert.equal(konfig.statusIssues, undefined, 'statusIssues steht jetzt je Rolle unter rollen');
  const nummern = Object.values(konfig.rollen).flatMap(r => kis.map(ki => r.statusIssues[ki]));
  assert.ok(nummern.every(n => Number.isInteger(n) && n > 0), 'jede Rolle nennt für jede KI ein Status-Issue');
  assert.equal(new Set(nummern).size, nummern.length, 'je KI und Rolle ein eigenes Status-Issue, sonst teilen sich zwei Läufe eine Sperre');
  for (const datei of ['AGENTS.md', 'CLAUDE.md', 'docs/ZUSAMMENARBEIT.md']) {
    const text = lies(datei);
    for (const rolle of Object.keys(konfig.rollen)) assert.ok(text.includes('--rolle ' + rolle), datei + ' nennt --rolle ' + rolle + ' nicht');
    assert.match(text, /mehrere (?:Umsetzer|Sitzungen gleichzeitig)/i, datei + ' nennt die gleichzeitigen Umsetzer nicht');
    assert.doesNotMatch(text, /je KI und Rolle/i, datei + ' beschreibt noch die eine Sperre der Umsetzung');
  }
  const einrichtung = lies('docs/EINRICHTUNG.md'), prompts = auftragstexte();
  assert.equal(prompts.length, 2, 'docs/EINRICHTUNG.md: zwei Prompts für Claude. Den Auftrag von ChatGPT pflegt der Eigentümer dort (E-017)');
  for (const ki of kis) for (const rolle of Object.keys(konfig.rollen))
    assert.equal(prompts.filter(p => p.includes('lauf start --ki ' + ki + ' --rolle ' + rolle)).length, ki === 'chatgpt' ? 0 : 1, 'docs/EINRICHTUNG.md: Prompt für ' + ki + ' als ' + rolle);
  assert.match(einrichtung, /Beide Rollen von ChatGPT im Werkzeug \(Status-Issues #2 und #43\) ruhen/, 'docs/EINRICHTUNG.md sagt, warum ihre Prompts fehlen');
  for (const n of nummern) assert.ok(new RegExp('#' + n + '\\b').test(einrichtung), 'docs/EINRICHTUNG.md nennt das Status-Issue #' + n + ' nicht');
  assert.match(einrichtung, new RegExp('^\\| `standortStunden` \\| ' + konfig.standortStunden + ' \\|', 'm'), 'docs/EINRICHTUNG.md: Zeile für standortStunden in der Tabelle der Stellgrößen');
});

test('Umsetzer: Der Auftrag reicht vom zugeteilten Vorgang über das Warten bis zum Merge', () => {
  const texte = auftragstexte().filter(t => /lauf start --ki \S+ --rolle umsetzung/.test(t));
  assert.equal(texte.length, 1, 'docs/EINRICHTUNG.md: ein Auftrag für die Umsetzung, der von Claude');
  // Die Rangfolge steht im Werkzeug (empfehlungen in tools/agent-logik.js), der Ablauf danach in docs/rollen/umsetzung.md. Der Auftrag führt dorthin.
  const folge = (text, muster) => { const stellen = muster.map(m => text.search(m)); assert.ok(stellen.every((stelle, i) => stelle > (stellen[i - 1] ?? -1)), 'Schritte fehlen oder stehen in falscher Reihenfolge: ' + stellen); };
  folge(texte[0], [/lauf start/, /Exit 3 \(kein Platz/, /docs\/rollen\/umsetzung\.md/, /DEIN AUFTRAG/, /bis zum Merge/]);
  folge(lies('docs/rollen/umsetzung.md'), [/Vor dem Bauen/, /subscribe_pr_activity/, /pr gegenlesung/, /pr anmelden/, /erst „Jettenburg · Claude-Leitung“/, /Auf das Urteil warten/, /Kein `lauf ende`, keine Schleife/, /zuerst `lauf puls --paket N`/, /gemergt oder geschlossen[^\n]*lauf ende/]);
});

test('Die Umsetzung meldet erst nach der Gegenlesung an', () => {
  // Sonst könnte die Leitung mergen, während die Gegenlesung noch läuft.
  const texte = { ANLEITUNG: lies('docs/rollen/umsetzung.md'), REGELN: lies('docs/ZUSAMMENARBEIT.md').split('## 5. Review und Merge')[1].split('**Was das Review')[0] };
  for (const [name, text] of Object.entries(texte)) {
    const lesung = text.search(/pr gegenlesung/), anmeldung = text.search(/pr anmelden/);
    assert.ok(lesung > 0 && anmeldung > lesung, name + ': erst pr gegenlesung, dann pr anmelden');
  }
});

test('Die Gegenlesung nutzt vorhandene Ergebnisse, statt sie zu wiederholen', () => {
  assert.match(lies('docs/rollen/umsetzung.md'), /`gegenleser`[^\n]*Testergebnisse[^\n]*Bildpfade[^\n]*nichts wiederholt/);
  assert.match(lies('.claude/agents/gegenleser.md'), /Wiederhole nicht[^\n]*genau diesen Commit[^\n]*check-runs[^\n]*gezielte Gegenproben[^\n]*nicht belegt oder rot/);
});

test('Wer Pakete baut, lädt Ponytail, und das Paket hat dabei Vorrang', () => {
  const pfad = '.claude/skills/ponytail/SKILL.md', skill = lies(pfad);
  // Der Skill lädt sich erfahrungsgemäß nicht von selbst. Deshalb nennen ihn die Anweisungen der Umsetzung selbst. Prompt B und der Skill lauf führen über `lauf start` dorthin.
  const wege = { umsetzung: lies('docs/rollen/umsetzung.md'), baumeister: lies('.claude/agents/baumeister.md'), umsetzer: lies('.claude/agents/umsetzer.md') };
  for (const [name, text] of Object.entries(wege)) assert.ok(text.includes(pfad), name + ' nennt ' + pfad + ' nicht');
  const vorspann = skill.split('\n# Ponytail\n')[0];
  for (const stelle of ['dann das Paket, zuletzt Ponytail', 'Jeder Punkt des Pakets und seiner Abnahme ist verlangt', '`docs/GRAFIK.md`', 'Neues Verhalten bekommt einen Test', '`paket abgeben`'])
    assert.ok(vorspann.includes(stelle), pfad + ': im Vorspann fehlt „' + stelle + '“');
});

// Eine gemeinsame Liste oder ein gemeinsames Ende bringt gleichzeitige Pull Requests in Konflikt. Deshalb beschreibt sich jedes Modul selbst.
test('Jedes Modul in src/ sagt in der zweiten Zeile, was es tut', () => {
  const stumm = liste('src').filter(n => n.endsWith('.js') && n !== 'schnittstelle.js' && !/^\/\/ \S.* Wichtige Namen: \S/.test(lies('src/' + n).split(/\r?\n/)[1]));
  assert.deepEqual(stumm, [], 'Zeile 1 ist \'use strict\', Zeile 2 heißt „// Aufgabe. Wichtige Namen: a, b.“');
});

test('Die Testschnittstelle ist nach dem Alphabet sortiert und beschrieben', () => {
  const zeilen = lies('src/schnittstelle.js').split('\n'), eintraege = zeilen.map((z, i) => ({ name: z.match(/^  (\w+)\s*[:(]/)?.[1], davor: zeilen[i - 1] })).filter(e => e.name);
  const namen = eintraege.map(e => e.name);
  assert.ok(namen.length > 30, 'Einträge gefunden');
  assert.deepEqual(namen, [...new Set(namen)].sort(), 'Neue Einträge kommen an ihren Platz im Alphabet, nicht ans Ende, und keiner steht doppelt');
  assert.deepEqual(eintraege.filter(e => !/^  \/\/ \S/.test(e.davor)).map(e => e.name), [], 'Über jedem Eintrag steht als Kommentar, was er liefert');
});

test('Tests ohne Bild werten kein Bild aus', () => {
  // Bei leeren Zeichenaufrufen wäre die Zeichenfläche leer, und der Test prüfte nichts oder scheiterte rätselhaft.
  const ohne = liste('tests/e2e').filter(n => n.endsWith('.test.js') && n !== 'aufraeumen.test.js' && /oeffneOhneBild|ohneBild:\s*true/.test(lies('tests/e2e/' + n)));
  assert.ok(ohne.length >= 10, 'Tests ohne Bild gefunden');
  const falsch = ohne.filter(n => /screenshot|\.bild\(|getImageData|toDataURL|toBlob|drawImage|readPixels|\.kamerabild\(|\.\/nahbild\.js/.test(lies('tests/e2e/' + n)));
  assert.deepEqual(falsch, [], 'Diese Tests brauchen oeffneSpiel, also mit Bild');
});

test('Tests sprechen das Spiel nur über window.jettenburg an', () => {
  const globale = ['player', 'stage', 'finale', 'villagers', 'errands', 'questPeople', 'chapters', 'landmarks', 'near', 'playing', 'started', 'direct', 'activeLine', 'sceneTime', 'dorfStatistik', 'intersects', 'use', 'hush', 'endFilm', 'visit', 'photograph', 'chapter', 'STAND_SCHLUESSEL', 'standWelt', 'notice', 'tracks'];
  const muster = new RegExp('(?<![\\w$.])(' + globale.join('|') + ')(?![\\w$])(?!\\s*:)', 'g');
  // Kommentare und Zeichenketten werden durch Leerraum gleicher Länge ersetzt, damit die Zeilen stimmen.
  const leer = t => t.replace(/[^\n]/g, ' ');
  const dateien = [...['tests/e2e', 'tests/e2e/fassung', 'tests/e2e/laden'].flatMap(ordner => liste(ordner).filter(n => n.endsWith('.js')).map(n => ordner + '/' + n)), 'tools/schnappschuss.js'];
  const funde = [];
  for (const datei of dateien) {
    const code = lies(datei).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\[\s\S])*`/g, leer);
    code.split('\n').forEach((zeile, i) => { for (const m of zeile.matchAll(muster)) funde.push(datei + ':' + (i + 1) + ' ' + m[1]); });
  }
  assert.deepEqual(funde, [], 'Zugriffe auf Spielglobale gehören als Funktion nach src/schnittstelle.js');
});
