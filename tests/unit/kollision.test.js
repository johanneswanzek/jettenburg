'use strict';
// Kollision ohne Browser: Gebäude aus dem Kataster, gedrehte Rechtecke, Weltgrenzen und der Schritt der Spielfigur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { GRENZEN, inDerWelt, baueHausTest, trifftRechteck, trifft, verdeckt, schritt, hindernisRaster, eingeschlossen } = require('../../src/kollision.js');

const wurzel = path.resolve(__dirname, '../..');
function lade(datei, name) {
  const sandbox = {};
  vm.runInNewContext(fs.readFileSync(path.join(wurzel, datei), 'utf8') + '\n;globalThis.__wert=' + name + ';', sandbox, { filename: datei });
  return sandbox.__wert;
}
const KAT = lade('data/kataster.js', 'KAT');
// Die fünf Häuser mit eigener Kollision, wie in src/siedlung.js.
const EINZELBAU = new Set([35404726, 35404730, 35404731, 35538707, 76765563]);
const RADIUS = .285;
const hausTest = baueHausTest(KAT.buildings, EINZELBAU);
const umrisse = KAT.buildings.filter(([id]) => !EINZELBAU.has(id)).map(b => b[3]);

// Zufall mit festem Startwert (mulberry32), damit jeder Lauf dieselben Stichproben nimmt.
function zufall(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Unabhängige Prüfung, bewusst mit anderer Rechnung als im Spiel: Umlaufzahl aus Winkeln statt Zählen der Schnitte.
function imVieleck(p, x, z) {
  let summe = 0;
  p.forEach(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length], ax = a - x, az = b - z, cx = c - x, cz = d - z;
    summe += Math.atan2(ax * cz - az * cx, ax * cx + az * cz);
  });
  return Math.abs(summe) > Math.PI;
}
function randAbstand(p, x, z) {
  return Math.min(...p.map(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length], laenge = Math.hypot(c - a, d - b);
    if (!laenge) return Math.hypot(x - a, z - b);
    const u = (c - a) / laenge, v = (d - b) / laenge, laengs = (x - a) * u + (z - b) * v;
    if (laengs <= 0) return Math.hypot(x - a, z - b);
    if (laengs >= laenge) return Math.hypot(x - c, z - d);
    return Math.abs((x - a) * v - (z - b) * u);
  }));
}
const imHaus = (x, z) => umrisse.some(p => imVieleck(p, x, z));
const naechsterRand = (x, z) => Math.min(...umrisse.map(p => randAbstand(p, x, z)));
const rahmen = p => [Math.min(...p.map(a => a[0])), Math.max(...p.map(a => a[0])), Math.min(...p.map(a => a[1])), Math.max(...p.map(a => a[1]))];

test('Gebäude sperren wie eine unabhängige Prüfung', () => {
  const zahl = zufall(1520), zwischen = (a, b) => a + (b - a) * zahl();
  let innen = 0, aussen = 0, knapp = 0;
  for (let n = 0; n < 2000; n++) {
    // Drei von vier Stichproben liegen an einem Gebäude, die übrigen irgendwo in der Welt.
    let [x0, x1, z0, z1] = [-224, 228, -184, 347];
    if (n % 4) { [x0, x1, z0, z1] = rahmen(umrisse[Math.floor(zahl() * umrisse.length)]); x0 -= 1; x1 += 1; z0 -= 1; z1 += 1; }
    const x = zwischen(x0, x1), z = zwischen(z0, z1), rand = naechsterRand(x, z);
    if (rand < .05) { knapp++; continue; }
    const drin = imHaus(x, z), ort = 'Stelle ' + x + ', ' + z;
    if (drin) innen++; else aussen++;
    assert.equal(hausTest(x, z, .05), drin, ort + ' im Umriss');
    assert.equal(hausTest(x, z, RADIUS), drin || rand < RADIUS, ort + ' mit dem Radius der Spielfigur');
    assert.equal(hausTest(x, z), drin || rand < .3, ort + ' mit dem voreingestellten Radius');
  }
  assert.ok(innen > 400 && aussen > 400 && knapp < 300, 'Stichproben treffen beide Seiten: ' + innen + ' innen, ' + aussen + ' außen, ' + knapp + ' am Rand');

  // Ausgelassene Häuser und das mit `ignore` genannte sperren nicht.
  const innenpunkt = p => {
    const [x0, x1, z0, z1] = rahmen(p);
    for (let n = 0; n < 400; n++) {
      const x = zwischen(x0, x1), z = zwischen(z0, z1);
      if (imVieleck(p, x, z) && randAbstand(p, x, z) > .4) return [x, z];
    }
    return assert.fail('kein Punkt im Umriss gefunden');
  };
  const alle = baueHausTest(KAT.buildings, new Set()), einzeln = KAT.buildings.filter(([id]) => EINZELBAU.has(id));
  assert.equal(einzeln.length, EINZELBAU.size, 'das Kataster kennt alle fünf Einzelbauten');
  for (const [id, , , p] of einzeln) {
    const [x, z] = innenpunkt(p);
    assert.equal(alle(x, z), true, 'Einzelbau ' + id + ' sperrt, wenn er nicht ausgelassen wird');
    assert.equal(hausTest(x, z), false, 'Einzelbau ' + id + ' ist ausgelassen');
    assert.equal(alle(x, z, .3, p), false, 'Einzelbau ' + id + ' sperrt nicht, wenn er übergangen wird');
  }
});

test('gedrehtes Rechteck sperrt innen und lässt außen frei', () => {
  const a = Math.PI / 6, s = Math.sin(a), c = Math.cos(a);
  // 4 m breit und 1 m tief, um 30 Grad gedreht. So legt block() in src/welt.js ein Hindernis ab.
  const o = { x: 10, z: -20, r: 2, t: .5, s, c, a };
  const stelle = (laengs, quer) => [o.x + laengs * c + quer * s, o.z - laengs * s + quer * c];
  const gesperrt = (laengs, quer, rad) => trifftRechteck(o, ...stelle(laengs, quer), rad);
  for (const [laengs, quer] of [[0, 0], [1.9, 0], [-1.9, 0], [0, .45], [0, -.45], [1.9, -.45], [-1.9, .45]])
    assert.equal(gesperrt(laengs, quer, 0), true, laengs + ' längs, ' + quer + ' quer liegt im Rechteck');
  for (const [laengs, quer] of [[2.1, 0], [-2.1, 0], [0, .55], [0, -.55], [2.1, .55], [30, 0]])
    assert.equal(gesperrt(laengs, quer, 0), false, laengs + ' längs, ' + quer + ' quer liegt außerhalb');
  assert.equal(gesperrt(2.25, 0, RADIUS), true, 'der Radius verlängert das Rechteck');
  assert.equal(gesperrt(2.3, 0, RADIUS), false);
  assert.equal(gesperrt(0, .75, RADIUS), true, 'der Radius verbreitert das Rechteck');
  assert.equal(gesperrt(0, .8, RADIUS), false);
  // Dieselbe Stelle am andersherum gedrehten Rechteck ist frei: Die Drehrichtung zählt.
  assert.equal(trifftRechteck({ ...o, s: -s, a: -a }, ...stelle(1.9, 0), 0), false);

  const fern = { ...o, x: 100 }, frei = () => false, mitte = stelle(0, 0);
  assert.equal(trifft(...mitte, RADIUS, frei, [fern, o]), true, 'jedes Hindernis der Liste zählt');
  assert.equal(trifft(...mitte, RADIUS, frei, [fern]), false);
  assert.equal(trifft(...mitte, RADIUS, (...frage) => { assert.deepEqual(frage, [...mitte, RADIUS]); return true; }, []), true, 'ein Haus sperrt auch ohne Hindernis');
});

test('Weltgrenzen sperren', () => {
  assert.deepEqual(GRENZEN, [-224, 228, -184, 347]);
  for (const [x, z] of [[0, 0], [-223.99, 0], [227.99, 0], [0, -183.99], [0, 346.99]]) assert.equal(inDerWelt(x, z), true, x + ', ' + z);
  for (const [x, z] of [[-224, 0], [228, 0], [0, -184], [0, 347], [-300, 0], [300, 0], [0, -300], [0, 400]]) assert.equal(inDerWelt(x, z), false, x + ', ' + z);
});

test('Schritt gleitet an einer Wand entlang', () => {
  // Zwei Wände im rechten Winkel: eine im Osten (x über 1), eine im Süden (z über 1).
  const osten = x => x < 1, sueden = (x, z) => z < 1, ecke = (x, z) => osten(x) && sueden(x, z);
  assert.deepEqual(schritt(.9, 0, .5, .25, osten, osten), [.9, .25], 'an der Ostwand bleibt die Bewegung nach Süden');
  assert.deepEqual(schritt(0, .9, .25, .5, sueden, sueden), [.25, .9], 'an der Südwand bleibt die Bewegung nach Osten');
  assert.deepEqual(schritt(.9, .9, .5, .5, ecke, ecke), [.9, .9], 'in der Ecke geht es nicht weiter');
  assert.deepEqual(schritt(0, 0, .5, .25, ecke, ecke), [.5, .25], 'ohne Hindernis der volle Schritt');
  assert.deepEqual(schritt(.3, .4, 0, 0, () => assert.fail('ohne Bewegung keine Prüfung'), () => assert.fail()), [.3, .4]);
});

test('Schritt weicht einer Person seitlich aus und lässt niemanden festsitzen', () => {
  const offen = () => true, nah = ([x, z], [u, v]) => assert.ok(Math.hypot(x - u, z - v) < 1e-12, x + ', ' + z + ' statt ' + u + ', ' + v);
  // Geradeaus steht jemand: erst nach der einen Seite, dann nach der anderen, zuletzt trotzdem geradeaus.
  nah(schritt(0, 0, 1, 0, offen, x => x < .9), [.79, .57]);
  nah(schritt(0, 0, 1, 0, offen, (x, z) => x < .9 && z < 0), [.79, -.57]);
  nah(schritt(0, 0, 0, 1, offen, (x, z) => z < .9), [-.57, .79]);
  nah(schritt(2, 3, 1, .5, offen, () => false), [3, 3.5]);
});

test('Schritt führt nie in ein Gebäude', () => {
  const offen = (x, z) => inDerWelt(x, z) && !trifft(x, z, RADIUS, hausTest, []);
  let gebaeude = 0;
  for (const p of umrisse) {
    // Die längste Wand, mindestens 5 m: Wer von der Mitte aus 2,2 m weit gleitet, kommt nicht um die Hausecke.
    const waende = p.map((a, i) => ({ a, b: p[(i + 1) % p.length] })).map(w => ({ ...w, laenge: Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) }));
    const { a, b, laenge } = waende.reduce((m, w) => w.laenge > m.laenge ? w : m);
    if (laenge < 5) continue;
    for (const seite of [1, -1]) {
      const u = seite * (b[1] - a[1]) / laenge, v = -seite * (b[0] - a[0]) / laenge;
      let x = (a[0] + b[0]) / 2 + u, z = (a[1] + b[1]) / 2 + v;
      if (!offen(x, z)) continue;
      // So weit kommt die Spielfigur im Lauf je Aufruf von walkStep() höchstens: 4,65 m/s, 0,072 s je Bild, drei Schritte.
      const weite = 4.65 * .072 / 3;
      for (let n = 0; n < 20; n++) [x, z] = schritt(x, z, -u * weite, -v * weite, offen, offen);
      const ort = 'Gebäude bei ' + a + ', Figur bei ' + x + ', ' + z;
      assert.equal(imHaus(x, z), false, ort + ' steht im Haus');
      const rand = naechsterRand(x, z);
      assert.ok(rand >= RADIUS - 1e-9, ort + ' ragt in die Wand');
      assert.ok(rand < RADIUS + weite + 1e-9, ort + ' ist gar nicht an der Wand angekommen');
      gebaeude++;
    }
  }
  assert.ok(gebaeude >= 5, 'mindestens fünf Gebäude geprüft, waren ' + gebaeude);
});

test('Schritt gleitet auch an schräg stehenden Häusern, statt hängen zu bleiben', () => {
  const offen = (x, z) => inDerWelt(x, z) && !trifft(x, z, RADIUS, hausTest, []);
  const weite = 4.65 / 60 / 3;
  let gelaufen = 0, haengt = 0;
  for (const p of umrisse) for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], laenge = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (laenge < 6) continue;
    const lx = (b[0] - a[0]) / laenge, lz = (b[1] - a[1]) / laenge;
    for (const seite of [1, -1]) {
      const nx = seite * lz, nz = -seite * lx, start = [(a[0] + b[0]) / 2 + nx * .45, (a[1] + b[1]) / 2 + nz * .45];
      if (!offen(...start) || imHaus(...start)) continue;
      // 45 Grad auf die Wand zu, eine halbe Sekunde lang.
      const dx = (lx - nx) * Math.SQRT1_2 * weite, dz = (lz - nz) * Math.SQRT1_2 * weite;
      // Nur freie Wände zählen, nicht Winkel zwischen zwei Häusern.
      if (![.5, 1, 1.5, 2].every(m => offen(start[0] + lx * m, start[1] + lz * m))) continue;
      let [x, z] = start;
      for (let n = 0; n < 90; n++) { [x, z] = schritt(x, z, dx, dz, offen, offen); assert.equal(imHaus(x, z), false); }
      gelaufen++;
      if ((x - start[0]) * lx + (z - start[1]) * lz < .5 * 90 * weite) haengt++;
    }
  }
  assert.ok(gelaufen > 100, 'nur ' + gelaufen + ' Wände geprüft');
  assert.equal(haengt, 0, haengt + ' von ' + gelaufen + ' Wänden halten die Figur fest');
});

test('Startpunkt ist frei', () => {
  assert.equal(inDerWelt(-36, -14), true);
  assert.equal(trifft(-36, -14, RADIUS, hausTest, []), false);
});

test('verdeckt: Wand zwischen zwei Punkten, Lücke daneben, gedrehtes Haus, Randfälle', () => {
  const a = { x: 0, z: 0 }, b = { x: 4, z: 0 }, frei = () => false;
  const wand = (von, bis) => (x, z) => Math.abs(x - 2) < .15 && z > von && z < bis;
  assert.equal(verdeckt(a, b, frei), false, 'freies Feld');
  assert.equal(verdeckt(a, b, wand(-3, .5)), true, 'Wand dazwischen');
  assert.equal(verdeckt(b, a, wand(-3, .5)), true, 'in Gegenrichtung ebenso');
  assert.equal(verdeckt(a, b, wand(.5, 3)), false, 'Wand neben der Linie');
  const haus = { x: 2, z: 0, r: 1, t: .2, s: Math.SQRT1_2, c: Math.SQRT1_2 };
  assert.equal(verdeckt(a, b, (x, z) => trifftRechteck(haus, x, z, .04)), true, 'gedrehtes Haus');
  assert.equal(verdeckt(a, a, () => true), false, 'gleicher Ort');
  assert.equal(verdeckt(a, { x: NaN, z: 0 }, () => true), false, 'ungültiger Ort');
  assert.equal(verdeckt(a, { x: .2, z: 0 }, () => true), false, 'dicht beieinander, kein Punkt dazwischen');
});

test('Das Raster der Hindernisse antwortet wie die ganze Liste, auch nach Zuwachs und Abbau', () => {
  const wuerfel = zufall(41), liste = [], raster = hindernisRaster(liste), niemand = () => false;
  const neu = () => { const a = wuerfel() * 6.3; liste.push({ x: wuerfel() * 120 - 60, z: wuerfel() * 120 - 60, r: .1 + wuerfel() * 6, t: .1 + wuerfel() * 3, s: Math.sin(a), c: Math.cos(a), a }); };
  const vergleiche = () => { for (let i = 0; i < 4000; i++) { const x = wuerfel() * 130 - 65, z = wuerfel() * 130 - 65, rad = i % 9 ? wuerfel() : 2.5; assert.equal(trifft(x, z, rad, niemand, raster(x, z, rad)), trifft(x, z, rad, niemand, liste)); } };
  assert.equal(raster(0, 0, .3).length, 0);
  for (let i = 0; i < 300; i++) neu();
  vergleiche();
  for (let i = 0; i < 80; i++) neu();
  vergleiche();
  // Weg und wieder dazu, die Länge bleibt gleich (ladeDinge() ohne Netz).
  for (let i = 0; i < 50; i++) liste.splice(i * 3, 1);
  for (let i = 0; i < 50; i++) neu();
  vergleiche();
  liste.length = 0;
  vergleiche();
});

test('Eingeschlossen ist, wer aus einem umzäunten Fleck nicht herauskommt', () => {
  const zaun = luecke => (x, z) => !(Math.max(Math.abs(x), Math.abs(z)) > 3 && Math.max(Math.abs(x), Math.abs(z)) < 3.6 && !(luecke && Math.abs(x) < .6));
  assert.equal(eingeschlossen(1, 1, zaun(false)), true);
  assert.equal(eingeschlossen(1, 1, zaun(true)), false, 'durch die Lücke geht es hinaus');
  assert.equal(eingeschlossen(9, 9, zaun(false)), false, 'draußen');
});
