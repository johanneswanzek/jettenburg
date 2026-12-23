'use strict';
// Gangart und Kamera der Spielfigur (src/gang.js): Tempo aus der Eingabe, Anlaufen und Abbremsen, Schritte, Wippen, Federn.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GANG, stickKurve, zieltempo, stickLauf, stickGang, beschleunige, schrittlaenge, wippen, neueFeder, federn } = require('../../src/gang.js');

const nah = (a, b, e, text) => assert.ok(Math.abs(a - b) <= e, (text || '') + ' ' + a + ' statt ' + b);

test('Stick: Ruhe unter der Schwelle, danach stufenlos, Richtung bleibt', () => {
  assert.deepEqual(stickKurve(.08, -.05), { x: 0, y: 0 });
  assert.deepEqual(stickKurve(NaN, 0), { x: 0, y: 0 });
  assert.ok(Math.hypot(...Object.values(stickKurve(.13, 0))) < .02, 'knapp über der Schwelle fast null');
  const { x, y } = stickKurve(3, 4);
  nah(Math.hypot(x, y), 1, 1e-9, 'höchstens voller Ausschlag');
  nah(y / x, 4 / 3, 1e-9);
});

test('Tempo: gehen, laufen nur vorwärts, rückwärts langsamer, schräg nicht schneller', () => {
  nah(zieltempo(0, 1, 0).tempo, GANG.gehen, 1e-9);
  nah(zieltempo(0, 1, 1).tempo, GANG.laufen, 1e-9);
  nah(zieltempo(0, -1, 1).tempo, GANG.gehen * GANG.rueckwaerts, 1e-9, 'rückwärts läuft niemand');
  assert.ok(zieltempo(1, 0, 1).tempo < GANG.gehen * 1.1, 'seitwärts bleibt es beim Gehen');
  nah(zieltempo(1, 1, 0).tempo, GANG.gehen, 1e-9);
  assert.deepEqual(zieltempo(0, 0, 1), { quer: 0, vor: 0, tempo: 0 });
});

test('Steuerkreis: kein Sprung vom Gehen in den Lauf', () => {
  let vorher = 0;
  for (let l = 0; l <= 1.0001; l += .01) {
    const { tempo } = zieltempo(0, stickGang(l), stickLauf(l));
    assert.ok(tempo >= vorher - 1e-9 && tempo - vorher < .35, 'bei ' + l.toFixed(2) + ' von ' + vorher + ' auf ' + tempo);
    vorher = tempo;
  }
  nah(vorher, GANG.laufen, 1e-6);
});

// Rechnet s Sekunden mit einer Bildrate und liefert Tempo und Weg.
function rechne(v, ziel, s, rate) {
  let weg = 0;
  for (let i = 0; i < Math.round(s * rate); i++) { v = beschleunige(v, ziel, 1 / rate); weg += v.y / rate; }
  return { v, weg };
}
test('Anlaufen und Abbremsen haben Gewicht und antworten trotzdem sofort', () => {
  const ruhe = { x: 0, y: 0 }, gehen = { x: 0, y: GANG.gehen }, laufen = { x: 0, y: GANG.laufen };
  assert.ok(rechne(ruhe, gehen, .1, 60).v.y > .6 * GANG.gehen, 'nach 100 ms geht die Figur');
  const halb = rechne(ruhe, laufen, .25, 60).v.y;
  assert.ok(halb > GANG.gehen * .8 && halb < .8 * GANG.laufen, 'nach einer Viertelsekunde noch im Antritt: ' + halb);
  assert.ok(rechne(ruhe, laufen, 1, 60).v.y > .95 * GANG.laufen, 'nach einer Sekunde im vollen Lauf');
  const aus = rechne(laufen, ruhe, 1, 60).weg;
  assert.ok(aus > .35 && aus < .75, 'aus dem Lauf rollt die Figur einen halben Meter aus: ' + aus);
  // 30 und 120 Bilder je Sekunde führen zum selben Tempo.
  nah(rechne(ruhe, gehen, .3, 30).v.y, rechne(ruhe, gehen, .3, 120).v.y, .01);
});

test('Schritte: länger mit dem Tempo, ohne Sprung', () => {
  nah(schrittlaenge(GANG.gehen - 1e-6), schrittlaenge(GANG.gehen), .001);
  assert.ok(schrittlaenge(1) < schrittlaenge(2.38) && schrittlaenge(2.38) < schrittlaenge(4.65));
  const takt = v => v / schrittlaenge(v);
  assert.ok(takt(GANG.laufen) > takt(GANG.gehen) && takt(GANG.laufen) < 4, 'im Lauf rascherer Takt, kein Trippeln');
});

test('Wippen: Kopf am tiefsten, wenn der Fuß aufsetzt, im Stand still', () => {
  for (const v of [GANG.gehen, GANG.laufen]) {
    const tief = Array.from({ length: 100 }, (_, i) => ({ p: i / 100, h: wippen(i / 100, v).hoch })).reduce((a, b) => b.h < a.h ? b : a);
    assert.ok(tief.p < .2 || tief.p > .95, 'tiefster Punkt bei ' + tief.p);
    for (let p = 0; p < 4; p += .01) for (const w of Object.values(wippen(p, v))) assert.ok(Math.abs(w) < .05);
  }
  for (const w of Object.values(wippen(.37, 0))) nah(w, 0, 1e-12);
  assert.ok(Math.abs(wippen(.5, GANG.laufen).hoch) > 1.5 * Math.abs(wippen(.5, GANG.gehen).hoch), 'der Lauf ist wuchtiger');
});

test('Feder: schwingt nach einem Stoß aus, auch bei langen Bildern', () => {
  for (const dt of [1 / 120, 1 / 30, .072]) {
    const f = neueFeder(); f.v = 1;
    let weit = 0;
    for (let s = 0; s < 1; s += dt) weit = Math.max(weit, Math.abs(federn(f, dt)));
    assert.ok(weit > .01 && weit < .07, 'Ausschlag ' + weit + ' bei ' + dt);
    assert.ok(Math.abs(f.x) < .002, 'nach einer Sekunde ruhig, ' + f.x);
  }
});
