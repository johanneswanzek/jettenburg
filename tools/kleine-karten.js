#!/usr/bin/env node
'use strict';
// Schreibt zu jeder Karte in assets/textures/ zwei weitere Fassungen: klein nach assets/klein/ und komprimiert nach assets/ktx/.
// Die kleine ist höchstens 256 Punkte breit und hoch und im Spiel zu sehen, bis die volle Karte geladen ist. Aufruf nach jeder neuen oder geänderten Karte: node tools/kleine-karten.js
// Das Verzeichnis stand.json merkt sich, aus welcher Fassung jede kleine Karte stammt. tests/static/kleine-karten.test.js vergleicht damit.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ORDNER = path.resolve(__dirname, '../assets/textures'), KANTE = 256;
// Der Himmel lädt immer gleich ganz (tex() in src/welt.js), die Ausrüstung am Stück erst nach dem Betreten (src/ausruestung.js).
const karten = () => fs.readdirSync(ORDNER).filter(n => n.endsWith('.webp') && !/^(himmel|ausruestung)/.test(n)).sort();
const kennung = datei => crypto.createHash('sha256').update(fs.readFileSync(datei)).digest('hex').slice(0, 16);
const soll = () => Object.fromEntries(karten().map(n => [n, kennung(path.join(ORDNER, n))]));

async function schreibe() {
  const ziel = path.resolve(ORDNER, '../klein'), stand = path.join(ziel, 'stand.json');
  fs.mkdirSync(ziel, { recursive: true });
  const alt = fs.existsSync(stand) ? JSON.parse(fs.readFileSync(stand, 'utf8')) : {}, neu = soll();
  for (const n of fs.readdirSync(ziel)) if (n.endsWith('.webp') && !neu[n]) fs.rmSync(path.join(ziel, n));
  const offen = Object.keys(neu).filter(n => neu[n] !== alt[n] || !fs.existsSync(path.join(ziel, n)));
  if (offen.length) {
    const browser = await require('playwright').chromium.launch();
    try {
      const page = await browser.newPage();
      for (const n of offen) {
        const bild = await page.evaluate(async ([daten, kante]) => {
          const im = new Image(); im.src = 'data:image/webp;base64,' + daten; await im.decode();
          const k = Math.min(1, kante / Math.max(im.width, im.height)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
          const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
          return c.toDataURL('image/webp', .8).split(',')[1];
        }, [fs.readFileSync(path.join(ORDNER, n)).toString('base64'), KANTE]);
        fs.writeFileSync(path.join(ziel, n), Buffer.from(bild, 'base64'));
      }
    } finally { await browser.close(); }
  }
  fs.writeFileSync(stand, JSON.stringify(neu, null, 1) + '\n');
  return offen;
}

// Dazu die volle Karte im Format der Grafikkarte (KTX2, ETC1S) nach assets/ktx/. Sie belegt dort ein Viertel bis ein Achtel des Speichers.
// Der Umwandler gehört nicht zum Spiel. npm holt ihn beim ersten Mal in ein Verzeichnis für Hilfsdateien.
const UMWANDLER = ['ktx2-encoder@0.6.0', 'sharp@0.35.6'], KTX = path.resolve(ORDNER, '../ktx');
// Komprimierte Karten lassen sich beim Laden nicht mehr spiegeln. Kleidung (flipY=false in src/schritte.js) bleibt, wie sie ist, alles andere steht in der Datei auf dem Kopf.
const UNGESPIEGELT = /^(kaufmann|kittel|leinen|tracht|wams|wirt)_/;

// Haut zerfällt in ETC1S aus der Nähe in farbige Blöcke. Gesichter bekommen deshalb das feinere UASTC, die Datei wird rund viermal so groß.
const FEIN = /^mh_kopf/;

// anziehen() in src/schritte.js liest aus kleinen Farbunterschieden, welche Stellen der Kleidung gefärbt sind. ETC1S verschiebt Farben blockweise,
// daraus würden rote Flecken. Deshalb steht diese Maske vorab gerechnet in der Deckkraft: 0 ungefärbt, .75 gefärbt. Volle Deckkraft heißt „nicht dabei“ (WebP).
const GEFAERBT = /^(kaufmann|kittel|leinen|tracht|wams|wirt)_farbe/;
const LINEAR = Array.from({ length: 256 }, (_, i) => i / 255 <= .04045 ? i / 255 / 12.92 : ((i / 255 + .055) / 1.055) ** 2.4);
function schreibeMaske(rgba) {
  for (let i = 0; i < rgba.length; i += 4) {
    const r = LINEAR[rgba[i]], g = LINEAR[rgba[i + 1]], b = LINEAR[rgba[i + 2]];
    const k = Math.min(1, Math.max(0, (Math.max(r - g, b - g, g - r) / (.3 * r + .55 * g + .15 * b + .014) - .21) / .29));
    rgba[i + 3] = Math.round(k * k * (3 - 2 * k) * .75 * 255);
  }
}

async function schreibeKtx() {
  fs.mkdirSync(KTX, { recursive: true });
  const stand = path.join(KTX, 'stand.json'), alt = fs.existsSync(stand) ? JSON.parse(fs.readFileSync(stand, 'utf8')) : {}, neu = soll();
  const datei = n => path.join(KTX, n.replace('.webp', '.ktx2'));
  for (const n of fs.readdirSync(KTX)) if (n.endsWith('.ktx2') && !neu[n.replace('.ktx2', '.webp')]) fs.rmSync(path.join(KTX, n));
  const offen = Object.keys(neu).filter(n => neu[n] !== alt[n] || !fs.existsSync(datei(n)));
  if (!offen.length) return offen;
  const hilfe = path.join(require('node:os').tmpdir(), 'jettenburg-ktx');
  if (!fs.existsSync(path.join(hilfe, 'node_modules/ktx2-encoder'))) {
    fs.mkdirSync(hilfe, { recursive: true });
    require('node:child_process').execSync('npm install --no-audit --no-fund --prefix . ' + UMWANDLER.join(' '), { cwd: hilfe, stdio: 'ignore' });
  }
  const hole = require('node:module').createRequire(path.join(hilfe, 'package.json')), sharp = hole('sharp');
  const { encodeToKTX2 } = await import(require('node:url').pathToFileURL(path.join(hilfe, 'node_modules/ktx2-encoder/dist/node/index.js')).href);
  for (const n of offen) {
    let bild = sharp(path.join(ORDNER, n));
    const { width, height } = await bild.metadata(), farbe = !/_(n|arm|orm|normal|relief|stoff)\.webp$/.test(n);
    // Die Formate der Grafikkarten arbeiten in Blöcken von 4 × 4 Punkten.
    bild = bild.resize(Math.round(width / 4) * 4, Math.round(height / 4) * 4, { fit: 'fill' });
    if (!UNGESPIEGELT.test(n)) bild = bild.flip();
    const { data, info } = await bild.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (GEFAERBT.test(n)) schreibeMaske(data);
    const ktx = await encodeToKTX2(new Uint8Array(1), {
      ...FEIN.test(n) ? { isUASTC: true, enableRDO: true, rdoQualityLevel: 1, needSupercompression: true } : { isUASTC: false, qualityLevel: 255, compressionLevel: 2 },
      generateMipmap: true, isPerceptual: farbe, isSetKTX2SRGBTransferFunc: farbe, isNormalMap: /_(n|normal)\.webp$/.test(n),
      imageDecoder: async () => ({ data: new Uint8Array(data), width: info.width, height: info.height })
    });
    fs.writeFileSync(datei(n), ktx);
    // Nach jeder Karte festhalten, damit ein abgebrochener Lauf weitermachen kann.
    alt[n] = neu[n];
    fs.writeFileSync(stand, JSON.stringify(Object.fromEntries(Object.keys(neu).filter(m => alt[m]).map(m => [m, alt[m]])), null, 1) + '\n');
  }
  return offen;
}

if (require.main === module) (async () => {
  const klein = await schreibe(), ktx = await schreibeKtx();
  console.log(klein.length + ktx.length ? klein.length + ' kleine und ' + ktx.length + ' komprimierte Karten geschrieben' : 'Alle Fassungen der Karten sind aktuell');
})().catch(fehler => { console.error(fehler.message); process.exitCode = 1; });

module.exports = { ORDNER, KANTE, KTX, UNGESPIEGELT, soll };
