'use strict';
// Dorfdinge der vollen Fassung wechseln in der Ferne zur leichten Form. Wo die feine endet, muss die leichte beginnen, auf jeder Sparstufe.
// Sonst verschwinden Schuppen und Zäune in einem Ring um den Spieler, sperren dort aber weiter.
const assert = require('node:assert/strict');

module.exports = {
  lies: async (spiel, qualitaet) => {
    if (qualitaet !== 'high') return null;
    await spiel.page.waitForFunction(() => jettenburg.dinge().stand === 'da', null, { timeout: 120000 });
    // Erst im Dorf folgt die Kamera dem Spieler. In diesem kleinen Fenster liegt die Fußzeile über dem Knopf, ein Mausklick käme nicht immer an.
    const vorher = await spiel.page.evaluate(() => { const alt = document.getElementById('quality').value; document.getElementById('start').click(); return alt; });
    await spiel.stelle('quality', 'low');
    await spiel.page.waitForFunction(() => jettenburg.zustand().playing, null, { timeout: 120000 });
    return spiel.page.evaluate(async vorher => {
      const wahl = document.getElementById('quality'), ort = jettenburg.zustand(), funde = [], stufen = [];
      const alle = {}, marke = (ding, x, z) => ding + Math.round(x * 100) + '/' + Math.round(z * 100), bekannt = new Set();
      for (const { ding, x, z } of jettenburg.dinge().szenen) { (alle[ding] ||= []).push([x, z]); bekannt.add(marke(ding, x, z)); }
      const bild = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
      wahl.value = 'auto'; wahl.onchange?.();
      for (const [fps, sekunden] of [[60, 60], [10, 60]]) {
        // Blick zum Boden: So blendet das Spiel nichts aus, was hinter dem Spieler liegt.
        jettenburg.versetze({ x: -20 + stufen.length * 4, z: 20, pitch: -1.45 }); await bild();
        const { stufe } = jettenburg.bildrate(fps, sekunden);
        stufen.push(stufe);
        const da = {}; for (const [ding, x, z] of jettenburg.dingeGezeichnet()) if (bekannt.has(marke(ding, x, z))) (da[ding] ||= []).push([x, z]);
        const { x: px, z: pz } = jettenburg.zustand(), weit = ([x, z]) => Math.hypot(x - px, z - pz);
        for (const ding in da) {
          const ende = Math.max(...da[ding].map(weit)), soll = (alle[ding] || []).filter(o => weit(o) < ende - .3).length;
          if (da[ding].length < soll) funde.push(`Stufe ${stufe}: ${ding} zeigt ${da[ding].length} von ${soll} bis ${ende.toFixed(0)} m`);
        }
      }
      wahl.value = vorher; wahl.onchange?.(); jettenburg.versetze(ort);
      return { funde, stufen };
    }, vorher);
  },
  voll: w => { assert.deepEqual(w.stufen, [0, 2], 'geprüfte Sparstufen'); assert.deepEqual(w.funde, []); },
  sparsam: w => assert.equal(w, null)
};
