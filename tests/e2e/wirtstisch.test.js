'use strict';
// Der Platz am Wirtstisch: Lohn des Auftrags „Durst im Ochsen“. Ein Browser, eine Seite, zwei Neuladungen.
// Die Prüfungen bauen aufeinander auf und laufen in dieser Reihenfolge. Das kleine Fenster hält die Bildzeit unter SwiftShader niedrig.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

// Vor der Bank, mit Blick über den Tisch auf den Platz.
const ZUGANG = { x: 146.01, z: 51.15, yaw: 2.58, pitch: -.12 };
const stand = done => JSON.stringify({ v: 1, settings: {}, progress: { stage: 9, done, player: ZUGANG } });
// Nur dem allerersten Laden untergeschoben. Die Marke verhindert, dass spätere Neuladungen den Eintrag erneut setzen.
const UNTERSCHIEBEN = `try{if(!localStorage.getItem('jettenburg.test')){localStorage.setItem('jettenburg.test','1');localStorage.setItem('jettenburg.v1',${JSON.stringify(stand([true, false, true]))})}}catch{}`;

let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 640, hoehe: 360, vorab: UNTERSCHIEBEN + ';window.pad=null;navigator.getGamepads=()=>[window.pad];' }); });
after(async () => { await spiel?.schliessen(); });

// Bewohner und Passanten gehen umher und haben Vorrang vor dem Sitzplatz. Deshalb wird gewartet, bis der Platz frei ist.
const warteAufAktion = aktion => spiel.page.waitForFunction(a => jettenburg.nah()?.aktion === a, aktion, { timeout: 90000 });
const zumZugang = () => spiel.page.evaluate(o => jettenburg.versetze(o), ZUGANG);
const bilder = n => spiel.page.evaluate(k => new Promise(fertig => { const f = () => k-- > 0 ? requestAnimationFrame(f) : fertig(); f(); }), n);
const sitzt = wert => spiel.page.waitForFunction(w => jettenburg.zustand().sitzt === w, wert);
// Aufgestanden ist die Figur erst, wenn die Kamera wieder auf Augenhöhe ist.
const steht = () => spiel.page.waitForFunction(() => { const z = jettenburg.zustand(); return !z.sitzt && z.kameraHoehe > 1.6 && jettenburg.nah()?.aktion !== 'Aufstehen'; });
const bankTon = () => spiel.page.evaluate(() => jettenburg.bankTon());
const setzDich = async () => {
  await zumZugang();
  await warteAufAktion('Platz nehmen');
  await spiel.page.evaluate(() => jettenburg.benutze());
  await sitzt(true);
};
const fest = async () => {
  // Der Becher steht erst da, wenn die Hand ihn abgestellt hat.
  await spiel.page.waitForFunction(() => !jettenburg.handlung().art, null, { timeout: 120000 });
  const z = await spiel.zustand(), { becher } = await spiel.page.evaluate(() => jettenburg.stationenSichtbar());
  return { x: z.x, z: z.z, stage: z.stage, becher };
};

test('vor dem letzten Ausschank fehlt der Platz, danach gibt es ihn', async () => {
  const { page } = spiel;
  await spiel.betreten();
  await zumZugang();
  const gesehen = await page.evaluate(() => new Promise(fertig => {
    const aktionen = []; let n = 8;
    const f = () => { aktionen.push(jettenburg.nah()?.aktion ?? null); if (--n) requestAnimationFrame(f); else fertig(aktionen); };
    requestAnimationFrame(f);
  }));
  assert.ok(!gesehen.includes('Platz nehmen'), 'noch kein Platz: ' + gesehen);
  assert.equal(await page.evaluate(() => jettenburg.offeneStationen()), 1, 'der mittlere Tisch wird zuletzt bedient');
  // Der Spieler steht davor und sieht hin: Dann trifft das Wasser den Becher, nicht den Boden davor.
  await page.evaluate(() => jettenburg.versetze({ x: 152.6, z: 50.6, yaw: Math.atan2(151.64 - 152.6, 50.6 - 49.12), pitch: -.35 }));
  await page.waitForFunction(() => jettenburg.stationBereit(), null, { timeout: 90000 });
  await page.evaluate(() => jettenburg.benutze());
  const daneben = await (await page.waitForFunction(() => { const h = jettenburg.handlung(); return h.kontakt && h.daneben !== null && { d: h.daneben }; }, null, { timeout: 90000, polling: 'raf' })).jsonValue();
  assert.ok(daneben.d < .03, 'der Strahl verfehlt den Becher um ' + daneben.d);
  const z = await spiel.zustand();
  assert.equal(z.stage, z.finale);
  await zumZugang();
  await warteAufAktion('Platz nehmen');
  assert.match(await page.textContent('#use'), /^E\s+·\s+Platz nehmen$/);

  // Nur am Zugang und nur mit Blick zum Tisch.
  for (const [ort, warum] of [[{ yaw: ZUGANG.yaw + Math.PI }, 'abgewandt'], [{ ...ZUGANG, x: ZUGANG.x - 1.3 }, 'zu weit entfernt']]) {
    await page.evaluate(o => jettenburg.versetze(o), ort);
    await bilder(3);
    assert.notEqual(await page.evaluate(() => jettenburg.nah()?.aktion), 'Platz nehmen', warum);
  }
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('hinsetzen, umsehen und auf zwei Wegen aufstehen, wiederholt', async () => {
  const { page } = spiel;
  await zumZugang();
  await warteAufAktion('Platz nehmen');
  const vorher = await fest(), toene = await bankTon();
  await page.keyboard.press('KeyE');
  await sitzt(true);
  const sitzend = await spiel.zustand();
  assert.ok(Math.abs(sitzend.kameraHoehe - 1.2) <= .05, 'Sitzhöhe ' + sitzend.kameraHoehe);
  assert.equal(await bankTon(), toene + 1, 'ein vollständiges Hinsetzen lässt die Bank einmal knarren');
  await warteAufAktion('Aufstehen');

  await page.mouse.move(320, 150);
  await page.mouse.down();
  await page.mouse.move(420, 170, { steps: 3 });
  await page.mouse.up();
  const gedreht = await spiel.zustand();
  assert.ok(Math.abs(gedreht.yaw - sitzend.yaw) > .2 && gedreht.pitch < sitzend.pitch, 'der Blick folgt der Maus');
  assert.equal(gedreht.sitzt, true, 'Umsehen beendet das Sitzen nicht');

  await page.keyboard.press('KeyE');
  await steht();
  assert.deepEqual(await fest(), vorher, 'nach Taste E');
  assert.equal(await bankTon(), toene + 1, 'Aufstehen ist still');

  await setzDich();
  await page.keyboard.down('KeyS');
  await steht();
  await bilder(5);
  assert.deepEqual(await fest(), vorher, 'der Gehimpuls zum Aufstehen ist verbraucht, auch wenn die Taste gedrückt bleibt');
  await page.keyboard.up('KeyS');
  await bilder(2);
  await page.keyboard.down('KeyS');
  await page.waitForFunction(a => Math.hypot(jettenburg.zustand().x - a.x, jettenburg.zustand().z - a.z) > .1, vorher);
  await page.keyboard.up('KeyS');
  assert.equal(await bankTon(), toene + 2);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('abgebrochenes Hinsetzen bleibt still, Pause lässt sitzen, Kartensprung beendet es', async () => {
  const { page } = spiel, toene = await bankTon();
  await zumZugang();
  await warteAufAktion('Platz nehmen');
  await page.evaluate(() => new Promise(fertig => {
    jettenburg.benutze();
    requestAnimationFrame(() => requestAnimationFrame(() => { jettenburg.benutze(); fertig(); }));
  }));
  await steht();
  await bilder(3);
  assert.equal(await bankTon(), toene, 'nach wenigen Bildern abgebrochen: kein Bankton');

  await setzDich();
  assert.equal(await bankTon(), toene + 1);
  await spiel.pausieren();
  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.equal((await spiel.zustand()).sitzt, true, 'die Pause lässt den Sitzenden sitzen');

  await page.evaluate(() => jettenburg.besuche(0));
  const [ziel] = await page.evaluate(() => jettenburg.orte());
  await bilder(2);
  const z = await spiel.zustand();
  assert.deepEqual({ sitzt: z.sitzt, x: z.x, z: z.z, fest: ziel.fest }, { sitzt: false, x: ziel.x, z: ziel.z, fest: false }, 'die Figur steht frei am gewählten Ort');
  assert.ok(z.kameraHoehe > 1.6, 'auf Augenhöhe: ' + z.kameraHoehe);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('mit dem Gamepad aus dem Gehen heraus: der noch gedrückte Stick steht nicht gleich wieder auf', async () => {
  const { page } = spiel;
  const setze = (vor, a = false) => page.evaluate(([y, g]) => {
    window.pad = { connected: true, mapping: 'standard', axes: [0, y, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: g && i === 0, value: +(g && i === 0) })) };
  }, [vor, a]);
  await zumZugang();
  await warteAufAktion('Platz nehmen');
  await setze(-.6, true);
  await page.waitForFunction(() => { const z = jettenburg.zustand(); return z.sitzt && z.kameraHoehe < 1.25; }, null, { timeout: 120000 });
  await setze(-.6);
  await bilder(5);
  assert.equal((await spiel.zustand()).sitzt, true, 'die Figur bleibt sitzen, solange der Stick gehalten wird');
  await setze(0);
  await bilder(3);
  await setze(-.6);
  await steht();
  await page.evaluate(() => { window.pad = null; });
  await bilder(2);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('reduzierte Bewegung: die Kamera sitzt im nächsten Bild', async () => {
  const { page } = spiel;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await zumZugang();
  await warteAufAktion('Platz nehmen');
  // Gelesen wird gleich nach dem ersten Bild, das das Spiel nach dem Tastendruck rechnet.
  const nach = await page.evaluate(() => new Promise(fertig => {
    const vorher = jettenburg.zustand().sceneTime;
    jettenburg.benutze();
    const f = () => { const z = jettenburg.zustand(); if (z.sceneTime > vorher) fertig(z); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }));
  assert.equal(nach.sitzt, true);
  assert.ok(Math.abs(nach.kameraHoehe - 1.2) <= .05);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('Neuladen im Sitzen stellt die Figur vor die Bank, auch der erste Tisch kann der letzte sein', async () => {
  const { page } = spiel;
  assert.equal((await spiel.zustand()).sitzt, true);
  await spiel.neuLaden();
  await spiel.betreten();
  const z = await spiel.zustand();
  assert.equal(z.sitzt, false);
  assert.ok(Math.hypot(z.x - ZUGANG.x, z.z - ZUGANG.z) < .02, 'die Figur steht am Zugang');
  assert.equal(await page.evaluate(() => jettenburg.steheFest()), false, 'und in keinem Hindernis');
  await setzDich();

  // Das laufende Spiel sichert beim Verlassen der Seite. Der untergeschobene Eintrag folgt unmittelbar danach.
  await page.evaluate(text => window.addEventListener('pagehide', () => localStorage.setItem(jettenburg.standSchluessel(), text)), stand([false, true, true]));
  await spiel.neuLaden();
  await spiel.betreten();
  assert.equal(await page.evaluate(() => jettenburg.offeneStationen()), 1, 'der Tisch mit dem Sitzplatz wird zuletzt bedient');
  // Mit dem Rücken zum Becher bleibt der Krug in der üblichen Haltung, statt quer durchs Bild zu springen.
  await page.evaluate(() => jettenburg.versetze({ x: 144.9, z: 54.6, yaw: Math.atan2(144.9 - 146.09, 53.01 - 54.6), pitch: 0 }));
  await page.waitForFunction(() => jettenburg.stationBereit(), null, { timeout: 90000 });
  const hoch = await page.evaluate(() => new Promise(fertig => {
    const werte = [];
    jettenburg.benutze();
    const f = () => { const h = jettenburg.handlung(); if (h.art) { werte.push(h.oben); requestAnimationFrame(f); } else fertig(werte); };
    f();
  }));
  assert.ok(hoch.length > 5 && Math.max(...hoch) < .5, 'Krug und Arm reichen bis ' + Math.max(...hoch));
  await setzDich();
  assert.deepEqual(spiel.protokoll.fehler, []);
});
