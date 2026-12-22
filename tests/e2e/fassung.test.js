'use strict';
// Volle und sparsame Fassung: Die Zahl der gemeldeten Kerne entscheidet, welche das Spiel baut. Darauf verlässt sich tools/schnappschuss.js.
// Dazu die Hintergrundunschärfe im Nahbild des Gesprächs, die nur die volle Fassung zeigt.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

// Springt an die Brunnenstraße, wartet ein gezeichnetes Bild ab und liest den Rauch. Die Startansicht zeigt eine andere Stelle, deshalb wird das Dorf betreten.
async function rauchAnDerBrunnenstrasse(spiel, qualitaet) {
  await spiel.stelle('quality', qualitaet);
  return spiel.page.evaluate(() => new Promise(fertig => {
    // In diesem kleinen Fenster liegt die Fußzeile über dem Knopf, ein Mausklick käme nicht an.
    document.getElementById('start').click();
    jettenburg.besuche(7);
    // Das erste requestAnimationFrame kann vor der Schleife des Spiels liegen, das zweite liegt sicher hinter einem Bild.
    requestAnimationFrame(() => requestAnimationFrame(() => fertig(jettenburg.rauchbild())));
  }));
}

// Öffnet das Spiel mit der genannten Zahl an Kernen und liest die Fassung, die Marke aus `vorab` und den Rauch in der genannten Qualität.
async function lies(kerne, qualitaet) {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne, vorab: () => { window.vorabMarke = 'gesetzt'; } });
  try {
    const gelesen = await spiel.page.evaluate(() => ({ kerne: navigator.hardwareConcurrency, marke: window.vorabMarke, ...jettenburg.fassung(), kirchhecke: jettenburg.kirchhecke() }));
    gelesen.rauch = await rauchAnDerBrunnenstrasse(spiel, qualitaet);
    assert.deepEqual(spiel.protokoll.fehler, []);
    return gelesen;
  } finally { await spiel.schliessen(); }
}

// Die Hecke an St. Ulrich hat je Fassung andere Ruten und Blätter. Grenzen und Füße gelten in beiden.
function pruefeStand(h) {
  assert.equal(h.gruppen, 1);
  assert.equal(h.imSockel, 0, 'kein Punkt im Kirchensockel');
  assert.ok(h.naechstesV <= -3.9, 'Abstand zur Längsseite: ' + h.naechstesV);
  assert.ok(h.ueberstand <= .08, 'über die früheren Radien hinaus: ' + h.ueberstand);
  assert.equal(h.fuesse.length, 15);
  for (const y of h.fuesse) assert.ok(y >= -.08 && y <= -.02, 'Fuß im Boden: ' + y);
}

test('mit acht gemeldeten Kernen baut das Spiel die volle Fassung', async () => {
  const f = await lies(8, 'high');
  assert.equal(f.kerne, 8);
  assert.equal(f.sparsam, false);
  assert.ok(f.schattenkarte > 1536, 'Schattenkarte: ' + f.schattenkarte);
  const { holz, laub } = f.kirchhecke.dreiecke;
  assert.ok(holz > 2000 && holz <= 4000, 'Kirchhecke, Holz und Früchte: ' + holz);
  assert.ok(laub > 4800 && laub <= 7600, 'Kirchhecke, Laub: ' + laub);
  pruefeStand(f.kirchhecke);
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
  const { quellen, partikel, proben } = f.rauch;
  assert.ok(partikel > 0 && partikel <= 144, 'Rauchpartikel: ' + partikel);
  assert.ok(quellen.length > 0 && quellen.length <= 9, 'Rauchquellen: ' + quellen.length);
  assert.equal(proben.length, 2);
  // Aus genau einem Rohr: Brunnenstraße 1 hat eine gerade ID, ihr Rauch sitzt auf der Oberkante des einen Rohrs, nicht zwischen beiden.
  const m = quellen.find(o => o.id === 676386740);
  assert.ok(Math.hypot(m.x - 26.445, m.y - 10.615, m.z - 36.596) < .02, 'Mündung: ' + JSON.stringify(m));
  assert.ok(proben.some(p => p.alpha > 0), 'mindestens ein sichtbarer Partikel');
  for (const p of proben) {
    const q = quellen.find(o => o.id === p.id);
    assert.ok(q, 'Partikel gehört zu einer Quelle');
    assert.ok(p.y >= q.y && p.y <= q.y + 6.05, 'Höhe über der Mündung: ' + (p.y - q.y));
    assert.ok(p.radius >= .16 && p.radius <= 1.681 && p.alpha >= 0 && p.alpha <= .1701, JSON.stringify(p));
  }
  assert.ok(proben[0].abstand >= proben[1].abstand, 'von hinten nach vorn sortiert');
});

test('mit vier gemeldeten Kernen baut das Spiel die sparsame Fassung', async () => {
  const f = await lies(4, 'auto');
  assert.equal(f.kerne, 4);
  assert.equal(f.sparsam, true);
  assert.equal(f.schattenkarte, 1536);
  const { holz, laub } = f.kirchhecke.dreiecke;
  assert.ok(holz > 0 && laub > 0 && holz + laub <= 4800, 'Kirchhecke: ' + holz + ' und ' + laub);
  pruefeStand(f.kirchhecke);
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
  assert.equal(f.rauch.partikel, 0, 'die sparsame Fassung bleibt ohne Rauch');
});

// Betritt das Dorf in einem kleinen Fenster mit voller Bildqualität. „Dorf betreten“ liegt bei 320 × 180 unter der Fußzeile, die Eingabetaste wirkt trotzdem.
// Die Stimmen kommen leer an: Sonst beendet ihr Ende in Echtzeit das Gespräch, und wie viele Bilder es bekommt, hinge am Rechner.
async function betrittFuerNahbild(kerne) {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne });
  try {
    await spiel.page.route(/\/v\d+\.mp3$/, weg => weg.fulfill({ status: 200, contentType: 'audio/mpeg', body: '' }));
    await spiel.page.keyboard.press('Enter');
    await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
    await spiel.stelle('quality', 'high');
    return spiel;
  } catch (fehler) { await spiel.schliessen(); throw fehler; }
}
// Lässt Spielzeit verstreichen und liest danach Bild für Bild die Kamera und die Werte der Nachbearbeitung: ein Bild oder alle bis zum Ende der Kamerafahrt.
const bilderNach = (spiel, sekunden, bisEnde) => spiel.page.evaluate(([s, ganz]) => new Promise(fertig => {
  const bilder = [];
  let zuletzt = jettenburg.zustand().sceneTime;
  jettenburg.spule(s);
  const lies = () => {
    const z = jettenburg.zustand();
    if (z.sceneTime > zuletzt) { zuletzt = z.sceneTime; bilder.push({ t: z.t, film: z.film, ...jettenburg.kamerabild() }); }
    if (!bilder.length || ganz && bilder.at(-1).film) requestAnimationFrame(lies); else fertig(bilder);
  };
  requestAnimationFrame(lies);
}), [sekunden, bisEnde]);
const folgebild = async (spiel, sekunden = 0) => (await bilderNach(spiel, sekunden, false))[0];
// Mittlere Helligkeit der Zeichenfläche, gelesen im selben Bild, in dem das Spiel sie gemalt hat. Danach ist sie leer.
// Der Bildpuffer der Nachbearbeitung hat verkleinerte Stufen. Fehlen sie nach dem Anlegen, bleibt das Bild schwarz.
const helligkeit = spiel => spiel.page.evaluate(() => new Promise(fertig => requestAnimationFrame(() => {
  const g = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d');
  g.drawImage(document.getElementById('game'), 0, 0, 64, 36);
  const d = g.getImageData(0, 0, 64, 36).data;
  fertig(d.reduce((summe, w, i) => i % 4 < 3 ? summe + w : summe, 0) / (64 * 36 * 3));
})));
const VOLLES_NAHBILD = 2.4;   // Sekunden nach Beginn: Der Schnitt kommt spätestens nach 2,26.

test('Gegenschnitt trennt Agnes vom Markt', async () => {
  const spiel = await betrittFuerNahbild(8);
  try {
    const { page } = spiel;
    const frei = await folgebild(spiel);
    assert.deepEqual([frei.pfad, frei.fokus, frei.schaerfe, frei.gewicht], ['nachbearbeitung', 0, 0, 0], 'freier Gang');
    assert.ok(frei.puffer[0] >= 320 && frei.puffer[1] >= 180, 'Puffer: ' + frei.puffer);
    const hell = await helligkeit(spiel);
    assert.ok(hell > 20, 'freier Gang ist gemalt, Helligkeit ' + hell);
    // Eine neue Fenstergröße legt den Bildpuffer ohne Gewicht neu an.
    await page.setViewportSize({ width: 360, height: 200 });
    await page.waitForFunction(b => jettenburg.kamerabild().puffer[0] > b, frei.puffer[0]);
    await folgebild(spiel);
    const neu = await helligkeit(spiel);
    assert.ok(neu > 20, 'neu angelegter Puffer ist gemalt, Helligkeit ' + neu);

    // Wer Jakob über den Brunnen hinweg anspricht, bekommt keinen freien Platz für das Nahbild, sondern den Ersatz mit 48°.
    // Dort bleibt alles beim Alten: kein Gewicht, und der alte Filter endet beim Verlassen weiter bei .7.
    // Das kommt zuerst: Jakob steht nur rund die ersten 30 s Spielzeit am Brunnen. Später fehlt der Ersatz, oder Jakob geht gerade weg.
    await page.evaluate(() => { const p = jettenburg.personen()[1]; jettenburg.versetze({ x: p.x, z: p.z - 3.35, yaw: Math.PI, pitch: 0 }); });
    await page.waitForFunction(() => jettenburg.gegenueber(1));
    await page.evaluate(() => jettenburg.benutze());
    const ersatz = await folgebild(spiel, VOLLES_NAHBILD);
    assert.equal(ersatz.winkel, 48);
    assert.equal(ersatz.gewicht, 0);
    assert.ok(ersatz.schaerfe > 1, 'alter Filter: ' + ersatz.schaerfe);
    const verlassen = await bilderNach(spiel, 9, true);
    for (const b of verlassen) {
      const anteil = (65 - b.winkel) / 17;   // vom freien Blick (65°) zum Ersatz (48°)
      assert.equal(b.gewicht, 0);
      assert.equal(b.schaerfe > 0, anteil > .7, 'Anteil ' + anteil + ': ' + b.schaerfe);
    }
    assert.ok(verlassen.some(b => b.film && b.winkel < 65 && b.schaerfe === 0), 'Bilder unter der Schwelle');

    // Halbtotale, Schnitt, Nahbild.
    await spiel.beginneGespraech(0);
    const halbtotale = await folgebild(spiel, 1);
    assert.equal(halbtotale.winkel, 42);
    assert.equal(halbtotale.gewicht, 0, 'vor dem Schnitt');
    assert.ok(halbtotale.schaerfe > 2, 'der alte Filter arbeitet in der Halbtotale weiter: ' + halbtotale.schaerfe);
    const nah = await folgebild(spiel, VOLLES_NAHBILD - 1);
    assert.equal(nah.winkel, 33);
    assert.equal(nah.pfad, 'nachbearbeitung');
    assert.equal(nah.gewicht, 1, 'der Schnitt übernimmt sofort das volle Gewicht');
    assert.ok(nah.fokus > .5 && nah.fokus < 1.5, 'Fokus auf dem Gesicht: ' + nah.fokus);
    assert.equal(nah.schaerfe, nah.fokus);
    const nahHell = await helligkeit(spiel);
    assert.ok(nahHell > 20, 'Nahbild ist gemalt, Helligkeit ' + nahHell);
    assert.ok(Math.hypot(...nah.ort.map((w, i) => w - halbtotale.ort[i])) > .5, 'die Kamera hat geschnitten');

    // Die Zeile läuft aus. Das Gewicht fällt über 0,42 s ohne Sprung, auch nicht bei .7, wo der alte Filter endet.
    const ausklang = [nah, ...await bilderNach(spiel, 4, true)];
    const start = ausklang[1].t;
    for (let i = 1; i < ausklang.length; i++) {
      const rest = Math.max(0, 1 - (ausklang[i].t - start) / .42), soll = rest * rest * (3 - 2 * rest);
      assert.ok(Math.abs(ausklang[i].gewicht - soll) < 1e-6, 'Bild ' + i + ' nach ' + (ausklang[i].t - start) + ' s: Gewicht ' + ausklang[i].gewicht + ' statt ' + soll);
      assert.equal(ausklang[i].schaerfe > 0, soll > 0, 'der Fokus bleibt bis zum Ende: Bild ' + i);
    }
    assert.ok(ausklang.filter(b => b.gewicht > 0 && b.gewicht <= .7).length >= 2, 'Zwischenwerte unter der alten Schwelle: ' + ausklang.map(b => b.gewicht.toFixed(2)));
    const ende = ausklang.at(-1);
    assert.deepEqual([ende.film, ende.fokus, ende.gewicht], [false, 0, 0]);

    // Das nächste Gespräch beginnt ohne den alten Fokus. Überspringen löscht Fokus und Gewicht mit dem nächsten Bild.
    await spiel.beginneGespraech(0);
    const zweites = await folgebild(spiel);
    assert.deepEqual([zweites.film, zweites.fokus, zweites.gewicht], [true, 0, 0]);
    assert.equal((await folgebild(spiel, VOLLES_NAHBILD)).gewicht, 1);
    // Ohne Nachbearbeitung zeichnet das Spiel im selben Nahbild direkt.
    await spiel.stelle('quality', 'low');
    const direkt = await folgebild(spiel);
    assert.deepEqual([direkt.film, direkt.pfad, direkt.schaerfe, direkt.gewicht], [true, 'direkt', 0, 0]);
    await spiel.stelle('quality', 'high');
    assert.equal((await folgebild(spiel)).gewicht, 1);
    await page.evaluate(() => jettenburg.ueberspringe());
    const abbruch = await folgebild(spiel);
    assert.deepEqual([abbruch.film, abbruch.fokus, abbruch.schaerfe, abbruch.gewicht], [false, 0, 0, 0]);

    // Mit reduzierter Bewegung gibt es keinen Schnitt und kein Gewicht.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await spiel.beginneGespraech(0);
    const ruhig = await folgebild(spiel, VOLLES_NAHBILD);
    assert.deepEqual([ruhig.film, ruhig.winkel, ruhig.gewicht], [true, 42, 0]);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('Sparsame Fassung behält im Nahbild den bisherigen Filter', async () => {
  const spiel = await betrittFuerNahbild(4);
  try {
    await spiel.beginneGespraech(0);
    const nah = await folgebild(spiel, VOLLES_NAHBILD);
    assert.equal(nah.winkel, 33);
    assert.equal(nah.pfad, 'nachbearbeitung', 'hohe Qualität schaltet die Nachbearbeitung auch hier ein');
    assert.equal(nah.gewicht, 0);
    assert.equal(nah.schaerfe, nah.fokus);
    // In der üblichen Automatik läuft hier gar keine Nachbearbeitung.
    await spiel.stelle('quality', 'auto');
    const direkt = await folgebild(spiel);
    assert.deepEqual([direkt.film, direkt.pfad, direkt.gewicht], [true, 'direkt', 0]);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
