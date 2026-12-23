'use strict';
// Firstziegel am Markt: Sie liegen auf dem First jedes Hauses. Nur bei winkligen Grundrissen bleibt ein Stück ohne Haus darunter frei.
const assert = require('node:assert/strict');

module.exports = {
  lies: spiel => spiel.page.evaluate(() => jettenburg.firstziegel()),
  voll({ gelegt, frei }) {
    assert.ok(gelegt > 1000, 'gelegte Firstziegel: ' + gelegt);
    assert.ok(frei < gelegt * .06, 'frei gelassen: ' + frei + ' neben ' + gelegt);
  },
  sparsam({ gelegt }) { assert.equal(gelegt, 0, 'die sparsame Fassung hat keine Firstziegel'); }
};
