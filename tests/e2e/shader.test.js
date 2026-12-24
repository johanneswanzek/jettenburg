'use strict';
// Eingriffe in die Shader von three.js: `replace` ersetzt bei fehlendem Treffer still nichts, der Fehler zeigte sich erst im Bild.
const test = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

// Merkt sich jede Ersetzung in einem langen Shadertext, deren Suchtext fehlt.
function waechter() {
  const echt = String.prototype.replace;
  window.shaderEingriffe = { zahl: 0, daneben: [] };
  String.prototype.replace = function (suche, neu) {
    if (typeof suche === 'string' && this.length > 300 && /#include <|gl_Position|gl_FragColor|\bvec3 /.test(this)) {
      window.shaderEingriffe.zahl++;
      if (!this.includes(suche)) window.shaderEingriffe.daneben.push(suche + ' in ' + new Error().stack.split('\n')[2].trim());
    }
    return echt.call(this, suche, neu);
  };
}

for (const [fassung, kerne] of [['sparsame', 4], ['volle', 8]]) test(fassung + ' Fassung: Jeder Eingriff in einen Shader trifft, und alle Shader übersetzen', async () => {
  // Ohne Grafikkarte antwortet die Seite nach dem Startknopf erst, wenn alles übersetzt ist: am 24.12.2026 schon auf main bis zu 33 s.
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, kerne, zeitlimit: 90000, vorab: waechter });
  try {
    await spiel.betreten();
    // Konrads Laib übersetzt erst, wenn Agnes ihn hergegeben hat.
    await spiel.sprichMit(0);
    await spiel.page.waitForFunction(() => jettenburg.tragelaib().sichtbar, null, { timeout: 90000 });
    const { zahl, daneben } = await spiel.page.evaluate(() => window.shaderEingriffe);
    assert.ok(zahl > 50, 'der Wächter sieht die Eingriffe: ' + zahl);
    assert.deepEqual([...new Set(daneben)], []);
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
