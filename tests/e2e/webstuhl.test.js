'use strict';
// Lenes Webstuhl: Der lose Keil schlägt nach, bis Lene den Eichenkeil hat. Eine eigene Datei, weil jeder Schlag gerenderte Bilder kostet
// und spielstand.test.js sonst im CI das Zeitlimit je Datei reißt.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 }); });
after(async () => { await spiel?.schliessen(); });

test('Lenes Webstuhl klappert bis zur Reparatur nach, danach auch nach dem Neuladen nicht mehr', async () => {
  const { page } = spiel;
  const stand = '{"v":1,"settings":{},"progress":{"stage":7,"done":[],"player":{"x":-22.6,"z":-31.6,"yaw":1.57,"pitch":0}}}';
  // Beim Verlassen sichert das Spiel seinen eigenen Stand. Der untergeschobene folgt unmittelbar danach.
  await page.evaluate(text => window.addEventListener('pagehide', () => localStorage.setItem(jettenburg.standSchluessel(), text)), stand);
  const webstuhl = () => page.evaluate(() => jettenburg.webstuhl());
  // Stellt die Spieluhr auf t. Lene arbeitet von 15 bis 43 und von 103 bis 144 Sekunden an ihrem Platz, die übrige Zeit ist sie unterwegs.
  const stelleUhr = t => page.evaluate(ziel => jettenburg.spule(ziel - jettenburg.zustand().t), t);
  // Lässt die Uhr je Bild gut .1 Sekunden schneller laufen, bis n Anschläge gefallen oder s Sekunden Spielzeit vergangen sind.
  // Liefert die Spielzeit jedes Anschlags und den Zuwachs beider Zähler.
  const lausche = (n, s) => page.evaluate(([n, s]) => new Promise(fertig => {
    const anfang = jettenburg.webstuhl(), ab = jettenburg.zustand().t, zeiten = [];
    let zuletzt = anfang.anschlaege;
    const schau = () => {
      const { anschlaege, nachschlaege } = jettenburg.webstuhl(), { t } = jettenburg.zustand();
      if (anschlaege > zuletzt) zeiten.push(t);
      zuletzt = anschlaege;
      if (zeiten.length >= n || t - ab >= s) return fertig({ zeiten, anschlaege: anschlaege - anfang.anschlaege, nachschlaege: nachschlaege - anfang.nachschlaege });
      jettenburg.spule(.12);
      requestAnimationFrame(schau);
    };
    requestAnimationFrame(schau);
  }), [n, s]);

  await spiel.neuLaden();
  await spiel.betreten();
  assert.equal((await spiel.zustand()).stage, 7, 'der untergeschobene Stand gilt');
  assert.deepEqual(await webstuhl(), { fest: false, anschlaege: 0, nachschlaege: 0 });
  await stelleUhr(16);
  const vorher = await lausche(3, 12);
  assert.deepEqual([vorher.anschlaege, vorher.nachschlaege], [3, 3], 'auf jeden Anschlag folgt ein Nachschlag');

  // Wer weiter als zwölf Meter weg steht, löst nichts aus. Dasselbe Zeitfenster bringt aus der Nähe Schläge.
  await stelleUhr(104);
  await page.evaluate(() => jettenburg.versetze({ x: -33.5 }));
  await lausche(0, 0);   // Ein Bild, damit Lenes Abstand zum neuen Standort gilt.
  assert.equal((await lausche(1, 4)).anschlaege, 0, 'zu weit weg');
  await page.evaluate(() => jettenburg.versetze({ x: -22.6 }));
  assert.equal((await lausche(1, 4)).nachschlaege, 1, 'wieder in der Nähe');
  await spiel.pausieren();
  const angehalten = await webstuhl();
  // Acht Bilder, in denen die Uhr mehr als eine Periode vorrückt. Ohne die Pause fiele dabei ein Schlag.
  await page.evaluate(() => new Promise(fertig => { let n = 0; const schau = () => { jettenburg.spule(.3); if (++n < 8) requestAnimationFrame(schau); else fertig(); }; schau(); }));
  assert.deepEqual(await webstuhl(), angehalten, 'die Pause hält den Webstuhl an');
  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);

  // Übergabe des Keils. Lene hält einmal inne, dann geht die Arbeit im alten Takt weiter, ohne Nachschlag.
  await stelleUhr(104);
  await spiel.beginneGespraech(5);
  const uebergabe = await page.evaluate(() => { jettenburg.ueberspringe(); return jettenburg.zustand().t; });
  assert.equal((await spiel.zustand()).stage, 8);
  assert.equal((await webstuhl()).fest, true);
  const nachher = await lausche(3, 12);
  assert.deepEqual([nachher.anschlaege, nachher.nachschlaege], [3, 0], 'nach der Reparatur fehlt der Nachschlag');
  const [erster, zweiter, dritter] = nachher.zeiten.map(t => t - uebergabe);
  assert.ok(erster >= 2.6 && erster < 2.6 + 1.775 + .25, 'Lene ruht rund 2,6 Sekunden, der erste Schlag fällt nach ' + erster);
  assert.ok(zweiter - erster < 2.1 && dritter - zweiter < 2.1, 'sie hält nur einmal inne: ' + nachher.zeiten);

  await spiel.neuLaden();
  await spiel.betreten();
  assert.equal((await webstuhl()).fest, true, 'die Reparatur übersteht das Neuladen');
  await stelleUhr(16);
  await page.evaluate(() => jettenburg.versetze({ x: -22.6, z: -31.6 }));
  const geladen = await lausche(2, 12);
  assert.deepEqual([geladen.anschlaege, geladen.nachschlaege], [2, 0], 'auch nach dem Neuladen kein Nachschlag');

  await spiel.pausieren();
  await page.click('#fresh');
  await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.equal((await webstuhl()).fest, false, 'ein neuer Spielstand löst den Keil wieder');
  await stelleUhr(104);
  await page.evaluate(() => jettenburg.versetze({ x: -22.6, z: -31.6 }));
  const neu = await lausche(2, 12);
  assert.deepEqual([neu.anschlaege, neu.nachschlaege], [2, 2], 'und der Nachschlag ist zurück');
  assert.deepEqual(spiel.protokoll.fehler, []);
});
