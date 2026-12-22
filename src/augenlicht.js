'use strict';
// Spiegelung des Himmels in der Hornhaut als reine Funktionen ohne DOM und three.js (auch im Unit-Test). Wichtige Namen: himmelImAuge, augenReflex.
// Vektoren sind Dreierarrays. Der Lichtsaum hängt an Kopf und Kamera, nicht an der Pupille.

// Richtung zu dem Stück Himmel, das sich im Auge spiegelt: rund 35 Grad hoch hinter der Kamera, leicht zur Sonne gezogen.
// `blickWelt` zeigt vom Auge zur Kamera, `sonneVersatz` legt die Sonnenrichtung fest. Ohne brauchbare Richtung null.
function himmelImAuge(blickWelt, sonneVersatz) {
  const b = Math.hypot(blickWelt[0], blickWelt[2]), s = Math.hypot(sonneVersatz[0], sonneVersatz[2]);
  if (!(b > .001 && s > .001)) return null;
  const x = blickWelt[0] / b + .35 * sonneVersatz[0] / s, z = blickWelt[2] / b + .35 * sonneVersatz[2] / s, m = Math.hypot(x, z);
  if (!(m > .001)) return null;
  const l = Math.hypot(1, .7);
  return [x / m / l, .7 / l, z / m / l];
}

// Lage und Stärke des Lichtsaums: x und y in mm ab der Augenmitte auf der Hornhaut (Radius 7,8 mm).
// `blick` und `himmel` sind Einheitsvektoren im Kopfraum, `offen` reicht von 0 (Lid zu) bis 1, `distanz` in Metern.
function augenReflex(blick, himmel, offen, distanz) {
  const aus = { x: 0, y: 0, gewicht: 0 };
  if (!blick || !himmel || !(distanz > 0) || !Number.isFinite(offen)) return aus;
  const h = [blick[0] + himmel[0], blick[1] + himmel[1], blick[2] + himmel[2]], l = Math.hypot(...h);
  if (!(l >= .001 && h[2] > 0)) return aus;
  const stufe = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const x = 7.8 * h[0] / l, y = 7.8 * h[1] / l;
  return { x, y, gewicht: stufe(.12, .65, offen) * (1 - stufe(1.6, 3, distanz)) * (1 - stufe(4.5, 6, Math.abs(x))) };
}

if (typeof module === 'object') module.exports = { himmelImAuge, augenReflex };
