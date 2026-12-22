'use strict';
// Hecke an St. Ulrich: Jede Fassung hat eigene Ruten und Blätter. Raumgrenze und Füße gelten in beiden.
const assert = require('node:assert/strict');

function stand(h) {
  assert.equal(h.gruppen, 1);
  assert.equal(h.imSockel, 0, 'kein Punkt im Kirchensockel');
  assert.ok(h.naechstesV <= -3.9, 'Abstand zur Längsseite: ' + h.naechstesV);
  assert.ok(h.ueberstand <= .08, 'über die früheren Radien hinaus: ' + h.ueberstand);
  assert.equal(h.fuesse.length, 15);
  for (const y of h.fuesse) assert.ok(y >= -.08 && y <= -.02, 'Fuß im Boden: ' + y);
}

module.exports = {
  lies: spiel => spiel.page.evaluate(() => jettenburg.kirchhecke()),
  voll(h) {
    const { holz, laub } = h.dreiecke;
    assert.ok(holz > 2000 && holz <= 4000, 'Kirchhecke, Holz und Früchte: ' + holz);
    assert.ok(laub > 4800 && laub <= 7600, 'Kirchhecke, Laub: ' + laub);
    stand(h);
  },
  sparsam(h) {
    const { holz, laub } = h.dreiecke;
    assert.ok(holz > 0 && laub > 0 && holz + laub <= 4800, 'Kirchhecke: ' + holz + ' und ' + laub);
    stand(h);
  }
};
