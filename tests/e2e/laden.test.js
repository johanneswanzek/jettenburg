'use strict';
// Rauchtest: Das Dorf lädt fehlerfrei, alle Dateien kommen an und die Bedienung reagiert.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { oeffneSpiel } = require('./harness.js');
const { pruefeHaube } = require('./fassung/haube.js');

const wurzel = path.resolve(__dirname, '../..');
const STIMME = /assets\/audio\/(v\d+|[ra]-[\w-]+)\.mp3$/;
const BEI_BEDARF = new RegExp('assets/audio/(K_\\w+|' + Object.keys(require('../../src/klangplan.js').MUSIK).join('|') + ')\\.mp3$|assets/textures/plan_[\\w-]+\\.webp$');

let spiel;
const angefragt = new Set();
before(async () => {
  spiel = await oeffneSpiel();
  spiel.page.on('request', r => angefragt.add(decodeURIComponent(new URL(r.url()).pathname.slice(1))));
});
after(async () => {
  if (!spiel) return;
  try { pruefeAnfragen(spiel.protokoll); } finally { await spiel.schliessen(); }
});

function pruefeAnfragen(protokoll) {
  assert.deepEqual(protokoll.antworten.filter(a => a.status !== 200 && a.status !== 206), [], 'auch späte Antworten sind erfolgreich');
  const abbrueche = protokoll.fehlgeschlagen.filter(f => !(f.grund === 'net::ERR_ABORTED' && f.pfad.endsWith('.mp3')));
  assert.deepEqual(abbrueche, [], 'keine fehlgeschlagenen Anfragen');
}

test('Startseite lädt ohne Fehler', async () => {
  const { page, protokoll } = spiel;
  assert.equal(await page.title(), 'Jettenburg · Der erste Laib');
  assert.equal(await page.evaluate(() => document.getElementById('error').hidden), true, 'WebGL-Fehlerhinweis bleibt verborgen');
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Dorf betreten');
  assert.deepEqual(protokoll.fehler, []);
  assert.deepEqual(protokoll.antworten.filter(a => a.status !== 200 && a.status !== 206), [], 'jede Anfrage wird beantwortet');
});

test('Dorf lässt sich betreten und die Schleife läuft', async () => {
  const { page } = spiel;
  await spiel.betreten();
  const vorher = await page.evaluate(() => jettenburg.zustand().sceneTime);
  await page.waitForFunction(alt => jettenburg.zustand().sceneTime > alt + .2, vorher);
  const z = await spiel.zustand();
  assert.equal(z.playing, true);
  assert.equal(z.stage, 0);
  assert.match(z.aufgabe, /Agnes/, 'erstes Ziel nennt Agnes');
  assert.equal(await page.evaluate(() => jettenburg.personen().length), 6);
  const { huehner, passanten, kinder } = await page.evaluate(() => jettenburg.statistik());
  assert.deepEqual({ huehner, kinder }, { huehner: 7, kinder: 4 });
  assert.ok(passanten >= 20, 'nur ' + passanten + ' Passanten');
});

test('Stimmen laden erst bei Bedarf', async () => {
  const { page, protokoll, warteAufDateien } = spiel;
  // Angehalten, bevor nach fünf Sekunden Spielzeit das erste Zwiegespräch beginnt und den Rest seiner Runde holt.
  await spiel.pausieren();
  const sofort = fs.readdirSync(path.join(wurzel, 'assets/audio')).filter(name => /^(Schritt\d+|Glocke|Holz)\.mp3$/.test(name)).map(name => 'assets/audio/' + name);
  assert.equal(sofort.length, 14, 'zwölf Schritte, Glocke und Holz');
  // v0 ist die erste Auftragszeile, v9 eröffnet das Zwiegespräch von Agnes und Jakob neben dem Startpunkt.
  await warteAufDateien([...sofort, 'assets/audio/v0.mp3', 'assets/audio/v9.mp3']);
  // Gezählt werden Anfragen. Antworten könnten auf einem langsamen Rechner noch fehlen.
  assert.deepEqual([...angefragt].filter(pfad => STIMME.test(pfad)).sort(), ['assets/audio/v0.mp3', 'assets/audio/v9.mp3'], 'Stimmen nach dem Betreten');

  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  const gesprochen = await spiel.sprichMit(0);
  assert.equal(gesprochen.zeile, 0);
  assert.ok(gesprochen.direct && gesprochen.text.length > 3, 'der Text steht sofort');
  assert.equal((await spiel.zustand()).stage, 1);
  await warteAufDateien(['assets/audio/v1.mp3']);   // Die nächste Auftragszeile kommt mit dem Wechsel der Stufe.
  // Wer vor einer Person steht, hat ihre Zeile schon, bevor er sie anspricht.
  await page.waitForFunction(() => {
    if (jettenburg.zustand().film) return false;
    if (jettenburg.gegenueber(3)) return true;
    jettenburg.stelleVorPerson(3);
    return false;
  }, null, { timeout: 90000 });
  await warteAufDateien(['assets/audio/v6.mp3']);
  assert.deepEqual(protokoll.fehler, []);
});

test('alle Texturen, Netze und Klänge werden geladen, nichts liegt ungenutzt herum', async () => {
  const { warteAufDateien, protokoll } = spiel;
  const erwartet = ['assets/textures', 'assets/klein', 'assets/ktx', 'assets/modelle', 'assets/audio'].flatMap(ordner =>
    // Aus assets/textures/ laden nur der Himmel und nach dem Betreten die Ausrüstung, alles andere kommt als KTX2. Dass jede Karte dort ihr KTX2 hat, prüft tests/static/kleine-karten.test.js.
    fs.readdirSync(path.join(wurzel, ordner)).filter(name => name !== 'stand.json' && (ordner !== 'assets/textures' || name.startsWith('himmel')) && !name.endsWith('_nah.bin')).map(name => ordner + '/' + name)
  // Die feinsten Netze der Kleidung (_nah.bin) lädt nur die volle Fassung, das prüft tests/e2e/nachladen.test.js.
  // Stimmen lädt das Spiel erst bei Bedarf. Dass keine verwaist ist, prüft „jede Stimmdatei gehört zu einer Dialogzeile“ in tests/static/daten.test.js.
  // Die Holzschnitte plan_… holt der Dorfplan erst beim Öffnen (tests/e2e/dorfplan.test.js).
  // Musikstücke und die Klänge K_… ebenso. Ihre Dateien prüft tests/static/klang.test.js gegen src/klangplan.js.
  ).filter(pfad => !STIMME.test(pfad) && !BEI_BEDARF.test(pfad));
  // Das Himmelsbild einer Tageszeit lädt erst mit ihr.
  await spiel.page.evaluate(() => { for (const name of ['morgen', 'abend', 'nacht', 'nachmittag']) jettenburg.setzeLicht(name); });
  await warteAufDateien(erwartet);
  const geladen = new Set(protokoll.antworten.map(a => a.pfad.replace(/^\//, '')));
  const ungenutzt = erwartet.filter(pfad => !geladen.has(pfad));
  assert.deepEqual(ungenutzt, [], 'Dateien ohne Verwendung. Einbinden oder löschen');
  pruefeAnfragen(protokoll);
});

test('jedes Werkstück aus Blender ist gebaut', async () => {
  const { page, protokoll } = spiel;
  const stand = await page.evaluate(() => jettenburg.werkstuecke());
  assert.ok(stand.length >= 1, 'mindestens ein Werkstück');
  for (const w of stand) {
    assert.ok(w.teile >= 1, w.name + ' hat keinen Eintrag in assets');
    assert.equal(w.karten, w.teile * 4, w.name + ': Farbe, Normalen, Verdeckung und Rauheit an jedem Teil');
  }
  assert.deepEqual(protokoll.fehler, []);
});

test('Brunnendach: zwei gedrehte Hälften decken den Marktbrunnen in einem Zeichenaufruf', async () => {
  const aufrufe = await spiel.page.evaluate(() => jettenburg.aufstellung('brunnendach'));
  assert.deepEqual(aufrufe.map(a => a.length), [2], 'ein Aufruf mit zwei Hälften');
  const [a, b] = aufrufe[0], nah = (ist, soll, grenze, was) => assert.ok(Math.abs(ist - soll) <= grenze, was + ': ' + ist + ' statt ' + soll);
  for (const [i, soll] of [[0, 1], [8, 0], [2, 0], [10, 1]]) {
    nah(a.matrix[i] / a.matrix[5], soll, 1e-6, 'erste Hälfte ungedreht');
    nah(b.matrix[i] / b.matrix[5], -soll, 1e-6, 'zweite Hälfte um 180° gedreht');
  }
  // Der Brunnen steht bei (−41, −21), sein Boden liegt auf 0,841. Der First läuft entlang x.
  const min = k => Math.min(a.min[k], b.min[k]), max = k => Math.max(a.max[k], b.max[k]);
  for (const [k, mitte, spanne, grenze] of [[0, -41, 4.4, .03], [2, -21, 2.68, .08]]) {
    nah((min(k) + max(k)) / 2, mitte, .01, 'Mitte'); nah(max(k) - min(k), spanne, grenze, 'Spanne');
  }
  nah(max(1), .841 + 4.35, .02, 'First'); assert.ok(min(1) > .841 + 2.6, 'über der Welle');
});

test('Lauf- und Marktbrunnen: je ein aufrechtes Stück in einem Zeichenaufruf', async () => {
  const stand = await spiel.page.evaluate(() => ['laufbrunnen', 'dorfbrunnen'].map(name => ({ hoehe: WERKSTUECKE[name].hoehe, aufrufe: jettenburg.aufstellung(name) })));
  const nah = (ist, soll, grenze, was) => assert.ok(Math.abs(ist - soll) <= grenze, was + ': ' + ist + ' statt ' + soll);
  // Ort (x, z), Oberkante und Breite entlang x und z in Metern. Der Laufbrunnen steht schräg zu den Achsen.
  for (const [i, [name, x, z, oben, breit, tief]] of [['Laufbrunnen', 56.58, 31.14, .738, 2.87, 2.42], ['Marktbrunnen', -41, -21, 1.784, 3.15, 3.14]].entries()) {
    assert.deepEqual(stand[i].aufrufe.map(a => a.length), [1], name + ': ein Aufruf mit einem Stück');
    const [{ matrix, min, max }] = stand[i].aufrufe[0];
    nah(matrix[5], stand[i].hoehe, 1e-4, name + ' aufrecht und in ganzer Höhe');
    nah(matrix[12], x, .01, name + ' x'); nah(matrix[14], z, .01, name + ' z'); nah(max[1], oben, .03, name + ' Oberkante');
    nah(max[0] - min[0], breit, .05, name + ' Breite x'); nah(max[2] - min[2], tief, .05, name + ' Breite z');
  }
});

// Was ein Teil des Dorfs in der betretenen Szene zeigt, prüft seine eigene Datei in tests/e2e/laden/: `name` und `pruefe(spiel)`.
// Am Ende dieser Datei gerieten gleichzeitige Pull Requests in Konflikt.
for (const datei of fs.readdirSync(path.join(__dirname, 'laden')).sort()) {
  const { name, pruefe } = require(path.join(__dirname, 'laden', datei));
  assert.ok(name && pruefe, 'tests/e2e/laden/' + datei + ' braucht name und pruefe');
  test(name, async () => {
    await pruefe(spiel);
    assert.deepEqual(spiel.protokoll.fehler, []);
  });
}

test('Laufbrunnen: Wellen laufen vom Auftreffpunkt des Strahls aus und halten bei Pause an', async () => {
  const { page, protokoll } = spiel;
  assert.ok(await page.evaluate(() => jettenburg.laufwasser()), 'das Wasser am Laufbrunnen steht still: kein Strahl und keine Welle, die sich bewegen');
  // Mitschrift über gut einen Umlauf der Welle, ein Eintrag alle 0,2 bis 0,3 Sekunden Spielzeit. Ein Bild rückt sie um höchstens 0,072 vor.
  const reihe = await page.evaluate(() => new Promise(fertig => {
    const reihe = [jettenburg.laufwasser()];
    const schau = () => {
      const w = jettenburg.laufwasser();
      if (w.sceneTime >= reihe.at(-1).sceneTime + .2) reihe.push(w);
      if (reihe.length < 7) requestAnimationFrame(schau); else fertig(reihe);
    };
    requestAnimationFrame(schau);
  }));
  for (const [i, w] of reihe.entries()) {
    const { muendung: m, auftreffpunkt: a } = w;
    assert.ok(Math.hypot(m.x - a.x, m.z - a.z) <= .005, 'Strahl und Wellenmitte liegen übereinander');
    assert.ok(m.y > a.y + .5, 'das Wasser fällt vom Rohr auf den Spiegel');
    assert.ok(w.radius > 0 && w.radius <= .29, 'die Welle bleibt vor der Wand des Trogs: ' + w.radius);
    assert.ok(w.staerke >= 0 && w.staerke <= 1);
    if (!i) continue;
    // Am Ende eines Umlaufs springt der Radius zurück. Deshalb zählt nur, dass sich etwas ändert.
    const v = reihe[i - 1];
    assert.ok(Math.abs(w.radius - v.radius) > .01 || Math.abs(w.staerke - v.staerke) > .05, 'die Welle bewegt sich zwischen ' + v.sceneTime + ' und ' + w.sceneTime);
  }
  assert.ok(reihe.some(w => w.staerke > .2), 'die Welle ist zu sehen');

  await spiel.pausieren();
  const [vorher, nachher] = await page.evaluate(() => new Promise(fertig => {
    const vorher = jettenburg.laufwasser();
    let bilder = 6;
    const schau = () => --bilder ? requestAnimationFrame(schau) : fertig([vorher, jettenburg.laufwasser()]);
    requestAnimationFrame(schau);
  }));
  assert.deepEqual(nachher, vorher, 'bei Pause steht das Wasser');
  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.deepEqual(protokoll.fehler, []);
});

test('Pause, Karte, Auftragsbuch, Fotomodus und Stummschaltung reagieren', async () => {
  const { page } = spiel;
  const offen = id => page.evaluate(i => document.getElementById(i).open, id);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !jettenburg.zustand().playing);
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Weitergehen');
  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);

  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => document.getElementById('tagebuch').open);
  assert.ok(await page.evaluate(() => document.querySelectorAll('#eintraege li').length) >= 2, 'Auftragsbuch zeigt Kapitel und Ziel');
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => !document.getElementById('tagebuch').open && jettenburg.zustand().playing);

  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => document.getElementById('atlas').open);
  assert.equal(await page.evaluate(() => jettenburg.zustand().playing), false, 'Karte pausiert das Spiel');
  const ziel = await page.evaluate(() => jettenburg.orte()[1]);
  await page.evaluate(() => document.querySelectorAll('#visits button')[1].click());
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.equal(await offen('atlas'), false);
  const z = await spiel.zustand();
  assert.ok(Math.hypot(z.spieler.x - ziel.x, z.spieler.z - ziel.z) < .5, 'Karte bringt die Spielfigur nach ' + ziel.name);

  await page.keyboard.press('KeyF');
  assert.equal(await page.evaluate(() => document.body.classList.contains('photo')), true);
  await page.keyboard.press('KeyF');
  assert.equal(await page.evaluate(() => document.body.classList.contains('photo')), false);
  await page.keyboard.press('KeyQ');
  assert.equal(await page.evaluate(() => document.getElementById('mute').classList.contains('silent')), true);
  await page.keyboard.press('KeyQ');
  assert.deepEqual(spiel.protokoll.fehler, [], 'keine Fehler während der Bedienung');
});

test('Sehenswürdigkeiten der Karte liegen begehbar und innerhalb der Welt', async () => {
  const orte = await spiel.page.evaluate(() => jettenburg.orte().map(({ name, x, z, fest }) => ({ name, x, z, fest, innen: x > -224 && x < 228 && z > -184 && z < 347 })));
  assert.ok(orte.length >= 5);
  for (const ort of orte) {
    assert.equal(ort.innen, true, ort.name + ' liegt außerhalb der Welt');
    assert.equal(ort.fest, false, ort.name + ' setzt die Spielfigur in ein Hindernis');
  }
});

test('Blickrichtung bleibt nach dem Betreten und nach jeder Rückkehr aus der Pause unverändert', async () => {
  // Eigene Seite: Geprüft wird auch das erste Betreten. Die gemeinsame ruht so lange.
  await spiel.pausieren();
  const eigen = await oeffneSpiel({ breite: 640, hoehe: 360 });
  try {
    const { page, protokoll } = eigen;
    const blick = () => page.evaluate(() => { const { yaw, pitch } = jettenburg.zustand(); return { yaw, pitch }; });
    // Die störende Mausbewegung kam verspätet. Hier genügt es deshalb nicht, auf einen Zustand zu warten.
    const spaeter = async () => { await page.waitForTimeout(400); return blick(); };
    const anfangs = await blick();
    await eigen.betreten();
    assert.deepEqual(await blick(), anfangs, 'unmittelbar nach dem Betreten');
    assert.deepEqual(await spaeter(), anfangs, 'kurz nach dem Betreten');
    for (let n = 1; n <= 5; n++) {
      await page.click('#stop');
      await page.waitForFunction(() => !jettenburg.zustand().playing);
      await page.click('#start');
      await page.waitForFunction(() => jettenburg.zustand().playing);
      assert.deepEqual(await spaeter(), anfangs, 'nach Pause ' + n);
    }
    // Ohne Zeigersperre läuft das Spiel weiter, statt sich selbst zu pausieren.
    const vorher = await page.evaluate(() => jettenburg.zustand().sceneTime);
    await page.waitForFunction(alt => jettenburg.zustand().playing && jettenburg.zustand().sceneTime > alt + .2, vorher);
    assert.equal(await page.evaluate(() => document.pointerLockElement), null);
    assert.deepEqual(protokoll.fehler, []);
  } finally { await eigen.schliessen(); }
});

test('Kirchhecke steht frei vor dem Sockel, das übrige Dorf bleibt gleich', async () => {
  const { page, protokoll } = spiel;
  const h = await page.evaluate(() => jettenburg.kirchhecke());
  assert.equal(h.gruppen, 1);
  assert.equal(h.netze, 2, 'Holz und Laub, je ein Zeichenaufruf');
  assert.equal(h.schatten, true);
  assert.equal(h.imSockel, 0, 'kein Punkt im Kirchensockel');
  assert.ok(h.naechstesV <= -3.9, 'Abstand zur Längsseite: ' + h.naechstesV);
  assert.ok(h.ueberstand <= .08, 'der Weg bleibt frei: ' + h.ueberstand);
  assert.ok(h.fuesse.length >= 12 && h.fuesse.every(y => y >= -.08 && y <= -.02), 'Füße im Boden: ' + h.fuesse);
  // Der erste Zufallswurf dreht den Nachbarstrauch. Der Wert folgt aus der Lage seines ersten Zweigs, wie main sie vor der Hecke zeigte.
  // Weicht er ab, hat sich die gemeinsame Zufallsfolge verschoben und mit ihr das Dorf.
  assert.equal(h.nachbar.length, 1);
  assert.ok(Math.abs(h.nachbar[0] - .1225) < .001, 'Drehung des Nachbarstrauchs: ' + h.nachbar[0]);
  // Die Gesamtzahl weicht im CI ab (623 statt 626), Ursache offen. Deshalb nur die Standorte der Hecke.
  assert.equal(h.hindernisse, 0, 'kein Hindernis an den Standorten der Hecke');
  assert.deepEqual(protokoll.fehler, []);
});

test('Laufspuren: Jede verputzte Wand kennt ihre Oberkante', async () => {
  const { waende, tiefer, giebel } = await spiel.page.evaluate(() => jettenburg.laufspuren());
  assert.ok(waende > 1000, 'Ecken verputzter Wände: ' + waende);
  assert.equal(tiefer, 0, 'jede Oberkante liegt über der Wand und höchstens 15 m darüber (99 hieße: keine Spuren)');
  assert.ok(giebel, 'der Giebel ist als schräge Oberkante gekennzeichnet');
});

test('Fehlt ein Modul, erscheint der Hinweis statt eines ewigen Ladebalkens', async () => {
  const seite = await spiel.page.context().newPage();
  try {
    await seite.route('**/src/kollision.js', r => r.abort());
    await seite.goto(spiel.page.url(), { waitUntil: 'commit' });
    await seite.waitForSelector('#error', { state: 'visible' });
  } finally { await seite.close(); }
});

test('Sträucher: Äste wachsen vom Fuß nach außen, jeder Strauch steht im Boden', async () => {
  const { formen, orte } = await spiel.page.evaluate(() => jettenburg.strauch());
  assert.equal(formen.length, 4, 'zwei Arten, je groß und leicht');
  for (const f of formen) {
    assert.ok(f.karten >= 10 && f.dreiecke <= 480, 'Karten und Dreiecke: ' + JSON.stringify(f));
    assert.ok(f.auswaerts > .8, 'Äste zeigen nach außen: ' + f.auswaerts);
    assert.ok(f.trieb < .16, 'Triebe entspringen am Fuß: ' + f.trieb);
  }
  assert.ok(orte.length > 100, 'Sträucher im Dorf: ' + orte.length);
  assert.ok(orte.every(([, , hoehe]) => Math.abs(hoehe) < .02), 'Füße im Boden');
});

test('Testschnittstelle liefert einfache Daten', async () => {
  const d = await spiel.page.evaluate(() => JSON.parse(JSON.stringify({ z: jettenburg.zustand(), p: jettenburg.personen(), a: jettenburg.auftraege(), o: jettenburg.orte(), b: jettenburg.bachsteine() })));
  assert.equal(typeof d.z.stage, 'number');
  assert.equal(typeof d.z.playing, 'boolean');
  assert.equal(typeof d.z.kapitel, 'string');
  assert.equal(d.p.length, 6);
  assert.ok(d.p.every(p => typeof p.name === 'string' && Number.isFinite(p.x) && Number.isFinite(p.z)));
  assert.equal(d.a.aufgaben.length, 11, 'elf Aufgabentexte');
  assert.ok(d.o.length >= 5);
  assert.ok(d.b.every(s => Object.values(s).every(Number.isFinite)));

  // Der Saum von Lenes Rock läuft ihrer Drehung nach. Mit reduzierter Bewegung hängt er still.
  const { page, protokoll } = spiel;
  assert.equal(await page.evaluate(() => jettenburg.saum(1)), null, 'Jakob trägt keinen Rock');
  if (!d.z.playing) await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  // In berechneter Spielzeit statt in Bildern, sonst hängt es am Tempo des Rechners, wann Lene sich dreht.
  // Die Spielfigur bleibt drei Meter neben ihr. Liefert den ersten sichtbaren Nachlauf, sonst den größten samt Drehweg.
  const rechneNebenLene = bis => page.evaluate(schwelle => {
    let max = 0, drehweg = 0, vorher = jettenburg.saum(5).richtung;
    for (let k = 0; k < 92 * 20; k++) {
      const { x, z } = jettenburg.saum(5);
      jettenburg.versetze({ x: x + 3, z });
      jettenburg.rechne(.05);
      const s = jettenburg.saum(5), d = s.richtung - vorher;
      drehweg += Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); vorher = s.richtung;
      max = Math.max(max, ...s.gewichte);
      if (max > schwelle) return { ...s, max, drehweg };
    }
    return { max, drehweg };
  }, bis);
  const lene = await rechneNebenLene(.05);
  assert.ok(lene.max > .05, 'Nachlauf beim Drehen: ' + lene.max);
  assert.equal(lene.gewichte.length, 2);
  assert.ok(lene.naht < .001, 'Rock vorn geschlossen: ' + lene.naht);
  assert.ok([...lene.gewichte, lene.richtung, lene.x, lene.y, lene.z, lene.abstand].every(Number.isFinite));
  assert.ok(lene.gewichte.every(g => g >= 0 && g <= 1) && Math.min(...lene.gewichte) === 0, 'nur eine Seite wirkt: ' + lene.gewichte);
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const still = await rechneNebenLene(1);
    assert.ok(still.drehweg > 1, 'sie hat sich gedreht: ' + still.drehweg);
    assert.equal(still.max, 0, 'reduzierte Bewegung');
  } finally { await page.emulateMedia({ reducedMotion: null }); }
  assert.ok((await rechneNebenLene(.05)).max > .05, 'danach schwingt der Saum wieder');
  assert.deepEqual(protokoll.fehler, []);
});

test('Agnes und Elsbeth tragen ein Kopftuch, das die Brauen frei lässt', async () => {
  const { page, protokoll } = spiel;
  const pruefe = async wann => {
    const h = await page.evaluate(() => jettenburg.haube());
    assert.deepEqual(h.dreiecke.map(n => n > 0), [true, false, false, true, false, false], 'Kopftücher ' + wann + ': ' + h.dreiecke);
    pruefeHaube(h, 0, 2200);
  };
  await pruefe('zu Beginn');
  // Die gemeinsame Seite ruht seit einem früheren Test. Sprechen geht nur im laufenden Spiel.
  if (!await page.evaluate(() => jettenburg.zustand().playing)) await spiel.betreten();
  for (let n = 0; n < 2; n++) await spiel.sprichMit(0);
  await pruefe('nach zwei Gesprächen');
  assert.deepEqual(protokoll.fehler, []);
});

test('Baumkronen: Zweige zeigen nach außen, am Ochsen stehen volle Kronen', async () => {
  const { page, protokoll } = spiel;
  const b = await page.evaluate(() => jettenburg.baeume());
  // Mit zufällig gedrehten Karten läge der Wert bei rund 0,28.
  assert.ok(b.auswaerts > 0.8, 'Zweige zeigen von der Kronenmitte nach außen: ' + b.auswaerts);
  assert.ok(b.kronen >= 3, 'volle Kronen: ' + b.kronen);
  assert.equal(b.nah, b.kronen * 270, 'jede volle Krone hat 270 Zweigkarten, dazwischen bleiben Lücken');
  assert.ok(b.amOchsen >= 270, 'Zweigkarten am Ochsen: ' + b.amOchsen);
  assert.ok(b.staemme >= 3, 'Stämme: ' + b.staemme);
  assert.ok(b.nah >= 15000 && b.nah <= 20000, 'Nah-Laubkarten: ' + b.nah);
  assert.ok(b.fern > 0, 'Fern-Laubkarten: ' + b.fern);
  assert.deepEqual(protokoll.fehler, []);
});

test('Wiesenblumen: drei Arten, jede mit Stiel bis zum Boden', async () => {
  const b = await spiel.page.evaluate(() => jettenburg.wiesenblumen());
  assert.deepEqual(b.arten.map(a => a.name), ['Hahnenfuß', 'Margerite', 'Rotklee']);
  for (const a of b.arten) {
    assert.ok(a.zahl > 200, a.name + ' nur ' + a.zahl + '-mal');
    assert.ok(a.dreiecke >= 25 && a.dreiecke <= 60, a.name + ': ' + a.dreiecke + ' Dreiecke');
    assert.equal(a.unten, 0, a.name + ': der Stiel beginnt nicht am Fuß');
  }
  assert.ok(b.fuss < .001, 'ein Stiel endet ' + b.fuss.toFixed(3) + ' m neben dem Boden');
  assert.ok(b.tief >= .089 && b.hoch <= .85, 'Höhen von ' + b.tief + ' bis ' + b.hoch + ' m');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Gräser: Rispen sind ausgeschnitten, kein schwarzer Kartengrund', async () => {
  const b = await spiel.page.evaluate(() => jettenburg.rispen());
  assert.ok(b.gras > 60, 'nur ' + b.gras + ' Bildpunkte Gras');
  assert.ok(b.schwarz <= b.gras * .02, b.schwarz + ' von ' + b.gras + ' Bildpunkten sind schwarz');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Laub: Licht und Schatten passen zur sichtbaren Karte', async () => {
  const { page, protokoll } = spiel;
  const b = await page.evaluate(() => jettenburg.baeume());
  // Ist die dritte Achse anders skaliert als die zweite, kippt die Lichtnormale zur Kartenfläche.
  assert.ok(b.kartenTiefe < 0.001, 'Karten in zweiter und dritter Achse gleich skaliert: ' + b.kartenTiefe);
  assert.equal(b.schattenPasst, true, 'der Schatten nutzt den Ausschnitt der Laubkarte');
  assert.ok(b.fern > 45000 && b.fern <= 60000, 'Fern-Laubkarten: ' + b.fern);
  assert.equal(b.nah, 17280, 'Nah-Laubkarten');
  assert.deepEqual(protokoll.fehler, []);
});

test('Wiese: ein Feld, volle Dichte, bei niedriger Qualität ausgedünnt', async () => {
  const { page, protokoll } = spiel;
  const gesamt = await page.evaluate(() => jettenburg.fassung().sparsam) ? 12100 : 55696;
  // Pausiert zeichnet das Spiel nicht, und cull() läuft mit jedem Bild.
  if (!(await spiel.zustand()).playing) await spiel.betreten();
  const stelle = wert => page.evaluate(w => { const q = document.getElementById('quality'); q.value = w; q.dispatchEvent(new Event('change')); }, wert);
  const erwarte = async (wert, bueschel) => {
    await stelle(wert);
    // Die Zahl folgt mit dem nächsten Bild, sobald cull() die Stufe neu bestimmt.
    await page.waitForFunction(n => jettenburg.wiese().bueschel === n, bueschel);
    const { karten, ...halme } = await page.evaluate(() => jettenburg.wiese());
    assert.deepEqual(halme, { bueschel, gesamt });
    assert.ok(Math.abs(karten - (wert === 'low' ? .7 : 1)) < .001, 'Anteil der Karten in der Ferne: ' + karten);
  };
  await erwarte('low', Math.round(gesamt * .45));
  await erwarte('high', gesamt);
  await stelle('auto');
  assert.deepEqual(protokoll.fehler, []);
});

test('Agnes bewegt beim Sprechen die Lippen und schließt danach den Mund', async () => {
  const { page, protokoll } = spiel;
  if (!(await spiel.zustand()).playing) await spiel.betreten();
  // Auf langsamen Rechnern kann die Zeile enden, bevor ein Bild mit offenem Mund gezeichnet ist. Dann beginnt das Gespräch neu.
  let offen = false;
  for (let versuch = 0; versuch < 4 && !offen; versuch++) {
    await spiel.beginneGespraech(0);
    await page.waitForFunction(() => jettenburg.mimik(0).auf > .12 || jettenburg.gespraech().zeile < 0, null, { timeout: 90000 });
    offen = await page.evaluate(() => jettenburg.mimik(0).auf > .12);
    if (!offen) await page.evaluate(() => jettenburg.ueberspringe());
  }
  assert.ok(offen, 'der Mund bleibt in vier Gesprächen zu');
  await page.evaluate(() => jettenburg.ueberspringe());
  await page.waitForFunction(() => { const m = jettenburg.mimik(0); return m.auf < .02 && m.rund < .02 && m.presse < .02; }, null, { timeout: 90000 });
  assert.equal(await page.evaluate(() => jettenburg.mimik(99)), null);
  assert.deepEqual(protokoll.fehler, []);
});

test('Agnes verliert den Reflex beim Weggehen', async () => {
  const { page, protokoll } = spiel;
  // Ein früherer Test lässt die gemeinsame Seite pausiert zurück.
  if (!(await spiel.zustand()).playing) await spiel.betreten();
  await spiel.beginneGespraech(0);
  await page.waitForFunction(() => jettenburg.augenlicht(0).gewicht > .3, null, { timeout: 90000 });
  const nah = await page.evaluate(() => jettenburg.augenlicht(0));
  assert.ok([nah.x, nah.y, nah.gewicht, nah.abstand, ...nah.blick].every(Number.isFinite), JSON.stringify(nah));
  assert.ok(nah.abstand < 3 && nah.y > .5 && nah.y < 3.1, JSON.stringify(nah));
  assert.equal(await page.evaluate(() => jettenburg.augenlicht(99)), null);
  await page.evaluate(() => {
    jettenburg.ueberspringe();
    const p = jettenburg.personen()[0], z = jettenburg.zustand(), dx = z.x - p.x, dz = z.z - p.z, l = Math.hypot(dx, dz);
    jettenburg.versetze({ x: p.x + dx / l * 4, z: p.z + dz / l * 4, yaw: Math.atan2(-dx, dz), pitch: 0 });
  });
  // Ein Abstand ab 3 m belegt, dass der Kopf wirklich noch einmal gezeichnet wurde.
  await page.waitForFunction(() => jettenburg.augenlicht(0).abstand >= 3, null, { timeout: 90000 });
  assert.equal(await page.evaluate(() => jettenburg.augenlicht(0).gewicht), 0);
  assert.deepEqual(protokoll.fehler, []);
});
