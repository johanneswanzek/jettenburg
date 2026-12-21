'use strict';
// Gemeinsamer Unterbau für Browser-Tests und tools/schnappschuss.js.
// Das Spiel besteht aus klassischen Skripten mit globalen Bindungen. Die Hilfen hier sind die EINZIGE Stelle,
// an der Tests in diese Interna greifen. Ändert sich die Spiellogik, wird hier angepasst und nicht in jedem Test.
const fs = require('node:fs');
const { starte } = require('../../tools/server.js');
const { verfolgeDateien } = require('./ladestand.js');

function ladePlaywright() {
  try { return require('playwright'); } catch {
    throw new Error('Playwright fehlt. Lokal/CI: `npm ci && npx playwright install chromium`. In Claude-Cloud-Sitzungen ist es vorinstalliert.');
  }
}

// WebGL 2 ohne Grafikkarte über SwiftShader. Autoplay erlaubt, damit der Klang wie nach einem Klick startet.
const ARGUMENTE = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

async function oeffneSpiel({ breite = 800, hoehe = 450, mobil = false, dpr = 1 } = {}) {
  const { chromium } = ladePlaywright();
  const web = await starte();
  let browser;
  try { browser = await chromium.launch({ args: ARGUMENTE }); } catch (fehler) {
    const fest = '/opt/pw-browsers/chromium';
    if (!fs.existsSync(fest)) { await web.stop(); throw fehler; }
    browser = await chromium.launch({ args: ARGUMENTE, executablePath: fest });
  }
  const context = await browser.newContext({
    viewport: { width: breite, height: hoehe }, deviceScaleFactor: dpr,
    ...(mobil ? { hasTouch: true, isMobile: true } : {})
  });
  const page = await context.newPage();
  const ladestand = verfolgeDateien(page);
  let verbindung;
  const protokoll = { fehler: [], antworten: [], fehlgeschlagen: [] };
  page.on('pageerror', e => protokoll.fehler.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') protokoll.fehler.push('console.error: ' + m.text()); });
  page.on('response', r => protokoll.antworten.push({ status: r.status(), pfad: decodeURIComponent(new URL(r.url()).pathname) }));
  page.on('requestfailed', r => protokoll.fehlgeschlagen.push({ pfad: decodeURIComponent(new URL(r.url()).pathname), grund: r.failure()?.errorText || '' }));
  await page.goto(web.url, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 180000 });
  const spiel = {
    page, protokoll,
    // Bei Audio-Streams darf der Browser laufende Bereichsanfragen wechseln.
    // Abspielbare Daten im Audioelement belegen hier den erfolgreichen Empfang.
    async warteAufDateien(pfade) {
      await (verbindung ??= page.exposeFunction('meldeTonspur', ladestand.abspielbar));
      await page.evaluate(() => {
        for (const el of Object.values(tracks)) {
          const melde = () => {
            if (!el.error && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA)
              window.meldeTonspur(decodeURIComponent(new URL(el.currentSrc).pathname.slice(1)));
          };
          if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) melde();
          else el.addEventListener('loadeddata', melde, { once: true });
        }
      });
      await ladestand.warte(pfade);
    },
    // Mit JETTENBURG_BILDER=<Ordner> bleibt vom Ende jedes Tests ein Bild zurück. Das CI lädt es bei Fehlschlägen hoch.
    async schliessen() {
      const ordner = process.env.JETTENBURG_BILDER;
      if (ordner) try { fs.mkdirSync(ordner, { recursive: true }); await page.screenshot({ path: ordner + '/' + Date.now() + '.png' }); } catch { /* Bild ist nur Beigabe */ }
      await browser.close(); await web.stop();
    },
    // Betritt das Dorf wie ein Klick auf „Dorf betreten“.
    async betreten() {
      await page.click('#start');
      await page.waitForFunction(() => playing && !document.getElementById('hud').hidden);
    },
    zustand: () => page.evaluate(() => ({
      playing, started, stage, finale, direct, film: !!film, activeLine,
      aufgabe: document.getElementById('goal').textContent,
      kapitel: chapter(Math.min(stage, finale - 1))[1],
      spieler: { x: player.x, z: player.z, yaw: player.yaw }
    })),
    // Stellt die Spielfigur vor einen Dorfbewohner, spricht ihn an und überspringt die vertonte Zeile.
    async sprichMit(index) {
      // Die Bewohner gehen umher. Deshalb wird bei jedem Bild neu ausgerichtet, bis das Spiel die Person als Gegenüber erkennt.
      // Der Standpunkt liegt auf der Seite, die am weitesten von den übrigen Bewohnern entfernt ist.
      await page.waitForFunction(i => {
        if (film || direct) return false;
        if (near === villagers[i]) return true;
        const p = villagers[i].root.position;
        let bester = null;
        for (let k = 0; k < 8; k++) {
          const x = p.x + 1.6 * Math.cos(k * Math.PI / 4), z = p.z + 1.6 * Math.sin(k * Math.PI / 4);
          const frei = Math.min(...villagers.filter(v => v.i !== i).map(v => Math.hypot(v.root.position.x - x, v.root.position.z - z)));
          if (!bester || frei > bester.frei) bester = { x, z, frei };
        }
        player.x = bester.x; player.z = bester.z; player.pitch = 0;
        player.yaw = Math.atan2(p.x - player.x, player.z - p.z);
        return false;
      }, index, { timeout: 90000 });
      await page.evaluate(() => use());
      const gesprochen = await page.evaluate(() => ({ direct, zeile: activeLine, text: document.getElementById('sub').textContent, sprecher: document.getElementById('speaker').textContent }));
      await page.evaluate(() => { hush(); endFilm(true); });
      return gesprochen;
    },
    // Erledigt alle offenen Stationen des aktuellen Botengangs (Minze, Krug, Tische).
    async erledigeStationen() {
      const anzahl = await page.evaluate(() => (errands[stage] || []).filter(o => !o.done).length);
      for (let k = 0; k < anzahl; k++) {
        await page.evaluate(() => {
          const ziel = errands[stage].find(o => !o.done).root.position;
          player.x = ziel.x + .6; player.z = ziel.z + .6;
        });
        await page.waitForFunction(() => near && near.action && !near.done, null, { timeout: 90000 });
        await page.evaluate(() => use());
      }
      return anzahl;
    },
    async bild(datei) { await page.screenshot({ path: datei }); return datei; }
  };
  return spiel;
}

module.exports = { oeffneSpiel };
