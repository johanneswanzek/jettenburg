'use strict';
// Die Daten der Questreihen: Sprechtexte, Aufnahmen, Verweise und dass jeder Auftrag auf jedem Weg endet.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { GAESTE, REDE, REIHEN, NEBEN, GEPLAUDER } = require('../../src/reihen.js');
const { AUFTRAEGE } = require('../../src/auftragsdaten.js');
const { neuerLauf, angebote, laufende, zieleVon, erledige, redeVon, aufgabeVon, antwortenVon } = require('../../src/reihenlauf.js');
const { leereTasche, hat, wendeStufeAn } = require('../../src/gegenstaende.js');

const audio = path.resolve(__dirname, '../../assets/audio');
const personen = 6 + GAESTE.length;
const ziele = Object.entries(NEBEN).flatMap(([id, { stufen }]) => Object.entries(stufen).flatMap(([stufe, { ziele }]) => ziele.map((ziel, k) => ({ ort: id + '/' + stufe + '/' + k, id, stufe, ziel }))));
const zeilen = rede => (rede || []).map(r => r.zeile || r);
const folgen = ziele.flatMap(({ ort, ziel }) => [ziel, ...(ziel.wahl || [])].map(f => ({ ort, ...f })));

test('jede Zeile hat eine Person, höchstens 88 Zeichen und eine Aufnahme mit passender Dauer', () => {
  for (const [name, [person, text, dauer]] of Object.entries(REDE)) {
    assert.ok(person >= 0 && person < personen, name);
    assert.ok(text.length > 10 && text.length <= 88, name + ' hat ' + text.length + ' Zeichen');
    // Die Aufnahmen haben feste 96 kbit/s, die Größe ergibt also die Dauer.
    const datei = path.join(audio, 'r-' + name + '.mp3');
    assert.ok(fs.existsSync(datei), datei + ' fehlt');
    assert.ok(Math.abs(fs.statSync(datei).size / 12000 - dauer) < .25, name + ' dauert nicht ' + dauer + ' s');
  }
  const verwaist = fs.readdirSync(audio).filter(n => n.startsWith('r-') && !REDE[n.slice(2, -4)]);
  assert.deepEqual(verwaist, [], 'Aufnahme ohne Zeile');
});

test('jede Zeile wird gesprochen und von der richtigen Person', () => {
  const benutzt = new Set();
  const pruefe = (ort, person, rede) => { for (const z of zeilen(rede)) { assert.ok(REDE[z], ort + ': ' + z + ' fehlt'); assert.equal(REDE[z][0], person, ort + ': ' + z); benutzt.add(z); } };
  for (const { ort, ziel } of ziele) { pruefe(ort, ziel.person, ziel.rede); for (const w of ziel.wahl || []) pruefe(ort, ziel.person, w.rede); }
  for (const { person, zeilen: z } of GEPLAUDER) pruefe('Geplauder', person, z);
  assert.deepEqual(Object.keys(REDE).filter(z => !benutzt.has(z)), []);
});

test('Stufen, Bedingungen und Schalter verweisen nur auf Vorhandenes', () => {
  assert.deepEqual(REIHEN.flatMap(r => r.auftraege).sort(), Object.keys(NEBEN).sort());
  const gesetzt = new Set(folgen.flatMap(f => f.setzt || []));
  const bedingungen = [...Object.values(NEBEN), ...ziele.map(z => z.ziel), ...ziele.flatMap(z => z.ziel.rede || []), ...GEPLAUDER].map(o => o.wenn).filter(Boolean);
  for (const { fertig = [], schalter = [], ohne = [] } of bedingungen) {
    for (const id of fertig) assert.ok(NEBEN[id], id);
    for (const s of [...schalter, ...ohne]) assert.ok(gesetzt.has(s), 'Schalter ' + s + ' setzt niemand');
  }
  for (const { id, ort, stufe, ziel } of ziele) {
    assert.ok(ziel.person !== undefined ? ziel.rede.length : ziel.aktion && Number.isFinite(ziel.x) && Number.isFinite(ziel.z), ort);
    if (stufe === 'angebot') assert.notEqual(ziel.person, undefined, id + ' beginnt mit einem Gespräch');
  }
  for (const [id, { titel, lohn, stufen }] of Object.entries(NEBEN)) {
    assert.ok(titel && lohn && stufen.angebot, id);
    for (const { aufgabe, nach, ziele } of Object.values(stufen)) {
      assert.ok(aufgabe.length <= 52, aufgabe);
      for (const n of [nach, ...ziele.flatMap(z => [z.nach, ...(z.wahl || []).map(w => w.nach)])]) assert.ok(n === undefined || n === 'fertig' || stufen[n], id + ': ' + n);
    }
  }
});

test('Questdichte: 16 Aufträge, davon 12 in den Reihen von acht Auftraggebern, drei laufen zugleich', () => {
  const reihen = Object.values(NEBEN), geber = new Set(reihen.map(n => n.stufen.angebot.ziele[0].person));
  assert.ok(AUFTRAEGE.length + reihen.length >= 16);
  assert.ok(reihen.length >= 12);
  assert.ok(geber.size >= 8, [...geber].join());
  // Nach der Wasserprobe nimmt der Spieler an, was gleichzeitig zu haben ist.
  let stand = anfang();
  for (const id of ['reifen', 'sack', 'probe']) stand.lauf.auftraege[id] = { weg: ['angebot', 'fertig'], erledigt: [] };
  for (const id of ['riemen', 'gansbild', 'gansmaul']) {
    assert.ok(angebote(stand.lauf).includes(id), id);
    const [k] = schritte(stand.lauf, [id]);
    stand = schritt(stand, ...k);
  }
  assert.deepEqual(laufende(stand.lauf).sort(), ['gansbild', 'gansmaul', 'riemen']);
});

// Geht alle Entscheidungen durch: Reihenfolge der Ziele, Antworten und die Aufträge selbst.
// Ein Stand ist ein Lauf samt Tasche. Tut einen Schritt auf einer Kopie und prüft dabei, dass niemand schweigt oder abgibt, was er nicht hat.
function schritt({ lauf, tasche }, id, { k, ziel }, antwort) {
  if (ziel.person !== undefined) assert.ok(redeVon(lauf, ziel.rede).length, id + ' schweigt');
  for (const [ding, n] of Object.entries({ ...ziel.nimmt, ...ziel.wahl?.[antwort]?.nimmt })) assert.ok(hat(tasche, ding, n), id + ' nimmt ' + ding);
  const neu = structuredClone({ lauf, tasche });
  wendeStufeAn(neu.tasche, erledige(neu.lauf, id, k, antwort));
  return neu;
}
function schritte(lauf, ids) {
  return ids.flatMap(id => {
    const da = zieleVon(lauf, id);
    assert.ok(da.length, id + ' steckt fest: ' + JSON.stringify(lauf));
    assert.ok(aufgabeVon(lauf, id, lauf.auftraege[id]?.weg.at(-1) || 'angebot'));
    return da.flatMap(z => (antwortenVon(lauf, z.ziel)?.map(w => w.nr) ?? [null]).map(antwort => [id, z, antwort]));
  });
}
const anfang = () => ({ lauf: neuerLauf(), tasche: leereTasche() });
const offene = lauf => [...laufende(lauf), ...angebote(lauf)];

test('jeder Weg durch eine Reihe führt zum Ende, mit jedem Ausgang der Reihen davor und, wo möglich, ohne sie', () => {
  let anfaenge = [anfang()];
  for (const { id: reihe, auftraege } of REIHEN) {
    // Nur was die Reihe setzt, abfragt oder abnimmt, kann ihren Lauf ändern. Alles andere würde die Wege bloß vervielfachen.
    const text = JSON.stringify(auftraege.map(id => NEBEN[id])), zaehlt = name => text.includes('"' + name + '"');
    const lage = ({ lauf, tasche }) => [lauf.schalter.filter(zaehlt).sort(), Object.entries(tasche.dinge).filter(([ding]) => zaehlt(ding)).sort()];
    const gesehen = new Set(), offen = [...new Map(anfaenge.filter(({ lauf }) => offene(lauf).some(id => auftraege.includes(id))).map(l => [JSON.stringify(lage(l)), l])).values()], enden = new Map();
    assert.ok(offen.length, reihe + ' beginnt nie');
    while (offen.length) {
      const stand = offen.pop(), { lauf } = stand, ids = offene(lauf).filter(id => auftraege.includes(id));
      if (!ids.length) { assert.ok(auftraege.every(id => lauf.auftraege[id]?.weg.at(-1) === 'fertig'), reihe + ' endet nicht'); enden.set(lauf.schalter.slice().sort().join(), stand); continue; }
      for (const s of schritte(lauf, ids)) {
        const neu = schritt(stand, ...s);
        const schluessel = JSON.stringify([auftraege.map(i => [neu.lauf.auftraege[i]?.weg.at(-1), neu.lauf.auftraege[i]?.erledigt.slice().sort()]), lage(neu)]);
        if (!gesehen.has(schluessel)) { gesehen.add(schluessel); offen.push(neu); }
      }
    }
    if (reihe === 'pfund') for (const s of ['veltin-still', 'veltin-laut']) assert.ok([...enden.keys()].some(e => e.includes(s)), s + ' ist erreichbar');
    // Verschiedene Ausgänge der eigenen Reihe genügen als Anfang der nächsten, dazu ein Spiel ohne diese Reihe.
    anfaenge = [anfang(), ...enden.values()];
  }
});

test('alle Reihen gleichzeitig, bunt gemischt: Kein Weg endet in einer Sackgasse', () => {
  let saat = 1520;
  const wuerfel = n => (saat = saat * 48271 % 2147483647) % n;
  for (let n = 0; n < 1500; n++) {
    let stand = anfang();
    for (let ids; (ids = offene(stand.lauf)).length;) { const wahl = schritte(stand.lauf, ids); stand = schritt(stand, ...wahl[wuerfel(wahl.length)]); }
    const { lauf } = stand;
    assert.deepEqual(Object.keys(NEBEN).filter(id => lauf.auftraege[id]?.weg.at(-1) !== 'fertig'), []);
    assert.equal(lauf.verfolgt, null);
  }
});
