'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { FLUG_TURM, schwarmGroesse, turmNummer, flugpose } = require('../../src/schwalbenflug.js');

const FASSUNGEN = [{ name: 'voll', klein: false, voegel: 23, turm: [1, 5, 7, 11, 13, 15, 16, 17, 18, 19, 20, 21, 22] }, { name: 'sparsam', klein: true, voegel: 11, turm: [1, 2, 4, 5, 7, 8, 9, 10] }];
const SCHLAG = 40;
const turmAbstand = p => Math.hypot(p.x - FLUG_TURM.x, p.z - FLUG_TURM.z);

test('in jeder Fassung kreist die vorgesehene Gruppe am Turm, durchnummeriert', () => {
  for (const f of FASSUNGEN) {
    assert.equal(schwarmGroesse(f.klein), f.voegel, f.name);
    const gruppe = [...Array(f.voegel).keys()].filter(i => turmNummer(i, f.klein) >= 0);
    assert.deepEqual(gruppe, f.turm, f.name);
    assert.deepEqual(gruppe.map(i => turmNummer(i, f.klein)), gruppe.map((_, n) => n), f.name);
  }
});

test('die Bahn ist stetig, auch über den ganzen Schreck', () => {
  for (const f of FASSUNGEN) for (const ruhig of [false, true]) for (let i = 0; i < f.voegel; i++) {
    let vorher = flugpose(i, SCHLAG - 1, SCHLAG, { klein: f.klein, ruhig });
    for (let k = 1; k <= 60 * 10; k++) {
      const p = flugpose(i, SCHLAG - 1 + k / 60, SCHLAG, { klein: f.klein, ruhig });
      const weg = Math.hypot(p.x - vorher.x, p.y - vorher.y, p.z - vorher.z);
      assert.ok(weg <= .5, f.name + ', Vogel ' + i + ': Sprung von ' + weg + ' m');
      vorher = p;
    }
  }
});

test('die Turmgruppe hält Abstand zum Turm und bleibt oben, mit und ohne Schreck', () => {
  for (const f of FASSUNGEN) for (const i of f.turm) for (const beginn of [null, 0, 17.3, 61]) {
    for (let t = 0; t <= 120; t += .05) {
      const p = flugpose(i, t, beginn, { klein: f.klein });
      assert.ok(turmAbstand(p) >= 6 && p.y >= 13, f.name + ', Vogel ' + i + ' bei ' + t.toFixed(2) + ' s: ' + turmAbstand(p) + ' m, Höhe ' + p.y);
      assert.ok(Math.abs(p.neigung) <= Math.PI / 3, 'höchstens 60° Schräglage');
    }
  }
});

test('der Schreck trägt gestaffelt vom Turm weg nach oben, bei reduzierter Bewegung nur wenig zur Seite', () => {
  const ohne = (i, t) => flugpose(i, t, null, {}), mit = (i, t, ruhig) => flugpose(i, t, SCHLAG, { ruhig });
  const weg = (i, t, ruhig) => ({ seite: turmAbstand(mit(i, t, ruhig)) - turmAbstand(ohne(i, t)), hoehe: mit(i, t, ruhig).y - ohne(i, t).y });
  assert.ok(weg(1, SCHLAG + .3).seite > 0, 'der erste Vogel weicht schon aus');
  assert.equal(weg(13, SCHLAG + .3).seite, 0, 'der letzte noch nicht');
  for (const i of FASSUNGEN[0].turm) {
    const n = turmNummer(i, false), hoch = SCHLAG + .1 + .065 * n + 1.8;
    assert.ok(Math.abs(weg(i, hoch).seite - 5) < 1e-9 && Math.abs(weg(i, hoch).hoehe - 2) < 1e-9, 'Vogel ' + i + ': 5 m seitlich, 2 m höher');
    assert.ok(Math.abs(weg(i, hoch, true).seite - 1.5) < 1e-9 && weg(i, hoch, true).hoehe === 0, 'Vogel ' + i + ': ruhig');
  }
});

test('ohne Schreck und acht Sekunden danach fliegt jeder genau die Grundbahn', () => {
  for (const f of FASSUNGEN) for (let i = 0; i < f.voegel; i++) for (const t of [SCHLAG + 8, SCHLAG + 30]) {
    assert.deepEqual(flugpose(i, t, SCHLAG, { klein: f.klein }), flugpose(i, t, null, { klein: f.klein }), f.name + ', Vogel ' + i);
  }
});

test('die Flügel schlagen dreimal kräftig, gleiten ausgestreckt und finden in die normale Folge zurück', () => {
  const schlag = tau => flugpose(1, SCHLAG + .1 + tau, SCHLAG, {}).schlag;
  for (const tau of [.075, .375, .675]) assert.ok(Math.abs(schlag(tau) - 1.3) < 1e-6, 'kräftiger Schlag bei ' + tau);
  for (const tau of [1, 1.6, 2.3]) assert.ok(schlag(tau) === 0, 'Gleiten bei ' + tau);
  assert.equal(schlag(3), flugpose(1, SCHLAG + 3.1, null, {}).schlag);
});

test('die Turmgruppe schaut in Flugrichtung und legt sich in die Kurve', () => {
  for (const i of FASSUNGEN[0].turm) for (let t = SCHLAG - 2; t < SCHLAG + 9; t += .25) {
    const p = flugpose(i, t, SCHLAG, {}), a = flugpose(i, t - .001, SCHLAG, {}), b = flugpose(i, t + .001, SCHLAG, {});
    const dx = b.x - a.x, dz = b.z - a.z, blick = (Math.cos(p.richtung) * dx - Math.sin(p.richtung) * dz) / Math.hypot(dx, dz);
    assert.ok(blick > .99, 'Vogel ' + i + ' bei ' + t + ': schaut nicht voraus (' + blick + ')');
    let kurs = b.richtung - a.richtung;
    kurs -= 2 * Math.PI * Math.round(kurs / (2 * Math.PI));
    if (Math.abs(kurs) > .001) assert.equal(Math.sign(p.neigung), Math.sign(kurs), 'Vogel ' + i + ' bei ' + t + ': legt sich nach außen');
  }
});

test('die übrigen Vögel fliegen wie bisher', () => {
  // Aus der Formel, die vor dem Turmschwarm für alle Vögel galt: x, y, z, Richtung, Flügelschlag.
  const bisher = [
    [0, 0, 9, 14, 48.17, 0, 0],
    [0, 12.5, 17.014881, 10.902167, 17.054031, 2.75, -0.93801],
    [0, 100.25, 7.660031, 13.367085, 15.862951, 22.055, -0.957092],
    [2, 0, -16.664341, 14.904584, -34.553417, 2.74, 0.561395],
    [2, 12.5, -15.862931, 15.16933, 6.280279, 6.715, 0.059469],
    [2, 100.25, -29.796293, 20.302405, -36.287122, 34.6195, 0.134791],
    [3, 0, -18.191483, 22.006105, 17.602375, 4.11, 0.005645],
    [3, 12.5, 30.93968, 22.470516, 13.019063, 8.6975, 0.035188],
    [3, 100.25, 6.986749, 21.258214, 6.637331, 40.90175, 0.120041],
  ];
  for (const [i, t] of bisher) assert.equal(turmNummer(i, false), -1);
  for (const [i, t, x, y, z, richtung, schlag] of bisher) for (const beginn of [null, t - 1]) {
    const p = flugpose(i, t, beginn, {});
    assert.equal(p.neigung, 0);
    for (const [name, ist, soll] of [['x', p.x, x], ['y', p.y, y], ['z', p.z, z], ['richtung', p.richtung, richtung], ['schlag', p.schlag, schlag]])
      assert.ok(Math.abs(ist - soll) < 1e-5, 'Vogel ' + i + ' bei ' + t + ' s, ' + name + ': ' + ist + ' statt ' + soll);
  }
});

test('der Turmschwarm steht verteilt am Himmel: meist sind mehrere Vögel zugleich vor dem Platz an der Kirche zu sehen', () => {
  // Blick von Ort 0 (-24 / -20) auf den Turm. Gezählt wird, wer höchstens 35° neben der Blickrichtung fliegt.
  for (const f of FASSUNGEN) {
    let wenig = 0, bilder = 0;
    for (let t = 0; t < 120; t += .5) {
      const sichtbar = f.turm.filter(i => {
        const p = flugpose(i, t, null, { klein: f.klein }), a = Math.atan2(p.z + 20, p.x + 24) - Math.atan2(FLUG_TURM.z + 20, FLUG_TURM.x + 24);
        return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 35 * Math.PI / 180;
      }).length;
      bilder++; if (sichtbar < (f.klein ? 4 : 8)) wenig++;
    }
    assert.ok(wenig / bilder < .05, f.name + ': in ' + Math.round(100 * wenig / bilder) + ' % der Zeit zu wenige Vögel');
  }
});
