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
        o.still = !o.arbeit && d < .02 ? (v.still || 0) + .5 : 0;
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
      while (ok && dauer < 300 && laeufer().some(o => o.dienst)) { jettenburg.rechne(1); dauer++; }
      const vorher = fangen().runden;
      jettenburg.rechne(40);
      dauern.push(ok && dauer < 300 && fangen().runden > vorher ? 'gut' : [ok, dauer]);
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
