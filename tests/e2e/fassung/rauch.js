'use strict';
// Rauch an der Brunnenstraße: Die volle Fassung zeichnet ihn, die sparsame bleibt ohne.
const assert = require('node:assert/strict');

module.exports = {
  // Springt an die Brunnenstraße, wartet ein gezeichnetes Bild ab und liest den Rauch. Die Startansicht zeigt eine andere Stelle, deshalb wird das Dorf betreten.
  async lies(spiel, qualitaet) {
    await spiel.stelle('quality', qualitaet);
    return spiel.page.evaluate(() => new Promise(fertig => {
      // In diesem kleinen Fenster liegt die Fußzeile über dem Knopf, ein Mausklick käme nicht an.
      document.getElementById('start').click();
      jettenburg.besuche(7);
      // Das erste requestAnimationFrame kann vor der Schleife des Spiels liegen, das zweite liegt sicher hinter einem Bild.
      requestAnimationFrame(() => requestAnimationFrame(() => fertig(jettenburg.rauchbild())));
    }));
  },
  voll({ quellen, partikel, proben }) {
    assert.ok(partikel > 0 && partikel <= 144, 'Rauchpartikel: ' + partikel);
    assert.ok(quellen.length > 0 && quellen.length <= 9, 'Rauchquellen: ' + quellen.length);
    assert.equal(proben.length, 2);
    // Aus genau einem Rohr: Brunnenstraße 1 hat eine gerade ID, ihr Rauch sitzt auf der Oberkante des einen Rohrs, nicht zwischen beiden.
    const m = quellen.find(o => o.id === 676386740);
    assert.ok(Math.hypot(m.x - 26.445, m.y - 10.615, m.z - 36.596) < .02, 'Mündung: ' + JSON.stringify(m));
    assert.ok(proben.some(p => p.alpha > 0), 'mindestens ein sichtbarer Partikel');
    for (const p of proben) {
      const q = quellen.find(o => o.id === p.id);
      assert.ok(q, 'Partikel gehört zu einer Quelle');
      assert.ok(p.y >= q.y && p.y <= q.y + 6.05, 'Höhe über der Mündung: ' + (p.y - q.y));
      assert.ok(p.radius >= .16 && p.radius <= 1.681 && p.alpha >= 0 && p.alpha <= .1701, JSON.stringify(p));
    }
    assert.ok(proben[0].abstand >= proben[1].abstand, 'von hinten nach vorn sortiert');
  },
  sparsam(rauch) {
    assert.ok(rauch.partikel > 0 && rauch.partikel <= 96, 'höchstens sechs Fahnen in der sparsamen Fassung: ' + rauch.partikel);
  }
};
