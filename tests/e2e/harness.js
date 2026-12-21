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

// `vorab` ist ein Skript, das vor jedem Laden der Seite im Browser läuft, etwa um einen Spielstand unterzuschieben.
async function oeffneSpiel({ breite = 800, hoehe = 450, mobil = false, dpr = 1, vorab = null } = {}) {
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
  if (vorab) await context.addInitScript(vorab);
  const page = await context.newPage();
  const ladestand = verfolgeDateien(page);
  let verbindung;
  const protokoll = { fehler: [], antworten: [], fehlgeschlagen: [] };
  page.on('pageerror', e => protokoll.fehler.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') protokoll.fehler.push('console.error: ' + m.text()); });
  page.on('response', r => protokoll.antworten.push({ status: r.status(), pfad: decodeURIComponent(new URL(r.url()).pathname) }));
  page.on('requestfailed', r => protokoll.fehlgeschlagen.push({ pfad: decodeURIComponent(new URL(r.url()).pathname), grund: r.failure()?.errorText || '' }));
  const bereit = () => page.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 180000 });
  // Im CI braucht der Aufbau des Dorfs mitunter länger als die 30 Sekunden, die Playwright einer Navigation sonst gibt.
  await page.goto(web.url, { waitUntil: 'load', timeout: 180000 });
  await bereit();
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
    // Lädt die Seite neu wie ein Druck auf F5. Der Speicher des Browsers bleibt erhalten.
    async neuLaden() {
      await page.reload({ waitUntil: 'load', timeout: 180000 });
      await bereit();
    },
    async pausieren() {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !playing);
    },
    zustand: () => page.evaluate(() => ({
      playing, started, stage, finale, direct, film: !!film, activeLine,
      aufgabe: document.getElementById('goal').textContent,
      kapitel: chapter(Math.min(stage, finale - 1))[1],
      spieler: { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch },
      stationen: (errands[stage] || []).map(o => o.done),
      stumm: silent,
      regler: Object.fromEntries(['music', 'voice', 'ambient', 'score', 'quality'].map(id => [id, document.getElementById(id).value]))
    })),
    // Der Eintrag im Speicher des Browsers, so wie ihn das Spiel abgelegt hat. Ohne Eintrag null.
    gespeichert: () => page.evaluate(() => JSON.parse(localStorage.getItem(STAND_SCHLUESSEL))),
    // Legt einen beliebigen Text als Spielstand ab, etwa einen beschädigten.
    speichere: text => page.evaluate(roh => localStorage.setItem(STAND_SCHLUESSEL, roh), text),
    // Lässt Spielzeit verstreichen, ohne zu warten. So lassen sich Abläufe prüfen, die an der Uhr hängen.
    spule: sekunden => page.evaluate(s => { t += s; }, sekunden),
    // Stellt einen Regler oder eine Auswahl aus „Steuerung & Klang“ so, wie es eine Eingabe im Dialog täte.
    stelle: (id, wert) => page.evaluate(([i, w]) => {
      const feld = document.getElementById(i);
      feld.value = w;
      for (const art of ['input', 'change']) feld.dispatchEvent(new Event(art, { bubbles: true }));
    }, [id, wert]),
    // Stellt die Spielfigur vor einen Dorfbewohner und spricht ihn an. Gespräch und Kamerafahrt laufen danach weiter.
    async beginneGespraech(index) {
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
      return page.evaluate(() => ({ direct, zeile: activeLine, text: document.getElementById('sub').textContent, sprecher: document.getElementById('speaker').textContent }));
    },
    // Wie beginneGespraech, überspringt danach aber die vertonte Zeile.
    async sprichMit(index) {
      const gesprochen = await spiel.beginneGespraech(index);
      await page.evaluate(() => { hush(); endFilm(true); });
      return gesprochen;
    },
    // Erledigt die offenen Stationen des aktuellen Botengangs (Minze, Krug, Tische), auf Wunsch nur die ersten.
    async erledigeStationen(hoechstens = Infinity) {
      const anzahl = Math.min(hoechstens, await page.evaluate(() => (errands[stage] || []).filter(o => !o.done).length));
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
    // Spielt Stufe um Stufe, bis die genannte erreicht ist. Ohne Angabe bis zum Abschluss.
    async spieleBis(ziel = Infinity) {
      for (;;) {
        const { stufe, ende, person } = await page.evaluate(() => ({ stufe: stage, ende: finale, person: errands[stage] ? null : questPeople[stage] }));
        if (stufe >= Math.min(ziel, ende)) return stufe;
        if (person === null) await spiel.erledigeStationen(); else await spiel.sprichMit(person);
        const danach = await page.evaluate(() => stage);
        if (danach !== stufe + 1) throw new Error('Stufe ' + stufe + ' schaltet nicht weiter, sondern steht auf ' + danach);
      }
    },
    async bild(datei) { await page.screenshot({ path: datei }); return datei; }
  };
  return spiel;
}

module.exports = { oeffneSpiel };
