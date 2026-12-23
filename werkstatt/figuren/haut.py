"""Malt Haut auf die Texturfläche: Farbe, Höhe in Millimetern und Rauheit.

Alle Orte stehen in Millimetern der gemeinsamen Kopfform: x zur Seite, y nach oben ab Augenmitte, z nach vorn.
"""

from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from karte import glocke, rauschen, stufe, wolken


@dataclass
class Haut:
    ton: tuple                  # Grundton in linearen Werten
    rot: float = 1.             # Durchblutung an Wangen, Nase, Ohren
    sonne: float = .5           # Bräune von der Arbeit im Freien
    falten: float = 0.          # 0 jung bis 1 alt
    sommersprossen: float = 0.
    adern: float = 0.
    flecken: float = 0.         # Altersflecken
    lippe: tuple = (.42, .16, .13)
    brauen: tuple = (.10, .06, .035)
    brauen_dichte: float = 1.
    haar: tuple = (.10, .06, .035)
    bart: str = ""              # "", "stoppeln", "voll", "spitz", "lang"
    bartfarbe: tuple = (.10, .06, .035)
    grau: float = 0.
    ansatz: float = 58.         # Höhe des Haaransatzes in der Stirnmitte
    glatze: float = 0.
    spuren: dict = field(default_factory=dict)  # Mehl, Ruß, Blau


HELL, MITTEL, DUNKEL = (.60, .355, .245), (.53, .30, .20), (.44, .235, .15)
BLOND, BRAUN, DUNKELBRAUN, GRAU, ROT = (.24, .145, .07), (.10, .058, .03), (.042, .025, .016), (.30, .28, .25), (.20, .075, .028)

HAUT = {
    "agnes": Haut((.57, .335, .23), rot=1.3, sonne=.45, falten=.52, sommersprossen=.4, adern=.7, flecken=.15, brauen=(.12, .07, .038), brauen_dichte=.85, haar=BRAUN, lippe=(.44, .155, .125), spuren={"mehl": .5}, ansatz=52),
    "jakob": Haut(MITTEL, rot=1.15, sonne=.7, falten=.45, adern=.3, brauen=BRAUN, brauen_dichte=1.25, haar=BRAUN, bart="voll", bartfarbe=BRAUN, grau=.08, spuren={"russ": .45}),
    "konrad": Haut((.56, .33, .235), rot=1.1, sonne=.3, falten=1., adern=.8, flecken=.8, brauen=(.27, .25, .22), brauen_dichte=1.2, haar=GRAU, bart="stoppeln", bartfarbe=(.34, .32, .29), grau=.7, lippe=(.36, .16, .13), ansatz=70),
    "elsbeth": Haut(MITTEL, rot=1.05, sonne=.85, falten=.85, adern=.55, flecken=.65, sommersprossen=.2, brauen=(.17, .14, .11), haar=(.2, .17, .14), grau=.5, lippe=(.38, .16, .125), ansatz=52),
    "veit": Haut(MITTEL, rot=.95, sonne=.8, falten=.16, sommersprossen=.3, brauen=(.13, .075, .035), brauen_dichte=1.1, haar=(.14, .08, .038), bart="stoppeln", bartfarbe=(.13, .075, .035)),
    "lene": Haut((.63, .375, .265), rot=1., sonne=.2, sommersprossen=.8, brauen=(.12, .06, .03), haar=(.12, .055, .026), lippe=(.47, .17, .14), spuren={"blau": .5}, ansatz=52),
    "maedchen": Haut((.64, .385, .275), rot=1.4, sonne=.25, sommersprossen=.35, brauen=(.2, .12, .06), brauen_dichte=.7, haar=BLOND, lippe=(.48, .19, .16), ansatz=52),
    "bub": Haut((.60, .35, .245), rot=1.35, sonne=.5, sommersprossen=.75, brauen=(.16, .09, .045), brauen_dichte=.75, haar=(.17, .095, .045), lippe=(.45, .18, .15), spuren={"russ": .3}),
    "apollonia": Haut(HELL, rot=1.75, sonne=.2, falten=.5, adern=.9, brauen=(.14, .10, .07), haar=(.17, .15, .13), grau=.4, lippe=(.44, .15, .125), ansatz=52),
    "veltin": Haut(HELL, rot=.75, sonne=.15, falten=.22, brauen=DUNKELBRAUN, brauen_dichte=.95, haar=DUNKELBRAUN, bart="spitz", bartfarbe=DUNKELBRAUN),
    "jodok": Haut((.59, .35, .25), rot=1.4, sonne=.1, falten=.6, adern=.9, flecken=.5, brauen=(.33, .31, .28), haar=(.45, .43, .4), grau=.9, ansatz=100, glatze=1),
    "utz": Haut(DUNKEL, rot=1.25, sonne=1.2, falten=1.15, adern=.7, flecken=.7, brauen=(.30, .28, .25), brauen_dichte=1.35, haar=GRAU, bart="lang", bartfarbe=(.33, .31, .28), grau=.75, lippe=(.33, .14, .11), ansatz=72),
    "caspar": Haut((.55, .32, .215), rot=.9, sonne=.4, falten=.38, brauen=DUNKELBRAUN, brauen_dichte=1.7, haar=DUNKELBRAUN, bart="voll", bartfarbe=DUNKELBRAUN),
}


def kurvenabstand(x, y, punkte):
    """Kleinster Abstand zu einem Linienzug und der Weg entlang der Linie von 0 bis 1."""
    q = np.array(punkte, float)
    t = np.linspace(0, len(q) - 1, 24)
    linie = np.column_stack([ndimage.gaussian_filter1d(np.interp(t, np.arange(len(q)), q[:, k]), 1.6, mode="nearest") for k in (0, 1)])
    bereich = (x > linie[:, 0].min() - 12) & (x < linie[:, 0].max() + 12) & (y > linie[:, 1].min() - 12) & (y < linie[:, 1].max() + 12)
    d, weg = np.full(x.shape, 99., np.float32), np.zeros(x.shape, np.float32)
    for k in range(len(linie) - 1):
        a, b = linie[k], linie[k + 1]
        v = b - a
        f = np.clip(((x[bereich] - a[0]) * v[0] + (y[bereich] - a[1]) * v[1]) / (v @ v + 1e-9), 0, 1)
        e = np.hypot(x[bereich] - a[0] - f * v[0], y[bereich] - a[1] - f * v[1])
        besser = e < d[bereich]
        d[bereich] = np.where(besser, e, d[bereich])
        weg[bereich] = np.where(besser, (k + f) / (len(linie) - 1), weg[bereich])
    return d, weg


# Falten: Linienzug, Tiefe in mm, halbe Breite in mm, ab welchem Alterswert. Je Seite gespiegelt, wenn `beide`.
def faltenzug(wurf):
    w = lambda k: wurf.normal() * k
    aus = []
    for h in (24, 32.5, 40, 48):  # Stirn
        aus.append(([(-44 + w(3), h - 5 + w(1)), (-26, h + 1 + w(1)), (-9, h - 1 + w(.8)), (9, h - .5 + w(.8)), (26, h + 1 + w(1)), (44 + w(3), h - 5 + w(1))], .40, 1.25, .22, False))
    aus.append(([(5.5, 9), (4.4 + w(.5), 16), (5.6, 23)], .42, 1.1, .3, True))        # Zornesfalte
    for k, (dy, l) in enumerate([(7, 13), (1.5, 15), (-4, 14), (-9.5, 11)]):          # Krähenfüße
        aus.append(([(46, dy * .35 + 1), (46 + l * .5, dy * .8 + w(.5)), (46 + l, dy * 1.35 + w(1))], .33, .85, .24, True))
    aus.append(([(16, -7), (24, -11.5), (34, -11.5), (43, -7)], .30, 1.2, .12, True))  # unter dem Auge
    aus.append(([(19, -12), (28, -17.5), (39, -17), (48, -11)], .26, 1.4, .55, True))
    aus.append(([(17, -31), (24, -41), (30, -54), (32, -66)], .62, 1.9, .16, True))    # Nase zu Mund
    aus.append(([(29, -69), (30.5, -78), (29, -88)], .42, 1.5, .5, True))              # Mundwinkel
    aus.append(([(-15, -82), (0, -79.5), (15, -82)], .34, 1.7, .4, False))             # über dem Kinn
    aus.append(([(40, -28), (48, -40), (50, -56), (46, -70)], .30, 1.4, .8, True))     # Wange
    aus.append(([(56, -22), (62, -36), (62, -52)], .26, 1.3, .9, True))
    for h in (-122, -136, -150):                                                       # Hals
        aus.append(([(-50, h + 9), (-20, h + w(1)), (20, h + w(1)), (50, h + 9)], .38, 1.6, .28, False))
    for x in (-10, -6.4, -3, 3.2, 6.8, 10.4):                                          # Oberlippe
        aus.append(([(x * 1.15, -49 + w(.6)), (x, -58)], .17, .55, .7, False))
    return aus


def striche(n, punkte2, richtung, laenge, breite, ton, deckung, wurf, bild, texel):
    """Malt einzelne Haare als gebogene Striche. `punkte2` in Texeln, `richtung` in Bogenmaß im Bild (y nach unten)."""
    from PIL import Image, ImageDraw
    k = 2
    maske = Image.new("L", (n * k, n * k))
    stift = ImageDraw.Draw(maske)
    for (x, y), w, l in zip(punkte2, richtung, laenge):
        l = l / texel
        bogen = wurf.normal() * .22
        p = [(x, y)]
        for s in range(1, 4):
            a = w + bogen * s / 3
            p.append((p[-1][0] + np.cos(a) * l / 3, p[-1][1] + np.sin(a) * l / 3))
        hell = int(255 * np.clip(.62 + .3 * wurf.normal(), .25, 1))
        stift.line([(a * k, b * k) for a, b in p], fill=hell, width=max(1, round(breite / texel * k)))
    m = np.asarray(maske.resize((n, n), Image.LANCZOS), np.float32) / 255
    a = (m * deckung)[..., None]
    farbe = ton if np.ndim(ton) == 3 else np.array(ton, np.float32)
    return bild * (1 - a) + farbe * a, m


def male(name, flaeche, ort, ring, lidring, kopfhaut):
    """`ort` in mm, `ring` und `lidring` Netzringe um Mund und Lid, `kopfhaut` Tiefe in den Mund- und Augeninseln."""
    h, n = HAUT[name], flaeche.n
    wurf = np.random.default_rng(sum(map(ord, name)) * 77)
    saat = int(wurf.integers(1 << 20))
    x, y, z = ort[..., 0], ort[..., 1], ort[..., 2]
    u = np.abs(x)
    q = ort + saat % 997
    fein, mittel, grob = wolken(q / 3.1, 3, 1), wolken(q / 11, 3, 2), wolken(q / 34, 2, 3)
    vorn = stufe(15, 55, z)
    haut = kopfhaut == 0

    # Bereiche des Gesichts
    wange = glocke(np.hypot((u - 45) / 1.2, (y + 29)), 20) * stufe(25, 60, z)
    nase = glocke(np.hypot(x * 1.1, (y + 34)), 14) * stufe(80, 100, z)
    fluegel = glocke(np.hypot(u - 16, y + 37), 6.5) * stufe(75, 90, z)
    ohr = stufe(71, 78, u) * glocke(y + 8, 34) * (1 - stufe(20, 40, z))
    kinn = glocke(np.hypot(x, y + 95), 14) * stufe(50, 80, z)
    stirn = glocke(np.hypot(x * .7, y - 38), 26) * vorn
    lidfeld = np.clip(1 - np.hypot((u - 31) / 21, (y + 1) / 13), 0, 1) * stufe(40, 60, z)
    unterlid = glocke(np.hypot((u - 29) / 1.7, y + 12), 6) * stufe(40, 60, z)
    lippe = (1 - stufe(4.9, 6.3, ring + .55 * fein)) * np.where(y > -62, 1 - stufe(4.1, 5.3, ring + .5 * fein), 1)
    lippe = np.where(haut & (u < 33), lippe * (1 - .55 * stufe(20, 29, u)), 0)
    unterkinn = stufe(-100, -122, y)

    # Farbe: Blut und Bräune getrennt, dann gemischt
    rot = h.rot * (.36 * wange + .40 * nase + .30 * fluegel + .55 * ohr + .20 * kinn + .08 * stirn)
    rot = rot * (1 + .35 * mittel + .25 * fein) + .10 * grob + .09 * mittel + .05 * fein
    braun = h.sonne * (.32 * stirn + .3 * nase + .28 * wange + .22 * stufe(-100, 0, y)) * (1 + .3 * grob) + .07 * grob + .05 * mittel - .1 * unterkinn
    farbe = np.array(h.ton, np.float32) * np.ones(ort.shape, np.float32)
    farbe = farbe * np.exp(-np.clip(rot, -.4, 2)[..., None] * np.array([.05, .52, .46], np.float32))
    farbe = farbe * np.exp(-np.clip(braun, -.4, 2)[..., None] * np.array([.30, .52, .72], np.float32))
    # Stirn und Mundpartie etwas gelblicher, Lider dünn und bläulich-rot
    farbe *= 1 + (glocke(np.hypot(x * .8, y + 62), 20) * vorn * (1 - lippe))[..., None] * np.array([.0, .03, -.03], np.float32)
    lid_tiefe = np.clip(.75 * lidfeld + (.4 + .55 * h.falten) * unterlid, 0, 1)[..., None]
    farbe *= np.exp(-lid_tiefe * np.array([.16, .30, .20], np.float32))
    rand = (1 - stufe(.3, 1.7, lidring)) * haut
    farbe = farbe * (1 - .55 * rand[..., None]) + np.array([.40, .17, .13], np.float32) * .55 * rand[..., None]
    # Feine Adern: schmale Täler im Rauschen
    ader = np.clip(1 - np.abs(rauschen(q / 4.2 + mittel[..., None] * 1.5, 11)) * 14, 0, 1) * (wange + 1.1 * fluegel + .7 * nase) * h.adern
    farbe *= np.exp(-ader[..., None] * np.array([.05, .42, .36], np.float32))
    # Sommersprossen, Altersflecken, Muttermale
    flaeche_punkte = np.argwhere(flaeche.belegt & haut)
    def tupfen(anzahl, bereich, groesse, ton):
        nonlocal farbe
        gewicht = bereich[flaeche_punkte[:, 0], flaeche_punkte[:, 1]]
        if anzahl < 1 or gewicht.sum() <= 0:
            return
        wahl = flaeche_punkte[wurf.choice(len(flaeche_punkte), int(anzahl), p=gewicht / gewicht.sum())]
        mitte, r = ort[wahl[:, 0], wahl[:, 1]], groesse * wurf.uniform(.5, 1.5, int(anzahl))
        d, k = cKDTree(mitte).query(ort[flaeche.belegt], distance_upper_bound=groesse * 3)
        gut = np.isfinite(d)
        wert = np.zeros(len(d), np.float32)
        kraft = wurf.uniform(.35, 1, int(anzahl))
        wert[gut] = (1 - stufe(.25, 1.25, d[gut] / r[k[gut]] + .3 * fein[flaeche.belegt][gut])) * kraft[k[gut]]
        bild = np.zeros((n, n), np.float32)
        bild[flaeche.belegt] = wert
        farbe = farbe * np.exp(-flaeche.fuelle(bild)[..., None] * np.array(ton, np.float32))
    tupfen(900 * h.sommersprossen, (wange + .9 * nase + .35 * stirn + .25 * glocke(np.hypot(x, y + 12), 22)) * (1 - lidfeld), .75, (.26, .5, .62))
    tupfen(30 * h.flecken, stirn + stufe(48, 62, u) * vorn + .25 * wange, 2.1, (.13, .24, .3))
    tupfen(5, stufe(-90, -20, y) * vorn + .3, .85, (.9, 1.25, 1.3))

    # Schatten unter dem Kiefer und hinter den Wangen. Er ist gemalt, weil Schattenkarte und Kontaktabsenkung dort zu grob sind.
    kehle = stufe(-88, -122, y + .10 * u) * (1 - .45 * stufe(-140, -190, y)) + .45 * stufe(62, 78, u) * stufe(30, 0, z) * stufe(10, -30, y)
    farbe *= np.exp(-np.clip(kehle, 0, 1)[..., None] * np.array([.50, .68, .74], np.float32))
    # Ebenso der weiche Schatten unter Hut, Haube und Tuch.
    if name not in ("lene", "maedchen", "bub", "jodok"):
        krempe = np.clip(stufe(20, 52, y) * stufe(0, 30, z) + .5 * stufe(46, 66, u) * stufe(-10, 25, y), 0, 1)
        farbe *= np.exp(-krempe[..., None] * np.array([.80, 1.0, 1.08], np.float32))

    # Lippen
    # Grundton nach dem Alter, dazu senkrechte Risse
    riss = np.clip(1 - np.abs(rauschen(np.stack([x / 1.15, y / 9, z / 9], -1) + saat % 91, 7)) * 3.2, 0, 1)
    lippenton = np.array(h.lippe, np.float32) * (1 + .13 * mittel + .1 * fein - .2 * riss * (.5 + h.falten))[..., None]
    farbe = farbe * (1 - .8 * lippe[..., None]) + lippenton * .8 * lippe[..., None]
    spalt = glocke(np.where(haut, ring, 0), 1.1) * (u < 33)
    farbe *= (1 - .45 * spalt)[..., None]

    # Höhe: Poren als Zellen auf der Haut, feine Linien, Falten
    belegt = flaeche.belegt
    keime = ort[belegt]
    keime = keime[wurf.choice(len(keime), min(len(keime), 90000), replace=False)]
    d, _ = cKDTree(keime).query(ort[belegt], k=2)
    zelle = np.zeros((n, n), np.float32)
    zelle[belegt] = np.clip((d[:, 1] - d[:, 0]) / .5, 0, 1)
    zelle = flaeche.fuelle(zelle)
    porenfeld = .35 + .8 * wange + 1.1 * nase + .9 * fluegel + .35 * stirn + .35 * kinn
    hoehe = -.040 * (1 - zelle) * porenfeld * (1 - .8 * lidfeld) * (1 - lippe) + .025 * fein + .05 * mittel * (.5 + h.falten)
    hoehe -= .13 * riss * lippe
    alt = np.zeros((n, n), np.float32)
    for punkte, tiefe, breite, ab, beide in faltenzug(wurf):
        kraft = tiefe * np.clip((h.falten - ab) / (1.05 - ab), 0, 1.15)
        if kraft <= 0:
            continue
        for seite in ((1, -1) if beide else (1,)):
            d, weg = kurvenabstand(x * seite + .5 * mittel, y + .8 * mittel, punkte)
            ende = stufe(0, .22, weg) * stufe(1, .7, weg) * vorn * haut
            f = breite * (.8 + .3 * h.falten)
            hoehe += kraft * ende * (-np.exp(-(d / f) ** 2) + .42 * np.exp(-((d - 2 * f) / (1.3 * f)) ** 2))
            alt += kraft * ende * np.exp(-(d / (f * .9)) ** 2)
    if h.falten > .4:  # knittrige Haut um Augen und am Hals
        knitter = np.clip(1 - np.abs(rauschen(q / np.array([3.4, 1.7, 3.4]), 19)) * 3, 0, 1)
        feld = (lidfeld + .8 * unterlid + .6 * unterkinn + .5 * glocke(np.hypot(u - 54, y), 14)) * (h.falten - .3)
        hoehe -= .16 * knitter * feld
        alt += .12 * knitter * feld
    farbe *= np.exp(-np.clip(alt, 0, .8)[..., None] * np.array([.42, .60, .60], np.float32))
    farbe *= np.exp(-(1 - zelle)[..., None] * (.09 * porenfeld * (1 - lippe))[..., None] * np.array([.6, 1, 1.05], np.float32))

    # Rauheit: Stirn, Nase, Lider und Lippen glänzen
    glanz = np.clip(.75 * nase + .6 * fluegel + .5 * stirn + .3 * kinn + .3 * wange + .35 * lidfeld, 0, 1)
    rauheit = .62 - .17 * glanz + .05 * mittel + .06 * fein + .07 * (1 - zelle)
    rauheit = rauheit * (1 - lippe) + (.42 + .08 * fein + .15 * riss) * lippe
    rauheit = np.where(rand > .3, .3, rauheit)

    farbe, hoehe, rauheit = _haare(h, flaeche, ort, farbe, hoehe, rauheit, wurf, dict(ring=ring, vorn=vorn, haut=haut, ohr=ohr, fein=fein, mittel=mittel))
    farbe, rauheit = _spuren(h.spuren, q, x, y, u, vorn, haut, farbe, rauheit, mittel, fein)

    zahn = kopfhaut == 3
    # Zehn sichtbare Zähne je Bogen, am Rand gelblich, mit dunklen Zwischenräumen
    zahnbreite = np.interp(u, [0, 8.6, 15, 22, 29, 40], [0, 1, 2, 3, 4, 5.4])
    luecke = glocke(np.abs(zahnbreite - np.round(zahnbreite)), .09)
    zahnton = np.array([.52, .43, .29], np.float32) * ((1 - .75 * luecke) * (1 + .08 * mittel) * (1 - .5 * stufe(12, 32, u)))[..., None]
    farbe = np.where(zahn[..., None], zahnton, farbe)
    farbe = np.where((kopfhaut == 4)[..., None], np.array([.42, .15, .12], np.float32) * np.clip(stufe(-5, 45, z), .1, 1)[..., None], farbe)
    rauheit = np.where(kopfhaut >= 3, .34, rauheit)
    # Mundraum feucht und dunkel nach hinten, Augenhöhle dunkel
    mund = kopfhaut == 1
    tief = np.clip(ring / 7, 0, 1)[..., None]
    farbe = np.where(mund[..., None], np.array([.34, .10, .085], np.float32) * (1 - .93 * tief), farbe)
    farbe = np.where((kopfhaut == 2)[..., None], np.array([.36, .15, .12], np.float32) * np.clip(1 - lidring / 3, .05, 1)[..., None], farbe)
    rauheit = np.where(mund, .3, rauheit)
    hoehe = np.where(haut, hoehe, 0)
    return np.clip(farbe, .004, .92), hoehe, np.clip(rauheit, .2, 1)


def _texelmass(flaeche, ort):
    """Millimeter je Texel und Bildrichtung von „oben“ (y) an jedem Texel."""
    dx, dy = np.gradient(ort, axis=1), np.gradient(ort, axis=0)
    return dx, dy


def _haare(h, flaeche, ort, farbe, hoehe, rauheit, wurf, m):
    n = flaeche.n
    x, y, z = ort[..., 0], ort[..., 1], ort[..., 2]
    u, haut, vorn = np.abs(x), m["haut"], m["vorn"]
    dx, dy = _texelmass(flaeche, ort)
    belegt = np.argwhere(flaeche.belegt & haut)

    def setze(feld, anzahl, weg, laenge, breite, ton, deckung):
        """`weg` liefert je Ort die Wuchsrichtung im Raum (x, y, z)."""
        nonlocal farbe
        g = np.clip(feld[belegt[:, 0], belegt[:, 1]], 0, None)
        if g.sum() <= 0:
            return np.zeros((n, n), np.float32)
        p = belegt[wurf.choice(len(belegt), int(anzahl), p=g / g.sum())]
        o, r = ort[p[:, 0], p[:, 1]], None
        r = weg(o)
        a, b = dx[p[:, 0], p[:, 1]], dy[p[:, 0], p[:, 1]]
        # Richtung im Raum auf die Bildachsen zerlegen
        aa, bb, ab = (a * a).sum(1), (b * b).sum(1), (a * b).sum(1)
        ra, rb, det = (r * a).sum(1), (r * b).sum(1), np.maximum(aa * bb - ab * ab, 1e-9)
        s, t = (ra * bb - rb * ab) / det, (rb * aa - ra * ab) / det
        texel = np.sqrt(np.median(aa))
        l = laenge * wurf.uniform(.6, 1.3, len(p))
        farbe, maske = striche(n, p[:, ::-1], np.arctan2(t, s) + wurf.normal(0, .16, len(p)), l, breite, ton, deckung, wurf, farbe, texel)
        return maske

    def feder(ton, grau, menge=.55):
        """Farbe je Texel mit grauen Haaren dazwischen."""
        t = np.array(ton, np.float32)
        misch = (rauschen(ort / 1.3, 41) > 1 - 2 * grau)[..., None] if grau else 0
        return t * (1 + menge * m["fein"])[..., None] * (1 - misch) + np.array([.42, .40, .37], np.float32) * misch

    # Brauen: dichter innen, schmal nach außen, Haare legen sich nach außen
    mitte = 15.2 + 5.2 * np.sin(np.clip((u - 12) / 40, 0, 1) * np.pi * .82) - 2.6 * stufe(38, 54, u)
    weite = np.interp(u, [11, 16, 34, 54], [3.0, 3.9, 3.1, 1.1])
    braue = np.exp(-np.abs((y - mitte) / weite) ** 3) * stufe(10, 15, u) * stufe(56, 47, u) * vorn
    farbe *= (1 - .30 * braue * min(1, h.brauen_dichte))[..., None]
    ab = lambda o: np.column_stack((np.sign(o[:, 0]) * np.interp(np.abs(o[:, 0]), [11, 20, 54], [.35, .9, .95]), np.interp(np.abs(o[:, 0]), [11, 20, 40, 54], [.9, .45, .0, -.35]) - .12 * (o[:, 1] - 18), np.full(len(o), -.2)))
    b = setze(braue, 1050 * h.brauen_dichte, ab, 6.2, .13, feder(h.brauen, h.grau), .92)
    hoehe += .10 * b

    # Haaransatz: eine Grenze rund um Stirn, Schläfe und Ohr, innen im Haar positiv (mm)
    uneben = 2.2 * m["mittel"] + 1.2 * m["fein"]
    stirnlinie = y - (h.ansatz - .0060 * u ** 2)
    schlaefe = (u - (60 - .6 * np.clip(58 - h.ansatz, -10, 10) + .10 * np.clip(y - 5, -30, 40))) * .9
    weich = 5.
    grenze = weich * np.logaddexp(stirnlinie / weich, np.minimum(schlaefe, (y + 14) * .8) / weich) + uneben
    hinten = stufe(12, -6, z)
    grenze = grenze * (1 - hinten) + np.minimum(y + 78 + uneben, 20) * hinten
    kopfhaar = stufe(-2, 7, grenze) * (1 - stufe(.05, .4, m["ohr"])) * haut
    if h.glatze:
        kopfhaar *= 1 - stufe(40, 58, y)
    farbe = farbe * (1 - .8 * kopfhaar[..., None]) + np.array(h.haar, np.float32) * .7 * .8 * kopfhaar[..., None]
    nach = lambda o: np.column_stack((np.sign(o[:, 0]) * .25, np.where(o[:, 1] > 45, .15, -.55), np.full(len(o), -.8)))
    setze(kopfhaar, 26000, nach, 11, .16, feder(h.haar, h.grau), .8)
    rauheit = rauheit * (1 - kopfhaar) + .62 * kopfhaar

    # Bart
    if h.bart:
        linie = -np.interp(u, [0, 22, 36, 58, 72], [80, 78, 57, 28, 6]) + 2.5 * m["mittel"]
        voll = stufe(11, -10, y - linie) * stufe(-126, -112, y) * stufe(-12, 6, z) * stufe(80, 72, u)
        fleck = glocke(np.hypot(x / 1.1, y + 82), 5.5)
        schnurr = stufe(-65, -61, y + .30 * u) * stufe(-46, -50.5, y + .24 * u) * stufe(35, 29, u) * (1 - .55 * glocke(u, 2.2)) * vorn
        frei = stufe(4.6, 6.0, m["ring"])
        if h.bart == "spitz":
            voll = np.clip(glocke(np.hypot(x / 1.05, (y + 98) / 1.2), 17) * 1.5, 0, 1) * stufe(-126, -112, y)
        feld = np.clip(voll + schnurr + fleck, 0, 1) * frei * haut * stufe(-10, 10, z)
        wuchs = lambda o: np.column_stack((np.sign(o[:, 0]) * np.where(o[:, 1] > -64, .75, .12), np.full(len(o), -.85), np.full(len(o), -.1)))
        if h.bart == "stoppeln":
            farbe *= np.exp(-(feld * .34)[..., None] * np.array([1.1, 1.0, .85], np.float32))
            s = setze(feld, 15000, wuchs, 1.5, .13, feder(h.bartfarbe, h.grau), .8)
            hoehe += .05 * s
        else:
            # Deckender Grund, sonst scheint zwischen den Strähnen rote Haut durch.
            grund = np.clip(1.3 * feld ** 1.6, 0, .92)[..., None]
            farbe = farbe * (1 - grund) + np.array(h.bartfarbe, np.float32) * .85 * grund
            s = setze(feld, 21000, wuchs, 6.5, .15, feder(h.bartfarbe, h.grau), .85)
            hoehe += .10 * s
            rauheit = rauheit * (1 - .7 * feld) + .66 * .7 * feld
    return farbe, hoehe, rauheit


def _spuren(spuren, q, x, y, u, vorn, haut, farbe, rauheit, mittel, fein):
    def wisch(a, b, breite, laenge, winkel, saat):
        c, s = np.cos(winkel), np.sin(winkel)
        dx, dy = (x - a) * c + (y - b) * s, (y - b) * c - (x - a) * s
        form = np.exp(-(dx / laenge) ** 2 - (dy / breite) ** 2)
        streifen = .7 + .3 * wolken(np.stack([dx / 12, dy / 4, dx * 0], -1), 3, saat)
        return np.clip(form * 1.7 * streifen + .25 * form * fein, 0, 1) * vorn * haut
    for art, kraft in spuren.items():
        if art == "mehl":
            m = np.clip(wisch(47, -34, 9, 14, .5, 3) + .8 * wisch(-20, 38, 8, 17, -.25, 4) + .5 * wisch(3, -30, 4, 6, 1.1, 5), 0, 1) * kraft
            ton = [.72, .66, .56]
        elif art == "russ":
            m = np.clip(wisch(-46, -34, 6, 14, -.7, 6) + .8 * wisch(26, 40, 5, 15, .3, 7), 0, 1) * kraft * .7
            ton = [.06, .045, .035]
        else:
            m = np.clip(wisch(48, -40, 4, 9, .9, 8) + .7 * wisch(-34, 30, 3, 7, .2, 9), 0, 1) * kraft * .7
            ton = [.05, .10, .22]
        farbe = farbe * (1 - .7 * m[..., None]) + np.array(ton, np.float32) * .7 * m[..., None]
        rauheit = rauheit * (1 - m) + .92 * m
    return farbe, rauheit
