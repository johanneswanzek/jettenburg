'use strict';
// Lenes Webtakt: Aus den Phasen zweier Bilder folgt, ob dazwischen ein Schlag fällt (src/webtakt.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { webtakt } = require('../../src/webtakt.js');

const PERIODE = 2 * Math.PI, UMKEHR = Math.PI / 2;
const STILL = { streichen: false, anschlag: false };

test('ein Grenzübertritt ergibt genau einen Anschlag', () => {
  for (const n of [0, 1, 40]) {
    const p = UMKEHR + n * PERIODE;
    assert.deepEqual(webtakt(p - .1, p + .1), { streichen: false, anschlag: true }, 'Umkehrpunkt ' + n);
    assert.deepEqual(webtakt(p + .1, p + .3), STILL, 'im Bild danach nicht noch einmal');
  }
});

test('ohne Grenzübertritt bleibt es still', () => {
  assert.deepEqual(webtakt(UMKEHR + .2, UMKEHR + 1.2), STILL);
  assert.deepEqual(webtakt(UMKEHR + Math.PI - .1, UMKEHR + Math.PI + .1), STILL, 'der untere Umkehrpunkt zählt nicht');
  assert.deepEqual(webtakt(3, 3), STILL, 'die Uhr steht');
});

test('ein Sprung über mehrere Perioden holt keinen Schlag nach, der nächste zählt wieder', () => {
  assert.deepEqual(webtakt(UMKEHR - .1, UMKEHR - .1 + 2 * PERIODE), STILL);
  assert.deepEqual(webtakt(UMKEHR - .1, UMKEHR + .1 + 7 * PERIODE), STILL);
  assert.equal(webtakt(UMKEHR - .1 + 2 * PERIODE, UMKEHR + .1 + 2 * PERIODE).anschlag, true);
  assert.deepEqual(webtakt(undefined, UMKEHR + .1), STILL, 'im allerersten Bild fehlt die vorige Phase');
  assert.deepEqual(webtakt(UMKEHR + 4, UMKEHR - .1), STILL, 'beim Betreten springt die Uhr zurück');
});

test('das Streichen des Fadens geht jedem Anschlag .99 rad voraus', () => {
  assert.deepEqual(webtakt(UMKEHR - 1.1, UMKEHR - .9), { streichen: true, anschlag: false });
  // Zehn Takte in Bildern zu 1/60 Sekunde.
  const folge = [];
  for (let k = 0, p = 5; k < 60 * 17.75; k++) {
    const q = p + 3.54 / 60, { streichen, anschlag } = webtakt(p, q);
    if (streichen) folge.push('streichen');
    if (anschlag) folge.push('anschlag');
    p = q;
  }
  assert.deepEqual(folge, Array.from({ length: 10 }, () => ['streichen', 'anschlag']).flat());
});
