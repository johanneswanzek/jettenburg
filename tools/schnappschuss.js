#!/usr/bin/env node
'use strict';
// Macht Bilder aus dem laufenden Spiel, damit eine KI Grafik-Änderungen mit eigenen Augen prüfen kann.
//   node tools/schnappschuss.js --liste                      Orte der Karte mit Nummern
//   node tools/schnappschuss.js --ort 2 --out /tmp/kirche.png
//   node tools/schnappschuss.js --x -36 --z -14 --yaw -0.9 --pitch 0.05 --ohne-anzeigen
//   node tools/schnappschuss.js --ort 2 --licht abend        zweite Lichtstimmung (Vorgabe: nachmittag)
//   node tools/schnappschuss.js --menue                      Startbildschirm
//   node tools/schnappschuss.js --person 0                   Nahaufnahme eines Bewohners (0 bis 5)
// Weitere Schalter: --breite 1280 --hoehe 720 --dpr 1 --mobil --warte 2 (Sekunden Spielzeit vor dem Bild)
const os = require('node:os');
const path = require('node:path');
const { oeffneSpiel } = require('../tests/e2e/harness.js');

const opt = {};
for (let i = 2; i < process.argv.length; i++) {
  const name = process.argv[i].replace(/^--/, ''), wert = process.argv[i + 1];
  opt[name] = wert !== undefined && !/^--\D/.test(wert) ? process.argv[++i] : true;
}
const zahl = (name, sonst) => opt[name] === undefined ? sonst : Number(opt[name]);

(async () => {
  const spiel = await oeffneSpiel({ breite: zahl('breite', 1280), hoehe: zahl('hoehe', 720), dpr: zahl('dpr', 1), mobil: !!opt.mobil, abfrage: typeof opt.licht === 'string' ? '?licht=' + encodeURIComponent(opt.licht) : '' });
  try {
    const { page } = spiel;
    if (opt.liste) {
      const orte = await page.evaluate(() => jettenburg.orte().map(({ name, x, z }, i) => i + '  ' + name + '  (' + x + ', ' + z + ')'));
      console.log(orte.join('\n'));
      return;
    }
    if (!opt.menue) {
      await spiel.betreten();
      await page.evaluate(() => document.getElementById('questScroll')?.remove());
      if (opt.ort !== undefined) await page.evaluate(i => jettenburg.besuche(i), zahl('ort'));
      if (opt.person !== undefined) await page.evaluate(i => {
        const p = jettenburg.personen()[i], x = p.x + 1.5, z = p.z + 1.5;
        jettenburg.versetze({ x, z, yaw: Math.atan2(p.x - x, z - p.z), pitch: -.05 });
      }, zahl('person'));
      if (opt.x !== undefined) await page.evaluate(o => jettenburg.versetze(o), { x: zahl('x'), z: zahl('z', 0), yaw: zahl('yaw', 0), pitch: zahl('pitch', 0) });
      if (opt['ohne-anzeigen']) await page.evaluate(() => jettenburg.foto(true));
      const bis = await page.evaluate(sekunden => jettenburg.zustand().t + sekunden, zahl('warte', 1));
      await page.waitForFunction(ziel => jettenburg.zustand().t >= ziel, bis, { timeout: 120000 });
    }
    const datei = path.resolve(typeof opt.out === 'string' ? opt.out : path.join(os.tmpdir(), 'jettenburg-' + Date.now() + '.png'));
    await spiel.bild(datei);
    console.log(datei);
    if (spiel.protokoll.fehler.length) console.error('Fehler im Spiel:\n' + spiel.protokoll.fehler.join('\n'));
  } finally { await spiel.schliessen(); }
})().catch(fehler => { console.error(fehler.message); process.exit(1); });
