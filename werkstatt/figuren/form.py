"""Formen der Köpfe: MakeHuman-Grundmodell hm08 mit Targets je Figur, Mimik als gemeinsame Verschiebungen."""

from pathlib import Path

import numpy as np

# Ausschnitt in Dezimetern des Grundmodells: Kopf, Hals und der Ansatz der Schultern unter dem Kragen.
UNTEN, HALSWEITE = 5.42, 0.86
MITTE, MASS = np.array([0, 7.28415, 0.60]), 0.103


def paar(name, wert):
    return {f"{seite}-{name}": wert for seite in "lr"}


# Geschlecht, Alter (0 jung, 1 alt) und Eigenheiten. Reihenfolge der Gesprächsfiguren, danach zwei Kinder und die fünf Gäste der Questreihen.
KOEPFE = {
    "agnes": ("female", .40, {
        "head-oval": .35, "head-fat-incr": .08, **paar("cheek-bones-incr", .42), **paar("cheek-inner-decr", .15), "nose-point-up": .1,
        "nose-hump-incr": .12, "nose-width1-decr": .15, "mouth-angles-up": .22, "mouth-upperlip-volume-incr": .2,
        "mouth-lowerlip-volume-incr": .3, "mouth-scale-horiz-incr": .15, "chin-prominent-incr": .12, "chin-triangle": .12, "neck-scale-horiz-decr": .15,
        **paar("eye-bag-incr", .15), "head-age-incr": .22}),
    "jakob": ("male", .42, {
        "head-square": .6, "head-fat-incr": .22, **paar("cheek-bones-incr", .35), "nose-scale-horiz-incr": .5, "nose-hump-incr": .55,
        "nose-point-width-incr": .5, "nose-flaring-incr": .3, "chin-width-incr": .5, "chin-jaw-drop-incr": .2, "forehead-trans-forward": .25,
        "eyebrows-trans-down": .35, "neck-scale-horiz-incr": .45, "mouth-scale-horiz-incr": .35, **paar("ear-scale-incr", .3),
        "chin-cleft-incr": .5}),
    "konrad": ("male", .74, {
        "head-rectangular": .55, "head-fat-decr": .55, **paar("cheek-volume-decr", .75), **paar("cheek-bones-incr", .55),
        "nose-curve-convex": .55, "nose-scale-vert-incr": .35, "nose-point-down": .4, "nose-width2-decr": .3, "head-age-incr": .55,
        **paar("eye-bag-incr", .5), "mouth-upperlip-volume-decr": .4, "mouth-lowerlip-volume-decr": .3, **paar("ear-scale-incr", .55),
        **paar("ear-lobe-incr", .5), "forehead-temple-decr": .4, "chin-height-incr": .25, "neck-scale-horiz-decr": .2}),
    "elsbeth": ("female", .68, {
        "head-oval": .3, "head-fat-decr": .2, **paar("cheek-bones-incr", .5), **paar("cheek-inner-decr", .35), "nose-hump-incr": .5,
        "nose-scale-depth-incr": .35, "nose-point-down": .25, "head-age-incr": .45, "mouth-angles-up": .3, "chin-prominent-incr": .35,
        **paar("eye-bag-incr", .35), **paar("eye-eyefold-angle-down", .4), "mouth-upperlip-volume-decr": .25}),
    "veit": ("male", .16, {
        "head-rectangular": .35, "head-diamond": .25, **paar("cheek-bones-incr", .3), "nose-scale-vert-incr": .15, "nose-point-up": .2,
        "nose-width1-decr": .25, "chin-prominent-incr": .3, "chin-width-incr": .2, "mouth-lowerlip-volume-incr": .15,
        "eyebrows-trans-down": .2, "neck-scale-horiz-incr": .3, **paar("ear-wing-incr", .4)}),
    "lene": ("female", .04, {
        "head-oval": .35, "head-invertedtriangular": .2, "nose-point-up": .3, "nose-scale-horiz-decr": .2, "nose-width1-decr": .2,
        **paar("eye-scale-incr", .22), "mouth-upperlip-volume-incr": .3, "mouth-lowerlip-volume-incr": .35, "mouth-cupidsbow-incr": .3,
        **paar("cheek-bones-incr", .2), "chin-triangle": .15}),
    "maedchen": ("female", "child", {**paar("cheek-volume-incr", .3), "nose-point-up": .3}),
    "bub": ("male", "child", {"head-square": .2, "nose-point-width-incr": .25, **paar("ear-wing-incr", .45)}),
    "apollonia": ("female", .46, {
        "head-square": .4, "head-fat-incr": .5, **paar("cheek-volume-incr", .5), **paar("cheek-bones-incr", .3), "chin-width-incr": .55,
        "chin-prominent-incr": .4, "neck-double-incr": .4, **paar("eye-height2-decr", .4), "nose-scale-horiz-incr": .3, "nose-point-width-incr": .35,
        "mouth-scale-horiz-incr": .25, "mouth-angles-up": .2}),
    "veltin": ("male", .26, {
        "head-oval": .35, "head-fat-decr": .5, "head-invertedtriangular": .35, **paar("cheek-inner-decr", .4), "nose-point-width-decr": .5,
        "nose-scale-depth-incr": .4, "nose-width1-decr": .3, "nose-scale-vert-incr": .2, "chin-triangle": .4, "chin-width-decr": .3,
        "eyebrows-angle-up": .5, "mouth-upperlip-volume-decr": .2}),
    "jodok": ("male", .66, {
        "head-round": .65, "head-fat-incr": .55, **paar("cheek-volume-incr", .45), **paar("eye-bag-incr", .75), "neck-double-incr": .7,
        "nose-point-width-incr": .5, "nose-scale-vert-decr": .2, "chin-bones-decr": .35, "mouth-lowerlip-volume-incr": .3, "head-age-incr": .2}),
    "utz": ("male", .82, {
        "head-diamond": .35, "head-fat-decr": .4, **paar("cheek-bones-incr", .7), **paar("cheek-inner-decr", .5), "nose-hump-incr": .7,
        "nose-scale-horiz-incr": .3, "nose-point-down": .3, "head-age-incr": .6, "forehead-trans-forward": .3, "eyebrows-trans-down": .3,
        **paar("ear-scale-incr", .4)}),
    "caspar": ("male", .38, {
        "head-square": .75, "head-rectangular": .2, "chin-width-incr": .65, "chin-cleft-incr": .8, "chin-prominent-incr": .4, "chin-bones-incr": .4,
        "nose-greek-incr": .4, "nose-scale-vert-incr": .15, "eyebrows-trans-down": .45, "eyebrows-trans-forward": .35, "neck-scale-horiz-incr": .4}),
}
# Mimik: Name im Spiel und Mischung der Ausdrucks-Targets.
MIMIK = {
    "auf": {"mouth-open": .5},
    "laecheln": {"mouth-corner-puller": .62, "eye-left-slit": .18, "eye-right-slit": .18},
    "lid": {"eye-left-closure": 1., "eye-right-closure": 1.},
    "rund": {"mouth-protusion": .75, "mouth-pursing": .5, "mouth-open": .1},
    "breit": {"mouth-retraction": .55, "mouth-parling": .35},
    "presse": {"mouth-compression": .8},
    "brauen": {"eyebrows-left-up": .7, "eyebrows-right-up": .7},
    "zorn": {"eyebrows-left-down": .75, "eyebrows-right-down": .75},
}


class Grundform:
    def __init__(self, obj):
        punkte, uv, gruppe, self.flaechen, self.gruppen = [], [], None, [], {}
        self.gebiss = {"helper-upper-teeth": [], "helper-lower-teeth": [], "helper-tongue": []}
        for zeile in Path(obj).read_text(encoding="utf-8").splitlines():
            teile = zeile.split()
            if not teile:
                continue
            if teile[0] == "v":
                punkte.append([float(w) for w in teile[1:4]])
            elif teile[0] == "vt":
                uv.append([float(w) for w in teile[1:3]])
            elif teile[0] == "g":
                gruppe = teile[1]
            elif teile[0] == "f":
                ecken = [tuple(int(i) - 1 for i in e.split("/")[:2]) for e in teile[1:]]
                self.gruppen.setdefault(gruppe, set()).update(e[0] for e in ecken)
                if gruppe == "body":
                    self.flaechen.append(ecken)
                elif gruppe in self.gebiss:
                    self.gebiss[gruppe].append([e[0] for e in ecken])
        self.punkte, self.uv = np.array(punkte), np.array(uv)

    def ausschnitt(self):
        """Flächen des Kopfes samt Hals als Liste von (Punkt, UV)."""
        p = self.punkte
        weit = np.hypot(p[:, 0], p[:, 2] - .1)
        return [f for f in self.flaechen if all(p[e[0]][1] > UNTEN and (p[e[0]][1] > 6.1 or weit[e[0]] < HALSWEITE) for e in f)]


class Targets:
    def __init__(self, ordner, anzahl):
        self.ordner, self.anzahl, self.speicher = Path(ordner), anzahl, {}
        self.pfade = {p.stem: p for p in self.ordner.rglob("*.target") if "/units/" not in str(p) or "/caucasian/" in str(p)}

    def __call__(self, name):
        if name not in self.speicher:
            d = np.zeros((self.anzahl, 3))
            for zeile in self.pfade[name].read_text().splitlines():
                w = zeile.split()
                if len(w) == 4 and w[0] != "#":
                    d[int(w[0])] = [float(x) for x in w[1:]]
            self.speicher[name] = d
        return self.speicher[name]


def augen(grund, p):
    """Mitte und Halbmesser beider Augäpfel nach den Hilfspunkten des Grundmodells, links zuerst (+x)."""
    aus = []
    for seite in "lr":
        q = p[sorted(grund.gruppen[f"helper-{seite}-eye"])]
        aus.append((q.min(0) + q.max(0)) / 2)
    r = np.ptp(p[sorted(grund.gruppen["helper-l-eye"])][:, 1]) / 2
    return np.array(aus), r


def mimik(grund, targets):
    """Verschiebungen je Ausdruck in Metern für alle Punkte. Die Zunge folgt dem Unterkiefer."""
    aus = {}
    for name, mischung in MIMIK.items():
        aus[name] = sum(w * targets(t) for t, w in mischung.items()) * MASS
    zunge, zaehne = sorted(grund.gruppen["helper-tongue"]), sorted(grund.gruppen["helper-lower-teeth"])
    aus["auf"] = aus["auf"].copy()
    vorn = np.clip((grund.punkte[zunge][:, 2] - .6) / .8, .15, 1)[:, None]
    aus["auf"][zunge] = aus["auf"][zaehne].mean(0) * vorn * [1, .85, .6]
    return aus


ZUG = 1.5


def forme(grund, targets, name):
    """Punkte des ganzen Grundmodells für eine Figur, in Metern: Ursprung zwischen den Augen, Augenabstand wie im Spiel."""
    geschlecht, alter, eigen = KOEPFE[name]
    if alter == "child":
        d = targets(f"caucasian-{geschlecht}-child").copy()
    else:
        d = targets(f"caucasian-{geschlecht}-young") * (1 - alter) + targets(f"caucasian-{geschlecht}-old") * alter
    # Die Züge sind überzeichnet: Aus drei Metern Abstand gehen feine Unterschiede unter.
    for target, wert in eigen.items():
        d = d + wert * (1 if alter == "child" else ZUG) * targets(target)
    p = grund.punkte + d
    a0, _ = augen(grund, grund.punkte)
    a, _ = augen(grund, p)
    k = 1.
    if alter == "child":
        k = np.ptp(a0[:, 0]) / np.ptp(a[:, 0])
        p = p * k
        a = a * k
    # Die Augen bleiben am Ort, den Hüte, Hauben und Kamera erwarten.
    p = p + (a0.mean(0) - a.mean(0))
    # Der Schädel oberhalb der Stirn bleibt nahe an der gemeinsamen Form, sonst stoßen Haare durch die Hüte.
    if alter != "child":
        mittel = grund.punkte + sum(targets(f"caucasian-{g}-{a}") for g in ("female", "male") for a in ("young", "old")) / 4
        mittel = mittel + (a0.mean(0) - augen(grund, mittel)[0].mean(0))
        t = np.clip((p[:, 1] - a0[0, 1] - .35) / .5, 0, 1)
        w = (.8 * t * t * (3 - 2 * t))[:, None]
        p = p * (1 - w) + mittel * w
    return (p - MITTE) * MASS, k
