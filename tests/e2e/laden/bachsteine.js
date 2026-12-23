'use strict';
const assert = require('node:assert/strict');

module.exports = {
  name: 'Bachsteine: Normalen vollständig, Maße und Budget eingehalten',
  async pruefe({ page }) {
    const { steine, sparsam } = await page.evaluate(() => ({ steine: jettenburg.bachsteine(), sparsam: jettenburg.fassung().sparsam }));
    assert.equal(steine.length, 6, 'drei große und drei kleine Formen');
    for (const [i, s] of steine.entries()) {
      const gross = i < 3, name = (gross ? 'großer' : 'kleiner') + ' Stein ' + (i % 3 + 1);
      assert.equal(s.dreiecke, gross ? (sparsam ? 80 : 180) : (sparsam ? 20 : 80), name + ': Dreiecke');
      assert.ok(Math.abs(s.normaleMin - 1) <= .001 && Math.abs(s.normaleMax - 1) <= .001, name + ': Normalen der Länge 1, sind ' + s.normaleMin + ' bis ' + s.normaleMax);
      assert.ok(s.radiusMin >= .7 && s.radiusMax <= 1.3, name + ': Radien ' + s.radiusMin + ' bis ' + s.radiusMax);
      assert.equal(s.sicht, gross ? 120 : 45, name + ': Sichtweite');
    }
  }
};
