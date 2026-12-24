'use strict';
// Speicherform des Spielstands: packen, lesen, prüfen, migrieren. Dasselbe Modul läuft im Browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const { STAND_SCHLUESSEL, STAND_UMZUEGE, packeStand, migriereStand, leseStand } = require('../../src/spielstand.js');

// So beschreibt src/spiel.js die Welt: zehn Stufen, Stationen in den Stufen 4, 8 und 9.
const welt = { finale: 10, stationen: { 4: 3, 8: 1, 9: 3 }, grenzen: [-224, 228, -184, 347], wahl: { stueck: ['Haerten', 'Laute'], quality: ['auto', 'high', 'low'], licht: ['geschichte', 'morgen', 'nachmittag', 'abend', 'nacht'], wetter: ['wechselhaft', 'klar', 'regen', 'nebel'], bewegung: ['an', 'aus'], vibration: ['an', 'aus'] } };
const einstellungen = { silent: true, music: 12, voice: 90, ambient: 0, umsehen: 72, stueck: 'Laute', quality: 'low', licht: 'abend', bewegung: 'aus', vibration: 'an' };
const spieler = { x: -118.2, z: 95.75, yaw: 2.5, pitch: -.25 };
const satz = (aenderung = {}) => JSON.stringify({ v: 1, progress: { stage: 4, done: [true, false, false], player: spieler }, settings: einstellungen, ...aenderung });
const leer = { fortschritt: null, einstellungen: {}, fremd: false };

test('der Schlüssel ist versioniert und die Formatversion folgt den Umzügen', () => {
  assert.equal(STAND_SCHLUESSEL, 'jettenburg.v1');
  assert.equal(JSON.parse(packeStand({ fortschritt: null, einstellungen: {} })).v, STAND_UMZUEGE.length + 1);
});

test('gepackt und gelesen ergibt denselben Stand', () => {
  const text = packeStand({ fortschritt: { stage: 4, done: [true, false, false], player: spieler }, einstellungen });
  assert.deepEqual(leseStand(text, welt), { fortschritt: { stage: 4, done: [true, false, false], player: spieler }, einstellungen, fremd: false });
});

test('Ort und Blick werden gerundet, damit Stillstand keinen neuen Eintrag erzeugt', () => {
  const stand = spielerin => packeStand({ fortschritt: { stage: 0, done: [], player: spielerin }, einstellungen: {} });
  assert.equal(stand({ x: 1.234567, z: -2.000001, yaw: .12345, pitch: 0 }), stand({ x: 1.2349, z: -2.0049, yaw: .1231, pitch: .0004 }));
  assert.deepEqual(JSON.parse(stand({ x: 1.234567, z: -2.000001, yaw: .12345, pitch: 0 })).progress.player, { x: 1.23, z: -2, yaw: .123, pitch: 0 });
});

test('ohne Fortschritt bleiben nur die Einstellungen', () => {
  const text = packeStand({ fortschritt: null, einstellungen });
  assert.equal('progress' in JSON.parse(text), false);
  assert.deepEqual(leseStand(text, welt), { fortschritt: null, einstellungen, fremd: false });
});

test('fehlender oder beschädigter Eintrag führt zum Neustart und wirft nie', () => {
  for (const text of [null, undefined, 42, '', 'kein JSON', '{"v":1,', 'null', '[]', '"text"', '7', '{}', '{"v":"1"}', '{"v":1.5}'])
    assert.deepEqual(leseStand(text, welt), leer, 'Eintrag: ' + String(text));
});

test('unbekannte Version führt zum Neustart', () => {
  for (const v of [0, -1]) assert.deepEqual(leseStand(satz({ v }), welt), leer, 'Version ' + v);
  for (const v of [2, 99]) assert.deepEqual(leseStand(satz({ v }), welt), { ...leer, fremd: true }, 'Version ' + v);
});

test('ein Eintrag einer neueren Fassung wird als fremd erkannt und nicht gedeutet', () => {
  const neuer = JSON.stringify({ v: 2, settings: { silent: true, music: 12 }, progress: { stage: 7, done: [], player: spieler }, truhe: ['Leinen'] });
  assert.deepEqual(leseStand(neuer, welt), { fortschritt: null, einstellungen: {}, fremd: true }, 'weder Fortschritt noch Einstellungen werden übernommen');
  // Fremd ist nur, was sicher von einer neueren Fassung stammt.
  const nichtFremd = { 'kein Eintrag': null, beschädigt: neuer.slice(0, -4), 'kein Objekt': '[2]', 'nur eine Zahl': '2', 'ohne v': '{"settings":{}}', 'v als Text': '{"v":"2"}', 'v krumm': '{"v":2.5}', 'v null': '{"v":null}', 'heutige Fassung': satz({}) };
  for (const [fall, text] of Object.entries(nichtFremd)) assert.equal(leseStand(text, welt).fremd, false, fall);
  // Mit dem passenden Umzug ist dieselbe Fassung bekannt.
  assert.equal(leseStand('{"v":2}', welt, [s => s]).fremd, false);
  assert.equal(leseStand('{"v":3}', welt, [s => s]).fremd, true);
});

test('unbrauchbare Stufe verwirft den Fortschritt, gültige Einstellungen bleiben', () => {
  for (const stage of [-1, 11, 2.5, '3', null, NaN])
    assert.deepEqual(leseStand(satz({ progress: { stage, done: [], player: spieler } }), welt), { fortschritt: null, einstellungen, fremd: false }, 'Stufe ' + stage);
  for (const progress of [null, 'x', [], 7])
    assert.deepEqual(leseStand(satz({ progress }), welt), { fortschritt: null, einstellungen, fremd: false });
});

test('die letzte Stufe und der Abschluss sind gültig', () => {
  assert.equal(leseStand(satz({ progress: { stage: 10, done: [], player: spieler } }), welt).fortschritt.stage, 10);
  assert.deepEqual(leseStand(satz({ progress: { stage: 9, done: [true, true, false], player: spieler } }), welt).fortschritt.done, [true, true, false]);
});

test('Stationen, die nicht zur Stufe passen, gelten als unerledigt', () => {
  const stationen = (stage, done) => leseStand(satz({ progress: { stage, done, player: spieler } }), welt).fortschritt.done;
  assert.deepEqual(stationen(4, [true, false]), [false, false, false], 'zu kurz');
  assert.deepEqual(stationen(4, [true, 1, false]), [false, false, false], 'kein Wahrheitswert');
  assert.deepEqual(stationen(4, 'ja'), [false, false, false], 'keine Liste');
  assert.deepEqual(stationen(4, [true, true, true]), [false, false, false], 'alles erledigt wäre schon die nächste Stufe');
  assert.deepEqual(stationen(8, undefined), [false]);
  assert.deepEqual(stationen(3, [true, true]), [], 'Stufe ohne Stationen');
});

test('ein Ort außerhalb der Welt oder mit kaputten Zahlen fällt auf den Anfang zurück, die Stufe bleibt', () => {
  const ort = player => leseStand(satz({ progress: { stage: 6, done: [], player } }), welt).fortschritt;
  for (const player of [{ ...spieler, x: 229 }, { ...spieler, x: -225 }, { ...spieler, z: 348 }, { ...spieler, z: -185 }, { ...spieler, yaw: null }, { ...spieler, yaw: '1' }, { ...spieler, pitch: 3 }, { x: 1, z: 2 }, null, 'hier', [1, 2, 3, 4]])
    assert.deepEqual(ort(player), { stage: 6, done: [], player: null }, JSON.stringify(player));
  // JSON kennt weder NaN noch Infinity. Ein von Hand gesetztes 1e999 wird beim Lesen zu Infinity.
  const text = satz().replace('"x":-118.2', '"x":1e999');
  assert.equal(leseStand(text, welt).fortschritt.player, null);
  assert.deepEqual(ort({ ...spieler, x: 228, z: -184 }).player, { ...spieler, x: 228, z: -184 }, 'der Rand selbst ist erlaubt, dorthin rundet das Packen');
});

test('ungültige Einstellungen fallen einzeln weg', () => {
  const gelesen = leseStand(satz({ settings: { silent: 'ja', music: 101, voice: 55.4, ambient: -1, stueck: 'Orgel', quality: 'high', fremd: 1 } }), welt);
  assert.deepEqual(gelesen.einstellungen, { voice: 55, quality: 'high' });
  assert.equal(gelesen.fortschritt.stage, 4, 'der Fortschritt hängt nicht an den Einstellungen');
  for (const settings of [null, 'x', [], undefined]) assert.deepEqual(leseStand(satz({ settings }), welt).einstellungen, {});
});

test('ein älteres Format wird Schritt für Schritt angehoben', () => {
  // Gedachtes Altformat: Version 1 führte die Stufe als `stufe`, Version 2 den Ort als Liste. Version 3 ist die heutige Form.
  const umzuege = [
    alt => ({ v: 2, settings: alt.settings, progress: { stage: alt.stufe, done: alt.done, player: alt.ort } }),
    alt => ({ ...alt, v: 3, progress: { ...alt.progress, player: { x: alt.progress.player[0], z: alt.progress.player[1], yaw: 0, pitch: 0 } } })
  ];
  const v1 = JSON.stringify({ v: 1, stufe: 4, done: [false, true, false], ort: [5, 6], settings: { silent: true } });
  const erwartet = { fortschritt: { stage: 4, done: [false, true, false], player: { x: 5, z: 6, yaw: 0, pitch: 0 } }, einstellungen: { silent: true }, fremd: false };
  assert.deepEqual(leseStand(v1, welt, umzuege), erwartet);
  const v2 = JSON.stringify(umzuege[0](JSON.parse(v1)));
  assert.deepEqual(leseStand(v2, welt, umzuege), erwartet, 'Version 2 braucht nur den zweiten Schritt');
  assert.deepEqual(leseStand(JSON.stringify({ v: 4 }), welt, umzuege), { ...leer, fremd: true }, 'neuer als bekannt');
  assert.equal(migriereStand({ v: 3, progress: 1 }, umzuege).progress, 1, 'der aktuelle Stand bleibt unverändert');
});

test('ein Umzug, der scheitert, führt zum Neustart statt zu einem Fehler', () => {
  const wirft = [() => { throw new Error('kaputt'); }], liefertNichts = [() => null];
  assert.deepEqual(leseStand('{"v":1}', welt, wirft), leer);
  assert.deepEqual(leseStand('{"v":1}', welt, liefertNichts), leer);
});

test('Lichtstimmung: fehlend oder unbekannt fällt weg, der Fortschritt bleibt', () => {
  const { licht, ...ohne } = einstellungen;
  for (const settings of [ohne, { ...ohne, licht: 'mond' }]) {
    const gelesen = leseStand(satz({ settings }), welt);
    assert.deepEqual(gelesen.einstellungen, ohne);
    assert.equal(gelesen.fortschritt.stage, 4);
  }
});

test('Mausfund bleibt optional', () => {
  const fortschritt = { stage: 4, done: [true, false, false], player: spieler };
  const gelesen = mausfund => leseStand(satz({ progress: { ...fortschritt, mausfund } }), welt).fortschritt;
  assert.deepEqual(gelesen(undefined), fortschritt, 'ein alter Stand ohne Feld liest sich wie bisher');
  assert.deepEqual(gelesen(true), { ...fortschritt, mausfund: true });
  const rund = leseStand(packeStand({ fortschritt: { ...fortschritt, mausfund: true }, einstellungen }), welt).fortschritt;
  assert.equal(rund.mausfund, true);
  for (const wert of ['true', 1, false]) {
    assert.equal('mausfund' in gelesen(wert), false, 'gelesen: ' + wert);
    assert.equal('mausfund' in JSON.parse(packeStand({ fortschritt: { ...fortschritt, mausfund: wert }, einstellungen })).progress, false, 'gepackt: ' + wert);
  }
});

test('die Tasche kommt so zurück, wie sie gespeichert wurde, und fehlt in alten Ständen', () => {
  const fortschritt = { stage: 4, done: [true, false, false], player: spieler };
  const tasche = { dinge: { apfel: 2, beil: 1 }, an: { rechts: 'beil' }, funde: ['beil'] };
  assert.deepEqual(leseStand(packeStand({ fortschritt: { ...fortschritt, tasche }, einstellungen }), welt).fortschritt.tasche, tasche);
  assert.equal('tasche' in leseStand(satz(), welt).fortschritt, false, 'die Aufrufer leiten sie dann aus der Stufe ab');
  for (const kaputt of [null, 7, 'x', []]) assert.deepEqual(leseStand(satz({ progress: { ...fortschritt, tasche: kaputt } }), welt).fortschritt, fortschritt, JSON.stringify(kaputt));
});

test('der erreichte Abend bleibt gespeichert und ist optional', () => {
  const fortschritt = { stage: 10, done: [], player: spieler };
  const rund = abend => leseStand(packeStand({ fortschritt: { ...fortschritt, abend }, einstellungen }), welt).fortschritt;
  assert.deepEqual(rund(true), { ...fortschritt, abend: true });
  assert.deepEqual(rund(false), fortschritt, 'vor dem Abend steht kein Feld im Stand');
  assert.deepEqual(leseStand(satz({ progress: { ...fortschritt, abend: 'ja' } }), welt).fortschritt, fortschritt);
});

test('die Uhr des Dorfs kommt zurück, fehlt in alten Ständen und fällt weg, wenn sie nicht stimmt', () => {
  const fortschritt = { stage: 4, done: [true, false, false], player: spieler };
  const gelesen = uhr => leseStand(satz({ progress: { ...fortschritt, uhr } }), welt).fortschritt;
  const rund = uhr => leseStand(packeStand({ fortschritt: { ...fortschritt, uhr }, einstellungen }), welt).fortschritt.uhr;
  assert.deepEqual(rund({ tag: 3, stunde: 21.4567 }), { tag: 3, stunde: 21.46 });
  assert.deepEqual(rund({ tag: 3, stunde: 23.999 }), { tag: 3, stunde: 23.99 }, 'gerundet wird nie auf 24 Uhr');
  assert.deepEqual(gelesen({ tag: 9999, stunde: 0 }).uhr, { tag: 9999, stunde: 0 });
  // Ohne Uhr stellt das Spiel Tag 1, 10 Uhr.
  for (const kaputt of [undefined, null, 'x', 7, [], {}, { tag: 1, stunde: 'x' }, { tag: 1, stunde: 24 }, { tag: 1, stunde: -1 }, { tag: 0, stunde: 5 }, { tag: 1.5, stunde: 5 }, { tag: 10000, stunde: 5 }])
    assert.deepEqual(gelesen(kaputt), fortschritt, JSON.stringify(kaputt));
});
