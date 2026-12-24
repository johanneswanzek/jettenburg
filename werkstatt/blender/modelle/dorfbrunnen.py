"""Schachtring des Dorfbrunnens am Markt: Steinsetzung, zwei Lagen Keilsteine, zwölf Decksteine, um 1520.

Eigener Entwurf für Jettenburg. Maße in Metern, z nach oben, Boden bei z = 0, Mittelpunkt des Schachts im Ursprung.
Pfosten, Winde, Dach und Wasser zeichnet src/welt.js. Hier stehen nur die Steine.

Jeder Stein entsteht als gerader Quader in abgewickelten Maßen (Bogenlänge s, Radius r, Höhe z) und wird
danach zum Ring gebogen. Dadurch laufen die Stoßfugen von selbst auf die Mitte zu.
Der Winkel phi zählt wie im Spiel: 0 bei +x, 90 Grad bei +z des Spiels, also -y in Blender.
"""

import math
import sys
from pathlib import Path

import numpy as np

# Rauschen, Stein und Werkstoff sind dieselben wie beim Laufbrunnen.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from laufbrunnen import Stein, farbton, male, mische, neues_netz, rauschen, stufe, werkstoff  # noqa: E402

BOGEN = 1.32                    # Halbmesser, auf dem s gemessen wird
WASSER = .723                   # Wasserspiegel, wie in src/welt.js
FUSS, SOCKEL, LAGER, DECKE = -.05, .17, .80, .94
WAND_INNEN, WAND_AUSSEN = 1.18, 1.46
DECK_INNEN, DECK_AUSSEN = 1.14, 1.50

# Stoßfugen der Decksteine in Grad. Bei 0 und 180 stehen die Pfosten, die Marktseite liegt bei 42.
DECKFUGEN = (0, 33, 64, 91, 122, 150, 180, 213, 240, 272, 301, 333, 360)
DECKHOEHE = np.array((0, 2, -2, 1.5, -1.5, 2.5, -1, 2, -2.5, .5, 3, -2)) / 1000
DECKWEITE = np.array((2, -4, 3, -2, 4, -3, 2, -4, 1, 4, -2, 3)) / 1000
SOCKELFUGEN = (0, 21, 48, 70, 98, 119, 147, 166, 193, 219, 240, 268, 291, 313, 338, 360)
SOCKELHOEHE = np.array((-2, -7, 0, -5, -9, -1, -6, -3, -8, 0, -5, -2, -7, -1, -4)) / 1000
SOCKELWEITE = np.array((1.575, 1.560, 1.580, 1.566, 1.578, 1.558, 1.572, 1.580, 1.562, 1.576, 1.559, 1.580, 1.566, 1.577, 1.560))

# Pfosten der Winde, wie in src/welt.js: x von 1.35 bis 1.53, halbe Breite 0.11
PFOSTEN, PFOSTEN_BREIT = (1.35, 1.53), .11
MULDE = math.radians(42.5)      # hier setzen die Leute den Eimer auf


# --- Gemeinsame Großform ----------------------------------------------------------------------

def mulde(phi):
    """Anteil der Griffmulde, 1 in ihrer Mitte. Sie ist rund 24 cm breit und endet eine Handbreit vor der Fuge."""
    weg = (phi - MULDE + math.pi) % math.tau - math.pi
    return np.exp(-np.abs(weg * BOGEN / .085) ** 2.6)


def senke(phi, r):
    """Tiefe der Griffmulde in Metern. Am äußeren Rand, wo der Eimer aufsetzt, ist sie am tiefsten."""
    return .017 * mulde(phi) * (.72 + .28 * stufe(1.2, 1.46, r))


# Ausgebrochene Stellen am äußeren Rand der Decksteine: Winkel in Grad, halbe Breite und Tiefe in Metern.
# Feines und grobes Modell brechen dieselben Stellen, damit die Scharten auch im Umriss stehen.
SCHARTEN = ((9, .055, .034), (31, .045, .030), (60, .075, .046), (84, .040, .028), (111, .080, .042), (139, .050, .034), (163, .070, .048),
            (204, .060, .036), (229, .085, .050), (263, .045, .030), (288, .070, .044), (312, .040, .032), (331, .060, .046), (351, .045, .030))


def scharte(phi):
    """Tiefe des Ausbruchs am äußeren Rand der Decksteine in Metern."""
    phi = np.asarray(phi, float)
    tief = np.zeros_like(phi)
    for grad, halb, mass in SCHARTEN:
        weg = np.abs((phi - math.radians(grad) + math.pi) % math.tau - math.pi) * DECK_AUSSEN / halb
        tief = np.maximum(tief, mass * stufe(1.15, .45, weg))
    return tief


# --- Feines Modell ----------------------------------------------------------------------------

def biege(p):
    phi = p[:, 0] / BOGEN
    return np.stack((p[:, 1] * np.cos(phi), -p[:, 1] * np.sin(phi), p[:, 2]), -1)


def am_pfosten(p):
    """Nimmt Stein und Mörtel hinter dem Pfosten aus. Gibt die Orte und den Mörtelrand am Pfosten zurück."""
    x, quer = np.abs(p[:, 0]), np.abs(p[:, 1])
    dx = np.maximum(PFOSTEN[0] - x, x - PFOSTEN[1])
    dy = quer - PFOSTEN_BREIT
    weg = np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0)
    rand = stufe(.015, .009, weg)
    p = p.copy()
    r = np.hypot(p[:, 0], p[:, 1])
    aussen = rand * (r > 1.40) * (p[:, 2] > SOCKEL)
    p[:, :2] *= (1 - .008 * aussen / r)[:, None]
    p[:, 2] -= .007 * rand * (p[:, 2] > .90)
    innen = (weg < -.003) & (p[:, 2] > SOCKEL)
    p[innen, 0] = np.sign(p[innen, 0]) * np.minimum(x[innen], PFOSTEN[0] - .002)
    return p, rand


def glaette(s, vorher, anteil):
    """Nimmt die Hiebe dort zurück, wo der Stein blank gerieben ist."""
    s.p = s.p + (vorher - s.p) * anteil[:, None]
    s.tiefe *= 1 - anteil
    s.alt *= 1 - anteil


def zerfresse(s, a, seite, staerke=1.):
    """Absandende Schalen und offene Poren auf einer Sichtfläche. Der weiche Stein geht zuerst, die harte Haut bleibt stehen."""
    m = np.flatnonzero(s.seiten[a, seite])
    q = s.roh[m]
    schale = stufe(.02, .16, rauschen(q, 5.5, s.saat + 11, 3)) * (.6 + .4 * rauschen(q, 31, s.saat + 12, 2))
    poren = stufe(.34, .58, rauschen(q, 78, s.saat + 13, 2)) * stufe(.0, .35, rauschen(q, 4, s.saat + 14, 2))
    s.p[m, a] -= (2 * seite - 1) * staerke * (.0062 * schale + .0042 * poren)
    s.tiefe[m] = np.maximum(s.tiefe[m], np.clip(poren + .25 * schale, 0, 1))
    s.alt[m] = np.maximum(s.alt[m], .8 * np.clip(schale, 0, 1) * (1 - poren))


def feine_steine():
    """Alle Steine als (Stein, Teil, Fuge?). Teil: 0 Steinsetzung, 1 Wand, 2 Decksteine."""
    steine = []
    zufall = np.random.RandomState(1520)

    def bogen(grad):
        return math.radians(grad) * BOGEN

    def fuge():
        """Halbe Breite einer Stoßfuge: 7 bis 18 mm im Ganzen."""
        return zufall.uniform(.0035, .009)

    for nr in range(len(SOCKELHOEHE)):
        oben = SOCKEL + SOCKELHOEHE[nr]
        s = Stein((bogen(SOCKELFUGEN[nr]) + fuge(), 1.19, FUSS - .01), (bogen(SOCKELFUGEN[nr + 1]) - fuge(), SOCKELWEITE[nr], oben),
                  300 + nr, .005, ohne=((2, 0),))
        s.behaue("gespitzt", .9)
        s.brich_kante(1, 1, 2, 1, .024 + .010 * rauschen(s.roh, 5, 301 + nr, 2))
        for q in (0, 1):
            s.brich_kante(0, q, 2, 1, .012 + .005 * rauschen(s.roh, 7, 330 + nr + q))
            s.brich_kante(0, q, 1, 1, .020 + .007 * rauschen(s.roh, 7, 350 + nr + q))
        s.bestosse(1, 1, 2, 1, 5, tiefe=(.008, .022))
        zerfresse(s, 1, 1, 1.2)
        zerfresse(s, 2, 1, .8)
        s.verwittere(1.8)
        steine.append((s, 0, 0))

    # Zwei Lagen zu 16 Steinen, um eine halbe Steinbreite versetzt
    for lage, (unten, oben) in enumerate(((.165, .478), (.487, LAGER - .004))):
        grad = (np.arange(16) + .5 * lage) * 22.5 + zufall.uniform(-1.3, 1.3, 16)
        grad = np.append(grad, grad[0] + 360)
        for nr in range(16):
            vor = zufall.uniform(-.010, .003)
            s = Stein((bogen(grad[nr]) + fuge(), WAND_INNEN, unten + zufall.uniform(0, .003)),
                      (bogen(grad[nr + 1]) - fuge(), WAND_AUSSEN + vor, oben - zufall.uniform(0, .003)), 400 + 20 * lage + nr)
            # Manche Köpfe sind sauber scharriert, die übrigen gespitzt und nur grob überarbeitet.
            sauber = zufall.uniform() < .45
            s.behaue("gespitzt", .25 if sauber else .55, ((1, 1),))
            s.behaue("scharriert", .95 if sauber else .55, ((1, 1),))
            s.behaue("gespitzt", .7, ((1, 0),))
            for q in (0, 1):
                s.brich_kante(0, q, 1, 1, .010 + .005 * rauschen(s.roh, 8, 500 + 2 * nr + q + 40 * lage, 2))
                s.brich_kante(2, q, 1, 1, .010 + .005 * rauschen(s.roh, 8, 580 + 2 * nr + q + 40 * lage, 2))
                s.brich_kante(0, q, 1, 0, .010)
                s.brich_kante(2, q, 1, 0, .010)
                s.bestosse(0, q, 1, 1, 3, tiefe=(.006, .020))
                s.bestosse(2, q, 1, 1, 4, tiefe=(.006, .020))
            # Von Hand zugerichtet: leicht bauchig und nicht ganz im Lot
            s.p[:, 1] += (s.roh[:, 1] > 1.44) * zufall.uniform(-.005, .005) * (s.roh[:, 2] - unten - .15) / .15
            zerfresse(s, 1, 1, .7 if sauber else 1.15)
            s.verwittere(1.9)
            steine.append((s, 1, 0))

    for nr in range(len(DECKHOEHE)):
        s = Stein((bogen(DECKFUGEN[nr]) + fuge(), DECK_INNEN, LAGER), (bogen(DECKFUGEN[nr + 1]) - fuge(), DECK_AUSSEN + DECKWEITE[nr], DECKE + DECKHOEHE[nr]), 600 + nr)
        phi, r = s.roh[:, 0] / BOGEN, s.roh[:, 1]
        vorher = s.p.copy()
        s.behaue("scharriert", .75, ((1, 1), (2, 1)))
        s.behaue("gespitzt", .6, ((1, 0), (2, 0)))
        # Hände, Seil und Eimer haben den inneren Rand und die Mulde blank gerieben.
        blank = np.maximum(stufe(1.24, 1.16, r + .02 * rauschen(s.roh, 5, 620, 2)) * .75, stufe(.12, .6, mulde(phi)))
        glaette(s, vorher, blank * stufe(.82, .90, s.roh[:, 2]))
        griff = mulde(phi)
        s.brich_kante(1, 0, 2, 1, .034 + .008 * rauschen(s.roh, 5, 640 + nr, 2) + .010 * griff)
        s.brich_kante(1, 1, 2, 1, .021 + .007 * rauschen(s.roh, 5, 660 + nr, 2) + .012 * griff)
        s.brich_kante(1, 0, 2, 0, .010)
        s.brich_kante(1, 1, 2, 0, .012 + .003 * rauschen(s.roh, 6, 680 + nr))
        for q in (0, 1):
            s.brich_kante(0, q, 2, 1, .009 + .004 * rauschen(s.roh, 8, 700 + 2 * nr + q, 2))
            s.brich_kante(0, q, 1, 1, .011 + .004 * rauschen(s.roh, 8, 730 + 2 * nr + q, 2))
            s.brich_kante(0, q, 1, 0, .009)
            s.bestosse(0, q, 2, 1, 1, 1.2, 1.45, (.003, .007))
        s.bestosse(1, 1, 2, 1, 5, tiefe=(.006, .018))
        s.bestosse(1, 1, 2, 0, 4, tiefe=(.005, .014))
        # Große Scharten: schräg abgeplatzt, mit rauem Bruch
        vor_bruch = s.p.copy()
        s.brich_kante(1, 1, 2, 1, scharte(phi) * (1 + .45 * rauschen(s.roh, 16, 760 + nr, 3)), fase=True)
        weg = np.linalg.norm(s.p - vor_bruch, axis=1)
        gebrochen = stufe(.001, .006, weg)
        s.p[:, 1:] -= (gebrochen * (.0035 * rauschen(s.roh, 40, 780 + nr, 3) + .0025))[:, None]
        s.bruch = np.maximum(s.bruch, gebrochen)
        s.kante *= 1 - gebrochen
        zerfresse(s, 1, 1)
        zerfresse(s, 2, 1, .35)
        s.verwittere(1.5)
        steine.append((s, 2, 0))

    # Kalkmörtel hinter der Steinflucht. An der Wand 26 mm, damit auch zurückliegende und abgesandete Steine vor ihm stehen.
    def moertel(tief, hoch, saat, teil, innen=0, aussen=0, ohne=()):
        s = Stein(tief, hoch, saat, .005, ohne)
        for seite, mass in ((0, innen), (1, aussen)):
            if mass:
                s.brich_kante(1, seite, 2, 1, mass)
        s.kante[:] = 0
        s.p += .0020 * np.stack([rauschen(s.roh, 36, saat + a, 2) for a in range(3)], -1)
        steine.append((s, teil, 1))

    moertel((0, WAND_INNEN + .010, SOCKEL - .02), (math.tau * BOGEN, WAND_AUSSEN - .026, LAGER + .006), 800, 1,
            ohne=((0, 0), (0, 1), (2, 0), (2, 1)))
    for nr, grad in enumerate(DECKFUGEN[:-1]):
        moertel((bogen(grad) - .014, DECK_INNEN + .010, LAGER), (bogen(grad) + .014, DECK_AUSSEN - .011, DECKE - .009),
                820 + nr, 2, .030, .018)
    for nr, grad in enumerate(SOCKELFUGEN[:-1]):
        weit = min(SOCKELWEITE[nr], SOCKELWEITE[nr - 1])
        moertel((bogen(grad) - .016, 1.20, FUSS - .01), (bogen(grad) + .016, weit - .011, SOCKEL - .018), 840 + nr, 0, 0, .022)

    for s, teil, _ in steine:
        if teil == 2:
            s.p[:, 2] -= senke(s.roh[:, 0] / BOGEN, s.roh[:, 1]) * stufe(.82, .92, s.roh[:, 2])
    return steine


def faerbe(p, normale, s, teil, fuge, pfosten):
    """Farbe (sRGB) und Rauheit je Punkt, dazu der Bewuchs."""
    z, r, phi = p[:, 2], np.hypot(p[:, 0], p[:, 1]), np.arctan2(-p[:, 1], p[:, 0])
    roh, zufall = s.roh, np.random.RandomState(s.saat)
    fleck, fein = rauschen(p, 6, 70, 3), rauschen(p, 34, 71, 2)

    # Warm graubeiger Sandstein, jeder Block aus einer etwas anderen Bank
    ton, rot, hell = zufall.uniform(0, 1), zufall.uniform(0, .7), zufall.uniform(.70, 1.10)
    grund = farbton("aa906e") * (1 - ton) + farbton("9f917e") * ton
    f = np.tile((grund + (farbton("aa8a62") - grund) * rot) * hell, (len(p), 1))
    f = mische(f, farbton("bda687"), .42 * stufe(-.1, .6, rauschen(p, 2.6, 60 + s.saat, 3)))
    f = mische(f, farbton("7a694f"), .52 * stufe(0, .6, rauschen(p, 3.7, 61 + s.saat, 3)))
    f *= (1 + .13 * rauschen(p, 24, 64 + s.saat, 3) + .06 * rauschen(p, 85, 65 + s.saat, 2))[:, None]
    lager = roh[:, 2] + zufall.uniform(-.2, .2) * roh[:, 0] + .06 * rauschen(roh, 1.7, 62 + s.saat, 2)
    ader = stufe(.45, 1., np.sin(lager * 105 + 9 * ton)) * stufe(-.1, .5, rauschen(roh, 2.2, 63 + s.saat, 3))
    f = mische(f, farbton("97713f"), .50 * ader)
    f = mische(f, farbton("7b705c"), .50 * stufe(-.25, .5, rauschen(p, 5.5, 66, 3)) * (1 - s.bruch))
    f = mische(f, farbton("4a3c2a"), .68 * s.tiefe * (1 - s.bruch))
    f = mische(f, farbton("b09a72"), .40 * s.alt)
    f = mische(f, farbton("c4b38f"), .45 * stufe(.05, .4, s.kante) * (.7 + .5 * rauschen(p, 24, 67, 2)))
    f = mische(f, farbton("c3aa7d"), .55 * s.bruch)
    rau = .88 + .05 * rauschen(p, 17, 68, 2) - .07 * stufe(.1, .5, s.kante)

    # Mörtel ist hell und stumpf. Nur stellenweise ist er dunkel ausgewaschen.
    moertel = np.maximum(fuge, pfosten)
    f = mische(f, farbton("94876d"), .85 * moertel)
    f = mische(f, farbton("55472f"), .70 * moertel * stufe(-.25, .35, rauschen(p, 4.5, 73, 2)))
    rau += .04 * moertel

    # Oben auf den Decksteinen: innen blank vom Seil und von den Händen, in der Mulde hell gescheuert
    auflage = (teil == 2) * stufe(.85, .92, z)
    blank = auflage * stufe(1.27, 1.15, r + .035 * fleck) * (1 - moertel)
    f = mische(f, farbton("c0af8d"), .50 * blank)
    rau -= .16 * blank
    griff = auflage * stufe(.10, .75, mulde(phi) + .16 * fleck) * (1 - .7 * moertel)
    f = mische(f, farbton("cfc2a4"), .72 * griff)
    rau -= .27 * griff
    staub = auflage * (1 - blank) * (1 - griff) * (.35 + .65 * stufe(-.2, .4, rauschen(p, 7, 78, 3)))
    f = mische(f, farbton("6f624d"), .55 * staub)
    # Helle Flechten, wo selten jemand hinfasst
    flechte = stufe(.42, .54, rauschen(p, 11, 82, 3)) * (1 - blank) * (1 - griff) * np.maximum(auflage, .5 * (teil == 0))
    f = mische(f, farbton("aeac92"), .50 * flechte)

    aussen, innen = r > 1.40, (r < 1.27) & (z < .915)
    steil = np.abs(normale[:, 2]) < .8

    # Regenfahnen unter der Kante der Decksteine, stellenweise
    faden = rauschen(p * np.array((1, 1, .05)), 22, 72, 3)
    regen = aussen * (teil == 1) * steil * stufe(.08, .55, faden + .3 * fleck) * stufe(.42, .78, z)
    f = mische(f, farbton("73654f"), .42 * regen)

    # Erdspritzer am Fuß: ein dünner Schleier, darin einzelne Tropfen
    schleier = aussen * stufe(.34, .04, z + .13 * fleck) * (teil < 2)
    spritzer = aussen * steil * stufe(.45, .56, rauschen(p, 38, 79, 2)) * stufe(.46, .18, z + .10 * fleck) * (z > .16)
    f = mische(f, farbton("5d4b34"), .68 * schleier * (.8 + .5 * fein))
    f = mische(f, farbton("534029"), .62 * spritzer)
    winkel = (teil == 0) * (normale[:, 2] > .5) * stufe(1.515, 1.455, r + .012 * fleck)
    f = mische(f, farbton("5d4c37"), .60 * winkel)
    # Unter dem Pflaster steckt der Fuß in der Erde.
    f = mische(f, farbton("4b3b28"), .80 * (teil == 0) * aussen * stufe(.065, .0, z + .03 * fein + .02 * fleck))

    # Aus dem Eimer schwappt es über die Mulde nach außen: ein breiter Lauf, der sich nach unten auffasert.
    weg = (phi - MULDE) * r + .030 * rauschen(p, 3.4, 74, 3) + .016 * rauschen(p, 21, 81, 3)
    breit = .046 + .050 * stufe(.50, .92, z) + .045 * rauschen(p * np.array((1, 1, .45)), 11, 75, 3)
    spur = stufe(1.15, .72, np.abs(weg) / np.maximum(breit, .012)) * stufe(-.20, .10, faden + .25 * fein + .75 * stufe(.40, .92, z))
    kopf = stufe(.927, .895, z)
    spur *= aussen * steil * kopf * stufe(.10, .22, z)
    tropfen = np.zeros(len(p))
    for wo, dick, ende in ((-.170, .012, .56), (-.118, .008, .70), (.120, .014, .40), (.205, .008, .66)):
        lauf = np.exp(-((weg - wo - .010 * rauschen(p, 6, 76, 2)) / dick) ** 2)
        tropfen = np.maximum(tropfen, lauf * stufe(ende, ende + .10, z) * aussen * steil * kopf * stufe(-.5, .1, faden))
    lache = (teil == 0) * aussen * (z > .05) * stufe(.24, .08, np.abs(weg) + .16 * fleck) * .85
    nass = np.maximum.reduce((spur, .8 * tropfen, lache))
    # Innen tropft es vom Rand zurück in den Schacht.
    zurueck = innen * (teil > 0) * stufe(.17, .05, np.abs(weg) + .05 * fleck)
    # Feuchter Saum über dem Spiegel, nach oben unregelmäßig ausklingend
    saum = innen * stufe(WASSER + .095, WASSER + .035, z - .022 * fleck - .012 * fein - .020 * faden)
    f = mische(f, farbton("43382a"), .70 * nass)
    f = mische(f, farbton("5a5040"), .62 * zurueck)
    f = mische(f, farbton("494634"), .80 * saum)
    f = mische(f, farbton("434b2c"), .50 * saum * stufe(-.2, .4, fleck))
    rau = rau + (.40 + .06 * fein - rau) * np.clip(np.maximum.reduce((nass, .8 * zurueck, .9 * saum)), 0, 1)

    # Moos sitzt nur vereinzelt in geschützten Fugen: auf der Seite, die der Dachschatten feucht hält, und am Fuß.
    schatten = .5 - .5 * np.cos(phi - MULDE)
    schutz = np.maximum.reduce((
        .62 * moertel * (teil > 0) * aussen * (.55 + .45 * schatten), .58 * winkel, .70 * moertel * (teil == 0) * stufe(.10, .16, z),
        .55 * saum * (z > WASSER)))
    moos = stufe(.56, .80, schutz + .62 * rauschen(p, 7, 77, 3) + .16 * fein) * (1 - .8 * nass) * (1 - auflage * .7)
    f = mische(f, farbton("50532f"), .80 * moos)
    f = mische(f, farbton("74773f"), .50 * moos * stufe(-.1, .6, rauschen(p, 60, 80, 2)))
    rau += .05 * moos
    return np.clip(f, .20, .84), np.clip(rau, .34, .96), moos


def baue_fein(bpy):
    stein = werkstoff(bpy, "Sandstein", 330, .0011, .30)
    objekte = []
    for nr, (s, teil, fuge) in enumerate(feine_steine()):
        ort, rand = am_pfosten(biege(s.p))
        if teil == 0:
            rand = rand * 0
        objekt = neues_netz(bpy, f"stein{nr}", ort, s.vierecke)
        objekte.append(male(objekt, stein, lambda n: faerbe(ort, n, s, teil, np.full(len(ort), float(fuge)), rand)))
    return objekte


# --- Grobes Modell ----------------------------------------------------------------------------

class Spalte:
    """Eine Spalte des groben Rings: Winkel oder fester Abstand `quer` von der Pfostenachse."""

    def __init__(self, phi, stein=0, tief=0., quer=None, klemme=False):
        self.phi, self.stein, self.tief, self.quer, self.klemme = phi, stein, tief, quer, klemme

    def ort(self, r):
        """Winkel, Ort in der Ebene bei Halbmesser r."""
        phi = self.phi
        if self.quer is not None:
            phi += math.asin(self.quer / r)
        x, y = r * math.cos(phi), r * math.sin(phi)
        if self.klemme and abs(x) > PFOSTEN[0] + .005:
            x = math.copysign(PFOSTEN[0] + .005, x)
        return phi, x, -y


def spalten(fugen, schritt, rinne, rand, extra=(), ausnehmen=True):
    """Spalten eines Rings von 0 bis 2 pi. An jeder Fuge eine Rinne, hinter den Pfosten die Aussparung."""
    fugen = np.radians(fugen)
    liste = []
    zahl = len(fugen) - 1
    halb = math.asin((PFOSTEN_BREIT + .012) / DECK_INNEN)
    for k in range(zahl):
        a, b = fugen[k], fugen[k + 1]
        pfosten_a, pfosten_b = ausnehmen and k in (0, zahl_halb(fugen)), ausnehmen and k + 1 in (zahl, zahl_halb(fugen))
        if rinne:
            liste.append(Spalte(a, k, rinne, klemme=pfosten_a))
        if pfosten_a:
            liste += [Spalte(a, k, quer=q, klemme=q < .105) for q in ((rand, .104, .106) if rinne else (0, .104, .106))]
        elif rinne:
            liste.append(Spalte(a + rand / BOGEN, k))
        else:
            liste.append(Spalte(a, k))
        von = a + (halb if pfosten_a else rand / BOGEN if rinne else 0)
        bis = b - (halb if pfosten_b else rand / BOGEN if rinne else 0)
        n = max(1, math.ceil((bis - von) / schritt - 1e-6))
        mitten = [von + (bis - von) * i / n for i in range(0 if pfosten_a else 1, n + (1 if pfosten_b else 0))]
        eigene = [w for w in extra if a < w < b]
        mitten = sorted([m for m in mitten if all(abs(m - w) > schritt * .45 for w in eigene)] + eigene)
        liste += [Spalte(m, k) for m in mitten]
        if pfosten_b:
            liste += [Spalte(b, k, quer=-q, klemme=q < .105) for q in ((.106, .104, rand) if rinne else (.106, .104))]
        elif rinne:
            liste.append(Spalte(b - rand / BOGEN, k))
    liste.append(Spalte(fugen[-1], 0, rinne, klemme=ausnehmen))
    return liste


def zahl_halb(fugen):
    """Nummer der Fuge auf der Achse des zweiten Pfostens."""
    return int(np.argmin(np.abs(np.asarray(fugen) - math.pi)))


class Netz:
    """Sammelt die Ringe des groben Modells. Punkte an gleicher Stelle werden je Ring zusammengelegt."""

    def __init__(self):
        self.punkte, self.flaechen, self.uv, self.gruppe, self.streifen = [], [], [], [], []

    def ring(self, spalten_, profil, dichte=1.):
        """`profil(spalte)` gibt Punkte (r, z) vom äußeren unteren zum inneren unteren Ende."""
        nummern, gitter = {}, []
        for spalte in spalten_:
            reihe = []
            for r, z in profil(spalte):
                phi, x, y = spalte.ort(r)
                platz = (round(x, 6), round(y, 6), round(z, 6))
                if platz not in nummern:
                    nummern[platz] = len(self.punkte)
                    self.punkte.append((x, y, z))
                reihe.append((nummern[platz], phi))
            gitter.append(reihe)
        # Höhe im Kartenstreifen: mittlere Länge des Profils
        orte = np.array([[self.punkte[k] for k, _ in reihe] for reihe in gitter])
        frei = np.array([not s.klemme for s in spalten_])
        laenge = np.median(np.linalg.norm(np.diff(orte[frei], axis=1), axis=2), 0)
        lauf = np.concatenate(((0,), np.cumsum(laenge)))
        nummer = len(self.streifen)
        self.streifen += [(lauf[-1], dichte)] * 2
        mitte = min(range(len(spalten_)), key=lambda j: abs(spalten_[j].phi - math.pi) + abs(spalten_[j].quer or 0))
        for j in range(len(spalten_) - 1):
            haelfte = int(j >= mitte)
            wand = spalten_[j].klemme != spalten_[j + 1].klemme
            for i in range(len(lauf) - 1):
                ecken = []
                for ii, jj in ((i, j + 1), (i, j), (i + 1, j), (i + 1, j + 1)):
                    k, phi = gitter[jj][ii]
                    if k not in [e[0] for e in ecken]:
                        ecken.append((k, 1 - (phi - math.pi * haelfte) / math.pi, lauf[ii]))
                if len(ecken) < 3:
                    continue
                self.flaechen.append([e[0] for e in ecken])
                self.uv.append([(nummer + haelfte, u, v) for _, u, v in ecken])
                self.gruppe.append(len(self.flaechen) if wand else -1)


def grobes_netz():
    netz = Netz()
    schritt = math.radians(5)

    sockel = spalten(SOCKELFUGEN, math.radians(6.5), .012, .014, (math.pi,), ausnehmen=False)

    def sockelprofil(s):
        weit = SOCKELWEITE[s.stein] if not s.tief else min(SOCKELWEITE[s.stein], SOCKELWEITE[s.stein - 1])
        oben = SOCKEL + (SOCKELHOEHE[s.stein] if not s.tief else min(SOCKELHOEHE[s.stein], SOCKELHOEHE[s.stein - 1]))
        t = s.tief
        return [(weit - t, FUSS), (weit - t, oben - .024), (weit - .008 - .8 * t, oben - .008 - .6 * t), (weit - .025 - .3 * t, oben - t), (PFOSTEN[0] - .01, oben - t)]
    netz.ring(sockel, sockelprofil)

    wand = spalten((0, 180, 360), schritt, 0, 0)
    netz.ring(wand, lambda s: [(WAND_AUSSEN, SOCKEL - .025), (WAND_AUSSEN, LAGER + .014)])

    # An der Griffmulde stehen die Spalten dichter, damit ihre Senke im Umriss bleibt.
    extra = [MULDE + w / BOGEN for w in (-.13, -.095, -.06, 0, .06, .095, .13)]
    deck = spalten(DECKFUGEN, schritt, .009, .013, extra)

    def deckprofil(s):
        a, t = s.stein, s.tief
        nachbar = s.stein - 1 if t else s.stein
        weit = DECK_AUSSEN + min(DECKWEITE[a], DECKWEITE[nachbar])
        oben = DECKE + min(DECKHOEHE[a], DECKHOEHE[nachbar])
        kante = max(.022, float(scharte(s.phi)))
        ecke = kante * (.30 + .20 * float(stufe(.022, .034, kante)))
        # Orte und Richtung nach innen, in die die Rinne einschneidet
        linie = (
            (WAND_AUSSEN - .025, LAGER, 0, 0), (weit - .012, LAGER, -.4, .4), (weit, LAGER + .012, -1, 0),
            (weit, oben - kante, -1, 0), (weit - ecke, oben - ecke, -.7, -.7), (weit - kante, oben, 0, -1),
            (1.32, oben, 0, -1),
            (DECK_INNEN + .034, oben, 0, -1), (DECK_INNEN + .010, oben - .010, .7, -.7), (DECK_INNEN, oben - .034, 1, 0),
            (DECK_INNEN, LAGER + .010, 1, 0), (DECK_INNEN + .010, LAGER, .4, .4), (WAND_INNEN + .025, LAGER, 0, 0))
        punkte = []
        for r, z, dr, dz in linie:
            z -= float(senke(s.phi, r) * stufe(.82, .92, z))
            punkte.append((r + dr * t, z + dz * t))
        return punkte
    netz.ring(deck, deckprofil)

    # Schachtwand: über dem Wasser volle Dichte, darunter nur ein schmaler Streifen
    schacht = [Spalte(w) for w in np.linspace(0, math.tau, 73)]
    knick = WASSER - .025
    netz.ring(schacht, lambda s: [(WAND_INNEN, LAGER + .012), (WAND_INNEN, knick)])
    netz.ring(schacht, lambda s: [(WAND_INNEN, knick), (WAND_INNEN, FUSS)], .12)
    return netz


def baue_grob(bpy):
    n = grobes_netz()
    # Karte: jeder Ring liegt in zwei Hälften als waagrechter Streifen über die ganze Breite. Die Nähte sitzen
    # hinter den Pfosten. Angaben in Pixeln der 2048er Karte, zwischen den Streifen bleiben 32 frei.
    seite, rand, luecke = 2048, 16, 32
    platz = seite - 2 * rand - luecke * (len(n.streifen) - 1)
    mass = platz / sum(laenge * dichte for laenge, dichte in n.streifen)
    beginn = [rand]
    for laenge, dichte in n.streifen[:-1]:
        beginn.append(beginn[-1] + laenge * dichte * mass + luecke)

    netz = bpy.data.meshes.new("dorfbrunnen")
    netz.from_pydata(n.punkte, [], n.flaechen)
    netz.update(calc_edges=True)
    netz.shade_smooth()
    karte = netz.uv_layers.new(name="uv")
    karte.data.foreach_set("uv", np.array([
        ((rand + u * (seite - 2 * rand)) / seite, (beginn[k] + v * n.streifen[k][1] * mass) / seite)
        for ecken in n.uv for k, u, v in ecken], np.float32).ravel())
    objekt = bpy.data.objects.new("dorfbrunnen", netz)
    bpy.context.scene.collection.objects.link(objekt)

    # Große Flächen bestimmen die Normale ihrer Ecken. Die Wände der Pfostenaussparung behalten ihre eigene.
    summen = {}
    for f, gruppe in zip(netz.polygons, n.gruppe):
        for v in f.vertices:
            summen[v, gruppe] = summen.get((v, gruppe), 0) + np.array(f.normal) * f.area
    netz.normals_split_custom_set([
        tuple(summe / np.linalg.norm(summe)) for f, gruppe in zip(netz.polygons, n.gruppe) for v in f.vertices
        for summe in (summen[v, gruppe],)])
    return objekt


def baue(bpy):
    return baue_fein(bpy), baue_grob(bpy)
