'use strict';
// Lichtstimmung: ohne Angabe gilt der Nachmittag, mit ?licht=abend die tiefe, warme Sonne. Ein Browser je Stimmung.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');
const { STIMMUNGEN, LUFTWERTE } = require('../../src/lichtstimmung.js');

const nah = (a, b, toleranz = 1e-3) => Math.abs(a - b) <= toleranz;

// Der Glanz im Wasser kommt aus derselben Richtung wie das Sonnenlicht.
function pruefeRichtung(licht) {
  const laenge = Math.hypot(...licht.sonne);
  licht.sonne.forEach((v, i) => assert.ok(nah(licht.sonneRichtung[i], v / laenge, .01), 'Sonnenglanz ' + 'xyz'[i] + ': ' + licht.sonneRichtung[i] + ' statt ' + v / laenge));
}

async function pruefe(abfrage, name, danach) {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360, abfrage });
  try {
    await spiel.betreten();
    // Die Sonne wird beim Betreten und nach jeder Strecke von 8 Metern nachgeführt. Der Versatz bleibt in jedem Fall der der Stimmung.
    await spiel.page.evaluate(() => jettenburg.besuche(2));
    const soll = STIMMUNGEN[name];
    const licht = await spiel.page.evaluate(() => jettenburg.licht());
    assert.equal(licht.name, name);
    assert.equal(licht.sonneFarbe, soll.sonneFarbe, 'Farbe der Sonne');
    assert.ok(nah(licht.sonneStaerke, soll.sonneStaerke), 'Stärke der Sonne');
    assert.ok(nah(licht.belichtung, soll.belichtung), 'Belichtung');
    assert.ok(nah(licht.nebelDichte, soll.nebelDichte, 1e-6), 'Nebeldichte');
    assert.equal(licht.umgebung, true, 'Himmelslicht (scene.environment) ist nach dem Laden gesetzt');
    soll.sonneVersatz.forEach((v, i) => assert.ok(nah(licht.sonne[i], v), 'Sonnenversatz ' + 'xyz'[i] + ': ' + licht.sonne[i] + ' statt ' + v));
    pruefeRichtung(licht);
    if (danach) await danach(spiel);
    assert.deepEqual(spiel.protokoll.fehler, [], 'Konsole bleibt frei von Fehlern');
  } finally { await spiel.schliessen(); }
}

// Zwischen Setzen und Lesen liegt kein Bild, kein Besuch und keine Bewegung: alles geschieht in einem Aufruf im Browser.
async function wechselOhneBewegung(spiel) {
  const { vorher, hin, abend, zurueck, nachher } = await spiel.page.evaluate(() => {
    const vorher = jettenburg.licht();
    const hin = jettenburg.setzeLicht('abend'), abend = jettenburg.licht();
    const zurueck = jettenburg.setzeLicht('nachmittag');
    return { vorher, hin, abend, zurueck, nachher: jettenburg.licht() };
  });
  assert.equal(hin, true);
  assert.equal(abend.name, 'abend');
  STIMMUNGEN.abend.sonneVersatz.forEach((v, i) => assert.ok(nah(abend.sonne[i], v), 'Abendsonne ' + 'xyz'[i] + ' sofort: ' + abend.sonne[i] + ' statt ' + v));
  pruefeRichtung(abend);
  assert.equal(zurueck, true);
  assert.deepEqual(nachher, vorher, 'der Rückwechsel stellt alle Werte sofort wieder her');
  const spaeter = await spiel.page.evaluate(() => { jettenburg.besuche(5); return jettenburg.licht(); });
  STIMMUNGEN.nachmittag.sonneVersatz.forEach((v, i) => assert.ok(nah(spaeter.sonne[i], v), 'Sonne ' + 'xyz'[i] + ' nach weiterem Besuch: ' + spaeter.sonne[i] + ' statt ' + v));
  pruefeRichtung(spaeter);
}

// Ein falscher Name, auch ein geerbter wie „constructor“, darf an der aktiven Stimmung nichts ändern.
async function ungueltigeNamen(spiel) {
  const versuche = await spiel.page.evaluate(() => {
    jettenburg.setzeLicht('abend');
    return ['constructor', '__proto__', 'gibtesnicht', '', null].map(name => {
      const vorher = jettenburg.licht();
      let ergebnis;
      try { ergebnis = jettenburg.setzeLicht(name); } catch (e) { ergebnis = 'Ausnahme: ' + e.message; }
      return { name, ergebnis, vorher, nachher: jettenburg.licht() };
    });
  });
  for (const { name, ergebnis, vorher, nachher } of versuche) {
    assert.equal(ergebnis, false, 'setzeLicht(' + JSON.stringify(name) + ')');
    assert.deepEqual(nachher, vorher, JSON.stringify(name) + ' lässt die Stimmung stehen');
  }
}

test('ohne Angabe gilt der Nachmittag, und ein Lichtwechsel wirkt sofort', async t => {
  await pruefe('', 'nachmittag', async spiel => {
    await t.test('Lichtwechsel ohne Bewegung', () => wechselOhneBewegung(spiel));
    await t.test('Ungültige Namen erhalten die Stimmung', () => ungueltigeNamen(spiel));
  });
});
test('?licht=abend setzt Sonne, Belichtung und Nebel des Abends', async () => { await pruefe('?licht=abend', 'abend'); });

test('Sonnenglanz im Wasser folgt dem Lichtwechsel', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
  try {
    await spiel.betreten();
    // Auch nach einem Ortswechsel zeigen Glanz und Sonnenlicht in dieselbe Richtung.
    const { unbekannt, vorher, nachher, abend } = await spiel.page.evaluate(() => {
      const vorher = jettenburg.licht().sonneRichtung;
      const unbekannt = jettenburg.setzeLicht('gibtesnicht'), nachher = jettenburg.licht().sonneRichtung;
      jettenburg.setzeLicht('abend');
      jettenburg.besuche(2);
      return { unbekannt, vorher, nachher, abend: jettenburg.licht() };
    });
    assert.equal(unbekannt, false);
    assert.deepEqual(nachher, vorher, 'ein unbekannter Name lässt die Richtung stehen');
    assert.equal(abend.name, 'abend');
    assert.ok(!nah(abend.sonneRichtung[1], vorher[1], .1), 'die Sonne steht am Abend tiefer');
    STIMMUNGEN.abend.sonneVersatz.forEach((v, i) => assert.ok(nah(abend.sonne[i], v), 'die Sonne ist nachgeführt'));
    pruefeRichtung(abend);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('Dunst, Himmelsbild und Lichtstrahlen folgen dem Lichtwechsel', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360, kerne: 4 });
  try {
    await spiel.betreten();
    const vorher = await spiel.page.evaluate(() => jettenburg.luft());
    assert.equal(vorher.bild, 'himmel.webp');
    assert.ok(vorher.liest, 'der Himmel liest die gemeinsame Sonnenrichtung');
    assert.ok(vorher.staubGlimmt, 'der Staub leuchtet nur gegen die Sonne');
    assert.ok(vorher.strahlen > 0, 'unter den Kronen stehen Lichtstrahlen');
    await spiel.page.evaluate(() => jettenburg.setzeLicht('abend'));
    await spiel.page.waitForFunction(() => jettenburg.luft().bild === 'himmel_abend.webp');
    const abend = await spiel.page.evaluate(() => jettenburg.luft());
    const v = STIMMUNGEN.abend.sonneVersatz, l = Math.hypot(...v);
    ['x', 'y', 'z'].forEach((k, i) => {
      assert.ok(nah(abend.sonne[k], v[i] / l), 'Sonne im Dunst ' + k);
      assert.ok(nah(abend.warm[k], LUFTWERTE.abend.warm[i]), 'Farbe des Dunstes ' + k);
    });
    assert.equal(abend.kraft, LUFTWERTE.abend.strahlen);
    await spiel.page.evaluate(() => jettenburg.setzeLicht('nachmittag'));
    assert.equal((await spiel.page.evaluate(() => jettenburg.luft())).bild, 'himmel.webp', 'das geladene Bild ist sofort zurück');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('Hollbach: kein Wasserstück liegt doppelt, und der übersetzte Shader liest die Richtung der Sonne', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
  try {
    await spiel.betreten();
    const { stuecke, doppelt, liest } = await spiel.page.evaluate(() => {
      const orte = [], m4 = new THREE.Matrix4();
      scene.traverse(m => {
        if (!m.isInstancedMesh || m.material !== wasserGlanz) return;
        for (let i = 0; i < m.instanceMatrix.count; i++) { m.getMatrixAt(i, m4); orte.push([m4.elements[12], m4.elements[14]]); }
      });
      const doppelt = orte.filter(([x, z], i) => orte.some(([u, v], j) => j < i && Math.hypot(x - u, z - v) < .05));
      // Eine Uniform, die der Shader nicht benutzt, wirft der Übersetzer weg. Steht sie hier, hängt das Bild von ihr ab.
      renderer.compile(scene, cam);
      const liest = 'sonneRichtung' in renderer.properties.get(wasserGlanz).currentProgram.getUniforms().map;
      return { stuecke: orte.length, doppelt, liest };
    });
    assert.ok(stuecke > 50, 'der Bach ist gebaut: ' + stuecke);
    assert.deepEqual(doppelt, [], 'zwei Wasserstücke am selben Ort flimmern gegeneinander');
    assert.ok(liest, 'der Sonnenglanz im Wasser hängt an sonneRichtung');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

// Helligkeit des fertigen Bildes: Mittelwert und Anteil reinweißer Bildpunkte. Gelesen wird die Zeichenfläche im selben Bild, in dem
// das Spiel sie gemalt hat, denn danach ist sie leer. Eine Aufnahme von Playwright wartet auf viele Bilder und überschreitet ohne
// Grafikkarte auf einem langsamen Rechner ihre 30 Sekunden. Vorher vergehen einige Bilder, weil die Schatten nur in jedem vierten neu entstehen.
async function bildwerte(spiel) {
  const png = await spiel.page.evaluate(() => new Promise(fertig => {
    let offen = 8;
    const naechstes = () => {
      if (--offen > 0) requestAnimationFrame(naechstes);
      else fertig(document.getElementById('game').toDataURL('image/png'));
    };
    requestAnimationFrame(naechstes);
  }));
  return spiel.page.evaluate(async daten => {
    const bild = new Image(); bild.src = daten; await bild.decode();
    const c = document.createElement('canvas'); c.width = bild.width; c.height = bild.height;
    const g = c.getContext('2d'); g.drawImage(bild, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let summe = 0, weiss = 0;
    for (let i = 0; i < d.length; i += 4) { summe += d[i] + d[i + 1] + d[i + 2]; if (Math.min(d[i], d[i + 1], d[i + 2]) >= 253) weiss++; }
    return { mittel: summe / (d.length / 4 * 3), weiss: weiss / (d.length / 4) };
  }, png);
}

test('sparsame Fassung: Der Himmel brennt nicht aus, und das Himmelslicht übersteht einen Kontextverlust', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360, kerne: 4 });
  try {
    await spiel.betreten();
    assert.equal(await spiel.page.evaluate(() => jettenburg.fassung().sparsam), true);
    await spiel.page.evaluate(() => {
      const q = document.getElementById('quality'); q.value = 'low'; q.onchange();
      jettenburg.foto(true); jettenburg.besuche(0);
    });
    await spiel.page.waitForTimeout(1500);
    const vorher = await bildwerte(spiel);
    assert.ok(vorher.mittel > 20, 'die Zeichenfläche ist gemalt, Helligkeit ' + vorher.mittel);
    assert.ok(vorher.weiss < .01, 'reinweißer Anteil mit Blick zur Sonne: ' + vorher.weiss);
    await spiel.page.evaluate(() => new Promise(fertig => {
      const c = document.getElementById('game'), e = c.getContext('webgl2').getExtension('WEBGL_lose_context');
      c.addEventListener('webglcontextrestored', () => fertig(), { once: true });
      c.addEventListener('webglcontextlost', () => setTimeout(() => e.restoreContext(), 100), { once: true });
      e.loseContext();
    }));
    await spiel.page.waitForTimeout(4000);
    const nachher = await bildwerte(spiel);
    assert.ok(Math.abs(nachher.mittel - vorher.mittel) < 6, 'Helligkeit ' + vorher.mittel + ' wird nach dem Kontextverlust ' + nachher.mittel);
  } finally { await spiel.schliessen(); }
});

// Licht und Dunst stehen auf den Werten der Stimmung. `liest` belegt, dass der Shader der Himmelskugel den gemeinsamen Wert benutzt.
async function pruefeWahl(spiel, name) {
  const { licht, dunst, feld } = await spiel.page.evaluate(() => ({ licht: jettenburg.licht(), dunst: jettenburg.luft(), feld: document.getElementById('licht').value }));
  const soll = STIMMUNGEN[name], laenge = Math.hypot(...soll.sonneVersatz);
  assert.equal(feld, name, 'Auswahlfeld');
  assert.equal(licht.name, name);
  assert.equal(licht.sonneFarbe, soll.sonneFarbe, 'Farbe der Sonne');
  assert.ok(nah(licht.sonneStaerke, soll.sonneStaerke), 'Stärke der Sonne');
  soll.sonneVersatz.forEach((v, i) => {
    assert.ok(nah(licht.sonne[i], v), 'Sonnenversatz ' + 'xyz'[i] + ': ' + licht.sonne[i] + ' statt ' + v);
    assert.ok(nah(dunst.sonne['xyz'[i]], v / laenge), 'Dunst ' + 'xyz'[i] + ': ' + dunst.sonne['xyz'[i]] + ' statt ' + v / laenge);
  });
  assert.equal(dunst.liest, true, 'der Shader der Himmelskugel liest die Sonne des Dunstes');
}

test('Licht im Menü: Wahl, Dunst, Spielstand und Vorrang der Adresse', async () => {
  const spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
  const gespeichert = async () => (await spiel.gespeichert()).settings.licht;
  try {
    await spiel.betreten();
    await spiel.pausieren();
    // Das Bild des Abendhimmels lädt erst beim Wechsel. Kommt es später, malt die Pause noch einmal.
    let freigeben;
    const gehalten = new Promise(f => { freigeben = f; });
    await spiel.page.route('**/himmel_abend.webp', async route => { await gehalten; await route.continue(); });
    await spiel.stelle('licht', 'abend');
    await spiel.page.evaluate(() => {
      const echt = paint;
      window.gemalt = 0;
      paint = () => { window.gemalt++; echt(); };
    });
    freigeben();
    await spiel.page.waitForFunction(() => window.gemalt === 1 && jettenburg.luft().bild.startsWith('himmel_abend'));
    await pruefeWahl(spiel, 'abend');
    assert.equal(await gespeichert(), 'abend');
    await spiel.neuLaden();
    await pruefeWahl(spiel, 'abend');

    // Ein Link mit ?licht= gilt, überschreibt aber die eigene Wahl nicht.
    const { page } = spiel;
    await page.goto(new URL('?licht=nachmittag', page.url()).href, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 180000 });
    await spiel.betreten();
    await spiel.pausieren();
    await pruefeWahl(spiel, 'nachmittag');
    assert.equal(await gespeichert(), 'abend');

    await spiel.stelle('licht', 'abend');
    await spiel.stelle('licht', 'nachmittag');
    assert.equal(await gespeichert(), 'nachmittag');
    await pruefeWahl(spiel, 'nachmittag');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
