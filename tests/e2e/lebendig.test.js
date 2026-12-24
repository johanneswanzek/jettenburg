'use strict';
// Das Dorf lebt ohne Zutun: Tiere an ihren Höfen, kleine Ereignisse ziehen vorbei, nichts steckt fest oder taucht sichtbar auf.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');
const { ARBEITSPLAETZE } = require('../../src/tagesplan.js');

let spiel;
before(async () => {
  spiel = await oeffneOhneBild({ breite: 640, hoehe: 360 });
  await spiel.betreten();
});
after(async () => { await spiel?.schliessen(); });

test('vier Tierarten leben auf den Höfen, keines steht in einer Wand', async () => {
  const tiere = await spiel.page.evaluate(() => { jettenburg.rechne(20); return jettenburg.regie().tiere; });
  const zahl = art => tiere.filter(o => o.art === art).length;
  assert.ok(zahl('hund') >= 6 && zahl('katze') >= 8 && zahl('gans') >= 14 && zahl('schwein') >= 8, JSON.stringify(['hund', 'katze', 'gans', 'schwein'].map(zahl)));
  assert.equal(zahl('ochse'), 0, 'der Zugochse zeigt sich nur bei seinem Ereignis');
  assert.deepEqual(tiere.filter(o => o.fest && !o.unterwegs), []);
});

test('jede Arbeit findet im fertigen Dorf ihren Platz nah am gedachten Ort', async () => {
  const plaetze = await spiel.page.evaluate(() => jettenburg.regie().plaetze);
  const weit = ARBEITSPLAETZE.filter(p => { const q = plaetze.find(o => o.id === p.id); return !q || Math.hypot(q.x - p.x, q.z - p.z) > 13; });
  assert.deepEqual(weit, []);
});

test('die 40 Bewohner gehen ihrem Tagwerk nach, ohne festzustecken oder vor aller Augen zu springen', async () => {
  const { spruenge, fest, arbeiten, haenger, weg, zahl } = await spiel.page.evaluate(() => {
    const spruenge = [], arbeiten = new Set(), still = {}, start = jettenburg.regie().leute, weg = {};
    let vorher = start;
    for (let k = 0; k < 480; k++) {
      jettenburg.rechne(.5);
      const { leute } = jettenburg.regie();
      leute.forEach((o, i) => {
        const v = vorher[i], d = Math.hypot(o.x - v.x, o.z - v.z);
        if (d > 2.5 && (v.sichtbar || o.sichtbar)) spruenge.push([o.name, k]);
        if (o.arbeit) arbeiten.add(o.arbeit);
        o.still = !o.arbeit && !o.redet && d < .02 ? (v.still || 0) + .5 : 0;
        still[o.name] = Math.max(still[o.name] || 0, o.still);
        weg[o.name] = Math.max(weg[o.name] || 0, Math.hypot(o.x - start[i].x, o.z - start[i].z));
      });
      vorher = leute;
    }
    return { spruenge, fest: vorher.filter(o => o.fest), arbeiten: [...arbeiten], zahl: vorher.length, haenger: Object.entries(still).filter(e => e[1] > 40), weg: Object.values(weg).sort((a, b) => a - b)[20] };
  });
  assert.equal(zahl, 40);
  assert.deepEqual({ spruenge, fest, haenger }, { spruenge: [], fest: [], haenger: [] });
  assert.ok(arbeiten.length >= 10, 'gesehene Arbeiten: ' + arbeiten);
  assert.ok(weg > 40, 'mittlere Reichweite ' + weg + ' m');
});

// Wer steht länger als 40 s herum, ohne zu arbeiten oder zu reden, während der Spieler `sekunden` an diesem Ort ist?
const steher = (x, z, sekunden) => spiel.page.evaluate(([x, z, sekunden]) => {
  const still = new Map(), haenger = new Set();
  jettenburg.versetze({ x, z, yaw: 0, pitch: 0 });
  for (let k = 0; k < sekunden * 2; k++) {
    jettenburg.rechne(.5);
    for (const o of jettenburg.regie().leute) {
      const v = still.get(o.name), ruht = v && !o.arbeit && !o.redet && !o.dienst && Math.hypot(o.x - v.x, o.z - v.z) < .02;
      still.set(o.name, { x: o.x, z: o.z, n: ruht ? v.n + .5 : 0 });
      if (still.get(o.name).n > 40) haenger.add(o.name + ' ' + o.x.toFixed(1) + '/' + o.z.toFixed(1));
    }
  }
  return [...haenger];
}, [x, z, sekunden]);

test('Auch am Friedrichsplatz und am Holzplatz, wo Hindernisse eng am Weg stehen, bleibt niemand hängen', async () => {
  assert.deepEqual([...await steher(-24, 50, 1200), ...await steher(-79.7, -5, 600)], []);
});

test('Ochsenkarren, Kirchgang und Schwätzchen bringen Leute zusammen', async () => {
  const r = await spiel.page.evaluate(() => {
    const beginne = (id, x, z) => { jettenburg.versetze({ x, z, yaw: 0, pitch: 0 }); for (let n = 0; n < 90; n++) { jettenburg.rechne(1); if (jettenburg.ereignis(id)) return true; } return false; };
    const spuren = [], aus = {};
    aus.karren = beginne('ochsenkarren', -52, -3);
    for (let k = 0; k < 40; k++) { jettenburg.rechne(1); const { wagen, tiere } = jettenburg.regie(), ochse = tiere.find(o => o.art === 'ochse'); if (wagen) spuren.push(Math.hypot(wagen.x - ochse.x, wagen.z - ochse.z)); aus.weg = Math.max(aus.weg || 0, wagen?.weg || 0); }
    aus.abstand = [Math.min(...spuren), Math.max(...spuren)];
    for (const [id, x, z, platz] of [['kirchgang', -20, -5, 'kirche'], ['plausch', -24, 50, 'plausch']]) {
      aus[id] = beginne(id, x, z) ? 1 : 0;
      for (let k = 0; k < 110; k++) { jettenburg.rechne(1); aus[id] = Math.max(aus[id], jettenburg.regie().leute.filter(o => o.platz?.startsWith(platz) && o.arbeit).length); }
    }
    return aus;
  });
  assert.ok(r.karren && r.weg > 15, JSON.stringify(r));
  assert.ok(r.abstand[0] > 1.9 && r.abstand[1] < 2.2, 'Der Wagen hängt an seinem Ochsen: ' + r.abstand);
  assert.ok(r.kirchgang >= 3 && r.plausch >= 2, JSON.stringify(r));
});

test('Das Gespann ist für den Spieler fest, gibt ihn aber wieder frei, und erscheint nie in Sicht', async () => {
  const r = await spiel.page.evaluate(() => {
    const aus = { nah: {}, gesehen: [], fahrten: 0 };
    for (const [x, z] of [[-52, -3], [-20, -5], [30, 60], [-16, 50]]) {
      jettenburg.versetze({ x, z, yaw: 0, pitch: 0 });
      let ok = false;
      for (let n = 0; n < 400 && !ok; n++) { jettenburg.rechne(1); ok = !jettenburg.regie().wagen && jettenburg.ereignis('ochsenkarren'); }
      if (!ok) continue;
      aus.fahrten++;
      if (jettenburg.regie().wagen.sichtbar) aus.gesehen.push([x, z]);
      jettenburg.rechne(25);
      const { wagen, tiere } = jettenburg.regie(), ochse = tiere.find(o => o.art === 'ochse');
      for (const [name, o] of [['wagen', wagen], ['ochse', ochse]]) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        // Nicht dort beginnen, wo schon der andere Teil des Gespanns steht.
        if ([wagen, ochse].some(q => Math.hypot(o.x + 2.4 * a - q.x, o.z + 2.4 * b - q.z) < 1.4)) continue;
        jettenburg.versetze({ x: o.x + 2.4 * a, z: o.z + 2.4 * b, yaw: 0, pitch: 0 });
        for (let n = 0; n < 160; n++) { const p = jettenburg.schritt(-.03 * a, -.03 * b); aus.nah[name] = Math.min(aus.nah[name] ?? 9, Math.hypot(p.x - o.x, p.z - o.z)); }
      }
      // Mitten im Wagen: Jeder Schritt hinaus gelingt.
      jettenburg.versetze({ x: wagen.x, z: wagen.z, yaw: 0, pitch: 0 });
      let weit = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { jettenburg.versetze({ x: wagen.x, z: wagen.z, yaw: 0, pitch: 0 }); for (let n = 0; n < 60; n++) { const p = jettenburg.schritt(.03 * a, .03 * b); weit = Math.max(weit, Math.hypot(p.x - wagen.x, p.z - wagen.z)); } }
      aus.frei = Math.min(aus.frei ?? 9, weit);
    }
    return aus;
  });
  assert.ok(r.fahrten >= 2, JSON.stringify(r));
  assert.deepEqual(r.gesehen, []);
  assert.ok(r.nah.wagen > .95 && r.nah.ochse > .55 && r.frei > 1.2, JSON.stringify(r));
});

test('Jedes der acht Ereignisse beginnt auf Zuruf und gibt den Platz wieder frei', async () => {
  const r = await spiel.page.evaluate(() => {
    const offen = [];
    for (const id of jettenburg.regie().arten) {
      const vorher = jettenburg.regie().ereignisse[id] || 0;
      let ok = false;
      for (const [x, z] of [[-16, 50], [-20, -5], [30, 60]]) {
        jettenburg.versetze({ x, z, yaw: 0, pitch: 0 });
        for (let n = 0; n < 60 && !ok; n++) { jettenburg.rechne(1); ok = jettenburg.ereignis(id); }
        if (ok) break;
      }
      let dauer = 0;
      while (ok && jettenburg.regie().laeuft === id && dauer < 260) { jettenburg.rechne(1); dauer++; }
      if (!ok || dauer >= 260 || jettenburg.regie().ereignisse[id] <= vorher) offen.push([id, ok, dauer]);
    }
    return offen;
  });
  assert.deepEqual(r, []);
});

test('Nach jedem Wettlauf sind beide Kinder wieder daheim und spielen weiter', async () => {
  const dauern = await spiel.page.evaluate(() => {
    const dauern = [], fangen = () => jettenburg.kinder().find(o => o.spiel === 'Fangen'), laeufer = () => fangen().kinder;
    jettenburg.versetze({ x: -16, z: 50, yaw: 0, pitch: 0 });
    for (let n = 0; n < 5; n++) {
      let ok = false, dauer = 0;
      for (let k = 0; k < 300 && !ok; k++) { jettenburg.rechne(1); ok = !laeufer().some(o => o.dienst) && jettenburg.ereignis('wettlauf'); }
      while (ok && dauer < 235 && laeufer().some(o => o.dienst)) { jettenburg.rechne(1); dauer++; }
      const vorher = fangen().runden;
      jettenburg.rechne(40);
      dauern.push(ok && dauer < 235 && fangen().runden > vorher ? 'gut' : [ok, dauer]);
    }
    return dauern;
  });
  assert.deepEqual(dauern, Array(5).fill('gut'));
});

test('Ereignisse mit Tieren ziehen vorbei, und kein Tier taucht vor den Augen des Spielers auf', async () => {
  const { neue, spruenge } = await spiel.page.evaluate(() => {
    const spruenge = [], tierzuege = () => ['gaensezug', 'schwein', 'hundkatze'].reduce((s, id) => s + (jettenburg.regie().ereignisse[id] || 0), 0), zuvor = tierzuege();
    let vorher = jettenburg.regie().tiere;
    for (let k = 0; k < 1500; k++) {
      // Die Pausen aus den Tests davor sind noch nicht um, deshalb auf Zuruf.
      if (k % 500 === 0) jettenburg.ereignis(['gaensezug', 'schwein', 'hundkatze'][k / 500]);
      jettenburg.rechne(.2);
      const { tiere } = jettenburg.regie();
      tiere.forEach(o => {
        const v = vorher.find(q => q.nr === o.nr);
        if (!v || Math.hypot(o.x - v.x, o.z - v.z) < 2) return;
        // Ein Sprung ist erlaubt, wenn der Spieler weder den alten noch den neuen Ort sieht.
        if (v.sichtbar || o.sichtbar) spruenge.push([o.art, k]);
      });
      vorher = tiere;
    }
    return { neue: tierzuege() - zuvor, spruenge };
  });
  assert.deepEqual(spruenge, []);
  assert.ok(neue >= 1, neue + ' Züge mit Tieren');
});

test('Auch am Abend bleibt das Dorf in Bewegung', async () => {
  await spiel.page.evaluate(() => jettenburg.setzeLicht('abend'));
  try {
    assert.deepEqual(await steher(150, 54, 900), []);
    const taetig = await spiel.page.evaluate(() => jettenburg.regie().leute.filter(o => o.arbeit || o.geht || o.redet).length);
    assert.ok(taetig >= 30, taetig + ' von 40 gehen, reden oder arbeiten nach einer Viertelstunde');
  } finally { await spiel.page.evaluate(() => jettenburg.setzeLicht('nachmittag')); }
});

test('Nachts gehen alle heim, am Morgen kommen sie wieder, und niemand verschwindet oder erscheint vor den Augen des Spielers', async () => {
  const { licht, spruenge, vorn, nachts, ereignisse, morgens } = await spiel.page.evaluate(() => {
    const spruenge = [];
    let vorher = jettenburg.regie().leute;
    const lauf = sekunden => {
      for (let k = 0; k < sekunden * 2; k++) {
        jettenburg.rechne(.5);
        const { leute } = jettenburg.regie();
        leute.forEach((o, i) => { const v = vorher[i]; if (Math.hypot(o.x - v.x, o.z - v.z) > 2.5 && (v.sichtbar || o.sichtbar)) spruenge.push([o.name, k]); });
        vorher = leute;
      }
      return vorher.filter(o => Math.abs(o.x) < 1000).length;
    };
    const vorn = lauf(20);
    jettenburg.stelleUhr(23);
    const licht = jettenburg.licht().name;
    lauf(120);
    const zahl = () => Object.values(jettenburg.regie().ereignisse).reduce((s, n) => s + n, 0), davor = zahl(), nachts = lauf(60), ereignisse = zahl() - davor;
    jettenburg.stelleUhr(8);
    return { licht, spruenge, vorn, nachts, ereignisse, morgens: lauf(60) };
  });
  assert.equal(licht, 'nacht');
  assert.equal(vorn, 40);
  assert.ok(nachts <= 4, 'nachts noch draußen: ' + nachts);
  assert.equal(ereignisse, 0, 'nachts beginnt kein Ereignis');
  assert.ok(morgens >= 36, 'morgens wieder draußen: ' + morgens);
  assert.deepEqual(spruenge, []);
});
