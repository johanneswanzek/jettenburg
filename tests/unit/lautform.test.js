'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { lautform } = require('../../src/lautform.js');

test('Mundform folgt den Lauten: M schließt, A öffnet, U rundet, I zieht breit', () => {
  const mitte = laut => lautform(laut.repeat(9), .5);
  assert.ok(mitte('m').presse > .9 && mitte('m').auf < .1);
  assert.ok(mitte('a').auf > .9 && mitte('a').presse < .1);
  assert.ok(mitte('u').rund > .9 && mitte('u').breit < .1);
  assert.ok(mitte('i').breit > .9 && mitte('i').rund < .1);
});

test('Mundform ohne Laute oder außerhalb des Satzes bleibt in Ruhe', () => {
  const ruhe = { auf: 0, rund: 0, breit: 0, presse: 0 };
  assert.deepEqual(lautform('… 3!', .5), ruhe);
  assert.deepEqual(lautform('Grüß Gott', -.1), ruhe);
  assert.deepEqual(lautform('Grüß Gott', 1.2), ruhe);
  assert.deepEqual(lautform('Grüß Gott', NaN), ruhe);
});

test('Mundform läuft ohne Sprünge durch den Satz', () => {
  let vorher = lautform('Komm, probier mein Brot.', 0);
  for (let q = .002; q <= 1; q += .002) {
    const jetzt = lautform('Komm, probier mein Brot.', q);
    for (const k in jetzt) {
      assert.ok(jetzt[k] >= 0 && jetzt[k] <= 1);
      assert.ok(Math.abs(jetzt[k] - vorher[k]) < .12, `${k} springt bei ${q}`);
    }
    vorher = jetzt;
  }
});
