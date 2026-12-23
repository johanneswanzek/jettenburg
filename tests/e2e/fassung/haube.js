'use strict';
// Das Kopftuch von Agnes: gleiches Netz in beiden Fassungen, aus der Nähe fein, aber nicht verschwenderisch.
const assert = require('node:assert/strict');

function pruefeHaube(h) {
  assert.ok(h.dreiecke[0] > 2200 && h.dreiecke[0] < 6800, 'Dreiecke des Kopftuchs von Agnes: ' + h.dreiecke[0]);
  // Es bedeckt Kopf und Nacken und fällt bis auf die Schultern.
  assert.ok(h.breite > .24 && h.breite < .5, 'Breite: ' + h.breite);
  assert.ok(h.schutz >= .035, 'die Brauen bleiben frei: ' + h.schutz);
}

module.exports = {
  pruefeHaube,
  lies: spiel => spiel.page.evaluate(() => jettenburg.haube()),
  voll: pruefeHaube,
  sparsam: pruefeHaube
};
