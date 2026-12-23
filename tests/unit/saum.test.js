'use strict';
// Rocksaum: Er bleibt hinter der Körperdrehung zurück und kommt danach von selbst zur Ruhe (src/saum.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { SAUM_GRENZE, saumSchritt } = require('../../src/saum.js');

const DREHZEIT = .32, HALT = .8;
// Dreht gleichmäßig von `von` nach `bis` und hält dann. Der letzte Schritt vor dem Richtungswechsel und der letzte am Ende sind gekürzt.
function wendung(von, bis, bilder) {
  const reihe = [];
  let zustand = saumSchritt(null, von, 1 / bilder), zeit = 0;
  for (const ende of [DREHZEIT, DREHZEIT + HALT]) while (ende - zeit > 1e-9) {
    const dt = Math.min(1 / bilder, ende - zeit);
    zeit += dt;
    zustand = saumSchritt(zustand, von + (bis - von) * Math.min(1, zeit / DREHZEIT), dt);
    reihe.push({ zeit, ...zustand });
  }
  return reihe;
}
const spitze = reihe => Math.max(...reihe.map(z => z.lage));

test('Standwendung von Lene', () => {
  for (const bilder of [30, 60]) {
    const reihe = wendung(2.94, 1.57, bilder), name = bilder + ' Bilder/s: ';
    assert.ok(reihe[0].lage > 0, name + 'der Saum zieht sofort gegen die Drehung nach');
    assert.ok(spitze(reihe) > .1 && spitze(reihe) <= SAUM_GRENZE, name + 'Spitze ' + spitze(reihe));
    // Nach dem Halt kehrt der Saum genau einmal um und bleibt dann liegen.
    const gegen = Math.min(...reihe.map(z => z.lage));
    assert.ok(gegen < 0 && gegen > -.02, name + 'Gegenbewegung ' + gegen);
    const wechsel = reihe.filter((z, i) => i && Math.abs(z.lage) > .001 && z.lage * reihe[i - 1].lage < 0).length;
    assert.ok(wechsel <= 1, name + 'Nulldurchgänge ' + wechsel);
    assert.ok(Math.abs(reihe.at(-1).lage) / SAUM_GRENZE < .01, name + 'Gewicht nach 0,8 s Halt ' + reihe.at(-1).lage / SAUM_GRENZE);
  }
  assert.ok(Math.abs(spitze(wendung(2.94, 1.57, 30)) - spitze(wendung(2.94, 1.57, 60))) <= .01, 'die Spitze hängt nicht an der Bildrate');
});

test('die gespiegelte Drehung spiegelt den Nachlauf', () => {
  const rechts = wendung(2.94, 1.57, 60), links = wendung(-2.94, -1.57, 60);
  rechts.forEach((z, i) => assert.ok(Math.abs(z.lage + links[i].lage) < 1e-9, 'Bild ' + i));
});

test('steht die Figur, kommt der Saum ganz zur Ruhe und bleibt dort', () => {
  let zustand = wendung(2.94, 1.57, 60).at(-1);
  for (let k = 0; k < 60; k++) zustand = saumSchritt(zustand, zustand.vorher, 1 / 60);
  assert.deepEqual([zustand.lage, zustand.tempo], [0, 0]);
});

test('der Übergang von +3,13 auf -3,13 ist eine kleine positive Drehung', () => {
  const ueber = saumSchritt({ vorher: 3.13, lage: 0, tempo: 0 }, -3.13, 1 / 60);
  const gleich = saumSchritt({ vorher: 0, lage: 0, tempo: 0 }, 2 * Math.PI - 6.26, 1 / 60);
  assert.ok(ueber.lage < 0, 'positive Drehung, negativer Nachlauf');
  assert.ok(Math.abs(ueber.lage - gleich.lage) < 1e-9);
});

test('ungültige Eingaben und Sprünge setzen zurück, ein gültiger Winkel wird neue Basis', () => {
  const mitten = { vorher: 1, lage: .1, tempo: .5 }, ruhe = vorher => ({ vorher, lage: 0, tempo: 0 });
  assert.deepEqual(saumSchritt(null, 1.2, 1 / 60), ruhe(1.2), 'erster Wert');
  for (const dt of [.2, 0, -.01, NaN, Infinity]) assert.deepEqual(saumSchritt(mitten, 1.1, dt), ruhe(1.1), 'dt=' + dt);
  assert.deepEqual(saumSchritt(mitten, 1.95, 1 / 60), ruhe(1.95), 'Winkelsprung');
  for (const winkel of [NaN, Infinity]) {
    const danach = saumSchritt(mitten, winkel, 1 / 60);
    assert.deepEqual([danach.lage, danach.tempo], [0, 0], 'Winkel ' + winkel);
    assert.deepEqual(saumSchritt(danach, .3, 1 / 60), ruhe(.3), 'der nächste gültige Winkel nach ' + winkel);
  }
});
