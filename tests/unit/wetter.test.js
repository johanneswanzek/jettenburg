'use strict';
// Der Wetterplan: gleicher Tag, gleiches Wetter, und kein Regen aus heiterem Himmel.
const test = require('node:test');
const assert = require('node:assert/strict');
const { WETTERARTEN, festesWetter, wetterZur } = require('../../src/wetter.js');

const TAGE = 200, SCHRITT = .05;
const alle = [];
for (let tag = 1; tag <= TAGE; tag++) for (let k = 0; k < 24 / SCHRITT; k++) alle.push({ tag, stunde: k * SCHRITT, ...wetterZur(tag, k * SCHRITT) });

test('gleicher Tag, gleiches Wetter, auch wenn andere Tage dazwischen gefragt wurden', () => {
  const vorher = wetterZur(7, 15);
  for (let tag = 1; tag < 60; tag++) wetterZur(tag, 3);
  assert.deepEqual(wetterZur(7, 15), vorher);
});

test('Anteile über 200 Tage', () => {
  for (const [art, soll] of Object.entries({ klar: 60, bedeckt: 20, regen: 12, nebel: 8 })) {
    const ist = alle.filter(w => w.art === art).length / alle.length * 100;
    assert.ok(Math.abs(ist - soll) <= 4, art + ': ' + ist.toFixed(1) + ' Prozent statt ' + soll);
  }
});

test('ein Abschnitt dauert 2 bis 5 Stunden, vor und nach Regen ist es mindestens eine Stunde bedeckt, Nebel gibt es nur morgens', () => {
  const laeufe = [];
  for (const w of alle) if (laeufe.at(-1)?.art === w.art) laeufe.at(-1).n++; else laeufe.push({ art: w.art, n: 1 });
  laeufe.forEach(({ art, n }, i) => {
    if (i && i < laeufe.length - 1) assert.ok(n * SCHRITT > 1.9, art + ' dauert nur ' + n * SCHRITT);
    if (art === 'regen' || art === 'nebel') assert.ok(n * SCHRITT < 5.1);
    if (art === 'regen') for (const j of [i - 1, i + 1]) if (laeufe[j]) assert.equal(laeufe[j].art, 'bedeckt');
  });
  for (const w of alle) {
    if (w.nebel > 0) assert.ok(w.stunde >= 5 && w.stunde <= 9, 'Nebel um ' + w.stunde);
    if (w.regen > 0) assert.ok(w.bedeckt > .99);
  }
});

test('alle Zahlen liegen zwischen 0 und 1 und springen nie', () => {
  alle.forEach((w, i) => {
    for (const k of ['bedeckt', 'regen', 'nebel', 'naesse']) {
      assert.ok(w[k] >= 0 && w[k] <= 1, k + ' ' + w[k]);
      if (i) assert.ok(Math.abs(w[k] - alle[i - 1][k]) < .16, k + ' springt an Tag ' + w.tag + ' um ' + w.stunde);
    }
  });
});

test('im Regen wird es in einer Stunde nass, danach trocknet es in drei', () => {
  const beginn = alle.findIndex(w => w.art === 'regen'), ende = alle.findIndex((w, i) => i > beginn && w.art !== 'regen'), je = 1 / SCHRITT;
  assert.ok(alle[beginn].naesse < .06);
  assert.ok(alle[beginn + je + 1].naesse > .98);
  assert.ok(Math.abs(alle[ende + 1.5 * je].naesse - .5) < .05);
  assert.equal(alle[ende + 3 * je + 1].naesse, 0);
});

test('der erste Tag ist bis 16 Uhr klar', () => {
  for (const w of alle) if (w.tag === 1 && w.stunde < 16) assert.deepEqual([w.art, w.bedeckt, w.regen, w.nebel, w.naesse], ['klar', 0, 0, 0, 0]);
});

test('fest gewähltes Wetter gilt in voller Stärke', () => {
  assert.deepEqual(Object.keys(WETTERARTEN), ['klar', 'bedeckt', 'regen', 'nebel']);
  assert.deepEqual(festesWetter('regen'), { art: 'regen', bedeckt: 1, regen: 1, nebel: 0, naesse: 1 });
  assert.deepEqual(festesWetter('nebel'), { art: 'nebel', bedeckt: 0, regen: 0, nebel: 1, naesse: 0 });
});
