'use strict';
// Der Tag vergeht von selbst, die Uhr steht im Gespräch und in der Pause, abends geht in den Fenstern Licht an,
// und ein fehlendes Himmelsbild hält den Tag nicht auf.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, kerne: 4, uhrLaeuft: true }); });
after(async () => { await spiel?.schliessen(); });
const uhr = () => spiel.page.evaluate(() => jettenburg.uhr());

// Verlangt sind 60 Minuten für alle vier Tageszeiten. Es genügen 40, und der Test bleibt kurz.
test('40 Minuten Spielzeit bringen alle vier Tageszeiten und den nächsten Tag', async () => {
  const { page } = spiel;
  const start = await uhr();
  assert.deepEqual([start.tag, start.stunde, start.laeuft], [1, 10, false], 'vor dem Betreten steht die Uhr auf 10 Uhr');
  await spiel.betreten();
  assert.equal((await uhr()).laeuft, true);
  const folge = ['nachmittag'];
  for (let minute = 0; minute < 40; minute++) {
    const name = await page.evaluate(() => { jettenburg.rechne(60); return jettenburg.licht().name; });
    if (name !== folge.at(-1)) folge.push(name);
  }
  assert.deepEqual(folge.slice(0, 5), ['nachmittag', 'abend', 'nacht', 'morgen', 'nachmittag']);
  const ende = await uhr();
  assert.ok(ende.tag === 2 && ende.stunde > 11 && ende.stunde < 11.5, 'ein Tag dauert rund 37 Minuten: ' + ende.tag + ', ' + ende.stunde);
});

test('im Gespräch, in der Pause und bei fester Lichtwahl steht die Uhr, im Spielstand geht sie weiter', async () => {
  const { page } = spiel;
  await page.evaluate(() => jettenburg.stelleUhr(12, 3, true));
  // Vergleicht die Uhr vor und nach einer halben Minute Rechnung im selben Aufruf.
  const rueckt = () => page.evaluate(() => { const vorher = jettenburg.uhr(); jettenburg.rechne(30); const nachher = jettenburg.uhr(); return { laeuft: vorher.laeuft, um: nachher.stunde - vorher.stunde }; });
  const lauf = await rueckt();
  assert.ok(lauf.laeuft && Math.abs(lauf.um - .25) < 1e-6, 'zwei Minuten sind eine Stunde: ' + lauf.um);
  await spiel.beginneGespraech(0);
  assert.deepEqual(await rueckt(), { laeuft: false, um: 0 }, 'Gespräch');
  await page.evaluate(() => jettenburg.ueberspringe());
  await spiel.stelle('licht', 'nacht');
  assert.deepEqual(await rueckt(), { laeuft: false, um: 0 }, 'feste Wahl');
  await spiel.stelle('licht', 'geschichte');
  await spiel.pausieren();
  assert.deepEqual(await rueckt(), { laeuft: false, um: 0 }, 'Pause');
  const { tag, stunde } = await uhr();
  await spiel.neuLaden();
  const danach = await uhr();
  assert.equal(danach.tag, tag);
  assert.ok(Math.abs(danach.stunde - stunde) < .006, 'geladen: ' + danach.stunde + ' statt ' + stunde);
});

test('abends leuchten 50 bis 70 Prozent der Fenster, mittags keines', async () => {
  const lichter = stunde => spiel.page.evaluate(h => { jettenburg.stelleUhr(h); return jettenburg.fensterlichter(); }, stunde);
  const abend = await lichter(20.5), mittag = await lichter(13), nacht = await lichter(3);
  assert.ok(abend.zahl > 100, 'Fenster gefunden: ' + abend.zahl);
  assert.ok(abend.hell / abend.zahl > .5 && abend.hell / abend.zahl < .7, abend.hell + ' von ' + abend.zahl);
  assert.equal(mittag.hell, 0);
  assert.ok(nacht.hell > 0 && nacht.hell < abend.hell / 3, 'tief in der Nacht brennt nur noch wenig: ' + nacht.hell);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('lädt das Nachtbild nicht, läuft der Tag ohne Fehler weiter', async () => {
  const { page } = spiel;
  await page.route('**/himmel_nacht.webp', route => route.abort());
  await spiel.neuLaden();
  await spiel.betreten();
  await page.evaluate(() => jettenburg.stelleUhr(21, 1, true));
  await page.waitForFunction(() => jettenburg.himmelBereit(), null, { timeout: 60000 });
  // Über das Ende des Übergangs in die Nacht und weiter bis zum Morgen.
  const folge = [];
  for (let i = 0; i < 8; i++) folge.push(await page.evaluate(() => { jettenburg.rechne(60); return { name: jettenburg.licht().name, bild: jettenburg.luft().bild }; }));
  assert.ok(folge.some(o => o.name === 'nacht') && folge.at(-1).name === 'morgen', folge.map(o => o.name).join());
  assert.ok(folge.every(o => o.bild && !o.bild.startsWith('himmel_nacht')), 'der alte Himmel bleibt stehen');
  assert.ok(spiel.protokoll.fehlgeschlagen.some(o => o.pfad.endsWith('himmel_nacht.webp')), 'das Bild wurde angefragt');
  // Weg und zurück, solange das Bild als fehlend gilt. Ist das Netz wieder da, kommt der Nachthimmel von selbst nach.
  await page.evaluate(() => jettenburg.setzeLicht('nacht'));
  await page.waitForFunction(() => jettenburg.himmelBereit(), null, { timeout: 60000 });
  await page.evaluate(() => { jettenburg.setzeLicht('nachmittag'); jettenburg.setzeLicht('nacht'); });
  await page.unroute('**/himmel_nacht.webp');
  await page.waitForFunction(() => jettenburg.himmelBereit() && jettenburg.luft().bild.startsWith('himmel_nacht'), null, { timeout: 90000 });
  assert.deepEqual(spiel.protokoll.fehler.filter(f => !f.includes('Failed to load resource')), []);
});
