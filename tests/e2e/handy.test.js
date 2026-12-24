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
  await spiel.page.waitForFunction(bis => jettenburg.zustand().t >= bis, t + sekunden, { timeout: 90000 });
}

async function betrittPerTipp() {
  await spiel.page.tap('#start');
  await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
}

// Steht vor allen anderen Tests, weil das Titelbild nur vor dem Betreten zu sehen ist.
test('auf schmalen Bildern bleibt die Kapitelzeile einzeilig und im Bild', async () => {
  const { page } = spiel, { ABSCHLUSS } = require('../../src/auftragsdaten.js');
  const urtext = await page.evaluate(() => document.querySelector('.chapter').childNodes[1].nodeValue);
  for (const [width, height] of [[320, 568], [344, 882], [568, 320], [600, 700], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(([b, h]) => innerWidth === b && innerHeight === h, [width, height]);
    const lage = await page.evaluate(async text => {
      await document.fonts.ready;
      const zeile = document.querySelector('.chapter'), wort = zeile.childNodes[1], bereich = document.createRange();
      wort.nodeValue = text;
      bereich.selectNodeContents(wort);
      const { left, right } = zeile.getBoundingClientRect(), striche = [...zeile.querySelectorAll('i')].map(i => i.getBoundingClientRect().width);
      return { zeilen: bereich.getClientRects().length, links: left, rechts: right, strich: Math.min(...striche) };
    }, ABSCHLUSS);
    const stelle = width + ' × ' + height + ' ' + JSON.stringify(lage);
    assert.equal(lage.zeilen, 1, stelle + ' bricht um');
    assert.ok(lage.links >= 0 && lage.rechts <= width, stelle + ' ragt aus dem Bild');
    assert.ok(lage.strich >= 5, stelle + ' verliert die Zierlinien');
  }
  await page.evaluate(text => { document.querySelector('.chapter').childNodes[1].nodeValue = text; }, urtext);
  await page.setViewportSize(HOCH);
  await page.waitForFunction(f => innerWidth === f.width && innerHeight === f.height, HOCH);
});

test('am Handy: betreten, laufen, umsehen, ansprechen', async () => {
  const { page } = spiel;
  assert.equal(await page.evaluate(() => document.body.classList.contains('finger')), true, 'das Spiel erkennt das Handy');
  await betrittPerTipp();
  assert.equal(await page.isVisible('#pad'), true, 'der Steuerkreis ist sichtbar');
  assert.equal((await page.evaluate(() => jettenburg.wiese())).gesamt, 12100, 'Büschel der Wiese am Handy');
  assert.equal((await page.evaluate(() => jettenburg.baeume())).fern, 24530, 'am Handy bleibt jede achte ferne Laubkarte');

  const kreis = await page.locator('#pad').boundingBox(), mitte = { x: kreis.x + kreis.width / 2, y: kreis.y + kreis.height / 2 };
  const start = await ort();
  await ziehe(mitte, { x: mitte.x, y: mitte.y - 40 }, {
    halten: () => page.waitForFunction(a => { const z = jettenburg.zustand(); return Math.hypot(z.x - a.x, z.z - a.z) > 1.5; }, start, { timeout: 120000 })
  });
  await spielzeit(.5);   // Die Figur läuft kurz aus.
  const steht = await ort();
  const voraus = (steht.x - start.x) * Math.sin(start.yaw) - (steht.z - start.z) * Math.cos(start.yaw);
  assert.ok(voraus > .9 * weg(start, steht), 'Steuerkreis nach oben führt in Blickrichtung');
  await spielzeit(.5);
  assert.ok(weg(steht, await ort()) < .05, 'nach dem Loslassen bleibt die Figur stehen');

  // Der Daumen darf neben dem Kreis aufsetzen, der Kreis kommt zu ihm. Wer weiter hinausschiebt, läuft.
  const daneben = { x: 120, y: 560 };
  await ziehe(daneben, { x: daneben.x, y: daneben.y - 40 }, {
    halten: async () => {
      await page.waitForFunction(() => jettenburg.gang().tempo > 4, null, { timeout: 120000 });
      const k = await page.locator('#pad').boundingBox();
      assert.ok(Math.hypot(k.x + k.width / 2 - daneben.x, k.y + k.height / 2 - daneben.y) < 3, 'der Steuerkreis steht unter dem Daumen');
    }
  });
  assert.equal((await ort()).yaw, steht.yaw, 'der Blick dreht sich dabei nicht');
  // Rasch neu aufsetzen, während der Kreis noch zurückgleitet: Er steht wieder unter dem Daumen.
  const zweites = await page.evaluate(({ x, y }) => {
    const feld = document.getElementById('game'), zeiger = art => feld.dispatchEvent(new PointerEvent(art, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
    feld.setPointerCapture = () => {};
    for (const art of ['pointerdown', 'pointerup', 'pointerdown']) zeiger(art);
    const k = document.getElementById('pad').getBoundingClientRect();
    zeiger('pointerup'); delete feld.setPointerCapture;
    return [k.x + k.width / 2, k.y + k.height / 2];
  }, daneben);
  assert.ok(Math.hypot(zweites[0] - daneben.x, zweites[1] - daneben.y) < 3, 'der Steuerkreis springt nicht weg: ' + zweites);
  await spielzeit(1);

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

test('am Handy: glatte Kanten, Ton trotz Stummschalter', async () => {
  const { page } = spiel;
  if (!(await spiel.zustand()).playing) await betrittPerTipp();
  assert.deepEqual(await page.evaluate(() => ({
    glatt: jettenburg.fassung().kantenglaettung, ton: navigator.audioSession.type
  })), { glatt: true, ton: 'playback' });
});

test('im Querformat bleibt der Knopf zum Schließen in jedem Fenster sichtbar', async () => {
  const { page } = spiel;
  await page.setViewportSize(QUER);
  await page.waitForFunction(f => innerWidth === f.width && innerHeight === f.height, QUER);
  for (const id of ['settings', 'book', 'atlas', 'tagebuch', 'tasche', 'neustart']) {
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
      const rechtecke = Object.fromEntries(['pad', 'use', 'mission', 'goal', 'map', 'stop', 'log', 'sub', 'beutel'].map(id => {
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
      const knopf = lage.use, beutel = lage.beutel;
      assert.ok(knopf.unten <= beutel.oben || knopf.rechts <= beutel.links, name + ': die Tasche liegt unter dem Aktionsknopf ' + JSON.stringify({ knopf, beutel }));
      if (id !== 'pad') assert.ok(r.rechts <= pad.links || r.links >= pad.rechts || r.unten <= pad.oben || r.oben >= pad.unten, stelle + ' überdeckt den Steuerkreis ' + JSON.stringify(pad));
    }
  }
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('am Handy: der Ball der Kinder geht per Tipp zurück', async () => {
  const { page } = spiel;
  await page.setViewportSize(HOCH);
  if (!(await spiel.zustand()).playing) await betrittPerTipp();
  for (const kind of [0, 1]) {
    // Neben Hänschen am Rand der Bahn, mal auf der einen, mal auf der anderen Seite. Geht dort jemand vorbei, laden die Kinder nicht ein.
    // Das Warten rechnet in Schritten vor, ohne zu zeichnen. Liegt der Ball da, wendet sich der Blick dem Kind zu, das ihn bekommen soll.
    const vorher = await page.evaluate(i => {
      window.ballprobe = () => jettenburg.kinder().find(g => g.spiel === 'Ball');
      window.ballschritt = () => { jettenburg.rechne(.05); };
      for (let k = 0; k < 2400; k++) {
        const b = window.ballprobe(), { x: hier, z: da } = jettenburg.zustand();
        if (b.mit === 'amFuss') { jettenburg.versetze({ yaw: Math.atan2(b.kinder[i].x - hier, da - b.kinder[i].z) }); return b; }
        if (!b.mit && k % 140 === 0) {
          const [p, o] = b.kinder, d = Math.hypot(p.x - o.x, p.z - o.z), quer = k % 280 ? -2 : 2;
          const x = o.x + (p.x - o.x) / d + (p.z - o.z) / d * quer, z = o.z + (p.z - o.z) / d - (p.x - o.x) / d * quer;
          jettenburg.versetze({ x, z, yaw: Math.atan2(o.x - x, z - o.z), pitch: 0 }); jettenburg.spule(12);
        }
        window.ballschritt();
      }
      throw new Error('keine Einladung: ' + JSON.stringify(window.ballprobe()));
    }, kind);
    await page.waitForFunction(name => { const knopf = document.getElementById('use'); return !knopf.hidden && knopf.textContent === 'Zu ' + name + ' spielen'; }, vorher.kinder[kind].name.split(' ')[0]);
    await page.tap('#use');
    const nachher = await page.evaluate(() => {
      for (let k = 0; k < 1200 && window.ballprobe().mit; k++) window.ballschritt();
      return window.ballprobe();
    });
    assert.equal(nachher.mit, null);
    assert.deepEqual([nachher.runden, nachher.zusammen], [vorher.runden + 1, vorher.zusammen + 1]);
    assert.ok(Math.hypot(nachher.kinder[kind].x - nachher.ball[0], nachher.kinder[kind].z - nachher.ball[2]) < .4, nachher.kinder[kind].name + ' hat den Ball');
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
  assert.ok(await page.evaluate(() => { jettenburg.spieleHandlung('schoepfen', 'minzkrug', .7); return new Promise(f => requestAnimationFrame(() => requestAnimationFrame(() => f(!!jettenburg.handlung().art && !document.getElementById('use').hidden)))); }), 'nach dem Griff ist der Knopf wieder da, auch wenn die Hand noch arbeitet');
  await page.tap('#use');
  await page.waitForFunction(() => { const z = jettenburg.zustand(); return !z.sitzt && z.kameraHoehe > 1.6; });
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('am Handy: bleibt es zu langsam, zeichnet das Spiel erst gröber, dann weniger', async () => {
  const { page } = spiel;
  // In einem Zug, damit die echte Bildrate des Testrechners nicht dazwischenkommt.
  const m = await page.evaluate(() => {
    const miss = (rate, sekunden) => ({ ...jettenburg.bildrate(rate, sekunden), gras: jettenburg.wiese().bueschel });
    return { frei: miss(60, 60), traege: miss(20, 4), langsam: miss(20, 10), erholt: miss(60, 12), schnell: miss(60, 30) };
  });
  assert.deepEqual([m.frei.faktor, m.frei.stufe], [1, 1]);
  assert.ok(m.traege.faktor < .8 && m.traege.stufe === 1, 'erst sinkt nur die Auflösung: ' + JSON.stringify(m.traege));
  assert.deepEqual([m.langsam.faktor, m.langsam.stufe], [.46, 2]);
  assert.ok(m.langsam.gras < m.frei.gras / 2, 'weniger Gras: ' + JSON.stringify(m));
  assert.ok(m.erholt.faktor > .5 && m.erholt.stufe === 2, 'kein Hin und Her: ' + JSON.stringify(m.erholt));
  assert.deepEqual(m.schnell, m.frei);
  assert.deepEqual(spiel.protokoll.fehler, []);
});
