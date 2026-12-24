"""Fingergelenke der Hand von hm08: Haltungen für Nahaufnahmen (haende.py) und für die Passanten (werkstatt/gewand)."""

import json

import numpy as np

FINGER = 5
# Je Haltung und Finger (Daumen zuerst): Beugung der drei Gelenke in Grad, dazu die Drehung zum Mittelfinger hin.
# Beim Daumen: Kippen vor die Handfläche, Beugen der beiden vorderen Gelenke, Anlegen an den Zeigefinger.
HALTUNGEN = {
    "offen": [(6, 0, 0, 8), (0, 2, 0, 2), (0, 3, 0, 0), (0, 4, 0, 2), (1, 5, 0, 4)],
    "locker": [(14, 6, 10, 16), (6, 14, 6, 4), (10, 18, 8, 1), (14, 21, 9, 4), (18, 23, 10, 9)],
    "halb": [(34, 20, 24, 16), (38, 46, 24, 4), (42, 50, 27, 1), (45, 52, 28, 5), (47, 52, 28, 10)],
    "griff": [(45, 28, 30, 12), (62, 74, 38, 3), (66, 78, 40, 0), (68, 78, 40, 4), (70, 76, 38, 9)],
    "faust": [(56, 34, 38, 10), (76, 92, 50, 3), (79, 95, 52, 0), (80, 95, 52, 4), (80, 92, 50, 9)],
}


def drehmatrix(achse, grad):
    x, y, z = achse / np.linalg.norm(achse)
    k, w = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]), np.radians(grad)
    return np.eye(3) + np.sin(w) * k + (1 - np.cos(w)) * k @ k


class Hand:
    """Eine Hand am Punktnetz `p` (alle Punkte von hm08). `s`: 1 links, -1 rechts."""

    def __init__(self, daten, p, s=1):
        rig = json.loads((daten / "rigs/default.mhskel").read_text())
        gewichte = json.loads((daten / "rigs/default_weights.mhw").read_text())["weights"]
        seite = ".L" if s > 0 else ".R"
        ort = lambda b, ende="head": p[rig["joints"][rig["bones"][b + seite][ende]]].mean(0)
        self.wurzel = ort("wrist")
        self.gelenk = np.array([[ort(f"finger{f + 1}-{k + 1}") for k in range(3)] + [ort(f"finger{f + 1}-3", "tail")] for f in range(FINGER)])
        self.g = np.zeros((len(p), FINGER, 3))
        for f in range(FINGER):
            for k in range(3):
                for v, w in gewichte[f"finger{f + 1}-{k + 1}{seite}"]:
                    self.g[int(v), f, k] = w
        summe = np.zeros(len(p))
        for b, liste in gewichte.items():
            for v, w in liste:
                summe[int(v)] += w
        self.g /= np.maximum(summe, 1e-9)[:, None, None]
        # Achsen: entlang der Hand, zum Daumen hin, aus der Handfläche heraus.
        self.lang = self.gelenk[1:, 0].mean(0) - self.wurzel
        self.lang /= np.linalg.norm(self.lang)
        d = self.gelenk[1, 0] - self.gelenk[4, 0]
        self.daumen = d - (d @ self.lang) * self.lang
        self.daumen /= np.linalg.norm(self.daumen)
        self.innen = np.cross(self.lang, self.daumen) * s
        self.p = p

    def achsen(self, f):
        """Beugeachse und Richtung eines Fingers in der Ruhelage."""
        g = self.gelenk[f]
        r = g[3] - g[0]
        r /= np.linalg.norm(r)
        zu = self.innen if f else self.innen * .45 - self.daumen
        a = np.cross(r, zu)
        return a / np.linalg.norm(a), r

    def beuge(self, haltung):
        """Punkte in der Haltung (Name oder Liste wie in HALTUNGEN)."""
        aus = self.p.copy()
        for f, werte in enumerate(HALTUNGEN[haltung] if isinstance(haltung, str) else haltung):
            achse, richtung = self.achsen(f)
            m, ort = np.eye(3), self.gelenk[f][0].copy()
            for k in range(3):
                if f == 0:
                    if k == 0:
                        # Das Grundgelenk legt den Daumen an und kippt ihn vor die Handfläche.
                        r = drehmatrix(np.cross(richtung, -self.daumen), werte[3]) @ drehmatrix(np.cross(self.daumen, self.innen), werte[0])
                    else:
                        r = drehmatrix(achse, werte[k])
                else:
                    r = drehmatrix(achse, werte[k])
                    if k == 0:
                        mitte = self.gelenk[2]
                        ziel = mitte[3] - mitte[0]
                        quer = np.cross(richtung, ziel)
                        if np.linalg.norm(quer) > 1e-6:
                            r = r @ drehmatrix(quer, werte[3])
                m = m @ r
                g = self.gelenk[f][k]
                w = self.g[:, f, k][:, None]
                aus += w * ((self.p - g) @ m.T + ort - self.p)
                if k < 2:
                    ort = ort + m @ (self.gelenk[f][k + 1] - g)
        return aus

    def lege(self, q, laenge=None):
        """Aus dem Raum in die Handachsen des Spiels: Finger nach -y, Handfläche nach -x, Daumen nach +z."""
        k = 1 if laenge is None else laenge / ((self.gelenk[2][3] - self.wurzel) @ self.lang)
        return (q - self.wurzel) @ np.column_stack([-self.innen, -self.lang, self.daumen]) * k
