'use strict';
// Bedienung am Handy: Steuerkreis, Wischen und Antippen mit echten Berührungen, dazu die Lage der Anzeigen im Hoch- und Querformat.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { oeffneSpiel } = require('./harness.js');

const HOCH = { width: 390, height: 844 }, QUER = { width: 844, height: 390 };
// Chromium kennt navigator.audioSession nicht. Der Ersatz merkt sich, was das Spiel am iPhone einstellt.
const IPHONE = () => { Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true }); };
let spiel, cdp;
before(async () => {
  spiel = await oeffneSpiel({ mobil: true, breite: HOCH.width, hoehe: HOCH.height, vorab: IPHONE });
  cdp = await spiel.page.context().newCDPSession(spiel.page);
});
after(async () => { await spiel?.schliessen(); });

// Ereignisse aus dispatchEvent haben keinen aktiven Zeiger, setPointerCapture wirft dann. Das Chrome-Protokoll erzeugt echte Berührungen.
const beruehre = (type, punkt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkt ? [{ ...punkt, id: 1 }] : [] });
const naechstesBild = () => spiel.page.evaluate(() => new Promise(fertig => requestAnimationFrame(() => fertig())));
// Zieht einen Finger von einem Punkt zum anderen. halten läuft, solange er dort liegt.
async function ziehe(von, nach, { halten } = {}) {
  await beruehre('touchStart', von);
  try {
    await naechstesBild();   // Sonst fasst Chromium Aufsetzen und Ziehen zusammen.
    await beruehre('touchMove', nach);
    await naechstesBild();
    await halten?.();
  } finally { await beruehre('touchEnd'); }
}
const ort = async () => { const { x, z, yaw } = await spiel.zustand(); return { x, z, yaw }; };
const weg = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
async function spielzeit(sekunden) {
  const { t } = await spiel.zustand();
  await spiel.page.waitForFunction(bis => jettenburg.zustand().t >= bis, t + sekunden);
}

async function betrittPerTipp() {
  await spiel.page.tap('#start');
  await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
}

test('am Handy: betreten, laufen, umsehen, ansprechen', async () => {
  const { page } = spiel;
  assert.equal(await page.evaluate(() => document.body.classList.contains('finger')), true, 'das Spiel erkennt das Handy');
  await betrittPerTipp();
  assert.equal(await page.isVisible('#pad'), true, 'der Steuerkreis ist sichtbar');
  assert.equal((await page.evaluate(() => jettenburg.baeume())).fern, 24530, 'am Handy bleibt jede achte ferne Laubkarte');

  const kreis = await page.locator('#pad').boundingBox(), mitte = { x: kreis.x + kreis.width / 2, y: kreis.y + kreis.height / 2 };
  const start = await ort();
  await ziehe(mitte, { x: mitte.x, y: mitte.y - 40 }, {
    halten: () => page.waitForFunction(a => { const z = jettenburg.zustand(); return Math.hypot(z.x - a.x, z.z - a.z) > 1.5; }, start, { timeout: 60000 })
  });
  await spielzeit(.5);   // Die Figur läuft kurz aus.
  const steht = await ort();
  const voraus = (steht.x - start.x) * Math.sin(start.yaw) - (steht.z - start.z) * Math.cos(start.yaw);
  assert.ok(voraus > .9 * weg(start, steht), 'Steuerkreis nach oben führt in Blickrichtung');
  await spielzeit(.5);
  assert.ok(weg(steht, await ort()) < .05, 'nach dem Loslassen bleibt die Figur stehen');

  await ziehe({ x: 330, y: 450 }, { x: 210, y: 450 });
  assert.ok((await ort()).yaw - steht.yaw < -.2, 'Wischen nach links dreht den Blick nach links');

  // Gleich nach onclick auslesen. Bis zum nächsten Aufruf könnte die Zeile auf einem langsamen Rechner schon vorbei sein.
  await page.evaluate(() => document.getElementById('use').addEventListener('click', () => {
    window.angesprochen = { ...jettenburg.gespraech(), text: document.getElementById('sub').textContent };
  }, { once: true }));
  await vorAgnes();
  await page.tap('#use');
  await page.waitForFunction(() => window.angesprochen);
  const gespraech = await page.evaluate(() => window.angesprochen);
  assert.equal(gespraech.direct, true, 'das Gespräch beginnt');
  assert.ok(gespraech.text.length > 3, 'der Untertitel hat Text');
  await page.evaluate(() => jettenburg.ueberspringe());
  assert.equal((await spiel.zustand()).stage, 1);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

// Stellt die Figur vor Agnes, bis der Knopf zum Ansprechen erscheint. Sie geht umher, deshalb wird bei jedem Bild neu ausgerichtet.
const vorAgnes = () => spiel.page.waitForFunction(() => {
  if (jettenburg.zustand().film) return false;
  if (jettenburg.gegenueber(0) && !document.getElementById('use').hidden) return true;
  jettenburg.stelleVorPerson(0);
  return false;
}, null, { timeout: 90000 });

test('am Handy: glatte Kanten, Ton trotz Stummschalter, keine Textauswahl beim Halten', async () => {
  const { page } = spiel;
  if (!(await spiel.zustand()).playing) await betrittPerTipp();
  assert.deepEqual(await page.evaluate(() => ({
    glatt: jettenburg.fassung().kantenglaettung, ton: navigator.audioSession.type, auswahl: getComputedStyle(document.getElementById('sub')).webkitUserSelect
  })), { glatt: true, ton: 'playback', auswahl: 'none' });
});

test('im Querformat bleibt der Knopf zum Schließen in jedem Fenster sichtbar', async () => {
  const { page } = spiel;
  await page.setViewportSize(QUER);
  await page.waitForFunction(f => innerWidth === f.width && innerHeight === f.height, QUER);
  for (const id of ['settings', 'book', 'atlas', 'tagebuch']) {
    const lage = await page.evaluate(i => {
      const d = document.getElementById(i);
      d.showModal(); d.scrollTop = 0;
      const k = d.querySelector('.close').getBoundingClientRect(), r = d.getBoundingClientRect(), oben = document.elementFromPoint(k.x + k.width / 2, k.y + k.height / 2);
      d.close();
      return { unten: k.bottom, rand: Math.min(r.bottom, innerHeight), frei: oben?.className };
    }, id);
    assert.ok(lage.unten <= lage.rand + .5 && lage.frei === 'close', id + ': ' + JSON.stringify(lage));
  }
});

test('am Handy überdeckt nichts den Steuerkreis', async () => {
  const { page } = spiel, sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../data/dorf.js'), 'utf8') + '\n;globalThis.__wert=D;', sandbox);
  // Beim direkten Gespräch ist der Steuerkreis ausgeblendet. Zusammen sieht man beide nur, wenn die Bewohner untereinander reden.
  const D = sandbox.__wert, laengste = D.talks.flat(2).map(i => D.lines[i][1]).sort((a, b) => b.length - a.length)[0];
  if (!(await spiel.zustand()).playing) await betrittPerTipp();
  for (const format of [HOCH, QUER]) {
    await page.setViewportSize(format);
    await page.waitForFunction(f => innerWidth === f.width && innerHeight === f.height, format);
    await vorAgnes();
    // Im selben Aufruf messen, in dem Agnes sicher gegenübersteht. Der Untertitel zeigt die längste Zeile aller Zwiegespräche.
    const lage = await page.waitForFunction(text => {
      if (!jettenburg.gegenueber(0) || document.getElementById('use').hidden) { jettenburg.stelleVorPerson(0); return false; }
      const worte = document.getElementById('words'), sub = document.getElementById('sub'), vorher = { hidden: worte.hidden, text: sub.textContent };
      worte.hidden = false; sub.textContent = text;
      const rechtecke = Object.fromEntries(['pad', 'use', 'mission', 'map', 'stop', 'log', 'sub'].map(id => {
        const r = document.getElementById(id).getBoundingClientRect();
        return [id, { links: r.left, oben: r.top, rechts: r.right, unten: r.bottom }];
      }));
      worte.hidden = vorher.hidden; sub.textContent = vorher.text;
      return rechtecke;
    }, laengste, { timeout: 90000 }).then(h => h.jsonValue());
    const { pad } = lage, name = format.width + ' × ' + format.height;
    for (const [id, r] of Object.entries(lage)) {
      const stelle = name + ', #' + id + ' ' + JSON.stringify(r);
      assert.ok(r.rechts > r.links && r.unten > r.oben, stelle + ' ist nicht sichtbar');
      assert.ok(r.links >= -.5 && r.oben >= -.5 && r.rechts <= format.width + .5 && r.unten <= format.height + .5, stelle + ' ragt aus dem Bild');
      if (id !== 'pad') assert.ok(r.rechts <= pad.links || r.links >= pad.rechts || r.unten <= pad.oben || r.oben >= pad.unten, stelle + ' überdeckt den Steuerkreis ' + JSON.stringify(pad));
    }
  }
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('am Handy: am Wirtstisch per Tipp hinsetzen und aufstehen', async () => {
  const { page } = spiel;
  await page.setViewportSize(HOCH);
  // Das laufende Spiel sichert beim Verlassen der Seite. Der untergeschobene Eintrag mit allen Aufträgen folgt unmittelbar danach.
  const { finale: ende } = await spiel.zustand();
  const eintrag = JSON.stringify({ v: 1, settings: {}, progress: { stage: ende, done: [], player: { x: 146.01, z: 51.15, yaw: 2.58, pitch: -.12 } } });
  await page.evaluate(text => window.addEventListener('pagehide', () => localStorage.setItem(jettenburg.standSchluessel(), text)), eintrag);
  await spiel.neuLaden();
  await betrittPerTipp();
  const knopf = aktion => page.waitForFunction(a => { const b = document.getElementById('use'); return !b.hidden && b.textContent === a; }, aktion, { timeout: 90000 });
  await knopf('Platz nehmen');
  await page.tap('#use');
  await page.waitForFunction(() => jettenburg.zustand().sitzt);
  await knopf('Aufstehen');
  await page.tap('#use');
  await page.waitForFunction(() => { const z = jettenburg.zustand(); return !z.sitzt && z.kameraHoehe > 1.6; });
  assert.deepEqual(spiel.protokoll.fehler, []);
});
