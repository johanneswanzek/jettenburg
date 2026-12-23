#!/usr/bin/env node
'use strict';
// Macht Bilder aus dem laufenden Spiel, damit eine KI Grafik-Änderungen mit eigenen Augen prüfen kann.
//   node tools/schnappschuss.js --liste                      Orte der Karte mit Nummern
//   node tools/schnappschuss.js --ort 2 --out /tmp/kirche.png
//   node tools/schnappschuss.js --x -36 --z -14 --yaw -0.9 --pitch 0.05 --ohne-anzeigen
//   node tools/schnappschuss.js --ort 2 --licht abend        zweite Lichtstimmung (Vorgabe: nachmittag)
//   node tools/schnappschuss.js --menue                      Startbildschirm
//   node tools/schnappschuss.js --person 0                   Nahaufnahme eines Bewohners (0 bis 5)
//   node tools/schnappschuss.js --ort 7 --qualitaet hoch    Qualität setzen: hoch, auto (Vorgabe) oder niedrig
//   node tools/schnappschuss.js --referenz ../referenz       alle festen Ansichten aus tools/referenzansichten.json in
//                                                            voller Qualität, ein Bild je Ansicht (Ordner außerhalb des Repos)
//   node tools/schnappschuss.js --referenz ../referenz --nur kirche,person-nah   nur diese Ansichten
//   node tools/schnappschuss.js --ort 7 --qualitaet hoch --sparsam   die Fassung, die schwache Rechner bekommen (bis 4 Kerne)
// --qualitaet hoch und --referenz zeigen die volle Fassung, auch auf Rechnern mit wenigen Kernen. Ausnahmen: --sparsam und --mobil.
// Weitere Schalter: --breite 1280 --hoehe 720 --dpr 1 --mobil --warte 2 (Sekunden Spielzeit vor dem Bild)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { oeffneSpiel } = require('../tests/e2e/harness.js');

const opt = {};
for (let i = 2; i < process.argv.length; i++) {
  const name = process.argv[i].replace(/^--/, ''), wert = process.argv[i + 1];
  opt[name] = wert !== undefined && !/^--\D/.test(wert) ? process.argv[++i] : true;
}
const zahl = (name, sonst) => opt[name] === undefined ? sonst : Number(opt[name]);
const QUALITAET = { hoch: 'high', auto: 'auto', niedrig: 'low' };
const WURZEL = path.resolve(__dirname, '..');
const scheitere = text => { console.error(text); process.exit(1); };

// Stellt die Ansicht: Ort, Person oder Koordinaten. Gilt für den Einzelmodus und den Referenzlauf.
async function stelleAnsicht(page, a) {
  if (a.ort !== undefined) await page.evaluate(i => jettenburg.besuche(i), a.ort);
  if (a.person !== undefined) await page.evaluate(i => {
    const p = jettenburg.personen()[i], x = p.x + 1.5, z = p.z + 1.5;
    jettenburg.versetze({ x, z, yaw: Math.atan2(p.x - x, z - p.z), pitch: -.05 });
  }, a.person);
  if (a.x !== undefined) await page.evaluate(o => jettenburg.versetze(o), { x: a.x, z: a.z ?? 0, yaw: a.yaw ?? 0, pitch: a.pitch ?? 0 });
}
// Eine Sekunde Spielzeit dauert in der vollen Fassung ohne Grafikkarte rund 35 Sekunden. Die Zeitgrenze wächst deshalb mit.
const warteSpielzeit = async (page, sekunden) => {
  const bis = await page.evaluate(s => jettenburg.zustand().t + s, sekunden);
  await page.waitForFunction(ziel => jettenburg.zustand().t >= ziel, bis, { timeout: Math.max(120000, sekunden * 60000) });
};
// Wartet auf Bilder statt auf Spielzeit: Ohne Grafikkarte wären 1,5 Sekunden Spielzeit immer 21 Bilder.
// Der Browser zählt weiter, auch wenn die Schleife des Spiels abgebrochen ist. Dann stünde noch die vorige Ansicht im Bild.
const warteBilder = async (page, anzahl) => {
  const vergangen = await page.evaluate(n => new Promise(fertig => {
    const vorher = jettenburg.zustand().sceneTime;
    const zaehle = () => n-- > 0 ? requestAnimationFrame(zaehle) : fertig(jettenburg.zustand().sceneTime - vorher);
    zaehle();
  }), anzahl);
  if (!(vergangen > 0)) throw new Error('Das Spiel steht still. Es entsteht kein weiteres Bild.');
};
const stelleQualitaet = (page, wert) => page.evaluate(w => { const q = document.getElementById('quality'); q.value = w; q.onchange(); }, wert);

// Eingaben prüfen, bevor das Spiel geöffnet wird.
if (opt.qualitaet !== undefined && !Object.hasOwn(QUALITAET, opt.qualitaet)) scheitere('--qualitaet nimmt hoch, auto oder niedrig, nicht „' + opt.qualitaet + '“.');
let referenz = null, ansichten = [];
let qualitaet = opt.qualitaet === undefined ? null : QUALITAET[opt.qualitaet];
if (opt.referenz !== undefined) {
  if (typeof opt.referenz !== 'string') scheitere('--referenz braucht einen Ordner, zum Beispiel --referenz ../referenz.');
  referenz = path.resolve(opt.referenz);
  // Symlinks auflösen: vom nächsten vorhandenen Elternordner aus, denn der Zielordner kann noch fehlen.
  let vorhanden = referenz;
  while (!fs.existsSync(vorhanden)) {
    const oben = path.dirname(vorhanden);
    if (oben === vorhanden) scheitere('Der Ordner ' + referenz + ' ist nicht erreichbar.');
    vorhanden = oben;
  }
  const echt = path.join(fs.realpathSync(vorhanden), path.relative(vorhanden, referenz));
  const rel = path.relative(fs.realpathSync(WURZEL), echt);
  const draussen = rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel);
  if (!draussen) scheitere('Der Ordner liegt im Repo. Bilder gehören nicht ins Repo, nimm einen Ordner außerhalb.');
  ansichten = JSON.parse(fs.readFileSync(path.join(__dirname, 'referenzansichten.json'), 'utf8'));
  if (opt.nur !== undefined) {
    const namen = String(opt.nur).split(',').filter(Boolean);
    const unbekannt = namen.filter(n => !ansichten.some(a => a.name === n));
    if (!namen.length || unbekannt.length) scheitere('Unbekannte Ansicht: ' + (unbekannt.join(', ') || '(leer)') + '. Bekannt: ' + ansichten.map(a => a.name).join(', '));
    ansichten = ansichten.filter(a => namen.includes(a.name));
  }
  qualitaet = qualitaet || 'high';
  fs.mkdirSync(referenz, { recursive: true });
}

const voll = qualitaet === 'high' && !opt.mobil && !opt.sparsam;
const kerne = voll ? 8 : opt.sparsam ? 4 : null;

(async () => {
  // Die volle Fassung braucht ohne Grafikkarte über 30 Sekunden bis zum ersten Klick, so lange wartet Playwright sonst höchstens.
  const spiel = await oeffneSpiel({ zeitlimit: 240000, breite: zahl('breite', 1280), hoehe: zahl('hoehe', 720), dpr: zahl('dpr', 1), mobil: !!opt.mobil, kerne, abfrage: typeof opt.licht === 'string' ? '?licht=' + encodeURIComponent(opt.licht) : '' });
  try {
    const { page } = spiel;
    if (opt.liste) {
      const orte = await page.evaluate(() => jettenburg.orte().map(({ name, x, z }, i) => i + '  ' + name + '  (' + x + ', ' + z + ')'));
      console.log(orte.join('\n'));
      return;
    }
    if (!opt.menue) await spiel.betreten();
    // Die Dorfdinge laden erst nach dem Start und fehlten sonst im Bild.
    if (!opt.menue) await page.waitForFunction(() => ['da', 'fehlt'].includes(jettenburg.dinge().stand));
    const { sparsam } = await page.evaluate(() => jettenburg.fassung());
    if (voll && sparsam) throw new Error('Das Spiel zeigt die sparsame Fassung, verlangt war die volle. Es entsteht kein Bild.');
    console.error('Fassung: ' + (sparsam ? 'sparsam' : 'voll'));
    if (!opt.menue) {
      await page.evaluate(() => document.getElementById('questScroll')?.remove());
      if (qualitaet) await stelleQualitaet(page, qualitaet);
      if (referenz) {
        for (const a of ansichten) {
          await stelleAnsicht(page, a);
          await page.evaluate(() => jettenburg.foto(true));
          await warteBilder(page, 6);
          const datei = path.join(referenz, a.name + '.png');
          await spiel.bild(datei);
          console.log(datei);
        }
        if (spiel.protokoll.fehler.length) console.error('Fehler im Spiel:\n' + spiel.protokoll.fehler.join('\n'));
        return;
      }
      await stelleAnsicht(page, { ort: opt.ort === undefined ? undefined : zahl('ort'), person: opt.person === undefined ? undefined : zahl('person'),
        x: opt.x === undefined ? undefined : zahl('x'), z: zahl('z', 0), yaw: zahl('yaw', 0), pitch: zahl('pitch', 0) });
      if (opt['ohne-anzeigen']) await page.evaluate(() => jettenburg.foto(true));
      await warteSpielzeit(page, zahl('warte', 1));
    }
    const datei = path.resolve(typeof opt.out === 'string' ? opt.out : path.join(os.tmpdir(), 'jettenburg-' + Date.now() + '.png'));
    await spiel.bild(datei);
    console.log(datei);
    if (spiel.protokoll.fehler.length) console.error('Fehler im Spiel:\n' + spiel.protokoll.fehler.join('\n'));
  } catch (fehler) {
    if (spiel.protokoll.fehler.length) console.error('Fehler im Spiel:\n' + spiel.protokoll.fehler.join('\n'));
    throw fehler;
  } finally { await spiel.schliessen(); }
})().catch(fehler => { console.error(fehler.message); process.exit(1); });
