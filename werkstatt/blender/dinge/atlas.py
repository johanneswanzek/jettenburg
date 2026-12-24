"""Setzt die gemeinsame Kartentafel der Dorfdinge zusammen: Fotokarten von Poly Haven (CC0) und gerechnete Felder."""

import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# Feld: Spalte, Zeile, Breite, Höhe im Raster 8 x 8. Zeile 0 liegt oben. Die Maserung läuft immer senkrecht.
FELDER = {
    "altholz": (0, 0, 2, 4), "eiche": (2, 0, 2, 4), "rinde": (4, 0, 2, 2), "stroh": (6, 0, 2, 2),
    "geflecht": (4, 2, 2, 2), "sack": (6, 2, 2, 2), "stein": (0, 4, 2, 2), "erde": (2, 4, 2, 2),
    "kohl": (4, 4, 2, 2), "eisen": (6, 4, 1, 2), "leinen": (7, 4, 1, 2),
    "hirn": (0, 6, 1, 1), "leder": (1, 6, 1, 1), "ton": (2, 6, 1, 1), "glasur": (3, 6, 1, 1),
    "apfel": (4, 6, 1, 1), "brot": (5, 6, 1, 1), "zwiebel": (6, 6, 1, 1), "kaese": (7, 6, 1, 1),
    "korn": (0, 7, 1, 1), "wolle": (1, 7, 1, 1), "hell": (2, 7, 1, 1), "kraut": (3, 7, 1, 1),
    "spalt": (4, 7, 1, 1), "kupfer": (5, 7, 1, 1), "ruebe": (6, 7, 1, 1), "wachs": (7, 7, 1, 1),
}
RAND = 6 / 2048


def feld(name):
    """Linke, untere, rechte und obere Grenze eines Felds als Texturkoordinaten, v nach oben."""
    s, z, b, h = FELDER[name]
    return s / 8 + RAND, 1 - (z + h) / 8 + RAND, (s + b) / 8 - RAND, 1 - z / 8 - RAND


def lade(quelle, name, art, grau=False):
    bild = Image.open(quelle / f"{name}_{art}.jpg").convert("L" if grau else "RGB")
    return bild


def kachle(bild, b, h, meter_bild, meter_feld):
    """Füllt b x h Pixel mit einer nahtlosen Karte. meter_feld ist die Breite des Felds in Metern."""
    k = b / meter_feld * meter_bild
    klein = bild.resize((max(1, round(k)), max(1, round(k))), Image.LANCZOS)
    aus = Image.new(bild.mode, (b, h))
    for x in range(0, b, klein.width):
        for y in range(0, h, klein.height):
            aus.paste(klein, (x, y))
    return np.asarray(aus, np.float32) / 255


def rauschen(rng, b, h, stufen):
    """Weiches, nahtloses Rauschen aus mehreren Lagen, Mittel 0, Spanne etwa -1 bis 1."""
    aus = np.zeros((h, b), np.float32)
    for zx, zy, kraft in stufen:
        roh = rng.random((zy, zx)).astype(np.float32) * 2 - 1
        roh = np.pad(roh, 2, mode="wrap")
        bild = Image.fromarray(roh).resize((round(b * (zx + 4) / zx), round(h * (zy + 4) / zy)), Image.BICUBIC)
        x, y = round(2 * b / zx), round(2 * h / zy)
        aus += kraft * np.asarray(bild)[y:y + h, x:x + b]
    return aus


def normale(hoehe, kraft):
    """Normalenkarte aus einem Höhenfeld in Pixeln, Grün zeigt nach oben."""
    dx = (np.roll(hoehe, -1, 1) - np.roll(hoehe, 1, 1)) * .5 * kraft
    dy = (np.roll(hoehe, -1, 0) - np.roll(hoehe, 1, 0)) * .5 * kraft
    n = np.stack([-dx, dy, np.ones_like(dx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


def toene(farbe, ziel, kontrast=1., saettigung=1.):
    """Rückt eine Farbkarte auf eine mittlere Farbe (sRGB 0 bis 1)."""
    grau = farbe.mean(-1, keepdims=True)
    f = grau + (farbe - grau) * saettigung
    return np.clip((f - f.mean((0, 1))) * kontrast + np.array(ziel, np.float32), .03, .95)


def aus_foto(quelle, name, b, h, m_bild, m_feld, ziel, kontrast=1., saettigung=1., rau=None):
    f = kachle(lade(quelle, name, "d"), b, h, m_bild, m_feld)
    n = kachle(lade(quelle, name, "n"), b, h, m_bild, m_feld)
    r = kachle(lade(quelle, name, "r", True), b, h, m_bild, m_feld)
    if rau is not None:
        r = np.clip((r - r.mean()) + rau, .2, 1)
    hell = f.mean(-1)
    tief = np.clip(.62 + (hell - hell.mean()) * 2.2 + .38, .45, 1)
    return toene(f, ziel, kontrast, saettigung), n, tief, r


def feldstein(quelle, rng, b, h):
    """Rauer Lesestein: Korn aus der Fotokarte, dazu Flecken, Poren und helle Flechten."""
    f, n, tief, r = aus_foto(quelle, "clay_plaster", b, h, 2., 1.2, (.50, .48, .43), 1.8, .45, .94)
    fleck = rauschen(rng, b, h, [(5, 5, .5), (13, 13, .4), (40, 40, .3)])
    fein = rauschen(rng, b, h, [(60, 60, .6), (150, 150, .6)])
    flechte = np.clip(rauschen(rng, b, h, [(9, 9, .7), (30, 30, .6), (90, 90, .4)]) * 3 - 1.5, 0, 1)[..., None]
    poren = np.clip(-fein * 2 - .7, 0, 1)
    f = f * (1 + .26 * fleck + .16 * fein - .35 * poren)[..., None]
    f = f * (1 - .5 * flechte) + np.array([.56, .57, .46]) * .5 * flechte
    relief = normale(fleck * 9 + fein * 2.2 - poren * 2 + flechte[..., 0] * .8, .5)
    n = n * 2 - 1 + (relief * 2 - 1) * [1.5, 1.5, 1]
    return np.clip(f, .03, .95), n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5, np.clip(tief - .3 * poren, .3, 1), np.clip(r, .7, 1)


def geflecht(rng, b, h):
    """Weidengeflecht: 8 Staken, 16 Ruten je Feld, die abwechselnd davor und dahinter laufen."""
    y, x = np.mgrid[0:h, 0:b].astype(np.float32)
    staken, ruten = 8, 16
    reihe = np.floor(y / h * ruten)
    vor = np.cos((x / b * staken + reihe % 2) * math.pi)
    quer = (y / h * ruten) % 1 * 2 - 1
    rute = np.sqrt(np.clip(1 - quer ** 2, 0, 1)) * 5 + vor * 5
    nah = (x / b * staken + .5) % 1 - .5
    stake = np.sqrt(np.clip(1 - (nah / .2) ** 2, 0, 1)) * 4 - 1.5
    hoehe = np.where(np.abs(nah) < .2, np.maximum(rute, stake), rute)
    ist_stake = (np.abs(nah) < .2) & (stake > rute)
    ton = rng.random((ruten, 1)) * .16 - .08
    faser = rauschen(rng, b, h, [(12, 128, .05), (40, 256, .04)])
    grund = np.array([.60, .45, .27]) * (1 + ton[reihe.astype(int) % ruten, 0] + faser)[..., None]
    grund[ist_stake] *= .82
    tief = np.clip((hoehe + 4) / 11, .16, 1) ** .8
    return np.clip(grund * (.55 + .45 * tief[..., None]), 0, 1), normale(hoehe, .55), tief, np.full((h, b), .78)


def hirnholz(rng, b, h, farbe, risse):
    y, x = np.mgrid[0:h, 0:b].astype(np.float32)
    dx, dy = x / b - .48, y / h - .53
    r = np.hypot(dx, dy) * (1 + .05 * np.sin(np.arctan2(dy, dx) * 3 + 1)) + .008 * rauschen(rng, b, h, [(6, 6, 1)])
    ringe = .5 + .5 * np.sin(r * 2 * math.pi * 26 + 2 * np.sin(r * 21))
    w = np.arctan2(dy, dx)
    hoehe = ringe * .5
    dunkel = np.ones_like(r)
    for _ in range(risse):
        a, tiefe = rng.random() * 2 * math.pi, .2 + rng.random() * .3
        ab = np.abs(np.angle(np.exp(1j * (w - a - .1 * np.sin(r * 30))))) * r
        riss = np.exp(-(ab / (.0035 + .008 * r)) ** 2) * (r < tiefe + .1)
        dunkel *= 1 - .75 * riss
        hoehe -= riss * 5
    saege = rauschen(rng, b, h, [(4, 90, .5), (90, 90, .4)])
    f = np.array(farbe) * ((.86 + .2 * ringe + .06 * saege) * dunkel * np.clip(1.18 - r * .55, .5, 1.1))[..., None]
    return np.clip(f, 0, 1), normale(hoehe + saege * .4, .6), np.clip(dunkel, .3, 1), np.full((h, b), .88)


def frucht(rng, b, h, art):
    """Kleine Felder ohne Fotovorlage. v läuft vom Blütenansatz unten zum Stiel oben."""
    y, x = np.mgrid[0:h, 0:b].astype(np.float32)
    v = 1 - y / h
    fein = rauschen(rng, b, h, [(8, 8, .5), (32, 32, .3), (90, 90, .25)])
    streif = rauschen(rng, b, h, [(40, 3, .6), (90, 5, .5)])
    relief, rau = fein * .4, .5
    if art == "apfel":
        backe = np.clip(.5 + .5 * np.sin(x / b * 2 * math.pi) + .35 * fein + .3 * streif, 0, 1)[..., None]
        f = np.array([.80, .70, .27]) * (1 - backe) + np.array([.62, .16, .10]) * backe
        punkte = Image.fromarray(((rng.random((h, b)) > .994) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.9))
        f += np.asarray(punkte, np.float32)[..., None] / 510
        rost = np.clip((v - .86) * 8 + fein * .4, 0, 1)[..., None]
        f = f * (1 - rost * .7) + np.array([.48, .37, .16]) * rost * .7
        rau = .36
    elif art == "zwiebel":
        f = np.array([.72, .44, .18]) * (1 + .22 * streif + .1 * fein)[..., None]
        relief, rau = streif * 1.6, .42
    elif art == "ruebe":
        oben = np.clip((v - .55) * 6 + streif * .5, 0, 1)[..., None]
        f = np.array([.86, .80, .68]) * (1 - oben) + np.array([.55, .20, .32]) * oben
        f *= (1 + .1 * fein)[..., None]
        relief, rau = np.sin(v * 90 + fein * 3) * .4 + fein, .6
    elif art == "brot":
        mehl = np.clip(rauschen(rng, b, h, [(5, 5, .8), (24, 24, .6), (80, 80, .5)]), 0, 1)[..., None]
        f = np.array([.52, .33, .17]) * (1 + .35 * fein)[..., None]
        f = f * (1 - mehl * .75) + np.array([.86, .76, .60]) * mehl * .75
        relief, rau = fein * 3, .85
    elif art == "kaese":
        f = np.array([.80, .62, .30]) * (1 + .16 * fein)[..., None]
        relief, rau = fein * 1.5, .62
    elif art == "korn":
        f = np.zeros((h, b, 3))
        bild, hoch = Image.new("RGB", (b, h), (96, 66, 30)), Image.new("L", (b, h), 0)
        z, zh = ImageDraw.Draw(bild), ImageDraw.Draw(hoch)
        for i in range(2600):
            cx, cy, a, k = rng.random() * b, rng.random() * h, rng.random() * math.pi, .75 + rng.random() * .4
            q = [(cx + 5 * math.cos(t) * math.cos(a) - 2.4 * math.sin(t) * math.sin(a), cy + 5 * math.cos(t) * math.sin(a) + 2.4 * math.sin(t) * math.cos(a)) for t in np.linspace(0, 6.28, 9)]
            z.polygon(q, fill=tuple(int(c * k) for c in (206, 160, 88)), outline=(110, 76, 34))
            zh.polygon(q, fill=90 + i * 160 // 2600)
        f = np.asarray(bild, np.float32) / 255
        relief, rau = np.asarray(hoch.filter(ImageFilter.GaussianBlur(1)), np.float32) / 40, .7
    elif art == "kraut":
        ader = np.abs(((x / b * 3 + .5) % 1) - .5) * 2
        rippe = np.exp(-(ader / .05) ** 2) + .4 * np.exp(-((((v * 9 - ader * 1.2) % 1) - .5) / .09) ** 2)
        f = np.array([.27, .37, .13]) * (1 + .35 * fein + .5 * rippe)[..., None]
        relief, rau = rippe * 2 + fein, .7
    elif art == "kupfer":
        fleck = np.clip(rauschen(rng, b, h, [(5, 5, .7), (20, 20, .5)]), 0, 1)[..., None]
        f = np.array([.60, .37, .24]) * (1 + .12 * fein)[..., None] * (1 - .55 * fleck)
        relief, rau = rauschen(rng, b, h, [(14, 14, 1.6)]), .42
    elif art == "wachs":
        f = np.array([.88, .80, .60]) * (1 + .05 * fein)[..., None]
        rau = .45
    elif art == "glasur":
        lauf = np.clip((v - .45) * 5 + streif * .8, 0, 1)[..., None]
        f = np.array([.52, .33, .18]) * (1 + .1 * fein)[..., None] * (1 - lauf) + np.array([.24, .30, .10]) * (1 + .18 * fein)[..., None] * lauf
        relief, rau = np.sin(v * 70) * .5 + fein * .5, .28
    elif art == "ton":
        f = np.array([.58, .38, .26]) * (1 + .13 * fein + .05 * np.sin(v * 95))[..., None]
        relief, rau = np.sin(v * 95) * .8 + fein, .8
    else:  # hell: neutraler, leicht fleckiger Grund für alles, was seine Farbe aus den Ecken bekommt
        f = np.full((h, b, 3), .74) * (1 + .1 * fein)[..., None]
        rau = .75
    return np.clip(f, .03, .95), normale(relief, .5), np.ones((h, b)), np.clip(rau + fein * .06, .15, 1)


def kohlblatt(rng, b, h):
    """Ein Blatt füllt das Feld: kräftige Mittelrippe unten, Seitenadern, blasige Flächen, heller Fuß."""
    y, x = np.mgrid[0:h, 0:b].astype(np.float32)
    u, v = (x / b - .5) * 2, 1 - y / h
    ader = np.exp(-(u / (.09 * (1.15 - v))) ** 2)
    for i in range(6):
        for s in (-1, 1):
            ab = v - (.05 + i * .14) - .55 * np.abs(u) ** 1.15
            ader = np.maximum(ader, np.where(u * s > 0, .75 * np.exp(-(ab / .016) ** 2), 0))
    netz = np.abs(rauschen(rng, b, h, [(9, 9, .7), (20, 20, .4)]))
    ader = np.maximum(ader, .32 * np.exp(-(netz / .045) ** 2))
    fuss = np.clip(1 - v * 1.7, 0, 1)
    f = np.array([.35, .46, .28]) * (1 + .5 * rauschen(rng, b, h, [(5, 5, .3), (40, 40, .15)]))[..., None]
    f = f * (1 - .62 * ader[..., None]) + np.array([.80, .86, .64]) * .62 * ader[..., None]
    f = f * (1 - .6 * fuss[..., None]) + np.array([.80, .86, .62]) * .6 * fuss[..., None]
    return np.clip(f, 0, 1), normale(netz * 5 + ader * 5, .5), np.clip(.75 + netz, .6, 1), np.full((h, b), .5)


def baue(quelle, ziel, seite=2048):
    rng, k = np.random.default_rng(1520), seite // 8
    farbe, norm = np.zeros((seite, seite, 3), np.float32), np.zeros((seite, seite, 3), np.float32)
    orm = np.zeros((seite, seite, 3), np.float32)
    rezept = {
        "altholz": lambda b, h: aus_foto(quelle, "rough_wood", b, h, .5, .5, (.47, .39, .30), 1., 1.1, .85),
        "eiche": lambda b, h: aus_foto(quelle, "white_oak_veneer", b, h, .5, .5, (.53, .41, .28), 1.5, 1.2, .72),
        "rinde": lambda b, h: aus_foto(quelle, "tree_bark_03", b, h, 1., 1., (.36, .30, .23), .9, .7, .92),
        "stroh": lambda b, h: aus_foto(quelle, "thatch_roof_angled", b, h, .54, .54, (.68, .53, .29), 1.25, 1.2, .85),
        "sack": lambda b, h: aus_foto(quelle, "hessian_230", b, h, .27, .54, (.60, .49, .34), .75, .8, .92),
        "leinen": lambda b, h: aus_foto(quelle, "rough_linen", b, h, .27, .27, (.80, .75, .65), .6, .15, .92),
        "leder": lambda b, h: aus_foto(quelle, "brown_leather", b, h, .4, .4, (.36, .21, .12), 1., 1.1, .6),
        "eisen": lambda b, h: aus_foto(quelle, "rust_coarse_01", b, h, 2.2, 1.1, (.27, .21, .18), 1., .55, .58),
        "stein": lambda b, h: feldstein(quelle, np.random.default_rng(7), b, h),
        "erde": lambda b, h: aus_foto(quelle, "brown_mud_03", b, h, 1.3, 1.3, (.27, .20, .13), .9, 1., .8),
        "geflecht": lambda b, h: geflecht(rng, b, h),
        "kohl": lambda b, h: kohlblatt(rng, b, h),
        "hirn": lambda b, h: hirnholz(rng, b, h, (.60, .47, .32), 5),
        "spalt": lambda b, h: hirnholz(rng, b, h, (.76, .58, .36), 2),
        "wolle": lambda b, h: aus_foto(quelle, "rough_linen", b, h, .27, .4, (.62, .60, .56), .5, .1, .95),
    }
    metall = {"eisen": .55, "kupfer": .8}
    for name, (s, z, b, h) in FELDER.items():
        b, h = b * k, h * k
        f, n, tief, rau = rezept[name](b, h) if name in rezept else frucht(rng, b, h, name)
        platz = np.s_[z * k:z * k + h, s * k:s * k + b]
        farbe[platz], norm[platz] = f, n
        orm[platz] = np.stack([tief, rau, np.full((h, b), metall.get(name, 0))], -1)
    for art, feldbild, guete in (("farbe", farbe, 84), ("normal", norm, 80), ("orm", orm, 72)):
        bild = Image.fromarray((np.clip(feldbild, 0, 1) * 255 + .5).astype(np.uint8))
        bild.save(ziel / f"dinge_{art}.webp", quality=guete, method=6)
