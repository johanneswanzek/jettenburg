'use strict';
// Jede Handlung antwortet sichtbar binnen 100 ms Spielzeit, und nichts bleibt in der Hand, wenn etwas dazwischenkommt.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');
const { STUFEN } = require('../../src/auftragsdaten.js');
const { NEBEN } = require('../../src/reihen.js');

let spiel;
before(async () => { spiel = await oeffneSpiel(); await spiel.betreten(); });
after(() => spiel?.schliessen());

const HANDLUNGEN = [['pfluecken', 'bachminze'], ['aufnehmen', 'apfel'], ['schoepfen', 'minzkrug'], ['ausschenken', 'minzkrug'], ['geben', 'brotlaib'], ['nehmen', 'leinen'],
  ['gruessen', null], ['klopfen', null], ['werfen', 'kiesel'], ['zeichnen', 'kohle'], ['abstuetzen', null], ['schiessen', null]];
const handlung = () => spiel.page.evaluate(() => jettenburg.handlung());
const minze = () => spiel.page.evaluate(() => jettenburg.stationenSichtbar().minze);
// Stellt die Figur vor den nächsten Strauch Minze, bis das Spiel ihn anbietet.
async function vorDieMinze() {
  await spiel.page.evaluate(() => jettenburg.stelleVorStation());
  await spiel.page.waitForFunction(() => jettenburg.stationBereit(), null, { timeout: 120000 });
}

test('alle zwölf Handlungen sind nach 100 ms Spielzeit im Bild', async () => {
  for (const [art, ding] of HANDLUNGEN) {
    const h = await spiel.page.evaluate(([a, d]) => { jettenburg.spieleHandlung(a, d, .1); return jettenburg.handlung(); }, [art, ding]);
    assert.equal(h.art, art);
    assert.ok(h.oben > -.95, art + ' ist nach 100 ms nicht zu sehen: ' + JSON.stringify(h));
  }
});

test('was ein Auftrag gibt oder nimmt, liegt sichtbar in der Hand', async () => {
  // Auch die Dinge in Antworten: Deshalb sucht der Test die Felder in der ganzen Tabelle.
  const dinge = new Set();
  const sammle = o => { for (const [k, w] of Object.entries(o ?? {})) if (k === 'gibt' || k === 'nimmt' || k === 'jeStation') Object.keys(w ?? {}).forEach(d => dinge.add(d)); else if (k === 'greift') dinge.add(w); else if (w && typeof w === 'object') sammle(w); };
  sammle(STUFEN); sammle(NEBEN);
  assert.ok(dinge.size > 10);
  await spiel.page.waitForFunction(() => jettenburg.handformen().includes('wirtsmesser'), null, { timeout: 90000 });
  const formen = await spiel.page.evaluate(() => jettenburg.handformen());
  assert.deepEqual([...dinge].filter(d => !formen.includes(d)), []);
});

test('Taste E: Der Stand gilt sofort, die Hand kommt, die Minze verschwindet erst beim Griff', async () => {
  await spiel.spieleBis(4);
  await vorDieMinze();
  const erste = await spiel.page.evaluate(() => new Promise(fertig => {
    const vorher = jettenburg.zustand().t;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    const gleich = { offen: jettenburg.offeneStationen(), minze: jettenburg.stationenSichtbar().minze.filter(Boolean).length };
    const schau = () => { const h = jettenburg.handlung(); h.sichtbar ? fertig({ gleich, nach: jettenburg.zustand().t - vorher, art: h.art }) : requestAnimationFrame(schau); };
    requestAnimationFrame(schau);
  }));
  assert.deepEqual(erste.gleich, { offen: 2, minze: 3 });
  assert.equal(erste.art, 'pfluecken');
  assert.ok(erste.nach <= .1, 'die Hand erscheint nach ' + erste.nach + ' s');
  // Im selben Bild lesen: Auf einem langsamen Rechner ist der Griff sonst schon vorbei.
  const griff = await (await spiel.page.waitForFunction(() => {
    const h = jettenburg.handlung();
    return h.kontakt && { ding: h.ding, minze: jettenburg.stationenSichtbar().minze.filter(Boolean).length };
  }, null, { timeout: 120000, polling: 'raf' })).jsonValue();
  assert.deepEqual(griff, { ding: 'bachminze', minze: 2 });
});

test('Pause mitten im Griff: Die Hand ist leer, die Welt stimmt mit dem Stand überein', async () => {
  await vorDieMinze();
  await spiel.page.evaluate(() => {
    jettenburg.benutze();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  });
  const h = await handlung();
  assert.deepEqual([h.art, h.sichtbar, h.ding, h.folgt], [null, false, null, 0]);
  assert.equal((await minze()).filter(Boolean).length, 1);
  assert.equal(await spiel.page.evaluate(() => jettenburg.offeneStationen()), 1);
  await spiel.page.click('#start');
  await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
  assert.equal((await handlung()).sichtbar, false);
});

test('Gespräch mitten im Griff: Kein Ding schwebt durch das Nahbild, danach geht die Ware von Hand zu Hand', async () => {
  await spiel.erledigeStationen();
  assert.equal((await spiel.zustand()).stage, 5);
  await spiel.sprichMit(5);
  // Veit gibt den Keil. Solange er spricht, ist keine Hand im Bild.
  const { page } = spiel;
  await page.evaluate(() => jettenburg.spieleHandlung('geben', 'brotlaib', .2));
  await spiel.beginneGespraech(4);
  const waehrend = await handlung();
  assert.deepEqual([waehrend.art, waehrend.sichtbar, waehrend.ding], [null, false, null]);
  await page.evaluate(() => jettenburg.ueberspringe());
  await page.waitForFunction(() => jettenburg.handlung().ding === 'eichenkeil', null, { timeout: 120000, polling: 'raf' });
  assert.equal((await handlung()).art, 'nehmen');
  await page.waitForFunction(() => !jettenburg.handlung().art, null, { timeout: 120000 });
  assert.equal((await handlung()).sichtbar, false);
});

test('ein etwas zu früher Druck gilt, sobald die Person in Reichweite ist', async () => {
  const { page } = spiel;
  await page.waitForFunction(() => !jettenburg.zustand().film);
  // Freies Feld ohne jemanden in der Nähe.
  await page.evaluate(() => jettenburg.versetze({ x: 100, z: 200, yaw: 0, pitch: 0 }));
  await page.waitForFunction(() => !jettenburg.nah());
  const gesprochen = await page.evaluate(() => new Promise(fertig => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
    jettenburg.stelleVorPerson(3);
    const ab = jettenburg.zustand().t;
    const schau = () => jettenburg.gespraech().direct ? fertig(true) : jettenburg.zustand().t - ab > .5 ? fertig(false) : requestAnimationFrame(schau);
    requestAnimationFrame(schau);
  }));
  assert.equal(gesprochen, true);
  await page.waitForFunction(() => !document.querySelector('.gedrueckt, .nichts'), null, { timeout: 120000 });
  await page.evaluate(() => jettenburg.ueberspringe());
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Anklopfen und Steine werfen werden angeboten, wo es eine Tür und einen Bach gibt', async () => {
  const { page } = spiel;
  await page.waitForFunction(() => !jettenburg.zustand().film);
  const vor = async (lage, aktion) => {
    await page.evaluate(o => jettenburg.versetze(o), lage);
    await page.waitForFunction(a => jettenburg.nah()?.aktion === a, aktion, { timeout: 120000 });
    await page.keyboard.press('KeyE');
  };
  await vor({ x: -20.14, z: 7.88, yaw: -2.13, pitch: 0 }, 'Anklopfen');
  await page.waitForFunction(() => jettenburg.handlung().art === 'klopfen', null, { timeout: 120000, polling: 'raf' });
  // Die Figur hält .285 m Abstand zu Wänden. Weiter reicht auch die ausgestreckte Hand nicht, sonst steckte sie in der Tür.
  for (const zeit of [.1, .26, .45, .64]) {
    const vor = await page.evaluate(z => { jettenburg.spieleHandlung('klopfen', null, z); return jettenburg.handlung().vor; }, zeit);
    assert.ok(vor > .1 && vor < .285, 'die Hand ragt ' + vor + ' m vor das Auge');
  }
  await page.waitForFunction(() => !jettenburg.handlung().art, null, { timeout: 120000 });
  await page.waitForFunction(() => jettenburg.nah()?.aktion === 'Anklopfen', null, { timeout: 120000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => /öffnet|zu\.|still|kommt/.test(document.getElementById('tip').textContent), null, { timeout: 120000 });
  await vor({ x: -125, z: 94, yaw: 2.77, pitch: -.35 }, 'Stein werfen');
  await page.waitForFunction(() => jettenburg.handlung().stein, null, { timeout: 120000, polling: 'raf' });
  assert.deepEqual(spiel.protokoll.fehler, []);
});
