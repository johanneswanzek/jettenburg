'use strict';
// Das Kopftuch von Agnes hat je Fassung ein eigenes Netz. Beide müssen passen.
const assert = require('node:assert/strict');

function pruefeHaube(h, ueber = 2200, unter = 6800) {
  assert.ok(h.dreiecke[0] > ueber && h.dreiecke[0] < unter, 'Dreiecke des Kopftuchs von Agnes: ' + h.dreiecke[0]);
  // Es bedeckt Kopf und Nacken und fällt bis auf die Schultern.
  assert.ok(h.breite > .24 && h.breite < .5, 'Breite: ' + h.breite);
  assert.ok(h.schutz >= .035, 'die Brauen bleiben frei: ' + h.schutz);
}

module.exports = {
  pruefeHaube,
  lies: spiel => spiel.page.evaluate(() => jettenburg.haube()),
  voll: h => pruefeHaube(h),
  sparsam: h => pruefeHaube(h, 0, 2200)
};
