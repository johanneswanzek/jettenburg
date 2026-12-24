"""Leib unter der Kleidung: MakeHuman-Grundmodell hm08, aufgestellt auf den 24 Gelenken, die das Spiel bewegt."""

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "figuren"))
from form import Grundform, Targets  # noqa: E402

NAMEN = ["Hips", "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase",
         "Spine02", "Spine01", "Spine", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "neck", "Head", "head_end",
         "headfront", "RightShoulder", "RightArm", "RightForeArm", "RightHand"]
ELTERN = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 0, 9, 10, 11, 12, 13, 14, 11, 16, 17, 17, 11, 20, 21, 22]
# Gelenk im Spiel: Knochenkopf im MakeHuman-Skelett.
QUELLE = {"UpLeg": "upperleg01", "Leg": "lowerleg01", "Foot": "foot", "ToeBase": "toe1-1", "Shoulder": "clavicle",
          "Arm": "upperarm01", "ForeArm": "lowerarm01", "Hand": "wrist"}
# Ruhelage der Arme wie bei den vorhandenen Bewegungsspuren: Richtung von Oberarm und Unterarm der linken Seite.
OBERARM, UNTERARM = np.array([.121, -.207, .006]), np.array([.162, -.174, .061])
WUCHS = {"mann": 1.70, "frau": 1.61}


def ziel(knochen):
    """Gelenk, dem das Gewicht eines MakeHuman-Knochens zufällt."""
    stamm, _, seite = knochen.partition(".")
    s = {"L": "Left", "R": "Right"}.get(seite, "")
    for anfang, name in (("upperleg", "UpLeg"), ("lowerleg", "Leg"), ("foot", "Foot"), ("toe", "ToeBase"), ("clavicle", "Shoulder"),
                         ("shoulder01", "Shoulder"), ("upperarm", "Arm"), ("lowerarm", "ForeArm"), ("wrist", "Hand"),
                         ("metacarpal", "Hand"), ("finger", "Hand")):
        if stamm.startswith(anfang):
            return s + name
    fest = {"root": "Hips", "pelvis": "Hips", "spine05": "Hips", "spine04": "Spine02", "spine03": "Spine01", "spine02": "Spine",
            "spine01": "Spine", "breast": "Spine", "neck01": "neck", "neck02": "neck", "neck03": "neck"}
    return fest.get(stamm, "Head")


def drehung(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


class Leib:
    """`p` Punkte in Metern (Sohle auf 0, Blick nach +z), `g` Gewichte je Gelenk, `gelenke` Ruhelage."""

    def __init__(self, daten, art, masse=()):
        daten = Path(daten)
        self.grund = Grundform(daten / "3dobjs/base.obj")
        n = len(self.grund.punkte)
        self._vierecke, gruppe = {}, None
        for zeile in (daten / "3dobjs/base.obj").read_text(encoding="utf-8").splitlines():
            if zeile.startswith("g "):
                gruppe = zeile.split()[1]
            elif zeile.startswith("f "):
                self._vierecke.setdefault(gruppe, []).append([int(e.split("/")[0]) - 1 for e in zeile.split()[1:]])
        targets = Targets(daten / "targets", n)
        wort = "male" if art == "mann" else "female"
        d = targets(f"caucasian-{wort}-young") + targets(f"universal-{wort}-young-averagemuscle-averageweight")
        for name, wert in masse:
            d = d + wert * targets(name)
        p = self.grund.punkte + d
        gerippe = json.loads((daten / "rigs/default.mhskel").read_text())
        gewichte = json.loads((daten / "rigs/default_weights.mhw").read_text())["weights"]
        leib = sorted(self.grund.gruppen["body"])
        kopf = lambda b: p[gerippe["joints"][gerippe["bones"][b]["head"]]].mean(0)
        k = WUCHS[art] / np.ptp(p[leib][:, 1])
        fuss = p[leib][:, 1].min()
        x0 = np.array([0, fuss, kopf("upperleg01.L")[2] - .2])
        g = np.zeros((n, 24))
        for b, liste in gewichte.items():
            j = NAMEN.index(ziel(b))
            for v, w in liste:
                g[int(v), j] += w
        g /= np.maximum(g.sum(1, keepdims=True), 1e-9)
        ort = np.zeros((24, 3))
        for j, name in enumerate(NAMEN):
            seite = "L" if name.startswith("Left") else "R" if name.startswith("Right") else ""
            rest = name.replace("Left", "").replace("Right", "")
            if seite:
                ort[j] = kopf(f"{QUELLE[rest]}.{seite}")
            else:
                ort[j] = kopf({"Hips": "root", "Spine02": "spine04", "Spine01": "spine03", "Spine": "spine02", "neck": "neck01",
                               "Head": "head", "head_end": "head", "headfront": "head"}[name])
        p, ort = (p - x0) * k, (ort - x0) * k
        ort[18] += [0, .22, .02]
        ort[19] += [0, 0, .1]
        self.p, self.g, self.gelenke = p, g, ort
        for seite, s in (("Left", 1), ("Right", -1)):
            spiegel = np.array([s, 1, 1])
            self._beuge(seite + "Arm", seite + "ForeArm", OBERARM * spiegel)
            self._beuge(seite + "ForeArm", seite + "Hand", UNTERARM * spiegel)

    def _beuge(self, von, nach, richtung):
        a, b = NAMEN.index(von), NAMEN.index(nach)
        r = drehung(self.gelenke[b] - self.gelenke[a], richtung)
        unter = [j for j in range(24) if self._haengt(j, a)]
        w = self.g[:, unter].sum(1, keepdims=True)
        mitte = self.gelenke[a].copy()
        gedreht = (self.p - mitte) @ r.T + mitte
        self.p = self.p * (1 - w) + gedreht * w
        for j in unter:
            self.gelenke[j] = r @ (self.gelenke[j] - mitte) + mitte

    @staticmethod
    def _haengt(j, a):
        while j >= 0:
            if j == a:
                return True
            j = ELTERN[j]
        return False

    def flaechen(self, *gruppen):
        """Vierecke der genannten Gruppen des Grundmodells."""
        return [f for g in gruppen for f in self._vierecke.get(g, [])]
