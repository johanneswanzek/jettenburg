'use strict';
// Musik nach Ort und Tageszeit im echten Spiel: Rundgang ohne Zutun, Wahl im Menü, stumm bleibt stumm, nichts lädt vor dem ersten Schritt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');
const { MUSIK, MUSIKAUFTAKT, MUSIKPLAN, KLANGQUELLEN } = require('../../src/klangplan.js');

const STUECK = new RegExp('/assets/audio/(' + Object.keys(MUSIK).join('|') + ')\\.mp3$');
const musik = spiel => spiel.page.evaluate(() => jettenburg.musik());
// Springt an einen Ort und rückt die Spielzeit in Schritten vor. Jeder Schritt bekommt ein Bild, denn die Musikregie läuft einmal je Bild.
const verweile = (spiel, ort, schritte, sekunden) => spiel.page.evaluate(async ([o, n, s]) => {
  jettenburg.versetze(o);
  const verlauf = [];
  for (let i = 0; i < n; i++) {
    jettenburg.spule(s);
    await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
    verlauf.push(jettenburg.musik());
  }
  return verlauf;
}, [ort, schritte, sekunden]);
const warteAufStueck = (spiel, stueck) => spiel.page.waitForFunction(s => {
  const m = jettenburg.musik(), spur = m.spuren.find(p => p.stueck === s);
  document.getElementById('questScroll')?.remove();
  return m.stueck === s && spur && spur.laeuft && spur.pegel > .05;
}, stueck, { timeout: 90000 });
// Der Auftakt bliebe bis zu seinem Ende. Die Wahl im Menü löst ihn ab, danach führt wieder der Plan.
async function loeseAuftaktAb(spiel, stueck) {
  await spiel.pausieren(); await spiel.stelle('stueck', stueck); await spiel.page.click('#start');
  await warteAufStueck(spiel, stueck);
  await spiel.pausieren(); await spiel.stelle('stueck', 'auto'); await spiel.page.click('#start');
}

test('ein Rundgang durch fünf Orte folgt dem Plan und wechselt die Musik von selbst', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    const geladen = [];
    spiel.page.on('request', r => { const n = STUECK.exec(decodeURIComponent(new URL(r.url()).pathname)); if (n) geladen.push(n[1]); });
    assert.deepEqual(spiel.protokoll.antworten.filter(a => STUECK.test(a.pfad)), [], 'vor dem Betreten lädt keine Musik');
    await spiel.betreten();
    await warteAufStueck(spiel, MUSIKAUFTAKT);
    assert.deepEqual([...new Set(geladen)], [MUSIKAUFTAKT], 'nur der Auftakt');
    await loeseAuftaktAb(spiel, MUSIKPLAN.markt.nachmittag[0]);
    await spiel.page.waitForFunction(() => Object.keys(jettenburg.musik().anteile).length === 1);
    await verweile(spiel, {}, 2, 3);
    for (const [x, z, ort] of [[-14, 9, 'kirche'], [-112, 97, 'bach'], [20, 33, 'burg'], [150, 57, 'ochsen']]) {
      const vorher = (await musik(spiel)).stueck, passt = MUSIKPLAN[ort].nachmittag.includes(vorher), stueck = passt ? vorher : MUSIKPLAN[ort].nachmittag[0];
      // Schritt für Schritt durch die ganze Blende: Die Summe der Leistungen bleibt, zwei Stücke klingen zugleich.
      const verlauf = (await verweile(spiel, { x, z }, 32, .5)).map(m => Object.values(m.anteile));
      const summen = verlauf.map(v => Math.hypot(...v.map(a => Math.sin(a * Math.PI / 2))));
      assert.ok(Math.min(...summen) > .9, stueck + ': kein Loch beim Wechsel, ' + summen.map(s => s.toFixed(2)));
      assert.equal(Math.max(...verlauf.map(v => v.length)), passt ? 1 : 2, ort + ': beim Wechsel klingen beide Stücke, sonst bleibt eines');
      await warteAufStueck(spiel, stueck);
    }
    // Am Ochsen kreist das Gemurmel, am Abend zirpen die Grillen.
    await spiel.page.waitForFunction(() => jettenburg.musik().schleifen.includes('Gemurmel'));
    await spiel.page.evaluate(() => jettenburg.setzeLicht('abend'));
    await spiel.page.waitForFunction(() => jettenburg.musik().schleifen.includes('Grillen'));
    assert.deepEqual(spiel.protokoll.fehler, []);
    assert.deepEqual(spiel.protokoll.antworten.filter(a => a.status >= 400), []);
  } finally { await spiel.schliessen(); }
});

test('Brunnen sind kein Bach: Brunnenstraße und Markt behalten ihre Musik, am Dorfbrunnen quakt kein Frosch', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    const froesche = [];
    spiel.page.on('request', r => { if (r.url().includes('K_Frosch')) froesche.push(r.url()); });
    await spiel.betreten();
    const ortBei = async (x, z) => (await verweile(spiel, { x, z }, 3, 2)).at(-1).ort;
    assert.equal(await ortBei(57, 34), 'feld', 'am Laufbrunnen in der Brunnenstraße');
    assert.equal(await ortBei(-112, 97), 'bach');
    assert.equal(await ortBei(-36, -14), 'markt', 'vom Hollbach auf den Markt gesprungen');
    await spiel.page.evaluate(() => jettenburg.setzeLicht('abend'));
    await verweile(spiel, {}, 20, 1.5);
    assert.deepEqual(froesche, [], 'am Dorfbrunnen');
    await verweile(spiel, { x: -112, z: 97 }, 14, 1.5);
    assert.ok(froesche.length, 'am Hollbach schon');
  } finally { await spiel.schliessen(); }
});

test('auf null gestellte Musik bleibt nach Ortswechsel und Neuladen stumm, die Wahl im Menü gilt', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    await spiel.stelle('music', 0);
    const stumm = async () => {
      const m = await musik(spiel);
      assert.deepEqual([m.stueck, ...m.spuren.map(p => p.pegel)], [null, 0, 0], JSON.stringify(m));
    };
    await spiel.betreten();
    await spiel.spule(3); await stumm();
    await spiel.page.evaluate(() => { jettenburg.versetze({ x: -14, z: 9 }); jettenburg.spule(6); });
    await spiel.page.waitForTimeout(500); await stumm();
    await spiel.pausieren();
    await spiel.neuLaden(); await spiel.betreten();
    await spiel.page.waitForTimeout(500); await stumm();
    // Ein festes Stück klingt überall.
    await spiel.pausieren();
    await spiel.stelle('music', 40); await spiel.stelle('stueck', 'Haerten');
    await spiel.page.click('#start');
    await warteAufStueck(spiel, 'Haerten');
    await spiel.page.evaluate(() => { jettenburg.versetze({ x: 150, z: 57 }); jettenburg.spule(20); });
    await spiel.page.waitForTimeout(500);
    assert.equal((await musik(spiel)).stueck, 'Haerten');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('jeder Klang des Dorfs lässt sich abspielen, Karte und Stationen klingen', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    const da = new Set();
    spiel.page.on('response', r => { const n = /\/(K_\w+)\.mp3$/.exec(new URL(r.url()).pathname); if (n && r.ok()) da.add(n[1]); });
    await spiel.betreten();
    await spiel.page.evaluate(namen => namen.forEach(n => jettenburg.klang(n)), KLANGQUELLEN.map(q => q.klang));
    await spiel.page.keyboard.press('m');
    await spiel.page.waitForFunction(() => document.getElementById('atlas').open);
    await spiel.page.keyboard.press('Escape');
    await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
    const ende = Date.now() + 20000, fehlen = () => KLANGQUELLEN.map(q => q.klang).filter(n => ![...da].some(d => d.replace(/\d$/, '') === 'K_' + n));
    while (fehlen().length && Date.now() < ende) await spiel.page.waitForTimeout(100);
    assert.deepEqual(fehlen(), []);
    await assert.rejects(spiel.page.evaluate(() => jettenburg.klang('Gibtsnicht')), /Unbekannter Klang/);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('die Laute meldet Annahme und Abschluss eines Auftrags', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    await spiel.betreten();
    // Merkt sich jeden gestarteten Puffer. Welcher davon die Laute ist, zeigt ein Aufruf mit Namen.
    await spiel.page.evaluate(() => {
      const start = AudioBufferSourceNode.prototype.start;
      window.gespielt = [];
      AudioBufferSourceNode.prototype.start = function (...a) { window.gespielt.push(this.buffer); return start.apply(this, a); };
    });
    const zeichen = {};
    for (const name of ['Auftrag', 'Abschluss']) {
      zeichen[name] = await spiel.page.evaluateHandle(async n => {
        window.gespielt.length = 0; jettenburg.klang(n);
        while (!window.gespielt.some(b => b.duration > 2)) await new Promise(f => setTimeout(f, 20));
        return window.gespielt.find(b => b.duration > 2);
      }, name);
    }
    const mal = () => spiel.page.evaluate(z => Object.fromEntries(Object.entries(z).map(([n, b]) => [n, window.gespielt.filter(g => g === b).length])), zeichen);
    await spiel.page.evaluate(() => { window.gespielt.length = 0; });
    await spiel.spieleBis(1);
    assert.deepEqual(await mal(), { Auftrag: 1, Abschluss: 0 }, 'Agnes gibt den ersten Auftrag');
    await spiel.spieleBis(9);
    assert.deepEqual(await mal(), { Auftrag: 3, Abschluss: 3 }, 'Brot, Minze und Keil erledigt. Der gefüllte Krug nimmt keinen Auftrag an, er ist schon Teil davon');
    // Die Questreihen läuten genauso: Jakobs Reifen vom Angebot bis zum Lohn.
    await spiel.fuehreGespraech(1);
    assert.deepEqual(await mal(), { Auftrag: 4, Abschluss: 3 }, 'Jakobs Auftrag angenommen');
    // Jede Weide knackt mit ihrem Klang.
    const ruten = await spiel.page.evaluateHandle(async () => {
      // Dieselbe Aufnahme noch einmal entpackt: Länge und ein Messwert verraten, welche der gestarteten eine Rute war.
      const mal = new OfflineAudioContext(1, 1, window.gespielt[0].sampleRate), marke = b => b.length + ' ' + b.getChannelData(0)[b.length >> 2];
      const soll = await Promise.all([0, 1, 2].map(async i => marke(await mal.decodeAudioData(await (await fetch('assets/audio/K_Rute' + i + '.mp3')).arrayBuffer()))));
      window.gespielt.length = 0;
      return () => window.gespielt.filter(b => soll.includes(marke(b))).length;
    });
    for (const k of [1, 2, 3]) await spiel.tueAmOrt('reifen', k);
    await spiel.page.waitForFunction(zaehle => zaehle() === 3, ruten);
    await spiel.fuehreGespraech(1);
    assert.deepEqual(await mal(), { Auftrag: 0, Abschluss: 1 }, 'Jakobs Auftrag erfüllt');
    // Solange eine Antwort zur Wahl steht, wechselt die Musik nicht, auch wenn gerade niemand spricht.
    for (const person of [0, 2, 6]) await spiel.fuehreGespraech(person);
    const [KIRCHE] = MUSIKPLAN.kirche.nachmittag, [MARKT] = MUSIKPLAN.markt.nachmittag;
    await spiel.page.evaluate(() => jettenburg.versetze({ x: -14, z: 9 }));
    await loeseAuftaktAb(spiel, KIRCHE);
    await verweile(spiel, { x: -14, z: 9 }, 60, .5);
    await warteAufStueck(spiel, KIRCHE);
    await spiel.beginneGespraech(7);
    await spiel.page.evaluate(() => { for (let k = 0; k < 20 && !jettenburg.antworten(); k++) jettenburg.blaettere(); });
    assert.ok(await spiel.page.evaluate(() => jettenburg.antworten()), 'Veltin wartet auf eine Antwort');
    const offen = await verweile(spiel, { x: -36, z: -14 }, 60, .5);
    assert.ok(offen.every(m => m.stueck === KIRCHE), 'kein Wechsel bei offener Antwort');
    await spiel.page.evaluate(() => { while (jettenburg.zustand().direct) if (jettenburg.antworten()) jettenburg.waehle(0); else jettenburg.blaettere(); });
    const danach = await verweile(spiel, { x: -36, z: -14 }, 30, .5);
    assert.equal(danach.at(-1).stueck, MARKT, 'nach dem Gespräch folgt die Musik dem Ort');
    // Der reparierte Riemen: Hier läutet die Glocke, die Laute schweigt.
    await spiel.fuehreGespraech(2);
    await spiel.tueAmOrt('riemen', 2);
    for (const person of [1, 5, 4]) await spiel.fuehreGespraech(person);
    const davor = await mal();
    await spiel.fuehreGespraech(2);
    assert.ok(await spiel.page.evaluate(() => jettenburg.reihen().angebote.includes('burg')), 'der Riemen hält');
    assert.deepEqual(await mal(), davor, 'keine Laute neben der Glocke');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
