'use strict';
// Figuren: Sie stehen und gehen auf dem Boden, und ihre Shader übersetzen ohne Fehler.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

let spiel;
before(async () => {
  spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
  await spiel.betreten();
});
after(async () => { await spiel?.schliessen(); });

test('Sohlen berühren im Stand und im Gang den Boden', async () => {
  const { figuren } = await spiel.page.evaluate(() => jettenburg.sohlen());
  assert.equal(figuren.length, 6);
  for (const { name, stand, gang } of figuren)
    // Die Gangspuren allein trügen jede Figur bis 2 cm daneben.
    for (const hoehe of [stand, ...gang]) assert.ok(Math.abs(hoehe) < .006, name + ': Sohle bei ' + (hoehe * 100).toFixed(1) + ' cm');
});

test('unter dem Rock sticht im Gang kein Körper durch den Stoff', async () => {
  const { tief, proben } = await spiel.page.evaluate(() => jettenburg.rockdurchstoss());
  assert.ok(proben > 1000, 'geprüfte Punkte: ' + proben);
  assert.ok(tief < .003, 'Körper steht ' + (tief * 1000).toFixed(0) + ' mm über dem Stoff');
});

test('unter der Schaube stechen Hose und Wams im Stehen und Gehen nicht durch', async () => {
  const { tief, proben } = await spiel.page.evaluate(() => jettenburg.schaubendurchstoss());
  assert.ok(proben > 1000, 'geprüfte Punkte: ' + proben);
  assert.ok(tief < .003, 'Hose oder Wams steht ' + (tief * 1000).toFixed(0) + ' mm über der Schaube');
});

test('unter den Figuren am Startplatz liegen Standflecken, und kein Shader scheitert', async () => {
  const flecken = await spiel.page.evaluate(() => { jettenburg.belebe(.1); return jettenburg.sohlen().flecken; });
  assert.ok(flecken >= 6 && flecken <= 64, flecken + ' Standflecken');
  await spiel.page.evaluate(() => new Promise(fertig => { let n = 3; const bild = () => n-- ? requestAnimationFrame(bild) : fertig(); bild(); }));
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Personen der Questreihen tragen ihr eigenes Gesicht', async () => {
  const leute = await spiel.page.evaluate(() => jettenburg.passanten());
  const gesicht = name => leute.find(o => o.name === name)?.gesicht;
  assert.equal(gesicht('Apollonia Renz'), 'apollonia');
  assert.equal(gesicht('Veltin Kremer'), 'veltin');
});

test('unbedecktes Haar ist auch von oben geschlossen', async () => {
  // Lene trägt nur ein Haarband. Aus Augenhöhe sieht der Spieler Kindern und Frauen auf den Scheitel.
  const anteil = await spiel.page.evaluate(() => jettenburg.scheitel(5));
  assert.ok(anteil > .97, 'Anteil geschlossen: ' + anteil);
});

test('unter dem Kopftuch liegt das Haar eng an, kein Knoten und kein Zopfkranz', async () => {
  const leute = await spiel.page.evaluate(() => jettenburg.passanten());
  const mitTuch = leute.filter(o => o.tuch);
  assert.ok(mitTuch.length > 8, 'Frauen mit Kopftuch: ' + mitTuch.length);
  assert.deepEqual(mitTuch.filter(o => o.frisur !== 'zurück'), []);
  assert.ok(leute.some(o => !o.tuch && o.frisur === 'krone') && leute.some(o => o.frisur === 'zoepfe'), 'unbedeckte Frisuren sind verschieden');
});

test('jede Haltung bringt die Hände ans Ziel, die Füße bleiben stehen', async () => {
  const liste = await spiel.page.evaluate(() => jettenburg.haltungen());
  assert.ok(liste.length >= 40, 'geprüfte Haltungen: ' + liste.length);
  for (const { name, art, hoehe, linksHoehe, seite, fuss, sprung, auge } of liste) {
    const wo = name + ', ' + art + ': ';
    assert.ok(fuss < .02, wo + 'Fuß rutscht ' + (fuss * 100).toFixed(1) + ' cm');
    assert.ok(sprung < .015, wo + 'Fuß springt ' + (sprung * 100).toFixed(1) + ' cm in einem Bild');
    if (art === 'strecken') assert.ok(hoehe > auge + .1 && linksHoehe > auge + .1, wo + 'Hände auf ' + hoehe.toFixed(2) + ' m');
    if (art === 'stirn' || art === 'ausschau') assert.ok(Math.abs(hoehe - auge) < .15, wo + 'Hand auf ' + hoehe.toFixed(2) + ' m');
    if (art === 'schuh') assert.ok(hoehe < .3, wo + 'Hand auf ' + hoehe.toFixed(2) + ' m');
    // Mit einem Sack auf der Schulter ist nur eine Hand frei, dann stemmt niemand die Hände in die Hüften.
    if (art === 'hueften' && name !== 'Hans Binder') assert.ok(seite > .15 && seite < .32 && Math.abs(hoehe - auge * .63) < .12, wo + 'Hand ' + seite.toFixed(2) + ' m neben der Mitte auf ' + hoehe.toFixed(2) + ' m');
  }
});

test('Leute tragen Lasten, warten und reden mit wechselnden Haltungen und gehen danach weiter', async () => {
  const { lasten, arten, bewegt } = await spiel.page.evaluate(() => {
    const vorher = jettenburg.passanten(), arten = new Set();
    for (let k = 0; k < 60; k++) { jettenburg.belebe(1); for (const o of jettenburg.passanten()) if (o.haltung) arten.add(o.haltung); }
    const nachher = jettenburg.passanten();
    return { lasten: vorher.map(o => o.last).filter(Boolean), arten: [...arten], bewegt: nachher.filter((o, i) => Math.hypot(o.x - vorher[i].x, o.z - vorher[i].z) > 1).length };
  });
  assert.equal(lasten.length, 8);
  assert.deepEqual([...new Set(lasten)].sort(), ['eimer', 'korb', 'sack']);
  assert.ok(arten.length >= 8, 'gesehene Haltungen: ' + arten);
  assert.ok(bewegt >= 15, bewegt + ' Leute sind weitergegangen');
});

test('wer einen Korb trägt, grüßt mit dem Kopf und lässt die Hände am Korb', async () => {
  const hand = name => spiel.page.evaluate(n => jettenburg.grussHand(n), name);
  const korb = await hand('Greta Haug'), frei = await hand('Jörg Karrer');
  assert.ok(Math.abs(korb.gruss - korb.ruhig) < .05, 'mit Korb: ' + JSON.stringify(korb));
  assert.ok(frei.gruss - frei.ruhig > .3, 'mit freier Hand: ' + JSON.stringify(frei));
});

test('beim Gehen schwingt jeder Rock als Glocke um beide Beine', async () => {
  const roecke = await spiel.page.evaluate(() => jettenburg.roecke());
  assert.ok(roecke.length >= 15, 'geprüfte Röcke: ' + roecke.length);
  for (const { name, vorn, hinten, einfarbig } of roecke) {
    // Hinge der Stoff halb an jedem Bein, bliebe die Mitte zwischen dem vorderen und dem hinteren Bein stehen.
    assert.ok(vorn > .12 && hinten > .12, name + ': vorn ' + (vorn * 100).toFixed(0) + ' cm, hinten ' + (hinten * 100).toFixed(0) + ' cm');
    assert.ok(!einfarbig, name + ': heller Rock unter heller Schürze');
  }
});

test('in der Ferne sind Hauptfiguren leicht und werfen keinen Schatten, von nahem ist alles wieder da', async () => {
  // Grobe Netze entstehen nach dem Startknopf nebenbei.
  await spiel.page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 120000 });
  const runden = await spiel.page.evaluate(() => {
    // Ein Umlauf des Tagwerks: In dieser Zeit trägt jede einmal ihr Päckchen und nimmt jeder sein Werkzeug.
    const aus = [];
    for (let k = 0; k < 12; k++) { jettenburg.rechne(8); aus.push([1, 23, 30, 1].map(d => jettenburg.figurenlast(d))); }
    return aus;
  });
  let schwer = 0;
  for (const [nah, mitte, fern, wieder] of runden) {
    assert.deepEqual(wieder, nah);
    fern.forEach(({ name, dreiecke, aufrufe, schatten, dinge }, i) => {
      schwer += Number(nah[i].dreiecke > 50000);
      // Vorher zeichnete jede in 30 m noch Gesicht, Augen, Haar und Rock einzeln, mit Kräuterbund zusammen bis 48.000 Dreiecke.
      assert.ok(dreiecke < 10500, name + ': ' + dreiecke + ' Dreiecke');
      assert.ok(schatten === 0 && mitte[i].schatten === 0, name + ': ' + schatten + ' und ' + mitte[i].schatten + ' Schatten');
      assert.equal(dinge, nah[i].dinge, name + ' trägt dasselbe');
    });
  }
  assert.ok(schwer > 0, 'jemand trug ein schweres Päckchen');
});

test('unter dem Mieder bleiben die Bündchen am Handgelenk, der Bund rückt nach innen', async () => {
  // Die Handgelenke hängen in der Ruhelage auf Höhe des Bundes. Einmal zog der Einzug sie mit, dann schwebten die Hände neben den Ärmeln.
  const { arm, bund } = await spiel.page.evaluate(async () => {
    const { trachtnetz, FERN } = await import('/src/gewand.js');
    let arm = 0, bund = 0;
    for (const teil of ['hemd', 'aermel']) {
      const [allein, unter] = [[teil], [teil, 'mieder']].map(teile => trachtnetz('frau', teile, FERN).attributes.position);
      for (let i = 0; i < allein.count; i++) {
        const weg = Math.hypot(...['getX', 'getY', 'getZ'].map(f => allein[f](i) - unter[f](i)));
        if (Math.abs(allein.getX(i)) > .2) arm = Math.max(arm, weg); else bund = Math.max(bund, weg);
      }
    }
    return { arm, bund };
  });
  assert.equal(arm, 0);
  assert.ok(bund > .01, 'Einzug ' + (bund * 1000).toFixed(0) + ' mm');
});

// Spalt zwischen Gürtel und Mieder in mm an der Oberkante des Gürtels, je Winkel um die Taille.
const guertelspalt = page => page.evaluate(async () => {
  const { trachtnetz, FEIN } = await import('/src/gewand.js');
  const netz = trachtnetz('frau', ['mieder', 'guertel'], FEIN), ort = netz.attributes.position, ecken = netz.index.array;
  const bis = trachtnetz('frau', ['mieder'], FEIN).attributes.position.count, FELDER = 24;
  // Schnitt eines Teils mit der waagerechten Ebene: innerster und äußerster Punkt je Winkelfeld.
  const schnitt = (hoehe, mieder) => {
    const felder = Array.from({ length: FELDER }, () => [9, 0]);
    for (let e = 0; e < ecken.length; e++) {
      const a = ecken[e], b = ecken[e % 3 === 2 ? e - 2 : e + 1], ya = ort.getY(a) - hoehe, yb = ort.getY(b) - hoehe;
      if ((a < bis) !== mieder || ya * yb >= 0) continue;
      const t = ya / (ya - yb), x = ort.getX(a) + t * (ort.getX(b) - ort.getX(a)), z = ort.getZ(a) + t * (ort.getZ(b) - ort.getZ(a)) - .02;
      const f = felder[Math.floor((Math.atan2(z, x) / Math.PI + 1) / 2 * FELDER) % FELDER], r = Math.hypot(x, z);
      f[0] = Math.min(f[0], r); f[1] = Math.max(f[1], r);
    }
    return felder;
  };
  const spalt = Array(FELDER).fill(null);
  for (let hoehe = .95; hoehe < 1.1; hoehe += .002) {
    const guertel = schnitt(hoehe, false), mieder = schnitt(hoehe, true);
    guertel.forEach(([innen], i) => { if (innen < 9 && mieder[i][1]) spalt[i] = Math.round((innen - mieder[i][1]) * 1000); });
  }
  return spalt;
});

test('der Gürtel liegt am Mieder an, in der sparsamen und in der vollen Fassung', async () => {
  const voll = await oeffneSpiel({ breite: 320, hoehe: 240, kerne: 8, ohneBild: true });
  try {
    await voll.betreten();
    for (const [fassung, page] of [['sparsam', spiel.page], ['voll', voll.page]]) {
      const spalt = await guertelspalt(page);
      assert.ok(spalt.filter(s => s !== null).length > 20, fassung + ': Gürtel nur an ' + spalt);
      assert.ok(Math.max(...spalt) < 15, fassung + ', Spalt in mm: ' + spalt);
    }
  } finally { await voll.schliessen(); }
});
