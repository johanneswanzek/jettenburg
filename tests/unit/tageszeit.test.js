'use strict';
// Uhr, Übergänge des Lichts und Licht in den Fenstern. Dieselbe Datei läuft im Browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const { UHR, rueckeUhr, lichtZur, tageszeitName, mischeWerte, fensterlicht, fensterwert, zeigerwinkel } = require('../../src/tageszeit.js');
const { STIMMUNGEN, LUFTWERTE } = require('../../src/lichtstimmung.js');

const nah = (a, b, toleranz = 1e-6) => Math.abs(a - b) <= toleranz;
const grad = ([x, y, z]) => Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI;

test('eine Spielstunde dauert zwei Minuten, nachts eine halbe', () => {
  assert.equal(UHR.start, 10);
  assert.ok(nah(rueckeUhr({ tag: 1, stunde: 10 }, 120).stunde, 11));
  assert.ok(nah(rueckeUhr({ tag: 1, stunde: 1 }, 30).stunde, 2));
  // 21.5 bis 22 dauert 60 s, danach gilt das schnelle Tempo.
  assert.ok(nah(rueckeUhr({ tag: 1, stunde: 21.5 }, 90).stunde, 23));
  // 4.5 bis 5 dauert 15 s, danach gilt wieder das langsame.
  assert.ok(nah(rueckeUhr({ tag: 3, stunde: 4.5 }, 75).stunde, 5.5));
  const spaeter = rueckeUhr({ tag: 1, stunde: 23.5 }, 30);
  assert.equal(spaeter.tag, 2);
  assert.ok(nah(spaeter.stunde, .5));
});

test('viele kleine Schritte ergeben dasselbe wie ein großer', () => {
  const tag = (17 * 2 + 7 * .5) * 60, ganz = rueckeUhr({ tag: 1, stunde: 10 }, tag * 2);
  assert.equal(ganz.tag, 3);
  assert.ok(nah(ganz.stunde, 10));
  let uhr = { tag: 1, stunde: 10 };
  for (let k = 0; k < tag * 20; k++) {
    uhr = rueckeUhr(uhr, .05);
    assert.ok(uhr.stunde >= 0 && uhr.stunde < 24);
  }
  assert.ok(nah(uhr.stunde + 24 * uhr.tag, 58, 1e-4));
});

test('Stützstellen der Tageszeiten', () => {
  for (const [stunde, name] of [[0, 'nacht'], [5, 'nacht'], [6.5, 'morgen'], [9.5, 'nachmittag'], [13, 'nachmittag'], [16.5, 'nachmittag'], [19, 'abend'], [21.5, 'nacht'], [23.99, 'nacht']])
    assert.deepEqual(lichtZur(stunde), { von: name, nach: name, anteil: 0 }, String(stunde));
  assert.deepEqual([5.2, 6.2, 9, 17, 18.5, 20, 21].map(tageszeitName), ['nacht', 'morgen', 'nachmittag', 'nachmittag', 'abend', 'abend', 'nacht']);
});

test('alle Werte des Lichts laufen stetig durch den Tag', () => {
  const flach = stunde => {
    const { von, nach, anteil } = lichtZur(stunde), { licht, luft } = mischeWerte(von, nach, anteil);
    const { sonneVersatz, sonneFarbe, ...rest } = licht;
    // Was mit der Kraft des Gestirns malgenommen wird, zählt nur als Produkt.
    const farbe = sonneFarbe.map(v => v * licht.sonneStaerke);
    // Der Dunst zur Sonne hin und von ihr weg: Wechselt sie die Seite, müssen beide gleich sein.
    return { ...rest, farbe, ...luft, glut: luft.glut.map(v => v * luft.glutStaerke) };
  };
  let vorher = flach(0);
  for (let k = 1; k <= 24000; k++) {
    const jetzt = flach(k / 1000 % 24);
    for (const [feld, wert] of Object.entries(jetzt)) [wert].flat().forEach((v, i) => {
      const alt = [vorher[feld]].flat()[i];
      assert.ok(Math.abs(v - alt) < .003 * Math.max(4, Math.abs(alt)), feld + ' springt um ' + (k / 1000) + ' Uhr: ' + alt + ' auf ' + v);
    });
    vorher = jetzt;
  }
});

test('die Richtung springt nur, wenn kein Gestirn scheint, und die Sonne sinkt nie unter 3,9 Grad', () => {
  const lies = stunde => { const { von, nach, anteil } = lichtZur(stunde); return mischeWerte(von, nach, anteil); };
  let vorher = lies(0);
  for (let k = 1; k < 24000; k++) {
    const jetzt = lies(k / 1000), a = vorher.licht, b = jetzt.licht;
    if (b.sonneStaerke > 0) assert.ok(grad(b.sonneVersatz) >= 3.9, k / 1000 + ' Uhr: ' + grad(b.sonneVersatz));
    const cosinus = a.sonneVersatz.reduce((s, v, i) => s + v * b.sonneVersatz[i], 0) / Math.hypot(...a.sonneVersatz) / Math.hypot(...b.sonneVersatz);
    if (cosinus < .9999) {
      assert.ok(Math.max(a.sonneStaerke, b.sonneStaerke) < .05, 'Sprung bei Stärke ' + b.sonneStaerke);
      jetzt.luft.kuehl.forEach((v, i) => assert.ok(Math.abs(v - jetzt.luft.warm[i]) < .01, 'der Dunst hat beim Wechsel keine helle Seite'));
    }
    vorher = jetzt;
  }
});

test('an den Enden gelten genau die Werte der Stimmungen', () => {
  for (const name of Object.keys(STIMMUNGEN)) {
    const { licht, luft } = mischeWerte(name, name, 0);
    assert.deepEqual(licht.sonneVersatz, STIMMUNGEN[name].sonneVersatz);
    assert.equal(licht.belichtung, STIMMUNGEN[name].belichtung);
    const [r, g, b] = licht.sonneFarbe.map(v => Math.round(v * 255));
    assert.equal(r << 16 | g << 8 | b, STIMMUNGEN[name].sonneFarbe);
    for (const k of ['kuehl', 'warm', 'glut', 'glutStaerke', 'dunst', 'strahlen', 'umgebungHelle', 'nachtsicht']) assert.deepEqual(luft[k], LUFTWERTE[name][k], name + '.' + k);
  }
});

test('die Zeiger der Turmuhr stehen zur Stunde richtig', () => {
  const grad = stunde => zeigerwinkel(stunde).map(w => Math.round(w * 180 / Math.PI));
  assert.deepEqual([0, 3, 10.5, 12, 18.25].map(grad), [[0, 0], [90, 0], [315, 180], [0, 0], [188, 90]]);
});

test('Fensterlicht über den Tag', () => {
  for (const [stunde, wert] of [[13, 0], [18.5, 0], [19.5, .5], [20.5, 1], [21.5, 1], [23, .15], [2, .15], [6.25, .4], [7, .2], [7.5, 0]]) assert.ok(nah(fensterlicht(stunde), wert), stunde + ' Uhr: ' + fensterlicht(stunde));
});

test('die Zufallswerte der Fenster sind gleichmäßig verteilt', () => {
  const faecher = Array(10).fill(0);
  let n = 0;
  for (let x = -100; x < 100; x += 3.7) for (let z = -100; z < 100; z += 4.3) for (const y of [1.6, 4.4]) { const w = fensterwert(x, y, z); assert.ok(w >= 0 && w < 1); faecher[Math.floor(w * 10)]++; n++; }
  for (const zahl of faecher) assert.ok(Math.abs(zahl / n - .1) < .02, faecher.join(' '));
});
