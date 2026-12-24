"""Die Dorfdinge. Jede Funktion baut ein Ding um seinen Standpunkt: Meter, z nach oben, Vorderseite nach -y.

Maße folgen dem Gebrauch in einem schwäbischen Dorf um 1520, soweit bekannt. Keine Kartoffeln, kein Mais, keine Tomaten,
keine Kürbisse aus Amerika. DINGE am Ende nennt je Ding Startwert, Sichtweite in Metern und ob es im Weg steht.
"""

import math

import numpy as np

from atlas import feld
from bau import PI, TAU, eins, vek

GRAU, WARM, DUNKEL = (.98, .97, .96), (1.02, .92, .78), (.62, .54, .46)
WEIDE = (.9, .82, .7)


def kreis(n, r, z=0, versatz=0.):
    return [(r * math.cos(TAU * i / n + versatz), r * math.sin(TAU * i / n + versatz), z) for i in range(n)]


# --- Obst, Gemüse, Brot --------------------------------------------------------------------------------
def frucht_apfel(b, x=0, y=0, z=0, r=.036, n=(10, 7), ton=1.):
    rz = b.zufall(0, TAU)
    with b.bei(x, y, z + r * .9, rx=b.zufall(-.5, .5), ry=b.zufall(-.5, .5), rz=rz):
        b.knolle((r, r, r * .92), n, "apfel", ton, lambda w, h: 1 - .28 * math.exp(-((h - 1) / .16) ** 2) - .14 * math.exp(-((h + 1) / .16) ** 2) + .025 * math.cos(5 * w) * (h < 0) * -h, .22)
        if n[0] >= 10:
            b.rohr([(0, 0, r * .6), (.002, 0, r * .9), (.006, 0, r * 1.18)], .0016, 4, "altholz", DUNKEL, kappe=None)


def apfel(b):
    frucht_apfel(b, n=(14, 10))


def birne(b):
    b.knolle((.031, .031, .046), (12, 10), "apfel", (.92, 1.0, .55), lambda w, h: 1 - .42 / (1 + math.exp(-(h - .25) * 7)), .15)
    b.rohr([(0, 0, .024), (.003, 0, .038), (.008, 0, .046)], .0018, 4, "altholz", DUNKEL, kappe=None)


def haufen(b, stueck, anzahl, breite, tiefe, hoch, r, rund=False):
    """Legt Stücke in Lagen ab, oben in der Mitte höher."""
    for i in range(anzahl):
        w, k = i * 2.399, math.sqrt((i + .5) / anzahl)
        x, y = (k * math.cos(w), k * math.sin(w)) if rund else (b.zufall(-1, 1), b.zufall(-1, 1))
        z = hoch * max(0, 1 - max(abs(x), abs(y)) ** 2.2) + b.zufall(-.2, .2) * r
        stueck(x * (breite - r), y * (tiefe - r), max(0, z))


def obstkiste(b):
    kiste_leer(b)
    for x in (-.21, -.07, .07, .21):
        b.rohr([(x, -.17, .1), (x, .17, .1)], .07, 5, "erde", .5)
    haufen(b, lambda x, y, z: frucht_apfel(b, x, y, .145 + z, .037, (7, 5)), 48, .28, .185, .055, .037)


def birnenkorb(b):
    korb(b, hoch=.2, r=.21, henkel=True)
    b.dreh([(0, .15), (.18, .13)], 10, "erde", .6)

    def lege(x, y, z):
        with b.bei(x, y, .15 + z, rx=b.zufall(-1.5, 1.5), ry=b.zufall(-1.5, 1.5)):
            b.knolle((.03, .03, .045), (7, 6), "apfel", (.95, 1.05, .5), lambda w, h: 1 - .42 / (1 + math.exp(-(h - .25) * 7)), .2)
    haufen(b, lege, 20, .19, .19, .08, .035, True)


def kopfkohl(b, x=0, y=0, z=0, r=.1, blaetter=8):
    with b.bei(x, y, z, rz=b.zufall(0, TAU)):
        with b.bei(0, 0, r * .92):
            b.knolle((r, r, r * .88), (12, 8) if b.fein else (10, 6), "kohl", (.95, 1.0, .86), lambda w, h: 1 + .03 * math.sin(5 * w + 3 * h), .1, wdh=(3, 1))
        for i in range(blaetter):
            innen = i % 2
            with b.bei(0, 0, r * .14, rz=TAU * i / blaetter + b.zufall(-.2, .2)):
                auf, weit = b.zufall(.5, .85) + innen * .45, r * b.zufall(1.45, 1.8) * (.9 if innen else 1.05)
                welle = b.zufall(0, 6)

                def blatt(u, v, auf=auf, weit=weit, welle=welle):
                    s = (u - .5) * 2
                    br = weit * .58 * math.sin(min(1, v * 1.12 + .1) * PI * .86) ** .6
                    t = v * weit
                    hebt = r * 1.5 * math.sin(v * auf * 1.35)
                    return s * br, r * .3 + t * math.cos(auf * .85) + .1 * r * v, hebt + .16 * r * s * s * (1.4 - v) + .07 * r * v * math.sin(6 * s + welle)
                b.flaeche(blatt, 6, 5, "kohl", (.92, 1., .85), .14)


def kohl(b):
    kopfkohl(b, r=.105, blaetter=9)


def kohlkiste(b):
    kiste_leer(b, .33, .23, .2)
    for x, y, z in ((-.2, -.1, .1), (.02, -.11, .11), (.21, -.09, .1), (-.2, .11, .1), (.01, .1, .12), (.2, .11, .1), (-.09, 0, .22), (.12, .01, .22)):
        kopfkohl(b, x, y, z, .088, 4)


def rueben(b):
    """Bund Rüben mit Kraut."""
    for i in range(7):
        x, z = (i % 4 - 1.5) * .062 + (i > 3) * .03, .034 + (i > 3) * .05
        with b.bei(x, b.zufall(-.02, .02), z, rx=PI / 2 + b.zufall(-.12, .12), rz=b.zufall(-.16, .16)):
            b.dreh([(.0, -.15), (.003, -.12), (.012, -.06), (.034, .0), (.036, .03), (.022, .055), (.0, .06)], 9, "ruebe", 1., beule=.06, scharf=3)
            for k in range(5):
                with b.bei(0, 0, .055, rx=b.zufall(-.4, .4), ry=b.zufall(-.4, .4), rz=b.zufall(0, 6)):
                    lang = b.zufall(.14, .22)
                    b.flaeche(lambda u, v, lang=lang: ((u - .5) * (.012 + .055 * math.sin(max(0, v - .25) / .75 * PI)), .03 * math.sin(v * 2.6) + .008 * math.sin(u * 9), lang * v), 2, 4, "kraut", (.9, 1., .9), .2)


def zwiebelzopf(b):
    """Hängt am Ursprung, reicht 0,7 m nach unten."""
    b.rohr([(0, -.02, 0), (.01, -.02, -.2), (-.008, -.02, -.45), (0, -.02, -.66)], [.006, .014, .015, .01], 6, "stroh", (.9, .85, .7), kappe=None)
    for i in range(20):
        w, z = i * 2.4, -.12 - i * .0275
        r = b.zufall(.026, .036)
        with b.bei(.034 * math.cos(w), -.035 - .024 * abs(math.sin(w)), z, rx=b.zufall(-.6, .6) - .5, ry=.9 * math.cos(w)):
            b.knolle((r, r, r * .95), (8, 7), "zwiebel", 1., lambda w, h: 1 - .45 * math.exp(-((h - 1) / .3) ** 2), .22)


def knoblauch(b, x=0, y=0, z=0):
    with b.bei(x, y, z + .02, rx=b.zufall(-.7, .7), ry=b.zufall(-.7, .7)):
        b.knolle((.024, .024, .022), (10, 6), "wachs", (1.05, 1., 1.05), lambda w, h: (1 + .09 * abs(math.sin(4 * w)) * (1 - h * h)) * (1 - .3 * math.exp(-((h - 1) / .3) ** 2)), .05)


def zwiebelkorb(b):
    korb(b, hoch=.13, r=.2, henkel=False)
    b.dreh([(0, .1), (.18, .08)], 10, "erde", .5)

    def lege(x, y, z):
        with b.bei(x, y, .11 + z, rx=b.zufall(-1, 1), ry=b.zufall(-1, 1)):
            r = b.zufall(.026, .035)
            b.knolle((r, r, r * .95), (7, 6), "zwiebel", 1., lambda w, h: 1 - .45 * math.exp(-((h - 1) / .3) ** 2), .25)
    haufen(b, lege, 26, .185, .185, .07, .03, True)


def eierkorb(b):
    korb(b, hoch=.1, r=.14, henkel=True)
    b.dreh([(0, .07), (.12, .055)], 10, "stroh", .8, wdh=2)
    for i in range(60):
        w = b.zufall(0, TAU)
        b.halm((.1 * math.cos(w), .1 * math.sin(w), .07), (math.cos(w + 1), math.sin(w + 1), .35), .07, .004)
    for i in range(12):
        w, k = i * 2.4, .085 * math.sqrt(i / 12)
        with b.bei(k * math.cos(w), k * math.sin(w), .083, rx=b.zufall(1, 2), rz=b.zufall(0, 6)):
            b.knolle((.02, .02, .027), (8, 6), "hell", (1.12, .98, .82), lambda w, h: 1 - .07 * h, .14)


def laib(b, x=0, y=0, z=0, r=.13):
    with b.bei(x, y, z, rz=b.zufall(0, 6)):
        b.dreh([(r * .8, 0), (r * .97, .02), (r, .042), (r * .88, .075), (r * .55, .098), (0, .108)], 18, "brot", 1., beule=.05, scharf=3)
        l, u, r_, o = feld("brot")
        b.uv[-1] = np.array([l, u]) + (b.ort[-1][:, :2] - b.ort[-1][:, :2].min(0)) / np.ptp(b.ort[-1][:, :2], axis=0) * [r_ - l, o - u]


def brotlaib(b):
    laib(b)


def kaese(b):
    """Laib Käse, ein Stück herausgeschnitten."""
    fehlt = .8
    b.dreh([(.14, 0), (.15, .012), (.15, .078), (.14, .09), (0, .09)], 20, "kaese", 1., wdh=2, bogen=TAU - fehlt, scharf=.6)
    for w, s in ((0, 1), (TAU - fehlt, -1)):
        c, si = math.cos(w), math.sin(w)
        n = (si * s, -c * s, 0)
        b.netz([(0, 0, 0), (.15 * c, .15 * si, 0), (.15 * c, .15 * si, .085), (0, 0, .09)], [n] * 4, uvs("kaese", [(0, 0), (1, 0), (1, .6), (0, .6)]), [(0, 1, 2), (0, 2, 3)], (1.12, 1.1, .95))


def uvs(tafel, punkte):
    l, u, r, o = feld(tafel)
    return [(l + (r - l) * a, u + (o - u) * c) for a, c in punkte]


def kraeuterbund(b):
    """Zum Trocknen kopfüber aufgehängt, Ursprung am Nagel."""
    b.rohr([(0, 0, 0), (0, 0, -.07)], .004, 4, "sack", 1., kappe=None)
    b.dreh([(.012, -.1), (.017, -.085), (.012, -.07)], 7, "sack", (.9, .85, .8), scharf=3)
    for i in range(46):
        w, k = i * 2.4, math.sqrt(i / 46)
        d = eins((k * .42 * math.cos(w), k * .42 * math.sin(w), -1))
        a, lang = vek(0, 0, -.09), b.zufall(.2, .34)
        b.halm(a, d, lang * .7, .004, "kraut", (.8, .8, .55), 0)
        q = eins(np.cross(d, vek(math.sin(w), -math.cos(w), .1))) * b.zufall(.018, .032)
        o = [a + d * lang * .38, a + d * lang * .68 + q, a + d * lang, a + d * lang * .68 - q]
        ton = np.array((.72, .88, .6)) * b.zufall(.75, 1.1) if i % 5 else np.array((1.4, .75, 1.5))
        b.netz(o, [eins(np.cross(q, d) + vek(math.cos(w), math.sin(w), 0) * .02)] * 4, uvs("kraut", [(.5, 0), (.8, .5), (.5, 1), (.2, .5)]), [(0, 1, 2), (0, 2, 3)], ton)


# --- Körbe, Säcke, Kisten --------------------------------------------------------------------------------
def rand_zopf(b, r, z, dick=.012, n=20, oval=1.):
    b.rohr([(r * math.cos(TAU * i / n), r * oval * math.sin(TAU * i / n), z) for i in range(n + 1)], dick, 6, "geflecht", (1., .95, .85), kappe=None, wdh_v=1)


def korb(b, hoch=.26, r=.23, henkel=True, unten=.76, oval=1., wdh=3):
    b.dreh([(r * unten, 0), (r * (unten + 1) / 2 * 1.03, hoch * .5), (r, hoch)], 24, "geflecht", WEIDE, wdh=wdh, beule=.012, oval=oval)
    b.dreh([(r * .985, hoch), (r * (unten + 1) / 2, hoch * .5), (r * unten * .97, .012), (0, .012)], 18, "geflecht", (.72, .64, .52), wdh=wdh, beule=.012, oval=oval)
    rand_zopf(b, r, hoch, .013, 20, oval)
    rand_zopf(b, r * unten * 1.01, .012, .011, 16, oval)
    if henkel:
        for s in (-.007, .007):
            b.rohr([(r * math.cos(w), s, hoch - .03 + (.21 + r * .2) * math.sin(w)) for w in np.linspace(0, PI, 11)], .009, 6, "altholz", (.95, .78, .58), kappe=None)


def weidenkorb(b):
    korb(b)


def flechtkorb_gross(b):
    """Zweihenkliger Wäsche- und Erntekorb, oval."""
    korb(b, .3, .36, False, .8, .68, 4)
    for s in (-1, 1):
        b.rohr([(s * (.36 + .055 * math.sin(w)), .085 * math.cos(w), .27 + .05 * math.sin(w)) for w in np.linspace(0, PI, 7)], .011, 6, "geflecht", WEIDE, kappe=None)


def waeschekorb(b):
    flechtkorb_gross(b)
    for i, ton in enumerate(((1.1, 1.08, 1.02), (.5, .58, .72), (1.12, 1.05, .95))):
        with b.bei((i - 1) * .14, b.zufall(-.03, .03), .2 + .03 * (i == 1), rz=b.zufall(-.5, .5)):
            b.knolle((.125, .11, .11), (14, 9), "leinen", ton, lambda w, h, i=i: 1 + .13 * math.sin(3 * w + 4 * h + i) + .09 * math.sin(7 * w - 6 * h + i * 2), .05)
    b.flaeche(lambda u, v: (.12 + .13 * (u - .5) + .012 * math.sin(v * 9), -.24 - .035 * v ** .3 + .012 * math.sin(u * 14), .31 - .2 * v + .02 * (1 - v) * math.sin(u * 8)), 9, 6, "leinen", (1.12, 1.08, 1.), .02)


def kiepe(b):
    """Rückenkorb mit Tragriemen."""
    b.dreh([(.135, 0), (.19, .3), (.235, .56)], 24, "geflecht", WEIDE, wdh=3, beule=.015, oval=.8)
    b.dreh([(.23, .56), (.185, .3), (.13, .02), (0, .02)], 18, "geflecht", (.6, .52, .42), wdh=3, beule=.015, oval=.8)
    rand_zopf(b, .235, .56, .014, 20, .8)
    rand_zopf(b, .137, .012, .012, 14, .8)
    for s in (-1, 1):
        b.flaeche(lambda u, v: (s * .085 + (u - .5) * .035, .17 + .085 * math.sin(v * PI) + .02 * v, .1 + .4 * v), 1, 7, "leder", 1., .05)


def kiste_leer(b, x=.29, y=.2, hoch=.19):
    d = .014
    for s in (-1, 1):
        for i in range(2):
            z = .055 + i * (hoch - .04) / 1.45
            b.brett((-x, s * y, z), (x, s * y, z), d, hoch * .4, tafel="altholz", fase=.003)
            b.brett((s * x, -y + d, z + .003), (s * x, y - d, z + .003), d, hoch * .4, fase=.003)
        for q in (-1, 1):
            b.brett((s * (x - .022), q * (y - .02), 0), (s * (x - .022), q * (y - .02), hoch + .012), .028, .028, tafel="altholz", ton=DUNKEL, fase=.003)
    for i in range(4):
        q = -y + .05 + i * (2 * y - .1) / 3
        b.brett((-x + d, q, .022), (x - d, q, .022), (2 * y - .05) / 4, .012, fase=0)


def lattenkiste(b):
    kiste_leer(b, .32, .22, .28)


def truhe(b):
    """Eichentruhe mit Eisenbändern."""
    b_, t, h = .52, .26, .42
    for s in (-1, 1):
        for i in range(2):
            b.brett((-b_, s * t, .17 + i * .17), (b_, s * t, .17 + i * .17), .03, .166, tafel="eiche", ton=(.8, .74, .66))
            b.brett((s * b_, -t + .015, .17 + i * .17), (s * b_, t - .015, .17 + i * .17), .03, .166, tafel="eiche", ton=(.74, .68, .6))
        b.brett((s * (b_ - .03), -t, .05), (s * (b_ - .03), t, .05), .09, .1, tafel="eiche", ton=(.6, .54, .48))
    b.brett((-b_ + .02, 0, .1), (b_ - .02, 0, .1), 2 * t - .03, .02, fase=0)
    for i in range(2):
        b.brett((-b_ - .02, (i - .5) * .275, h + .022), (b_ + .02, (i - .5) * .275, h + .022), .272, .034, tafel="eiche", ton=(.86, .8, .7))
    for x in (-.33, .33):
        b.brett((x, -t - .02, .1), (x, -t - .02, h), .045, .005, (0, 1, 0), "eisen", fase=.001)
        b.brett((x, -t - .022, h + .042), (x, t + .02, h + .042), .045, .005, tafel="eisen", fase=.001)
        b.brett((x, -t - .022, h - .06), (x, -t - .022, h + .044), .045, .005, (0, 1, 0), "eisen", fase=.001)
    b.brett((0, -t - .02, h - .13), (0, -t - .02, h - .01), .1, .008, (0, 1, 0), "eisen", (.8, .8, .8), fase=.002)


def sackform(b, r, hoch, oben, tafel="sack", ton=1., tief=.7, schief=0.):
    """Stehender Leinensack: unten breit und ausgebeult, oben offen oder gebunden."""
    p = b.rng.random(5) * TAU

    def f(u, v):
        w = TAU * u
        bauch = math.sin(min(1, v * 3 + .3) * PI / 2) ** .5
        eng = 1 / (1 + math.exp((v - oben) * 22))
        k = r * (bauch * (1.08 - .2 * v) * (.2 + .8 * eng + .16 * max(0, v - oben) / (1 - oben)) if oben < 1 else bauch * (1 - .07 * v))
        falte = 1 + .055 * math.sin(3 * w + p[0] + 2 * v) + .035 * math.sin(7 * w + p[1] - 6 * v) + .07 * (1 - eng) * math.sin(9 * w + p[2])
        eck = 1 + .09 * math.cos(4 * w) * (1 - v)
        z = hoch * v + .014 * math.sin(2 * w + p[3]) * v
        return k * falte * eck * math.cos(w) + schief * v * v, k * falte * eck * tief * math.sin(w), z
    b.flaeche(f, 20, 14, tafel, ton, .1, zu=True, wdh=(2, 1))
    return f


def getreidesack(b):
    sackform(b, .245, .66, .86)
    b.rohr([(.084 * math.cos(w), .061 * math.sin(w), .604 + .006 * math.sin(3 * w)) for w in np.linspace(0, TAU, 13)], .009, 5, "sack", (.8, .7, .55), kappe=None)
    with b.bei(0, 0, .625):
        b.dreh([(.075, 0), (0, -.03)], 8, "sack", .45, oval=.72)


def sack_offen(b):
    """Offener Sack mit Korn, Rand umgeschlagen."""
    f = sackform(b, .22, .46, 1.2, tief=.92)
    b.flaeche(lambda u, v: tuple(vek(*f(u, 1)) * vek(1 + .1 * math.sin(v * PI) ** .5, 1 + .1 * math.sin(v * PI) ** .5, 1) + vek(0, 0, .022 * math.sin(v * PI) - .085 * v)), 20, 4, "sack", 1.02, .02, zu=True, wdh=(2, 1))
    b.dreh([(.205, .41), (.12, .445), (0, .47)], 14, "korn", 1., wdh=2, beule=.04, oval=.92, scharf=3)


def sack_liegend(b):
    with b.bei(-.33, 0, .15, ry=PI / 2):
        p = b.rng.random(3) * 6
        b.flaeche(lambda u, v: ((.155 + .02 * math.sin(6 * v + p[0])) * math.sin(PI * v) ** .42 * math.cos(TAU * u) * (1 + .05 * math.sin(5 * TAU * u + p[1])),
                                (.235 + .02 * math.sin(5 * v + p[2])) * math.sin(PI * v) ** .36 * math.sin(TAU * u), .68 * v), 18, 14, "sack", 1., .12, zu=True, wdh=(2, 1))


# --- Fässer und Gefäße aus Dauben --------------------------------------------------------------------------
def dauben(b, profil, n, tafel="eiche", ton=1., innen=None, streu=.16):
    """Gefäß aus einzelnen Dauben mit Fugen. profil: [(Radius, Höhe), …]"""
    if not b.fein:
        n = max(8, round(n * .55))
        profil = profil[::2] if len(profil) > 4 and len(profil) % 2 else profil
    p, fuge = np.array(profil, float), .055
    lang = p[-1, 1] - p[0, 1]
    l, u, r, o = feld(tafel)
    for i in range(n):
        t, u0, v0 = b._ton(ton, streu), b.rng.random() * .8, b.rng.random() * max(0, 1 - lang)
        w0, w1 = TAU * i / n, TAU * (i + 1) / n
        d = (w1 - w0) * fuge
        spalten = [(w0, .985, -.5), (w0 + d, 1, 0), (w1 - d, 1, 0), (w1, .985, .5)] if b.fein else [(w0, 1, 0), (w1, 1, 0)]
        ort, norm, uv, f = [], [], [], []
        m = len(spalten)
        for k, (rad, z) in enumerate(p):
            for j, (w, kr, kipp) in enumerate(spalten):
                wn = w + kipp
                ort.append((rad * kr * math.cos(w), rad * kr * math.sin(w), z))
                norm.append((math.cos(wn), math.sin(wn), 0))
                uv.append((l + (r - l) * (u0 + .2 * (w - w0) / (w1 - w0)), u + (o - u) * min(1, v0 + (z - p[0, 1]) * min(1, 1 / lang))))
        for k in range(len(p) - 1):
            for j in range(m - 1):
                a, c = k * m + j, (k + 1) * m + j
                f += [(a, a + 1, c + 1), (a, c + 1, c)]
        b.netz(ort, norm, uv, f, t)
    if innen:
        ro, zo, ru, tief = p[-1, 0], p[-1, 1], p[0, 0], innen
        b.dreh([(ro * .992, zo), (ro - .018, zo), (ro * .5 + ru * .5 - .02, (zo + tief) / 2), (ru - .012, tief)], max(12, n), tafel, .62, wdh=4)


def boden(b, r, z, tafel="eiche", ton=1., bretter=4, unten=False):
    """Runder Boden oder Deckel aus Brettern."""
    l, u, rr, o = feld(tafel)
    n = 20 if b.fein else 12
    for i in range(bretter):
        x0, x1 = r * (-1 + 2 * i / bretter), r * (-1 + 2 * (i + 1) / bretter)
        xs = np.linspace(x0, x1, 4 if b.fein else 2)
        ort = [(x, s * math.sqrt(max(0, r * r - x * x)), z) for x in xs for s in (-1, 1)]
        uu = b.rng.random() * .6
        uv = [(l + (rr - l) * (uu + .35 * (x - x0) / (x1 - x0)), u + (o - u) * (.5 + y)) for x, y, _ in ort]
        f = [d for k in range(len(xs) - 1) for d in ((2 * k, 2 * k + 2, 2 * k + 3), (2 * k, 2 * k + 3, 2 * k + 1))]
        b.netz(ort, [(0, 0, -1 if unten else 1)] * len(ort), uv, f, b._ton(ton, .18))


def fassprofil(r, bauch, hoch, n=6):
    return [(r + (bauch - r) * (1 - (2 * i / n - 1) ** 2), hoch * i / n) for i in range(n + 1)]


def fass(b, r=.27, bauch=.33, hoch=.86, deckel=True, reif="eisen", ton=(.82, .76, .68)):
    dauben(b, fassprofil(r, bauch, hoch), 18, "eiche", ton, None if deckel else hoch * .12)
    p = lambda z: r + (bauch - r) * (1 - (2 * z / hoch - 1) ** 2)
    for z in (.03, .17, .3, .64, .77, .92):
        q, br = z * hoch, .034 if reif == "eisen" else .028
        b.reif(p(q), q, br, .005 if reif == "eisen" else .012, "eisen" if reif == "eisen" else "altholz", 1. if reif == "eisen" else (.95, .72, .48), 24, p(q + br))
    if deckel:
        b.dreh([(r + .0, hoch), (r - .02, hoch), (r - .022, hoch - .035)], 20, "eiche", (.7, .64, .56), wdh=4)
        boden(b, r - .02, hoch - .035, "eiche", ton)


def weinfass(b):
    fass(b)
    with b.bei(0, 0, .43):
        b.rohr([(.0, -.325, 0), (.0, -.345, 0)], .022, 8, "altholz", WARM)


def regenfass(b):
    """Offenes Fass, Wasser bis eine Handbreit unter den Rand."""
    fass(b, .29, .33, .8, False, "weide", (.68, .66, .62))
    b.dreh([(.285, .7), (0, .7)], 20, "wachs", (.17, .22, .22), streu=0)


def fass_liegend(b):
    """Fass auf einem Lager aus Kanthölzern, mit Zapfhahn."""
    with b.bei(0, .5, .53, rx=PI / 2):
        fass(b, .33, .4, 1.0)
        with b.bei(0, -.22, .98):
            b.rohr([(0, 0, 0), (0, 0, .13)], [.02, .014], 8, "altholz", WARM)
            b.rohr([(0, -.045, .085), (0, .06, .085)], .011, 6, "altholz", WARM)
    for y in (-.3, .3):
        b.brett((-.42, y, .07), (.42, y, .07), .13, .14, tafel="altholz", ton=DUNKEL, fase=.012)
        for s in (-1, 1):
            b.brett((s * .2, y, .17), (s * .42, y, .24), .12, .13, tafel="altholz", ton=DUNKEL, fase=.01)


def eimer(b, voll=False):
    dauben(b, [(.115, 0), (.13, .14), (.145, .28)], 13, "eiche", (.95, .9, .82), .02)
    boden(b, .125, .03, "eiche", .7, 2)
    b.reif(.118, .035, .022, .004, n=20, r2=.121)
    b.reif(.139, .21, .022, .004, n=20, r2=.141)
    for s in (-1, 1):
        b.brett((s * .141, 0, .2), (s * .147, 0, .335), .045, .016, (1, 0, 0), "eiche", (.9, .84, .74), .003)
    b.rohr([(-.15, 0, .315), (.15, 0, .315)], .011, 7, "altholz", WARM)
    if voll:
        b.dreh([(.137, .235), (0, .235)], 14, "wachs", (.17, .22, .22), streu=0)


def wassereimer(b):
    eimer(b, True)


def zuber(b):
    """Waschzuber mit zwei hohen Griffdauben."""
    dauben(b, [(.36, 0), (.385, .19), (.41, .38)], 24, "eiche", (.86, .82, .76), .05)
    boden(b, .37, .06, "eiche", .6, 5)
    for z, r in ((.05, .367), (.27, .395)):
        b.reif(r, z, .03, .012, "altholz", (.95, .72, .48), 26, r + .005)
    for s in (-1, 1):
        b.brett((s * .398, 0, .24), (s * .415, 0, .5), .13, .024, (1, 0, 0), "eiche", (.84, .8, .72), .006)
    b.dreh([(.395, .3), (0, .3)], 22, "wachs", (.17, .22, .22), streu=0)
    for i in range(3):
        with b.bei(.13 * math.cos(i * 2.1), .12 * math.sin(i * 2.1), .3):
            b.knolle((.15, .12, .045), (12, 7), "leinen", (1.05, 1.03, 1.), lambda w, h, i=i: 1 + .14 * math.sin(4 * w + i) + .08 * math.sin(9 * w + 5 * h), .06)


def butterfass(b):
    dauben(b, [(.15, 0), (.13, .32), (.112, .64)], 13, "eiche", (1., .95, .86))
    for z in (.05, .3, .56):
        r = .15 - .038 * z / .64
        b.reif(r, z, .028, .01, "altholz", (.95, .72, .48), 20, r - .002)
    b.dreh([(.122, .64), (.122, .67), (.02, .675), (.0, .675)], 18, "eiche", .9, wdh=2)
    b.rohr([(0, 0, .66), (.01, 0, 1.18)], .013, 8, "altholz", WARM)


def melkschemel(b):
    b.dreh([(.0, .24), (.15, .24), (.158, .25), (.158, .272), (.15, .28), (0, .28)], 18, "hirn", (1.05, .98, .88), scharf=.5)
    for i in range(3):
        w = TAU * i / 3 + .4
        b.rohr([(.17 * math.cos(w), .17 * math.sin(w), 0), (.09 * math.cos(w), .09 * math.sin(w), .245)], [.016, .021], 7, "altholz", WARM)


# --- Geschirr ----------------------------------------------------------------------------------------------
def henkel(b, r0, z0, r1, z1, weit, tafel, ton, dick=.008):
    b.rohr([(r0, 0, z0), (r0 + weit * .75, 0, z0 + .01), (max(r0, r1) + weit, 0, (z0 + z1) / 2 + .012), (r1 + weit * .7, 0, z1 + .008), (r1, 0, z1 - .006)], [dick * 1.2, dick, dick, dick, dick * 1.3], 7, tafel, ton, kappe=None)


def steinkrug(b):
    b.dreh([(.0, 0), (.062, 0), (.066, .01), (.098, .08), (.104, .13), (.085, .19), (.052, .235), (.047, .265), (.055, .285), (.05, .288), (.04, .262), (.04, .2), (0, .19)], 20, "glasur", 1., wdh=2)
    henkel(b, .048, .262, .098, .15, .045, "glasur", .9)


def wasserkrug(b):
    b.dreh([(0, 0), (.085, 0), (.09, .01), (.14, .11), (.145, .17), (.12, .25), (.07, .3), (.066, .34), (.082, .37), (.075, .373), (.055, .34), (.055, .28), (0, .27)], 22, "ton", 1., wdh=2)
    henkel(b, .066, .335, .132, .2, .055, "ton", .95, .011)


def schale(b):
    b.dreh([(0, 0), (.05, 0), (.052, .008), (.095, .035), (.118, .068), (.112, .07), (.088, .04), (.04, .018), (0, .016)], 20, "glasur", 1., wdh=2)


def milchsatte(b):
    schale(b)
    b.dreh([(.106, .057), (0, .057)], 16, "wachs", (1.2, 1.25, 1.5), streu=0)


def becher(b):
    b.dreh([(0, 0), (.034, 0), (.036, .006), (.032, .045), (.038, .092), (.034, .092), (.029, .045), (.028, .02), (0, .018)], 14, "eiche", (1.05, .95, .82), wdh=2)


def bierkrug(b):
    """Daubenkanne mit Weidenreifen."""
    dauben(b, [(.056, 0), (.052, .08), (.048, .16)], 10, "eiche", (1., .92, .8), .02)
    b.reif(.0555, .02, .012, .005, "altholz", (.95, .72, .48), 14, .055)
    b.reif(.05, .12, .012, .005, "altholz", (.95, .72, .48), 14, .0495)
    henkel(b, .048, .14, .054, .04, .035, "eiche", .95)


def teller(b):
    b.dreh([(0, 0), (.085, 0), (.108, .014), (.105, .019), (.082, .008), (0, .007)], 18, "eiche", (1.08, .98, .84), wdh=2)


def loeffel(b):
    b.rohr([(0, .1, .012), (0, -.02, .008), (0, -.05, .006)], [.005, .004, .006], 5, "eiche", WARM)
    b.flaeche(lambda u, v: ((u - .5) * .042 * math.sin(max(.02, v) * PI * .97) ** .5, -.05 - .062 * v, .006 + .012 * abs(2 * u - 1) ** 2), 4, 5, "eiche", WARM)


def kessel(b):
    """Kupferkessel am Dreibein über erloschenem Feuer."""
    with b.bei(0, 0, .28):
        b.dreh([(0, 0), (.1, .012), (.17, .07), (.19, .15), (.182, .24), (.196, .262), (.19, .266), (.172, .24), (.176, .15), (0, .1)], 22, "kupfer", 1., wdh=2)
        b.rohr([(.19 * math.cos(w), 0, .25 + .2 * math.sin(w)) for w in np.linspace(0, PI, 9)], .006, 6, "eisen", kappe=None)
    b.rohr([(0, 0, .72), (.01, 0, 1.06), (0, 0, 1.3)], .006, 5, "eisen", kappe=None)
    for i in range(3):
        w = TAU * i / 3 + .5
        b.rohr([(.52 * math.cos(w), .52 * math.sin(w), 0), (.03 * math.cos(w), .03 * math.sin(w), 1.34), (-.05 * math.cos(w), -.05 * math.sin(w), 1.46)], [.024, .02, .018], 7, "rinde", (1.1, 1., .9), unrund=.08)
    for i in range(9):
        w = TAU * i / 9 + b.zufall(-.1, .1)
        stein_form(b, .3 * math.cos(w), .3 * math.sin(w), .03, b.zufall(.07, .095), (.62, .58, .54))
    b.dreh([(.24, .012), (.12, .03), (0, .035)], 12, "erde", (.42, .42, .45), beule=.1, scharf=3)
    for i in range(5):
        w = i * 1.3
        b.rohr([(.2 * math.cos(w), .2 * math.sin(w), .05), (.03 * math.cos(w + .4), .03 * math.sin(w + .4), .09)], .022, 6, "rinde", (.32, .3, .3), unrund=.1)


# --- Möbel ------------------------------------------------------------------------------------------------
def tisch(b, lang=1.7, tief=.78, hoch=.76, ton=(1., .93, .82)):
    for i in range(4):
        y = (i - 1.5) * tief / 4
        b.brett((-lang / 2 + b.zufall(-.02, .02), y, hoch - .022), (lang / 2 + b.zufall(-.02, .02), y, hoch - .022), tief / 4 - .004, .042, tafel="altholz", ton=ton, fase=.006, teile=3)
    for s in (-1, 1):
        x = s * (lang / 2 - .25)
        b.brett((x, -tief / 2 + .05, hoch - .085), (x, tief / 2 - .05, hoch - .085), .075, .08, tafel="altholz", ton=DUNKEL)
        for q in (-1, 1):
            b.brett((x + s * .05, q * (tief / 2 - .06), 0), (x, q * (tief / 2 - .16), hoch - .08), .08, .07, (0, 1, 0), "altholz", DUNKEL, .008)
        b.brett((x + s * .025, -tief / 2 + .1, .2), (x + s * .025, tief / 2 - .1, .2), .05, .06, tafel="altholz", ton=DUNKEL)
    b.brett((-lang / 2 + .23, 0, .24), (lang / 2 - .23, 0, .24), .05, .09, tafel="altholz", ton=DUNKEL)


def holztisch(b):
    tisch(b)


def arbeitstisch(b):
    """Schwere Werkbank mit Schlegel, Keilen und Hobel."""
    tisch(b, 1.6, .62, .84, (.95, .9, .82))
    with b.bei(-.42, -.02, .845):
        b.rohr([(0, 0, .055), (.0, .15, .055)], .055, 10, "hirn", 1.05, kappe="spalt")
        b.rohr([(0, .075, .06), (.3, .1, .02)], .013, 7, "altholz", WARM)
    with b.bei(.3, .02, .845, rz=.4):
        b.brett((-.13, 0, .035), (.13, 0, .035), .06, .065, tafel="eiche", ton=WARM)
        b.brett((-.02, 0, .06), (.02, 0, .13), .045, .008, (1, 0, 0), "eisen", fase=.001)
        b.brett((.02, 0, .06), (.055, 0, .125), .044, .02, (1, 0, 0), "eiche", fase=.003)
    for i in range(3):
        b.brett((.05 + i * .05, -.2, .86), (.06 + i * .05, -.06, .856), .035, .03, tafel="eiche", spitz=.3, fase=.002)
    for i in range(34):
        x, y = b.zufall(-.7, .7), b.zufall(-.27, .27)
        b.halm((x, y, .847), (b.zufall(-1, 1), b.zufall(-1, 1), .15), b.zufall(.03, .08), .014, "eiche", (1.2, 1.1, .9))


def sitzbank(b):
    for i in range(2):
        b.brett((-.8, (i - .5) * .155, .43), (.8, (i - .5) * .155, .43), .15, .045, tafel="altholz", ton=(1., .93, .82), krumm=.008)
    for s in (-1, 1):
        b.brett((s * .56, -.13, .385), (s * .56, .13, .385), .07, .045, tafel="altholz", ton=DUNKEL)
        for q in (-1, 1):
            b.rohr([(s * .62, q * .15, 0), (s * .55, q * .09, .39)], [.022, .026], 7, "altholz", WARM)


def halbstammbank(b):
    """Bank aus einem gespaltenen Stamm auf Steinen."""
    n = 10
    b.flaeche(lambda u, v: (-.85 + 1.7 * v, -.17 * math.cos(PI * u) * (1 + .03 * math.sin(v * 9)), .43 - .16 * math.sin(PI * u) * (1 + .04 * math.sin(v * 7))), n, 6, "rinde", (1.05, 1., .95), wdh=(1, 2))
    b.brett((-.85, 0, .428), (.85, 0, .428), .335, .012, tafel="altholz", ton=(1.02, .96, .86), fase=.004, teile=4)
    for s in (-1, 1):
        stein_form(b, s * .55, 0, .13, .19, 1., (1.05, .95, .85))
    for s in (-1, 1):
        rand = [(s * .848, .168 * math.cos(PI * i / 8), .43 - .158 * math.sin(PI * i / 8)) for i in range(9)]
        b.netz(rand, [(s, 0, 0)] * 9, uvs("spalt", [(.5 + .45 * math.cos(PI * i / 8), .5 - .42 * math.sin(PI * i / 8)) for i in range(9)]), [(0, i, i + 1) for i in range(1, 8)], 1.)


# --- Holz, Steine, Haufen -----------------------------------------------------------------------------------
def stein_form(b, x, y, z, r, ton=1., mass=(1., .85, .7)):
    p = b.rng.random(6) * TAU
    with b.bei(x, y, z, rz=p[0]):
        ton = vek(*np.broadcast_to(ton, 3)) * [.84, .86, .88]
        b.knolle((r * mass[0], r * mass[1], r * mass[2]), (12, 8) if b.fein else (8, 6), "stein", ton, lambda w, h: min(1.3, (1.02 - h * h) ** -.16) * (abs(math.cos(w)) ** 3 + abs(math.sin(w)) ** 3) ** -.25 * (1 + .12 * math.sin(2 * w + p[1] + h) + .1 * math.sin(3 * w - 2 * h + p[2]) + .06 * math.sin(5 * h + p[3] + w)), .22)


def scheit(b, x, y, z, r, lang, w, art):
    """Gespaltenes Scheit: Kreisstück mit Rinde außen, längs y."""
    k = {0: 2, 1: 4, 2: 1}[art]          # halb, geviertelt, rund
    dreh_ = w
    ton, u0 = b._ton(1., .2), b.rng.random() * .3
    if k == 1:
        b.rohr([(x, y - lang / 2, z), (x, y + lang / 2, z)], r, 9, "rinde", .95, kappe="spalt", unrund=.05, streu=.2)
        return
    n = 5 if b.fein else 3
    bogen = TAU / k
    c = [(x + r * math.cos(dreh_ + bogen * i / n), z + r * math.sin(dreh_ + bogen * i / n)) for i in range(n + 1)]
    mx, mz = x, z
    l, u, rr, o = feld("rinde")
    ort, norm, uv, f = [], [], [], []
    for yy, v in ((y - lang / 2, 0), (y + lang / 2, .5)):
        for i, (cx, cz) in enumerate(c):
            ort.append((cx, yy, cz)), norm.append((cx - mx, 0, cz - mz)), uv.append((l + (rr - l) * (u0 + .4 * i / n), u + (o - u) * v))
    for i in range(n):
        f += [(i, i + 1, n + 2 + i), (i, n + 2 + i, n + 1 + i)]
    b.netz(ort, norm, uv, f, ton)
    l, u, rr, o = feld("eiche")
    for (ax, az), (bx, bz) in (((mx, mz), c[0]), (c[-1], (mx, mz))) if k == 4 else ((c[-1], c[0]),):
        nn = (az - bz, 0, bx - ax)
        nn = (-nn[0], 0, -nn[2])
        q = b.rng.random() * .6
        b.netz([(ax, y - lang / 2, az), (bx, y - lang / 2, bz), (bx, y + lang / 2, bz), (ax, y + lang / 2, az)], [nn] * 4, [(l + (rr - l) * (q + s), u + (o - u) * t) for s, t in ((0, 0), (.3, 0), (.3, .45), (0, .45))], [(0, 1, 2), (0, 2, 3)], ton * vek(1.12, 1.06, .96))
    for s in (-1, 1):
        rand = ([(mx, mz)] if k == 4 else []) + c
        gr = 2.1 * r
        b.netz([(cx, y + s * lang / 2, cz) for cx, cz in rand], [(0, s, 0)] * len(rand), uvs("spalt", [(.5 + (cx - mx) / gr, .5 + (cz - mz) / gr) for cx, cz in rand]), [(0, i, i + 1) for i in range(1, len(rand) - 1)], ton * 1.05)


def holzstapel(b, breit=1.9, hoch=1.05, lang=.42, r=.085):
    """Gestapeltes Brennholz zwischen zwei Pfosten."""
    for s in (-1, 1):
        for y in (-.13, .13):
            b.rohr([(s * (breit / 2 + .05), y, 0), (s * (breit / 2 + .09), y, hoch + .16)], .034, 7, "rinde", 1., unrund=.08)
    for y in (-.13, .13):
        b.rohr([(-breit / 2, y, .035), (breit / 2, y, .035)], .035, 7, "rinde", .8, unrund=.05)
    z, reihe = .07 + r * .8, 0
    while z < hoch:
        n = int(breit / (r * 1.86))
        for i in range(n):
            x = (i - (n - 1) / 2) * breit / n + (reihe % 2 - .5) * r * .5
            if z > hoch - r * 1.6 and b.zufall(0, 1) < .3:
                b.rng.random(6)
                continue
            art = (0, 1, 1, 2, 1, 0)[int(b.zufall(0, 6))]
            gr = r * b.zufall(.86, 1.08) * (1.25 if art == 1 else 1.05 if art == 0 else .8)
            w = {1: b.zufall(.5, 1.1) - PI * .0, 0: b.zufall(-.4, .4), 2: 0}[art]
            dz = {1: -gr * .42, 0: -gr * .3, 2: 0}[art]
            scheit(b, x, b.zufall(-.025, .025), z + dz, gr, lang * b.zufall(.94, 1.06), w, art)
        z += r * 1.52
        reihe += 1


def holzstapel_klein(b):
    holzstapel(b, 1.05, .72)


def scheite(b):
    """Lose hingeworfene Scheite neben dem Hackklotz."""
    for i in range(9):
        x, y, w = b.zufall(-.42, .42), b.zufall(-.32, .32), b.zufall(0, PI)
        with b.bei(x, y, 0, rz=w):
            scheit(b, 0, 0, .012 + (i > 6) * .1, .085, .4, b.zufall(0, .3), i % 2)
    for i in range(30):
        b.halm((b.zufall(-.5, .5), b.zufall(-.45, .45), .006), (b.zufall(-1, 1), b.zufall(-1, 1), .05), b.zufall(.04, .1), .022, "eiche", (1.25, 1.15, .95), 0)


def axt(b, lang=.72):
    """Griff entlang +x, Schneide nach unten."""
    b.rohr([(0, 0, 0), (lang * .5, 0, .012), (lang, 0, -.012)], [.016, .014, .019], 8, "altholz", (1.1, .92, .72), unrund=.12)
    b.flaeche(lambda u, v: ((-.03 + .06 * v) * (1 + .0 * u) + (v - .5) * .11 * u, .017 * (1 - u) ** .8 + .001, .03 - .19 * u), 5, 2, "eisen", (1.15, 1.15, 1.2))
    b.flaeche(lambda u, v: ((-.03 + .06 * v) + (v - .5) * .11 * u, -.017 * (1 - u) ** .8 - .001, .03 - .19 * u), 5, 2, "eisen", (1.15, 1.15, 1.2))
    b.brett((-.03, 0, .036), (.03, 0, .036), .036, .012, tafel="eisen", fase=.002)
    for s in (-1, 1):
        b.flaeche(lambda u, v: (s * (.03 + .055 * u), (v - .5) * 2 * (.017 * (1 - u) ** .8 + .001), .03 - .19 * u), 3, 1, "eisen", 1.)


def hackklotz(b):
    """Hackstock mit eingeschlagener Axt."""
    b.dreh([(.29, 0), (.262, .1), (.25, .4), (.243, .46)], 22, "rinde", 1., wdh=2, beule=.05, scharf=3)
    n = 22
    b.netz([(.245 * (1 + .02 * math.sin(3 * w)) * math.cos(w), .245 * (1 + .02 * math.sin(3 * w)) * math.sin(w), .462) for w in np.linspace(0, TAU, n, False)], [(0, 0, 1)] * n, uvs("hirn", [(.5 + .48 * math.cos(TAU * i / n), .5 + .48 * math.sin(TAU * i / n)) for i in range(n)]), [(0, i, i + 1) for i in range(1, n - 1)], (1.02, .97, .9))
    with b.bei(-.05, .02, .61, ry=-.42, rz=.5):
        axt(b)


def balken(b):
    """Behauene Balken auf Unterlegern, für den Zimmermann."""
    for x in (-1.1, 1.1):
        b.brett((x, -.5, .05), (x, .5, .05), .11, .1, tafel="altholz", ton=DUNKEL)
    for i, (y, z) in enumerate(((-.36, .19), (-.12, .19), (.12, .19), (.35, .19), (-.22, .38), (.03, .38))):
        l = 1.75 + b.zufall(-.25, .15)
        b.brett((-l, y, z), (l, y, z), .19, .175, tafel="eiche", ton=(1.02, .98, .9), fase=.014, ende="spalt", teile=2, krumm=.012)


def brettstapel(b):
    for lage in range(6):
        z = .1 + lage * .062
        for i in range(3):
            l = 1.25 + b.zufall(-.12, .1)
            b.brett((-l, (i - 1) * .27 + b.zufall(-.02, .02), z), (l, (i - 1) * .27 + b.zufall(-.02, .02), z), .25, .034, tafel="altholz" if lage < 3 else "eiche", ton=(1.05, 1., .94), ende="spalt")
        for x in (-.95, 0, .95):
            b.brett((x, -.4, z - .031), (x, .4, z - .031), .04, .026, fase=0)


def saegebock(b):
    """Zwei gekreuzte Böcke mit Stamm und Bügelsäge."""
    for x in (-.4, .4):
        for s in (-1, 1):
            b.brett((x + s * .035, -s * .36, 0), (x + s * .035, s * .3, 1.02), .07, .06, (1, 0, 0), "altholz", (.95, .88, .78))
    b.brett((-.45, 0, .36), (.45, 0, .36), .06, .06, tafel="altholz", ton=DUNKEL)
    b.rohr([(-.95, .0, .79), (0, 0, .80), (.9, 0, .79)], [.125, .118, .11], 14, "rinde", 1., kappe="spalt", unrund=.05, wdh_v=1)
    with b.bei(.6, -.08, .98, rx=.22):
        b.brett((0, -.42, -.13), (0, .42, -.13), .002, .05, (0, 0, 1), "eisen", 1.3, 0)
        for y in (-.42, .42):
            b.brett((0, y, -.17), (0, y * .96, .24), .022, .035, (0, 1, 0), "eiche", WARM)
        b.brett((0, -.41, .06), (0, .41, .06), .02, .026, tafel="eiche", ton=WARM)
        b.rohr([(0, -.4, .23), (0, .4, .23)], .005, 5, "sack", kappe=None)
    for i in range(60):
        w, r = b.zufall(0, TAU), b.zufall(0, .34)
        b.halm((.62 + r * math.cos(w), -.1 + r * math.sin(w), .006), (b.zufall(-1, 1), b.zufall(-1, 1), .1), .05, .02, "eiche", (1.35, 1.2, .95), 0)


def steinhaufen(b):
    for i in range(26):
        w, k = i * 2.4, math.sqrt(i / 26)
        r = b.zufall(.09, .19)
        stein_form(b, .62 * k * math.cos(w), .5 * k * math.sin(w), .06 + .32 * (1 - k), r, b.zufall(.8, 1.05), (1.05, .9, .7))


def feldstein(b):
    stein_form(b, 0, 0, .13, .32, 1., (1.05, .85, .62))


def muehlstein(b):
    """Abgenutzter Mühlstein, angelehnt: Stein steht auf der Kante."""
    with b.bei(0, 0, .53, rx=PI / 2 - .2):
        b.dreh([(.09, -.08), (.5, -.08), (.53, -.05), (.53, .06), (.5, .085), (.09, .07), (.09, -.08)], 30, "stein", (1.02, .98, .95), wdh=3, beule=.008, scharf=.5)


def strohmatte(b, n, r, z, hoch=.02):
    for i in range(n):
        w, k = b.zufall(0, TAU), math.sqrt(b.zufall(0, 1))
        a = b.zufall(0, TAU)
        b.halm((r * k * math.cos(w), r * k * math.sin(w), z), (math.cos(a), math.sin(a), b.zufall(0, .12)), b.zufall(.12, .3), .007, "stroh", (1.05, 1., .9), .12)


def streu(b):
    """Verstreutes Stroh am Boden."""
    strohmatte(b, 90, .75, .012)


def misthaufen(b):
    p = b.rng.random(6) * TAU

    def f(u, v):
        w = TAU * u
        r = 1.15 * (1 - v) ** .62 * (1 + .09 * math.sin(2 * w + p[0]) + .06 * math.sin(5 * w + p[1]))
        z = .74 * (1 - (1 - v) ** 1.7) + .05 * math.sin(5 * w + 7 * v + p[2]) * (1 - v) * min(1, v * 6) + .03 * math.sin(9 * w - 12 * v + p[3]) * (v < .97) * (v > .02)
        return r * math.cos(w), r * .82 * math.sin(w), z - .02
    b.flaeche(f, 26, 12, "erde", (1.05, .95, .8), .05, zu=True, wdh=(4, 2))
    for i in range(330):
        w, v = b.zufall(0, 1), b.zufall(.02, .97) ** 1.2
        x, y, z = f(w, v)
        a = b.zufall(0, TAU)
        b.halm((x, y, z + .005), (math.cos(a), math.sin(a), b.zufall(-.1, .5) - .5 * (1 - v) * math.cos(a - TAU * w)), b.zufall(.12, .3), .009, "stroh", (.88, .78, .6), .25)
    with b.bei(.16, -.1, .56, rx=.22, ry=.16):
        gabel(b)


def heuform(b, r, hoch, spitz, halme, ton):
    p = b.rng.random(6) * TAU

    def f(u, v):
        w = TAU * u
        prof = (1 + .3 * (1 - v) ** 4) * math.sin(min(1, v * 1.6 + .92) * PI / 2) * (1 - max(0, (v - .3) / .7) ** spitz)
        k = r * prof * (1 + .05 * math.sin(3 * w + p[0] + 2 * v) + .035 * math.sin(7 * w + p[1] - 9 * v) + .02 * math.sin(13 * w + 17 * v + p[2]))
        return k * math.cos(w), k * math.sin(w), hoch * v
    b.flaeche(f, 30, 16, "stroh", ton, .03, zu=True, wdh=(6, 4), ton_je=lambda u, v: .82 + .18 * v + .07 * math.sin(40 * u + 9 * v))
    for i in range(halme):
        u, v = b.zufall(0, 1), b.zufall(.0, .97)
        x, y, z = f(u, v)
        a = TAU * u + b.zufall(-.9, .9)
        b.halm((x * .985, y * .985, z), (math.cos(a) * .8, math.sin(a) * .8, b.zufall(-1.1, .3)), b.zufall(.16, .34), .01, "stroh", ton, .3)


def heuschober(b):
    """Heu um eine Stange gepackt, oben mit Weidenring gehalten."""
    heuform(b, 1.12, 2.35, 1.5, 420, (.86, .9, .66))
    b.rohr([(0, 0, 2.2), (.02, 0, 2.85)], [.04, .03], 7, "rinde", 1., unrund=.1)
    rand_zopf(b, .16, 2.27, .02, 12)


def heuhaufen(b):
    heuform(b, .82, .78, 2.0, 260, (.88, .92, .66))


def garbe(b):
    """Getreidegarbe, in der Mitte gebunden, Ähren oben."""
    with b.bei():
        b.dreh([(.17, 0), (.125, .3), (.095, .52), (.13, .72), (.2, .95)], 16, "stroh", (1.02, .97, .86), wdh=2, beule=.05, scharf=3)
        b.dreh([(.2, .95), (.1, .99), (0, 1.0)], 12, "stroh", (.9, .85, .7), wdh=2, beule=.1, scharf=3)
        b.dreh([(.094, .49), (.114, .51), (.114, .535), (.094, .555)], 14, "stroh", (.8, .72, .55), wdh=2)
        for i in range(70):
            w, k = b.zufall(0, TAU), b.zufall(.4, 1)
            a, d = (.17 * k * math.cos(w), .17 * k * math.sin(w), .85), eins((.38 * k * math.cos(w), .38 * k * math.sin(w), 1))
            l = b.zufall(.24, .36)
            b.halm(a, d, l, .006, "stroh", (1.1, 1.02, .85), .2)
            s = vek(*a) + d * l * .9 - vek(0, 0, .02)
            q = eins(np.cross(d, vek(math.sin(w * 3), math.cos(w * 3), .2))) * .011
            b.netz([s, s + d * .035 + q, s + d * .1, s + d * .035 - q], [np.cross(q, d)] * 4, uvs("korn", [(.4, .3), (.55, .4), (.45, .7), (.3, .4)]), [(0, 1, 2), (0, 2, 3)], (1.15, 1.08, .9))


# --- Geräte ------------------------------------------------------------------------------------------------
def gabel(b, lang=1.45):
    """Holzgabel mit drei Zinken nach unten, Ursprung an den Zinkenspitzen."""
    b.rohr([(0, 0, .42), (.012, 0, .9), (0, 0, .42 + lang)], [.017, .015, .016], 8, "altholz", (1.05, .9, .72))
    for x in (-.1, 0, .1):
        b.rohr([(x, -.05, 0), (x, .012, .18), (x * .9, .012, .3), (x * .1, 0, .46)], [.005, .012, .013, .014], 6, "altholz", (1.05, .9, .72))


def rechen(b, lang=1.75):
    """Heurechen, steht auf dem Stielende, Zinken oben nach vorn."""
    b.rohr([(0, 0, 0), (.01, 0, .8), (0, 0, lang)], .014, 8, "altholz", (1.08, .92, .72))
    b.brett((-.36, 0, lang), (.36, 0, lang), .034, .03, tafel="altholz", ton=(1.05, .9, .7))
    for i in range(10):
        x = (i - 4.5) * .074
        b.rohr([(x, 0, lang), (x, -.085, lang - .006)], [.0065, .004], 5, "altholz", (1.1, .95, .75))
    for s in (-1, 1):
        b.rohr([(0, 0, lang - .3), (s * .2, 0, lang)], .007, 5, "altholz", WARM, kappe=None)


def sense(b):
    """Sense, Stiel unten, Blatt oben nach links."""
    b.rohr([(0, 0, 0), (.03, 0, .5), (-.01, 0, 1.05), (0, 0, 1.6)], [.017, .016, .016, .017], 8, "altholz", (1.08, .92, .72))
    for z, s in ((.62, 1), (1.02, 1)):
        b.rohr([(.01, 0, z), (.01, -s * .13, z + .02)], .012, 7, "altholz", WARM)
    bogen = lambda v: (-.02 - .74 * v, 0, 1.6 + .02 - .16 * v * v + .05 * v)

    def blatt(u, v):
        x, y, z = bogen(v)
        return x, y + .004 - .012 * u, z - .062 * u * (1 - v ** 3)
    b.flaeche(blatt, 2, 9, "eisen", (1.5, 1.5, 1.6))
    b.rohr([bogen(v) for v in np.linspace(0, 1, 8)], np.linspace(.007, .002, 8), 5, "eisen", 1.2)


def dreschflegel(b):
    b.rohr([(0, 0, 0), (0, 0, 1.42)], .015, 8, "altholz", (1.08, .92, .72))
    b.rohr([(0, 0, 1.42), (.02, 0, 1.47), (.045, 0, 1.42)], .008, 5, "leder", kappe=None)
    b.rohr([(.05, 0, 1.4), (.07, 0, .82)], [.018, .026], 8, "altholz", (.95, .82, .66))


def spaten(b):
    """Holzspaten mit Eisenschuh, Blatt unten."""
    b.rohr([(0, 0, .3), (0, 0, 1.12)], .017, 8, "altholz", (1.08, .92, .72))
    b.rohr([(-.06, 0, 1.12), (.06, 0, 1.12)], .015, 7, "altholz", WARM)
    b.brett((0, 0, .06), (0, 0, .33), .17, .022, (0, 1, 0), "altholz", (1., .86, .7), .008)
    b.brett((0, 0, 0), (0, 0, .11), .176, .026, (0, 1, 0), "eisen", 1.3, .01)


def besen_bei(b):
    """Reisigbesen, auf dem Stiel stehend."""
    b.rohr([(0, 0, 0), (.012, 0, .6), (0, 0, 1.1)], .014, 8, "altholz", (1.08, .92, .72))
    b.dreh([(.018, .98), (.04, 1.03), (.045, 1.12), (.06, 1.22), (.085, 1.4), (0, 1.42)], 12, "stroh", (.52, .38, .26), beule=.06, scharf=3)
    for z in (1.05, 1.13):
        b.dreh([(.044, z), (.051, z + .006), (.046, z + .014)], 10, "altholz", WARM)
    for i in range(80):
        w, k = b.zufall(0, TAU), b.zufall(.3, 1)
        b.halm((.05 * k * math.cos(w), .05 * k * math.sin(w), 1.18), (.26 * k * math.cos(w), .26 * k * math.sin(w), 1), b.zufall(.24, .36), .006, "rinde", (.8, .62, .5), 0)


def besen(b):
    besen_bei(b)


def lehne(b, teile, neig=.17):
    for x, teil in teile:
        with b.bei(x, -.3 + b.zufall(-.03, .03), 0, rx=-neig, ry=b.zufall(-.05, .05)):
            teil(b)


def geraete_acker(b):
    """Rechen, Gabel und Spaten lehnen an einer Wand hinter +y."""
    lehne(b, [(-.42, rechen), (.02, gabel), (.36, spaten)])


def geraete_ernte(b):
    lehne(b, [(-.1, sense), (.28, dreschflegel), (.55, besen)])


def seilrolle(b):
    for i in range(5):
        r, z = .19 - .012 * (i % 2) + b.zufall(-.01, .01), .02 + i * .024
        b.rohr([(r * math.cos(w) + .006 * math.sin(3 * w + i), r * math.sin(w), z + .006 * math.sin(2 * w + i)) for w in np.linspace(0, TAU, 19)], .014, 6, "sack", (1., .9, .72), kappe=None, wdh_v=1)
    b.rohr([(.19, 0, .11), (.3, -.05, .03), (.42, .06, .014), (.5, .2, .014)], .013, 6, "sack", (1., .9, .72))


def schleifstein(b):
    """Schleifstein mit Kurbel über einem Wassertrog."""
    for s in (-1, 1):
        for q in (-1, 1):
            b.brett((s * .19, q * .42, 0), (s * .14, q * .3, .68), .07, .06, (1, 0, 0), "altholz", (.95, .88, .78))
        b.brett((s * .14, -.45, .68), (s * .14, .45, .68), .075, .07, tafel="altholz", ton=(1., .93, .82))
        b.brett((s * .165, -.38, .3), (s * .165, .38, .3), .045, .05, tafel="altholz", ton=DUNKEL)
    with b.bei(-.05, 0, .74, ry=PI / 2):
        b.dreh([(.02, 0), (.31, 0), (.325, .012), (.325, .088), (.31, .1), (.02, .1)], 28, "stein", (.92, .92, .95), wdh=2, scharf=.6)
    b.rohr([(-.2, 0, .74), (.3, 0, .74)], .016, 8, "eisen")
    b.rohr([(.29, 0, .74), (.29, .0, .52)], .012, 6, "eisen")
    b.rohr([(.28, 0, .53), (.42, 0, .53)], .018, 8, "altholz", WARM)
    b.brett((0, -.3, .37), (0, .3, .37), .2, .02, tafel="altholz", ton=DUNKEL)
    for s in (-1, 1):
        b.brett((s * .1, -.31, .43), (s * .1, .31, .43), .02, .12, tafel="altholz", ton=DUNKEL)
        b.brett((-.1, s * .31, .43), (.1, s * .31, .43), .02, .12, tafel="altholz", ton=DUNKEL)


def amboss(b):
    """Amboss auf Eichenklotz, Hammer und Zange dabei."""
    b.dreh([(.29, 0), (.27, .1), (.265, .5)], 20, "rinde", (.9, .85, .8), wdh=2, beule=.04, scharf=3)
    n = 20
    b.netz([(.266 * math.cos(w), .266 * math.sin(w), .5) for w in np.linspace(0, TAU, n, False)], [(0, 0, 1)] * n, uvs("hirn", [(.5 + .48 * math.cos(TAU * i / n), .5 + .48 * math.sin(TAU * i / n)) for i in range(n)]), [(0, i, i + 1) for i in range(1, n - 1)], (.8, .74, .68))
    b.reif(.267, .42, .045, .006, n=24)
    e = (1.25, 1.25, 1.35)
    b.brett((-.15, 0, .53), (.15, 0, .53), .2, .06, tafel="eisen", ton=e, fase=.014)
    b.brett((-.1, 0, .595), (.1, 0, .595), .11, .1, tafel="eisen", ton=e, fase=.025)
    b.brett((-.19, 0, .69), (.15, 0, .69), .125, .11, tafel="eisen", ton=(1.6, 1.6, 1.75), fase=.008)
    b.rohr([(.14, 0, .7), (.24, 0, .712), (.36, 0, .735)], [.056, .042, .008], 12, "eisen", (1.6, 1.6, 1.75))
    with b.bei(-.06, .0, .77, rz=.7):
        b.brett((-.055, 0, 0), (.055, 0, 0), .042, .042, tafel="eisen", ton=1.3, fase=.007)
        b.rohr([(0, 0, 0), (0, -.32, -.012)], .012, 7, "altholz", WARM)
    for s in (-1, 1):
        b.rohr([(.16 + s * .035, .12, .512), (.165, -.02, .512), (.16 - s * .02, -.06, .512), (.165 - s * .003, -.11, .512)], .007, 5, "eisen", 1.2)


def pflug(b):
    """Beetpflug: Pflugbaum, Sterzen, Schar und Streichbrett."""
    b.brett((-1.35, 0, .5), (.55, 0, .42), .1, .11, tafel="altholz", ton=(1., .93, .82), krumm=.05, teile=5)
    for s in (-1, 1):
        b.rohr([(.3, s * .03, .1), (.62, s * .12, .42), (1.05, s * .27, .92), (1.2, s * .29, .97)], [.032, .03, .025, .02], 8, "altholz", (1.05, .92, .76))
    b.rohr([(.72, -.155, .52), (.72, .155, .52)], .015, 7, "altholz", WARM)
    b.brett((-.28, 0, .06), (.5, 0, .06), .1, .1, tafel="altholz", ton=DUNKEL)
    b.brett((.08, 0, .08), (.05, 0, .48), .11, .055, (1, 0, 0), "altholz", ton=DUNKEL)
    b.brett((-.56, 0, .48), (-.47, 0, .0), .05, .016, (1, 0, 0), "eisen", 1.3, .003)
    b.netz([(-.6, -.02, .0), (-.2, -.17, .03), (-.2, .05, .03), (-.2, -.02, .13)], [(-.2, -.3, .9)] * 4, uvs("eisen", [(0, 0), (.6, .4), (.2, .4), (.5, .6)]), [(0, 1, 3), (0, 3, 2)], 1.5)
    b.flaeche(lambda u, v: (-.32 + .75 * v, -.05 - .16 * v - .06 * u * v - .02 * math.sin(u * 3), .05 + .3 * u + .02 * v), 4, 5, "altholz", (.95, .85, .72))
    for s in (-1, 1):
        with b.bei(-1.15, s * .3, 0):
            rad(b, .3, 6, .035)
    b.rohr([(-1.15, -.36, .3), (-1.15, .36, .3)], .028, 8, "altholz", DUNKEL)
    b.brett((-1.15, 0, .3), (-1.15, 0, .5), .16, .07, (1, 0, 0), "altholz", DUNKEL)


def egge(b):
    """Holzegge, an die Wand gelehnt: liegt hier flach, das Spiel kippt sie nicht."""
    with b.bei(0, 0, .03, rx=1.25):
        for i in range(4):
            x = (i - 1.5) * .36
            b.brett((x, 0, 0), (x, 1.15, 0), .07, .06, tafel="altholz", ton=(1., .92, .8))
            for k in range(5):
                b.rohr([(x, .1 + k * .24, .045), (x, .1 + k * .24, -.13)], [.013, .005], 5, "eisen")
        for y in (.18, .58, .98):
            b.brett((-.62, y, .045), (.62, y, .045), .06, .035, tafel="altholz", ton=DUNKEL)


def joch(b):
    """Doppeljoch für Ochsen, lehnt an der Wand."""
    with b.bei(0, 0, .55, rx=-.2):
        b.rohr([(-.68, 0, -.03), (-.45, 0, .07), (-.22, 0, .02), (0, 0, .05), (.22, 0, .02), (.45, 0, .07), (.68, 0, -.03)], [.035, .055, .06, .065, .06, .055, .035], 10, "eiche", (.92, .84, .72), unrund=.04)
        for s in (-1, 1):
            b.rohr([(s * .33, 0, .03), (s * .33, 0, -.3), (s * .4, 0, -.47), (s * .47, 0, -.47), (s * .56, 0, -.3), (s * .56, 0, .03)], .013, 7, "altholz", WARM)
        b.rohr([(.05 * math.cos(w), -.02, -.06 + .06 * math.sin(w)) for w in np.linspace(0, TAU, 13)], .009, 6, "eisen", kappe=None)


# --- Fuhrwerk ------------------------------------------------------------------------------------------------
def rad(b, r=.5, speichen=10, dick=.055, ton=(.92, .84, .72)):
    """Speichenrad, Achse längs y, steht auf z = 0."""
    n = speichen * 3
    with b.bei(0, 0, r, rx=PI / 2):
        k = dick * .8
        b.dreh([(r - .075, -k / 2), (r - .009, -k / 2), (r - .008, k / 2), (r - .075, k / 2), (r - .075, -k / 2)], n, "eiche", ton, wdh=max(2, speichen // 2), scharf=.6)
        b.dreh([(r - .01, -k / 2 - .001), (r, -k / 2 + .002), (r, k / 2 - .002), (r - .01, k / 2 + .001)], n, "eisen", .95, wdh=2, scharf=.6)
        nabe = r * .16 + .012
        b.dreh([(.0, -dick * 1.75), (nabe * .72, -dick * 1.75), (nabe, -dick * .8), (nabe * 1.06, 0), (nabe, dick * .8), (nabe * .72, dick * 1.75), (0, dick * 1.75)], 14, "eiche", (.72, .65, .56), scharf=.9)
        for z in (-1.35, 1.1):
            b.reif(nabe * .83, dick * z, .016, .006, n=14, r2=nabe * .86)
        for i in range(speichen):
            w = TAU * (i + .5) / speichen
            c, s = math.cos(w), math.sin(w)
            b.brett((nabe * .9 * c, nabe * .9 * s, 0), ((r - .07) * c, (r - .07) * s, 0), .034, .026, (0, 0, 1), "eiche", ton, .006)


def wagenrad(b):
    """Rad, an eine Wand hinter +y gelehnt."""
    with b.bei(0, -.12, 0, rx=-.2):
        rad(b)


def karren(b):
    """Zweirädriger Karren, auf den Holmen abgestellt, Ladefläche leer."""
    neig = -.13
    for s in (-1, 1):
        with b.bei(0, s * .66, 0):
            rad(b, .55, 10)
    b.rohr([(0, -.78, .55), (0, .78, .55)], .035, 8, "altholz", DUNKEL)
    with b.bei(0, 0, .6, ry=neig):
        for s in (-1, 1):
            b.brett((.95, s * .42, .035), (-2.05, s * .36, .035), .075, .085, tafel="altholz", ton=(1., .93, .82), teile=3)
            for z in (.18, .34):
                b.brett((-.75, s * .5, z), (.9, s * .5, z), .028, .13, tafel="altholz", ton=(1., .93, .82))
            for x in (-.7, .1, .85):
                b.brett((x, s * .47, .0), (x, s * .52, .47), .06, .045, (1, 0, 0), "altholz", DUNKEL)
        for i in range(7):
            b.brett((-.7 + i * .25, -.49, .09), (-.7 + i * .25, .49, .09), .235, .026, tafel="altholz")
        for z in (.18, .34):
            b.brett((-.78, -.5, z), (-.78, .5, z), .028, .13, tafel="altholz")
        b.brett((-1.35, -.4, .035), (-1.35, .4, .035), .05, .05, tafel="altholz", ton=DUNKEL)
    b.brett((-1.55, 0, 0), (-1.5, 0, .36), .06, .05, (0, 1, 0), "altholz", ton=DUNKEL)
    b.brett((-1.5, -.38, .36), (-1.5, .38, .36), .05, .05, tafel="altholz", ton=DUNKEL)


def karren_mist(b):
    karren(b)
    with b.bei(.1, 0, .72, ry=-.1):
        b.flaeche(lambda u, v: ((-.8 + 1.6 * u), (-.47 + .94 * v), .3 * (math.sin(PI * u) * math.sin(PI * v)) ** .4 + .03 * math.sin(9 * u + 7 * v)), 12, 9, "stroh", (.86, .9, .64), wdh=(2, 2))
        for i in range(160):
            u, v, a = b.zufall(.03, .97), b.zufall(.03, .97), b.zufall(0, TAU)
            b.halm((-.8 + 1.6 * u, -.47 + .94 * v, .3 * (math.sin(PI * u) * math.sin(PI * v)) ** .4), (math.cos(a), math.sin(a), b.zufall(-.1, .6)), b.zufall(.14, .3), .009, "stroh", (.92, .95, .68), .3)


def leiterwagen(b):
    """Vierrädriger Erntewagen mit Leiterseiten und Deichsel nach -x."""
    for x, r in ((-1.0, .43), (1.05, .54)):
        for s in (-1, 1):
            with b.bei(x, s * .68, 0):
                rad(b, r, 10 if r > .5 else 8)
        b.rohr([(x, -.82, r), (x, .82, r)], .036, 8, "altholz", DUNKEL)
        b.brett((x, -.52, (r + .74) / 2 - .02), (x, .52, (r + .74) / 2 - .02), .12, .74 - r, tafel="altholz", ton=(.85, .77, .68), fase=.012)
    b.brett((-1.15, 0, .62), (1.5, 0, .64), .1, .1, tafel="altholz", ton=DUNKEL)
    for i in range(4):
        y = (i - 1.5) * .2
        b.brett((-1.55, y, .79), (1.6, y, .79), .19, .032, tafel="altholz", ton=(1., .94, .84), teile=2)
    for s in (-1, 1):
        for z, y in ((.84, .44), (1.38, .72)):
            b.rohr([(-1.72, s * y, z), (0, s * y, z + .012), (1.75, s * y, z)], [.028, .032, .028], 8, "altholz", (1.02, .92, .78), unrund=.05)
        for i in range(13):
            x = -1.55 + i * .26
            b.rohr([(x, s * .44, .84), (x, s * .72, 1.38)], .013, 6, "altholz", (1.05, .93, .76), kappe=None)
        for x in (-1.0, 1.05):
            b.brett((x, s * .5, .72), (x, s * .78, 1.3), .065, .05, (1, 0, 0), "altholz", DUNKEL)
    b.brett((-1.2, 0, .5), (-3.35, 0, .09), .085, .085, tafel="altholz", ton=(1., .93, .82), spitz=.7, teile=3)
    b.rohr([(-3.05, -.36, .19), (-3.02, 0, .2), (-3.05, .36, .19)], [.02, .028, .02], 7, "altholz", (1., .9, .75))
    for i in range(70):
        a = b.zufall(0, TAU)
        b.halm((b.zufall(-1.4, 1.5), b.zufall(-.38, .38), .81), (math.cos(a), math.sin(a), .1), b.zufall(.14, .3), .009, "stroh", 1.)


def schubkarre(b):
    """Schubkarre mit einem Rad vorn bei -x."""
    with b.bei(-.62, 0, 0):
        rad(b, .24, 6, .04)
    b.rohr([(-.62, -.17, .24), (-.62, .17, .24)], .018, 7, "eisen")
    for s in (-1, 1):
        b.brett((-.7, s * .14, .23), (.85, s * .29, .44), .05, .05, tafel="altholz", ton=(1., .92, .8), teile=2)
        b.brett((.32, s * .24, 0), (.24, s * .24, .38), .05, .045, (1, 0, 0), "altholz", DUNKEL)
        for z in (.09, .2):
            b.brett((-.35, s * (.21 + z * .3), .3 + z), (.36, s * (.25 + z * .3), .4 + z), .022, .105, tafel="altholz")
    for i in range(4):
        b.brett((-.33 + i * .19, -.24, .325 + i * .026), (-.33 + i * .19, .24, .325 + i * .026), .18, .022, tafel="altholz")
    for z in (.09, .2):
        b.brett((-.41 - z * .2, -.24 - z * .2, .3 + z), (-.41 - z * .2, .24 + z * .2, .3 + z), .022, .105, tafel="altholz")


# --- Hof und Tiere -------------------------------------------------------------------------------------------
def futtertrog(b):
    """Trog aus einem ausgehöhlten Stamm auf zwei Klötzen."""
    n = 12
    aussen = lambda u, v: (-.85 + 1.7 * v, -.25 * math.cos(PI * u), .5 - .3 * math.sin(PI * u))
    innen = lambda u, v: (-.76 + 1.52 * v, .2 * math.cos(PI * u), .5 - .2 * math.sin(PI * u))
    b.flaeche(aussen, n, 5, "altholz", (.82, .76, .68), wdh=(1, 1))
    b.flaeche(innen, n, 5, "altholz", (.6, .55, .5))
    for s in (-1, 1):
        b.brett((-.85, s * .225, .5), (.85, s * .225, .5), .055, .012, tafel="altholz", ton=(.95, .88, .78), fase=.004, teile=3)
        b.brett((s * .805, -.2, .496), (s * .805, .2, .496), .09, .014, tafel="spalt", fase=.003)
        rand = [(s * .848, .25 * math.cos(PI * i / 8), .5 - .3 * math.sin(PI * i / 8)) for i in range(9)]
        b.netz(rand, [(s, 0, 0)] * 9, uvs("hirn", [(.5 + .45 * math.cos(PI * i / 8), .75 - .5 * math.sin(PI * i / 8)) for i in range(9)]), [(0, i, i + 1) for i in range(1, 8)], 1.)
        rand = [(s * .76, .2 * math.cos(PI * i / 8), .5 - .2 * math.sin(PI * i / 8)) for i in range(9)]
        b.netz(rand, [(-s, 0, 0)] * 9, uvs("hirn", [(.5 + .4 * math.cos(PI * i / 8), .75 - .4 * math.sin(PI * i / 8)) for i in range(9)]), [(0, i, i + 1) for i in range(1, 8)], .7)
        b.brett((s * .55, -.26, .11), (s * .55, .26, .11), .16, .22, tafel="altholz", ton=DUNKEL, fase=.015)
    b.flaeche(lambda u, v: (-.75 + 1.5 * u, -.18 + .36 * v, .4 + .015 * math.sin(9 * u + 5 * v)), 8, 3, "korn", (.8, .75, .62), wdh=(4, 1))


def steintrog(b):
    for s in (-1, 1):
        b.brett((-.62, s * .27, .22), (.62, s * .27, .22), .12, .44, tafel="stein", ton=(1., .97, .92), fase=.025, ende="stein", teile=3)
        b.brett((s * .56, -.22, .219), (s * .56, .22, .219), .12, .43, tafel="stein", ton=(.97, .94, .9), fase=.025, ende="stein")
    b.brett((-.55, 0, .06), (.55, 0, .06), .5, .1, tafel="stein", ton=.7, fase=0)
    b.netz([(-.52, -.22, .34), (.52, -.22, .34), (.52, .22, .34), (-.52, .22, .34)], [(0, 0, 1)] * 4, uvs("wachs", [(.1, .1), (.9, .1), (.9, .5), (.1, .5)]), [(0, 1, 2), (0, 2, 3)], (.17, .22, .22))


def huehnerkorb(b):
    """Glockenförmiger Korb, unter dem eine Glucke sitzt."""
    n = 18
    for i in range(n):
        w = TAU * i / n
        b.rohr([(.4 * math.cos(w), .4 * math.sin(w), 0), (.38 * math.cos(w), .38 * math.sin(w), .24), (.25 * math.cos(w), .25 * math.sin(w), .47), (.06 * math.cos(w), .06 * math.sin(w), .56)], .008, 5, "altholz", (.98, .82, .6), kappe=None)
    for r, z in ((.402, .03), (.4, .08), (.383, .25), (.3, .42), (.17, .535)):
        rand_zopf(b, r, z, .01, 20)
    b.rohr([(.05 * math.cos(w), 0, .555 + .05 * math.sin(w)) for w in np.linspace(0, PI, 7)], .009, 6, "geflecht", kappe=None)
    strohmatte(b, 40, .32, .01)


def huehnerstiege(b):
    """Hühnerhaus auf Beinen mit Leiter, Front nach -y."""
    x, y, h = .55, .4, .55
    for s in (-1, 1):
        for q in (-1, 1):
            b.brett((s * x, q * y, 0), (s * x, q * y, 1.15 if q > 0 else 1.28), .07, .07, tafel="altholz", ton=DUNKEL)
    for i in range(5):
        z = h + .06 + i * .122
        b.brett((-x, y, z), (x, y, z), .022, .118, tafel="altholz", ton=(.95, .9, .82))
        for s in (-1, 1):
            b.brett((s * x, -y, z), (s * x, y, z), .022, .118, tafel="altholz", ton=(.95, .9, .82))
        if i in (0, 4):
            b.brett((-x, -y, z), (x, -y, z), .022, .118, tafel="altholz")
        else:
            b.brett((-x, -y, z), (-.14, -y, z), .022, .118, tafel="altholz")
            b.brett((.14, -y, z), (x, -y, z), .022, .118, tafel="altholz")
    b.brett((-x, 0, h), (x, 0, h), 2 * y, .03, tafel="altholz", ton=DUNKEL)
    b.brett((-.2, .1, h + .02), (.2, .1, h + .02), .4, .02, tafel="erde", ton=.35, fase=0)
    for i in range(6):
        yy = -.6 + i * .235
        b.brett((-.7, yy, 1.36 - i * .032 + .012 * (i % 2)), (.7, yy, 1.36 - i * .032 + .012 * (i % 2)), .25, .022, (0, .13, 1), "altholz", (.88, .85, .8))
    b.brett((0, -1.12, 0), (0, -y - .02, h + .01), .17, .025, tafel="altholz")
    for i in range(6):
        t = (i + .7) / 6.6
        b.brett((-.08, -1.12 + t * .7, t * .56 + .02), (.08, -1.12 + t * .7, t * .56 + .02), .02, .016, tafel="altholz", fase=0)


def bienenkorb_bei(b, x=0, y=0, z=0):
    """Lüneburger Stülper aus Strohwülsten."""
    with b.bei(x, y, z, rz=b.zufall(-.2, .2)):
        prof = []
        for i in range(11):
            t = i / 10.5
            r = .205 * math.sqrt(max(0, 1 - max(0, (t - .42) / .6) ** 2.2)) + .004
            for k, d in ((0, 0), (.33, .012), (.66, .012)):
                prof.append((r + d - .02 * k * (t > .6), (i + k) * .036))
        prof.append((0, .40))
        b.dreh(prof, 18, "stroh", (.95, .88, .72), wdh=3, scharf=3)
        b.dreh([(.018, .385), (.02, .42), (0, .43)], 8, "stroh", .8)
        b.brett((-.035, -.215, .02), (.035, -.215, .02), .016, .032, tafel="erde", ton=.25, fase=0)


def bienenkorb(b):
    bienenkorb_bei(b)


def bienenstand(b):
    """Überdachtes Bord für vier Bienenkörbe, die das Spiel daraufstellt."""
    for s in (-1, 0, 1):
        b.brett((s * 1.1, .3, 0), (s * 1.1, .3, 1.5), .08, .08, tafel="altholz", ton=DUNKEL)
        b.brett((s * 1.1, -.28, 0), (s * 1.1, -.28, 1.72), .08, .08, tafel="altholz", ton=DUNKEL)
        b.brett((s * 1.1, -.5, 1.76), (s * 1.1, .48, 1.5), .07, .06, tafel="altholz", ton=DUNKEL)
    for i in range(3):
        b.brett((-1.2, -.22 + i * .2, .48), (1.2, -.22 + i * .2, .48), .19, .035, tafel="altholz")
    for y in (-.28, .3):
        b.brett((-1.15, y, .43), (1.15, y, .43), .05, .07, tafel="altholz", ton=DUNKEL)
    for i in range(4):
        b.brett((-1.18, .345, .62 + i * .22), (1.18, .345, .62 + i * .22), .022, .21, tafel="altholz", ton=(.9, .86, .8))
    for i in range(5):
        b.brett((-1.32, -.52 + i * .245, 1.83 - i * .063 + .012 * (i % 2)), (1.32, -.52 + i * .245, 1.83 - i * .063 + .012 * (i % 2)), .27, .024, (0, .26, 1), "altholz", (.86, .84, .8), teile=2)


def flechtzaun(b):
    """Zaunfeld aus Haselruten, 1,8 m lang, längs x."""
    for i in range(7):
        x = -.9 + i * .3
        b.rohr([(x, 0, -.05), (x + b.zufall(-.015, .015), 0, b.zufall(1.0, 1.14))], [.024, .019], 7, "rinde", (1.1, 1., .85), kappe="spalt", unrund=.08)
    for z in range(17):
        phase, h = z % 2 * PI, .07 + z * .054
        dick = b.zufall(.0155, .021)
        if not b.fein and z % 2:   # jede zweite Rute, dafür dicker
            b.rng.random(5)
            continue
        b.rohr([(-.96 + 1.92 * i / 18, .032 * math.cos(PI * (i / 3 - .2) + phase), h + .008 * math.sin(i * 1.3 + z)) for i in range(19)], dick * (1 if b.fein else 1.75), 5, "altholz", (.92, .76, .58), .22, kappe="spalt", wdh_v=1)


def gatter(b):
    """Weidegatter aus Spaltlatten."""
    for s in (-1, 1):
        b.rohr([(s * 1.22, 0, -.05), (s * 1.22, 0, 1.25)], [.07, .062], 9, "rinde", 1., kappe="spalt", unrund=.05)
        b.brett((s * 1.08, -.0, .14), (s * 1.08, 0, 1.12), .07, .045, (0, 1, 0), "altholz", DUNKEL)
    for z in (.22, .47, .74, 1.02):
        b.brett((-1.12, -.035, z), (1.12, -.035, z), .028, .095, tafel="altholz", krumm=.01)
    b.brett((-1.05, -.065, .22), (1.05, -.065, 1.0), .026, .08, tafel="altholz")


def reuse(b):
    """Fischreuse aus Weide, liegt am Ufer."""
    with b.bei(-.45, 0, .17, ry=PI / 2):
        b.dreh([(.17, 0), (.165, .3), (.12, .7), (.05, .95)], 18, "geflecht", WEIDE, wdh=2)
        b.dreh([(.17, 0), (.11, .1), (.05, .3)], 18, "geflecht", (.7, .6, .48), wdh=2)
        rand_zopf(b, .172, 0, .012, 18)
        rand_zopf(b, .05, .95, .01, 10)


def waschbank(b):
    """Schräges Waschbrett auf Beinen, Bleuel und nasses Tuch."""
    b.brett((-.5, 0, .46), (.45, 0, .62), .46, .05, tafel="altholz", ton=(.95, .92, .88), teile=3)
    for s in (-1, 1):
        b.rohr([(.42, s * .2, 0), (.36, s * .17, .6)], .025, 7, "altholz", DUNKEL)
        b.rohr([(-.46, s * .2, 0), (-.4, s * .17, .46)], .025, 7, "altholz", DUNKEL)
    b.flaeche(lambda u, v: (-.1 + .42 * u, -.28 + .5 * v, .565 + .16 * u - .0 + .022 * math.sin(14 * u + 3 * v) - (.34 * (.12 - v) / .12 if v < .12 else 0) * 1.), 10, 12, "leinen", (.95, .95, .95))
    with b.bei(-.33, .05, .53, ry=-.165, rz=1.2):
        b.brett((-.02, 0, 0), (.2, 0, 0), .1, .03, tafel="eiche", ton=WARM, fase=.008)
        b.rohr([(-.02, 0, 0), (-.16, 0, 0)], .014, 7, "eiche", WARM)


def trockengestell(b):
    """Stangengestell. Kräuter und Zwiebeln hängt das Spiel auf 1,71 m daran."""
    for s in (-1, 1):
        for q in (-1, 1):
            b.rohr([(s * .95, q * .42, 0), (s * .9, -q * .05, 1.85)], [.03, .022], 7, "rinde", 1.05, unrund=.08)
    b.rohr([(-1.08, 0, 1.74), (0, 0, 1.72), (1.08, 0, 1.74)], .022, 8, "altholz", (1.02, .9, .74))


def vorratsbank(b):
    """Bord für die Hauswand, oben auf 0,515 m."""
    for i in range(2):
        b.brett((-.55, -.1 + i * .16, .5), (.55, -.1 + i * .16, .5), .15, .03, tafel="altholz")
    for s in (-1, 1):
        b.brett((s * .42, -.02, 0), (s * .42, -.02, .485), .3, .035, (1, 0, 0), "altholz", DUNKEL)


def kerze(b):
    """Talglicht im eisernen Halter."""
    b.dreh([(0, 0), (.055, 0), (.06, .01), (.05, .012), (.012, .014), (.012, .05), (.018, .055), (.018, .07)], 14, "eisen", 1.2)
    b.dreh([(.0135, .05), (.013, .14), (.009, .146), (0, .143)], 10, "wachs")
    b.rohr([(0, 0, .14), (.002, 0, .155)], .0015, 4, "hell", .15, kappe=None)


def wolle(b):
    """Korb mit gesponnener Wolle und Spindel."""
    korb(b, .17, .2, False)
    for i, ton in enumerate(((1., .98, .92), (.95, .5, .4), (.5, .62, .8), (1., .85, .5), (.9, .88, .84))):
        w = i * TAU / 5
        with b.bei(.095 * math.cos(w), .095 * math.sin(w), .16 + .02 * (i % 2), rx=b.zufall(-1, 1), ry=b.zufall(-1, 1)):
            b.knolle(.072, (12, 8), "wolle", ton, lambda w, h: 1 + .02 * math.sin(14 * h + 3 * w), .03)
    b.rohr([(-.12, -.1, .16), (.14, .06, .31)], [.004, .006], 6, "eiche", WARM)


def tuchballen(b):
    for i, (x, z, ton) in enumerate(((-.17, .075, (.13, .22, .38)), (.0, .078, (.82, .76, .64)), (.17, .074, (.45, .13, .09)), (-.085, .215, (.56, .39, .14)), (.09, .218, (.2, .26, .13)))):
        b.rohr([(x, -.4, z), (x, .4, z)], .078, 14, "leinen", ton, .04, kappe="leinen", unrund=.03)


# Startwert, Sichtweite in Metern, ob es im Weg steht (sonst geht der Spieler hindurch oder es liegt auf etwas).
DINGE = {
    "apfel": (apfel, 14, False), "birne": (birne, 14, False), "obstkiste": (obstkiste, 45, True), "birnenkorb": (birnenkorb, 38, True),
    "kohl": (kohl, 32, False), "kohlkiste": (kohlkiste, 45, True), "rueben": (rueben, 26, False), "zwiebelzopf": (zwiebelzopf, 34, False),
    "zwiebelkorb": (zwiebelkorb, 34, False), "eierkorb": (eierkorb, 28, False), "brotlaib": (brotlaib, 28, False), "kaese": (kaese, 26, False),
    "kraeuterbund": (kraeuterbund, 32, False), "weidenkorb": (weidenkorb, 40, True), "waeschekorb": (waeschekorb, 45, True),
    "flechtkorb": (flechtkorb_gross, 45, True), "kiepe": (kiepe, 45, True), "lattenkiste": (lattenkiste, 45, True), "truhe": (truhe, 55, True),
    "getreidesack": (getreidesack, 60, True), "sack_offen": (sack_offen, 48, True), "sack_liegend": (sack_liegend, 48, True),
    "weinfass": (weinfass, 70, True), "regenfass": (regenfass, 70, True), "fass_liegend": (fass_liegend, 80, True), "holzeimer": (eimer, 38, True),
    "wassereimer": (wassereimer, 38, True), "zuber": (zuber, 55, True), "butterfass": (butterfass, 45, True), "melkschemel": (melkschemel, 38, True),
    "steinkrug": (steinkrug, 26, False), "wasserkrug": (wasserkrug, 32, False), "schale": (schale, 22, False), "milchsatte": (milchsatte, 22, False),
    "holzbecher": (becher, 18, False), "bierkrug": (bierkrug, 22, False), "teller": (teller, 20, False), "loeffel": (loeffel, 13, False),
    "kessel": (kessel, 60, True), "holztisch": (holztisch, 75, True), "arbeitstisch": (arbeitstisch, 70, True), "sitzbank": (sitzbank, 65, True),
    "stammbank": (halbstammbank, 65, True), "holzstapel": (holzstapel, 85, True), "holzstapel_klein": (holzstapel_klein, 75, True),
    "scheite": (scheite, 40, False), "hackklotz": (hackklotz, 58, True), "balken": (balken, 90, True), "brettstapel": (brettstapel, 85, True),
    "saegebock": (saegebock, 65, True), "steinhaufen": (steinhaufen, 70, True), "feldstein": (feldstein, 60, True), "muehlstein": (muehlstein, 70, True),
    "streu": (streu, 34, False), "misthaufen": (misthaufen, 90, True), "heuschober": (heuschober, 130, True), "heuhaufen": (heuhaufen, 85, True),
    "garbe": (garbe, 75, True), "geraete_acker": (geraete_acker, 58, True), "geraete_ernte": (geraete_ernte, 58, True),
    "besen": (besen, 45, False), "seilrolle": (seilrolle, 30, False), "schleifstein": (schleifstein, 65, True),
    "amboss": (amboss, 58, True), "pflug": (pflug, 80, True), "egge": (egge, 75, True), "joch": (joch, 55, True), "wagenrad": (wagenrad, 70, True),
    "karren": (karren, 100, True), "heukarren": (karren_mist, 100, True), "leiterwagen": (leiterwagen, 120, True), "schubkarre": (schubkarre, 70, True),
    "futtertrog": (futtertrog, 65, True), "steintrog": (steintrog, 70, True), "huehnerkorb": (huehnerkorb, 50, True), "huehnerstiege": (huehnerstiege, 80, True),
    "bienenkorb": (bienenkorb, 45, True), "bienenstand": (bienenstand, 100, True), "flechtzaun": (flechtzaun, 90, True), "gatter": (gatter, 90, True),
    "reuse": (reuse, 45, True), "waschbank": (waschbank, 55, True), "trockengestell": (trockengestell, 75, True), "vorratsbank": (vorratsbank, 50, True),
    "kerze": (kerze, 20, False), "wollkorb": (wolle, 34, True), "tuchballen": (tuchballen, 40, False),
}
