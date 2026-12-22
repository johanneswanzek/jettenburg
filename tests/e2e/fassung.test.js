'use strict';
// Volle und sparsame Fassung: Die Zahl der gemeldeten Kerne entscheidet, welche das Spiel baut. Darauf verlässt sich tools/schnappschuss.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

// Springt an die Brunnenstraße, wartet ein gezeichnetes Bild ab und liest den Rauch. Die Startansicht zeigt eine andere Stelle, deshalb wird das Dorf betreten.
async function rauchAnDerBrunnenstrasse(spiel, qualitaet) {
  await spiel.stelle('quality', qualitaet);
  return spiel.page.evaluate(() => new Promise(fertig => {
    // In diesem kleinen Fenster liegt die Fußzeile über dem Knopf, ein Mausklick käme nicht an.
    document.getElementById('start').click();
    jettenburg.besuche(7);
    // Das erste requestAnimationFrame kann vor der Schleife des Spiels liegen, das zweite liegt sicher hinter einem Bild.
    requestAnimationFrame(() => requestAnimationFrame(() => fertig(jettenburg.rauchbild())));
  }));
}

// Öffnet das Spiel mit der genannten Zahl an Kernen und liest die Fassung, die Marke aus `vorab` und den Rauch in der genannten Qualität.
async function lies(kerne, qualitaet) {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne, vorab: () => { window.vorabMarke = 'gesetzt'; } });
  try {
    const gelesen = await spiel.page.evaluate(() => ({ kerne: navigator.hardwareConcurrency, marke: window.vorabMarke, ...jettenburg.fassung() }));
    gelesen.rauch = await rauchAnDerBrunnenstrasse(spiel, qualitaet);
    assert.deepEqual(spiel.protokoll.fehler, []);
    return gelesen;
  } finally { await spiel.schliessen(); }
}

test('mit acht gemeldeten Kernen baut das Spiel die volle Fassung', async () => {
  const f = await lies(8, 'high');
  assert.equal(f.kerne, 8);
  assert.equal(f.sparsam, false);
  assert.ok(f.schattenkarte > 1536, 'Schattenkarte: ' + f.schattenkarte);
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
  const { quellen, partikel, proben } = f.rauch;
  assert.ok(partikel > 0 && partikel <= 144, 'Rauchpartikel: ' + partikel);
  assert.ok(quellen.length > 0 && quellen.length <= 9, 'Rauchquellen: ' + quellen.length);
  assert.equal(proben.length, 2);
  for (const p of proben) {
    const q = quellen.find(o => o.id === p.id);
    assert.ok(q, 'Partikel gehört zu einer Quelle');
    assert.ok(p.y >= q.y && p.y <= q.y + 6.05, 'Höhe über der Mündung: ' + (p.y - q.y));
    assert.ok(p.radius >= .16 && p.radius <= 1.681 && p.alpha >= 0 && p.alpha <= .1701, JSON.stringify(p));
  }
  assert.ok(proben[0].abstand >= proben[1].abstand, 'von hinten nach vorn sortiert');
});

test('mit vier gemeldeten Kernen baut das Spiel die sparsame Fassung', async () => {
  const f = await lies(4, 'auto');
  assert.equal(f.kerne, 4);
  assert.equal(f.sparsam, true);
  assert.equal(f.schattenkarte, 1536);
  assert.equal(f.marke, 'gesetzt', 'vorab wirkt neben kerne');
  assert.equal(f.rauch.partikel, 0, 'die sparsame Fassung bleibt ohne Rauch');
});
