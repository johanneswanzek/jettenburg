'use strict';
// Rechnung des Ballspiels am Dorfbrunnen: Bahn des Balls, Wahl des Kindes, freie Strecke. Läuft ohne Browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ballbahn, punktAuf, waehleKind, streckeFrei, abstandZurStrecke, schussplatz } = require('../../src/ballspiel.js');

const TRINE = { x: -40.7, z: -18.2 }, HAENSCHEN = { x: -37.3, z: -14.8 }, DAUER = 1.2;
const nahe = (ist, soll, text, grenze = 1e-5) => assert.ok(Math.abs(ist - soll) <= grenze, text + ': ' + ist + ' statt ' + soll);

// Mit der Formel berechnet, die vor dem Herauslösen in playGame() stand. Je Zeile x, z, h, s zu den Zeitpunkten 0, 1/19 … 1.
const FRUEHER = [
  [-40.494939, -17.994939, 0, 0.29],
  [-40.312233, -17.812233, 0.188613, 0.548385],
  [-40.132344, -17.632344, 0.338094, 0.802787],
  [-39.95527, -17.45527, 0.448445, 1.053207],
  [-39.781012, -17.281012, 0.519664, 1.299645],
  [-39.609571, -17.109571, 0.551751, 1.5421],
  [-39.440945, -16.940945, 0.544708, 1.780573],
  [-39.275135, -16.775135, 0.498533, 2.015063],
  [-39.112141, -16.612141, 0.413227, 2.245572],
  [-38.951963, -16.451963, 0.288789, 2.472097],
  [-38.794601, -16.294601, 0.12522, 2.694641],
  [-38.640055, -16.140055, 0.034936, 2.913202],
  [-38.488325, -15.988325, 0.105373, 3.127781],
  [-38.339411, -15.839411, 0.136678, 3.338377],
  [-38.193313, -15.693313, 0.128852, 3.544991],
  [-38.05003, -15.55003, 0.081894, 3.747623],
  [-37.909564, -15.409564, 0, 3.946272],
  [-37.771914, -15.271914, 0, 4.140939],
  [-37.637079, -15.137079, 0, 4.331624],
  [-37.505061, -15.005061, 0, 4.518326]
];

test('zwischen den Kindern fliegt der Ball wie vor dem Herauslösen der Formel', () => {
  assert.equal(FRUEHER.length, 20);
  FRUEHER.forEach((soll, i) => {
    const { x, z, h, s } = ballbahn(TRINE, HAENSCHEN, i / 19, DAUER);
    [x, z, h, s].forEach((wert, k) => nahe(wert, soll[k], 'Zeitpunkt ' + i + ', ' + 'xzhs'[k]));
  });
});

test('die Bahn beginnt und endet am Boden, je 29 cm vor ihren Punkten', () => {
  for (const [von, nach] of [[TRINE, HAENSCHEN], [HAENSCHEN, TRINE], [{ x: 0, z: 0 }, { x: 0, z: 1 }]]) {
    const anfang = ballbahn(von, nach, 0, DAUER), ende = ballbahn(von, nach, 1, DAUER);
    nahe(Math.hypot(anfang.x - von.x, anfang.z - von.z), .29, 'Anfang');
    nahe(Math.hypot(ende.x - nach.x, ende.z - nach.z), .29, 'Ende');
    assert.equal(anfang.h, 0);
    assert.equal(ende.h, 0);
  }
});

test('der Ball springt zweimal, der zweite Sprung ist flacher, dann rollt er', () => {
  const hoehen = Array.from({ length: 201 }, (_, i) => ballbahn(TRINE, HAENSCHEN, i / 200, DAUER).h);
  const gipfel = hoehen.filter((h, i) => i && i < 200 && h > hoehen[i - 1] && h >= hoehen[i + 1]);
  assert.equal(gipfel.length, 2);
  assert.ok(gipfel[1] < .5 * gipfel[0], 'Gipfel ' + gipfel);
  assert.ok(hoehen.every(h => h >= 0), 'nie unter dem Boden');
  assert.ok(hoehen.slice(168).every(h => h === 0), 'ab 84 % der Zeit rollt er');
  nahe(ballbahn(TRINE, HAENSCHEN, .56, DAUER).h, 0, 'Aufprall dazwischen');
});

test('gemeint ist das Kind näher an der Blickrichtung, auch über die Naht des Winkels hinweg', () => {
  const kinder = [{ x: -3, z: -3 }, { x: 3, z: -3 }];   // 45° links und rechts von Norden
  assert.equal(waehleKind({ x: 0, z: 0, yaw: -.5 }, kinder), 0);
  assert.equal(waehleKind({ x: 0, z: 0, yaw: .5 }, kinder), 1);
  assert.equal(waehleKind({ x: 0, z: 0, yaw: .5 }, kinder, 0), 1, 'ein klarer Blick schlägt die bisherige Wahl');
  assert.equal(waehleKind({ x: 0, z: 0, yaw: .5 + 4 * Math.PI }, kinder), 1, 'mehrfach um sich selbst gedreht');
  const sueden = [{ x: -1, z: 5 }, { x: 4, z: 5 }];
  assert.equal(waehleKind({ x: 0, z: 0, yaw: Math.PI }, sueden), 0);
  assert.equal(waehleKind({ x: 0, z: 0, yaw: -Math.PI }, sueden), 0);
});

test('bei weniger als 6° Unterschied bleibt die bisherige Wahl', () => {
  const kinder = [{ x: -3, z: -3 }, { x: 3, z: -3 }], grad = Math.PI / 180, blick = g => ({ x: 0, z: 0, yaw: g * grad });
  for (const bisher of [0, 1]) {
    for (const g of [-2.9, 0, 2.9]) assert.equal(waehleKind(blick(g), kinder, bisher), bisher, g + '° mit ' + bisher);
    assert.equal(waehleKind(blick(-3.1), kinder, bisher), 0);
    assert.equal(waehleKind(blick(3.1), kinder, bisher), 1);
  }
  assert.equal(waehleKind(blick(2), kinder, null), 1, 'ohne bisherige Wahl entscheidet der kleinere Winkel');
});

test('ein Hindernis auf der Strecke wird gefunden, eines daneben nicht', () => {
  const von = { x: 0, z: 0 }, nach = { x: 3, z: 1 }, neben = (x, z) => (a, b) => Math.hypot(a - x, b - z) > .15;
  assert.equal(streckeFrei(von, nach, () => true), true);
  assert.equal(streckeFrei(von, nach, neben(1.5, .5)), false, 'mitten auf der Strecke');
  assert.equal(streckeFrei(von, nach, neben(0, 0)), false, 'am Anfang');
  assert.equal(streckeFrei(von, nach, neben(3, 1)), false, 'am Ende');
  assert.equal(streckeFrei(von, nach, neben(1.5, 1.2)), true, 'daneben');
  const punkte = [];
  streckeFrei(von, nach, (x, z) => punkte.push({ x, z }));
  for (let i = 1; i < punkte.length; i++) assert.ok(Math.hypot(punkte[i].x - punkte[i - 1].x, punkte[i].z - punkte[i - 1].z) <= .2 + 1e-9, 'höchstens .2 m Abstand');
  assert.equal(streckeFrei(von, von, () => true), true, 'Strecke ohne Länge');
});

test('Abstand zur Strecke endet an ihren Enden', () => {
  const von = { x: 0, z: 0 }, nach = { x: 4, z: 0 };
  assert.deepEqual(abstandZurStrecke({ x: 1, z: 2 }, von, nach), { x: 1, z: 0, d: 2 });
  assert.equal(abstandZurStrecke({ x: -3, z: 4 }, von, nach).d, 5);
  assert.equal(abstandZurStrecke({ x: 7, z: 4 }, von, nach).d, 5);
});

test('wer den Ball holt, steht 35 cm davor und nie in der Schussbahn', () => {
  const ball = { x: 1, z: 1 }, ziel = { x: 5, z: 1 };
  assert.deepEqual(schussplatz(ball, { x: -2, z: 1 }, ziel), punktAuf(ball, { x: -2, z: 1 }, .35), 'von hinten kommend bleibt er auf seinem Weg');
  for (let w = 0; w < 360; w += 15) {
    const kind = { x: 1 + 2 * Math.cos(w * Math.PI / 180), z: 1 + 2 * Math.sin(w * Math.PI / 180) }, platz = schussplatz(ball, kind, ziel);
    nahe(Math.hypot(platz.x - 1, platz.z - 1), .35, w + '°: Abstand zum Ball');
    assert.ok(abstandZurStrecke(platz, ball, ziel).d > .34, w + '°: steht in der Bahn');
    assert.ok((platz.z - 1) * (kind.z - 1) >= -1e-9, w + '°: bleibt auf seiner Seite');
  }
});
