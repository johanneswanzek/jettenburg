'use strict';
// Rauch über den Dächern: das Modul läuft hier allein, ohne die übrigen Module. Geprüft wird die Bahn eines Partikels.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rauchProbe } = require('../../tools/module.js').fuehreAus(require.resolve('../../src/rauch.js'), ['rauchProbe']);

const W = [1 / Math.hypot(1, .24), -.24 / Math.hypot(1, .24)];
const quelle = (x = 0, z = 0, id = 676386740) => ({ x, y: 10, z, id });
const probe = (q, alter, zeit) => rauchProbe(q, alter, zeit, {});
const nah = (ist, soll, text, toleranz = 1e-9) => assert.ok(Math.abs(ist - soll) <= toleranz, text + ': ' + ist + ' statt ' + soll);
// Auslenkung entlang des Windes. Die Wirbel stehen quer dazu und kommen darin nicht vor.
const entlang = (q, p) => (p.x - q.x) * W[0] + (p.z - q.z) * W[1];
// Zeitpunkt der größten Auslenkung bei festem Alter, gesucht in einem Umlauf der Böe.
function maximum(q, alter, ab = 0) {
  let beste = -Infinity, zeit = 0;
  for (let i = 0; i < 1300; i++) { const t = ab + i / 100, s = entlang(q, probe(q, alter, t)); if (s > beste) { beste = s; zeit = t; } }
  return zeit;
}

test('Mündung: Bei Alter 0 sitzt der Rauch exakt auf dem Rohr und ist unsichtbar', () => {
  for (const zeit of [0, 1.7, 12.99, 4711.3]) {
    const q = quelle(26.57, 36.54), p = probe(q, 0, zeit);
    assert.deepEqual([p.x, p.y, p.z, p.alpha], [q.x, q.y, q.z, 0]);
    nah(p.radius, .16, 'Radius an der Mündung');
  }
});

test('Ende: Nach 8 s ist der Rauch 6,048 m höher und verschwunden', () => {
  const p = probe(quelle(), 8, 3);
  nah(p.y - 10, 6.048, 'Höhe');
  assert.equal(p.alpha, 0);
  nah(probe(quelle(), 4, 3).y - 10, 3.392, 'Höhe nach 4 s');
});

test('Dazwischen bleibt die Deckkraft zart und reißt an keinem Ende ab', () => {
  let vorher = 0, hoechste = 0;
  for (let a = 0; a <= 8.0001; a += .01) {
    const { alpha } = probe(quelle(), Math.min(a, 8), 5);
    assert.ok(alpha >= 0 && alpha <= .17, 'Deckkraft bei ' + a + ': ' + alpha);
    assert.ok(Math.abs(alpha - vorher) < .014, 'Sprung bei ' + a);
    vorher = alpha; hoechste = Math.max(hoechste, alpha);
  }
  nah(hoechste, .17, 'höchste Deckkraft', 1e-6);
});

test('Front: 12 m weiter im Wind kommt dieselbe Böe 2 s später an', () => {
  const a = quelle(), b = quelle(12 * W[0], 12 * W[1], 676386737);
  for (const alter of [2, 4, 6]) {
    const ta = maximum(a, alter), tb = maximum(b, alter, ta - 1);
    nah(tb - ta, 2, 'Versatz bei Alter ' + alter, .011);
    nah(ta, 1.5 + .55 * alter, 'der obere Abschnitt behält den früheren Wind', .011);
  }
});

test('Die Böe biegt den oberen Teil, die Basis bleibt am Rohr', () => {
  const q = quelle(), hub = alter => {
    const werte = Array.from({ length: 1300 }, (_, i) => entlang(q, probe(q, alter, i / 100)));
    return Math.max(...werte) - Math.min(...werte);
  };
  assert.ok(hub(.25) < .02, 'an der Basis: ' + hub(.25));
  nah(hub(4), 1.25, 'ab 4 s volle Böe', 1e-3);
});

test('Wirbel bleiben klein, stehen quer zum Wind und unterscheiden die Häuser', () => {
  let verschieden = false;
  for (let zeit = 0; zeit < 40; zeit += .37) for (const alter of [.5, 2, 5, 8]) {
    const quer = id => { const p = probe(quelle(0, 0, id), alter, zeit); return (p.x - .079 * alter ** 2) * -W[1] + (p.z + .15 * alter) * W[0]; };
    const eins = quer(676386740), zwei = quer(676386737);
    assert.ok(Math.abs(eins) <= .035 * alter + 1e-9, 'Wirbel bei Alter ' + alter + ': ' + eins);
    if (Math.abs(eins - zwei) > .01) verschieden = true;
  }
  assert.ok(verschieden, 'beide Häuser wirbeln gleich');
});

test('Negative Phase: Vor dem Start und weit im Wind gilt derselbe Umlauf von 13 s', () => {
  const q = quelle(200, -90);
  for (const zeit of [-20, -.3, 0, 2.5]) nah(entlang(q, probe(q, 5, zeit)), entlang(q, probe(q, 5, zeit + 26)), 'Umlauf bei ' + zeit);
});

test('Ungültiges Alter und nicht endliche Eingaben bleiben unsichtbar und endlich', () => {
  const faelle = [[quelle(), -.01, 3], [quelle(), 8.01, 3], [quelle(), NaN, 3], [quelle(), Infinity, 3], [quelle(), 2, NaN], [quelle(), 2, -Infinity], [quelle(NaN), 2, 3], [quelle(0, Infinity), 2, 3]];
  for (const [q, alter, zeit] of faelle) {
    const p = probe(q, alter, zeit);
    assert.equal(p.alpha, 0, 'Alter ' + alter + ', Zeit ' + zeit);
    for (const feld of ['x', 'y', 'z', 'radius']) assert.ok(Number.isFinite(p[feld]), feld + ' bei Alter ' + alter);
  }
});

test('Ohne Zeitfortschritt bleibt alles stehen, und der Zielpuffer wird wiederverwendet', () => {
  const ziel = {}, q = quelle(5, 7), erst = { ...rauchProbe(q, 3.3, 21.5, ziel) };
  rauchProbe(q, 1, 90, ziel);
  assert.equal(rauchProbe(q, 3.3, 21.5, ziel), ziel);
  assert.deepEqual({ ...ziel }, erst);
});
