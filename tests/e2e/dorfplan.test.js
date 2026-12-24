'use strict';
// Dorfplan, kleine Karte und Zeichen über den Leuten zeigen die Ziele aller offenen Aufträge, und jeder lässt sich dort verfolgen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

const [JAKOB, VEIT, WIRTIN] = [1, 4, 6];
const BREIT = { width: 1280, height: 720 }, HOCH = { width: 390, height: 844 }, QUER = { width: 844, height: 390 };
const REIFEN = { weg: ['angebot', 'ruten'], erledigt: [] }, SACK = { weg: ['angebot', 'fragen'], erledigt: [] }, RIEMEN = { weg: ['angebot', 'spuren'], erledigt: [] };
let spiel, ersterStart;
const bilder = [];
before(async () => {
  spiel = await oeffneOhneBild({ breite: BREIT.width, hoehe: BREIT.height });
  spiel.page.on('request', r => { if (/plan_[\w-]+\.webp/.test(r.url())) bilder.push(r.url()); });
  ersterStart = spiel.protokoll.antworten.filter(a => /plan_/.test(a.pfad)).length;
});
after(async () => { await spiel?.schliessen(); });

const plan = () => spiel.page.evaluate(() => jettenburg.dorfplan());
const nummern = marken => [...new Set(marken.flatMap(m => m.nummern))].sort((a, b) => a - b);
const lauf = (auftraege, verfolgt = null, schalter = []) => ({ auftraege, schalter, verfolgt });
async function beginneBei(stufe, reihen, spieler = {}) {
  const text = JSON.stringify({ v: 1, progress: { stage: stufe, done: [], player: { x: -36, z: -14, yaw: 0, pitch: 0, ...spieler }, ...(reihen ? { reihen } : {}) }, settings: { silent: true } });
  // Beim Verlassen sichert das Spiel noch einmal. Der gewünschte Stand muss deshalb als letzter geschrieben werden.
  await spiel.page.evaluate(t => { const schluessel = jettenburg.standSchluessel(); addEventListener('pagehide', () => localStorage.setItem(schluessel, t)); }, text);
  await spiel.neuLaden();
  await spiel.betreten();
}
async function oeffnePlan() {
  await spiel.page.keyboard.press('KeyM');
  await spiel.page.waitForFunction(() => document.getElementById('atlas').open);
}
async function schliessePlan() {
  await spiel.page.click('#atlas .close');
  await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
}
// Die kleine Karte zeichnet höchstens alle 99 ms.
const miniNeu = () => spiel.page.evaluate(async () => { const ab = performance.now(); while (performance.now() - ab < 250) await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); return jettenburg.dorfplan(); });

test('Jeder offene Auftrag steht auf dem Plan', async () => {
  const { page } = spiel;
  assert.equal(ersterStart, 0, 'vor dem Öffnen lädt kein Holzschnitt');
  await beginneBei(4, lauf({ reifen: REIFEN, sack: SACK, riemen: RIEMEN }, 'riemen'));
  const { mini } = await miniNeu();
  assert.deepEqual(mini.map(m => m.nr), [1, 2, 3], 'die kleine Karte zeigt alle außer dem verfolgten, auch 130 m entfernte');
  for (const { x, y } of mini) assert.ok(Math.hypot(x, y) > 39.9 && Math.hypot(x, y) < 118.1);
  assert.deepEqual(bilder, []);

  await page.click('#miniPlan');
  await page.waitForFunction(() => document.getElementById('atlas').open);
  assert.equal(await page.locator('#planAuftraege button').count(), 4);
  assert.match(await page.locator('#planAuftraege').textContent(), /Weiden am Hollbach · 5 Stellen · \d+ m südwestlich/);
  assert.match(await page.locator('#planAuftraege').textContent(), /Elsbeth Krämer.* · freiwillig/);
  for (const massstab of ['nah', 'ganz']) {
    const p = await plan();
    assert.deepEqual(nummern(p.marken), [1, 2, 3, 4], massstab);
    assert.equal(p.breite, await page.evaluate(() => document.getElementById('plan').clientWidth));
    await page.click('#zoomPlan');
  }
  assert.equal(new Set(bilder).size, 1, 'genau ein Holzschnitt');
  await page.waitForFunction(() => document.querySelector('#ortsbild img').naturalWidth === 480);
  await schliessePlan();
});

test('Folgen per Liste und Marke', async () => {
  const { page } = spiel;
  await beginneBei(4, lauf({ reifen: REIFEN, sack: SACK }, 'reifen'));
  const ort = ({ x, z }) => ({ x, z }), vorher = ort(await spiel.zustand());
  await oeffnePlan();
  await page.locator('#planAuftraege button').nth(2).click();
  assert.equal(await page.evaluate(() => document.activeElement.closest('li') === document.getElementById('planAuftraege').children[2]), true, 'der Fokus bleibt auf der Zeile');
  assert.equal(await page.evaluate(() => jettenburg.reihen().lauf.verfolgt), 'sack');
  assert.equal((await spiel.gespeichert()).progress.reihen.verfolgt, 'sack');

  // Die Wirtin wird nur für „sack“ gebraucht. Ihre Marke steht für sich, die der Minze ebenso.
  await page.click('#zoomPlan');
  const tippe = async nr => {
    const { marken } = await plan(), m = marken.find(o => o.nummern.includes(nr));
    await page.locator('#plan').click({ position: { x: m.x, y: m.y } });
    return m;
  };
  await tippe(1);
  assert.equal(await page.evaluate(() => jettenburg.reihen().lauf.verfolgt), null, 'der erste Auftrag der Marke, der noch nicht verfolgt wird');
  await tippe(1);
  assert.equal(await page.evaluate(() => jettenburg.reihen().lauf.verfolgt), 'reifen', 'ein zweiter Tipp nimmt den nächsten der gemeinsamen Marke');
  assert.equal((await plan()).auftraege.find(a => a.verfolgt).nr, 2);
  assert.match(await page.locator('#route').textContent(), /Weiden am Hollbach/);
  // Neben jeder Marke ändert ein Tipp nichts.
  await page.locator('#plan').click({ position: { x: 30, y: 30 } });
  assert.equal(await page.evaluate(() => jettenburg.reihen().lauf.verfolgt), 'reifen');
  assert.deepEqual(ort(await spiel.zustand()), vorher, 'die Spielfigur bleibt stehen');
  await schliessePlan();
  await page.keyboard.press('KeyJ');
  assert.match(await page.locator('#eintraege [aria-pressed=true]').textContent(), /Reifen für das Fass/);
  await page.click('#tagebuch .close');

  await spiel.neuLaden();
  await spiel.betreten();
  await page.waitForFunction(() => /Weiden am Hollbach/.test(document.getElementById('pointer').textContent));
  await oeffnePlan();
  assert.equal((await plan()).auftraege.find(a => a.verfolgt).id, 'reifen');
  await schliessePlan();
});

test('Ein Siegel deckt die eigene Position nicht zu', async () => {
  await beginneBei(4, lauf({ reifen: REIFEN, sack: SACK }, 'reifen'), { x: -112, z: 96.4 });
  await oeffnePlan();
  for (let i = 0; i < 2; i++) {
    const { marken, breite, hoehe } = await plan(), ganz = await spiel.page.locator('#zoomPlan').textContent() === 'Umgebung zeigen';
    const k = (ganz ? .99 : 3.64) * breite / 740, x = breite / 2 + (ganz ? -112 * k : 0), y = hoehe / 2 + (ganz ? 16.4 * k : 0);
    assert.ok(marken.every(m => Math.abs(m.x - x) >= m.nummern.length * 11 + 10 || Math.abs(m.y - y) >= 23), JSON.stringify({ x, y, marken }));
    await spiel.page.click('#zoomPlan');
  }
  await schliessePlan();
});

test('Zeichen über den Leuten', async () => {
  const zeichenBei = async person => {
    await spiel.page.evaluate(i => jettenburg.stelleVorPerson(i), person);
    return (await miniNeu()).zeichen.find(z => z.person === person)?.art;
  };
  await beginneBei(4, lauf({ sack: SACK, riemen: RIEMEN }, 'riemen'));
  assert.equal(await zeichenBei(VEIT), 'ziel');
  assert.equal(await zeichenBei(JAKOB), 'ziel', 'ein Ziel geht vor sein neues Angebot');
  assert.equal(await zeichenBei(WIRTIN), 'offen');
  await oeffnePlan();
  await spiel.page.locator('#planAuftraege button', { hasText: 'Zu wenig im Sack' }).click();
  await schliessePlan();
  assert.equal(await zeichenBei(VEIT), 'offen');
  assert.equal(await zeichenBei(JAKOB), 'offen');
  assert.equal(await zeichenBei(WIRTIN), 'ziel');
  await beginneBei(4, null);
  assert.equal(await zeichenBei(JAKOB), 'neu', 'wer nur einen neuen Auftrag hat');
});

test('Die kleine Karte bleibt genordet', async () => {
  const { page } = spiel;
  await beginneBei(4, null);
  const punkte = async yaw => {
    await page.evaluate(w => jettenburg.versetze({ x: -36, z: -14, yaw: w, pitch: 0 }), yaw);
    return (await miniNeu()).gruen;
  };
  const erwartet = await page.evaluate(() => jettenburg.reihen().angebote.length);
  assert.ok(erwartet > 0);
  const nord = await punkte(0), ost = await punkte(Math.PI / 2);
  assert.ok(nord.length > 0 && nord.length === ost.length);
  // Die Leute gehen umher, deshalb gelten ein paar Schritte Spielraum.
  nord.forEach((p, i) => assert.ok(Math.hypot(p.x - ost[i].x, p.y - ost[i].y) < 12, JSON.stringify({ nord, ost })));
  // Auch gemalt: Der Punkt liegt dort, wo die Person steht, x nach Osten und y nach Süden.
  const [r, gr, b] = await page.evaluate(() => {
    const p = jettenburg.dorfplan().gruen.at(-1); // Nur den zuletzt gemalten deckt sicher kein Nachbar zu.
    return [...document.querySelector('#miniPlan canvas').getContext('2d').getImageData(150 + p.x, 150 + p.y, 1, 1).data];
  });
  assert.ok(gr > r + 25 && gr > b + 15, [r, gr, b].join());
});

test('Ohne Reihen und am Ende', async () => {
  const { page } = spiel;
  await beginneBei(0, null);
  await oeffnePlan();
  assert.equal(await page.locator('#planAuftraege button').count(), 1);
  assert.equal(await page.locator('#planNeu').isVisible(), false);
  await schliessePlan();
  await beginneBei(10, null);
  await oeffnePlan();
  assert.equal(await page.locator('#planAuftraege').isVisible(), false);
  assert.deepEqual((await plan()).marken, []);
  assert.match(await page.locator('#route').textContent(), /Erkunde das Dorf/);
  assert.ok((await plan()).satz.length > 20);
  await schliessePlan();
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Auf jedem Bildschirm passt der Plan und jeder Knopf ist groß genug', async () => {
  const { page } = spiel;
  await beginneBei(4, lauf({ reifen: REIFEN, sack: SACK, riemen: RIEMEN }, 'reifen'));
  await oeffnePlan();
  for (const format of [HOCH, QUER, BREIT]) {
    await page.setViewportSize(format);
    await page.waitForFunction(f => innerWidth === f.width && jettenburg.dorfplan().breite === document.getElementById('plan').clientWidth, format);
    const lage = await page.evaluate(() => {
      const d = document.getElementById('atlas'), c = document.getElementById('plan');
      d.scrollTop = 1e5;
      const k = d.querySelector('.close').getBoundingClientRect(), hoch = [...document.querySelectorAll('#planAuftraege button')].map(b => b.offsetHeight);
      const oben = document.elementFromPoint(k.x + k.width / 2, k.y + k.height / 2).className;
      d.scrollTop = 0;
      return { quer: d.scrollWidth - d.clientWidth, seite: document.documentElement.scrollWidth - innerWidth, hoch, oben, form: c.clientWidth / c.clientHeight };
    });
    const wo = JSON.stringify({ format, lage });
    assert.ok(lage.quer <= 0 && lage.seite <= 0, wo);
    assert.ok(lage.hoch.length === 4 && lage.hoch.every(h => h >= 44), wo);
    assert.equal(lage.oben, 'close', wo);
    assert.ok(Math.abs(lage.form - 740 / 570) < .01, wo);
  }
  await schliessePlan();
});

test('Ohne Bild bleibt der Plan benutzbar', async () => {
  const { page } = spiel;
  await page.route(/plan_[\w-]+\.webp/, r => r.abort());
  await beginneBei(4, lauf({ reifen: REIFEN }, 'reifen'));
  await oeffnePlan();
  await page.waitForFunction(() => document.querySelector('#ortsbild img').hidden);
  assert.equal(await page.locator('#ortsbild b').textContent(), 'Hollbach');
  assert.match(await page.locator('#ortsbild span').textContent(), /Hollbach/);
  await page.locator('#planAuftraege button').first().click();
  assert.equal(await page.evaluate(() => jettenburg.reihen().lauf.verfolgt), null);
  await schliessePlan();
  assert.deepEqual(spiel.protokoll.fehler.filter(f => !/ERR_FAILED/.test(f)), []);
});
