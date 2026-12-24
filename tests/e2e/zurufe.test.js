'use strict';
// Zurufe der Leute im laufenden Spiel: eigene Stimme bei Bedarf, Taten sprechen sich herum, Anrempeln, Läuten, Vorrang der Gespräche, fehlende Aufnahme.
// Ein Browser, eine Seite, der Spielstand nach dem Riemen. Utz steht allein auf der Weide, dort redet niemand dazwischen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');
const { AUSRUFE, ausruf } = require('../../src/ausrufe.js');

const ZEIT = { timeout: 120000 }, UTZ = 9;
const stand = { v: 1, settings: { silent: true }, progress: { stage: 3, done: [], player: { x: -86, z: 84, yaw: 0, pitch: 0 },
  reihen: { auftraege: { riemen: { weg: ['angebot', 'spuren', 'lene', 'ersatz', 'haengen', 'fertig'], erledigt: [] } }, schalter: [], dinge: {}, verfolgt: null } } };
let spiel, page;
const ausrufe = () => spiel.protokoll.antworten.map(a => a.pfad).filter(p => /\/a-[a-z-]+\.mp3$/.test(p));
before(async () => {
  spiel = await oeffneOhneBild({ breite: 480, hoehe: 270 });
  page = spiel.page;
  await page.evaluate(text => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, text)); }, JSON.stringify(stand));
  await page.route('**/a-utz-schaefer-gruss.mp3', r => r.fulfill({ status: 404, body: '' }));
  await spiel.neuLaden();
});
after(async () => { await spiel?.schliessen(); });

// Schreibt in jedem Bild mit, wer ruft.
const zeichneAuf = () => page.evaluate(() => {
  window.rufe = [];
  let vorher = null;
  const f = () => {
    const z = jettenburg.zuruf(), { t } = jettenburg.zustand(), art = z && z.person + z.art;
    if (art !== vorher) { vorher = art; if (z) window.rufe.push({ ...z, t }); }
    else if (z?.ton && window.rufe.length) window.rufe.at(-1).ton = true;
    requestAnimationFrame(f);
  };
  f();
});
const rufe = () => page.evaluate(() => window.rufe);
// Stellt die Figur mit etwas Abstand vor jemanden, den Blick auf ihn.
const stelleVor = (name, abstand) => page.evaluate(([n, d]) => {
  const o = jettenburg.leute().find(o => o.name === n);
  for (let w = 0; w < 6.3; w += .4) {
    const x = o.x + Math.sin(w) * d, z = o.z + Math.cos(w) * d;
    jettenburg.versetze({ x, z, yaw: Math.atan2(o.x - x, z - o.z), pitch: 0 });
    if (!jettenburg.steheFest()) return true;
  }
  throw new Error('kein Platz vor ' + n);
}, [name, abstand]);

test('vor dem Startknopf lädt kein Ausruf, danach nur der Nächsten', async () => {
  assert.deepEqual(ausrufe(), []);
  const namen = await page.evaluate(() => jettenburg.leute().map(o => o.name));
  assert.ok(namen.length >= 49, namen.length + ' Leute');
  assert.deepEqual(namen.filter(n => !AUSRUFE[n]), [], 'ohne Stimme');
  await spiel.betreten();
  await zeichneAuf();
  await spiel.spule(10);
  await stelleVor('Utz Schäfer', 6);
  await spiel.warteAufDateien(['assets/audio/a-utz-schaefer-stoss.mp3']);
  assert.ok(new Set(ausrufe()).size <= 16, 'zu viel geladen: ' + ausrufe().length);
});

test('ohne Aufnahme bleibt der Text, und der Nächste kommt trotzdem dran', async () => {
  await stelleVor('Utz Schäfer', 3.6);
  await page.waitForFunction(text => jettenburg.zustand().notice.includes(text), AUSRUFE['Utz Schäfer'].gruss, ZEIT);
  assert.equal(await page.evaluate(() => jettenburg.zuruf()?.ton), false);
  await page.waitForFunction(() => !jettenburg.zuruf(), null, ZEIT);
});

test('eine hängende Aufnahme hält niemanden auf', async () => {
  await page.route('**/a-jodok-haug-*.mp3', () => {});   // Die Antwort kommt nie.
  await page.waitForFunction(() => !jettenburg.zuruf(), null, ZEIT);
  await stelleVor('Jodok Haug', 3);
  await page.waitForFunction(() => { if (!jettenburg.zuruf()) jettenburg.rufe('Jodok Haug', 'gruss'); return jettenburg.zuruf()?.person === 'Jodok Haug'; }, null, ZEIT);
  await page.waitForFunction(text => jettenburg.zustand().notice.includes(text), AUSRUFE['Jodok Haug'].gruss, ZEIT);
  await page.waitForFunction(() => jettenburg.zuruf()?.person !== 'Jodok Haug', null, ZEIT);
  await page.unroute('**/a-jodok-haug-*.mp3');
});

test('wer im Lauf jemanden anrempelt, hört ihn schimpfen, aber nicht zweimal in 20 Sekunden', async () => {
  const stoesse = async () => (await rufe()).filter(r => r.art === 'stoss');
  const renneAn = async () => {
    await stelleVor('Utz Schäfer', 2.6);
    const ab = await page.evaluate(() => jettenburg.zustand().t);
    await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
    await page.waitForFunction(t => jettenburg.zustand().t > t + 2, ab, ZEIT);
    await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  };
  await renneAn();
  await page.waitForFunction(() => window.rufe.some(r => r.art === 'stoss' && r.ton), null, ZEIT);
  await renneAn();
  let alle = await stoesse();
  assert.equal(alle.length, 1, JSON.stringify(alle));
  assert.deepEqual([alle[0].person, alle[0].text], ['Utz Schäfer', AUSRUFE['Utz Schäfer'].stoss]);
  await spiel.spule(21);
  await renneAn();
  await page.waitForFunction(() => window.rufe.filter(r => r.art === 'stoss').length === 2, null, ZEIT);
});

test('Taten sprechen sich herum: erst die Neuigkeit, beim nächsten Mal wieder der gewöhnliche Gruß', async () => {
  const name = 'Lisbeth Lutz', lauf = stand.progress.reihen;
  assert.equal(ausruf(name, 'gruss', { lauf }).art, 'tat');
  const gruss = async art => {
    await page.waitForFunction(() => !jettenburg.zuruf(), null, ZEIT);
    await page.evaluate(() => { window.rufe.length = 0; });
    // Sie geht umher, deshalb Hinstellen und Rufen in einem Zug.
    await page.waitForFunction(([n, a]) => {
      if (window.rufe.some(r => r.person === n && r.art === a && r.ton)) return true;
      const o = jettenburg.leute().find(o => o.name === n);
      jettenburg.versetze({ x: o.x + 1.2, z: o.z });
      if (!jettenburg.zuruf()) jettenburg.rufe(n, 'gruss');
      return false;
    }, [name, art], ZEIT);
    return (await rufe()).filter(r => r.person === name)[0].art;
  };
  assert.equal(await gruss('tat'), 'tat');
  assert.equal(await gruss('gruss'), 'gruss');
});

test('nach dem Läuten antwortet höchstens einer', async () => {
  // Seit der Riemen hält, läutet es von selbst. Redet in der Nähe gerade ein Paar, bleibt es still, dann gilt das nächste Läuten.
  await page.evaluate(() => { window.rufe.length = 0; });
  let antworten = [];
  for (let k = 0; k < 4 && !antworten.length; k++) {
    await stelleVor('Jodok Haug', 5);
    await spiel.spule(301);
    const ab = await page.evaluate(() => jettenburg.zustand().t);
    await page.waitForFunction(t => jettenburg.zustand().t > t + 17, ab, ZEIT);
    antworten = (await rufe()).filter(r => r.art === 'glocke');
  }
  assert.equal(antworten.length, 1, JSON.stringify(await rufe()));
  assert.equal(antworten[0].text, [].concat(AUSRUFE[antworten[0].person].glocke)[0]);
});

test('Fährt der Ochsenkarren vorbei, ruft jemand von selbst etwas dazu', async () => {
  const da = await page.evaluate(() => {
    window.rufe.length = 0;
    jettenburg.versetze({ x: -52, z: -3, yaw: 0, pitch: 0 });
    for (let n = 0; n < 90; n++) { jettenburg.rechne(1); if (jettenburg.ereignis('ochsenkarren')) return true; }
    return false;
  });
  assert.ok(da);
  await page.waitForFunction(() => {
    if (window.rufe.some(r => r.art === 'ochsenkarren')) return true;
    // Neben dem Fuhrmann bleiben, er geht dem Ochsen voraus.
    const o = jettenburg.regie().leute.find(o => o.name === 'Blasius Knapp');
    if (Math.hypot(jettenburg.zustand().x - o.x, jettenburg.zustand().z - o.z) > 5) jettenburg.versetze({ x: o.x + 2.5, z: o.z });
    return false;
  }, null, ZEIT);
});

test('ein Gespräch geht vor: Es beendet den Ruf, und währenddessen ruft niemand', async () => {
  await stelleVor('Utz Schäfer', 1.6);
  await page.waitForFunction(() => { if (!jettenburg.zuruf()) jettenburg.rufe('Utz Schäfer', 'stoss'); return jettenburg.zuruf(); }, null, ZEIT);
  await spiel.beginneGespraech(UTZ);
  const waehrend = await page.evaluate(async () => {
    const vorher = jettenburg.zuruf();
    for (const anlass of ['gruss', 'stoss', 'vorbei']) jettenburg.rufe('Utz Schäfer', anlass);
    jettenburg.rufe('Utz Schäfer', 'ereignis', 'hundkatze');
    await new Promise(f => setTimeout(f, 300));
    return [jettenburg.gespraech().direct, vorher, jettenburg.zuruf()];
  });
  assert.deepEqual(waehrend, [true, null, null]);
  // Danach grüßt das Gegenüber nicht, als wäre man eben erst gekommen.
  await page.evaluate(() => { window.rufe.length = 0; });
  await page.waitForFunction(() => { if (jettenburg.gespraech().direct) jettenburg.ueberspringe(); return !jettenburg.gespraech().direct && !jettenburg.zustand().film; }, null, ZEIT);
  await stelleVor('Utz Schäfer', 3);
  const ab = await page.evaluate(() => jettenburg.zustand().t);
  await page.waitForFunction(t => jettenburg.zustand().t > t + 9, ab, ZEIT);
  assert.deepEqual((await rufe()).filter(r => r.person === 'Utz Schäfer'), []);
  assert.deepEqual(spiel.protokoll.fehler.filter(f => !/404/.test(f)), []);
});
