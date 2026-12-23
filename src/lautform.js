'use strict';
// Mundform zu einem Satz als reine Funktion ohne DOM und three.js (auch im Unit-Test). Wichtige Namen: lautform.
// Zeitmarken je Wort gibt es nicht. Die Buchstaben verteilen sich gleichmäßig über den Satz, die Lautstärke öffnet und schließt den Mund.
const LAUTE = {
  a: [1, 0, .1, 0], ä: [.75, 0, .5, 0], e: [.45, 0, .65, 0], i: [.25, 0, 1, 0], y: [.25, .7, 0, 0], o: [.6, .85, 0, 0], ö: [.45, .9, 0, 0], u: [.25, 1, 0, 0], ü: [.2, 1, 0, 0],
  m: [0, 0, 0, 1], b: [0, 0, 0, 1], p: [0, 0, 0, 1], f: [.1, 0, .2, .55], v: [.1, 0, .2, .55], w: [.15, .1, .1, .45],
  s: [.1, 0, .5, 0], z: [.1, 0, .5, 0], c: [.15, .3, .1, 0], h: [.35, 0, .1, 0], r: [.4, .1, .1, 0], l: [.35, 0, .2, 0]
};
const RESTLAUT = [.2, 0, .15, 0];

// `anteil` läuft von 0 bis 1 durch den Satz. Liefert Gewichte von 0 bis 1 für offen, rund, breit und gepresst.
function lautform(satz, anteil) {
  const laute = [...satz.toLowerCase()].filter(z => /[a-zäöüß\s]/.test(z)), aus = { auf: 0, rund: 0, breit: 0, presse: 0 };
  if (!laute.some(z => z.trim()) || !(anteil >= 0 && anteil <= 1)) return aus;
  const ort = anteil * (laute.length - 1);
  let summe = 0;
  // Nachbarlaute färben ab, wie beim Sprechen.
  for (let j = Math.max(0, Math.ceil(ort - 1.6)); j <= Math.min(laute.length - 1, ort + 1.6); j++) {
    const g = 1 - Math.abs(j - ort) / 1.7, l = LAUTE[laute[j]] || RESTLAUT;
    aus.auf += g * l[0]; aus.rund += g * l[1]; aus.breit += g * l[2]; aus.presse += g * l[3]; summe += g;
  }
  for (const k in aus) aus[k] /= summe;
  return aus;
}

if (typeof module === 'object') module.exports = { lautform };
