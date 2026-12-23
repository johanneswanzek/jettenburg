'use strict';
// Der Ablauf der Questreihen ohne Browser: gleichzeitige Aufträge, Wahl, Verfolgen, Gespräche und der gespeicherte Lauf.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { neuerLauf, stufeVon, angebote, laufende, zieleVon, aufgabeVon, gespraechFuer, geplauder, erledige, liesLauf, antwortenVon } = require('../../src/reihenlauf.js');

const [AGNES, JAKOB, WIRTIN, VELTIN] = [0, 1, 6, 7];
const rede = (lauf, person, antwort = null) => { const g = gespraechFuer(lauf, person); return { ...erledige(lauf, g.id, g.k, antwort), zeilen: g.zeilen }; };

test('Aufträge laufen nebeneinander und zählen getrennt', () => {
  const lauf = neuerLauf();
  assert.deepEqual(angebote(lauf), ['reifen', 'sack', 'riemen']);
  assert.equal(rede(lauf, JAKOB).angenommen, true);
  rede(lauf, AGNES);
  assert.deepEqual(laufende(lauf), ['reifen', 'sack']);
  assert.equal(lauf.verfolgt, 'sack');
  erledige(lauf, 'reifen', 2);
  assert.equal(aufgabeVon(lauf, 'reifen'), 'Schneide drei Bund Weidenruten am Hollbach · 1/3');
  assert.equal(aufgabeVon(lauf, 'sack'), 'Frag zwei Leute nach Veltins Ware · 0/2');
  assert.ok(!zieleVon(lauf, 'reifen').some(z => z.k === 2));
});

test('freie Ziele zählen nicht mit und beenden keine Stufe', () => {
  const lauf = neuerLauf();
  rede(lauf, JAKOB);
  erledige(lauf, 'reifen', 0);
  assert.equal(stufeVon(lauf, 'reifen'), 'ruten');
  for (const k of [1, 2, 4]) erledige(lauf, 'reifen', k);
  assert.equal(stufeVon(lauf, 'reifen'), 'bringen');
  assert.ok(gespraechFuer(lauf, JAKOB).zeilen.includes('reifen-6b'), 'eine graue Rute genügt für Jakobs Zweifel');
  const { fertig, gibt, nimmt } = rede(lauf, JAKOB);
  assert.equal(fertig, true);
  assert.deepEqual({ gibt, nimmt }, { gibt: { daubenbecher: 1 }, nimmt: { weidenruten: 3 } });
  assert.deepEqual(geplauder(lauf, WIRTIN), ['plausch-fass-schlecht', 'plausch-wirtin']);
});

test('ungeschnittene Weiden bleiben gemerkt, wo eines von mehreren Zielen genügt, zählt der Buchtext nicht', () => {
  const lauf = neuerLauf();
  rede(lauf, JAKOB);
  for (const k of [1, 2, 4]) erledige(lauf, 'reifen', k);
  assert.deepEqual(lauf.auftraege.reifen.frueher, { ruten: [1, 2, 4] });
  assert.deepEqual(liesLauf(lauf), lauf);
  for (const [stufe, text] of [['stein', 'Besorg den Gewichtsstein von Veltin'], ['urteil', 'Entscheide: zu Veltin oder zu Apollonia?']])
    assert.equal(aufgabeVon({ ...neuerLauf(), auftraege: { probe: { weg: ['angebot', stufe], erledigt: [] } } }, 'probe'), text);
});

test('die Antwort bei Veltin entscheidet, ob er später seinen Stein verleiht', () => {
  for (const [antwort, zeile] of [[0, 'probe-leihen'], [1, 'probe-nein']]) {
    const lauf = neuerLauf();
    rede(lauf, AGNES);
    erledige(lauf, 'sack', 0);
    erledige(lauf, 'sack', 1);
    rede(lauf, VELTIN, antwort);
    rede(lauf, AGNES);
    rede(lauf, WIRTIN);
    assert.deepEqual(gespraechFuer(lauf, VELTIN).zeilen, [zeile]);
  }
});

test('Veits Wagen steht erst zur Wahl, wenn Veit davon erzählt hat, die Nummern der Antworten bleiben', () => {
  const lauf = liesLauf({ auftraege: { lamm: { weg: ['angebot', 'fertig'] }, stein: { weg: ['angebot', 'zeugen'], erledigt: [] } }, schalter: [], dinge: {}, verfolgt: null });
  const ohne = structuredClone(lauf), nummern = l => antwortenVon(l, zieleVon(l, 'stein')[0].ziel).map(w => w.nr);
  for (const k of [2, 3, 4]) erledige(ohne, 'stein', k);
  assert.deepEqual(nummern(ohne), [1, 2]);
  erledige(ohne, 'stein', 0, 1);
  assert.deepEqual(ohne.schalter, ['schuld-utz']);
  for (const k of [1, 3, 4]) erledige(lauf, 'stein', k);
  assert.deepEqual(nummern(lauf), [0, 1, 2]);
});

test('Veit spricht von seiner Schuld nur, wenn er sie vorher gestanden hat', () => {
  const nach = schalter => geplauder(liesLauf({ auftraege: { stein: { weg: ['angebot', 'fertig'], erledigt: [] } }, schalter, dinge: {}, verfolgt: null }), 4) || [];
  assert.deepEqual(nach(['schuld-utz', 'veit-gestanden']), ['plausch-veit-schuld']);
  assert.ok(!nach(['schuld-utz']).includes('plausch-veit-schuld'));
});

test('der verfolgte Auftrag geht im Gespräch vor', () => {
  const lauf = liesLauf({ auftraege: { sack: { weg: ['angebot', 'fragen'], erledigt: [] }, probe: { weg: ['angebot', 'bericht'], erledigt: [] } }, schalter: ['veltin-still'], dinge: {}, verfolgt: 'probe' });
  assert.equal(gespraechFuer(lauf, WIRTIN).id, 'probe');
  lauf.verfolgt = 'sack';
  assert.equal(gespraechFuer(lauf, WIRTIN).id, 'sack');
});

test('ein gespeicherter Lauf kommt unverändert zurück, Beschädigtes fällt einzeln weg', () => {
  const lauf = neuerLauf();
  rede(lauf, JAKOB);
  rede(lauf, AGNES);
  erledige(lauf, 'reifen', 4);
  assert.deepEqual(liesLauf(JSON.parse(JSON.stringify(lauf))), lauf);
  for (const roh of [null, 7, 'x', [], {}, { auftraege: [] }, { auftraege: { reifen: 3 } }]) assert.deepEqual(liesLauf(roh), neuerLauf());
  const halb = liesLauf({ auftraege: { reifen: lauf.auftraege.reifen, sack: { weg: ['angebot', 'gibtsnicht'] }, fremd: { weg: ['angebot', 'x'] } }, schalter: [1, 'ruten-sproede'], dinge: { weidenruten: 1, x: -2 }, verfolgt: 'fremd' });
  assert.deepEqual(halb, { auftraege: { reifen: lauf.auftraege.reifen }, schalter: ['ruten-sproede'], verfolgt: null });
});
