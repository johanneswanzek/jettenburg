'use strict';
// Hühner: Sie bleiben an ihrem Hof, weichen dem Spieler flatternd aus und halten ihn nie auf.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => {
  spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 });
  await spiel.betreten();
});
after(async () => { await spiel?.schliessen(); });

const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('sieben Hühner bleiben an zwei bis drei Höfen', async () => {
  const { vorher, nachher, weiteste } = await spiel.page.evaluate(() => {
    const vorher = jettenburg.huehner();
    jettenburg.belebe(20);
    const nachher = jettenburg.huehner();
    // Über fünf Minuten liefe ein Huhn ohne Bindung an seinen Hof weit fort.
    let weiteste = 0;
    for (let k = 0; k < 60; k++) {
      jettenburg.belebe(5);
      for (const o of jettenburg.huehner()) weiteste = Math.max(weiteste, Math.hypot(o.x - o.hof.x, o.z - o.hof.z));
    }
    return { vorher, nachher, weiteste };
  });
  assert.equal(nachher.length, 7);
  const hoefe = new Set(nachher.map(o => o.hof.x + ' ' + o.hof.z)).size;
  assert.ok(hoefe >= 2 && hoefe <= 3, hoefe + ' Höfe');
  for (const o of nachher) assert.ok(abstand(o, o.hof) <= 8, 'Huhn ' + abstand(o, o.hof).toFixed(2) + ' m vom Hof entfernt');
  assert.ok(weiteste <= 6.01, 'in fünf Minuten bis zu ' + weiteste.toFixed(2) + ' m vom Hof entfernt');
  assert.ok(nachher.filter((o, i) => abstand(o, vorher[i]) > .1).length >= 3, 'die Hühner laufen umher');
});

test('jedes Huhn flieht flatternd vor dem Spieler und kehrt danach zurück', async () => {
  // Alles im selben Aufruf: Dazwischen läuft kein Bild des Spiels.
  const fluchten = await spiel.page.evaluate(() => jettenburg.huehner().map((_, i) => {
    const huhn = jettenburg.huehner()[i], weit = Math.hypot(huhn.x - huhn.hof.x, huhn.z - huhn.hof.z) || 1;
    // Der Spieler kommt von der Seite des Hofs.
    const spieler = { x: huhn.x + (huhn.hof.x - huhn.x) / weit, z: huhn.z + (huhn.hof.z - huhn.z) / weit };
    jettenburg.versetze(spieler);
    jettenburg.belebe(.5);
    const flattert = jettenburg.huehner()[i].flattert;
    jettenburg.belebe(1.5);
    const danach = jettenburg.huehner()[i];
    jettenburg.versetze({ x: huhn.hof.x, z: huhn.hof.z - 40 });
    jettenburg.belebe(40);
    return { spieler, flattert, danach, spaeter: jettenburg.huehner()[i] };
  }));
  for (const { spieler, flattert, danach, spaeter } of fluchten) {
    assert.ok(flattert, 'das Huhn flattert');
    assert.ok(abstand(danach, spieler) > 2.2, 'nur ' + abstand(danach, spieler).toFixed(2) + ' m Abstand');
    assert.ok(abstand(danach, danach.hof) <= 8, 'die Flucht führt nicht vom Hof weg');
    assert.ok(!spaeter.flattert);
    assert.ok(abstand(spaeter, spaeter.hof) <= 6.01, 'zurück im Umkreis');
  }
});

test('ein aufgeschrecktes Huhn gackert, eine Schar gackert nicht durcheinander', async () => {
  // Zählt gestartete Aufnahmen. Netzanfragen taugen nicht dafür, die Dateien sind nach dem ersten Mal geladen.
  const { schreck, ruhe } = await spiel.page.evaluate(async () => {
    const start = AudioBufferSourceNode.prototype.start, gespielt = [], marke = b => b.length + ' ' + b.getChannelData(0)[b.length >> 2];
    AudioBufferSourceNode.prototype.start = function (...a) { gespielt.push(this.buffer); return start.apply(this, a); };
    try {
      jettenburg.klang('Huhn', { fassung: 0 });
      while (!gespielt.length) await new Promise(f => setTimeout(f, 20));
      const mal = new OfflineAudioContext(1, 1, gespielt[0].sampleRate);
      const huhn = await Promise.all([0, 1, 2, 3].map(async i => marke(await mal.decodeAudioData(await (await fetch('assets/audio/K_Huhn' + i + '.mp3')).arrayBuffer()))));
      const zaehle = nummern => gespielt.filter(b => nummern.some(n => huhn[n] === marke(b))).length;
      const { hof } = jettenburg.huehner()[0];
      // Zwei Minuten neben dem Hof, niemand schreckt die Hühner auf.
      jettenburg.versetze({ x: hof.x, z: hof.z + 9 });
      jettenburg.belebe(10);
      await new Promise(f => setTimeout(f, 1000));
      gespielt.length = 0;
      jettenburg.belebe(120);
      await new Promise(f => setTimeout(f, 1000));
      const ruhe = zaehle([0, 1]);
      gespielt.length = 0;
      const h = jettenburg.huehner()[0];
      jettenburg.versetze({ x: h.x + .5, z: h.z });
      jettenburg.belebe(.5);
      await new Promise(f => setTimeout(f, 1000));
      return { ruhe, schreck: zaehle([2, 3]) };
    } finally { AudioBufferSourceNode.prototype.start = start; }
  });
  assert.equal(schreck, 1, 'ein Schreck je Schar');
  // Eine Schar ruft alle 8 bis 22 Sekunden, höchstens zwei Scharen sind in Hörweite.
  assert.ok(ruhe >= 3 && ruhe <= 32, ruhe + ' Rufe in zwei Minuten');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('an einer Hauswand entkommt ein Huhn, statt hin und her zu zittern', async () => {
  // Plätze an Hauswänden, an denen die Flucht früher hängen blieb. Das Huhn steht dort, der Spieler einen Meter daneben auf der Seite des Hofs.
  const faelle = await spiel.page.evaluate(() => [[-43.24, .16], [-42.97, .33], [-12.67, -6.52], [-12.73, -6.64], [-12.76, -7.12]].map(([x, z]) => {
    // Das Huhn des nächsten Hofs. Wo genau ein Hof liegt, hängt von Browser und Fassung ab.
    const alle = jettenburg.huehner(), fern = o => Math.hypot(o.hof.x - x, o.hof.z - z);
    const i = alle.reduce((b, o, k) => fern(o) < fern(alle[b]) ? k : b, 0), { hof } = alle[i];
    // Die übrigen warten an ihrer Hofmitte und stehen nicht im Weg.
    alle.forEach((o, k) => jettenburg.setzeHuhn(k, o.hof.x, o.hof.z));
    jettenburg.setzeHuhn(i, x, z);
    const weit = Math.hypot(hof.x - x, hof.z - z), spieler = { x: x + (hof.x - x) / weit, z: z + (hof.z - z) / weit };
    jettenburg.versetze(spieler);
    let kehrt = 0, u = 0, v = 0, vorher = { x, z };
    for (let k = 0; k < 40; k++) {
      jettenburg.belebe(.05);
      const o = jettenburg.huehner()[i], du = o.x - vorher.x, dv = o.z - vorher.z;
      if (du || dv) { if (du * u + dv * v < 0) kehrt++; u = du; v = dv; }
      vorher = o;
    }
    return { x, z, kehrt, abstand: Math.hypot(vorher.x - spieler.x, vorher.z - spieler.z) };
  }));
  for (const { x, z, kehrt, abstand: weit } of faelle) {
    assert.ok(weit > 2.2, 'bei ' + x + ' ' + z + ' nur ' + weit.toFixed(2) + ' m Abstand');
    assert.ok(kehrt <= 1, 'bei ' + x + ' ' + z + ' kehrt das Huhn ' + kehrt + '-mal um');
  }
});

test('eine Artgenossin versperrt einem fliehenden Huhn nicht den Weg', async () => {
  // Plätze aus einer Stichprobe, an denen ein zweites Huhn die Flucht aufhielt: Huhn, Spieler, zweites Huhn.
  const faelle = await spiel.page.evaluate(() => [
    [1, [-15.49, -4.82], [-16.38, -5.28], [-15.59, -5.05]],
    [1, [-15.59, -4.52], [-16.44, -5.06], [-15.26, -4.9]],
    [0, [-13.01, -5.79], [-14, -5.9], [-13.45, -6.63]],
    [5, [-13.23, -6.9], [-14.22, -6.8], [-13.66, -7.61]],
    [5, [-16.88, -3.74], [-17.41, -4.59], [-16.68, -4.39]],
  ].map(([i, [x, z], [a, b], [u, v]]) => {
    const andere = i ? 0 : 1;
    // Die übrigen warten an ihrer Hofmitte und stehen nicht im Weg.
    jettenburg.huehner().forEach((o, k) => jettenburg.setzeHuhn(k, o.hof.x, o.hof.z));
    jettenburg.setzeHuhn(i, x, z);
    jettenburg.setzeHuhn(andere, u, v);
    jettenburg.versetze({ x: a, z: b });
    jettenburg.belebe(2);
    const o = jettenburg.huehner()[i];
    return { x, z, abstand: Math.hypot(o.x - a, o.z - b) };
  }));
  const gefangen = faelle.filter(o => o.abstand <= 2.2).map(o => o.x + ' ' + o.z + ': ' + o.abstand.toFixed(2) + ' m');
  assert.deepEqual(gefangen, []);
});

test('kein Huhn hält den Spieler auf', async () => {
  // Der Boden um die Hofmitte ist frei. Der Spieler geht durch ein Huhn hindurch auf sie zu.
  // Kreuzt ein Mensch gerade das Huhn, sperrt er zu Recht. Deshalb zählt der Anteil.
  const { start, frei } = await spiel.page.evaluate(() => {
    let stellen = 0, offen = 0;
    for (let k = 0; k < 200; k++) {
      for (const o of jettenburg.huehner()) { stellen++; if (!o.imWeg) offen++; }
      jettenburg.belebe(.25);
    }
    const frei = offen / stellen;
    for (let k = 0; k < 2400; k++) {
      const alle = jettenburg.huehner();
      const o = alle.find(o => { const d = Math.hypot(o.x - o.hof.x, o.z - o.hof.z); return d > .2 && d < 1.1; });
      if (o) {
        const d = Math.hypot(o.hof.x - o.x, o.hof.z - o.z), u = (o.hof.x - o.x) / d, v = (o.hof.z - o.z) / d;
        const start = { x: o.x - u, z: o.z - v, yaw: Math.atan2(u, -v), pitch: 0 };
        jettenburg.versetze(start);
        return { start, frei };
      }
      jettenburg.belebe(.25);
    }
    return { start: null, frei };
  });
  assert.ok(start, 'ein Huhn kommt an der Hofmitte vorbei');
  assert.ok(frei > .9, 'an der Stelle eines Huhns ist der Weg frei, nicht nur zu ' + frei);
  await spiel.page.keyboard.down('KeyW');
  try {
    await spiel.page.waitForFunction(s => {
      const z = jettenburg.zustand();
      return Math.hypot(z.x - s.x, z.z - s.z) > 1.5;
    }, start);
  } finally { await spiel.page.keyboard.up('KeyW'); }
  assert.deepEqual(spiel.protokoll.fehler, []);
});
