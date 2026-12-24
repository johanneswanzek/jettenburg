'use strict';
// Questreihe „Die Gans, die Jettenburg fraß“: zwei Aufträge in beiden Reihenfolgen, Vorgeschichte und Wahl ändern das Ende.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { AUFTRAEGE } = require('../../src/auftragsdaten.js');
const { oeffneOhneBild } = require('./harness.js');

const [ELSBETH, VEIT, LENE, VELTIN] = [3, 4, 5, 7];
const FINALE = AUFTRAEGE.flatMap(a => a.stufen).length;
let spiel;
before(async () => { spiel = await oeffneOhneBild({ kerne: 4 }); });
after(async () => { await spiel?.schliessen(); });

const reihen = () => spiel.page.evaluate(() => jettenburg.reihen());
const gans = () => spiel.page.evaluate(() => jettenburg.gans());
const federn = () => spiel.page.evaluate(() => jettenburg.tasche().dinge.gaensefeder);
const ALLE = [true, true, true], KEINER = [false, false, false];
// Zieht an einer Schnur und liefert den kleinsten und größten Stand des Schnabels.
async function zieheSchnur(k) {
  await spiel.tueAmOrt('gansmaul', k);
  return spiel.page.evaluate(() => new Promise(fertig => {
    const ab = jettenburg.zustand().sceneTime, werte = [];
    const sieh = () => { werte.push(jettenburg.gans().auf); jettenburg.zustand().sceneTime - ab < 1.5 ? requestAnimationFrame(sieh) : fertig([Math.min(...werte), Math.max(...werte), werte.at(-1)]); };
    sieh();
  }));
}
async function vorDenRing() {
  await spiel.page.evaluate(() => jettenburg.versetze({ x: -21.8, z: -33.16, yaw: 1.946, pitch: 0 }));
  await spiel.page.waitForFunction(() => jettenburg.nah()?.aktion === 'Die Gans spielen', null, { timeout: 90000 });
}
// Der Stand gilt schon beim Druck auf die Taste, zu sehen sind die Hüte erst, wenn die Gans die Häuser wieder hergibt.
async function spieleGans() {
  const { bild, huete } = await spiel.page.evaluate(() => { jettenburg.benutze(); return jettenburg.gans(); });
  await spiel.page.waitForFunction(() => jettenburg.gans().haeuser.every(h => !h), null, { timeout: 90000, polling: 'raf' });
  assert.deepEqual((await gans()).huete, KEINER);
  await spiel.page.waitForFunction(() => { const g = jettenburg.gans(); return g.haeuser.every(Boolean) && g.auf === .4; }, null, { timeout: 90000 });
  return { bild, huete };
}
// Greift zu und sieht sich zwei Sekunden lang jedes Bild an: alle verschiedenen Lagen in ihrer Reihenfolge.
const sieheZu = () => spiel.page.evaluate(() => new Promise(fertig => {
  jettenburg.benutze();
  const gesehen = new Set(), ab = jettenburg.zustand().sceneTime;
  const sieh = () => { const { auf, haeuser, huete } = jettenburg.gans(); gesehen.add(JSON.stringify([auf, haeuser, huete])); jettenburg.zustand().sceneTime - ab < 2 ? requestAnimationFrame(sieh) : fertig([...gesehen]); };
  sieh();
}));
const enthaelt = (texte, teil) => assert.ok(texte.some(t => t.includes(teil)), '„' + teil + '“ fehlt in: ' + texte.join(' | '));
async function beginneMit(auftraege, schalter = []) {
  const fertig = Object.fromEntries(auftraege.map(a => a.split(':')).map(([id, stufe = 'fertig']) => [id, { weg: ['angebot', stufe], erledigt: [] }]));
  const stand = { v: 1, settings: { silent: true }, progress: { stage: FINALE, done: [], player: { x: -36, z: -14, yaw: 0, pitch: 0 }, reihen: { auftraege: fertig, schalter, dinge: {}, verfolgt: null } } };
  await spiel.page.evaluate(text => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, text)); }, JSON.stringify(stand));
  await spiel.neuLaden();
  await spiel.betreten();
}

test('erst Lene, dann Veit: Backhaus, heller Faden, Hut für alle', async () => {
  await beginneMit(['reifen', 'sack', 'probe'], ['veltin-still']);
  assert.ok(!(await reihen()).angebote.includes('gansspiel'));
  assert.equal((await gans()).sichtbar, false, 'vor dem ersten Gespräch hängt nichts am Stand');
  enthaelt(await spiel.fuehreGespraech(LENE), 'unser ganzes Dorf verschluckt');
  await spiel.tueAmOrt('gansbild', 1);
  await spiel.tueAmOrt('gansbild', 0);
  enthaelt(await spiel.fuehreGespraech(LENE, 0), 'eine Ofentür drauf');
  assert.ok(!(await reihen()).angebote.includes('gansspiel'), 'Elsbeth wartet auf den Schnabel');
  await spiel.fuehreGespraech(VEIT);
  assert.equal((await gans()).ring, false, 'der Ring hängt erst, wenn gespielt wird');
  const [, weit, danach] = await zieheSchnur(1);
  assert.ok(weit > .7 && Math.abs(danach - .4) < .01, 'die helle Schnur öffnet: ' + weit + ', ' + danach);
  enthaelt(await spiel.fuehreGespraech(VEIT, 1), 'Jetzt sieht er sauber aus');
  enthaelt(await spiel.fuehreGespraech(ELSBETH, 1), 'Soll es jetzt die Gans verraten');
  await vorDenRing();
  const beginn = await spieleGans();
  assert.deepEqual([beginn.bild.huete, beginn.huete], [true, KEINER], 'vor dem ersten Stück trägt kein Haus einen Hut');
  assert.deepEqual((await gans()).huete, ALLE);
  const ende = await spiel.fuehreGespraech(LENE);
  enthaelt(ende, 'stecken geblieben'); enthaelt(ende, 'jeder hat seinen Hut gesucht');
  enthaelt(await spiel.fuehreGespraech(VELTIN), 'Ein Hut für jedes Haus');
  const bild = await gans(), { sparsam } = await spiel.page.evaluate(() => jettenburg.fassung());
  assert.equal(sparsam, true);
  assert.ok(bild.netze <= 12 && bild.dreiecke <= 6000, bild.netze + ' Netze, ' + bild.dreiecke + ' Dreiecke');
  assert.deepEqual([bild.bild.haus, bild.huete, bild.bild.klotz], ['backhaus', [true, true, true], false]);
  await spiel.neuLaden();
  assert.deepEqual((await gans()).bild, bild.bild, 'nach dem Neuladen hängt dasselbe Bild');
  await spiel.betreten();
  assert.equal(await federn(), 1);
  await vorDenRing();
  await spieleGans();
  assert.deepEqual((await gans()).huete, ALLE);
  // Steht Lene am Stand, gilt trotzdem der Ring, solange man ihn genau ansieht.
  const lene = await spiel.page.evaluate(() => {
    for (let s = 0; s < 120; s++) {
      const p = jettenburg.personen()[5];
      if (Math.hypot(p.x + 19.24, p.z + 31.6) < 2.6) return true;
      jettenburg.rechne(1);
    }
    return false;
  });
  assert.ok(lene, 'Lene kommt an ihren Stand');
  await spiel.page.evaluate(() => jettenburg.versetze({ x: -21.8, z: -31.6, yaw: Math.PI / 2, pitch: 0 }));
  await spiel.page.evaluate(() => new Promise(fertig => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(fertig)))));
  assert.equal(await spiel.page.evaluate(() => jettenburg.nah()?.aktion), 'Die Gans spielen', 'der Ring geht vor, wenn man ihn ansieht');
  assert.equal(await federn(), 1, 'nochmaliges Spielen gibt keine zweite Feder');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('erst Veit, dann Lene: Ochsen, rote Schnur, Veltin bleibt der Narr', async () => {
  await beginneMit(['riemen', 'besuch', 'burg', 'sack', 'probe'], ['veltin-laut', 'jodok-lene', 'lene-mut']);
  await spiel.fuehreGespraech(VEIT);
  await spiel.fuehreGespraech(LENE);
  const [eng, , danach] = await zieheSchnur(0);
  assert.ok(eng < .2 && Math.abs(danach - .4) < .01, 'die rote Schnur schließt: ' + eng + ', ' + danach);
  enthaelt(await spiel.fuehreGespraech(VEIT, 0), 'Drei Schnäbel sind schon hin');
  await spiel.tueAmOrt('gansbild', 0);
  await spiel.tueAmOrt('gansbild', 1);
  enthaelt(await spiel.fuehreGespraech(LENE, 1), 'Mit Hörnern');
  enthaelt(await spiel.fuehreGespraech(ELSBETH, 0), 'auch noch der Narr sein');
  await spiel.tueAmOrt('gansspiel', 0);
  enthaelt(await spiel.fuehreGespraech(LENE), 'den Hut in der Hand');
  const schluss = await gans();
  assert.deepEqual([schluss.bild.haus, schluss.bild.hut, schluss.huete, schluss.bild.klotz], ['ochsen', true, KEINER, true]);
  enthaelt(await spiel.fuehreGespraech(VELTIN), 'schnattern mir nach');
  enthaelt([...await spiel.fuehreGespraech(LENE), ...await spiel.fuehreGespraech(LENE)], 'Ein Altartuch soll ich weben');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('alter Spielstand ohne diese Reihe, volle Fassung und reduzierte Bewegung', async () => {
  await spiel.schliessen();
  spiel = await oeffneOhneBild({ kerne: 8 });
  await beginneMit([]);
  const leer = await gans(), { angebote } = await reihen();
  assert.deepEqual([leer.sichtbar, leer.netze], [false, 0], 'am Stand hängt nichts');
  assert.ok(!angebote.includes('gansbild') && !angebote.includes('gansmaul'), 'ohne die Wasserprobe gibt es kein Angebot');
  // Das erste Stück bei reduzierter Bewegung: Mit dem Griff an den Ring sitzen die Hüte, sonst rührt sich nichts.
  await spiel.page.emulateMedia({ reducedMotion: 'reduce' });
  await beginneMit(['reifen', 'sack', 'probe', 'gansbild', 'gansmaul', 'gansspiel:buehne'], ['veltin-still', 'gans-ochsen', 'gans-alle']);
  await vorDenRing();
  const erstes = await sieheZu();
  assert.equal(erstes.at(-1), JSON.stringify([.4, ALLE, ALLE]));
  assert.ok(erstes.every(l => l === JSON.stringify([.4, ALLE, KEINER]) || l === erstes.at(-1)), erstes.join(' '));
  await beginneMit(['reifen', 'sack', 'probe', 'gansbild', 'gansmaul', 'gansspiel'], ['veltin-still', 'gans-ochsen', 'gans-alle', 'gans-gezeigt']);
  await vorDenRing();
  const voll = await gans();
  assert.equal((await spiel.page.evaluate(() => jettenburg.fassung())).sparsam, false);
  assert.ok(voll.netze <= 12 && voll.dreiecke <= 12000, voll.netze + ' Netze, ' + voll.dreiecke + ' Dreiecke');
  assert.deepEqual(await sieheZu(), [JSON.stringify([.4, ALLE, ALLE])], 'das Schlussbild steht, nichts rührt sich');
  // Mitten im Stück neu geladen: Das Schlussbild hängt, nichts läuft weiter.
  await spiel.page.emulateMedia({ reducedMotion: 'no-preference' });
  await vorDenRing();
  await spiel.page.evaluate(() => jettenburg.benutze());
  await spiel.page.waitForFunction(() => !jettenburg.gans().haeuser[0], null, { timeout: 90000, polling: 'raf' });
  await spiel.neuLaden();
  await spiel.betreten();
  const neu = await gans();
  assert.deepEqual([neu.auf, neu.haeuser, neu.huete], [.4, ALLE, ALLE]);
  assert.deepEqual(spiel.protokoll.fehler, []);
});
