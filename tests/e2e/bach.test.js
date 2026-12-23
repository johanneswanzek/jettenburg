'use strict';
// Der Hollbach im Abendlicht: Das Wasser bleibt kühl, und das Moos auf den Steinen zerfällt nicht in Klötze aus 2 x 2 Bildpunkten.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

test('Hollbach am Abend: kühles Wasser, Moos ohne Pixelraster', async () => {
  const spiel = await oeffneSpiel({ breite: 960, hoehe: 540, kerne: 4, abfrage: '?licht=abend' });
  try {
    await spiel.betreten();
    const daten = await spiel.page.evaluate(() => new Promise(fertig => {
      // Niedrige Qualität zeichnet ohne Nachbearbeitung, die Bildpunkte kommen also unverändert aus dem Shader.
      const q = document.getElementById('quality'); q.value = 'low'; q.onchange();
      jettenburg.foto(true); jettenburg.versetze({ x: -113.2, z: 95.6, yaw: -1.2, pitch: -.32 });
      let offen = 8;
      const naechstes = () => {
        if (--offen > 0) return void requestAnimationFrame(naechstes);
        const quelle = document.getElementById('game'), c = document.createElement('canvas');
        c.width = quelle.width; c.height = quelle.height;
        const g = c.getContext('2d'); g.drawImage(quelle, 0, 0);
        // Ausschnitte als Anteil der Zeichenfläche, denn die sparsame Fassung rechnet kleiner als das Fenster.
        const lies = (x, y, w, h) => {
          x = 2 * Math.round(x * c.width / 2); y = c.height - 2 * Math.round((1 - y) * c.height / 2);
          w = 2 * Math.round(w * c.width / 2); h = 2 * Math.round(h * c.height / 2);
          const d = g.getImageData(x, y, w, h).data, hell = (i, j) => d[4 * (j * w + i)] + d[4 * (j * w + i) + 1] + d[4 * (j * w + i) + 2];
          const farbe = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) farbe[i % 4] += 4 * d[i] / d.length;
          // Sprünge zum rechten Nachbarn: innerhalb eines Zweierpaars und über die Grenze zum nächsten.
          let innen = 0, aussen = 0;
          for (let j = 0; j < h; j++) for (let i = 0; i + 2 < w; i += 2) { innen += Math.abs(hell(i, j) - hell(i + 1, j)); aussen += Math.abs(hell(i + 1, j) - hell(i + 2, j)); }
          return { farbe, raster: aussen / innen };
        };
        fertig({ groesse: [c.width, c.height], wasser: lies(.72, .65, .1, .09), stein: lies(.74, .82, .07, .07) });
      };
      requestAnimationFrame(naechstes);
    }));
    const [rot, , blau] = daten.wasser.farbe;
    assert.ok(blau / rot > .8, 'das Wasser ist braun: ' + daten.wasser.farbe.map(Math.round));
    assert.ok(daten.stein.raster < 1.3, 'das Moos zeigt Klötze: Sprünge zwischen den Zweierpaaren sind ' + daten.stein.raster.toFixed(2) + '-mal so groß wie darin');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});
