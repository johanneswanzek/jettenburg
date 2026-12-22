'use strict';
// Die Wiese: Beide Fassungen bauen sie, die sparsame mit weniger Büscheln.
const assert = require('node:assert/strict');

module.exports = {
  lies: spiel => spiel.page.evaluate(() => jettenburg.wiese()),
  voll({ gesamt }) {
    assert.equal(gesamt, 55696, 'Büschel der vollen Fassung');
  },
  sparsam({ gesamt }) {
    assert.equal(gesamt, 12100, 'Büschel der sparsamen Fassung');
  }
};
