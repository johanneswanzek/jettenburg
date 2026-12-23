'use strict';
// Ferne Kronen: Nur die volle Fassung baut sie. In der sparsamen endet der Stamm schon mit der vollen Krone, eine Fernkrone schwebte.
const assert = require('node:assert/strict');

module.exports = {
  lies: spiel => spiel.page.evaluate(() => jettenburg.baeume().fernkrone),
  voll: zahl => assert.ok(zahl > 3000, 'Karten der Fernkronen: ' + zahl),
  sparsam: zahl => assert.equal(zahl, 0, 'Karten der Fernkronen')
};
