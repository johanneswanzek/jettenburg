'use strict';
// Spielstand: Wer neu lädt, macht dort weiter, wo er war. Ein Browser, eine Seite, mehrere Neuladungen.
// Die Prüfungen bauen aufeinander auf und laufen in dieser Reihenfolge.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneSpiel(); });
after(async () => { await spiel?.schliessen(); });

const nah = (a, b, toleranz) => Math.abs(a - b) <= toleranz;
const ANFANG = { x: -36, z: -14 };

test('gespeichert wird beim Stufenwechsel und in ruhigen Abständen, nicht in jedem Bild', async () => {
  const { page } = spiel;
  assert.equal(await spiel.gespeichert(), null, 'vor dem Betreten liegt kein Eintrag vor');
  assert.equal(await page.evaluate(() => document.getElementById('fresh').hidden), true, 'ohne Spielstand kein „Neu beginnen“');
  await page.evaluate(() => {
    window.schreibvorgaenge = 0;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...a) { window.schreibvorgaenge++; return setItem.apply(this, a); };
  });
  await spiel.betreten();
  await page.waitForFunction(() => window.schreibvorgaenge === 1);
  assert.equal((await spiel.gespeichert()).progress.stage, 0);

  // Die Figur bewegt sich über viele Bilder. Geschrieben wird trotzdem nicht.
  const bilder = await page.evaluate(() => new Promise(fertig => {
    let n = 0;
    const schritt = () => { player.x += .02; if (++n < 12) requestAnimationFrame(schritt); else fertig(n); };
    requestAnimationFrame(schritt);
  }));
  assert.equal(bilder, 12);
  assert.equal(await page.evaluate(() => window.schreibvorgaenge), 1, 'zwölf Bilder mit Bewegung, kein weiterer Schreibvorgang');
  assert.ok(nah((await spiel.gespeichert()).progress.player.x, ANFANG.x, .011), 'im Speicher steht noch der Ort des ersten Bildes');

  // Nach einer ruhigen Weile folgt der Ort von selbst.
  await spiel.spule(13);
  await page.waitForFunction(() => window.schreibvorgaenge === 2);
  const ort = await spiel.zustand();
  assert.ok(nah((await spiel.gespeichert()).progress.player.x, ort.spieler.x, .011), 'der Ort wird in Abständen nachgeführt');

  // Stufenwechsel: sofort, ohne auf die Uhr zu warten.
  for (const [k, person] of [0, 2, 0, 3].entries()) {
    await spiel.sprichMit(person);
    assert.equal((await spiel.gespeichert()).progress.stage, k + 1, 'Stufe ' + (k + 1) + ' steht sofort im Speicher');
  }
  assert.equal(await spiel.erledigeStationen(1), 1);
  assert.deepEqual((await spiel.gespeichert()).progress, { ...(await spiel.gespeichert()).progress, stage: 4, done: (await spiel.zustand()).stationen });
  assert.equal((await spiel.zustand()).stationen.filter(Boolean).length, 1, 'eine von drei Stationen ist erledigt');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Neuladen setzt Stufe, Stationen, Ort, Blick, Auftragsbuch und Einstellungen fort', async () => {
  const { page } = spiel;
  await page.keyboard.press('KeyQ');
  await spiel.stelle('music', 12);
  await spiel.stelle('score', 'Laute');
  await spiel.stelle('quality', 'low');
  await page.evaluate(() => { player.yaw = 2.345; player.pitch = -.21; });
  await spiel.pausieren();
  const vorher = await spiel.zustand();
  assert.equal(vorher.stumm, true);

  await spiel.neuLaden();
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Weitergehen', 'der Startknopf lädt zum Weitergehen ein');
  assert.equal(await page.evaluate(() => document.getElementById('fresh').hidden), false, '„Neu beginnen“ wird angeboten');
  // Der Blick wird vor dem Betreten verglichen. Kopfloses Chromium meldet beim Erteilen der Zeigersperre
  // gelegentlich eine Mausbewegung, die die Figur nach dem Klick auf den Startknopf dreht.
  const geladen = await spiel.zustand();
  assert.deepEqual({ yaw: geladen.spieler.yaw, pitch: geladen.spieler.pitch }, { yaw: 2.345, pitch: -.21 }, 'Blickrichtung bleibt');
  await spiel.betreten();
  const nachher = await spiel.zustand();
  assert.equal(nachher.stage, 4);
  assert.deepEqual(nachher.stationen, vorher.stationen);
  assert.equal(nachher.aufgabe, vorher.aufgabe, 'die Zielzeile zählt die erledigte Station mit');
  assert.match(nachher.aufgabe, /1\/3/);
  for (const achse of ['x', 'z']) assert.ok(nah(nachher.spieler[achse], vorher.spieler[achse], .011), 'Ort ' + achse + ': ' + nachher.spieler[achse] + ' statt ' + vorher.spieler[achse]);
  assert.equal(nachher.stumm, true, 'der Ton bleibt aus');
  assert.equal(await page.evaluate(() => document.getElementById('mute').classList.contains('silent')), true, 'der Tonknopf zeigt es an');
  assert.deepEqual(nachher.regler, vorher.regler);
  assert.deepEqual({ music: nachher.regler.music, score: nachher.regler.score, quality: nachher.regler.quality }, { music: '12', score: 'Laute', quality: 'low' });
  assert.equal(await page.evaluate(() => !!document.getElementById('questScroll')), false, 'ein fortgesetztes Spiel kündigt keinen neuen Auftrag an');
  // Die gepflückte Minze bleibt weg, die übrigen Stauden stehen noch.
  assert.deepEqual(await page.evaluate(() => errands[4].map(o => o.prop.visible)), vorher.stationen.map(erledigt => !erledigt));

  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => document.getElementById('tagebuch').open);
  const buch = await page.evaluate(() => ({
    erledigt: document.querySelectorAll('#eintraege .done').length,
    offen: document.querySelector('#eintraege .current').textContent,
    kapitel: document.querySelectorAll('#eintraege .chapterEntry').length
  }));
  assert.deepEqual({ erledigt: buch.erledigt, kapitel: buch.kapitel }, { erledigt: 4, kapitel: 2 }, 'das Auftragsbuch führt vier erledigte Stufen in zwei Kapiteln');
  assert.match(buch.offen, /1\/3/);
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => !document.getElementById('tagebuch').open && playing);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('mitten im Gespräch neu geladen: der Auftrag bleibt lösbar bis zum Abschluss', async () => {
  const { page } = spiel;
  assert.equal(await spiel.spieleBis(5), 5);
  const gespraech = await spiel.beginneGespraech(5);
  assert.equal(gespraech.direct, true);
  assert.equal((await spiel.zustand()).film, true, 'die Gesprächskamera läuft');

  await spiel.neuLaden();
  await spiel.betreten();
  const z = await spiel.zustand();
  assert.deepEqual({ stage: z.stage, direct: z.direct, film: z.film }, { stage: 5, direct: false, film: false }, 'das unterbrochene Gespräch zählt nicht, die Stufe bleibt');
  assert.equal(await page.evaluate(() => document.body.classList.contains('cinema')), false);
  assert.equal(await spiel.spieleBis(), z.finale, 'von dort lassen sich alle Aufträge erfüllen');
  assert.equal((await spiel.gespeichert()).progress.stage, z.finale);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('der Abschluss übersteht das Neuladen, „Neu beginnen“ fragt nach und beginnt von vorn', async () => {
  const { page } = spiel;
  await spiel.neuLaden();
  await spiel.betreten();
  const ende = await spiel.zustand();
  assert.equal(ende.stage, ende.finale);
  await page.waitForFunction(() => document.getElementById('goal').textContent === D.tasks[finale]);
  assert.deepEqual(await page.evaluate(() => ({ minze: errands[4].map(o => o.prop.visible), becher: errands[9].map(o => o.prop.visible) })),
    { minze: [false, false, false], becher: [true, true, true] }, 'gepflückt bleibt gepflückt, ausgeschenkt bleibt ausgeschenkt');

  await spiel.pausieren();
  await page.click('#fresh');
  await page.waitForFunction(() => document.getElementById('neustart').open);
  await page.click('#neustart .close');
  assert.equal(await page.evaluate(() => document.getElementById('neustart').open), false);
  assert.deepEqual(await page.evaluate(() => ({ stage, playing })), { stage: ende.finale, playing: false }, '„Zurück“ ändert nichts');

  await page.click('#fresh');
  await page.click('#reset');
  await page.waitForFunction(() => playing && !document.getElementById('hud').hidden);
  const neu = await spiel.zustand();
  assert.equal(neu.stage, 0);
  assert.ok(nah(neu.spieler.x, ANFANG.x, .5) && nah(neu.spieler.z, ANFANG.z, .5), 'die Figur steht wieder am Anfang');
  assert.equal(await page.evaluate(() => document.getElementById('neustart').open), false);
  assert.equal(await page.evaluate(() => !!document.getElementById('questScroll')), true, 'der erste Auftrag wird neu angekündigt');
  assert.deepEqual(await page.evaluate(() => ({ minze: errands[4].map(o => o.prop.visible), becher: errands[9].map(o => o.prop.visible), erledigt: Object.values(errands).flat().filter(o => o.done).length })),
    { minze: [true, true, true], becher: [false, false, false], erledigt: 0 }, 'alle Stationen sind wieder offen');
  const eintrag = await spiel.gespeichert();
  assert.equal(eintrag.progress.stage, 0, 'der Neubeginn steht sofort im Speicher');
  assert.deepEqual({ silent: eintrag.settings.silent, music: eintrag.settings.music, score: eintrag.settings.score }, { silent: true, music: 12, score: 'Laute' }, 'die Einstellungen bleiben');
  await spiel.sprichMit(0);
  assert.equal((await spiel.zustand()).stage, 1, 'nach dem Neubeginn lässt sich der erste Auftrag wieder annehmen');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('„Neu beginnen“ steht mit einem Spielstand schon auf dem Titelbild bereit', async () => {
  const { page } = spiel;
  await spiel.pausieren();
  await spiel.neuLaden();
  assert.deepEqual(await page.evaluate(() => ({ stage, started })), { stage: 1, started: false }, 'der Stand nach dem Neubeginn wurde fortgeschrieben und geladen');
  await page.click('#fresh');
  await page.click('#reset');
  await page.waitForFunction(() => playing && !document.getElementById('hud').hidden);
  const z = await spiel.zustand();
  assert.equal(z.stage, 0);
  assert.ok(nah(z.spieler.x, ANFANG.x, .5) && nah(z.spieler.z, ANFANG.z, .5));
  assert.match(z.aufgabe, /Agnes/);
  assert.equal(await page.evaluate(() => !!document.getElementById('questScroll')), true, 'der erste Auftrag wird angekündigt');
  assert.match(await page.evaluate(() => notice), /umsehen/, 'der Bedienhinweis des ersten Betretens erscheint');
  assert.equal((await spiel.gespeichert()).progress.stage, 0);
  assert.equal((await spiel.gespeichert()).settings.silent, true, 'die Einstellungen bleiben');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('ein beschädigter Eintrag führt zu einem sauberen Neustart', async () => {
  const { page } = spiel;
  await spiel.pausieren();
  await spiel.speichere('{"v":1,"progress":{"stage":7,"done":[],"pl');
  // Sonst überschriebe das Spiel den beschädigten Eintrag beim Verlassen der Seite mit dem laufenden Stand.
  await page.evaluate(() => { Storage.prototype.setItem = () => {}; });
  await spiel.neuLaden();
  assert.equal(await page.evaluate(() => localStorage.getItem(STAND_SCHLUESSEL)), '{"v":1,"progress":{"stage":7,"done":[],"pl', 'der beschädigte Eintrag lag beim Laden wirklich vor');
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Dorf betreten');
  assert.equal(await page.evaluate(() => document.getElementById('fresh').hidden), true);
  assert.equal(await page.evaluate(() => document.getElementById('error').hidden), true);
  await spiel.betreten();
  const z = await spiel.zustand();
  assert.equal(z.stage, 0);
  assert.ok(nah(z.spieler.x, ANFANG.x, .5) && nah(z.spieler.z, ANFANG.z, .5));
  assert.equal(z.stumm, false, 'auch die Einstellungen stehen wieder auf Anfang');
  assert.equal(await page.evaluate(() => !!document.getElementById('questScroll')), true, 'der erste Auftrag wird angekündigt wie beim ersten Besuch');
  await page.waitForFunction(k => { try { return JSON.parse(localStorage.getItem(k)).progress.stage === 0; } catch { return false; } }, await page.evaluate(() => STAND_SCHLUESSEL));
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('ohne localStorage läuft das Spiel wie bisher, nur ohne Speichern', async () => {
  const { page } = spiel;
  // Wie in einem Fenster, dem der Zugriff auf den Speicher verwehrt ist: Schon das Lesen der Eigenschaft wirft.
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Zugriff verweigert', 'SecurityError'); } }));
  await spiel.neuLaden();
  assert.equal(await page.evaluate(() => { try { return window.localStorage ? 'offen' : 'leer'; } catch (e) { return e.name; } }), 'SecurityError', 'der Speicher ist in diesem Durchgang wirklich gesperrt');
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Dorf betreten');
  await spiel.betreten();
  await spiel.sprichMit(0);
  assert.equal((await spiel.zustand()).stage, 1);
  await page.keyboard.press('KeyQ');
  await spiel.stelle('music', 30);
  await spiel.pausieren();
  await page.click('#start');
  await page.waitForFunction(() => playing);
  assert.equal(await page.evaluate(() => document.getElementById('error').hidden), true);
  assert.deepEqual(spiel.protokoll.fehler, []);
});
