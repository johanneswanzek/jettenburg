'use strict';
// Wäsche auf der Leine: Der Stoff hängt an den Klammern, die Klammern sitzen auf der Leine, darunter weht der Saum.
const test = require('node:test');
const assert = require('node:assert/strict');
const { TUCH, leinenhoehe, tuchanlage, tuchform } = require('../../src/waeschetuch.js');

// Die Leine am Friedrichsplatz: 5,32 m, 16 gerade Abschnitte, fünf Tücher (src/alltag.js, waschtag).
const LAENGE = 5.32, ANZAHL = 5, BREIT = TUCH.spalten + 1;
const sag = q => 2.58 + .51 * (q / LAENGE) ** 2 - .134;
const stuetzen = Array.from({ length: 17 }, (_, i) => [(i / 16 - .5) * LAENGE, sag((i / 16 - .5) * LAENGE)]);
// Die Gerade zwischen den beiden Stützstellen links und rechts von q, unabhängig von leinenhoehe() gerechnet.
const gerade = q => {
  const i = Math.min(15, Math.floor((q / LAENGE + .5) * 16)), [[a, ya], [b, yb]] = [stuetzen[i], stuetzen[i + 1]];
  return ya + (yb - ya) * (q - a) / (b - a);
};
// Drei Windphasen: schwacher, mittlerer und starker Wind.
const ZEITEN = [6.6, 9.1, 11.2];

// Baut ein Tuch wie waschtag(): Punkte wie THREE.PlaneGeometry, Reihe für Reihe von oben links.
function haenge(platz, { breite = .8, hoehe = 1.1, phase = 2.1, boe = -26.65 * .14 } = {}) {
  const mitte = LAENGE * ((platz + .5) / ANZAHL - .5), init = new Float32Array(BREIT * (TUCH.reihen + 1) * 3);
  for (let k = 0; k < init.length / 3; k++) {
    init[k * 3] = (k % BREIT / TUCH.spalten - .5) * breite;
    init[k * 3 + 1] = (.5 - Math.floor(k / BREIT) / TUCH.reihen) * hoehe;
  }
  const leine = Array.from({ length: BREIT }, (_, c) => leinenhoehe(mitte + (c / TUCH.spalten - .5) * breite, stuetzen) - leinenhoehe(mitte, stuetzen));
  const tuch = tuchanlage(init, { breite, hoehe, phase, boe, leine });
  const ziel = new Float32Array(init.length);
  return {
    init, ziel, mitte, breite, hoehe,
    // Punkt der Spalte und Reihe zur Zeit t in den Maßen der Leine: Ort entlang der Leine, Höhe, Tiefe.
    zur(t) { tuchform(init, ziel, tuch, t); return (spalte, reihe) => { const k = (reihe * BREIT + spalte) * 3; return [mitte + ziel[k], leinenhoehe(mitte, stuetzen) - hoehe / 2 + ziel[k + 1], ziel[k + 2]]; }; }
  };
}

test('die Höhe der Leine liegt auf der Geraden zwischen zwei Stützstellen', () => {
  for (const [q, y] of stuetzen) assert.ok(Math.abs(leinenhoehe(q, stuetzen) - y) < 1e-9);
  for (let q = -2.6; q < 2.6; q += .037) assert.ok(Math.abs(leinenhoehe(q, stuetzen) - gerade(q)) < 1e-9, 'bei ' + q);
});

for (const [name, platz] of [['äußeres Tuch links', 0], ['mittleres Tuch', 2], ['äußeres Tuch rechts', 4]])
  test(name + ': Stoff, Klammer und Leine treffen sich in jeder Windphase', () => {
    const tuch = haenge(platz);
    for (const t of ZEITEN) for (const spalte of TUCH.klammern) {
      const [q, y, z] = tuch.zur(t)(spalte, 0), ort = tuch.mitte + (spalte / TUCH.spalten - .5) * tuch.breite;
      const abstand = Math.hypot(q - ort, y - gerade(ort), z);
      assert.ok(abstand <= .002, 'Spalte ' + spalte + ' bei ' + t + ' s: ' + (abstand * 1000).toFixed(1) + ' mm');
    }
  });

// Eine Auswahl quer durch die Maße, Phasen und Böen, die waschtag() vergibt.
const AUSWAHL = [];
for (let i = 0; i < 40; i++) AUSWAHL.push([i % ANZAHL, { breite: LAENGE / ANZAHL * (.63 + .27 * (i % 7) / 6), hoehe: .72 + .76 * (i % 9) / 8, phase: 6 * i / 40, boe: -7 + i * .65 }]);
const alle = funktion => { for (const [platz, masse] of AUSWAHL) for (const t of [0, ...ZEITEN]) funktion(haenge(platz, masse), t, JSON.stringify([platz, masse, t])); };

test('zwischen den Klammern hängt die Oberkante höchstens 10 mm unter der Leine, die Ecken kippen nach unten', () => {
  const [links, rechts] = TUCH.klammern;
  alle((tuch, t, wo) => {
    const punkt = tuch.zur(t);
    for (let c = links; c <= rechts; c++) {
      const [q, y, z] = punkt(c, 0), tiefer = gerade(q) - y;
      assert.ok(tiefer > -.0005 && tiefer <= .01 && Math.abs(z) < 1e-6, wo + ' Spalte ' + c + ': ' + (tiefer * 1000).toFixed(1) + ' mm');
    }
    for (const [ecke, klammer] of [[0, links], [TUCH.spalten, rechts]]) {
      const kippt = punkt(klammer, 0)[1] - punkt(ecke, 0)[1];
      assert.ok(kippt > .015 && kippt < .035, wo + ' Ecke ' + ecke + ': ' + (kippt * 1000).toFixed(1) + ' mm');
    }
  });
});

test('der Saum weht, seine beiden Ecken verschieden, und dieselbe Zeit ergibt dieselben Punkte', () => {
  for (const [platz, masse] of AUSWAHL) {
    const tuch = haenge(platz, masse), wo = JSON.stringify([platz, masse]);
    const saum = ZEITEN.map(t => { const p = tuch.zur(t); return Array.from({ length: BREIT }, (_, c) => p(c, TUCH.reihen)); });
    const weg = (a, b) => Math.max(...a.map((p, c) => Math.hypot(p[0] - b[c][0], p[1] - b[c][1], p[2] - b[c][2])));
    for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) assert.ok(weg(saum[a], saum[b]) > .02, wo + ': ' + weg(saum[a], saum[b]));
    const ecken = saum.map(s => Math.hypot(s[0][1] - s.at(-1)[1], s[0][2] - s.at(-1)[2]));
    assert.ok(Math.max(...ecken) > .03, wo + ': Ecken ' + ecken);
    tuch.zur(ZEITEN[0]);
    const einmal = tuch.ziel.slice();
    for (let t = 0; t < 40; t += .37) tuch.zur(t);
    tuch.zur(ZEITEN[0]);
    assert.deepEqual(tuch.ziel, einmal);
  }
});

test('der Stoff dehnt sich kaum, klappt nirgends um und bleibt im eigenen Platz auf der Leine', () => {
  alle((tuch, t, wo) => {
    const p = tuch.zur(t), laenge = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (let c = 0; c < BREIT; c++) {
      let faden = 0;
      for (let j = 1; j <= TUCH.reihen; j++) faden += laenge(p(c, j), p(c, j - 1));
      assert.ok(Math.abs(faden / tuch.hoehe - 1) < .04, wo + ' Spalte ' + c + ': Kettfaden ' + faden + ' statt ' + tuch.hoehe);
    }
    for (let j = 0; j <= TUCH.reihen; j++) {
      let faden = 0;
      for (let c = 1; c < BREIT; c++) faden += laenge(p(c, j), p(c - 1, j));
      // Schwankt mit den Böen, außerhalb der Auswahl bis 34 %. Die frühere Formel kam auf 36 %.
      assert.ok(faden / tuch.breite > .9 && faden / tuch.breite < 1.2, wo + ' Reihe ' + j + ': Schussfaden ' + faden + ' statt ' + tuch.breite);
      for (let c = 0; c < BREIT; c++) assert.ok(Math.abs(p(c, j)[0] - tuch.mitte) < LAENGE / ANZAHL / 2, wo + ' ragt zum Nachbarn');
    }
    // Von vorn gesehen behält jedes Dreieck seinen Umlaufsinn.
    for (let j = 0; j < TUCH.reihen; j++) for (let c = 0; c < TUCH.spalten; c++) {
      const a = p(c, j), b = p(c, j + 1), d = p(c + 1, j + 1), e = p(c + 1, j);
      for (const [u, v, w] of [[a, b, e], [b, d, e]])
        assert.ok((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]) > 0, wo + ' Feld ' + c + '/' + j + ' ist umgeklappt');
    }
  });
});

test('auch bei schwachem Wind hängt der Saum unter der Leine', () => {
  alle((tuch, t, wo) => {
    const p = tuch.zur(t);
    for (let c = 0; c < BREIT; c++) assert.ok(p(c, 0)[1] - p(c, TUCH.reihen)[1] > .7 * tuch.hoehe, wo + ' Spalte ' + c);
  });
});

// Stärke und Vorlauf eines Takts (rad/s) in einem Verlauf über die Zeit, gemittelt über 20 Böen.
function takt(tuch, spalten, reihe, kreis) {
  const dauer = 20 * 2 * Math.PI / .71, schritte = 4000;
  let s = 0, c = 0, min = Infinity, max = -Infinity;
  for (let i = 0; i < schritte; i++) {
    const t = i * dauer / schritte, p = tuch.zur(t), z = spalten.reduce((summe, spalte) => summe + p(spalte, reihe)[2], 0) / spalten.length;
    s += z * Math.sin(kreis * t); c += z * Math.cos(kreis * t); min = Math.min(min, z); max = Math.max(max, z);
  }
  return { staerke: 2 * Math.hypot(s, c) / schritte, phase: Math.atan2(c, s), spanne: max - min };
}

test('eine Böe hebt den Saum weit aus, und zwar vor der Mitte des Tuchs', () => {
  const tuch = haenge(2), alleSpalten = Array.from({ length: BREIT }, (_, c) => c);
  const saum = takt(tuch, alleSpalten, TUCH.reihen, .71), mitte = takt(tuch, alleSpalten, 5, .71);
  assert.ok(saum.spanne > .1, 'Saum schwankt nur um ' + saum.spanne);
  assert.ok(saum.staerke > .05, 'Böe zu schwach: ' + saum.staerke);
  const vorlauf = Math.atan2(Math.sin(saum.phase - mitte.phase), Math.cos(saum.phase - mitte.phase));
  assert.ok(vorlauf > .2, 'Vorlauf ' + vorlauf);
});

test('die freien Ecken schlagen schnell, die Mitte des Saums nicht', () => {
  const tuch = haenge(2);
  for (const ecke of [0, TUCH.spalten]) assert.ok(takt(tuch, [ecke], TUCH.reihen, 4.6).staerke > .01);
  assert.ok(takt(tuch, [TUCH.spalten / 2], TUCH.reihen, 4.6).staerke < .005);
});
