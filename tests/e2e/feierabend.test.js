'use strict';
// Nach dem letzten Auftrag wird es Abend: beim Platznehmen am Wirtstisch, beim Laden eines abgeschlossenen Spielstands,
// nicht gegen die eigene Wahl im Menü und nicht gegen eine Wahl mitten im Übergang. Ein Browser, drei Neuladungen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

const ZUGANG = { x: 146.01, z: 51.15, yaw: 2.58, pitch: -.12 };
const stand = licht => JSON.stringify({ v: 1, settings: licht ? { licht } : {}, progress: { stage: 9, done: [true, false, true], player: ZUGANG } });
const UNTERSCHIEBEN = `try{if(!localStorage.getItem('jettenburg.test')){localStorage.setItem('jettenburg.test','1');localStorage.setItem('jettenburg.v1',${JSON.stringify(stand())})}}catch{}`;

test('Feierabend: Platz nehmen bringt den Abend, Laden behält ihn, Neubeginn und eigene Wahl gehen vor', async () => {
  const spiel = await oeffneOhneBild({ breite: 640, hoehe: 360, vorab: UNTERSCHIEBEN }), { page } = spiel;
  const licht = () => page.evaluate(() => jettenburg.licht().name);
  const dunkel = () => page.evaluate(() => +getComputedStyle(document.getElementById('abenddunkel')).opacity);
  const setzDich = async () => {
    await page.evaluate(o => jettenburg.versetze(o), ZUGANG);
    await page.waitForFunction(() => jettenburg.nah()?.aktion === 'Platz nehmen', null, { timeout: 90000 });
    await page.evaluate(() => jettenburg.benutze());
    await page.waitForFunction(() => jettenburg.zustand().sitzt);
  };
  try {
    await spiel.betreten();
    assert.equal(await licht(), 'nachmittag');
    assert.ok(Math.abs((await page.evaluate(() => jettenburg.uhr())).stunde - 10) < .5, 'ein Stand ohne Uhr beginnt um 10 Uhr');
    await spiel.erledigeStationen();
    assert.equal(await licht(), 'nachmittag', 'der letzte Ausschank allein ändert das Licht nicht');
    await setzDich();
    const gewechselt = await page.waitForFunction(() => jettenburg.licht().name === 'abend' && document.getElementById('abenddunkel').style.opacity, null, { timeout: 90000 });
    assert.equal(await gewechselt.jsonValue(), '1', 'gewechselt wird erst, wenn das Bild ganz dunkel ist');
    await page.waitForFunction(() => +document.getElementById('abenddunkel').style.opacity === 0, null, { timeout: 90000 });
    await spiel.pausieren();

    await spiel.neuLaden();
    assert.equal(await licht(), 'abend', 'ein abgeschlossener Spielstand lädt am Abend');
    await page.click('#fresh');
    await page.click('#reset');
    assert.equal(await licht(), 'nachmittag', 'ein Neubeginn beginnt am Nachmittag');
    assert.equal(await dunkel(), 0);

    // Wer selbst den Nachmittag gewählt hat, behält ihn auch am Wirtstisch.
    await spiel.pausieren();
    // In der Pause ist alles gesichert. Beim Neuladen schreibt das Spiel deshalb nichts mehr und lässt diesen Stand stehen.
    await page.evaluate(s => localStorage.setItem('jettenburg.v1', s), stand('nachmittag'));
    await spiel.neuLaden();
    await spiel.betreten();
    await spiel.erledigeStationen();
    await setzDich();
    await page.evaluate(() => new Promise(f => { let n = 5; const b = () => --n ? requestAnimationFrame(b) : f(); b(); }));
    assert.equal(await licht(), 'nachmittag');
    assert.equal(await dunkel(), 0);

    // Wer mitten im Abdunkeln pausiert und den Nachmittag wählt, sieht weder Schwarzblende noch Hinweis.
    await spiel.pausieren();
    await page.evaluate(s => localStorage.setItem('jettenburg.v1', s), stand());
    await spiel.neuLaden();
    await spiel.betreten();
    await spiel.erledigeStationen();
    await setzDich();
    // Prüfen und Pausieren im selben Aufruf, sonst liefe die Blende dazwischen weiter.
    await page.waitForFunction(() => {
      const q = +document.getElementById('abenddunkel').style.opacity;
      if (!(q > 0 && q < 1) || jettenburg.licht().name !== 'nachmittag') return false;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      return !jettenburg.zustand().playing;
    }, null, { timeout: 90000 });
    await spiel.stelle('licht', 'nachmittag');
    assert.equal(await dunkel(), 0, 'die Wahl beendet die Blende sofort');
    await page.click('#start');
    // 2 s Spielzeit: länger als die 1,3 s, nach denen der Wechsel käme.
    await page.evaluate(() => { window.abendgemeldet = false; window.ab = jettenburg.zustand().t; });
    await page.waitForFunction(() => { if (document.body.textContent.includes('Es wird Abend im Dorf')) window.abendgemeldet = true; return jettenburg.zustand().t > window.ab + 2; }, null, { timeout: 90000 });
    assert.equal(await page.evaluate(() => window.abendgemeldet), false, 'kein Hinweis auf den Abend');
    assert.equal(await dunkel(), 0);
    assert.equal(await licht(), 'nachmittag');
    await spiel.pausieren();
    await spiel.stelle('licht', 'geschichte');
    assert.equal(await licht(), 'abend', 'vergeht der Tag wieder, ist Feierabend');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
