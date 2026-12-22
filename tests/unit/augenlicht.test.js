'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { himmelImAuge, augenReflex } = require('../../src/augenlicht.js');
const { STIMMUNGEN } = require('../../src/lichtstimmung.js');

const HIMMEL = [0, .573462, .819232];

test('Halbvektor und Lid', () => {
  const r = augenReflex([0, 0, 1], HIMMEL, 1, 1.3);
  assert.equal(r.x, 0);
  assert.ok(Math.abs(r.y - 2.345) < .01, 'y ' + r.y);
  assert.equal(r.gewicht, 1);
  assert.ok(augenReflex([.6, 0, .8], HIMMEL, 1, 1.3).x > 0);
  assert.ok(augenReflex([-.6, 0, .8], HIMMEL, 1, 1.3).x < 0);
  assert.equal(augenReflex([.6, 0, .8], HIMMEL, 1, 1.3).x, -augenReflex([-.6, 0, .8], HIMMEL, 1, 1.3).x);
});

test('Geschlossen, Gegenvektoren, NaN und Ferne ergeben kein Licht', () => {
  for (const r of [
    augenReflex([0, 0, 1], HIMMEL, 0, 1.3),
    augenReflex([0, 0, 1], [0, 0, -1], 1, 1.3),
    augenReflex([0, NaN, 1], HIMMEL, 1, 1.3),
    augenReflex([0, 0, 1], HIMMEL, NaN, 1.3),
    augenReflex([0, 0, 1], HIMMEL, 1, 3),
    augenReflex([0, 0, 1], HIMMEL, 1, 0),
    augenReflex([0, 0, 1], null, 1, 1.3)
  ]) assert.equal(r.gewicht, 0);
  assert.equal(himmelImAuge([0, 1, 0], [39, 43, -34]), null, 'Kamera senkrecht über dem Auge');
  assert.equal(himmelImAuge([-.35, 0, 0], [0, 1, 0]), null, 'Sonne im Zenit hat keine Richtung');
});

test('Der Reflex bleibt bei waagrechtem Kopf in jeder Dreh- und Kamerarichtung unter dem Lid sichtbar', () => {
  for (const [name, { sonneVersatz }] of Object.entries(STIMMUNGEN))
    for (let k = 0; k < 72; k++) {
      const kopf = k * Math.PI / 36, c = Math.cos(kopf), s = Math.sin(kopf);
      for (const seite of [-.62, -.31, 0, .31, .62]) {
        const blick = [Math.sin(seite), 0, Math.cos(seite)];
        // Kopfraum → Welt (Drehung um die Hochachse) und zurück.
        const welt = himmelImAuge([c * blick[0] + s * blick[2], 0, c * blick[2] - s * blick[0]], sonneVersatz);
        const himmel = [c * welt[0] - s * welt[2], welt[1], s * welt[0] + c * welt[2]];
        const { y } = augenReflex(blick, himmel, 1, 1.3);
        assert.ok(y >= 1.8 && y <= 3.1, `${name}, Kopf ${k}, Seite ${seite}: y ${y}`);
      }
    }
});

test('Geneigter Kopf und tiefere oder höhere Kamera halten den Saum auf dem Auge', () => {
  for (const { sonneVersatz } of Object.values(STIMMUNGEN))
    for (let k = 0; k < 72; k++)
      for (const neigung of [-.17, .17]) {
        const kopf = k * Math.PI / 36, c = Math.cos(kopf), s = Math.sin(kopf), cn = Math.cos(neigung), sn = Math.sin(neigung);
        // Kopfraum → Welt: erst um die Querachse neigen, dann um die Hochachse drehen. Zurück in umgekehrter Folge.
        const hin = ([x, y, z]) => { const h = cn * y - sn * z, t = sn * y + cn * z; return [c * x + s * t, h, c * t - s * x]; };
        const zurueck = ([x, y, z]) => { const t = s * x + c * z; return [c * x - s * z, cn * y + sn * t, cn * t - sn * y]; };
        const { y } = augenReflex([0, 0, 1], zurueck(himmelImAuge(hin([0, 0, 1]), sonneVersatz)), 1, 1.3);
        assert.ok(y > .5 && y < 3.1, `Kopf ${k}, Neigung ${neigung}: y ${y}`);
      }
});
