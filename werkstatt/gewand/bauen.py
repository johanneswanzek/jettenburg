"""Schneidert die Kleidung um 1520 und schreibt data/gewand.js. Aufruf: python werkstatt/gewand/bauen.py DATEN AUSGABE [--art frau]"""

import argparse
import base64
import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import schnitte  # noqa: E402
from leib import ELTERN, NAMEN, Leib  # noqa: E402
from form import augen  # noqa: E402
from naehen import aus_leib, normalen, punkte, wende_an  # noqa: E402

# Dreiecke je Teil, nah und fern. Auf dem Handy gilt nah ein Drittel.
FEIN = {"hemd": (5600, 700), "aermel": (3400, 600), "mieder": (1900, 350), "rock": (7600, 1100), "schuerze": (2600, 320), "guertel": (720, 140),
        "beine": (1900, 420), "schuhe": (1500, 260), "wams": (5600, 1000), "knoepfe": (450, 50), "kittel": (6800, 1100), "schaube": (6200, 1000),
        "haende": (2600, 260), "gugel": (6000, 420), "brusttuch": (5200, 420), "kopftuch": (6400, 460), "talar": (5600, 700)}
WEIT = {"rock", "schuerze"}
# Teile, die am Handy dicht aufeinanderliegen: zu grob stechen Strümpfe durch Schuhe und Ärmel reißen vom Bündchen.
DICHT = {"hemd", "aermel", "kittel", "wams"}


def handy(teil):
    fein, fern = FEIN[teil]
    return fein if fein < 2000 else fein // 2 if teil in DICHT else max(fern, fein // 3)


def stufe(a, b, x):
    return schnitte.stufe(a, b, x)


def rockgewichte(p, taille):
    """Der Rock hängt an der Hüfte und folgt weich den Beinen, unten den Unterschenkeln."""
    g = np.zeros((len(p), 24))
    frei = np.clip((taille - .03 - p[:, 1]) / .33, 0, 1)
    unten = np.clip((.56 - p[:, 1]) * 4.2, 0, 1)
    links = np.clip(.5 + p[:, 0] / .30, 0, 1)
    g[:, 0] = 1 - frei
    for s, a, b in ((links, 1, 2), (1 - links, 5, 6)):
        g[:, a], g[:, b] = frei * (1 - unten) * s, frei * unten * s
    return g


def leibgewichte(baum, g, p, n=8):
    aus = np.zeros((len(p), 24))
    for i, q in enumerate(p):
        for _, v, d in baum.find_n(Vector(q), n):
            aus[i] += g[v] / (d + .004) ** 2
    return aus / aus.sum(1, keepdims=True)


def verdeckung(baeume, p, n, strahlen=56, weit=.16):
    """Anteil des freien Himmels über jedem Punkt, nach oben stärker gewichtet."""
    k = np.arange(strahlen) + .5
    z, w = 1 - 2 * k / strahlen, k * np.pi * (1 + 5 ** .5)
    r = np.sqrt(1 - z * z)
    richtung = np.column_stack([r * np.cos(w), z, r * np.sin(w)])
    aus = np.ones(len(p))
    for i in range(len(p)):
        c = richtung @ n[i]
        summe = frei = 0.
        ort = Vector(p[i] + n[i] * .0025)
        for d, m in zip(richtung[c > .08], c[c > .08]):
            m = m * (1 + .5 * d[1])
            summe += m
            nah = min((t[3] for t in (b.ray_cast(ort, Vector(d), weit) for b in baeume) if t[3] is not None), default=weit)
            frei += m * min(1, nah / weit)
        aus[i] = frei / summe
    return aus


def kopie(o, name, dreiecke):
    neu = bpy.data.objects.new(name, o.data.copy())
    for g in o.vertex_groups:
        neu.vertex_groups.new(name=g.name)
    bpy.context.scene.collection.objects.link(neu)
    neu.modifiers.new("drei", "TRIANGULATE")
    wende_an(neu)
    zahl = len(neu.data.polygons)
    if zahl > dreiecke:
        m = neu.modifiers.new("weniger", "DECIMATE")
        m.ratio, m.use_collapse_triangulate = dreiecke / zahl, True
        wende_an(neu)
    return neu


def text(a, art):
    return base64.b64encode(np.asarray(a).astype(art).tobytes()).decode()


def packe(o, g, ao, nummer_von=0):
    p, n = punkte(o), normalen(o)
    f = np.array([q.vertices[:] for q in o.data.polygons], dtype=np.uint16)
    beste = np.argsort(-g, axis=1)[:, :4]
    w = np.take_along_axis(g, beste, 1)
    w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int)
    w[:, 0] += 255 - w.sum(1)
    return [text(np.round(p * 12000), "<i2"), text(np.round(n * 127), "i1"), text(beste, "u1"), text(w, "u1"), text(np.round(np.clip(ao, 0, 1) * 255), "u1"), text(f, "<u2")]


def binaer(teile):
    """Je Teil sechs Längen in Byte, dann alle Listen, jede auf vier Byte aufgefüllt. So liest es holeFeineNetze() in src/gewand.js."""
    listen = [base64.b64decode(t) for teil in teile for t in teil]
    return np.array([len(q) for q in listen], "<u4").tobytes() + b"".join(q + bytes(-len(q) % 4) for q in listen)


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("daten", type=Path, help="Ordner makehuman/data aus dem MakeHuman-Repo")
    a.add_argument("ausgabe", type=Path)
    a.add_argument("--art", default="frau,mann", help="leer: nur aus vorhandenen gewand_*.json die Dateien fürs Spiel schreiben")
    a = a.parse_args()
    a.ausgabe.mkdir(parents=True, exist_ok=True)
    gang = json.loads((Path(__file__).resolve().parent / "gang.json").read_text())
    for art in filter(None, a.art.split(",")):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        beginn = time.time()
        leib = Leib(a.daten, art)
        s = schnitte.Schneider(leib, art)
        for teil in schnitte.FRAU if art == "frau" else schnitte.MANN:
            getattr(s, teil)()
            print(art, teil, round(time.time() - beginn, 1), flush=True)
        s.teile["haende"] = aus_leib("haende", leib, ["body"], lambda p, g: g[:, schnitte.HAND].sum(1).mean() > .35)
        punktwahl = sorted(leib.grund.gruppen["body"])
        baum = KDTree(len(punktwahl))
        for i, v in enumerate(punktwahl):
            baum.insert(Vector(leib.p[v]), i)
        baum.balance()
        koerper = aus_leib("koerper", leib, ["body"], lambda p, g: True)
        wand = BVHTree.FromPolygons([Vector(q) for q in punkte(koerper)], [tuple(q.vertices) for q in koerper.data.polygons])
        aus = {"names": NAMEN, "parents": ELTERN, "pos": [[round(float(w), 5) for w in q] for q in leib.gelenke], "taille": s.taille, "auge": [round(float(w), 4) for w in augen(leib.grund, leib.p)[0].mean(0)], "gang": gang[art], "teile": {}}
        for teil, o in s.teile.items():
            # Das Männerhemd dient nur als Unterlage für die übrigen Teile.
            if art == "mann" and teil == "hemd":
                continue
            stufen = []
            for k, zahl in enumerate((*FEIN[teil], handy(teil))):
                q = kopie(o, f"{teil}{k}", zahl)
                p = punkte(q)
                g = schnitte.gewichte(q)
                fremd = g.sum(1) < .3
                if teil in WEIT:
                    fremd[:] = True
                # Die Bündchen hängen auf Höhe der Hüfte, gehören aber zum Arm.
                hang = fremd & (p[:, 1] < s.taille - .02) & (np.hypot(p[:, 0], p[:, 2]) < .37 - .1 * (p[:, 1] > .85)) & (teil in WEIT | {"wams", "kittel", "schaube", "talar"})
                if teil == "kopftuch":
                    # Bis zum Kinn geht das Tuch mit dem Kopf, darunter liegt es zunehmend auf den Schultern.
                    fremd[:] = False
                    kopf = stufe(-.17, -.05, p[:, 1] - augen(leib.grund, leib.p)[0].mean(0)[1])[:, None]
                    g = leibgewichte(baum, leib.g[punktwahl], p, 24) * (1 - kopf) + np.eye(24)[NAMEN.index("Head")] * kopf
                g[fremd] = leibgewichte(baum, leib.g[punktwahl], p[fremd]) if fremd.any() else g[fremd]
                if teil in WEIT | {"guertel"}:
                    g[~hang] = np.eye(24)[0] if teil == "guertel" else g[~hang]
                    if teil in WEIT:
                        g[~hang] = np.eye(24)[0]
                g[hang] = rockgewichte(p, s.taille)[hang]
                g /= g.sum(1, keepdims=True)
                eigen = BVHTree.FromPolygons([Vector(v) for v in p], [tuple(v.vertices) for v in q.data.polygons])
                ao = verdeckung([eigen] if teil == "haende" else [eigen, wand], p, normalen(q))
                stufen.append(packe(q, g, ao))
                print(" ", teil, k, len(p), len(q.data.polygons), round(float(ao.mean()), 2), flush=True)
            aus["teile"][teil] = stufen
        (a.ausgabe / f"gewand_{art}.json").write_text(json.dumps(aus, separators=(",", ":")))
        print(art, "fertig", round(time.time() - beginn, 1), flush=True)
    fertig = {art: json.loads((a.ausgabe / f"gewand_{art}.json").read_text()) for art in ("frau", "mann") if (a.ausgabe / f"gewand_{art}.json").exists()}
    for art, d in fertig.items():
        for name, stufe_ in (("nah", 0), ("handy", 2)):
            (a.ausgabe / f"gewand_{art}_{name}.bin").write_bytes(binaer([stufen[stufe_] for stufen in d["teile"].values()]))
        d["teile"] = {teil: stufen[1] for teil, stufen in d["teile"].items()}
    (a.ausgabe / "gewand.js").write_text("'use strict';\nconst GEWAND=" + json.dumps(fertig, separators=(",", ":")) + ";\n", newline="\n")


if __name__ == "__main__":
    main()
