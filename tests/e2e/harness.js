'use strict';
// Gemeinsamer Unterbau für Browser-Tests und tools/schnappschuss.js.
// Tests und Werkzeuge sprechen das Spiel nur über window.jettenburg an (src/schnittstelle.js), nie über dessen globale Namen.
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

// `abfrage` hängt einen Abfrageteil an die Adresse, etwa '?licht=abend'.
// `vorab` ist ein Skript, das vor jedem Laden der Seite im Browser läuft, etwa um einen Spielstand unterzuschieben.
// `kerne` ist die Zahl der Prozessorkerne, die der Browser meldet. Bis 4 baut das Spiel die sparsame Fassung, darüber die volle.
// Ohne die Option gilt, was der Rechner hat. Gelesen wird die Zahl beim Laden der Skripte, deshalb steht sie vor dem Öffnen der Seite fest.
// `zeigersperre`: Kopfloses Chromium meldet beim Erteilen der Zeigersperre gelegentlich eine Mausbewegung, die den Blick dreht.
// Ohne die Option sperrt deshalb nichts, und nach betreten() steht die Figur so, wie das Spiel sie hingestellt hat.
// `zeitlimit` gilt in Millisekunden für jede Handlung ohne eigene Grenze. Die 30 Sekunden von Playwright reichen nicht:
// Im CI teilen sich zwei Testdateien einen Rechner, und in der vollen Fassung dauert ein einzelnes Bild dort Sekunden.
// Gewartet wird, bis auch alles nachgeladen ist, was nach dem Startknopf kommt. `nurStart` wartet nur auf den Startknopf.
// `ohneBild`: Das Spiel läuft vollständig, nur die Zeichenaufrufe an die Grafik tun nichts. Ohne Grafikkarte kostet das Malen die meiste Zeit.
// Nur für Tests, die Zustände prüfen. Was vom Bild abhängt (Farben, Nachbearbeitung), braucht die Vorgabe mit Bild. Das Auslesen des Bildes wirft deshalb.
// Nach jedem Laden steht die Uhr des Dorfs still, damit Licht und Bild nicht davon abhängen, wie lange ein Test läuft. Mit `uhrLaeuft` läuft sie wie im Spiel.
// `starteServer` und `browserTyp` speist nur tests/e2e/aufraeumen.test.js ein. Scheitert ein Schritt des Starts, bleibt nichts offen:
// Ohne das Aufräumen hinge der Testprozess an Browser und Server, und der eigentliche Fehler ginge unter.
async function oeffneSpiel({ starteServer = starte, browserTyp = ladePlaywright().chromium, ...optionen } = {}) {
  const web = await starteServer();
  let browser;
  try {
    try { browser = await browserTyp.launch({ args: ARGUMENTE }); } catch (fehler) {
      const fest = '/opt/pw-browsers/chromium';
      if (!fs.existsSync(fest)) throw fehler;
      browser = await browserTyp.launch({ args: ARGUMENTE, executablePath: fest });
    }
    return await ladeSpiel(browser, web, optionen);
  } catch (fehler) {
    try { await browser?.close(); } catch { /* Server trotzdem stoppen */ }
    try { await web.stop(); } catch { /* Startfehler beibehalten */ }
    throw fehler;
  }
}

async function ladeSpiel(browser, web, { breite = 800, hoehe = 450, mobil = false, dpr = 1, vorab = null, kerne = null, abfrage = '', zeigersperre = false, zeitlimit = 120000, nurStart = false, ohneBild = false, uhrLaeuft = false }) {
  const context = await browser.newContext({
    viewport: { width: breite, height: hoehe }, deviceScaleFactor: dpr,
    ...(mobil ? { hasTouch: true, isMobile: true } : {})
  });
  context.setDefaultTimeout(zeitlimit);
  if (vorab) await context.addInitScript(vorab);
  if (kerne !== null) await context.addInitScript(n => { Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => n, configurable: true }); }, kerne);
  if (!zeigersperre) await context.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.resolve(); });
  // Während des Nachladens steht die Spieluhr: Jedes Bild bekommt dieselbe Zeit. Sonst hinge vom Rechner ab, wo die Leute beim Betreten sind.
  // Gemalt wird solange auch nichts, denn ohne Grafikkarte kostete allein das im CI bis zu drei Minuten je Start. Karten und Netze kommen trotzdem auf die Grafikkarte.
  if (!nurStart) await context.addInitScript(ohneBild => {
    const echt = window.requestAnimationFrame.bind(window), gl = WebGL2RenderingContext.prototype;
    const malen = Object.fromEntries(['drawArrays', 'drawElements', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced'].map(art => [art, gl[art]]));
    const nichts = Object.fromEntries(Object.keys(malen).map(art => [art, () => {}]));
    let steht = null;
    window.requestAnimationFrame = bild => echt(zeit => {
      const laedt = document.getElementById('start')?.disabled === false && window.jettenburg?.nachladen().offen > 0;
      if (!ohneBild && laedt !== (steht !== null)) Object.assign(gl, laedt ? nichts : malen);
      steht = laedt ? steht ?? zeit : null;
      bild(steht ?? zeit);
    });
  }, ohneBild);
  if (ohneBild) await context.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype, arten = ['drawArrays', 'drawElements', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced'];
    const echt = Object.fromEntries([...arten, 'readPixels'].map(art => [art, gl[art]]));
    for (const art of arten) gl[art] = () => {};
    gl.readPixels = () => { throw new Error('ohneBild: Dieser Test liest das Bild und muss mit Bild laufen.'); };
    window.maleWieder = () => Object.assign(gl, echt);
  });
  const page = await context.newPage();
  const ladestand = verfolgeDateien(page);
  let verbindung;
  const protokoll = { fehler: [], antworten: [], fehlgeschlagen: [] };
  page.on('pageerror', e => protokoll.fehler.push('pageerror: ' + e.message));
  // Abgelehnte Aufrufe an die Grafikkarte meldet Chromium nur als Warnung, im Bild fehlt dann etwas.
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' && /INVALID_|GL_INVALID/.test(m.text())) protokoll.fehler.push('console.error: ' + m.text()); });
  page.on('response', r => protokoll.antworten.push({ status: r.status(), pfad: decodeURIComponent(new URL(r.url()).pathname) }));
  page.on('requestfailed', r => protokoll.fehlgeschlagen.push({ pfad: decodeURIComponent(new URL(r.url()).pathname), grund: r.failure()?.errorText || '' }));
  const bereit = async () => {
    await page.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 180000 });
    if (!nurStart) await page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 180000 });
    if (!uhrLaeuft) await page.evaluate(() => { const { tag, stunde } = jettenburg.uhr(); jettenburg.stelleUhr(stunde, tag); });
  };
  // Im CI braucht der Aufbau des Dorfs mitunter länger als die 30 Sekunden, die Playwright einer Navigation sonst gibt.
  await page.goto(web.url + abfrage, { waitUntil: 'load', timeout: 180000 });
  await bereit();
  const spiel = {
    page, protokoll,
    // Bei Audio-Streams darf der Browser laufende Bereichsanfragen wechseln.
    // Abspielbare Daten im Audioelement belegen hier den erfolgreichen Empfang.
    async warteAufDateien(pfade) {
      await (verbindung ??= page.exposeFunction('meldeTonspur', ladestand.abspielbar));
      await page.evaluate(() => {
        for (const el of jettenburg.tonspuren()) {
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
      if (ordner) try {
        fs.mkdirSync(ordner, { recursive: true });
        // In der Pause malt das Spiel nur auf Anlass, ein `resize` ist einer. Das Umgebungslicht entsteht beim Laden und fehlt diesem Bild: Schatten sind zu dunkel.
        // Hängt die Seite, wird das Warten abgebrochen, damit der Test nicht bis zum Zeitlimit stehen bleibt.
        if (ohneBild) await Promise.race([
          page.evaluate(() => new Promise(fertig => { maleWieder(); dispatchEvent(new Event('resize')); requestAnimationFrame(() => requestAnimationFrame(fertig)); })).catch(() => {}),
          new Promise(fertig => setTimeout(fertig, 30000).unref())
        ]);
        // Eigene Grenze: Mit dem längeren `zeitlimit` einer Datei hinge sonst jedes Schließen minutenlang.
        await page.screenshot({ path: ordner + '/' + Date.now() + '-' + process.pid + '.png', timeout: 30000 });
      } catch { /* Bild ist nur Beigabe */ }
      try { await browser.close(); } finally { await web.stop(); }
    },
    // Betritt das Dorf wie ein Klick auf „Dorf betreten“.
    async betreten() {
      await page.click('#start');
      await page.waitForFunction(() => jettenburg.zustand().playing && !document.getElementById('hud').hidden);
    },
    // Lädt die Seite neu wie ein Druck auf F5. Der Speicher des Browsers bleibt erhalten.
    async neuLaden() {
      await page.reload({ waitUntil: 'load', timeout: 180000 });
      await bereit();
    },
    async pausieren() {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !jettenburg.zustand().playing);
    },
    zustand: () => page.evaluate(() => ({
      ...jettenburg.zustand(),
      aufgabe: document.getElementById('goal').textContent,
      spieler: (z => ({ x: z.x, z: z.z, yaw: z.yaw, pitch: z.pitch }))(jettenburg.zustand()),
      stumm: jettenburg.zustand().silent,
      regler: Object.fromEntries(['music', 'voice', 'ambient', 'stueck', 'quality'].map(id => [id, document.getElementById(id).value]))
    })),
    // Der Eintrag im Speicher des Browsers, so wie ihn das Spiel abgelegt hat. Ohne Eintrag null.
    gespeichert: () => page.evaluate(() => JSON.parse(localStorage.getItem(jettenburg.standSchluessel()))),
    // Legt einen beliebigen Text als Spielstand ab, etwa einen beschädigten.
    speichere: text => page.evaluate(roh => localStorage.setItem(jettenburg.standSchluessel(), roh), text),
    // Lässt Spielzeit verstreichen, ohne zu warten. So lassen sich Abläufe prüfen, die an der Uhr hängen.
    spule: sekunden => page.evaluate(s => jettenburg.spule(s), sekunden),
    // Stellt einen Regler oder eine Auswahl aus „Steuerung & Klang“ so, wie es eine Eingabe im Dialog täte.
    stelle: (id, wert) => page.evaluate(([i, w]) => {
      const feld = document.getElementById(i);
      feld.value = w;
      for (const art of ['input', 'change']) feld.dispatchEvent(new Event(art, { bubbles: true }));
    }, [id, wert]),
    // Stellt die Spielfigur vor einen Dorfbewohner und spricht ihn an. Gespräch und Kamerafahrt laufen danach weiter.
    // Mit anhalten pausiert das Spiel im selben Aufruf wie das Ansprechen. Dazwischen vergeht kein Bild, das Gespräch bleibt beliebig lange offen.
    async beginneGespraech(index, { anhalten = false } = {}) {
      // Die Bewohner gehen umher. Deshalb wird bei jedem Bild neu ausgerichtet, bis das Spiel die Person als Gegenüber erkennt.
      // Der Standpunkt liegt auf der Seite, die am weitesten von den übrigen Bewohnern entfernt ist.
      // Finden, Ansprechen und Ablesen geschehen in einem einzigen Aufruf. Dazwischen vergeht kein Bild, in dem die Person weitergehen könnte,
      // und danach nicht mehr als eines: nahbild.test.js liest gleich das erste Bild der Kamerafahrt.
      return page.evaluate(([i, halt]) => new Promise((fertig, fehler) => {
        const ende = performance.now() + 90000;
        const versuche = () => {
          // Ein Fehler in einem späteren Bild ginge sonst verloren, und der Test hinge bis zum Zeitlimit.
          try {
            const z = jettenburg.zustand();
            if (z.film || z.direct || !jettenburg.gegenueber(i)) {
              if (!z.film && !z.direct) jettenburg.stelleVorPerson(i);
              return performance.now() > ende ? fehler(new Error('Person ' + i + ' lässt sich nicht ansprechen')) : requestAnimationFrame(versuche);
            }
            jettenburg.benutze();
            const gelesen = { ...jettenburg.gespraech(), text: document.getElementById('sub').textContent, sprecher: document.getElementById('speaker').textContent, film: jettenburg.zustand().film };
            if (halt) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
            fertig({ ...gelesen, spielt: jettenburg.zustand().playing });
          } catch (grund) { fehler(grund); }
        };
        versuche();
      }), [index, anhalten]);
    },
    // Wie beginneGespraech, überspringt danach aber die vertonte Zeile.
    async sprichMit(index) {
      const gesprochen = await spiel.beginneGespraech(index);
      await page.evaluate(() => jettenburg.ueberspringe());
      return gesprochen;
    },
    // Führt ein Gespräch bis zum Ende. Stehen Antworten zur Wahl, gilt die mit der Nummer `antwort`. Liefert alle Texte der Reihe nach.
    async fuehreGespraech(index, antwort = 0) {
      const erste = await spiel.beginneGespraech(index);
      return [erste.text, ...await page.evaluate(n => {
        const texte = [];
        for (let k = 0; k < 20 && jettenburg.zustand().direct; k++) {
          if (jettenburg.antworten()) jettenburg.waehle(n); else jettenburg.blaettere();
          if (jettenburg.zustand().direct && !jettenburg.antworten()) texte.push(document.getElementById('sub').textContent);
        }
        jettenburg.ueberspringe();
        return texte;
      }, antwort)];
    },
    // Geht zum Ort `k` eines Auftrags der Questreihen und tut, was dort zu tun ist.
    async tueAmOrt(id, k) {
      await page.evaluate(([i, n]) => jettenburg.stelleVorReihenort(i, n), [id, k]);
      await page.waitForFunction(aktion => jettenburg.nah()?.aktion === aktion, await page.evaluate(([i, n]) => jettenburg.reihen().orte.find(o => o.id === i && o.k === n).aktion, [id, k]), { timeout: 90000 });
      await spiel.greifeZu();
    },
    // Drückt die Aktionstaste und wartet, bis die Hand ankommt. Vorher ist die Änderung in der Welt nicht zu sehen.
    async greifeZu() {
      await page.evaluate(() => jettenburg.benutze());
      await page.waitForFunction(() => { const h = jettenburg.handlung(); return !h.art || h.kontakt; }, null, { timeout: 90000, polling: 'raf' });
    },
    // Erledigt die offenen Stationen des aktuellen Botengangs (Minze, Krug, Tische), auf Wunsch nur die ersten.
    async erledigeStationen(hoechstens = Infinity) {
      const anzahl = Math.min(hoechstens, await page.evaluate(() => jettenburg.offeneStationen()));
      for (let k = 0; k < anzahl; k++) {
        await page.evaluate(() => jettenburg.stelleVorStation());
        await page.waitForFunction(() => jettenburg.stationBereit(), null, { timeout: 90000 });
        await page.evaluate(() => jettenburg.benutze());
      }
      return anzahl;
    },
    // Spielt Stufe um Stufe, bis die genannte erreicht ist. Ohne Angabe bis zum Abschluss.
    async spieleBis(ziel = Infinity) {
      for (;;) {
        const { stufe, ende, person } = await page.evaluate(() => { const z = jettenburg.zustand(); return { stufe: z.stage, ende: z.finale, person: z.stationen.length ? null : jettenburg.auftraege().personen[z.stage] }; });
        if (stufe >= Math.min(ziel, ende)) return stufe;
        if (person === null) await spiel.erledigeStationen(); else await spiel.sprichMit(person);
        const danach = await page.evaluate(() => jettenburg.zustand().stage);
        if (danach !== stufe + 1) throw new Error('Stufe ' + stufe + ' schaltet nicht weiter, sondern steht auf ' + danach);
      }
    },
    async bild(datei) { await page.screenshot({ path: datei }); return datei; }
  };
  return spiel;
}

const oeffneOhneBild = optionen => oeffneSpiel({ ...optionen, ohneBild: true });

module.exports = { oeffneSpiel, oeffneOhneBild };
