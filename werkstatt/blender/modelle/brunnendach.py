"""Dach des Marktbrunnens: Biberschwanzziegel auf Brettern, Sparrenpaare mit offenem Giebel, um 1520.

Gebaut wird die halbe Länge, x von 0 bis 2,20 m. Das Spiel setzt dieselbe Hälfte um 180° gedreht daneben.
Maße in Metern, z nach oben, z = 0 ist der Brunnenboden. Die Schauseite ist -y (im Spiel +z).
Auf der Dachschräge gilt (x, s, h): s hangaufwärts ab der Traufe, h senkrecht zur Dachhaut.
Am Stoß x = 0 muss der Querschnitt beider Schrägen gleich sein, sonst klafft dort eine Lücke.
"""

import math

import numpy as np

from modelle.laufbrunnen import Stein, farbton, male, mische, neues_netz, rauschen, stufe, werkstoff

NEIGUNG = math.atan(1.08)
C, S = math.cos(NEIGUNG), math.sin(NEIGUNG)
TIEFE, TRAUFE, FIRST = 1.34, 2.7728, 4.22      # Dachhaut: Höhe 4,22 - 1,08 · Abstand vom First
LAENGE, BRETT_X = 2.20, 2.15                   # Ziegel stehen 5 cm über die Bretter hinaus
REIHEN, REIHE, BREITE, BOGEN = 8, TIEFE / C / 8, .202, .042
UNTERLAGE, SCHALUNG, SPARREN = -.018, -.050, -.155     # Unterseiten von Traufziegeln, Brettern, Sparren
VORDER, BRETT_S = .065, .085                   # Beginn von Unterlage und Brettern über der Traufe
STUETZEN = np.array((0, .36, .72, 1.08, 1.44, BRETT_X, LAENGE))
# Am Stoß liegen zwei Sparren nebeneinander, je Hälfte einer. Die Sättel sitzen auf den Pfosten aus src/welt.js.
SPARREN_X = ((0, .07), (1.385, 1.495), (1.895, 2.005))
FIRSTHOLZ, RIEGEL, SATTEL = (3.90, 2.125), (3.285, 3.392), (3.38, 3.50)
# First: Hohlziegel von beiden Giebeln zur Mitte, der mittlere deckt beide Seiten
KAPPEN, RUND, MITTE, FUSS = (0, .20, .60, 1.0, 1.4, 1.8, 2.21), .095, 4.255, .136
KEHLE = .016


def durchhang(x):
    """Zwischen den Pfosten hat sich das Dach gesetzt."""
    return -.012 * (1 + np.cos(np.pi * np.minimum(np.abs(x), 1.44) / 1.44)) / 2


def hang(p, seite):
    x, s, h = np.asarray(p, float).T
    return np.stack((x, -seite * (TIEFE - s * C + h * S), TRAUFE + s * S + h * C + durchhang(x)), -1)


def gerade(p, seite=1):
    p = np.array(p, float)
    p[:, 2] += durchhang(p[:, 0])
    return p


def bis_first(h):
    """s, an dem beide Schrägen in der Tiefe h zusammenstoßen."""
    return (TIEFE + h * S) / C


def ziegel(seite, reihe):
    """Ziegel einer Reihe: x von, x bis, Mitte, Vorsprung, Lippe, Saat, Ersatzstück?"""
    versatz = reihe % 2
    grenzen = np.concatenate(((0,), np.arange(.08 + versatz * BREITE / 2, LAENGE - .02, BREITE), (LAENGE,)))
    liste = []
    for nr, (a, b) in enumerate(zip(grenzen, grenzen[1:])):
        # Der Ziegel am Stoß ist auf beiden Schrägen derselbe.
        saat = 1000 + 100 * reihe + 2 * nr + (seite < 0) * (nr > 0)
        zufall = np.random.RandomState(saat)
        vor = zufall.uniform(-.011, .011) if reihe < 2 else zufall.uniform(0, .010)
        mitte = (a + b) / 2
        if not versatz:
            mitte = 0 if nr == 0 else LAENGE if b == LAENGE else mitte
        liste.append((a, b, mitte, vor, zufall.uniform(.013, .023), saat, seite > 0 and 2 <= reihe <= 4 and 1 <= nr <= 4))
    return liste


def bogen(x, mitte):
    return BOGEN * ((x - mitte) / (BREITE / 2)) ** 2


def kappe(t, rund):
    """Querschnitt des Firstziegels, t von -1 bis 1: Bogen, dann Schenkel bis in die Dachhaut. Gibt (y, z)."""
    w = np.clip(t / .62, -1, 1) * math.radians(80)
    y, z = rund * np.sin(w), MITTE + rund * np.cos(w)
    rest = np.clip((np.abs(t) - .62) / .38, 0, 1)
    return y + (np.sign(t) * FUSS - y) * rest, z + (FIRST - 1.08 * FUSS - .010 - z) * rest


def firstoberseite(y):
    """Das Firstholz ist oben nach beiden Schrägen abgegratet und trägt die Bretter."""
    return FIRST + (SCHALUNG + .003) / C - 1.08 * np.abs(y)


def sattelende(z):
    """Die Enden des Sattels folgen der Unterseite der Bretter."""
    return (FIRST + (SCHALUNG - .004) / C - z) / 1.08


# --- Farbe ----------------------------------------------------------------------------------

def faerbe_ton(q, saat, neu, kante, bruch, laengs, oben, traufe):
    """Farbe (sRGB) und Rauheit. `laengs` misst ab der Ziegelspitze, `oben` den Abstand zur nächsten Reihe."""
    zufall = np.random.RandomState(saat + 7)
    f = np.tile(farbton("c18451" if neu else "8f4e34") * (1 + zufall.uniform(-.07, .07)), (len(q), 1))
    fleck, fein = rauschen(q, 11, saat, 3), rauschen(q, 48, saat + 1, 2)
    streif = rauschen(q * np.array((1, .12, 1)), 34, saat + 2, 3)
    if neu:
        f = mische(f, farbton("d09a66"), .5 * stufe(-.1, .5, fleck))
        f = mische(f, farbton("a96c43"), .45 * stufe(.0, .6, streif))
    else:
        art = zufall.uniform()
        f = mische(f, farbton("a9603c" if art < .34 else "70402f" if art > .74 else "875038"),
                   np.full(len(q), zufall.uniform(.25, .75)))
        f = mische(f, farbton("a5613f"), .42 * stufe(-.05, .55, fleck))
        # Der Regen zieht dunkle Fahnen, der Staub bleibt grau liegen.
        f = mische(f, farbton("5a3c30"), .58 * stufe(-.05, .55, streif))
        f = mische(f, farbton("8b7a66"), .30 * stufe(.05, .6, rauschen(q, 5, saat + 3, 3)))
    f *= (1 + .10 * fein)[:, None]
    alt = .35 if neu else 1
    f = mische(f, farbton("4a3429"), alt * .62 * stufe(.030, 0, oben))
    f = mische(f, farbton("5d4335"), alt * .34 * stufe(.035, 0, laengs) * (1 + fein))
    f = mische(f, farbton("dca06a" if neu else "b56e48"), .60 * stufe(.1, .7, kante) * (.6 + .6 * fein))
    f = mische(f, farbton("bd7449"), .75 * bruch)
    rau = .80 + .05 * fein - .10 * stufe(.05, .6, streif) - (.06 if neu else 0)
    if not neu:
        # Moos beginnt in der nassen Fuge unter der nächsten Reihe und an der Traufe, Flechten sitzen frei.
        feucht = .62 * stufe(.050, 0, oben) + .30 * stufe(.10, 0, laengs) * traufe
        moos = stufe(.48, .78, feucht + .52 * rauschen(q, 16, saat + 4, 3))
        f = mische(f, farbton("565631"), .80 * moos)
        flechte = stufe(.26, .62, rauschen(q, 38, saat + 5, 4)) * stufe(.05, .5, rauschen(q, 5, saat + 6, 2))
        f = mische(f, farbton("958c6d"), .58 * flechte)
        rau = rau + .08 * np.maximum(moos, flechte)
    return np.clip(f, .20, .88), np.clip(rau, .60, .90)


def faerbe_moertel(q, saat):
    f = np.tile(farbton("958770"), (len(q), 1))
    f = mische(f, farbton("6c5e4b"), .8 * stufe(-.2, .5, rauschen(q, 14, saat, 3)))
    f = mische(f, farbton("565631"), .5 * stufe(.15, .5, rauschen(q, 21, saat + 1, 3)))
    return np.clip(f, .20, .88), np.full(len(q), .88)


def faerbe_holz(q, achse, saat, hell, stirn, kante, tasche, grau):
    """Längs gemasertes Holz. `stirn` ist Hirnholz, `tasche` dunkle Winkel, `grau` Verwitterung (0 bis 1).

    Gibt nach Farbe und Rauheit auch Jahrringe und Fasern zurück, sie bilden das Relief.
    """
    zufall = np.random.RandomState(saat)
    u, v = (a for a in range(3) if a != achse)
    zug = q.copy()
    zug[:, achse] *= .045
    zug += zufall.uniform(-3, 3, 3)
    kern = q.mean(0)[[u, v]] + zufall.uniform(-.05, .05, 2) - (0, .07)
    ringe = np.hypot(q[:, u] - kern[0], q[:, v] - kern[1]) + .055 * rauschen(zug, 5, saat, 2) + .004 * rauschen(zug, 60, saat + 1)
    jahr = np.abs(2 * ((ringe / .0125) % 1) - 1) ** 2
    faser, weit = rauschen(zug, 85, saat + 2, 3), rauschen(zug, 9, saat + 3, 2)
    grund, dunkel, licht, alt = ("a67443", "7a4f2c", "bd8d57", "7d6c56") if hell else ("553826", "3c2a1f", "694930", "5f5040")
    f = np.tile(farbton(grund) * (1 + zufall.uniform(-.08, .08)), (len(q), 1))
    f = mische(f, farbton(licht), .55 * stufe(-.2, .6, weit))
    f = mische(f, farbton(dunkel), .50 * jahr * (.7 + .5 * weit))
    f = mische(f, farbton(dunkel), .45 * stufe(.05, .55, faser))
    f = mische(f, farbton(alt), .75 * grau * (.8 + .4 * faser))
    f = mische(f, farbton(licht), .45 * stufe(.1, .8, kante))
    f = mische(f, farbton("a88055" if hell else "8d6a48"), .72 * stirn * (1 - .55 * jahr))
    f = mische(f, farbton("33261d"), .70 * tasche)
    rau = .76 + .07 * faser + .08 * grau - .08 * stufe(.1, .8, kante)
    return np.clip(f, .17, .88), np.clip(rau, .60, .90), jahr, faser


# --- Feines Modell --------------------------------------------------------------------------

class Sammler:
    """Legt viele kleine Teile in ein Netz je Werkstoff."""

    def __init__(self):
        self.teile = []

    def dazu(self, punkte, vierecke, farben, seite=1):
        self.teile.append((punkte, vierecke if seite > 0 else vierecke[:, ::-1], farben[0], farben[1]))

    def netz(self, bpy, name, material):
        punkte, vierecke, farbe, rau = zip(*self.teile)
        beginn = np.cumsum([0] + [len(p) for p in punkte])
        objekt = neues_netz(bpy, name, np.concatenate(punkte), np.concatenate([v + b for v, b in zip(vierecke, beginn)]))
        rau = np.concatenate(rau)
        return male(objekt, material, lambda n: (np.concatenate(farbe), rau, 0 * rau))


def gitter(form):
    m, n = form
    k = np.arange(m * n).reshape(m, n)
    return np.stack((k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]), -1).reshape(-1, 4)


def ziegelkoerper(a, b, dicke, laenge, saat, unten=False, schritt=.0042):
    """Gestrichener Tonziegel in (x, s, h), die Oberseite liegt bei h = 0."""
    s = Stein((a, 0, -dicke), (b, laenge, 0), saat, schritt, ohne=((1, 1),) + (() if unten else ((2, 0),)))
    if a > 0 and b < LAENGE:
        s.bestosse(1, 0, 2, 1, np.random.RandomState(saat).randint(0, 3), tiefe=(.003, .008))
    s.brich_kante(1, 0, 2, 1, .0055 + .002 * rauschen(s.roh, 20, saat + 60))
    for q in (0, 1):
        if (a, b)[q] not in (0, LAENGE):
            s.brich_kante(0, q, 2, 1, .0035)
    # Fingerstrich: flache Rillen, die der Ziegler beim Glattstreichen hinterlässt
    auf = s.seiten[2, 1]
    x = s.roh[:, 0] + .004 * rauschen(s.roh, 6, saat + 61)
    finger = np.sin(x * math.tau / (.021 + saat % 7 * .0015)) * stufe(-.3, .5, rauschen(s.roh, 7, saat + 64))
    s.p[auf, 2] += (.0006 * finger + .0011 * rauschen(s.roh, 26, saat + 62, 2))[auf]
    s.p[:, 2] += .0022 * rauschen(s.roh, 5, saat + 63, 2) * stufe(0, .02, s.roh[:, 0])
    return s


def feine_ziegel(ton):
    for seite in (1, -1):
        for reihe in range(REIHEN):
            for a, b, mitte, vor, lippe, saat, neu in ziegel(seite, reihe):
                laenge = min(.33, bis_first(0) - reihe * REIHE - .012)
                luft = [0 if k in (0, LAENGE) else .0016 for k in (a, b)]
                s = ziegelkoerper(a + luft[0], b - luft[1], .015, laenge, saat, unten=reihe == 0)
                p, q = s.p, s.roh
                schief = np.random.RandomState(saat + 9).uniform(-.02, .02) * (a > 0)
                p[:, 1] += (vor + schief * (p[:, 0] - mitte) + bogen(p[:, 0], mitte)) * (1 - q[:, 1] / laenge)
                p[:, 2] += lippe * (1 - p[:, 1] / REIHE)
                # Abstand zur Kante der nächsten Reihe, die im Verband um einen halben Ziegel versetzt liegt
                oben = np.full(len(p), 9.)
                if reihe < REIHEN - 1:
                    for a2, b2, m2, v2, *_ in ziegel(seite, reihe + 1):
                        m = (p[:, 0] >= a2) & (p[:, 0] <= b2)
                        oben[m] = np.maximum(0, REIHE + v2 + bogen(p[m, 0], m2) - p[m, 1])
                farben = faerbe_ton(q, saat, neu, s.kante, s.bruch, q[:, 1], oben, reihe == 0)
                p[:, 1] += reihe * REIHE
                ton.dazu(hang(p, seite), s.vierecke, farben, seite)
        # Kurze gerade Ziegel unter der ersten Reihe schließen die Zwickel an der Traufe.
        for a, b, _, _, _, saat, _ in ziegel(seite, 1):
            s = ziegelkoerper(a + .001 * (a > 0), b - .001 * (b < LAENGE), .017, .20, saat + 5000, True, .006)
            farben = faerbe_ton(s.roh, saat + 5000, False, s.kante, s.bruch, s.roh[:, 1], np.full(len(s.p), 9.), 0)
            ton.dazu(hang(s.p + (0, VORDER, -.001), seite), s.vierecke, farben, seite)
        # Staub und Mörtel unter den Fugen zwischen den Ziegeln
        s = Stein((0, VORDER + .02, UNTERLAGE + .0005), (LAENGE - .01, bis_first(UNTERLAGE), UNTERLAGE + .0025), 1, .1)
        ton.dazu(hang(s.p, seite), s.vierecke, (np.tile(farbton("4a3429"), (len(s.p), 1)), np.full(len(s.p), .9)), seite)
        # Mörtel schließt den Ortgang zwischen Ziegeln und Brettern.
        s = Stein((BRETT_X - .03, VORDER + .01, UNTERLAGE), (LAENGE - .006, bis_first(UNTERLAGE), -.006), 900, .006)
        p = s.p + .0018 * np.stack([rauschen(s.roh, 40, 901 + k, 2) for k in range(3)], -1)
        ton.dazu(hang(p, seite), s.vierecke, faerbe_moertel(s.roh, 905 + seite), seite)


def feiner_first(ton):
    t = np.linspace(-1, 1, 150)
    for nr, (a, b) in enumerate(zip(KAPPEN, KAPPEN[1:])):
        # Lippe am äußeren Ende, das innere Ende steckt unter dem Nachbarn.
        w = np.linspace(0, math.pi / 2, 6)
        lang = np.concatenate((np.arange(a, b - .006, .0042), b - .005 + .005 * np.sin(w), (b, b)))
        ab = np.concatenate((np.zeros(len(lang) - 8), .005 * (1 - np.cos(w)), (.010, .017)))[:, None]
        x, tt = np.meshgrid(lang, t, indexing="ij")
        # Der mittlere Ziegel gleicht sich selbst, wenn man ihn dreht.
        q = np.stack((tt * .22 if nr else np.abs(tt) * .22, x, 0 * x), -1).reshape(-1, 3)
        saat = 700 + nr * 11
        rund = (RUND - KEHLE * (b - x) / (b - a) if nr else RUND) - ab
        rund = rund + (.0016 * rauschen(q, 18, saat, 3) + .0022 * rauschen(q, 5, saat + 1)).reshape(x.shape)
        y, z = kappe(tt, rund)
        p = np.stack((x, y, z), -1).reshape(-1, 3)
        kante = (np.minimum(1, ab / .004) * (ab < .009) * np.ones(x.shape)).ravel()
        farbe, rau = faerbe_ton(q, saat, False, kante, 0 * kante, (b - x).ravel(), (x - a).ravel() + 9 * (nr == 0), 0)
        # Unten sitzt der Ziegel im Mörtelbett.
        bett = stufe(.80, .86, np.abs(tt).ravel() + .05 * rauschen(q, 24, saat + 3, 2))
        mfarbe, mrau = faerbe_moertel(q, 740 + nr)
        p[:, 1] += np.sign(p[:, 1]) * bett * (.006 + .003 * rauschen(q, 45, saat + 4, 2))
        ton.dazu(gerade(p), gitter(x.shape), (farbe + (mfarbe - farbe) * bett[:, None], rau + (mrau - rau) * bett))
    # Am Giebel füllt Mörtel den Hohlraum.
    r, tt = np.meshgrid(np.linspace(0, 1, 40), t, indexing="ij")
    y, z = kappe(tt, RUND - .013)
    sohle = FIRST - 1.08 * np.abs(y) - .03
    p = np.stack((0 * y + LAENGE + .002, y, sohle + (z - sohle) * r), -1).reshape(-1, 3)
    p[:, 0] += .003 * rauschen(p, 40, 760, 2)
    ton.dazu(gerade(p), gitter(r.shape), faerbe_moertel(p, 761), -1)


def balken(holz, tief, hoch, achse, saat, ort, seite=1, hell=False, fase=.010, tasche=None, grau=None, form=None, enden=(1, 1), oben=True):
    """Gebeiltes Holz oder gehobeltes Brett (`hell`). `form(p)` biegt den Quader, `ort` stellt ihn auf.

    Ohne `oben` bleibt die Oberseite scharfkantig, weil dort Bretter aufliegen.
    """
    schritt = np.full(3, .0024)
    schritt[achse] = .008
    s = Stein(tief, hoch, saat, schritt)
    u, v = (a for a in range(3) if a != achse)
    krumm = fase * (1 + .35 * rauschen(s.roh, 6, saat + 1, 2))
    for i in (0, 1):
        for j in (0, 1):
            if oben or not j:
                s.brich_kante(u, i, v, j, krumm, fase=not hell)
            if enden[i]:
                for k in (u, v):
                    s.brich_kante(achse, i, k, j, .003 if hell else .008, fase=not hell)
    leer, stirn = np.zeros(len(s.p)), (s.seiten[achse, 0] | s.seiten[achse, 1]).astype(float)
    farbe, rau, jahr, faser = faerbe_holz(
        s.roh, achse, saat, hell, stirn, s.kante, tasche(s.roh) if tasche else leer, grau(s.roh) if grau else leer)
    # Früh- und Spätholz stehen als Rillen, das Beil hinterlässt flache Schläge.
    zug = s.roh.copy()
    zug[:, achse] *= .25
    hub = -.0009 * jahr - .0008 * np.clip(faser, 0, 1) + (0 if hell else .0022) * rauschen(zug, 14, saat + 3, 2)
    for k in (u, v):
        for j in (0, 1):
            m = s.seiten[k, j]
            s.p[m, k] += (2 * j - 1) * hub[m]
    s.p[:, u] += .0015 * rauschen(s.roh, 2, saat + 4)
    holz.dazu(ort(form(s.p) if form else s.p, seite), s.vierecke, (farbe, rau), seite)


def nagel(holz, x, y, z, richtung, saat):
    """Geschnitzter Holznagel, der etwas vorsteht. Achse ist x."""
    r = np.array((0, .5, .85, 1, 1.02))[:, None]
    hub = np.array((.011, .0105, .009, .006, -.004))[:, None]
    phi = np.linspace(0, math.tau, 24, endpoint=False)[None] + saat
    halb = .0135 * (1 - .10 * np.cos(4 * phi))
    p = np.stack((x + richtung * (hub + 0 * phi), y + r * halb * np.cos(phi), z + r * halb * np.sin(phi)), -1)
    k = np.arange(phi.size * len(r)).reshape(len(r), -1)
    vier = np.stack((k[:-1], k[1:], np.roll(k[1:], -1, 1), np.roll(k[:-1], -1, 1)), -1).reshape(-1, 4)
    farbe = farbton("8f6c47") * (1 - .35 * np.repeat(r, phi.size) ** 4)[:, None]
    holz.dazu(gerade(p.reshape(-1, 3)), vier, (farbe, np.full(len(farbe), .7)), richtung)


def feines_holz(holz):
    def firstform(p):
        p = p.copy()
        unten = FIRSTHOLZ[0]
        p[:, 2] = unten + (p[:, 2] - unten) * (firstoberseite(p[:, 1]) - unten) / .25
        return p

    def sattelform(p):
        return p * np.stack((0 * p[:, 0] + 1, sattelende(p[:, 2]) / .70, 0 * p[:, 0] + 1), -1)

    for seite in (1, -1):
        zufall = np.random.RandomState(40 + seite)
        # Bretter unter den Ziegeln: vor Regen geschützt und deshalb hell, nur an Traufe und Ortgang vergraut
        grenzen = np.linspace(BRETT_S, bis_first(SCHALUNG), 9)
        grenzen[1:-1] += zufall.uniform(-.022, .022, 7)
        for nr, (a, b) in enumerate(zip(grenzen, grenzen[1:])):
            saat = 400 + 20 * (seite > 0) + nr

            def grau(q):
                rand = np.minimum(q[:, 1] - BRETT_S, 1.6 * (BRETT_X - q[:, 0]))
                return .95 * stufe(.20, 0, rand + .05 * rauschen(q * (.3, 1, 1), 12, 47, 2))

            def aeste(q):
                dunkel, wurf = .45 * stufe(1.80, 1.90, q[:, 1]), np.random.RandomState(saat + 100)
                for _ in range(2):
                    x, s, r = wurf.uniform(.1, 2.1), wurf.uniform(a + .04, b - .04), wurf.uniform(.006, .017)
                    weit = np.hypot((q[:, 0] - x) / wurf.uniform(1.2, 2.4), q[:, 1] - s) + .003 * rauschen(q, 60, 48)
                    dunkel = np.maximum(dunkel, .7 * stufe(r, .4 * r, weit))
                return dunkel

            balken(holz, (0, a + .0018, SCHALUNG + zufall.uniform(0, .004)), (BRETT_X, b - .0018, UNTERLAGE - .001), 0,
                   saat, hang, seite, hell=True, fase=.0035, tasche=aeste, grau=grau, enden=(0, 1))
        # Dunkler Grund hinter den Brettfugen
        s = Stein((0, BRETT_S + .01, -.032), (BRETT_X - .01, bis_first(-.026), -.026), 1, .1)
        holz.dazu(hang(s.p, seite), s.vierecke, (np.tile(farbton("33261d"), (len(s.p), 1)), np.full(len(s.p), .9)), seite)

        for nr, (x0, x1) in enumerate(SPARREN_X):
            balken(holz, (x0, BRETT_S + .012, SPARREN), (x1, 1.90, SCHALUNG + .002), 1, 450 + 3 * nr + (seite > 0) * 20, hang, seite,
                   tasche=lambda q: .55 * stufe(SCHALUNG - .022, SCHALUNG, q[:, 2]) + .45 * stufe(1.70, 1.82, q[:, 1]),
                   grau=lambda q: .8 * stufe(.45, 0, q[:, 1] + .1 * rauschen(q, 7, 49, 2)), oben=False)
    balken(holz, (0, -.07, FIRSTHOLZ[0]), (FIRSTHOLZ[1], .07, FIRSTHOLZ[0] + .25), 0, 480, gerade, form=firstform,
           tasche=lambda q: .6 * stufe(4.08, 4.15, q[:, 2]))
    balken(holz, (1.905, -.67, RIEGEL[0]), (1.995, .67, RIEGEL[1]), 1, 484, gerade, tasche=lambda q: .6 * stufe(.53, .62, np.abs(q[:, 1])))
    balken(holz, (1.34, -.70, SATTEL[0]), (1.54, .70, SATTEL[1]), 1, 487, gerade, form=sattelform,
           tasche=lambda q: .5 * stufe(.40, .50, np.abs(q[:, 1])) * stufe(3.44, 3.49, q[:, 2]))
    # Der Zapfen des Pfostens steht oben aus dem Sattel.
    balken(holz, (1.405, -.05, SATTEL[1] - .01), (1.475, .05, SATTEL[1] + .035), 2, 489, gerade)
    for richtung in (1, -1):
        for y in (-1, 1):
            nagel(holz, 1.95 + richtung * .055, y * .655, 3.345, richtung, y)
            nagel(holz, 1.95 + richtung * .055, y * .115, 3.93, richtung, 2 * y)
        for y in (-.56, 0, .56):
            nagel(holz, 1.44 + richtung * .10, y, 3.44, richtung, y)


def baue_fein(bpy):
    ton, holz = Sammler(), Sammler()
    feine_ziegel(ton)
    feiner_first(ton)
    feines_holz(holz)
    objekte = [ton.netz(bpy, "ton", werkstoff(bpy, "Ziegelton", 520, .0009, .30)),
               holz.netz(bpy, "holz", werkstoff(bpy, "Holz", 1500, .0002, .16))]
    # Die zweite Hälfte steht nur dabei, damit sie die Verdeckung am Stoß mitbestimmt.
    for objekt in objekte[:]:
        zweite = objekt.copy()
        zweite.rotation_euler = (0, 0, math.pi)
        bpy.context.scene.collection.objects.link(zweite)
        objekte.append(zweite)
    return objekte


# --- Grobes Modell --------------------------------------------------------------------------

NAH, FERN, VERDECKT = 400, 230, 40     # Bildpunkte je Meter bei 2048
KARTE, ABSTAND = 2048, 9


class Blaetter:
    """Sammelt Flächen. Jedes Blatt hat eigene Ecken, eigene Normalen und einen Platz auf der Karte."""

    def __init__(self):
        self.liste = []

    def dazu(self, punkte, uv, flaechen, aussen, dichte=NAH):
        """`aussen` zeigt vom Körper weg: eine Richtung oder eine Funktion der Flächenmitte."""
        punkte, uv = np.asarray(punkte, float), np.asarray(uv, float) * dichte
        # Wo zwei Linien sich treffen, wird aus dem Viereck ein Dreieck oder nichts.
        flaechen = [[i for i, vor in zip(f, np.roll(f, 1)) if math.dist(punkte[i], punkte[vor]) > 1e-9] for f in flaechen]
        flaechen = [f for f in flaechen if len(f) > 2]
        normalen, summe = [], 0
        for f in flaechen:
            ecken = punkte[list(f)]
            normalen.append(sum(np.cross(ecken[i] - ecken[0], ecken[i + 1] - ecken[0]) for i in range(1, len(f) - 1)) / 2)
            summe += normalen[-1] @ (aussen(ecken.mean(0)) if callable(aussen) else np.asarray(aussen, float))
        dreh = 1 if summe > 0 else -1
        # Große Flächen bestimmen die Normale ihrer Ecken, wie im Laufbrunnen.
        an_ecke = np.zeros(punkte.shape)
        for f, n in zip(flaechen, normalen):
            an_ecke[list(f)] += dreh * n
        an_ecke /= np.maximum(np.linalg.norm(an_ecke, axis=1), 1e-12)[:, None]
        self.liste.append((punkte, uv, [tuple(map(int, f))[::dreh] for f in flaechen], an_ecke))

    def band(self, linien, uv, aussen, dichte=NAH):
        """Vierecke zwischen gleich langen Linien von Punkten."""
        self.dazu(np.concatenate(linien), np.concatenate(uv), gitter((len(linien), len(linien[0]))), aussen, dichte)

    def schliesse(self):
        """Liegt eine fremde Ecke auf einer Kante, bekommt die Kante dort auch eine. Sonst reißen beim Runden Haarrisse auf."""
        alle = np.concatenate([punkte for punkte, *_ in self.liste])
        for nr, (punkte, uv, flaechen, normalen) in enumerate(self.liste):
            neu = []
            for f in flaechen:
                ecken = []
                for i, j in zip(f, f[1:] + f[:1]):
                    ecken.append(i)
                    d = punkte[j] - punkte[i]
                    t = (alle - punkte[i]) @ d / (d @ d)
                    nah = np.linalg.norm(alle - punkte[i] - t[:, None] * d, axis=1) < 2e-4
                    zwischen = t[nah & (t * np.linalg.norm(d) > 5e-4) & ((1 - t) * np.linalg.norm(d) > 5e-4)]
                    for wert in np.unique(zwischen.round(5)):
                        ecken.append(len(punkte))
                        ort = alle[np.argmin(np.linalg.norm(alle - punkte[i] - wert * d, axis=1))]
                        n = normalen[i] + wert * (normalen[j] - normalen[i])
                        punkte, uv = np.vstack((punkte, ort)), np.vstack((uv, uv[i] + wert * (uv[j] - uv[i])))
                        normalen = np.vstack((normalen, n / np.linalg.norm(n)))
                if len(ecken) == len(f):
                    neu.append(f)
                    continue
                # Fächer um die Mitte: Zwischen Ecken auf einer Linie entstünden sonst Dreiecke ohne Fläche.
                neu += [(i, j, len(punkte)) for i, j in zip(ecken, ecken[1:] + ecken[:1])]
                n = normalen[list(f)].sum(0)
                punkte, uv = (np.vstack((a, a[list(f)].mean(0))) for a in (punkte, uv))
                normalen = np.vstack((normalen, n / np.linalg.norm(n)))
            self.liste[nr] = punkte, uv, neu, normalen

    def packe(self):
        """Legt jedes Blatt in die freie Ecke, in die es am knappsten passt, lange zuerst. Gibt Texturkoordinaten zurück."""
        orte, frei = [None] * len(self.liste), [(ABSTAND, ABSTAND, KARTE - ABSTAND, KARTE - ABSTAND)]
        masse = [np.ptp(uv, axis=0) for _, uv, _, _ in self.liste]
        for nr in sorted(range(len(masse)), key=lambda i: (-masse[i].max(), -masse[i].min(), i)):
            uv = self.liste[nr][1] - self.liste[nr][1].min(0)
            wahl = []
            for platz, (x, y, b, h) in enumerate(frei):
                for quer in (0, 1):
                    w, v = np.ceil(masse[nr][::-1] if quer else masse[nr]).astype(int) + ABSTAND
                    if w <= b and v <= h:
                        wahl.append((min(b - w, h - v), platz, quer, w, v))
            if not wahl:
                raise ValueError("die Blätter passen nicht auf die Karte")
            _, platz, quer, w, v = min(wahl)
            x, y, b, h = frei.pop(platz)
            orte[nr] = ((uv[:, ::-1] if quer else uv) + (x, y)) / KARTE
            frei += [(x + w, y, b - w, v), (x, y + v, b, h - v)] if b - w > h - v else [(x + w, y, b - w, h), (x, y + v, w, h - v)]
        return orte

    def objekt(self, bpy, name):
        self.schliesse()
        beginn = np.cumsum([0] + [len(blatt[0]) for blatt in self.liste])
        flaechen = [tuple(b + i for i in f) for b, blatt in zip(beginn, self.liste) for f in blatt[2]]
        netz = bpy.data.meshes.new(name)
        netz.from_pydata(np.concatenate([blatt[0] for blatt in self.liste]).tolist(), [], flaechen)
        netz.shade_smooth()
        ecke = [i for f in flaechen for i in f]
        netz.uv_layers.new(name="uv").data.foreach_set("uv", np.concatenate(self.packe())[ecke].ravel())
        netz.normals_split_custom_set(np.concatenate([blatt[3] for blatt in self.liste])[ecke].tolist())
        objekt = bpy.data.objects.new(name, netz)
        bpy.context.scene.collection.objects.link(objekt)
        return objekt


def grobe_schraege(b, seite):
    def richtung(s, h):
        return 0, seite * (s * C - h * S), s * S + h * C

    def linie(x, s, h):
        return hang(np.stack(np.broadcast_arrays(np.asarray(x, float), s, h), -1), seite)

    def flach(x, v):
        return np.stack(np.broadcast_arrays(np.asarray(x, float), v), -1)

    enden = [], []       # Stufen des Querschnitts bei x = 0 und x = LAENGE
    for reihe in range(REIHEN):
        unten = reihe * REIHE
        # Die unteren zwei Reihen haben eine Fase, darüber genügen vier Abschnitte je Ziegel und die Karten.
        rund = reihe < 2
        x, spitze, lippe = [], [], []
        for a, bis, mitte, vor, hoch, _, _ in ziegel(seite, reihe):
            n = (6 if rund else 4) // (1 if bis - a > .12 else 2)
            xs = np.linspace(a, bis, n + 1)
            sp = vor + bogen(xs, mitte)
            if x:
                spitze[-1], lippe[-1] = (spitze[-1] + sp[0]) / 2, (lippe[-1] + hoch) / 2
            x += list(xs[bool(x):])
            spitze += list(sp[bool(spitze):])
            lippe += [hoch] * (n + (not lippe))
        x, spitze, lippe = map(np.array, (x, spitze, lippe))

        def hoehe(s):
            return lippe * (1 - (s - unten) / REIHE)

        vorn = unten + spitze
        hinten = bis_first(0) if reihe == REIHEN - 1 else unten + REIHE + .060
        fuss, fase = -.008 if reihe else 0., .005 if rund else 0
        kopf = hoehe(vorn) - fase
        # Die schmale Lippe bekommt oben die doppelte Zeilenzahl.
        linien = [(vorn, fuss, vorn - .002 - (kopf - fuss) * (1 if rund else 2)), (vorn, kopf, vorn - .002)]
        linien += [(vorn + fase, hoehe(vorn + fase), vorn + fase)] * rund + [(hinten, hoehe(hinten), hinten)]
        b.band([linie(x, s, h) for s, h, _ in linien], [flach(x, v) for _, _, v in linien], richtung(-1, 1), NAH if rund else FERN)
        if reihe == 0:
            b.band([linie(x, vorn, 0), linie(x, VORDER + .006, 0)], [flach(x, vorn), flach(x, VORDER + .006)], richtung(0, -1))
        for ende, i in zip(enden, (0, -1)):
            h = lippe[i]
            ende += [(vorn[i], kopf[i]), (vorn[i] + fase, hoehe(vorn + fase)[i])]
            ende.append((h, unten))    # Neigung dieser Reihe, der Endpunkt folgt aus der nächsten

    bretter = STUETZEN[STUETZEN <= BRETT_X]
    s_haut, s_brett = bis_first(UNTERLAGE), bis_first(SCHALUNG)
    s_holz = s_brett - .10     # darüber verdeckt das Firstholz die Bretter
    for x, von, bis, aussen, dichte in (
            (STUETZEN, (VORDER, .003), (VORDER, UNTERLAGE), (-1, 0), NAH),
            (STUETZEN, (VORDER, UNTERLAGE), (BRETT_S, UNTERLAGE), (0, -1), NAH),
            (bretter, (BRETT_S, UNTERLAGE), (BRETT_S, SCHALUNG), (-1, 0), NAH),
            (bretter, (BRETT_S, SCHALUNG), (s_holz, SCHALUNG), (0, -1), NAH),
            (bretter, (s_holz, SCHALUNG), (s_brett, SCHALUNG), (0, -1), VERDECKT),
            (STUETZEN[-2:], (BRETT_S, UNTERLAGE), (s_haut, UNTERLAGE), (0, -1), NAH)):
        b.band([linie(x, *von), linie(x, *bis)], [flach(x, 0), flach(x, math.dist(von, bis))], richtung(*aussen), dichte)
    # Das Spiel wirft Schatten von Rückseiten aus. Dieses Blatt liegt unsichtbar unter den Ziegeln. Ohne es fiele der
    # Schatten erst ab der Brettunterseite, und an den Oberkanten der Sparren stünde ein Streifen Sonne.
    x = np.minimum(STUETZEN, LAENGE - .01)
    b.band([linie(x, VORDER + .01, -.004), linie(x, bis_first(-.012), -.004)], [flach(x, 0), flach(x, 1.8)], richtung(0, -1), 10)
    for x, aussen, dichte in ((0, -1, VERDECKT), (BRETT_X, 1, NAH)):
        ecken = np.array(((BRETT_S, UNTERLAGE), (BRETT_S, SCHALUNG), (s_brett, SCHALUNG), (s_haut, UNTERLAGE)))
        b.dazu(linie(x, *ecken.T), ecken, [(0, 1, 2, 3)], (aussen, 0, 0), dichte)

    # Querschnitt der Ziegel am Stoß und am Ortgang
    for x, aussen, dichte, ende in ((0, -1, VERDECKT, enden[0]), (LAENGE, 1, NAH, enden[1])):
        punkte, flaechen = [], []
        for reihe in range(REIHEN):
            (s0, h0), (s1, h1), (lippe, unten) = ende[reihe * 3:reihe * 3 + 3]
            s2 = ende[reihe * 3 + 3][0] if reihe < REIHEN - 1 else bis_first(0)
            stufen = [(s0, h0), (s1, h1), (s2, lippe * (1 - (s2 - unten) / REIHE))]
            if reihe == 0:
                mitte = (VORDER, lippe * (1 - VORDER / REIHE))
                stufen[2:2] = [mitte, mitte]
            for i, (oben_a, oben_b) in enumerate(zip(stufen, stufen[1:])):
                if oben_a[0] == oben_b[0]:
                    continue
                boden = 0 if reihe == 0 and i < 2 else UNTERLAGE
                k = len(punkte)
                punkte += [oben_a, oben_b, (min(oben_b[0], bis_first(boden)), boden), (oben_a[0], boden)]
                flaechen.append((k, k + 1, k + 2, k + 3))
        punkte = np.array(punkte)
        b.dazu(linie(x, *punkte.T), punkte, flaechen, (aussen, 0, 0), dichte)


def grober_first(b):
    t = np.concatenate(((-1,), np.linspace(-.62, .62, 9), (1,)))
    weg = np.concatenate(((0,), np.cumsum(np.hypot(*np.diff(kappe(t, RUND))))))

    def ring(x, rund):
        return gerade(np.stack((np.full(len(t), x), *kappe(t, rund)), -1))

    for nr, (a, bis) in enumerate(zip(KAPPEN, KAPPEN[1:])):
        for lagen, aussen, dichte in (
                ([(bis, RUND - .005), (bis - .005, RUND), (a, RUND - KEHLE * (nr > 0))], lambda m: m - (m[0], 0, 4.10), FERN),
                ([(bis, RUND - KEHLE - .003), (bis, RUND - .005)], (1, 0, 0), NAH)):
            b.band([ring(*lage) for lage in lagen], [np.stack((np.full(len(t), x + rund), weg), -1) for x, rund in lagen], aussen, dichte)
    for x, rund, aussen, dichte in ((0, RUND, -1, VERDECKT), (KAPPEN[-1], RUND - .005, 1, NAH)):
        y, z = kappe(t, rund)
        sohle = FIRST - 1.08 * np.abs(y) - .010
        b.band([gerade(np.stack((np.full(len(t), x), y, hoch), -1)) for hoch in (z, sohle)],
               [np.stack((y, hoch), -1) for hoch in (z, sohle)], (aussen, 0, 0), dichte)
    b.band([gerade(np.stack((np.full(len(t), x), y, sohle), -1)) for x in (KAPPEN[-1], LAENGE - .01)],
           [np.stack((y, np.full(len(t), v)), -1) for v in (0, .02)], (0, 0, -1))


def grobes_holz(b, ring, laengs, ende, ort, dichte=(NAH, NAH), offen=None):
    """Prisma mit gefasten Enden. `ring` läuft um den Querschnitt (u, v), ab `offen` sind seine Flächen verdeckt.

    `laengs` nennt die Stützstellen, `ende(v)` dehnt sie, `ort(t, u, v)` stellt das Holz auf.
    """
    ring = np.array(ring, float)
    mitte, fase = (ring.min(0) + ring.max(0)) / 2, .009
    schmal = mitte + (ring - mitte) * (1 - fase / (np.ptp(ring, axis=0) / 2))
    linien = [(laengs[0], schmal), (laengs[0] + fase, ring), *((t, ring) for t in laengs[1:-1]), (laengs[-1] - fase, ring), (laengs[-1], schmal)]
    zu = np.concatenate((np.arange(len(ring)), (0,)))
    umfang = np.concatenate(((0,), np.cumsum(np.linalg.norm(np.diff(ring[zu], axis=0), axis=1))))
    orte = [ort(t * ende(r[:, 1]), r[:, 0], r[:, 1]) for t, r in linien]
    kern = np.concatenate(orte).mean(0)
    offen = len(ring) if offen is None else offen
    for von, bis, d in ((0, offen, NAH), (offen, len(ring), VERDECKT)):
        if von < bis:
            wahl = np.arange(von, bis + 1)
            b.band([p[zu[wahl]] for p in orte], [np.stack((np.full(len(wahl), t), umfang[wahl]), -1) for t, _ in linien], lambda m: m - kern, d)
    for p, d in ((orte[0], dichte[0]), (orte[-1], dichte[1])):
        b.dazu(p, schmal, [tuple(range(len(ring)))], lambda m: m - kern, d)


def baue_grob(bpy):
    b = Blaetter()
    f = .010

    def rund(u0, u1, v0, v1):
        """Gefastes Rechteck, begonnen in der Mitte der Oberseite."""
        return [((u0 + u1) / 2, v1), (u0 + f, v1), (u0, v1 - f), (u0, v0 + f), (u0 + f, v0), (u1 - f, v0), (u1, v0 + f), (u1, v1 - f), (u1 - f, v1)]

    def stelle(x, y, z):
        return gerade(np.stack(np.broadcast_arrays(np.asarray(x, float), y, z), -1))

    for seite in (1, -1):
        grobe_schraege(b, seite)
        for x0, x1 in SPARREN_X:
            oben = SCHALUNG + .002
            grobes_holz(b, [(x0, oben), (x0, SPARREN + f), (x0 + f, SPARREN), (x1 - f, SPARREN), (x1, SPARREN + f), (x1, oben)],
                        (BRETT_S + .012, 1.90), lambda v: 1, lambda s, x, h: hang(np.stack(np.broadcast_arrays(s, x, h), -1)[:, [1, 0, 2]], seite),
                        (NAH, VERDECKT), offen=5)
    grober_first(b)
    unten, rand = FIRSTHOLZ[0], firstoberseite(.07)
    grobes_holz(b, [(-.07, rand), (-.07, unten + f), (-.07 + f, unten), (.07 - f, unten), (.07, unten + f), (.07, rand), (0, firstoberseite(0))],
                (0, *STUETZEN[1:5], FIRSTHOLZ[1]), lambda v: 1, stelle, (VERDECKT, NAH), offen=5)
    grobes_holz(b, rund(1.905, 1.995, *RIEGEL), (-.67, .67), lambda v: 1, lambda y, x, z: stelle(x, y, z), (VERDECKT, VERDECKT))
    grobes_holz(b, rund(1.34, 1.54, *SATTEL), (-1, 1), sattelende, lambda y, x, z: stelle(x, y, z))
    grobes_holz(b, rund(1.405, 1.475, -.05, .05), (SATTEL[1] - .01, SATTEL[1] + .035), lambda v: 1, lambda z, x, y: stelle(x, y, z), (VERDECKT, NAH))
    return b.objekt(bpy, "brunnendach")


def baue(bpy):
    return baue_fein(bpy), baue_grob(bpy)
