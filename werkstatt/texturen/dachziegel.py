"""Rechnet die Karten der handgestrichenen Biberschwänze: Farbe, Normalen und Verdeckung/Rauheit.

Aufruf: python werkstatt/texturen/dachziegel.py ZIELORDNER
Die Kachel misst 2,56 x 2,56 m: 14 Ziegel nebeneinander, 16 Reihen zu 16 cm. src/dach.js legt seine Stufen auf dieselben Reihen.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

N, MASS, REIHEN, SPALTEN = 2048, 2.56, 16, 14
wurf = np.random.default_rng(1520)


def rauschen(felder, hoch=None):
    """Weiches, nahtloses Rauschen von 0 bis 1 mit `felder` Zellen je Seite."""
    hoch = hoch or felder
    netz = wurf.random((hoch, felder), np.float32)
    x, y = np.arange(N) / N * felder, np.arange(N) / N * hoch
    i, j = x.astype(int), y.astype(int)
    fx, fy = x - i, y - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    i1, j1 = (i + 1) % felder, (j + 1) % hoch
    oben = netz[j][:, i] * (1 - fx) + netz[j][:, i1] * fx
    unten = netz[j1][:, i] * (1 - fx) + netz[j1][:, i1] * fx
    return (oben * (1 - fy[:, None]) + unten * fy[:, None]).astype(np.float32)


def wolken(felder, stufen=4):
    summe, gewicht = 0, 0
    for k in range(stufen):
        summe = summe + rauschen(felder * 2 ** k) * .55 ** k
        gewicht += .55 ** k
    return summe / gewicht


def weich(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unschaerfe(bild, radius):
    """Kastenfilter, zweimal, mit Übertrag am Rand."""
    for _ in range(2):
        for achse in (0, 1):
            breit = np.concatenate([np.take(bild, range(-radius, 0), achse), bild, np.take(bild, range(radius + 1), achse)], achse)
            lauf = np.cumsum(breit, achse, dtype=np.float64)
            n = bild.shape[achse]
            bild = ((np.take(lauf, range(2 * radius, 2 * radius + n), achse) - np.take(lauf, range(0, n), achse)) / (2 * radius)).astype(np.float32)
    return bild


def karten():
    ex, breite = MASS / REIHEN, MASS / SPALTEN
    x = (np.arange(N, dtype=np.float32) + .5) / N * MASS
    y = x[::-1]  # nach oben
    X, Y = np.meshgrid(x, y)
    X = X + (rauschen(48) - .5) * .004
    Y = Y + (rauschen(64) - .5) * .005

    versatz = wurf.normal(0, .0045, (REIHEN, SPALTEN)).astype(np.float32)
    kipp = wurf.normal(0, .016, (REIHEN, SPALTEN)).astype(np.float32)
    dicke = wurf.uniform(.011, .019, (REIHEN, SPALTEN)).astype(np.float32)
    ton = wurf.normal(0, 1, (REIHEN, SPALTEN, 3)).astype(np.float32)

    def ziegel(reihe):
        """Spalte, Lage im Ziegel und Unterkante für eine Reihe je Bildpunkt."""
        r = reihe % REIHEN
        q = X / breite + .5 * (reihe % 2)
        s = np.floor(q).astype(int) % SPALTEN
        quer = q - np.floor(q) - .5
        rund = .042 * np.clip(np.abs(quer) * 2, 0, 1) ** 2.6
        kante = reihe * ex + rund + versatz[r, s] + kipp[r, s] * quer * breite * 2
        return s, quer, kante

    reihe = np.floor(Y / ex).astype(int)
    s1, q1, k1 = ziegel(reihe)
    drunter = Y < k1
    s0, q0, k0 = ziegel(reihe - 1)
    s, quer, kante = np.where(drunter, s0, s1), np.where(drunter, q0, q1), np.where(drunter, k0, k1)
    r = np.where(drunter, reihe - 1, reihe) % REIHEN
    auf = Y - kante  # Abstand von der Unterkante

    fuge = 1 - weich(.0018, .0052, (.5 - np.abs(quer)) * breite)
    grob, fein, korn = wolken(6), wolken(40), wolken(160, 3)
    hoehe = dicke[r, s] * (1 - auf / (ex * 1.35)) * weich(-.001, .004, auf) - fuge * .009
    hoehe += (fein - .5) * .0035 + (korn - .5) * .0016 - .004 * np.abs(quer) ** 2
    # Fingerstriche vom Abstreichen des nassen Tons, längs des Ziegels.
    strich = rauschen(220, 10)
    hoehe += (strich - .5) * .0011

    h = hoehe.astype(np.float32)
    ao = np.clip(1 - 62 * np.clip(unschaerfe(h, 9) - h, 0, 1) - 24 * np.clip(unschaerfe(h, 28) - h, 0, 1), .18, 1)
    ao *= 1 - .55 * fuge
    ao = np.where(drunter, ao * (.55 + .45 * weich(0, .03, k1 - Y)), ao)

    zoll = MASS / N
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * zoll)
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * zoll)
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)

    hell, rot, brand = ton[r, s, 0], ton[r, s, 1], ton[r, s, 2]
    farbe = np.array([146, 94, 69], np.float32) * (1 + .13 * hell[..., None])
    farbe += np.stack([rot * 9, rot * -2, rot * -5], -1)
    dunkel = weich(1.0, 1.9, brand)[..., None]
    farbe = farbe * (1 - .42 * dunkel)
    farbe *= (.74 + .36 * fein + .22 * (korn - .5))[..., None]
    farbe *= (.86 + .28 * grob)[..., None]
    # Verwitterung: grauer Belag auf der Fläche, Ruß und Moos sammeln sich an Unterkante und Fuge.
    grau = weich(.42, .72, wolken(18))[..., None] * .5
    farbe = farbe * (1 - grau) + np.array([122, 108, 92], np.float32) * (.8 + .4 * korn[..., None]) * grau
    flechte = weich(.62, .84, wolken(150, 3))[..., None] * .45
    farbe = farbe * (1 - flechte) + np.array([164, 158, 128], np.float32) * flechte
    nass = np.clip(fuge * .7 + (1 - weich(.0, .022, auf)) * .55, 0, 1)
    moos = np.clip(nass * weich(.40, .62, wolken(10)) * 1.25, 0, .92)[..., None]
    farbe = farbe * (1 - .35 * nass[..., None]) * (1 - moos) + np.array([84, 86, 46], np.float32) * (.6 + .8 * korn[..., None]) * moos
    rauheit = np.clip(.80 + .16 * fein - .10 * dunkel[..., 0] + .08 * moos[..., 0], 0, 1)
    return np.clip(farbe, 30, 240), n, ao, rauheit


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    ziel = Path(sys.argv[1])
    ziel.mkdir(parents=True, exist_ok=True)
    farbe, n, ao, rauheit = karten()
    Image.fromarray(farbe.astype(np.uint8)).save(ziel / "ziegel.webp", quality=84, method=6)
    Image.fromarray(((n * .5 + .5) * 255).round().astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(ziel / "ziegel_n.webp", quality=84, method=6)
    arm = np.stack([ao, rauheit, np.zeros_like(ao)], -1)
    Image.fromarray((arm * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(ziel / "ziegel_arm.webp", quality=80, method=6)


if __name__ == "__main__":
    main()
