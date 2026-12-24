'use strict';
// Fall des Rocks über den Beinen: Glocke statt Hosenbeine, lose im Stand, ohne Sprünge.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let BAHNEN, bahnGewichte, bahnRichtung, rockfall;
before(async () => { ({ BAHNEN, bahnGewichte, bahnRichtung, rockfall } = await import('../../src/rockfall.js')); });

const NULL = [0, 0, 0], vorn = 0;
// Ausfallschritt: linker Fuß vorn, rechter hinten.
const schritt = s => [[0, 0, .16 * s], [0, 0, -.12 * s], [0, 0, .32 * s], [0, .05 * s, -.34 * s]];

test('im Stand hängt der Rock lose', () => {
  for (let k = 0; k < BAHNEN; k++) for (const w of Object.values(rockfall(k, NULL, NULL, NULL, NULL)).flat()) assert.equal(Math.abs(w), 0);
});

test('im Schritt geht die vordere Mitte nach vorn und die hintere nach hinten, gleich welches Bein führt', () => {
  const hinten = BAHNEN / 2, links = schritt(1), rechts = [links[1], links[0], links[3], links[2]];
  for (const beine of [links, rechts]) {
    // Hinge der Rock halb an jedem Bein, höben sich beide Wege in der Mitte auf.
    assert.ok(rockfall(vorn, ...beine).saum[2] > .2, 'vorn ' + rockfall(vorn, ...beine).saum[2].toFixed(2));
    assert.ok(rockfall(hinten, ...beine).saum[2] < -.2, 'hinten ' + rockfall(hinten, ...beine).saum[2].toFixed(2));
  }
});

test('zwischen zwei Bildern springt keine Bahn', () => {
  let alt = null;
  for (let n = 0; n <= 200; n++) {
    const jetzt = Array.from({ length: BAHNEN }, (_, k) => Object.values(rockfall(k, ...schritt(Math.cos(n / 100 * Math.PI)))).flat()).flat();
    if (alt) jetzt.forEach((w, i) => assert.ok(Math.abs(w - alt[i]) < .035, 'Bild ' + n + ', Wert ' + i + ': ' + (w - alt[i]).toFixed(3)));
    alt = jetzt;
  }
});

test('hebt sich die Ferse, schwenkt der Saum ohne Ruck von einer Seite zur anderen', () => {
  for (let k = 0; k < BAHNEN; k++) {
    let alt = null;
    for (let x = -.1; x <= .1; x += .002) {
      const { saum } = rockfall(k, [0, .02, .02], [0, .02, .02], [x, .3, .1], [x, .3, .1]);
      if (alt) assert.ok(Math.hypot(...saum.map((w, n) => w - alt[n])) < .02, 'Bahn ' + k + ' bei ' + x.toFixed(3));
      alt = saum;
    }
  }
});

test('jeder Punkt liegt zwischen den beiden Bahnen seiner Richtung', () => {
  for (let n = 0; n < 48; n++) {
    const w = (n + .5) / 48 * 2 * Math.PI, { a, b, teil, frei, unten } = bahnGewichte(Math.sin(w), .2, Math.cos(w), 1);
    const [ax, az] = bahnRichtung(a), [bx, bz] = bahnRichtung(b), x = ax * (1 - teil) + bx * teil, z = az * (1 - teil) + bz * teil;
    assert.ok(Math.sin(w) * x + Math.cos(w) * z > .96, 'Richtung ' + n);
    assert.ok(frei === 1 && unten === 1, 'am Saum ganz bei den Bahnen');
  }
  assert.equal(bahnGewichte(0, .98, .15, 1).frei, 0, 'am Bund ganz bei der Hüfte');
});
