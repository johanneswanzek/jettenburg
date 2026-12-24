'use strict';
// Echte Zeigersperre am Rechner: Geht sie verloren, pausiert das Spiel, „Weitergehen“ sperrt neu.
// Die Blickrichtung prüft hier niemand: Kopfloses Chromium dreht sie beim Erteilen der Sperre gelegentlich (siehe harness.js).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneOhneBild({ zeigersperre: true, kerne: 4, breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

// `document.pointerLockElement` steht schon, bevor das Spiel das Ereignis dazu bekommen hat.
// Gewartet wird auf das Ereignis: Dieser Lauscher hängt hinter dem des Spiels und läuft nach ihm.
const spielt = an => spiel.page.waitForFunction(soll => jettenburg.zustand().playing === soll && (document.body.dataset.sperre === 'an') === soll, an);
// Bei erteilter Sperre gehen Klicks an das Spielbild. Knöpfe löst der Test deshalb über die Tastatur aus.
const druecke = async id => { await spiel.page.focus(id); await spiel.page.keyboard.press('Enter'); };

test('Verlust der Zeigersperre pausiert, Weitergehen sperrt neu', async () => {
  const { page } = spiel;
  await page.evaluate(() => document.addEventListener('pointerlockchange', () => { document.body.dataset.sperre = document.pointerLockElement ? 'an' : 'aus'; }));
  await druecke('#start');
  await spielt(true);
  // So nimmt auch der Browser die Sperre weg, wenn jemand Esc drückt. Das Spiel selbst hat nichts angestoßen.
  await page.evaluate(() => document.exitPointerLock());
  await spielt(false);
  assert.equal(await page.isVisible('#menu'), true, 'das Pausenmenü ist zu sehen');
  assert.equal(await page.textContent('#label'), 'Weitergehen');
  // Chromium verweigert eine neue Sperre kurz nach dem Verlust. Das Spiel läuft dann ohne sie weiter und darf nicht erneut pausieren.
  await page.waitForTimeout(1500);
  await druecke('#start');
  await spielt(true);
  // Wer selbst pausiert, bekommt genau eine Pause, die Sperre geht mit.
  await page.keyboard.press('KeyP');
  await spielt(false);
  await page.waitForTimeout(1500);
  await druecke('#start');
  await spielt(true);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

// Der Browser erfüllt erst das Versprechen und meldet dann das Ereignis. Geht die Sperre dazwischen verloren, meldet er nur noch „aus“.
test('Verlust der Zeigersperre gleich nach dem Erteilen pausiert', async () => {
  const { page } = spiel;
  await page.keyboard.press('KeyP');
  await spielt(false);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const echt = Element.prototype.requestPointerLock;
    Element.prototype.requestPointerLock = function (...a) {
      const versprechen = echt.apply(this, a);
      versprechen.then(() => { document.body.dataset.verloren = String(jettenburg.zustand().playing); document.exitPointerLock(); });
      return versprechen;
    };
  });
  await druecke('#start');
  await page.waitForFunction(() => document.body.dataset.verloren && !jettenburg.zustand().playing);
  assert.equal(await page.evaluate(() => document.body.dataset.verloren), 'true', 'das Spiel lief, als die Sperre verloren ging');
  assert.equal(await page.isVisible('#menu'), true, 'das Pausenmenü ist zu sehen');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
