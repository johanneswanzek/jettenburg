'use strict';
// Hühner: Sie bleiben an ihrem Hof, weichen dem Spieler flatternd aus und halten ihn nie auf.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

let spiel;
before(async () => {
  spiel = await oeffneSpiel({ breite: 640, hoehe: 360 });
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
