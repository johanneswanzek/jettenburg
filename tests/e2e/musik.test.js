'use strict';
// Musik nach Ort und Tageszeit im echten Spiel: Rundgang ohne Zutun, Wahl im Menü, stumm bleibt stumm, nichts lädt vor dem ersten Schritt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');
const { MUSIK, KLANGQUELLEN } = require('../../src/klangplan.js');

const STUECK = new RegExp('/assets/audio/(' + Object.keys(MUSIK).join('|') + ')\\.mp3$');
const musik = spiel => spiel.page.evaluate(() => jettenburg.musik());
const warteAufStueck = (spiel, stueck) => spiel.page.waitForFunction(s => {
  const m = jettenburg.musik(), spur = m.spuren.find(p => p.stueck === s);
  document.getElementById('questScroll')?.remove();
  return m.stueck === s && spur && spur.laeuft && spur.pegel > .05;
}, stueck, { timeout: 90000 });

test('ein Rundgang durch fünf Orte wechselt die Musik von selbst', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 4 });
  try {
    const geladen = [];
    spiel.page.on('request', r => { const n = STUECK.exec(decodeURIComponent(new URL(r.url()).pathname)); if (n) geladen.push(n[1]); });
    assert.deepEqual(spiel.protokoll.antworten.filter(a => STUECK.test(a.pfad)), [], 'vor dem Betreten lädt keine Musik');
    await spiel.betreten();
    await warteAufStueck(spiel, 'Laute');
    assert.deepEqual([...new Set(geladen)], ['Laute'], 'nur das Stück des Orts');
    for (const [x, z, stueck] of [[-14, 9, 'Kirche'], [20, 33, 'Burg'], [-112, 97, 'Bach'], [150, 57, 'Ochsen']]) {
      await spiel.page.evaluate(o => { jettenburg.versetze(o); jettenburg.spule(16); }, { x, z });
      await warteAufStueck(spiel, stueck);
      const m = await musik(spiel);
      assert.ok(Math.hypot(...Object.values(m.anteile).map(a => Math.sin(a * Math.PI / 2))) > .9, 'kein Loch beim Wechsel: ' + JSON.stringify(m));
    }
    // Am Ochsen kreist das Gemurmel, am Abend zirpen die Grillen.
    await spiel.page.waitForFunction(() => jettenburg.musik().schleifen.includes('Gemurmel'));
    await spiel.page.evaluate(() => jettenburg.setzeLicht('abend'));
    await spiel.page.waitForFunction(() => jettenburg.musik().schleifen.includes('Grillen'));
    assert.deepEqual(spiel.protokoll.fehler, []);
    assert.deepEqual(spiel.protokoll.antworten.filter(a => a.status >= 400), []);
  } finally { await spiel.schliessen(); }
});

test('auf null gestellte Musik bleibt nach Ortswechsel und Neuladen stumm, die Wahl im Menü gilt', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 4 });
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
    await spiel.stelle('music', 40); await spiel.stelle('stueck', 'Nacht');
    await spiel.page.click('#start');
    await warteAufStueck(spiel, 'Nacht');
    await spiel.page.evaluate(() => { jettenburg.versetze({ x: 150, z: 57 }); jettenburg.spule(20); });
    await spiel.page.waitForTimeout(500);
    assert.equal((await musik(spiel)).stueck, 'Nacht');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('jeder Klang des Dorfs lässt sich abspielen, Karte und Stationen klingen', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 4 });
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
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne: 4 });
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
    await spiel.spieleBis(5);
    assert.deepEqual(await mal(), { Auftrag: 2, Abschluss: 2 }, 'Brot und Minze sind überbracht, Elsbeth hat um die Minze gebeten');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
