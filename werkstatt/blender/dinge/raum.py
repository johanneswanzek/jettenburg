"""Dorfdinge, die Räume bilden: Zäune, Mauern, Dächer, Beete. Dazu alles, was den Fuß der Häuser und den Boden benutzt zeigt.

Aufbau wie formen.py: Meter, z nach oben, Vorderseite nach -y. RAUM nennt je Ding Startwert, Sichtweite und ob es im Weg steht.
"""

import math

from atlas import feld
from bau import PI, TAU, eins, vek
from formen import DUNKEL, GRAU, WARM, flechtzaun, heuform, kopfkohl, scheit, stein_form

GRUEN, MATT, MOOS, FELS = (1., 1.02, .9), (1.12, 1., .8), (.62, .60, .44), (.80, .82, .85)


# --- Pflanzen aus einzelnen Blättern ---------------------------------------------------------------------
def blatt(b, ort, richtung, lang, breit, ton=GRUEN, fall=.35, streu=.22):
    """Ein Blatt mit geknickter Mitte, das sich nach außen neigt. Die leichte Fassung nimmt nur jedes zweite, dafür breiter."""
    b.blaetter = getattr(b, "blaetter", 0) + 1
    ton, dreh = b._ton(ton, streu), b.rng.random() - .5
    if not b.fein:
        if b.blaetter % 2:
            return
        breit *= 1.45
    a, d = vek(*ort), eins(richtung)
    q = eins(vek(-d[1], d[0], dreh * .8) if abs(d[0]) + abs(d[1]) > .05 else vek(1, dreh, 0)) * breit / 2
    m, e = a + d * lang * .5, a + d * lang - vek(0, 0, fall * lang)
    n = eins(vek(d[0] * .35, d[1] * .35, 1))
    l, u, r, o = feld("kraut")
    mitte, dritt = (l + r) / 2, (r - l) / 6.4
    b.netz([a, m - q, m + q, e], [n, n + q * 2, n - q * 2, n], [(mitte, u), (mitte - dritt, (u + o) / 2), (mitte + dritt, (u + o) / 2), (mitte, o)],
           [(0, 2, 1), (1, 2, 3)], ton)


def staude(b, x, y, hoch, paare, lang, breit, ton=GRUEN, stiel=.005, neig=.12):
    """Stiel mit Blattpaaren, nach oben kleiner."""
    w, s = b.zufall(0, TAU), (b.zufall(-neig, neig), b.zufall(-neig, neig))
    b.rohr([(x, y, 0), (x + s[0] * hoch, y + s[1] * hoch, hoch)], [stiel, stiel * .5], 4, "kraut", (1.1, 1., .7), kappe=None)
    for i in range(paare):
        t = (i + .6) / paare
        k = 1.1 - .65 * t
        for seite in (0, PI):
            a = w + i * 1.57 + seite + b.zufall(-.3, .3)
            blatt(b, (x + s[0] * hoch * t, y + s[1] * hoch * t, hoch * t), (math.cos(a), math.sin(a), .45), lang * k, breit * k, ton)
    return x + s[0] * hoch, y + s[1] * hoch


def rosette(b, x, y, n, lang, breit, ton=GRUEN, steil=.5):
    for i in range(n):
        a = i * 2.4 + b.zufall(-.3, .3)
        blatt(b, (x, y, .01), (math.cos(a), math.sin(a), steil * b.zufall(.7, 1.5)), lang * b.zufall(.7, 1.1), breit * b.zufall(.8, 1.1), ton, .3)


def grasbusch(b, x, y, n, hoch, ton=MATT):
    for _ in range(n):
        a, r = b.zufall(0, TAU), b.zufall(0, .05)
        blatt(b, (x + r * math.cos(a), y + r * math.sin(a), 0), (math.cos(a) * .4, math.sin(a) * .4, 1), hoch * b.zufall(.55, 1.1), .013, ton, .12)


def bluete(b, x, y, z, r, ton, tafel):
    b.blueten = getattr(b, "blueten", 0) + 1
    if not b.fein:   # jede zweite Blüte, dafür größer
        if b.blueten % 2:
            b.rng.random(2)
            return
        r *= 1.3
    with b.bei(x, y, z):
        b.knolle((r, r, r * .55), (6, 4), tafel, ton, streu=.1)


def lesestein(b, rx, ry, rz, n=(8, 5), ton=FELS, streu=.24):
    """Kantiger Feldstein mit flachen Seiten, passt in eine Mauer."""
    p = b.rng.random(4) * TAU

    def form(w, h):
        eckig = (abs(math.cos(w)) ** 5 + abs(math.sin(w)) ** 5) ** -.2
        return eckig * min(1.42, (1.02 - h * h) ** -.24) * (1 + .07 * math.sin(3 * w + p[0] + 2 * h) + .05 * math.sin(5 * w + p[1] - 3 * h))
    b.knolle((rx, ry, rz), n if b.fein else (6, 4), "stein", vek(*ton) * vek(1 + .06 * math.sin(p[2]), 1, 1 - .06 * math.sin(p[2])), form, streu)


def moos(b, x, y, z, r):
    """Flaches Polster, fast ohne Höhe."""
    with b.bei(x, y, z, rz=b.zufall(0, TAU)):
        b.knolle((r, r * .62, .009), (8, 4), "kraut", MOOS, lambda w, h: 1 + .22 * math.sin(3 * w) + .12 * math.sin(5 * w + 1), .3)


# --- Zäune und Mauern --------------------------------------------------------------------------------------
def staketen(b, lang, alt):
    n = round(lang / .135)
    for x in (-lang / 2 + .12, lang / 2 - .12):
        b.rohr([(x, .05, -.08), (x + b.zufall(-.03, .03) * (1 + alt), .05, 1.02)], [.055, .048], 8, "rinde", 1., kappe="spalt", unrund=.08)
    for z in (.3, .78):
        b.brett((-lang / 2, .012, z + b.zufall(-.04, .04) * alt), (lang / 2, .012, z - b.zufall(0, .09) * alt), .05, .035, (0, 1, 0), "altholz", DUNKEL, krumm=.015)
    for i in range(n):
        x, fehlt = -lang / 2 + (i + .5) * lang / n, b.zufall(0, 1)
        hoch, schief, br = b.zufall(.92, 1.12) - alt * b.zufall(0, .22), b.zufall(-.02, .02) * (1 + 3.5 * alt), b.zufall(.06, .088)
        if alt and fehlt < .16:
            b.rng.random(16)
            continue
        with b.bei(x, -.02, 0, ry=schief):
            b.brett((0, 0, .02), (0, 0, hoch - .09), br, .022, (0, 1, 0), "altholz", GRAU, fase=.004, streu=.24)
            b.brett((0, 0, hoch - .09), (0, 0, hoch), br, .022, (0, 1, 0), "altholz", GRAU, fase=0, spitz=.12)


def staketenzaun(b):
    """Gespaltene Staketen an zwei Riegeln, ein Feld von 2,4 m."""
    staketen(b, 2.4, 0)


def staketenzaun_alt(b):
    """Dasselbe Feld, verwittert: Staketen fehlen und stehen schief, unten wächst Kraut hinein."""
    staketen(b, 2.4, 1)
    for i in range(9):
        x = -1.1 + i * .27
        grasbusch(b, x + b.zufall(-.1, .1), b.zufall(-.07, .0), 7, b.zufall(.2, .42))
        if i % 3 == 1:
            staude(b, x, -.06, b.zufall(.4, .75), 6, .12, .06)


def stangenzaun(b):
    """Schrägzaun: gekreuzte Pfähle tragen lange Spaltstangen."""
    for x in (-1.15, 0, 1.15):
        for s in (-1, 1):
            b.rohr([(x + s * .04, -s * .3, -.05), (x - s * .02, s * .2, 1.18)], [.042, .034], 7, "rinde", 1., kappe="spalt", unrund=.08)
    for i, (y, z) in enumerate(((.0, .8), (-.02, .9), (-.13, .42), (.14, .47))):
        b.rohr([(-1.42 + b.zufall(-.1, .1), y, z), (0, y + .012, z - .02), (1.42 + b.zufall(-.1, .1), y, z + b.zufall(-.03, .03))], [.045, .042, .034], 7, "altholz" if i % 2 else "rinde", GRAU, kappe="spalt", unrund=.12)


def flechtzaun_bewachsen(b):
    """Flechtzaun, an dem Zaunwinde und Hopfen hochklettern."""
    flechtzaun(b)
    for i in range(7):
        x, h = b.zufall(-.8, .8), b.zufall(.6, 1.12)
        weg = [(x + .1 * math.sin(k * 1.7 + i), -.05 - .015 * (k % 2), h * k / 6) for k in range(7)]
        b.rohr(weg, .005, 4, "kraut", (1.05, .95, .7), kappe=None)
        for k in range(26):
            t = b.zufall(.08, 1) * 6
            p, q = weg[int(min(t, 5))], weg[int(min(t, 5)) + 1]
            m = [p[j] + (q[j] - p[j]) * (t % 1) for j in range(3)]
            blatt(b, (m[0] + b.zufall(-.1, .1), m[1] - .01, m[2]), (b.zufall(-1, 1), -1, b.zufall(-.2, .5)), b.zufall(.07, .13), b.zufall(.06, .1), GRUEN, .5)
        if i % 2:
            for k in range(3):
                bluete(b, x + b.zufall(-.15, .15), -.12, h * b.zufall(.4, .95), .024, (1.3, 1.28, 1.2), "hell")


def trockenmauer(b):
    """Lesesteine in Lagen, 2,1 m lang. Oben liegt Moos, unten wächst Kraut."""
    z = 0
    for lage in range(5):
        hoch, tief, x = (.19, .17, .16, .14, .13)[lage], .25 - lage * .018, -1.06 + (lage % 2) * .07
        while x < .98:
            br = b.zufall(.2, .4)
            br = min(br, 1.08 - x)
            for s in (-1, 1):
                with b.bei(x + br / 2, s * tief * .5, z + hoch / 2, rz=b.zufall(-.06, .06)):
                    lesestein(b, br * .52, tief * .55, hoch * b.zufall(.5, .58))
            x += br
        z += hoch * .95
    for i in range(16):
        moos(b, b.zufall(-1., 1.), b.zufall(-.1, .1), z + .004, b.zufall(.05, .13))
    for i in range(12):
        x = -1.02 + i * .186
        grasbusch(b, x, -.2 - b.zufall(0, .06), 6, b.zufall(.14, .32))
        if i % 4 == 2:
            rosette(b, x, -.26, 7, .17, .07)


# --- Dächer ----------------------------------------------------------------------------------------------------
def schindeldach(b, breit, vorn, hinten, zv, zh, reihen, spalten, ton=GRAU):
    """Pultdach aus Schindeln: von y=vorn (Höhe zv) nach y=hinten (Höhe zh). Vorn ist die Traufe, wenn zv kleiner ist."""
    a, h = (vek(0, vorn, zv), vek(0, hinten, zh)) if zv < zh else (vek(0, hinten, zh), vek(0, vorn, zv))
    hang = h - a
    n = eins(vek(0, -hang[2], hang[1]) if hang[1] > 0 else vek(0, hang[2], -hang[1]))
    for i in range(reihen):
        for j in range(spalten):
            x = -breit / 2 + (j + .5 + (i % 2 - .5) * .4) * breit / spalten
            p, q = a + hang * (i - .12) / reihen, a + hang * (i + 1.25) / reihen
            b.brett(p + n * (.03 + b.zufall(0, .012)) + vek(x, 0, 0), q + n * .008 + vek(x + b.zufall(-.01, .01), 0, 0), breit / spalten * b.zufall(.88, .98), .014, n, "altholz", ton, fase=0, streu=.28)
    for i in range(14):
        t, x = b.zufall(.02, .6), b.zufall(-breit / 2.2, breit / 2.2)
        o = a + hang * t + n * .03 + vek(x, 0, 0)
        neig = math.atan2(hang[2], hang[1])
        with b.bei(*o, rx=neig if hang[1] > 0 else neig - PI):
            moos(b, 0, 0, 0, b.zufall(.04, .12))


def wand(b, x0, x1, y, hoch, n, laengs=True, ton=GRAU, z0=.06):
    """Bretterwand mit Fugen. laengs läuft in x, sonst in y (dann ist y die x-Lage)."""
    for i in range(n):
        t, w = x0 + (i + .5) * (x1 - x0) / n, abs(x1 - x0) / n * b.zufall(.9, .985)
        h = hoch(t) if callable(hoch) else hoch
        p, q = ((t, y), (0, 1, 0)) if laengs else ((y, t), (1, 0, 0))
        b.brett((*p, z0 + b.zufall(-.03, .02)), (*p, h), w, .025, q, "altholz", ton, fase=.004, streu=.26)


def holzlege(b):
    """Überdachtes Brennholz, 2,8 m breit: das Gerüst an jeder zweiten Hauswand."""
    for x in (-1.36, 0, 1.36):
        b.rohr([(x, -.34, 0), (x, -.34, 1.66)], [.055, .05], 8, "rinde", 1., unrund=.06)
        b.rohr([(x, .36, 0), (x, .36, 1.98)], [.055, .05], 8, "rinde", 1., unrund=.06)
        b.brett((x, -.5, 1.62), (x, .5, 2.03), .07, .07, tafel="altholz", ton=DUNKEL)
    for y in (-.2, .2):
        b.rohr([(-1.3, y, .06), (1.3, y, .06)], .05, 7, "rinde", .8)
    schindeldach(b, 3.1, -.66, .56, 1.6, 2.1, 5, 17)
    r = .098
    for feldnr, voll in ((-1, 1.36), (1, 1.12)):
        z, reihe = .12 + r * .8, 0
        while z < voll:
            for i in range(7):
                x = feldnr * .68 + (i - 3) * .182 + (reihe % 2 - .5) * .05
                art = (0, 1, 1, 2, 1, 0)[int(b.zufall(0, 6))]
                gr = r * b.zufall(.88, 1.05) * (1.25 if art == 1 else 1.05 if art == 0 else .8)
                w = {1: b.zufall(.5, 1.1), 0: b.zufall(-.4, .4), 2: 0}[art]
                scheit(b, x, b.zufall(-.03, .03), z + {1: -gr * .42, 0: -gr * .3, 2: 0}[art], gr, .52 * b.zufall(.94, 1.06), w, art)
            z += r * 1.52
            reihe += 1


def schuppen(b):
    """Offener Bretterschuppen, 3,2 x 2,1 m. Unter dem Dach stehen Bretter, Heu und Gerät."""
    def dach(y):
        return 2.58 - (y + 1.05) * .267
    for x in (-1.55, 0, 1.55):
        b.brett((x, -.98, 0), (x, -.98, 2.56), .13, .13, (0, 1, 0), "altholz", DUNKEL, fase=.012)
        b.brett((x, .98, 0), (x, .98, 2.03), .13, .13, (0, 1, 0), "altholz", DUNKEL, fase=.012)
        b.brett((x, -1.2, 2.6), (x, 1.2, 1.99), .1, .1, tafel="altholz", ton=DUNKEL)
        if x:
            b.brett((x, -.96, 2.05), (x - math.copysign(.5, x), -.96, 2.52), .07, .06, (0, 1, 0), "altholz", DUNKEL)
    b.brett((-1.62, -.98, 2.5), (1.62, -.98, 2.5), .12, .12, tafel="altholz", ton=DUNKEL)
    wand(b, -1.6, 1.6, 1.0, 2.04, 15)
    for s in (-1, 1):
        wand(b, -.92, .95, s * 1.6, lambda y: dach(y) - .02, 9, False)
    schindeldach(b, 3.6, -1.32, 1.3, 2.68, 1.98, 7, 17)
    with b.bei(-.95, .35, 0):
        heuform(b, .55, .8, 2., 60, (.88, .92, .66))
    for i in range(6):
        b.brett((.5 + i * .09, .86 - i * .035, .02), (.45 + i * .1, .93 - i * .01, 1.75 + b.zufall(-.2, .1)), .14, .028, (0, 1, 0), "eiche", GRAU, fase=0)
    b.brett((.1, .82, 1.15), (1.5, .82, 1.15), .3, .03, tafel="altholz", ton=DUNKEL)


def unterstand(b):
    """Vier Pfosten und ein Strohdach, 3,4 x 2,5 m: Hier steht im Winter der Wagen."""
    for x in (-1.5, 1.5):
        for y in (-1.05, 1.05):
            b.rohr([(x, y, 0), (x + b.zufall(-.03, .03), y, 1.98)], [.085, .072], 9, "rinde", 1., unrund=.07)
            for ziel in ((x * .68, y), (x, y * .55)):
                b.rohr([(x, y, 1.45), (*ziel, 1.95)], .035, 6, "rinde", .9)
    for y in (-1.05, 1.05):
        b.rohr([(-1.85, y, 2.), (1.85, y, 2.)], .06, 8, "rinde", .95)
    for x in (-1.5, 0, 1.5):
        b.rohr([(x, -1.05, 2.03), (x, 1.05, 2.03)], .05, 7, "rinde", .9)
    b.rohr([(-1.8, 0, 3.02), (1.8, 0, 3.02)], .05, 7, "rinde", .9)
    for s in (-1, 1):
        # Dachhaut mit Dicke, unten ausgefranst
        def haut(u, v, s=s):
            x = (u - .5) * 3.9
            y, z = s * 1.5 * (1 - v), 1.86 + 1.3 * v ** .94
            return x, y + s * .03 * math.sin(9 * u + 4 * v), z + .035 * math.sin(7 * u + 11 * v) * (1 - v) + .05 * math.sin(3 * u * PI)
        b.flaeche(haut, 24, 12, "stroh", (.62, .65, .70), .04, wdh=(4, 2), ton_je=lambda u, v: .84 + .2 * v)
        b.flaeche(lambda u, v, s=s: tuple(vek(*haut(u, v)) - vek(0, s * .04, .15)), 10, 5, "stroh", (.45, .42, .36), .04, wdh=(4, 2))
        for i in range(150):
            u = b.zufall(0, 1)
            x, y, z = haut(u, 0)
            b.halm((x, y - s * .06, z - .02 - b.zufall(0, .1)), (b.zufall(-.2, .2), s, -.85), b.zufall(.1, .24), .016, "stroh", (.64, .67, .72), .2)
    for i in range(16):
        x = -1.85 + i * .247
        b.rohr([(x - .1, -.2, 3.0), (x, 0, 3.2), (x + .1, .2, 3.0)], .035, 5, "stroh", (.6, .62, .66))
    for s in (-1, 1):
        b.netz([(s * 1.9, -1.4, 1.84), (s * 1.9, 1.4, 1.84), (s * 1.9, 0, 3.08)], [(s, 0, 0)] * 3, [(feld("stroh")[0] + .02, feld("stroh")[1] + .02), (feld("stroh")[2] - .02, feld("stroh")[1] + .02), (feld("stroh")[0] + .12, feld("stroh")[3] - .02)], [(0, 1, 2)], (.52, .5, .46))


def schweinekoben(b):
    """Niedriger Stall mit Auslauf aus Bohlen."""
    wand(b, -1.25, 1.25, .75, 1.12, 11, z0=0)
    for s in (-1, 1):
        wand(b, .02, .75, s * 1.25, lambda y: 1.36 - (y + .1) * .3, 4, False, z0=0)
    wand(b, -1.25, -.35, .02, 1.34, 4, z0=0)
    wand(b, .35, 1.25, .02, 1.34, 4, z0=0)
    b.brett((-.4, .02, 1.2), (.4, .02, 1.2), .3, .03, (0, 1, 0), "altholz", GRAU)
    schindeldach(b, 2.8, -.18, .95, 1.44, 1.08, 4, 14)
    for x in (-1.25, 1.25, 0.5):
        b.brett((x, -.88, 0), (x, -.88, .84), .1, .1, (0, 1, 0), "altholz", DUNKEL)
    for z in (.14, .4, .66):
        b.brett((-1.28, -.94, z), (.52, -.94, z), .18, .03, (0, 1, 0), "altholz", GRAU, krumm=.01)
        for s in (-1, 1):
            b.brett((s * 1.31, -.9, z), (s * 1.31, .02, z), .18, .03, (1, 0, 0), "altholz", GRAU)
    b.brett((.54, -.98, .4), (1.24, -.98, .4), .6, .03, (0, 1, 0), "altholz", WARM)
    for i in range(80):
        b.halm((b.zufall(-1.1, 1.1), b.zufall(-.8, .0), .012), (b.zufall(-1, 1), b.zufall(-1, 1), .1), b.zufall(.12, .28), .009, "stroh", (.9, .8, .62), .1)


def huehnerhaus(b):
    """Hühnerhaus auf Stelzen mit Leiter und Schieber."""
    for x in (-.55, .55):
        for y in (-.38, .38):
            b.rohr([(x, y, 0), (x, y, .72)], .045, 7, "rinde", 1.)
    b.brett((-.68, 0, .72), (.68, 0, .72), 1., .05, tafel="altholz", ton=DUNKEL)
    wand(b, -.64, -.15, -.46, 1.62, 4, z0=.74)
    wand(b, .13, .64, -.46, 1.62, 4, z0=.74)
    b.brett((-.16, -.46, 1.36), (.14, -.46, 1.36), .5, .025, (0, 1, 0), "altholz", GRAU)
    b.netz([(-.16, -.44, .74), (.14, -.44, .74), (.14, -.44, 1.12), (-.16, -.44, 1.12)], [(0, -1, 0)] * 4, [(feld("erde")[0] + .02, feld("erde")[1] + .02)] * 4, [(0, 1, 2), (0, 2, 3)], .25)
    wand(b, -.64, .64, .46, 1.62, 9, z0=.74)
    for s in (-1, 1):
        wand(b, -.44, .44, s * .64, lambda y: 2.06 - abs(y) * .95, 6, False, z0=.74)
    schindeldach(b, 1.62, -.68, 0, 1.48, 2.12, 4, 10)
    schindeldach(b, 1.62, .68, 0, 1.48, 2.12, 4, 10)
    b.brett((-.83, 0, 2.17), (.83, 0, 2.17), .13, .05, tafel="altholz", ton=DUNKEL)
    b.brett((0, -.48, .73), (.12, -1.32, .02), .22, .03, tafel="altholz", ton=GRAU)
    for i in range(7):
        t = (i + .5) / 7
        b.brett((.12 * t - .1, -.48 - .84 * t, .755 - .71 * t), (.12 * t + .1, -.48 - .84 * t, .755 - .71 * t), .025, .02, tafel="eiche", ton=WARM, fase=0)


def taubenschlag(b):
    """Taubenhaus auf einem Mast."""
    b.rohr([(0, 0, 0), (.02, 0, 1.4), (0, 0, 2.75)], [.1, .085, .08], 10, "rinde", 1., unrund=.05)
    for i in range(4):
        w = i * PI / 2 + PI / 4
        b.rohr([(.07 * math.cos(w), .07 * math.sin(w), 2.25), (.4 * math.cos(w), .4 * math.sin(w), 2.72)], .03, 6, "altholz", DUNKEL)
        b.rohr([(.5 * math.cos(w), .5 * math.sin(w), 0), (.07 * math.cos(w), .07 * math.sin(w), .6)], .04, 6, "altholz", DUNKEL)
    for z, br in ((2.75, 1.2), (3.28, 1.04)):
        b.brett((-br / 2, 0, z), (br / 2, 0, z), br, .04, tafel="altholz", ton=DUNKEL)
    for i in range(4):
        with b.bei(rz=i * PI / 2):
            wand(b, -.42, .42, -.42, 3.78, 6, z0=2.76)
            for x in (-.2, .2):
                for z in (2.96, 3.48):
                    b.rohr([(x, -.44, z), (x, -.436, z)], .075, 9, "erde", .3, kappe="erde")
    spitze = vek(0, 0, 4.45)
    for i in range(4):
        with b.bei(rz=i * PI / 2):
            for r in range(5):
                t0, t1 = (r - .1) / 5, (r + 1.1) / 5
                for j in range(max(1, 6 - r)):
                    n = max(1, 6 - r)
                    br = 1.24 * (1 - (r + .4) / 5)
                    x = -br / 2 + (j + .5) * br / n
                    p, q = vek(x, -.64 * (1 - t0), 3.7 + .75 * t0), vek(x * .82, -.64 * (1 - min(1, t1)), 3.7 + .75 * min(1, t1))
                    b.brett(p + vek(0, -.02, .02), q, br / n * 1.12, .016, (0, -.76, .65), "altholz", GRAU, fase=0, streu=.28)
    b.rohr([spitze - vek(0, 0, .1), spitze + vek(0, 0, .22)], [.03, .012], 6, "altholz", DUNKEL)


def backofen(b):
    """Gemauerter Backofen im Hof mit Lehmkuppel, Ofenmund und Schutzdach."""
    for lage in range(5):
        n = 17
        for i in range(n):
            w = TAU * (i + lage % 2 * .5) / n
            with b.bei(.86 * math.cos(w), .8 * math.sin(w), .08 + lage * .155, rz=w):
                lesestein(b, .125, .16, .086, (6, 4))
    p = b.rng.random(3) * TAU
    b.flaeche(lambda u, v: ((.9 - .02 * v) * math.cos(TAU * u) * math.cos(v * PI / 2) ** .75, .84 * math.sin(TAU * u) * math.cos(v * PI / 2) ** .75, .74 + .74 * math.sin(v * PI / 2) + .015 * math.sin(5 * TAU * u + p[0])),
              24, 10, "stein", (.98, .84, .68), .04, zu=True, wdh=(3, 1), ton_je=lambda u, v: .92 + .1 * math.sin(9 * u + 5 * v))
    for i in range(9):
        w = PI * i / 8
        with b.bei(.27 * math.cos(w), -.86, .82 + .3 * math.sin(w), ry=-w):
            lesestein(b, .072, .12, .066, (6, 4), (.82, .70, .62))
    l, u, r, o = feld("erde")
    b.netz([(0, -.9, .84)] + [(.23 * math.cos(PI * i / 8), -.9, .82 + .26 * math.sin(PI * i / 8)) for i in range(9)], [(0, -1, 0)] * 10, [(l + .03, u + .03)] * 10, [(0, i, i + 1) for i in range(1, 9)], .12)
    b.brett((-.45, -.98, .78), (.45, -.98, .78), .3, .07, tafel="stein", ton=.95)
    for x in (-1.05, 1.05):
        for y in (-1.1, .95):
            b.rohr([(x, y, 0), (x, y, 1.78 if y > 0 else 2.18)], [.06, .052], 8, "rinde", 1., unrund=.06)
    for y, z in ((-1.1, 2.2), (.95, 1.8)):
        b.rohr([(-1.25, y, z), (1.25, y, z)], .05, 7, "rinde", .9)
    schindeldach(b, 2.6, -1.38, 1.18, 2.32, 1.8, 6, 12)
    b.rohr([(.72, -1.0, .02), (.62, -.95, 1.9)], .018, 6, "altholz", WARM)
    b.brett((.62, -.95, 1.85), (.6, -.94, 2.12), .2, .016, (0, 1, 0), "altholz", WARM)


def abort(b):
    """Häuschen über der Grube, mit Luftloch in der Tür."""
    for x in (-.52, .52):
        for y in (-.5, .5):
            b.brett((x, y, 0), (x, y, 2.1 if y < 0 else 1.86), .08, .08, (0, 1, 0), "altholz", DUNKEL)
    wand(b, -.56, .56, .55, 1.86, 6)
    for s in (-1, 1):
        wand(b, -.5, .5, s * .57, lambda y: 2.0 - y * .26, 6, False)
    for s in (-1, 1):
        b.brett((s * .45, -.55, .05), (s * .45, -.55, 2.1), .13, .03, (0, 1, 0), "altholz", GRAU)
    b.brett((-.5, -.55, 1.98), (.5, -.55, 1.98), .3, .03, (0, 1, 0), "altholz", GRAU)
    wand(b, -.38, .38, -.56, 1.82, 4, ton=WARM)
    for z in (.4, 1.5):
        b.brett((-.4, -.585, z), (.36, -.585, z), .09, .025, (0, 1, 0), "altholz", DUNKEL)
    b.rohr([(0, -.6, 1.66), (0, -.574, 1.66)], .05, 10, "erde", .2, kappe="erde")
    schindeldach(b, 1.46, -.8, .78, 2.18, 1.82, 5, 9)
    b.brett((-.4, -.78, .05), (.4, -.78, .05), .32, .09, tafel="stein", ton=.95)


# --- Hof und Garten ------------------------------------------------------------------------------------------
def waescheleine(b):
    """Leine zwischen zwei Gabelstangen, 3,6 m, mit Leintüchern, Hemd und Gugel."""
    for s in (-1, 1):
        b.rohr([(s * 1.8, 0, 0), (s * 1.84, 0, 1.95)], [.045, .036], 8, "rinde", 1., unrund=.08)
        b.rohr([(s * 1.84, 0, 1.9), (s * 1.84, .09, 2.1)], .022, 5, "rinde", 1.)
        b.rohr([(s * 1.84, 0, 1.9), (s * 1.84, -.09, 2.1)], .022, 5, "rinde", 1.)

    def seil(x):
        return 1.8 + .15 * (x / 1.84) ** 2
    b.rohr([(-1.84 + i * .368, 0, seil(-1.84 + i * .368)) for i in range(11)], .009, 5, "sack", 1., kappe=None)
    for x, br, lang, ton in ((-1.2, .82, 1.18, (1., 1., 1.)), (-.42, .56, .82, (.96, .9, .78)), (.3, .66, .98, (.62, .72, .9)), (1.12, .8, 1.25, (1.02, 1., .95))):
        p = b.rng.random(3) * TAU

        def tuch(u, v, x=x, br=br, lang=lang, p=p):
            xx = x + (u - .5) * br * (1 - .06 * v)
            falte = (.045 * math.sin(u * 11 + p[0]) + .03 * math.sin(u * 23 + p[1])) * (.25 + v)
            return xx, falte - .06 * v + .02, seil(xx) + .012 - lang * v * (1 + .02 * math.sin(u * 5 + p[2]))
        b.flaeche(tuch, 16, 10, "leinen", ton, .03)
        b.flaeche(lambda u, v, x=x, br=br: (x + (u - .5) * br, -.014 - .02 * v, seil(x + (u - .5) * br) + .012 - .2 * v), 6, 2, "leinen", ton, .03)
        for s in (-1, 1):
            b.brett((x + s * br * .38, -.012, seil(x) - .05), (x + s * br * .38, -.012, seil(x) + .07), .022, .035, (1, 0, 0), "eiche", WARM, fase=0)


def heinze(b):
    """Dreibein, auf dem Heu trocknet."""
    for i in range(3):
        w = TAU * i / 3 + .3
        b.rohr([(.95 * math.cos(w), .95 * math.sin(w), 0), (-.06 * math.cos(w), -.06 * math.sin(w), 2.05)], [.035, .026], 7, "rinde", 1.05, unrund=.08)
    p = b.rng.random(4) * TAU

    def f(u, v):
        w = TAU * u
        k = (.98 - .74 * v ** 1.15) * (1 + .09 * math.sin(3 * w + p[0]) + .05 * math.sin(7 * w + p[1] + 6 * v))
        return k * math.cos(w), k * math.sin(w), .38 + 1.42 * v + .07 * math.sin(5 * w + p[2]) * (1 - v)
    b.flaeche(f, 26, 12, "stroh", (.66, .78, .58), .04, zu=True, wdh=(5, 3), ton_je=lambda u, v: .8 + .22 * v)
    for i in range(330):
        u, v = b.zufall(0, 1), b.zufall(0, 1) ** 1.4
        x, y, z = f(u, v)
        a = TAU * u + b.zufall(-.8, .8)
        b.halm((x * .98, y * .98, z), (math.cos(a) * .7, math.sin(a) * .7, b.zufall(-1.4, .1)), b.zufall(.2, .42), .011, "stroh", (.68, .80, .58), .3)
    b.flaeche(lambda u, v: (.25 * (1 - v) * math.cos(TAU * u), .25 * (1 - v) * math.sin(TAU * u), 1.78 + .13 * v), 10, 3, "stroh", (.66, .78, .58), zu=True)


def reisig(b):
    """Gebundene Reiser für den Backofen, aufgeschichtet."""
    for lage, n in ((0, 4), (1, 3), (2, 2)):
        for i in range(n):
            x, z = (i - (n - 1) / 2) * .4, .17 + lage * .27
            w = b.zufall(-.08, .08)
            with b.bei(x, 0, z, rz=w):
                for k in range(15 if b.fein else 6):
                    a, r = k * 2.4 * (1 if b.fein else 1.3), .16 * math.sqrt((k + .5) / (15 if b.fein else 6))
                    b.rohr([(r * math.cos(a), -.55 - b.zufall(0, .1), r * math.sin(a)), (r * .75 * math.cos(a), 0, r * .75 * math.sin(a)), (r * 1.25 * math.cos(a + .3), .5 + b.zufall(0, .16), r * 1.2 * math.sin(a + .3))], [.02, .014, .006] if b.fein else [.031, .023, .011], 5, "rinde", (1.05, .95, .85), .25, kappe="spalt")
                with b.bei(0, 0, 0, rx=PI / 2):
                    b.dreh([(.112, -.014), (.131, 0), (.112, .014)], 12, "stroh", (.9, .8, .6), wdh=2)


def beetrahmen(b, lang, tief):
    """Aufgeworfene Erde in einem Rand aus Bohlen und Pflöcken."""
    b.flaeche(lambda u, v: ((u - .5) * lang, (v - .5) * tief, .1 + .05 * abs(math.sin(v * PI * 3)) + .012 * math.sin(u * 40 + v * 9)), 26 if b.fein else 5, 12 if b.fein else 10, "erde", (1.05, 1., .95), .04, wdh=(3, 1))
    for s in (-1, 1):
        b.brett((-lang / 2 - .03, s * tief / 2, .08), (lang / 2 + .03, s * tief / 2, .08), .17, .035, (0, 1, 0), "altholz", DUNKEL, krumm=.012)
        b.brett((s * lang / 2, -tief / 2, .08), (s * lang / 2, tief / 2, .08), .17, .035, (1, 0, 0), "altholz", DUNKEL)
        for x in (-.8, 0, .8):
            b.rohr([(x * lang / 2, s * (tief / 2 + .035), 0), (x * lang / 2, s * (tief / 2 + .035), .24)], .02, 5, "rinde", 1., kappe="spalt")


def krautbeet(b):
    """Beet mit Kohl in zwei Reihen, dazwischen Mangold."""
    beetrahmen(b, 2.5, 1.15)
    for i in range(5):
        for s in (-1, 1):
            x, y = -1. + i * .5, s * .32
            if (i + s) % 4:
                kopfkohl(b, x + b.zufall(-.04, .04), y, .1, b.zufall(.085, .115), 6 if b.fein else 4)
            else:
                with b.bei(x, y, .1):
                    rosette(b, 0, 0, 14, .32, .12, (1.05, 1.1, .8), 1.4)


def kraeuterbeet(b):
    """Salbei, Minze, Schnittlauch, Ringelblumen und Mohn am Haus."""
    beetrahmen(b, 1.9, .8)
    with b.bei(0, 0, .1):
        for i in range(24):
            x, y = -.82 + (i % 8) * .235 + b.zufall(-.05, .05), (-.25, 0, .25)[i // 8] + b.zufall(-.05, .05)
            art = (i * 5) % 7
            if art < 2:
                grasbusch(b, x, y, 16, .32, (.95, 1.1, .8))
            elif art < 5:
                ton = ((1.15, 1.2, 1.25), (.9, 1.05, .75), (1.1, 1.05, .8))[art - 2]
                for k in range(3):
                    staude(b, x + b.zufall(-.06, .06), y + b.zufall(-.06, .06), b.zufall(.22, .38), 6, .09, .045, ton)
            else:
                for k in range(3):
                    sx, sy = staude(b, x + b.zufall(-.06, .06), y + b.zufall(-.06, .06), b.zufall(.3, .5), 4, .11, .04)
                    bluete(b, sx, sy, .42 + .05 * k, .03, (1.25, .62, .12) if art == 5 else (1.15, .24, .16), "hell")


def erbsenbeet(b):
    """Erbsen und Ackerbohnen an Reisern, mannshoch."""
    beetrahmen(b, 2.4, .75)
    for i in range(6):
        x = -1. + i * .4
        for s in (-1, 1):
            b.rohr([(x, s * .26, .05), (x + b.zufall(-.03, .03), -s * .03, 1.85)], [.016, .011], 5, "rinde", 1.05)
            for k in range(26):
                t = b.zufall(.04, .93)
                a = b.zufall(0, TAU)
                blatt(b, (x + .05 * math.cos(a), s * .26 * (1 - t) - s * .03 * t + .05 * math.sin(a), .1 + 1.7 * t), (math.cos(a), math.sin(a), .2), b.zufall(.09, .16), b.zufall(.05, .09), (1., 1.12, .78), .5)
        if i % 2:
            for k in range(3):
                bluete(b, x + b.zufall(-.1, .1), -.16 + b.zufall(-.05, .05), b.zufall(.5, 1.6), .018, (1.3, 1.2, 1.25), "hell")
    b.rohr([(-1.15, 0, 1.76), (1.15, 0, 1.76)], .015, 5, "rinde", 1.05)


def leiter(b):
    """Obstleiter, an die Wand gelehnt."""
    unten, oben = vek(0, -.62, 0), vek(0, .0, 2.75)
    for s in (-1, 1):
        b.rohr([unten + vek(s * .25, 0, 0), oben + vek(s * .19, 0, 0)], [.036, .028], 8, "altholz", GRAU, unrund=.06)
    for i in range(9):
        t = (i + .7) / 9.6
        p = unten + (oben - unten) * t
        w = .25 - .06 * t
        b.rohr([p - vek(w + .03, 0, 0), p + vek(w + .03, 0, 0)], .017, 6, "eiche", WARM)


# --- Hausfuß und Boden ----------------------------------------------------------------------------------------
def pflasterfeld(b, lang, tief, dicht):
    """Bucklige Lesesteine mit bewachsenen Fugen. Nach außen fehlen immer mehr Steine, dort liegt Erde."""
    grob = 1 if b.fein else 1.55   # die leichte Fassung nimmt weniger, größere Steine
    y, reihe = -tief / 2 + .06, 0
    while y < tief / 2:
        x, tiefe = -lang / 2 + (reihe % 2) * .05, b.zufall(.1, .14) * grob
        while x < lang / 2 - .03:
            br = min(b.zufall(.1, .2) * grob, lang / 2 - x)
            rand = (tief / 2 - y) / tief   # 1 vorn, 0 an der Wand
            fehlt, dz, p = b.zufall(0, 1), b.zufall(-.012, .008), b.rng.random(3) * TAU
            if fehlt > max(0, rand - .5) * 1.7 * (2 - dicht):
                with b.bei(x + br / 2, y + b.zufall(-.01, .01), dz - .004, rz=b.zufall(-.15, .15)):
                    b.flaeche(lambda u, v, br=br, tiefe=tiefe, p=p: (lambda k: (br * .54 * k * math.cos(TAU * u), tiefe * .54 * k * math.sin(TAU * u), .045 * (1 - (1 - v) ** 2.4) - .008))((1 - v) ** .7 * (abs(math.cos(TAU * u)) ** 4 + abs(math.sin(TAU * u)) ** 4) ** -.2 * (1 + .1 * math.sin(3 * TAU * u + p[0]))), 9 if b.fein else 7, 3 if b.fein else 2, "stein", FELS, .34, zu=True)
            else:
                b.rng.random(4)
            if b.zufall(0, 1) < .3 and b.fein:
                moos(b, x, y + tiefe * .5, .006, b.zufall(.03, .07))
            x += br
        y += tiefe
        reihe += 1
    for i in range(9):
        grasbusch(b, b.zufall(-lang / 2, lang / 2), b.zufall(-tief / 2, tief / 2), 5, b.zufall(.05, .15))


def traufpflaster(b):
    pflasterfeld(b, 1.2, .72, 1.2)


def traufpflaster_lose(b):
    pflasterfeld(b, 1.2, .72, .4)


def saum_nessel(b):
    """Brennnesseln und Gras am Fuß der Wand."""
    for i in range(15):
        staude(b, b.zufall(-.5, .5), b.zufall(-.13, .13), b.zufall(.35, .82), 7, .13, .06, (.86, .98, .78))
    for i in range(9):
        grasbusch(b, b.zufall(-.55, .55), b.zufall(-.2, .1), 8, b.zufall(.16, .36))


def saum_klette(b):
    """Große Klettenblätter, Ampfer und ein Stein."""
    for x, y, n in ((-.3, 0, 11), (.22, -.04, 9), (.5, .06, 6)):
        rosette(b, x, y, n, .36, .21, (.95, 1.04, .86), .7)
    for i in range(4):
        sx, sy = staude(b, b.zufall(-.5, .5), b.zufall(-.05, .12), b.zufall(.5, .9), 5, .12, .05, (1.1, 1., .75))
    for i in range(7):
        grasbusch(b, b.zufall(-.55, .55), b.zufall(-.2, .12), 7, b.zufall(.12, .3))
    stein_form(b, .02, -.2, .05, .09, FELS)


def saum_gras(b):
    """Hohes Gras, Moos und Steine, die von der Mauer gefallen sind."""
    for i in range(20):
        grasbusch(b, b.zufall(-.56, .56), b.zufall(-.17, .13), 9, b.zufall(.15, .45), MATT if i % 3 else (1.3, 1.02, .62))
    for i in range(5):
        stein_form(b, b.zufall(-.5, .5), b.zufall(-.2, .1), .025, b.zufall(.04, .1), FELS)
    for i in range(3):
        rosette(b, b.zufall(-.5, .5), b.zufall(-.2, 0), 8, .13, .05)


def saum_malve(b):
    """Wilde Malven, brusthoch, mit rosa Blüten."""
    for i in range(8):
        x, y, h = b.zufall(-.42, .42), b.zufall(-.1, .1), b.zufall(.8, 1.35)
        sx, sy = staude(b, x, y, h, 9, .15, .12, (.98, 1.05, .82), .008, .08)
        for k in range(6):
            t, a = b.zufall(.45, 1), b.zufall(0, TAU)
            bluete(b, x + (sx - x) * t + .06 * math.cos(a), y + (sy - y) * t + .06 * math.sin(a), h * t + .02, .03, (1.12, .56, .86), "hell")
    for i in range(7):
        grasbusch(b, b.zufall(-.5, .5), b.zufall(-.2, .1), 7, b.zufall(.14, .32))


def wegkram(b):
    """Was auf dem Weg liegen bleibt: Rossäpfel, Halme, Steinchen und ein Büschel Gras."""
    for _ in range(7):
        r, a = b.zufall(0, .13), b.zufall(0, TAU)
        with b.bei(.32 + r * math.cos(a), .1 + r * math.sin(a), .022):
            b.knolle((.042, .036, .03), (6, 4), "erde", (1.5, 1.25, .8), streu=.2)
    for _ in range(26):
        a = b.zufall(0, TAU)
        b.halm((b.zufall(-.7, .7), b.zufall(-.5, .5), .006), (math.cos(a), math.sin(a), .03), b.zufall(.08, .26), .007, "stroh", (1., .95, .84), .05)
    for _ in range(13):
        r = b.zufall(.012, .045)
        with b.bei(b.zufall(-.7, .7), b.zufall(-.5, .5), r * .3):
            lesestein(b, r, r * .8, r * .6, (6, 4))
    for _ in range(3):
        grasbusch(b, b.zufall(-.6, .1), b.zufall(-.4, .4), 7, b.zufall(.05, .11))


def bohlenweg(b):
    """Bohlen über dem Schlamm vor der Tür."""
    for y in (-.62, .62):
        b.rohr([(-.42, y, .01), (.42, y, .01)], .035, 6, "rinde", .8)
    for i in range(4):
        b.brett((-.33 + i * .22 + b.zufall(-.01, .01), -.95 + b.zufall(-.1, .1), .05), (-.33 + i * .22, .95 + b.zufall(-.1, .1), .05 + b.zufall(-.006, .01)), .2, .035, tafel="altholz", ton=(.9, .86, .8), teile=2, krumm=.01)
    for i in range(8):
        grasbusch(b, (1 if i % 2 else -1) * b.zufall(.44, .5), b.zufall(-.9, .9), 6, b.zufall(.08, .2))


def trittsteine(b):
    """Drei flache Trittsteine im Gras."""
    for i, (x, y) in enumerate(((-.12, .62), (.1, 0), (-.06, -.62))):
        p = b.rng.random(3) * TAU
        with b.bei(x, y, 0, rz=b.zufall(0, TAU)):
            b.flaeche(lambda u, v, p=p: (lambda k: (.27 * k * math.cos(TAU * u), .22 * k * math.sin(TAU * u), .042 * min(1, v * 3) - .006))((1 - max(0, v - .25) / .75) * (1 + .07 * math.sin(3 * TAU * u + p[0]) + .05 * math.sin(5 * TAU * u + p[1]))), 14, 5, "stein", FELS, .12, zu=True)
        for k in range(7):
            a = b.zufall(0, TAU)
            grasbusch(b, x + .27 * math.cos(a), y + .23 * math.sin(a), 6, b.zufall(.06, .16))


RAUM = {
    "staketenzaun": (staketenzaun, 80, True), "staketenzaun_alt": (staketenzaun_alt, 72, True), "stangenzaun": (stangenzaun, 95, True),
    "flechtzaun_bewachsen": (flechtzaun_bewachsen, 72, True), "trockenmauer": (trockenmauer, 80, True), "holzlege": (holzlege, 100, True),
    "schuppen": (schuppen, 150, True), "unterstand": (unterstand, 160, True), "schweinekoben": (schweinekoben, 95, True),
    "huehnerhaus": (huehnerhaus, 95, True), "taubenschlag": (taubenschlag, 150, True), "backofen": (backofen, 110, True), "abort": (abort, 110, True),
    "waescheleine": (waescheleine, 95, True), "heinze": (heinze, 120, True), "reisig": (reisig, 65, True), "krautbeet": (krautbeet, 60, True),
    "kraeuterbeet": (kraeuterbeet, 48, True), "erbsenbeet": (erbsenbeet, 75, True), "leiter": (leiter, 60, True),
    "traufpflaster": (traufpflaster, 26, False), "traufpflaster_lose": (traufpflaster_lose, 26, False), "saum_nessel": (saum_nessel, 36, False),
    "saum_klette": (saum_klette, 34, False), "saum_gras": (saum_gras, 30, False), "saum_malve": (saum_malve, 42, False),
    "wegkram": (wegkram, 26, False), "bohlenweg": (bohlenweg, 34, False), "trittsteine": (trittsteine, 28, False),
}
