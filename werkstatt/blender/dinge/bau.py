"""Bausteine der Dorfdinge: Bretter, Rundhölzer, Drehteile, Knollen und Flächen mit Lage in der gemeinsamen Kartentafel."""

import math

import numpy as np

from atlas import feld

PI, TAU = math.pi, 2 * math.pi


def vek(*a):
    return np.array(a, float)


def eins(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-9)


def drehung(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    x = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return z @ y @ x


class Bau:
    """Sammelt ein Ding. fein=False baut dieselbe Form mit weniger Dreiecken für die sparsame Fassung.

    Der Zufall je Teil hängt nur vom Startwert ab: Beide Fassungen ziehen gleich viele Zahlen.
    """

    def __init__(self, start, fein=True):
        self.rng, self.fein = np.random.default_rng(start), fein
        self.ort, self.norm, self.uv, self.ton, self.dreieck = [], [], [], [], []
        self.anzahl, self.lage = 0, [(np.eye(3), np.zeros(3), 1.)]

    # --- Lage -----------------------------------------------------------------
    def bei(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, mal=1.):
        """with b.bei(…): verschiebt und dreht alles, was darin entsteht."""
        return _Lage(self, drehung(rx, ry, rz), vek(x, y, z), mal)

    def zufall(self, a, b):
        return a + (b - a) * self.rng.random()

    def netz(self, ort, norm, uv, dreiecke, ton):
        d, o, m = self.lage[-1]
        ort, norm = np.asarray(ort, float).reshape(-1, 3), np.asarray(norm, float).reshape(-1, 3)
        ton = np.broadcast_to(np.asarray(ton, float), (len(ort), 3))
        norm = norm / np.maximum(np.linalg.norm(norm, axis=1, keepdims=True), 1e-9)
        self.ort.append(ort @ d.T * m + o)
        self.norm.append(norm @ d.T)
        self.uv.append(np.asarray(uv, float).reshape(-1, 2))
        self.ton.append(ton)
        self.dreieck.append(np.asarray(dreiecke, int).reshape(-1, 3) + self.anzahl)
        self.anzahl += len(ort)

    def _ton(self, ton, streu):
        ton = np.broadcast_to(np.asarray(ton, float), (3,))
        k = 1 + (self.rng.random() * 2 - 1) * streu
        warm = (self.rng.random() * 2 - 1) * streu * .25
        return ton * k * np.array([1 + warm, 1, 1 - warm])

    # --- Holz und Metall --------------------------------------------------------
    def brett(self, a, b, breite, dicke, hoch=(0, 0, 1), tafel="altholz", ton=1., fase=.006, krumm=0., teile=1,
              streu=.16, ende="hirn", spitz=1.):
        """Kantholz von a nach b. hoch ist die Richtung der Dicke. krumm biegt die Mitte in Metern durch."""
        a, b, hoch = vek(*a), vek(*b), vek(*hoch)
        laenge, achse = np.linalg.norm(b - a), eins(b - a)
        if abs(achse @ eins(hoch)) > .95:
            hoch = vek(1, 0, 0) if abs(achse[0]) < .8 else vek(0, 1, 0)
        seite = eins(np.cross(hoch, achse))
        hoch = np.cross(achse, seite)
        ton, u0, v0, wackel = self._ton(ton, streu), self.rng.random(), self.rng.random(), self.rng.random(4) * 2 - 1
        w, d = breite / 2, dicke / 2
        f = min(fase, w * .6, d * .6)
        if self.fein and f > 0:
            ecken = [(w, -d + f), (w, d - f), (w - f, d), (-w + f, d), (-w, d - f), (-w, -d + f), (-w + f, -d), (w - f, -d)]
            normalen = [(1, 0), (1, 0), (0, 1), (0, 1), (-1, 0), (-1, 0), (0, -1), (0, -1)]
            ring = [(p, n) for p, n in zip(ecken, normalen)]
            ring.append(ring[0])
        else:
            q = [(w, -d), (w, d), (-w, d), (-w, -d)]
            n = [(1, 0), (0, 1), (-1, 0), (0, -1)]
            ring = [r for i in range(4) for r in ((q[i], n[i]), (q[(i + 1) % 4], n[i]))]
        teile = max(teile, 5 if krumm and self.fein else 2 if krumm else 1)
        l, u, r, o = feld(tafel)
        weg = [0.]
        for (p, _), (q, _) in zip(ring, ring[1:]):
            weg.append(weg[-1] + math.dist(p, q))
        # Feld altholz und eiche: 0,5 m breit, 1 m lang. Längere Hölzer strecken die Maserung.
        dichte = min(1.6, 1 / laenge)
        spanne_u = min(1., weg[-1] / .5 * dichte)
        spanne_v = min(1., laenge * dichte)
        u0, v0 = u0 * (1 - spanne_u), v0 * (1 - spanne_v)
        ort, norm, uv = [], [], []
        for i in range(teile + 1):
            t = i / teile
            bogen = 4 * t * (1 - t) * krumm
            mitte = a + (b - a) * t + hoch * bogen * wackel[0] + seite * bogen * wackel[1]
            k = 1 + (spitz - 1) * t
            for (p, n), s in zip(ring, weg):
                ort.append(mitte + seite * p[0] * k + hoch * p[1] * k)
                norm.append(seite * n[0] + hoch * n[1])
                uv.append((l + (r - l) * (u0 + s / weg[-1] * spanne_u), u + (o - u) * (v0 + t * spanne_v)))
        n, dreiecke = len(ring), []
        schritt = range(n - 1) if self.fein and f > 0 else range(0, n - 1, 2)
        for i in range(teile):
            for j in schritt:
                p, q = i * n + j, (i + 1) * n + j
                dreiecke += [(p, p + 1, q + 1), (p, q + 1, q)]
        self.netz(ort, norm, uv, dreiecke, ton)
        # Stirnseiten zeigen Hirnholz
        rand = [p for p, _ in (ring[:-1] if self.fein and f > 0 else ring[::2])]
        l, u, r, o = feld(ende)
        gross = max(w, d) * 2.1
        for t, richtung in ((0, -1), (1, 1)):
            mitte, k = (a, 1) if t == 0 else (b, spitz)
            ort = [mitte + seite * p[0] * k + hoch * p[1] * k for p in rand]
            uv = [(l + (r - l) * (.5 + p[0] / gross), u + (o - u) * (.5 + p[1] / gross)) for p in rand]
            m = len(rand)
            faecher = [(0, i, i + 1) if richtung > 0 else (0, i + 1, i) for i in range(1, m - 1)]
            self.netz(ort, [achse * richtung] * m, uv, faecher, ton)

    def rohr(self, punkte, radien, n=8, tafel="altholz", ton=1., streu=.12, kappe="hirn", unrund=0., wdh_v=None, wdh_u=1):
        """Rundes Teil entlang einer Linie. radien ist eine Zahl oder eine je Punkt. kappe None lässt die Enden offen."""
        p = np.array(punkte, float)
        radien = np.broadcast_to(np.asarray(radien, float), (len(p),))
        phase = self.rng.random(3)
        ton = self._ton(ton, streu)
        if not self.fein:
            n = max(4, round(n * .6))
            if len(p) > 4:
                halt = sorted({0, len(p) - 1, *range(0, len(p), 2)})
                p, radien = p[halt], radien[halt]
        rand = np.gradient(p, axis=0) if len(p) > 2 else np.repeat([p[-1] - p[0]], 2, 0)
        hoch = vek(0, 0, 1) if abs(eins(rand[0])[2]) < .9 else vek(1, 0, 0)
        l, u, r, o = feld(tafel)
        weg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        ort, norm, uv = [], [], []
        spanne = min(1., weg[-1] * min(1.6, 1 / max(weg[-1], .01))) if wdh_v is None else 1.
        rahmen = []
        for i in range(len(p)):
            achse = eins(rand[i])
            seite = eins(np.cross(hoch, achse))
            hoch = np.cross(achse, seite)
            rahmen.append((achse, seite, hoch))
            for j in range(n + 1):
                w = TAU * j / n
                k = 1 + unrund * (math.sin(2 * w + phase[0] * 6) * .6 + math.sin(3 * w + phase[1] * 6 + i * .8) * .4)
                ri = seite * math.cos(w) + hoch * math.sin(w)
                ort.append(p[i] + ri * radien[i] * k)
                norm.append(ri)
                uv.append((l + (r - l) * (abs((j / n * wdh_u) % 2 - 1) if wdh_u > 1 else j / n * .98), u + (o - u) * weg[i] / max(weg[-1], 1e-6) * spanne))
        dreiecke = []
        for i in range(len(p) - 1):
            for j in range(n):
                a, b = i * (n + 1) + j, (i + 1) * (n + 1) + j
                dreiecke += [(a, a + 1, b + 1), (a, b + 1, b)]
        self.netz(ort, norm, uv, dreiecke, ton)
        if kappe:
            l, u, r, o = feld(kappe)
            for i, s in ((0, -1), (len(p) - 1, 1)):
                if radien[i] < .004:
                    continue
                achse = rahmen[i][0]
                rand_ort = ort[i * (n + 1):i * (n + 1) + n]
                kuv = [(l + (r - l) * (.5 + .48 * math.cos(TAU * j / n)), u + (o - u) * (.5 + .48 * math.sin(TAU * j / n))) for j in range(n)]
                f = [(0, j, j + 1) if s > 0 else (0, j + 1, j) for j in range(1, n - 1)]
                self.netz(rand_ort, [achse * s] * n, kuv, f, ton)

    # --- Drehteile ----------------------------------------------------------------
    def dreh(self, profil, n=16, tafel="ton", ton=1., wdh=1, streu=.08, beule=0., oval=1., bogen=TAU, scharf=.75, hoch_v=1.):
        """Dreht ein Profil [(Radius, Höhe), …] um z. Von unten außen nach oben: Die Fläche zeigt nach außen.

        wdh ist die Zahl der Wiederholungen des Felds rundum. Knicke über scharf (Bogenmaß) bleiben hart.
        """
        phase, ton = self.rng.random(4) * TAU, self._ton(ton, streu)
        if not self.fein:
            n = max(6, round(n * .6))
            if wdh > 1:
                wdh = max(1, round(wdh * .75))
        n = max(n, wdh * 2)
        n -= n % wdh
        p = np.array(profil, float)
        teil = np.diff(p, axis=0)
        laenge = np.hypot(teil[:, 0], teil[:, 1])
        norm2 = np.stack([teil[:, 1], -teil[:, 0]], 1) / np.maximum(laenge, 1e-9)[:, None]
        zeilen, weg, breit = [], 0, max(p[:, 0].max(), 1e-6)
        gesamt = laenge.sum()
        for i in range(len(p)):
            v = weg / gesamt * hoch_v
            vor, nach = norm2[max(i - 1, 0)], norm2[min(i, len(norm2) - 1)]
            if 0 < i < len(p) - 1 and math.acos(max(-1, min(1, vor @ nach))) > scharf:
                zeilen += [(p[i], vor, v, False), (p[i], nach, v, True)]
            else:
                zeilen.append((p[i], eins(vor + nach), v, i > 0))
            if i < len(laenge):
                weg += laenge[i]
        l, u, r, o = feld(tafel)
        je = n // wdh
        spalten = [(k * je + j, j / je) for k in range(wdh) for j in range(je + 1)]
        ort, norm, uv = [], [], []
        for (rad, z), nn, v, _ in zeilen:
            for j, uu in spalten:
                w = bogen * j / n
                k = 1 + beule * (.5 * math.sin(2 * w + phase[0]) + .3 * math.sin(3 * w + phase[1] + z * 5) + .3 * math.sin(5 * w + phase[2] - z * 9))
                c, s = math.cos(w), math.sin(w)
                ort.append((rad * k * c, rad * k * s * oval, z + beule * .15 * math.sin(w + phase[3]) * (z > 0) * rad / breit))
                norm.append((nn[0] * c, nn[0] * s, nn[1]))
                uv.append((l + (r - l) * uu, u + (o - u) * v))
        m, dreiecke = len(spalten), []
        for i in range(len(zeilen) - 1):
            if zeilen[i][0][0] == zeilen[i + 1][0][0] and zeilen[i][0][1] == zeilen[i + 1][0][1]:
                continue
            for q in range(m - 1):
                if spalten[q][0] == spalten[q + 1][0]:
                    continue
                a, b = i * m + q, (i + 1) * m + q
                if zeilen[i][0][0] > 1e-6:
                    dreiecke.append((a, a + 1, b + 1) if zeilen[i + 1][0][0] > 1e-6 else (a, a + 1, b))
                if zeilen[i + 1][0][0] > 1e-6:
                    dreiecke.append((a, b + 1, b))
        self.netz(ort, norm, uv, dreiecke, ton)

    def reif(self, r, z, breite, dicke=.004, tafel="eisen", ton=1., n=20, r2=None):
        """Band um ein Fass: außen, oben und unten sichtbar."""
        r2 = r if r2 is None else r2
        self.dreh([(r - .002, z), (r + dicke, z), (r2 + dicke, z + breite), (r2 - .002, z + breite)], n, tafel, ton, wdh=2)

    # --- Freie Formen ---------------------------------------------------------------
    def flaeche(self, form, nu, nv, tafel, ton=1., streu=.1, zu=False, wdh=(1, 1), ton_je=None):
        """Rasterfläche aus form(u, v) mit u, v von 0 bis 1. zu schließt u zu einem Ring. Normalen aus der Form."""
        if not self.fein:
            nu, nv = max(4 if zu else 2, round(nu * .6)), max(2, round(nv * .6))
        ton = self._ton(ton, streu)
        nu, nv = max(nu, 2 * wdh[0]), max(nv, 2 * wdh[1])
        nu, nv = nu - nu % wdh[0], nv - nv % wdh[1]
        roh = np.array([[form(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)], float)
        flach = np.zeros_like(roh)
        a = np.cross(roh[:-1, 1:] - roh[:-1, :-1], roh[1:, :-1] - roh[:-1, :-1])
        b = np.cross(roh[1:, 1:] - roh[1:, :-1], roh[1:, 1:] - roh[:-1, 1:])
        for y, x, k in ((0, 0, a), (0, 1, a), (1, 0, a), (0, 1, b), (1, 1, b), (1, 0, b)):
            flach[y:nv + y, x:nu + x] += k
        if zu:
            flach[:, 0] = flach[:, -1] = flach[:, 0] + flach[:, -1]
        for j in (0, nv):
            if np.ptp(roh[j], axis=0).max() < 1e-6:
                flach[j] = flach[j].sum(0)
        l, u, r, o = feld(tafel)
        ort, norm, uv, farbe, dreiecke, n0 = [], [], [], [], [], 0
        ju, jv = nu // wdh[0], nv // wdh[1]
        for ku in range(wdh[0]):
            for kv in range(wdh[1]):
                for j in range(jv + 1):
                    for i in range(ju + 1):
                        x, y = ku * ju + i, kv * jv + j
                        ort.append(roh[y, x])
                        norm.append(flach[y, x])
                        uv.append((l + (r - l) * i / ju, u + (o - u) * j / jv))
                        farbe.append(ton * (ton_je(x / nu, y / nv) if ton_je else 1))
                for j in range(jv):
                    for i in range(ju):
                        p = n0 + j * (ju + 1) + i
                        q = p + ju + 1
                        dreiecke += [(p, p + 1, q + 1), (p, q + 1, q)]
                n0 = len(ort)
        ort = np.array(ort)
        dreiecke = [d for d in dreiecke if min(np.abs(ort[d[0]] - ort[d[1]]).max(), np.abs(ort[d[1]] - ort[d[2]]).max(), np.abs(ort[d[2]] - ort[d[0]]).max()) > 1e-7]
        self.netz(ort, norm, uv, dreiecke, np.array(farbe))

    def knolle(self, r, n=(10, 7), tafel="apfel", ton=1., form=None, streu=.12, wdh=(1, 1)):
        """Kugelige Form. r ist (x, y, z), form(w, h) verändert den Halbmesser (w Winkel, h von -1 bis 1)."""
        r = np.broadcast_to(np.asarray(r, float), (3,))

        def f(u, v):
            w, h = TAU * u, -math.cos(PI * v)
            pol = form(0, h) if form else 1  # an den Polen ist die Form rund, sonst entstehen dort Zipfel
            k = pol + (form(w, h) - pol) * math.sin(PI * v) if form else 1
            q = math.sin(PI * v) * k
            return r[0] * q * math.cos(w), r[1] * q * math.sin(w), r[2] * h * k
        self.flaeche(f, n[0], n[1], tafel, ton, streu, zu=True, wdh=wdh)

    def halm(self, a, richtung, laenge, breite=.006, tafel="stroh", ton=1., fall=.3):
        """Ein Strohhalm oder dünner Zweig aus zwei Flächen, der sich unter seinem Gewicht neigt."""
        a, d = vek(*a), eins(richtung)
        q = eins(np.cross(d, vek(0, 0, 1) if abs(d[2]) < .9 else vek(1, 0, 0))) * breite / 2
        dreh, l, u, r, o, ton = self.zufall(0, PI), *feld(tafel), self._ton(ton, .25)
        q = q * math.cos(dreh) + np.cross(d, q) * math.sin(dreh)
        s = self.rng.random() * .9
        m, e = a + d * laenge * .55, a + d * laenge - vek(0, 0, fall * laenge * .5)
        ort, uv = [], []
        for t, p in ((0, a), (.5, m), (1, e)):
            for k in (-1, 1):
                ort.append(p + q * k * (1 - t * .4))
                uv.append((l + (r - l) * (s + .03 + .03 * k), u + (o - u) * t))
        n = eins(np.cross(q, d) + vek(0, 0, .8))
        self.netz(ort, [n] * 6, uv, [(0, 1, 3), (0, 3, 2), (2, 3, 5), (2, 5, 4)], ton)

    def fertig(self):
        return (np.concatenate(self.ort), np.concatenate(self.norm), np.concatenate(self.uv),
                np.concatenate(self.ton), np.concatenate(self.dreieck))


class _Lage:
    def __init__(self, bau, d, o, m):
        self.bau, self.neu = bau, (d, o, m)

    def __enter__(self):
        d, o, m = self.bau.lage[-1]
        d2, o2, m2 = self.neu
        self.bau.lage.append((d @ d2, d @ o2 * m + o, m * m2))
        return self.bau

    def __exit__(self, *_):
        self.bau.lage.pop()
