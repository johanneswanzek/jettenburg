'use strict';
// Musikregie und Klangquellen ohne Browser: Zuordnung, Überblendung, Rücksicht auf Gespräche, Hörweite.
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../../src/klangplan.js');
const { STIMMUNGEN } = require('../../src/lichtstimmung.js');

// Die Regie wird an einem eigenen Plan geprüft. So bleiben diese Tests gültig, wenn im Spiel Stücke dazukommen oder wechseln.
const imSpiel = { ...K.MUSIKPLAN };
Object.assign(K.MUSIKPLAN, {
  feld: { nachmittag: ['Haerten', 'Morgen'], abend: ['Abend'] }, markt: { nachmittag: ['Laute'] }, kirche: { nachmittag: ['Kirche'] },
  ochsen: { nachmittag: ['Ochsen'] }, bach: { nachmittag: ['Bach'] }, burg: { nachmittag: ['Burg'] }
});

// Lässt die Regie laufen und schreibt jedes Bild mit. lage(t) liefert Ort, Tageszeit und den Rest.
function laufe(m, von, bis, lage) {
  const bilder = [];
  for (let t = von; t < bis; t += 1 / 30) { K.fuehreMusik(m, { t, ort: 'feld', zeit: 'nachmittag', ...lage(t) }); bilder.push({ t, stueck: m.stueck, anteile: { ...m.anteile } }); }
  return bilder;
}
const pegel = b => Object.values(b.anteile).map(K.musikpegel);

test('jeder Ort hat zu jeder Lichtstimmung Musik, jedes Stück hat eine Stelle', () => {
  const benutzt = new Set();
  for (const ort of ['feld', 'bach', ...K.MUSIKORTE.map(o => o.ort)]) for (const zeit of [...Object.keys(STIMMUNGEN), 'morgen', 'nacht', 'gewitter']) {
    const liste = imSpiel[ort][zeit] || imSpiel[ort].nachmittag;
    assert.ok(liste.length > 0, ort + ' ' + zeit);
    for (const n of liste) { assert.ok(n in K.MUSIK, n); benutzt.add(n); }
  }
  assert.deepEqual([...benutzt, K.MUSIKAUFTAKT, ...K.MUSIKWAHL].sort(), Object.keys(K.MUSIK).sort(), 'jedes Stück steht im Plan, ist der Auftakt oder nur zur Wahl');
  assert.deepEqual(K.musikliste('feld', 'abend'), ['Abend']);
  assert.deepEqual(K.musikliste('feld', 'gewitter'), ['Haerten', 'Morgen'], 'unbekannte Tageszeit gilt als Nachmittag');
});

test('an der Grenze eines Orts springt nichts hin und her', () => {
  assert.equal(K.musikort(-10.9, 10, 99, 'feld'), 'kirche');
  assert.equal(K.musikort(-10.9, 14, 99, 'feld'), 'feld');
  assert.equal(K.musikort(-10.9, 14, 99, 'kirche'), 'kirche');
  assert.equal(K.musikort(-10.9, 18, 99, 'kirche'), 'feld');
  assert.deepEqual([K.musikort(-110, 95, 10, 'feld'), K.musikort(-110, 95, 16, 'feld'), K.musikort(-110, 95, 16, 'bach')], ['bach', 'feld', 'bach']);
});

test('beim Wechsel sinkt die Lautstärke nie auf null und springt nie', () => {
  const m = K.neueMusik(), bilder = laufe(m, 0, 60, t => ({ ort: t < 25 ? 'feld' : 'kirche' }));
  assert.equal(bilder[0].stueck, 'Haerten');
  const wechsel = bilder.find(b => b.stueck === 'Kirche');
  assert.ok(wechsel.t > 27 && wechsel.t < 28, 'erst nach kurzem Verweilen, war ' + wechsel.t);
  const eingeblendet = bilder.filter(b => b.t > K.MUSIKZEITEN.blende + .1);
  for (const b of eingeblendet) assert.ok(Math.abs(Math.hypot(...pegel(b)) - 1) < .01, 'Leistung bei ' + b.t);
  for (let i = 1; i < bilder.length; i++) for (const n of ['Haerten', 'Morgen', 'Kirche']) {
    const sprung = Math.abs(K.musikpegel(bilder[i].anteile[n] || 0) - K.musikpegel(bilder[i - 1].anteile[n] || 0));
    assert.ok(sprung < .03, n + ' springt um ' + sprung + ' bei ' + bilder[i].t);
  }
  assert.deepEqual(bilder.at(-1).anteile, { Kirche: 1 });
});

test('der Auftakt erklingt einmal vor allem anderen und bleibt bei jedem Ortswechsel, bis er verklungen ist', () => {
  const m = K.neueMusik('Ruf');
  const bilder = laufe(m, 0, 60, t => ({ ort: t < 20 ? 'markt' : 'kirche' }));
  assert.ok(bilder.every(b => b.stueck === 'Ruf'), 'weder die Mindestdauer noch der neue Ort lösen ihn ab');
  K.musikZuEnde(m, 'Ruf');
  const danach = laufe(m, 60, 100, () => ({ ort: 'kirche' })).filter(b => b.stueck);
  assert.equal(danach[0].stueck, 'Kirche', 'nach der Ruhe folgt das Stück des Orts');
  K.musikZuEnde(m, 'Kirche');
  assert.ok(laufe(m, 100, 160, () => ({ ort: 'feld' })).every(b => b.stueck !== 'Ruf'), 'er kehrt nicht wieder');
  // Wer im Menü ein Stück wählt, bekommt es sofort, auch mitten im Auftakt.
  const n = K.neueMusik('Ruf');
  laufe(n, 0, 10, () => ({}));
  assert.equal(laufe(n, 10, 12, () => ({ wahl: 'Laute' })).at(-1).stueck, 'Laute');
  // Die Sonderstellung endet mit der Wahl: Wer danach den Ruf selbst wählt und auf „auto“ zurückstellt, hört wieder das Stück des Orts.
  laufe(n, 12, 20, () => ({ wahl: 'Ruf' }));
  assert.equal(laufe(n, 20, 40, () => ({ ort: 'kirche' })).at(-1).stueck, 'Kirche');
  // Mit fester Wahl betreten: Der Auftakt entfällt und wird nicht nachgeholt.
  const o = K.neueMusik('Ruf');
  laufe(o, 0, 5, () => ({ wahl: 'Laute' }));
  assert.ok(laufe(o, 5, 40, () => ({})).every(b => b.stueck !== 'Ruf'));
});

test('kein Wechsel mitten im Gespräch und nie mehr als zwei Stücke zugleich', () => {
  const m = K.neueMusik();
  const bilder = laufe(m, 0, 120, t => ({ ort: t < 20 ? 'feld' : ['kirche', 'burg', 'markt'][Math.floor(t / 4) % 3], spricht: t > 5 && t < 50 }));
  assert.ok(bilder.filter(b => b.t < 50).every(b => b.stueck === 'Haerten'));
  assert.ok(bilder.every(b => Object.keys(b.anteile).length <= 2));
});

test('am selben Ort wechseln sich die Stücke ab, dazwischen hat das Dorf Ruhe', () => {
  const m = K.neueMusik();
  laufe(m, 0, 30, () => ({}));
  K.musikZuEnde(m, 'Haerten');
  const bilder = laufe(m, 30, 60, () => ({})), neu = bilder.find(b => b.stueck);
  assert.equal(neu.stueck, 'Morgen');
  assert.ok(neu.t - 30 >= K.MUSIKZEITEN.ruhe[0] - .1 && neu.t - 30 <= K.MUSIKZEITEN.ruhe[1] + .1);
  // Ein neuer Ort beendet die Ruhe sofort.
  K.musikZuEnde(m, 'Morgen');
  assert.equal(laufe(m, 60, 64, () => ({ ort: 'burg' })).at(-1).stueck, 'Burg');
});

test('die Wahl im Menü gilt sofort, auch mitten in einer Blende', () => {
  const m = K.neueMusik();
  laufe(m, 0, 30, t => ({ ort: t < 20 ? 'feld' : 'kirche' }));
  assert.equal(m.stueck, 'Kirche');
  laufe(m, 30, 31, () => ({ ort: 'burg', wahl: 'auto' }));
  laufe(m, 31, 32, () => ({ ort: 'kirche', wahl: 'Laute', spricht: true }));
  assert.equal(m.stueck, 'Laute');
  laufe(m, 32, 33, () => ({ ort: 'kirche', wahl: 'Nacht' }));
  assert.equal(m.stueck, 'Laute', 'zwei Stücke laufen noch');
  laufe(m, 33, 40, () => ({ ort: 'kirche', wahl: 'Nacht' }));
  assert.equal(m.stueck, 'Nacht');
});

test('Klangquellen: Hörweite, Tageszeit, Feld und Bach', () => {
  const q = name => K.KLANGQUELLEN.find(o => o.klang === name);
  for (const o of K.KLANGQUELLEN) {
    const k = K.KLAENGE[o.klang];
    assert.ok(k, o.klang + ' steht in KLAENGE');
    assert.equal(!o.pause, !!k.schleife, o.klang + ': entweder Schleife oder Pause');
    if (o.ueberall === undefined) assert.equal(K.quellenPegel(o, o.x + o.weit, o.z, 99, 'nachmittag'), 0);
  }
  const amboss = q('Amboss');
  assert.equal(K.quellenPegel(amboss, amboss.x + 5, amboss.z, 99, 'nachmittag'), 0, 'zu nah');
  const pegel = [20, 40, 60].map(d => K.quellenPegel(amboss, amboss.x + d, amboss.z, 99, 'nachmittag'));
  assert.ok(pegel[0] > pegel[1] && pegel[1] > pegel[2] && pegel[2] > 0, String(pegel));
  assert.equal(K.quellenPegel(amboss, amboss.x + 20, amboss.z, 99, 'abend'), 0, 'Feierabend');
  assert.equal(K.quellenPegel(q('Grillen'), 0, 0, 99, 'nachmittag'), 0);
  assert.ok(K.quellenPegel(q('Grillen'), 0, 0, 99, 'abend') > 0);
  assert.deepEqual([K.quellenPegel(q('Kuckuck'), 0, 0, 99, 'morgen') > 0, K.quellenPegel(q('Kuckuck'), 150, 150, 99, 'morgen') > 0], [false, true]);
  assert.deepEqual([K.quellenPegel(q('Frosch'), 0, 0, 40, 'abend') > 0, K.quellenPegel(q('Frosch'), 0, 0, 5, 'abend') > 0], [false, true]);
});

test('Regen: Er klingt nach seiner Stärke, Vögel, Bienen und Grillen schweigen, alles andere bleibt', () => {
  const pegel = (o, ...rest) => K.quellenPegel(o, (o.x ?? 150) + (o.ab ?? 0), o.z ?? 150, 5, o.zeiten?.[0] ?? 'nachmittag', ...rest);
  assert.deepEqual(K.KLANGQUELLEN.filter(o => o.trocken).map(o => o.klang).sort(), ['Bienen', 'Grillen', 'Holzhacken', 'Kuckuck', 'Specht']);
  for (const o of K.KLANGQUELLEN) {
    if (o.regen) { assert.deepEqual([pegel(o), pegel(o, .5), pegel(o, 1)], [0, .5 * o.laut, o.laut]); continue; }
    assert.ok(pegel(o) > 0, o.klang + ' klingt ohne Angabe zum Regen wie bisher');
    assert.equal(pegel(o, .29), pegel(o), o.klang + ' im Nieseln');
    assert.equal(pegel(o, 1), o.trocken ? 0 : pegel(o), o.klang + ' im Regen');
  }
  const werte = [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .25]].map(([regen, nacht]) => +K.wiesenpegel(regen, nacht).toFixed(3));
  assert.deepEqual(werte, [1, .2, .2, .2, .6], 'Regen und Nacht dämpfen die Wiese, aber nicht doppelt');
});

test('nachts spielt nur im Ochsen ein Stück des Nachmittags', () => {
  for (const ort in imSpiel) {
    const nachts = imSpiel[ort].nacht || imSpiel[ort].nachmittag, gleich = nachts.some(n => imSpiel[ort].nachmittag.includes(n));
    assert.equal(gleich, ort === 'ochsen', ort);
  }
});

test('Schritte klingen nach dem Boden', () => {
  assert.deepEqual([K.untergrund(-41, -21, true), K.untergrund(60, 60, true), K.untergrund(60, 60, false)], ['stein', 'erde', 'gras']);
});

test('stumm beginnt kein neues Stück, danach folgt eine volle Blende', () => {
  const m = K.neueMusik();
  laufe(m, 0, 30, () => ({}));
  const stueck = m.stueck;
  laufe(m, 30, 60, () => ({ ort: 'kirche', stumm: true }));
  assert.equal(m.stueck, stueck, 'der Ortswechsel wartet');
  K.musikZuEnde(m, stueck);
  laufe(m, 60, 300, () => ({ ort: 'kirche', stumm: true }));
  assert.equal(m.stueck, null);
  laufe(m, 300, 301, () => ({ ort: 'kirche' }));
  assert.equal(m.stueck, 'Kirche');
  assert.ok(m.anteile.Kirche > .1 && m.anteile.Kirche < .3, 'nach einer Sekunde ist ein Fünftel erreicht: ' + m.anteile.Kirche);
});

test('nach der Ruhe wartet das nächste Stück, bis niemand mehr spricht', () => {
  const m = K.neueMusik();
  laufe(m, 0, 30, () => ({}));
  K.musikZuEnde(m, m.stueck);
  laufe(m, 30, 60, () => ({ spricht: true }));
  assert.equal(m.stueck, null);
  laufe(m, 60, 61, () => ({}));
  assert.ok(m.stueck);
});

test('der Atemzug zwischen zwei Zeilen gehört zum Gespräch', () => {
  const m = K.neueMusik();
  laufe(m, 0, 30, () => ({}));
  K.musikZuEnde(m, m.stueck);
  laufe(m, 30, 80, t => ({ spricht: t % 4 > .25 }));
  assert.equal(m.stueck, null);
});

test('eine Wahl im Menü während der Stille gilt, sobald Musik wieder darf', () => {
  const m = K.neueMusik();
  laufe(m, 0, 30, () => ({}));
  K.musikZuEnde(m, m.stueck);
  laufe(m, 30, 32, () => ({ wahl: 'Nacht', stumm: true }));
  laufe(m, 32, 32.2, () => ({ wahl: 'Nacht' }));
  assert.equal(m.stueck, 'Nacht');
});

test('wird es Abend, wechselt das Stück am selben Ort', () => {
  const m = K.neueMusik();
  laufe(m, 0, 40, t => ({ zeit: t < 30 ? 'nachmittag' : 'abend' }));
  assert.deepEqual([m.stueck, m.anteile], ['Abend', { Abend: 1 }]);
});
