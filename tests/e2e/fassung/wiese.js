'use strict';
// Wiese: Die volle Fassung baut ein dichtes Feld, die sparsame ein lichtes.
const assert = require('node:assert/strict');

module.exports = {
  lies: spiel => spiel.page.evaluate(() => jettenburg.wiese()),
  voll: w => assert.equal(w.gesamt, 55696, 'Büschel der Wiese'),
  sparsam: w => assert.equal(w.gesamt, 12100, 'Büschel der Wiese')
};
