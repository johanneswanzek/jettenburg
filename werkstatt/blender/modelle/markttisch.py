"""Markttisch: vier gebeilte Bohlen auf zwei Böcken, um 1520. Steht an den Ständen und als Bank am Platz.

Maße in Metern, z nach oben, Boden bei z = 0, x quer. Die Platte misst 2,52 × 0,93 m und liegt oben auf 0,895 m:
Darauf rechnen die Auslagen in src/welt.js und src/brotstand.js.
"""

import math

import numpy as np

from modelle.brunnendach import Blaetter, Sammler, balken
from modelle.laufbrunnen import rauschen, stufe, werkstoff

GROESSE = 1536
OBEN, STARK, BREIT, TIEF = .895, .046, 2.52, .93
BOCK_X, KOPF = .84, .092            # Böcke links und rechts, Stärke des Querholzes
FUSS_Z = -.03                       # Beine reichen in unebenen Boden


def bohlen():
    """Vier Bohlen ungleicher Breite: y von, y bis, x von, x bis."""
    zufall = np.random.RandomState(31)
    fugen = np.linspace(-TIEF / 2, TIEF / 2, 5)
    fugen[1:-1] += zufall.uniform(-.022, .022, 3)
    enden = zufall.uniform(0, .035, (4, 2))
    enden[1, 0] = enden[2, 1] = 0       # die Platte erreicht das volle Maß
    return [(a + .0025 * (n > 0), b - .0025 * (n < 3), -BREIT / 2 + l, BREIT / 2 - r)
            for n, (a, b, (l, r)) in enumerate(zip(fugen, fugen[1:], enden))]


def schraeg(von, nach):
    """Stellt einen Balken, der im eigenen Maß entlang z von 0 bis 1 läuft, zwischen zwei Punkte."""
    von, nach = np.array(von, float), np.array(nach, float)
    achse = nach - von
    lang = np.linalg.norm(achse)
    achse /= lang
    quer = np.cross((0, 1, 0), achse)
    quer /= np.linalg.norm(quer)
    dritte = np.cross(achse, quer)

    def ort(p, seite=1):
        p = np.asarray(p, float)
        return von + p[:, :1] * quer + p[:, 1:2] * dritte + p[:, 2:] * achse
    return ort, lang


def teile():
    """Alle Hölzer: Quader im eigenen Maß, Längsachse, Aufstellung, Bildpunkte je Meter."""
    def fest(p, seite=1):
        return np.asarray(p, float)

    liste = [((x0, y0, OBEN - STARK), (x1, y1, OBEN), 0, fest, 620) for y0, y1, x0, x1 in bohlen()]
    unten = OBEN - STARK
    for s in (-1, 1):
        x = s * BOCK_X
        liste.append(((x - KOPF / 2, -.42, unten - KOPF), (x + KOPF / 2, .42, unten), 1, fest, 430))
        for a in (-1, 1):
            for b in (-1, 1):
                ort, lang = schraeg((x + a * .155, b * .385, FUSS_Z), (x + a * .012, b * .315, unten - .03))
                liste.append(((-.031, -.034, 0), (.031, .034, lang), 2, ort, 430))
        # Zwei Riegel halten die Beine, je einer vorn und hinten.
        for b in (-1, 1):
            ort, lang = schraeg((x - .155, b * .362, .30 + .02 * b), (x + .155, b * .362, .30 - .015 * b))
            liste.append(((-.030, -.014, 0), (.030, .014, lang), 2, ort, 430))
    return liste


def baue(bpy):
    holz, b = Sammler(), Blaetter()
    for nr, (tief, hoch, achse, ort, dichte) in enumerate(teile()):
        platte = nr < 4
        zufall = np.random.RandomState(900 + nr)
        flecken = zufall.uniform((-1.1, -.4), (1.1, .4), (3, 2))

        def dunkel(q):
            # Ränder von Körben und Krügen, dazu Schmutz am Fuß der Beine.
            if not platte:
                return .75 * stufe(.16, 0, q[:, 2] + .05 * rauschen(q, 14, 77, 2)) if achse == 2 and dichte < 600 else 0 * q[:, 0]
            summe = .30 * stufe(.1, .6, rauschen(q, 5, 71 + nr, 3))
            for x, y in flecken:
                weit = np.abs(np.hypot(q[:, 0] - x, q[:, 1] - y) - .10)
                summe = np.maximum(summe, .42 * stufe(.010, .002, weit) * stufe(-.3, .3, rauschen(q, 9, 72)))
            return summe

        balken(holz, tief, hoch, achse, 900 + 7 * nr, ort, hell=platte, tasche=dunkel, fase=.006,
               grau=lambda q: np.full(len(q), .85 if platte else .9))
        ecken = np.array([[(tief, hoch)[k][i] for i, k in enumerate(e)] for e in np.ndindex(2, 2, 2)], float)
        for k in range(3):
            u, v = (i for i in range(3) if i != k)
            for seite in (0, 1):
                wahl = [n for n, e in enumerate(np.ndindex(2, 2, 2)) if e[k] == seite]
                p = ecken[wahl]                      # Reihenfolge (0,0) (0,1) (1,0) (1,1) in u, v
                welt = ort(p)
                mitte = ort(ecken).mean(0)
                aussen = welt.mean(0) - mitte
                unten = platte and k == 2 and seite == 0
                b.dazu(welt, p[:, [u, v]], [(0, 1, 3, 2)], aussen, 200 if unten else dichte)
    fein = [holz.netz(bpy, "holz", werkstoff(bpy, "Holz", 1500, .0002, .16))]
    return fein, b.objekt(bpy, "markttisch")
