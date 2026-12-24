'use strict';
// Wege, Tagespläne und Umfeld der Bewohner ohne Browser: Netz über dem echten Kataster, freie Plätze, Auswahl von Leuten und Ereignissen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { baueHausTest } = require('../../src/kollision.js');
const { baueWegenetz, naechsterKnoten, sucheWeg, tasteZumNetz } = require('../../src/wegenetz.js');
const { ARBEITEN, BEWOHNER, ARBEITSPLAETZE, stellePlaetze, vorhaben } = require('../../src/tagesplan.js');
const { EREIGNISSE, UMFELD, durchzug, versetze, waehleEreignis, wenigLos } = require('../../src/umfeld.js');

const KAT = vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../data/kataster.js'), 'utf8') + '\n;KAT');
const haus = baueHausTest(KAT.buildings, new Set()), frei = (x, z, r = .4) => !haus(x, z, r);
const netz = baueWegenetz(KAT.roads, frei);
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const laenge = weg => weg.reduce((s, p, i) => i ? s + abstand(p, weg[i - 1]) : 0, 0);
function zufall(saat) { let s = saat; return () => ((s = Math.imul(s, 1664525) + 1013904223 >>> 0) / 4294967296); }
const zumWeg = (x, z) => netz.knoten.reduce((b, k) => abstand(k, { x, z }) < abstand(b, { x, z }) ? k : b);
const plaetze = stellePlaetze({ frei, aufWeg: () => false, erreichbar: (x, z) => naechsterKnoten(netz, x, z) >= 0, zumWeg });

test('Das Wegenetz verbindet das Dorf, und kein Weg führt durch ein Haus', () => {
  assert.ok(netz.groesse > 3500, netz.groesse + ' Knoten hängen zusammen');
  const weg = sucheWeg(netz, { x: -160, z: -8 }, { x: 160, z: 50 });
  assert.ok(laenge(weg) > 330 && laenge(weg) < 480, laenge(weg) + ' m');
  weg.slice(1).forEach((p, i) => { for (let k = 0; k <= 10; k++) assert.ok(!haus(weg[i].x + (p.x - weg[i].x) * k / 10, weg[i].z + (p.z - weg[i].z) * k / 10, .3), 'Haus im Weg bei ' + JSON.stringify(p)); });
});

test('Hin und zurück geht man auf verschiedenen Straßenseiten', () => {
  const a = { x: 109.7, z: 84.6 }, b = { x: 147.7, z: 211 }, hin = sucheWeg(netz, a, b), her = sucheWeg(netz, b, a);
  const mitte = hin[hin.length >> 1];
  assert.ok(Math.min(...her.map(p => abstand(p, mitte))) > 1, 'Beide Richtungen benutzen dieselbe Spur');
});

test('Ein versperrter Punkt weit ab vom Weg ergibt null statt eines Fehlers', () => {
  assert.equal(sucheWeg(netz, { x: -160, z: -8 }, { x: 0, z: -180 }), null);
});

test('Jeder Platz findet eine freie, erreichbare Stelle in seiner Nähe', () => {
  for (const p of ARBEITSPLAETZE) {
    const q = plaetze.get(p.id);
    assert.ok(q, p.id + ' hat keine Stelle');
    assert.ok(abstand(p, q) < 13 && frei(q.x, q.z, .7), p.id);
  }
  assert.ok(Object.keys(ARBEITEN).length >= 12 && Object.keys(ARBEITEN).every(a => ARBEITSPLAETZE.some(p => p.art === a)), 'Zwölf Arbeiten, jede mit Platz');
});

test('40 Bewohner kennen für Tag und Abend nur vorhandene Plätze und erreichen sie von zu Hause', () => {
  assert.equal(BEWOHNER.length, 40);
  for (const b of BEWOHNER) {
    for (const id of [...b.tag, ...b.abend]) assert.ok(plaetze.has(id), b.i + ': ' + id);
    assert.ok(b.tag.length === 3 && sucheWeg(netz, plaetze.get(b.tag[0]), plaetze.get(b.tag[1])), 'Bewohner ' + b.i + ' kommt nicht zur Arbeit');
  }
  assert.equal(vorhaben(BEWOHNER[3], 'nacht', 5), null);
  assert.equal(new Set([0, 1, 2].map(g => vorhaben(BEWOHNER[3], 'nachmittag', g))).size, 3);
});

test('Wer zum Spieler geholt wird, startet nie in seiner Sicht', () => {
  const r = zufall(7), leute = BEWOHNER.map((b, i) => ({ i, ...b.heim, frei: i !== 9 }));
  let geholt = 0;
  for (const k of netz.knoten.filter((_, i) => i % 97 === 0)) {
    const sieht = p => { const d = abstand(p, k); for (let s = 1; s < d; s += .5) if (haus(k.x + (p.x - k.x) * s / d, k.z + (p.z - k.z) * s / d, .02)) return false; return true; };
    const v = versetze({ spieler: k, leute, knoten: netz.knoten, imNetz: netz.imNetz, verdeckt: p => !sieht(p), zufall: r });
    if (!v) continue;
    geholt++;
    assert.ok(v.wer.i !== 9 && abstand(v.wer, k) > UMFELD.fern, 'geholt wird nur, wer weit weg und frei ist');
    assert.ok(abstand(v.start, k) >= UMFELD.weit || !sieht(v.start), 'taucht in Sicht auf');
    assert.ok(abstand(v.ziel, k) < 26);
  }
  assert.ok(geholt > 25, geholt + ' Stellen');
});

test('Wer in einer Ecke steht, tastet sich hinaus, wer eingesperrt ist, nicht', () => {
  // Ein Weg entlang z = 0, davor eine Mauer mit offenem Ende bei x = 3.
  const mauer = (x, z) => Math.abs(z - 2) < .3 && x < 3 && x > -20, offen = (x, z) => !mauer(x, z);
  const klein = baueWegenetz([['Weg', 4, [[-10, 0], [10, 0]]]], offen);
  assert.equal(naechsterKnoten(klein, -8, 3, 3.2), -1);
  const weg = tasteZumNetz(klein, -1, 2.8, offen);
  assert.ok(weg.every(p => offen(p.x, p.z)) && naechsterKnoten(klein, weg.at(-1).x, weg.at(-1).z) >= 0);
  assert.equal(tasteZumNetz(klein, 40, 40, (x, z) => Math.hypot(x - 40, z - 40) < 1), null);
});

test('Wo genug los ist, wird niemand geholt', () => {
  const ort = { x: 0, z: 0 }, hier = n => Array.from({ length: n }, () => ({ x: 5, z: 5 }));
  assert.ok(wenigLos(ort, hier(UMFELD.soll - 1)) && !wenigLos(ort, hier(UMFELD.soll)));
  assert.ok(!wenigLos(ort, Array.from({ length: UMFELD.soll }, () => ({ x: 70, z: 0, ziel: { x: 3, z: 0 } }))), 'Wer unterwegs hierher ist, zählt');
  assert.ok(wenigLos(ort, hier(UMFELD.soll), () => true), 'Wen eine Hauswand verdeckt, der belebt nichts');
});

test('Acht Ereignisse wechseln sich ab, halten ihre Pause ein und ruhen nachts', () => {
  const r = zufall(3), zuletzt = {}, folge = [], spieler = { x: -20, z: -10 };
  for (let t = 0; t < 3600; t += 60) {
    const e = waehleEreignis({ t, zeit: 'nachmittag', spieler, zuletzt, zufall: r });
    if (!e) continue;
    if (zuletzt[e.id] !== undefined) assert.ok(t - zuletzt[e.id] >= e.pause, e.id);
    zuletzt[e.id] = t; folge.push(e.id);
  }
  assert.equal(EREIGNISSE.length, 8);
  assert.equal(new Set(folge.slice(0, 8)).size, 8, 'In der ersten Runde kommt jedes einmal');
  assert.equal(waehleEreignis({ t: 9e9, zeit: 'nacht', spieler, zuletzt, zufall: r }), null);
  assert.ok(!Array.from({ length: 40 }, () => waehleEreignis({ t: 9e9, zeit: 'abend', spieler: { x: 180, z: 150 }, zuletzt: {}, zufall: r }).id).includes('kirchgang'), 'Kirchgang nur nahe der Kirche');
});

test('Ein Durchzug beginnt und endet außer Sicht und kommt nah am Spieler vorbei', () => {
  const r = zufall(11);
  let zahl = 0;
  for (const k of netz.knoten.filter((_, i) => i % 211 === 0)) {
    const verdeckt = p => { const d = abstand(p, k); for (let s = 1; s < d; s += .5) if (haus(k.x + (p.x - k.x) * s / d, k.z + (p.z - k.z) * s / d, .02)) return true; return false; };
    const z = durchzug({ spieler: k, knoten: netz.knoten, imNetz: netz.imNetz, verdeckt, zufall: r });
    if (!z) continue;
    zahl++;
    for (const p of [z.start, z.ende]) assert.ok(abstand(p, k) >= UMFELD.weit || verdeckt(p));
    assert.ok(abstand(z.mitte, k) < 15 && abstand(z.start, z.ende) >= 45);
    assert.ok(sucheWeg(netz, z.start, z.mitte) && sucheWeg(netz, z.mitte, z.ende));
  }
  assert.ok(zahl > 8, zahl + ' Stellen');
});

test('Jeder Arbeitsklang steht im Klangplan', () => {
  const { KLAENGE } = require('../../src/klangplan.js');
  assert.deepEqual(Object.values(ARBEITEN).filter(a => a.klang && !KLAENGE[a.klang]), []);
});
