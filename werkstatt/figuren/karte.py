"""Rechnen auf der Texturfläche: Dreiecke auf Texel verteilen, Ränder füllen, Rauschen im Raum."""

import numpy as np
from scipy import ndimage


def rastere(uv, dreiecke, groesse):
    """Je Texel das Dreieck und die Anteile seiner Ecken. `uv` je Ecke in 0 bis 1, Zeile 0 liegt oben."""
    nr = np.full((groesse, groesse), -1, np.int32)
    anteil = np.zeros((groesse, groesse, 3), np.float32)
    p = np.column_stack((uv[:, 0] * groesse - .5, (1 - uv[:, 1]) * groesse - .5))
    for k, (a, b, c) in enumerate(p[dreiecke]):
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int), groesse - 1)
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0:
            continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
        w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
        u = 1 - v - w
        drin = (u >= -1e-4) & (v >= -1e-4) & (w >= -1e-4)
        nr[y[drin], x[drin]] = k
        anteil[y[drin], x[drin]] = np.column_stack((u[drin], v[drin], w[drin]))
    return nr, anteil


class Flaeche:
    """Raster einmal je UV-Lage, danach beliebige Werte je Ecke auf die Fläche legen."""

    def __init__(self, uv, dreiecke, groesse):
        self.n, self.dreiecke = groesse, dreiecke
        self.nr, self.anteil = rastere(uv, dreiecke, groesse)
        self.belegt = self.nr >= 0
        # Nächster belegter Texel für alles daneben, damit an Nähten nichts durchscheint.
        self.naechster = ndimage.distance_transform_edt(~self.belegt, return_distances=False, return_indices=True)

    def lege(self, wert):
        wert = np.asarray(wert, np.float32)
        ecken = wert[self.dreiecke[np.maximum(self.nr, 0)]]
        return self.fuelle(np.einsum("yxk...,yxk->yx...", ecken, self.anteil))

    def fuelle(self, bild):
        return bild[self.naechster[0], self.naechster[1]]


def _wuerfel(i, saat):
    i = i.astype(np.int64)
    h = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647 + saat * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF).astype(np.float32) / 0xFFFFFF


def rauschen(p, saat=0):
    """Weiches Gitterrauschen im Raum, -1 bis 1. `p` ist schon auf die gewünschte Körnung skaliert."""
    i = np.floor(p)
    f = (p - i).astype(np.float32)
    f = f * f * f * (f * (f * 6 - 15) + 10)
    aus = 0
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2 & 1])
        g = np.prod(np.where(o, f, 1 - f), axis=-1)
        aus = aus + g * _wuerfel(i + o, saat)
    return aus * 2 - 1


def wolken(p, lagen=4, saat=0):
    summe, kraft, gesamt = 0, 1., 0
    for k in range(lagen):
        summe = summe + kraft * rauschen(p * 2 ** k + k * 7.3, saat + k)
        gesamt += kraft
        kraft *= .5
    return summe / gesamt


def stufe(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def glocke(d, weite):
    return np.exp(-(d / weite) ** 2)
