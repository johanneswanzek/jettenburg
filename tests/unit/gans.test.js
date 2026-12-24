'use strict';
// Lenes Gans am Tuchstand: Zustand aus dem Lauf und Zeitablauf des Stücks als reine Rechnung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { gansBild, gansDauer, gansLage, gansProbe } = require('../../tools/module.js').fuehreAus(require.resolve('../../src/gans.js'), ['gansBild', 'gansDauer', 'gansLage', 'gansProbe']);

test('vier Schlussbilder aus Haus und Hut, ohne Auftrag nichts', () => {
  const fertig = { weg: ['angebot', 'fertig'] }, auftraege = { gansbild: fertig, gansmaul: fertig, gansspiel: fertig };
  assert.equal(gansBild({ auftraege: {}, schalter: [] }).tuch, false);
  const bilder = new Set();
  for (const haus of ['gans-backhaus', 'gans-ochsen']) for (const hut of ['gans-hut', 'gans-alle']) for (const rest of [[], ['gans-rot']])
    bilder.add(JSON.stringify(gansBild({ auftraege, schalter: [haus, hut, 'gans-gezeigt', ...rest] })));
  assert.equal(bilder.size, 4);
});

test('drei Bisse in Folge, am Ende steht alles wieder am Platz', () => {
  for (const klemmt of [false, true]) {
    const d = gansDauer(klemmt);
    for (const [i, b] of [.55, 1.2, 1.85].entries()) {
      const { auf, haeuser } = gansLage(b, klemmt);
      assert.ok(auf < .01, 'Schnabel zu bei ' + b);
      assert.deepEqual(Array.from(haeuser, h => h > .99), [0, 1, 2].map(k => k <= i));
    }
    assert.equal(gansLage(d, klemmt).fertig, true);
    let vorher = gansLage(0, klemmt);
    for (let s = 1 / 60; s <= d + .1; s += 1 / 60) {
      const l = gansLage(s, klemmt);
      assert.ok(Math.abs(l.auf - vorher.auf) < .3, 'Sprung des Schnabels bei ' + s);
      l.haeuser.forEach((h, k) => assert.ok(Math.abs(h - vorher.haeuser[k]) < .16, 'Sprung von Haus ' + k + ' bei ' + s));
      vorher = l;
    }
  }
  assert.ok(gansLage(3, true).auf < .01 && gansLage(3).auf > .9, 'ohne Klotz bleibt sie beim letzten Haus stecken');
});

test('vor dem Ausspucken trägt kein Haus einen Hut, danach jedes', () => {
  for (const [klemmt, ab] of [[false, 2.5], [true, 3.4]]) {
    for (let s = 0; s < ab; s += 1 / 60) assert.equal(gansLage(s, klemmt).huete, false, 'Hut bei ' + s);
    for (const s of [ab, gansDauer(klemmt), 60]) assert.equal(gansLage(s, klemmt).huete, true, 'kein Hut bei ' + s);
  }
});

test('die rote Schnur schließt, die helle öffnet, beide kehren zur Ruhe zurück', () => {
  assert.ok(gansProbe(.3, true) < .01 && gansProbe(.5, false) > .99);
  for (const rot of [true, false]) assert.ok(Math.abs(gansProbe(1.39, rot) - gansProbe(2, rot)) < .01);
});
