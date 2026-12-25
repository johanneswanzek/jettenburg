'use strict';
// Spielstand: Wer neu lädt, macht dort weiter, wo er war. Ein Browser, eine Seite, sechs Neuladungen.
// Die Prüfungen bauen aufeinander auf und laufen in dieser Reihenfolge. Jedes Neuladen kostet im CI rund eine halbe Minute,
// deshalb teilen sich mehrere Fragen einen Ladevorgang. Das kleine Fenster hält die Bildzeit unter SwiftShader niedrig.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

// Abgeschnitten mitten im Eintrag. Die Einstellung davor wäre für sich lesbar und darf trotzdem nicht gelten.
const BESCHAEDIGT = '{"v":1,"settings":{"silent":true},"progress":{"stage":7,"done":[],"pl';
// Schiebt dem allerersten Laden einen beschädigten Eintrag unter. Die Marke verhindert, dass spätere Neuladungen ihn erneut setzen.
const UNTERSCHIEBEN = `try{if(!localStorage.getItem('jettenburg.test')){localStorage.setItem('jettenburg.test','1');localStorage.setItem('jettenburg.v1',${JSON.stringify(BESCHAEDIGT)})}}catch{}`;

let spiel;
before(async () => { spiel = await oeffneOhneBild({ breite: 640, hoehe: 360, vorab: UNTERSCHIEBEN }); });
after(async () => { await spiel?.schliessen(); });

const nah = (a, b, toleranz) => Math.abs(a - b) <= toleranz;
const ANFANG = { x: -36, z: -14 };
const roh = () => spiel.page.evaluate(() => localStorage.getItem(jettenburg.standSchluessel()));
const knopf = id => spiel.page.evaluate(i => !document.getElementById(i).hidden, id);
// Die Zeile unter dem Spieltitel, auf dem Titelbild wie im Pausenmenü.
const kapitel = () => spiel.page.evaluate(() => document.querySelector('.chapter').textContent.trim());
const stationenImBild = () => spiel.page.evaluate(() => jettenburg.stationenSichtbar());
// Agnes' Brote am Stand, gelesen aus den gebauten Netzen. Vor der Übergabe fünfzehn, danach fehlt genau der Laib vorn in der Mitte.
const PLAETZE = [-2, -1, 0, 1, 2].flatMap(j => [-1, 0, 1].map(k => j + '/' + k));
const pruefeBrote = async (anzahl, wann) => {
  const { besonderer, abdruck, plaetze, tiefste } = await spiel.page.evaluate(() => jettenburg.brotstand());
  assert.equal(plaetze.length, anzahl, wann + ': Brote am Stand');
  assert.deepEqual(plaetze.map(p => p.join('/')).sort(), PLAETZE.filter(p => anzahl === 15 || p !== '0/1').sort(), wann + ': belegte Plätze');
  assert.equal(besonderer, anzahl === 15, wann + ': der besondere Laib');
  assert.equal(abdruck, anzahl === 14, wann + ': Fingerspuren und Krümel im Mehl');
  assert.ok(Math.abs(tiefste) <= .0005, wann + ': die Brote liegen auf der Platte, Abstand ' + tiefste);
};
// Die Hinweisrolle blendet sich nach gut vier Sekunden selbst aus. Wer nur nachsieht, ob sie gerade da ist, kommt unter
// SwiftShader leicht zu spät. Deshalb hält ein Beobachter fest, welche Rolle seit seinem Start erschienen ist.
const beobachteRolle = () => spiel.page.evaluate(() => {
  window.rolle = null;
  window.rollenwache?.disconnect();
  window.rollenwache = new MutationObserver(liste => {
    for (const eintrag of liste) for (const knoten of eintrag.addedNodes)
      if (knoten.id === 'questScroll') window.rolle = knoten.querySelector('.questTitle').textContent;
  });
  window.rollenwache.observe(document.getElementById('hud'), { childList: true });
});
const rolle = () => spiel.page.evaluate(() => window.rolle);
// Wartet auf ein freies Bild mit gehobenem Laib: keine Hinweise mehr am unteren Rand, die Hebebewegung ist zu Ende.
// Die Figur steht dafür abseits am Hollbach. Neben den Bewohnern hielten deren Gespräche und die Aktionstaste den Laib unten.
const freierLaib = async () => {
  await spiel.page.evaluate(() => jettenburg.versetze({ x: -119, z: 92, yaw: 0, pitch: 0 }));
  await spiel.page.waitForFunction(() => { const l = jettenburg.tragelaib(); return l.sichtbar && l.lage === .9; }, null, { timeout: 120000 });
  return spiel.page.evaluate(() => jettenburg.tragelaib());
};
const laibWeg = () => spiel.page.waitForFunction(() => !jettenburg.tragelaib().sichtbar);
// Zählt Schreibvorgänge in den Speicher. Gilt bis zum nächsten Neuladen.
const zaehleSchreiben = () => spiel.page.evaluate(() => {
  window.schreibvorgaenge = 0;
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (...a) { window.schreibvorgaenge++; return setItem.apply(this, a); };
});

test('ein beschädigter Eintrag führt zu einem sauberen Neustart', async () => {
  const { page } = spiel;
  assert.equal(await roh(), BESCHAEDIGT, 'der beschädigte Eintrag lag beim Laden vor und wurde nicht angefasst');
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Dorf betreten');
  assert.equal(await knopf('fresh'), false, 'ohne brauchbaren Spielstand kein „Neu beginnen“');
  assert.equal(await knopf('error'), false);
  assert.equal(await kapitel(), 'Der erste Laib', 'das Titelbild nennt das erste Kapitel');
  // Was das Spiel über seine Welt weiß, muss zu dem passen, womit tests/unit/spielstand.test.js rechnet.
  assert.deepEqual(await page.evaluate(() => jettenburg.standWelt()), { finale: 10, stationen: { 4: 3, 8: 1, 9: 3 }, grenzen: [-224, 228, -184, 347], wahl: { stueck: ['auto', 'Ruf', 'Markt', 'Feld', 'Kirche', 'Ochsen', 'Bach', 'Burg', 'Morgen', 'Abend', 'Nacht', 'Haerten', 'Laute'], quality: ['auto', 'high', 'low'], licht: ['geschichte', 'morgen', 'nachmittag', 'abend', 'nacht'], wetter: ['wechselhaft', 'klar', 'regen', 'nebel'], bewegung: ['an', 'aus'], vibration: ['an', 'aus'] } });
  await zaehleSchreiben();
  await beobachteRolle();
  await spiel.betreten();
  assert.equal(await page.evaluate(() => document.getElementById('neustart').open), false, 'der Startknopf beginnt das Spiel direkt, ohne Rückfrage');
  const z = await spiel.zustand();
  assert.equal(z.stage, 0);
  assert.ok(nah(z.spieler.x, ANFANG.x, .5) && nah(z.spieler.z, ANFANG.z, .5));
  assert.equal(z.stumm, false, 'auch die Einstellungen aus dem beschädigten Eintrag gelten nicht');
  assert.match(await rolle(), /Agnes/, 'der erste Auftrag wird angekündigt wie beim ersten Besuch');
  await page.waitForFunction(() => window.schreibvorgaenge === 1);
  assert.equal((await spiel.gespeichert()).progress.stage, 0, 'nach dem Betreten ersetzt ein gültiger Eintrag den beschädigten');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('gespeichert wird beim Stufenwechsel und in ruhigen Abständen, nicht in jedem Bild', async () => {
  const { page } = spiel;
  // Die Figur bewegt sich über mehrere Bilder. Geschrieben wird trotzdem nicht.
  const bilder = await page.evaluate(() => new Promise(fertig => {
    let n = 0;
    const schritt = () => { jettenburg.versetze({ x: jettenburg.zustand().x + .02 }); if (++n < 6) requestAnimationFrame(schritt); else fertig(n); };
    requestAnimationFrame(schritt);
  }));
  assert.equal(bilder, 6);
  assert.equal(await page.evaluate(() => window.schreibvorgaenge), 1, 'sechs Bilder mit Bewegung, kein weiterer Schreibvorgang');
  assert.ok(nah((await spiel.gespeichert()).progress.player.x, ANFANG.x, .011), 'im Speicher steht noch der Ort des ersten Bildes');

  // Nach einer ruhigen Weile folgt der Ort von selbst.
  await spiel.spule(13);
  await page.waitForFunction(() => window.schreibvorgaenge === 2);
  const ort = await spiel.zustand();
  assert.ok(nah((await spiel.gespeichert()).progress.player.x, ort.spieler.x, .011), 'der Ort wird in Abständen nachgeführt');

  // Stufenwechsel: sofort, ohne auf die Uhr zu warten. Agnes gibt dabei den Laib vorn in der Mitte her, danach ändert sich am Stand nichts mehr.
  await pruefeBrote(15, 'vor dem Gespräch mit Agnes');
  for (const [k, person] of [0, 2, 0, 3].entries()) {
    await spiel.sprichMit(person);
    assert.equal((await spiel.gespeichert()).progress.stage, k + 1, 'Stufe ' + (k + 1) + ' steht sofort im Speicher');
    await pruefeBrote(14, 'Stufe ' + (k + 1));
    // Zwischen Agnes und Konrad liegt der Laib in der Armbeuge, im Foto nicht und nach der Übergabe nicht mehr.
    if (k === 0) {
      const { brot, tuch } = await freierLaib();
      assert.ok(brot.rechts - brot.links >= .27 * 360, 'der Laib ist im Bild groß genug: ' + JSON.stringify(brot));
      assert.ok(brot.links > 320 && brot.rechts < 640 && brot.oben > 180 && brot.oben < 340, 'er liegt unten rechts: ' + JSON.stringify(brot));
      for (const [name, teil] of Object.entries({ brot, tuch })) {
        assert.ok(teil.nah > .055, name + ' liegt hinter der Nahgrenze: ' + teil.nah);
        assert.ok(teil.fern < .24, name + ' bleibt vor jeder Wand: ' + teil.fern);
      }
      assert.ok(tuch.unten > 360, 'das Tuch reicht unter den Bildrand: ' + tuch.unten);
      await page.evaluate(() => jettenburg.foto(true));
      await laibWeg();
      await page.evaluate(() => jettenburg.foto(false));
      await freierLaib();
      // Grüßt die andere Hand, senkt sich der Laib und kommt danach zurück.
      await page.evaluate(() => jettenburg.spieleHandlung('gruessen', null, .2));
      await page.waitForFunction(() => jettenburg.handlung().sichtbar && jettenburg.tragelaib().lage === 1.16, null, { polling: 'raf' });
      await freierLaib();
      // Dreht jemand das Handy in der Pause, rückt der Laib im ruhenden Bild an seinen neuen Platz.
      const gezeichnet = await page.evaluate(() => { document.getElementById('stop').click(); return jettenburg.gezeichnet(); }), groesse = page.viewportSize();
      await page.setViewportSize({ width: 390, height: 640 });
      await page.waitForFunction(n => jettenburg.gezeichnet() > n, gezeichnet, { polling: 100 });
      const gedreht = (await page.evaluate(() => jettenburg.tragelaib())).brot;
      assert.ok(gedreht.links > 140 && gedreht.rechts < 318, 'im Hochformat liegt er zwischen Steuerkreis und Taschenknopf: ' + JSON.stringify(gedreht));
      await page.setViewportSize(groesse);
      await page.evaluate(() => document.getElementById('start').click());
      await freierLaib();
    }
    if (k === 1) await laibWeg();
  }
  assert.equal(await spiel.erledigeStationen(1), 1);
  const { stage: stufe, done } = (await spiel.gespeichert()).progress;
  assert.deepEqual({ stage: stufe, done }, { stage: 4, done: (await spiel.zustand()).stationen }, 'auch die erledigte Station steht sofort im Speicher');
  assert.equal(done.filter(Boolean).length, 1, 'eine von drei Stationen ist erledigt');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Neuladen setzt Stufe, Stationen, Ort, Blick, Auftragsbuch und Einstellungen fort', async () => {
  const { page } = spiel;
  await page.keyboard.press('KeyQ');
  await spiel.stelle('music', 12);
  await spiel.stelle('stueck', 'Laute');
  await spiel.stelle('quality', 'low');
  await page.evaluate(() => { jettenburg.versetze({ yaw: 2.345, pitch: -.21 }); });
  await spiel.pausieren();
  const vorher = await spiel.zustand();
  assert.equal(vorher.stumm, true);
  assert.equal(await kapitel(), 'Minze am Hollbach', 'das Pausenmenü nennt nach den Stufenwechseln das laufende Kapitel');

  await spiel.neuLaden();
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Weitergehen', 'der Startknopf lädt zum Weitergehen ein');
  assert.equal(await knopf('fresh'), true, '„Neu beginnen“ wird angeboten');
  assert.equal(await kapitel(), 'Minze am Hollbach', 'das Titelbild nennt das Kapitel des Spielstands');
  // Verglichen wird vor dem Betreten, also genau das, was das Spiel aus dem Speicher gelesen hat.
  const geladen = await spiel.zustand();
  assert.deepEqual({ yaw: geladen.spieler.yaw, pitch: geladen.spieler.pitch }, { yaw: 2.345, pitch: -.21 }, 'Blickrichtung bleibt');
  assert.deepEqual({ stage: geladen.stage, stationen: geladen.stationen }, { stage: 4, stationen: [true, false, false] });
  // Die gepflückte Minze bleibt weg, die übrigen Stauden stehen noch.
  assert.deepEqual((await stationenImBild()).minze, [false, true, true]);
  await pruefeBrote(14, 'nach dem Neuladen');

  // Ein zweiter Tab hat inzwischen gespeichert. Dieser hier zeigt nur das Titelbild und wird verlassen.
  const eigener = await roh(), fremder = eigener.replace('"stage":4', '"stage":3').replace(/"done":\[[^\]]*\]/, '"done":[]');
  assert.notEqual(fremder, eigener);
  await spiel.speichere(fremder);
  await spiel.stelle('music', 13);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(await roh(), fremder, 'ein Tab auf dem Titelbild überschreibt den Stand eines anderen nicht');

  // Der andere Tab hat weitergespielt: eine Staude mehr, die Musik lauter. Wer jetzt hier „Weitergehen“ drückt, steht dort.
  const neuerer = eigener.replace('"done":[true,false,false]', '"done":[true,true,false]').replace('"music":12', '"music":21');
  assert.notEqual(neuerer, eigener);
  await spiel.speichere(neuerer);
  await beobachteRolle();
  await spiel.betreten();
  const nachher = await spiel.zustand();
  assert.equal(nachher.stage, 4);
  assert.deepEqual(nachher.stationen, [true, true, false], 'der Stand des anderen Tabs gilt');
  assert.match(nachher.aufgabe, /2\/3/, 'die Zielzeile zählt die erledigten Stationen mit');
  assert.deepEqual((await stationenImBild()).minze, [false, false, true]);
  for (const achse of ['x', 'z']) assert.ok(nah(nachher.spieler[achse], vorher.spieler[achse], .011), 'Ort ' + achse + ': ' + nachher.spieler[achse] + ' statt ' + vorher.spieler[achse]);
  assert.equal(nachher.stumm, true, 'der Ton bleibt aus');
  assert.equal(await page.evaluate(() => document.getElementById('mute').classList.contains('silent')), true, 'der Tonknopf zeigt es an');
  assert.deepEqual(nachher.regler, { ...vorher.regler, music: '21' });
  assert.deepEqual({ stueck: nachher.regler.stueck, quality: nachher.regler.quality }, { stueck: 'Laute', quality: 'low' });
  assert.equal(await rolle(), null, 'ein fortgesetztes Spiel kündigt keinen neuen Auftrag an');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(JSON.parse(await roh()).progress.done.filter(Boolean).length, 2, 'der übernommene Stand wird fortgeschrieben, nicht der alte');

  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => document.getElementById('tagebuch').open);
  const buch = await page.evaluate(() => ({
    erledigt: document.querySelectorAll('#eintraege .done').length,
    offen: document.querySelector('#eintraege .current').textContent,
    kapitel: document.querySelectorAll('#eintraege .chapterEntry').length
  }));
  assert.deepEqual({ erledigt: buch.erledigt, kapitel: buch.kapitel }, { erledigt: 4, kapitel: 2 }, 'das Auftragsbuch führt vier erledigte Stufen in zwei Kapiteln');
  assert.match(buch.offen, /2\/3/);
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => !document.getElementById('tagebuch').open && jettenburg.zustand().playing);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('mitten im Gespräch neu geladen: der Auftrag bleibt lösbar bis zum Abschluss', async () => {
  const { page } = spiel;
  assert.equal(await spiel.spieleBis(5), 5);
  // Angehalten im selben Aufruf wie das Ansprechen. Sonst liefe die Zeile weiter, während der Test zum Browser unterwegs ist.
  const gespraech = await spiel.beginneGespraech(5, { anhalten: true });
  assert.deepEqual({ direct: gespraech.direct, film: gespraech.film, spielt: gespraech.spielt }, { direct: true, film: true, spielt: false }, 'das Gespräch läuft mit Gesprächskamera und ist angehalten');
  assert.equal((await spiel.gespeichert()).progress.stage, 5, 'gespeichert ist die Stufe vor dem Gespräch');

  // Zeile 28 dauert 3,7 Sekunden. Wer das Gespräch nicht anhält, hat bis hier die Stufe erfüllt.
  await page.waitForTimeout(4500);
  await spiel.neuLaden();
  await spiel.betreten();
  const z = await spiel.zustand();
  assert.deepEqual({ stage: z.stage, direct: z.direct, film: z.film }, { stage: 5, direct: false, film: false }, 'das unterbrochene Gespräch zählt nicht, die Stufe bleibt');
  assert.equal(await page.evaluate(() => document.body.classList.contains('cinema')), false);
  assert.equal(await spiel.spieleBis(), z.finale, 'von dort lassen sich alle Aufträge erfüllen');
  assert.equal((await spiel.gespeichert()).progress.stage, z.finale);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('der Abschluss übersteht das Neuladen, „Neu beginnen“ fragt nach und beginnt von vorn', async () => {
  const { page } = spiel;
  const neustart = async () => {
    await page.click('#fresh');
    await page.waitForFunction(() => document.getElementById('neustart').open);
    await beobachteRolle();
    await page.click('#reset');
    await page.waitForFunction(() => jettenburg.zustand().playing && !document.getElementById('hud').hidden);
    const z = await spiel.zustand();
    assert.equal(z.stage, 0);
    assert.ok(nah(z.spieler.x, ANFANG.x, .5) && nah(z.spieler.z, ANFANG.z, .5), 'die Figur steht wieder am Anfang');
    assert.match(z.aufgabe, /Agnes/);
    assert.equal(await page.evaluate(() => document.getElementById('neustart').open), false);
    assert.match(await rolle(), /Agnes/, 'der erste Auftrag wird neu angekündigt');
    assert.deepEqual(await stationenImBild(), { minze: [true, true, true], becher: [false, false, false] }, 'Minze und Tische sehen aus wie am Anfang');
    await pruefeBrote(15, 'nach dem Neubeginn');
    assert.equal(await page.evaluate(() => Object.values(jettenburg.auftraege().stationen).flat().filter(o => o.done).length), 0, 'alle Stationen sind wieder offen');
    const eintrag = await spiel.gespeichert();
    assert.equal(eintrag.progress.stage, 0, 'der Neubeginn steht sofort im Speicher');
    assert.deepEqual({ silent: eintrag.settings.silent, music: eintrag.settings.music, stueck: eintrag.settings.stueck }, { silent: true, music: 21, stueck: 'Laute' }, 'die Einstellungen bleiben');
  };

  await spiel.pausieren();
  await spiel.neuLaden();
  const ende = await page.evaluate(() => { const z = jettenburg.zustand(); return { stage: z.stage, finale: z.finale, started: z.started }; });
  assert.deepEqual(ende, { stage: ende.finale, finale: ende.finale, started: false });
  assert.equal(await kapitel(), 'Alle vier Aufträge erfüllt', 'das Titelbild nennt den Abschluss');
  assert.deepEqual(await stationenImBild(), { minze: [false, false, false], becher: [true, true, true] }, 'gepflückt bleibt gepflückt, ausgeschenkt bleibt ausgeschenkt');
  await pruefeBrote(14, 'nach dem Abschluss');
  await spiel.betreten();
  await page.waitForFunction(() => document.getElementById('goal').textContent === jettenburg.zustand().aufgabenText);
  assert.equal(await page.evaluate(() => document.getElementById('pointer').textContent), '', 'nach dem Abschluss zeigt kein Wegweiser mehr');

  // Aus dem Pausenmenü: erst „Zurück“, dann wirklich.
  await spiel.pausieren();
  await page.click('#fresh');
  await page.waitForFunction(() => document.getElementById('neustart').open);
  await page.click('#neustart .close');
  assert.equal(await page.evaluate(() => document.getElementById('neustart').open), false);
  assert.deepEqual(await page.evaluate(() => { const z = jettenburg.zustand(); return { stage: z.stage, playing: z.playing }; }), { stage: ende.finale, playing: false }, '„Zurück“ ändert nichts');
  assert.equal((await spiel.gespeichert()).progress.stage, ende.finale);
  await neustart();

  // Ein voller Speicher hält das Spiel nicht auf. Sobald wieder Platz ist, wird nachgetragen.
  await page.evaluate(() => {
    window.echtesSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Speicher voll', 'QuotaExceededError'); };
  });
  await spiel.sprichMit(0);
  assert.equal((await spiel.zustand()).stage, 1, 'nach dem Neubeginn lässt sich der erste Auftrag wieder annehmen');
  assert.equal((await spiel.gespeichert()).progress.stage, 0);
  await page.evaluate(() => { Storage.prototype.setItem = window.echtesSetItem; });
  await spiel.pausieren();
  assert.equal((await spiel.gespeichert()).progress.stage, 1);
  assert.equal(await kapitel(), 'Der erste Laib', 'nach dem Neubeginn nennt die Pause wieder das erste Kapitel');

  // Vom Titelbild aus, bevor das Dorf in dieser Sitzung betreten wurde.
  await spiel.neuLaden();
  assert.deepEqual(await page.evaluate(() => { const z = jettenburg.zustand(); return { stage: z.stage, started: z.started }; }), { stage: 1, started: false });
  assert.equal(await page.evaluate(() => jettenburg.tragelaib().sichtbar), false, 'auf dem Titelbild trägt niemand den Laib');
  await neustart();
  assert.match(await page.evaluate(() => jettenburg.zustand().notice), /umsehen/, 'der Bedienhinweis des ersten Betretens erscheint');

  // Bisher war jede Zeile übersprungen. Wer Agnes ausreden lässt, sieht dasselbe, und zwar erst nach ihrem letzten Wort.
  assert.equal((await spiel.beginneGespraech(0)).zeile, 0);
  await pruefeBrote(15, 'während Agnes spricht');
  await spiel.spule(60);
  await page.waitForFunction(() => jettenburg.zustand().stage === 1);
  await pruefeBrote(14, 'nach der ausgesprochenen Zeile');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('ein Spielstand einer neueren Fassung bleibt bis zum bewussten Neubeginn unberührt', async () => {
  const { page } = spiel;
  const neuer = '{"v":2,"settings":{"silent":true,"music":77},"progress":{"stage":7,"done":[],"player":{"x":0,"z":0,"yaw":0,"pitch":0}},"truhe":["Leinen"]}';
  // Das laufende Spiel sichert beim Verlassen der Seite. Der fremde Eintrag folgt unmittelbar danach.
  await page.evaluate(text => window.addEventListener('pagehide', () => localStorage.setItem(jettenburg.standSchluessel(), text)), neuer);
  await spiel.neuLaden();
  const unberuehrt = async schritt => assert.equal(await roh(), neuer, 'bytegleich nach: ' + schritt);
  const lage = () => page.evaluate(() => ({ spielt: jettenburg.zustand().playing, begonnen: jettenburg.zustand().started, dialog: document.getElementById('neustart').open, hinweis: !!document.getElementById('fremdHinweis')?.checkVisibility() }));
  await unberuehrt('Laden der Seite');
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Dorf betreten');
  assert.equal((await spiel.zustand()).stumm, false, 'Einstellungen des fremden Standes gelten nicht');

  // Ein Tastendruck öffnet die Rückfrage, ohne sie im selben Zug zu beantworten. Auch ein zweiter bestätigt sie nicht.
  await page.keyboard.press('Enter');
  assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: true, hinweis: true }, 'Eingabetaste auf dem Titelbild');
  await unberuehrt('Eingabetaste');
  await page.keyboard.press('Enter');
  assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: false, hinweis: false }, 'die Eingabetaste trifft „Zurück“');
  await unberuehrt('zweite Eingabetaste');
  await page.focus('#start');
  await page.keyboard.press('Enter');
  assert.equal((await lage()).dialog, true, 'mit dem Fokus auf dem Startknopf');
  await page.keyboard.press('Escape');
  assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: false, hinweis: false });
  await unberuehrt('Escape');

  await spiel.stelle('music', 12);
  await unberuehrt('Ändern der Lautstärke');
  await page.evaluate(() => document.getElementById('mute').click());
  await unberuehrt('Stummschalten');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await unberuehrt('Verlassen der Seite');
  assert.equal(await knopf('fresh'), true, '„Neu beginnen“ steht bereit');
  await page.click('#start');
  assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: true, hinweis: true }, 'statt zu beginnen fragt das Spiel nach');
  await unberuehrt('Klick auf „Dorf betreten“');
  await page.click('#neustart .close');
  assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: false, hinweis: false });
  await unberuehrt('Schließen ohne Bestätigung');

  // Ein anderer Tab mit der neueren Fassung spielt inzwischen weiter.
  const weiter = neuer.replace('"stage":7', '"stage":8');
  await page.evaluate(text => localStorage.setItem(jettenburg.standSchluessel(), text), weiter);
  await spiel.stelle('music', 13);
  await page.click('#start');
  assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: true, hinweis: true });
  assert.equal(await roh(), weiter, 'auch der jüngere Eintrag des anderen Tabs bleibt bytegleich');
  await page.click('#neustart .close');

  // Schreibt ein anderer Tab eine bekannte Fassung, gilt sie. Wird sie wieder neuer, warnt auch „Neu beginnen“.
  const beschriftung = () => page.evaluate(() => document.getElementById('label').textContent);
  for (const [eintrag, fremd, knopftext] of [['{"v":1,"settings":{"music":44},"progress":{"stage":3,"done":[]}}', false, 'Weitergehen'], [weiter, true, 'Dorf betreten']]) {
    await page.evaluate(text => localStorage.setItem(jettenburg.standSchluessel(), text), eintrag);
    await page.click('#fresh');
    assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: true, hinweis: fremd });
    assert.equal(await beschriftung(), knopftext);
    assert.equal(await roh(), eintrag);
    await page.click('#neustart .close');
  }
  await page.click('#start');
  // Spielt der andere Tab weiter, während die Frage offen ist, galt die Warnung einem Stand, den es nicht mehr gibt.
  await page.evaluate(text => localStorage.setItem(jettenburg.standSchluessel(), text), neuer);
  await page.click('#reset');
  assert.deepEqual(await lage(), { spielt: false, begonnen: false, dialog: true, hinweis: true }, 'der erste Klick fragt erneut');
  await unberuehrt('Klick bei geändertem Stand');
  await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.equal((await spiel.zustand()).stage, 0);
  const eintrag = await spiel.gespeichert();
  assert.deepEqual({ v: eintrag.v, stage: eintrag.progress.stage }, { v: 1, stage: 0 }, 'erst der Neubeginn überschreibt den fremden Stand');
  assert.equal(eintrag.settings.music, 44, 'es bleiben die Einstellungen des letzten bekannten Standes, nicht die des fremden');
  await spiel.pausieren();
  await page.click('#fresh');
  assert.deepEqual(await lage(), { spielt: false, begonnen: true, dialog: true, hinweis: false }, 'der Hinweis gilt nur für den fremden Stand');
  await page.click('#neustart .close');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

// Spielt ein laufendes Spiel und einen anderen Tab gegeneinander. Der andere Tab ist hier ein Text, der in den Speicher gelegt wird.
const NEUER = '{"v":2,"settings":{"silent":true,"music":77},"progress":{"stage":7,"done":[],"player":{"x":0,"z":0,"yaw":0,"pitch":0}},"truhe":["Leinen"]}';
const HINWEIS = 'Ein anderer Tab hat mit einer neueren Fassung gespeichert. Dein Rundgang hier wird nicht gespeichert. Lade die Seite neu, um den neueren Stand zu öffnen.';
const pausenHinweis = () => spiel.page.evaluate(() => { const p = document.getElementById('nichtGespeichert'); return p?.checkVisibility() ? p.textContent : null; });
const verlassen = () => spiel.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
const weitergehen = async () => {
  await spiel.page.click('#start');
  await spiel.page.waitForFunction(() => jettenburg.zustand().playing);
};
// Ein Schritt zur Seite, hin und her. Danach unterscheidet sich der Ort sicher vom zuletzt gespeicherten.
let seite = 1;
const schritt = () => spiel.page.evaluate(s => jettenburg.versetze({ x: jettenburg.zustand().x + s * .3 }), seite = -seite);
const platz = async () => { const z = await spiel.zustand(); return { stage: z.stage, x: z.x, z: z.z }; };

test('Neuere Fassung während des Rundgangs', async () => {
  const { page } = spiel;
  await weitergehen();
  await schritt();
  await spiel.pausieren();
  assert.equal((await spiel.gespeichert()).v, 1, 'der Rundgang beginnt mit einem bekannten Stand');
  assert.equal(await pausenHinweis(), null, 'und ohne Hinweis');
  await weitergehen();
  const unberuehrt = async schreibweg => assert.equal(await roh(), NEUER, 'bytegleich nach: ' + schreibweg);

  // Jeder Schreibweg für sich, jeweils mit einer Änderung, die ohne den Schutz einen neuen Eintrag ergäbe.
  await schritt();
  await spiel.speichere(NEUER);
  await spiel.pausieren();
  await unberuehrt('Pausieren');
  assert.equal(await pausenHinweis(), HINWEIS, 'das Pausenmenü sagt, warum nicht gespeichert wird');
  await spiel.stelle('voice', 71);
  await unberuehrt('Einstellung im Pausenmenü');
  const vorher = await platz();
  await weitergehen();
  assert.deepEqual(await platz(), vorher, 'Fortsetzen behält Ort und Stufe');

  await schritt();
  const { t } = await spiel.zustand();
  await spiel.spule(13);
  // Zwei Bilder nach dem Vorspulen ist das ruhige Sichern sicher an der Reihe gewesen.
  await page.evaluate(() => new Promise(fertig => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(fertig)))));
  assert.ok((await spiel.zustand()).t >= t + 13, 'die Spieluhr ist weiter');
  assert.notEqual((await platz()).x, vorher.x, 'die Figur steht woanders');
  await unberuehrt('Sichern in ruhigen Abständen');
  await spiel.stelle('voice', 72);
  await unberuehrt('Einstellung im laufenden Spiel');
  await page.keyboard.press('KeyQ');
  await unberuehrt('Stummschalten');
  await spiel.sprichMit(0);
  assert.equal((await platz()).stage, 1, 'das Spiel geht trotz der Sperre weiter');
  await unberuehrt('Stufenwechsel');
  for (const [taste, dialog] of [['KeyM', 'atlas'], ['KeyJ', 'tagebuch']]) {
    await schritt();
    await page.keyboard.press(taste);
    await page.waitForFunction(id => document.getElementById(id).open, dialog);
    await unberuehrt('Öffnen von ' + dialog);
    await page.keyboard.press(taste);
    await page.waitForFunction(() => jettenburg.zustand().playing);
  }
  await schritt();
  await verlassen();
  await unberuehrt('Verlassen der Seite');
  await schritt();
  await spiel.pausieren();

  // Ein anderer Tab legt wieder eine bekannte Fassung ab. Die ruhende Sitzung ersetzt sie nicht, erst die weitergespielte.
  const bekannt = '{"v":1,"settings":{},"progress":{"stage":3,"done":[]}}';
  await spiel.speichere(bekannt);
  await verlassen();
  assert.equal(await roh(), bekannt, 'was während der Sperre geschah, überschreibt den bekannten Stand nicht nachträglich');
  // Bekannt, beschädigt oder gelöscht: Nichts davon sperrt den Rundgang.
  for (const eintrag of [bekannt, BESCHAEDIGT, null]) {
    await weitergehen();
    await page.evaluate(text => text === null ? localStorage.removeItem(jettenburg.standSchluessel()) : localStorage.setItem(jettenburg.standSchluessel(), text), eintrag);
    await schritt();
    await spiel.pausieren();
    const { v, progress } = await spiel.gespeichert();
    assert.deepEqual({ v, stage: progress.stage }, { v: 1, stage: 1 }, 'der weitergespielte Rundgang wird gespeichert, vorher lag da: ' + eintrag);
    assert.equal(await pausenHinweis(), null, 'ohne neueren Stand kein Hinweis');
  }

  // Lässt sich der Speicher gerade nicht lesen, wird nicht blind geschrieben, sondern beim nächsten Mal.
  const eigener = await roh();
  await page.evaluate(() => { window.echtesGetItem = Storage.prototype.getItem; Storage.prototype.getItem = () => { throw new DOMException('Zugriff verweigert', 'SecurityError'); }; });
  await spiel.stelle('voice', 73);
  await page.evaluate(() => { Storage.prototype.getItem = window.echtesGetItem; });
  assert.equal(await roh(), eigener, 'ohne Blick in den Speicher kein Schreiben');
  await verlassen();
  assert.equal((await spiel.gespeichert()).settings.voice, 73, 'danach wird nachgetragen');

  // Der Hinweis erscheint auch, wenn sich hier seit dem letzten Sichern nichts geändert hat.
  // Sichern, fremder Eintrag und Pause im selben Aufruf: Dazwischen vergeht kein Bild, in dem sich der Blick noch drehen könnte.
  await weitergehen();
  await page.evaluate(text => {
    window.dispatchEvent(new Event('pagehide'));
    localStorage.setItem(jettenburg.standSchluessel(), text);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  }, NEUER);
  assert.equal(await pausenHinweis(), HINWEIS);
  await unberuehrt('Pausieren ohne eigene Änderung');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Neuerer Stand erscheint im schon offenen Pausenmenü', async () => {
  const { page, protokoll } = spiel, eigener = '{"v":1,"settings":{},"progress":{"stage":1,"done":[]}}';
  assert.equal((await spiel.zustand()).playing, false);
  // Ein zweiter Tab derselben Herkunft schreibt. Das löst hier das Ereignis `storage` aus. Der erste Tab liegt dabei hinten und zeichnet nicht, deshalb `polling`.
  const zweiter = await page.context().newPage();
  await zweiter.goto(new URL('Quellen.txt', page.url()).href);
  // Der Test davor hinterlässt den neueren Stand samt Hinweis. Deshalb zuerst den eigenen schreiben.
  await zweiter.evaluate(([k, text]) => localStorage.setItem(k, text), [await page.evaluate(() => jettenburg.standSchluessel()), eigener]);
  await page.waitForFunction(() => !document.getElementById('nichtGespeichert').checkVisibility(), null, { polling: 100 });
  await zweiter.evaluate(([k, text]) => localStorage.setItem(k, text), [await page.evaluate(() => jettenburg.standSchluessel()), NEUER]);
  await page.waitForFunction(() => document.getElementById('nichtGespeichert').checkVisibility(), null, { polling: 100 });
  assert.equal(await roh(), NEUER);
  await zweiter.close();
  await spiel.speichere(NEUER);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await pausenHinweis(), HINWEIS);
  await spiel.speichere(eigener);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await pausenHinweis(), null);
  // Das Drehen des Handys in der Pause zeichnet das Bild neu.
  const bilder = () => page.evaluate(() => jettenburg.gezeichnet());
  const vorher = await bilder(), groesse = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 640 });
  await page.waitForFunction(n => jettenburg.gezeichnet() > n, vorher, { polling: 100 });
  await page.setViewportSize(groesse);
  assert.deepEqual(protokoll.fehler, []);
});

test('Neuerer Stand nach Öffnen des Dialogs', async () => {
  const { page } = spiel;
  const lage = () => page.evaluate(() => ({ spielt: jettenburg.zustand().playing, dialog: document.getElementById('neustart').open, hinweis: document.getElementById('fremdHinweis').checkVisibility(), fokus: document.activeElement.textContent }));
  const gefragt = { spielt: false, dialog: true, hinweis: true, fokus: 'Zurück' };
  const NOCHMALS = NEUER.replace('"stage":7', '"stage":8');
  await spiel.speichere('{"v":1,"settings":{},"progress":{"stage":3,"done":[]}}');
  const vorher = await platz();
  assert.equal(vorher.stage, 1);
  const nichtsGeschehen = async (text, wann) => {
    assert.equal(await roh(), text, 'bytegleich nach: ' + wann);
    assert.deepEqual(await platz(), vorher, 'Ort und Stufe bleiben nach: ' + wann);
  };

  // Der neuere Stand taucht erst auf, während die Frage schon offen ist.
  await page.click('#fresh');
  assert.equal((await lage()).hinweis, false, 'beim Öffnen gibt es nichts zu warnen');
  await spiel.speichere(NEUER);
  await page.click('#reset');
  assert.deepEqual(await lage(), gefragt, 'statt zu beginnen fragt das Spiel erneut, der Fokus liegt auf „Zurück“');
  assert.equal(await page.isVisible('#nochmals'), true, 'und sagt, dass es noch einmal fragt');
  // Der Vorleser nimmt die Beschreibung vom sichtbaren Block: Versteckte Absätze darin zählen nicht mit.
  assert.equal(await page.getAttribute('#neustart', 'aria-describedby'), 'neustartText');
  await nichtsGeschehen(NEUER, 'erster Klick auf „Neu beginnen“');
  await page.click('#neustart .close');
  assert.equal((await lage()).dialog, false);
  assert.equal(await pausenHinweis(), HINWEIS, 'auch das Pausenmenü weiß jetzt davon');
  await nichtsGeschehen(NEUER, '„Zurück“');

  // Er ändert sich, nachdem vor ihm gewarnt wurde. Die Warnung galt dem alten Text.
  await page.click('#fresh');
  assert.deepEqual(await lage(), gefragt, 'jetzt warnt die Frage von Anfang an');
  await spiel.speichere(NOCHMALS);
  await page.click('#reset');
  assert.deepEqual(await lage(), gefragt);
  await nichtsGeschehen(NOCHMALS, 'Klick bei geändertem Stand');
  await page.locator('#reset').evaluate(knopf => knopf.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })));
  assert.deepEqual(await lage(), gefragt, 'der zweite Klick eines Doppelklicks bestätigt nicht');
  await nichtsGeschehen(NOCHMALS, 'Doppelklick');
  await page.keyboard.press('Escape');
  assert.equal((await lage()).dialog, false);
  await nichtsGeschehen(NOCHMALS, 'Escape');

  // Scheitert das bestätigte Ersetzen, gilt die Erlaubnis nicht für spätere Schreibwege.
  await page.click('#fresh');
  await page.evaluate(() => { window.echtesSetItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('Speicher voll', 'QuotaExceededError'); }; });
  await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  await page.evaluate(() => { Storage.prototype.setItem = window.echtesSetItem; });
  await verlassen();
  await spiel.pausieren();
  assert.equal(await roh(), NOCHMALS, 'ohne neue Bestätigung wird nicht nachgetragen');
  assert.equal(await pausenHinweis(), HINWEIS);

  // Taucht er im offenen Dialog auf, schreibt erst die zweite, bewusste Bestätigung.
  await page.click('#fresh');
  await spiel.speichere(NEUER);
  await page.click('#reset');
  assert.deepEqual(await lage(), gefragt);
  assert.equal(await roh(), NEUER);
  await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  const { v, progress } = await spiel.gespeichert();
  assert.deepEqual({ v, stage: progress.stage }, { v: 1, stage: 0 }, 'die Bestätigung ersetzt genau diesen Stand');

  // Einmalig: Schreibt der andere Tab danach denselben Text noch einmal, ist er wieder geschützt.
  await spiel.speichere(NEUER);
  await schritt();
  await verlassen();
  await spiel.pausieren();
  assert.equal(await roh(), NEUER);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('ohne localStorage läuft das Spiel wie bisher, nur ohne Speichern', async () => {
  const { page } = spiel;
  // Wie in einem Fenster, dem der Zugriff auf den Speicher verwehrt ist: Schon das Lesen der Eigenschaft wirft.
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Zugriff verweigert', 'SecurityError'); } }));
  await spiel.neuLaden();
  assert.equal(await page.evaluate(() => { try { return window.localStorage ? 'offen' : 'leer'; } catch (e) { return e.name; } }), 'SecurityError', 'der Speicher ist in diesem Durchgang wirklich gesperrt');
  assert.equal(await page.evaluate(() => document.getElementById('label').textContent), 'Dorf betreten');
  assert.equal(await knopf('fresh'), false);
  await spiel.betreten();
  await spiel.sprichMit(0);
  assert.equal((await spiel.zustand()).stage, 1);
  await page.keyboard.press('KeyQ');
  await spiel.stelle('music', 30);
  await spiel.pausieren();
  await page.click('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.equal(await knopf('error'), false);
  assert.deepEqual(spiel.protokoll.fehler, []);
});
