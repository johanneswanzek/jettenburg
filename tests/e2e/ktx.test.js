'use strict';
// Volle Karten liegen komprimiert im Grafikspeicher. Kennt die Grafikkarte kein Format, bleibt es bei WebP.
const test = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

for (const [fassung, angaben, format, grenze] of [['sparsame', { kerne: 4 }, 'bptc', 200], ['volle', { kerne: 8 }, 'bptc', 300], ['mobile', { mobil: true }, 'etc', 150]]) test(fassung + ' Fassung: Alle Karten außer dem Himmel sind komprimiert, der Grafikspeicher bleibt unter ' + grenze + ' MB', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, ...angaben });
  try {
    await spiel.page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 120000 });
    const s = await spiel.page.evaluate(() => jettenburg.kartenspeicher());
    console.log(fassung + ' Fassung: ' + JSON.stringify(s));
    assert.ok(s.format === format && s.komprimiert === s.karten - 1, JSON.stringify(s));
    assert.ok(s.bytes < grenze * 1024 * 1024, JSON.stringify(s));
    assert.ok(!spiel.protokoll.antworten.some(a => a.pfad.includes('assets/textures/') && !a.pfad.includes('himmel')), 'keine Karte lädt doppelt');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('ohne komprimierte Formate lädt das Spiel die vollen Karten als WebP', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, vorab: () => {
    const echt = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (name) { return /compress/.test(name) ? null : echt.call(this, name); };
  } });
  try {
    await spiel.page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 120000 });
    const s = await spiel.page.evaluate(() => jettenburg.kartenspeicher());
    assert.ok(s.format === null && s.komprimiert === 0, JSON.stringify(s));
    assert.ok(!spiel.protokoll.antworten.some(a => a.pfad.endsWith('.ktx2')) && spiel.protokoll.antworten.some(a => a.pfad.endsWith('textures/ph_biber.webp')));
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('versagt der Umwandler, kommen die vollen Karten als WebP', async () => {
  const spiel = await oeffneOhneBild({ breite: 320, hoehe: 180, vorab: () => {
    const echt = window.fetch;
    window.fetch = (ziel, ...rest) => String(ziel).endsWith('.wasm') ? Promise.resolve(new Response(new Uint8Array(8))) : echt(ziel, ...rest);
  } });
  try {
    await spiel.page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 120000 });
    const s = await spiel.page.evaluate(() => ({ ...jettenburg.kartenspeicher(), ...jettenburg.nachladen() }));
    assert.ok(s.format && s.komprimiert === 0 && s.versuche === 0 && s.bytes > 300 * 1024 * 1024, JSON.stringify(s));
    assert.ok(spiel.protokoll.antworten.some(a => a.pfad.endsWith('textures/ph_biber.webp')));
  } finally { await spiel.schliessen(); }
});
