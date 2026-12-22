'use strict';
// Die Haube von Agnes hat je Fassung ein eigenes Netz. Beide müssen passen.
const assert = require('node:assert/strict');

function pruefeHaube(h, ueber, unter) {
  assert.ok(h.dreiecke > ueber && h.dreiecke < unter, 'Dreiecke der Haube von Agnes: ' + h.dreiecke);
  assert.ok(Math.abs(h.breite - .254) <= .002, 'Breite: ' + h.breite);
  assert.ok(h.schutz >= .053, 'die Brauen bleiben frei: ' + h.schutz);
}

module.exports = {
  lies: spiel => spiel.page.evaluate(() => jettenburg.haube()),
  voll: h => pruefeHaube(h, 2200, 6800),
  sparsam: h => pruefeHaube(h, 0, 2200)
};
