"""Baut data/koepfe.js und die Hautkarten kopf_<name>_*.webp. Läuft in der Blender-Umgebung (bpy), siehe README.md."""

import argparse
import base64
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import form  # noqa: E402
import haut  # noqa: E402
import karte  # noqa: E402

WURZEL = Path(__file__).resolve().parents[2]
RECHNEN, GROESSE = 2048, 1024
LIDKANTE = 3
RELIEF = 2.2  # Falten stärker als in Wirklichkeit, weil die Karte sie weichzeichnet. Poren legt das Spiel selbst darüber.


def b64(werte, art):
    return base64.b64encode(np.asarray(werte).astype(art).tobytes()).decode("ascii")


def mittelform(grund, targets):
    p = grund.punkte + sum(targets(f"caucasian-{g}-{a}") for g in ("female", "male") for a in ("young", "old")) / 4
    return p + (form.augen(grund, grund.punkte)[0].mean(0) - form.augen(grund, p)[0].mean(0))


def ecknormalen(netz, punkte):
    t = netz.punkt[netz.dreiecke]
    f = np.cross(punkte[t[:, 1]] - punkte[t[:, 0]], punkte[t[:, 2]] - punkte[t[:, 0]])
    n = np.zeros_like(punkte)
    for k in range(3):
        np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def verdeckung(netz, punkte, normalen, augen, radius, strahlen=160):
    """Himmelsverdeckung je Punkt, mit geschlossenem Mund und Augäpfeln."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    t = netz.punkt[netz.dreiecke]
    ecken, flaechen = [Vector(p) for p in punkte], t.tolist()
    # Augäpfel als Würfelkugel
    g = np.linspace(-1, 1, 7)
    for a in augen:
        for achse in range(3):
            for s in (-1, 1):
                basis = len(ecken)
                for u in g:
                    for v in g:
                        q = np.roll(np.array([s, u, v]), achse)
                        ecken.append(Vector(a + radius * .97 * q / np.linalg.norm(q)))
                for i in range(6):
                    for j in range(6):
                        k = basis + i * 7 + j
                        flaechen += [[k, k + 1, k + 8], [k, k + 8, k + 7]]
    baum = BVHTree.FromPolygons(ecken, flaechen)
    i = np.arange(strahlen) + .5
    phi, r = np.pi * (1 + 5 ** .5) * i, np.sqrt(i / strahlen)
    lokal = np.column_stack((r * np.cos(phi), r * np.sin(phi), np.sqrt(1 - r * r)))
    aus = np.ones(len(punkte))
    for k, (p, n) in enumerate(zip(punkte, normalen)):
        a = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0])
        a /= np.linalg.norm(a)
        richtung = lokal @ np.array([a, np.cross(n, a), n])
        start = Vector(p + n * 4e-4)
        zu = 0.
        for d in richtung:
            treffer = baum.ray_cast(start, Vector(d), .09)
            if treffer[0] is not None:
                zu += 1 - .6 * treffer[3] / .09
        aus[k] = 1 - zu / strahlen
    return aus


def normalkarte(hoehe, ort):
    """Steigung in mm je mm entlang der Bildachsen, Grün zeigt nach oben."""
    du = np.linalg.norm(np.gradient(ort, axis=1), axis=-1)
    dv = np.linalg.norm(np.gradient(ort, axis=0), axis=-1)
    mitte = np.median(du)
    su = np.gradient(hoehe, axis=1) / np.clip(du, mitte * .4, mitte * 4)
    sv = -np.gradient(hoehe, axis=0) / np.clip(dv, mitte * .4, mitte * 4)
    n = np.stack([-su, -sv, np.ones_like(su)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def srgb(c):
    return np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)


def verkleinere(bild, ziel):
    k = bild.shape[0] // ziel
    return bild.reshape(ziel, k, ziel, k, -1).mean((1, 3)) if k > 1 else bild


def speichere(bild, pfad, guete):
    Image.fromarray(np.uint8(np.clip(bild, 0, 1) * 255 + .5)).save(pfad, quality=guete, method=6)


def male_kopf(auftrag):
    name, eck_uv, dreiecke, art, kanon, eigen, ring, lidring, ao, rechnen, ausgabe = auftrag
    f = karte.Flaeche(eck_uv, dreiecke, rechnen)
    bereich = f.fuelle(np.where(f.nr >= 0, art[np.maximum(f.nr, 0)], 0))
    ort = f.lege(kanon)
    farbe, hoehe, rauheit = haut.male(name, f, ort, f.lege(ring), f.lege(lidring), bereich)
    n = verkleinere(normalkarte(hoehe * RELIEF, f.lege(eigen)), GROESSE // 2)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    speichere(srgb(verkleinere(farbe, GROESSE)), ausgabe / f"kopf_{name}_farbe.webp", 82)
    speichere(n * .5 + .5, ausgabe / f"kopf_{name}_normal.webp", 88)
    zu = verkleinere(np.clip(f.lege(ao), 0, 1)[..., None], GROESSE // 2)
    orm = np.concatenate((zu, verkleinere(rauheit[..., None], GROESSE // 2), zu * 0), -1)
    speichere(orm, ausgabe / f"kopf_{name}_orm.webp", 78)
    return name


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("quelle", type=Path, help="Ordner makehuman/data/targets aus dem MakeHuman-Repo")
    p.add_argument("ausgabe", type=Path, help="neuer Ordner außerhalb des Repos")
    p.add_argument("--nur", default="", help="nur Karten dieser Köpfe malen, mit Komma getrennt")
    p.add_argument("--rechnen", type=int, default=RECHNEN, help="Auflösung beim Malen, 1024 zum Entwickeln")
    a = p.parse_args()
    a.ausgabe.mkdir(parents=True, exist_ok=False)
    import bpy
    import netz as netzbau
    grund = form.Grundform(WURZEL / "werkstatt/quellen/form.obj")
    targets = form.Targets(a.quelle, len(grund.punkte))
    mittel = mittelform(grund, targets)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    netz = netzbau.Kopfnetz(bpy, grund, mittel)
    kanon = ((mittel - form.MITTE) * form.MASS * 1000)[netz.ids][netz.punkt]

    koepfe, auftraege = [], []
    nur = a.nur.split(",") if a.nur else list(form.KOEPFE)
    for name in form.KOEPFE:
        punkte, k = form.forme(grund, targets, name)
        mitte, radius = form.augen(grund, punkte)
        q = punkte[netz.ids]
        if name in nur:
            ao = verdeckung(netz, q, ecknormalen(netz, q), mitte, radius)
            auftraege.append((name, netz.eck_uv, netz.dreiecke, netz.dreieck_art, kanon, q[netz.punkt] * 1000, netz.mundring[netz.punkt].astype(float),
                              netz.lidring[netz.punkt].astype(float), ao[netz.punkt], a.rechnen, a.ausgabe))
        koepfe.append({"name": name, "mass": round(float(k), 4), "auge": [round(float(w), 5) for w in (*mitte[0], radius)],
                       "ort": b64(np.rint(q * 1e5), "<i2")})
    mimik = {}
    for name, d in form.mimik(grund, targets).items():
        d = d[netz.ids]
        i = np.flatnonzero(np.abs(d).max(1) > 5e-5)
        mimik[name] = [b64(i, "<u2"), b64(np.rint(d[i] * 1e5), "<i2")]
    # Sichtbare Lidkante (dritter Ring ab der Augenhöhle) als geordnete Schleife: von innen über das Oberlid nach außen und unten zurück, linkes Auge zuerst.
    raender, hoehle = [], np.unique(netz.punkt[netz.dreiecke[netz.dreieck_art == netzbau.AUGENHOEHLE]])
    for s in (1, -1):
        r = np.array([i for i in np.flatnonzero(netz.lidring[:netz.kopfpunkte] == LIDKANTE) if mittel[netz.ids[i]][0] * s > 0 and i not in hoehle])
        o = (mittel[netz.ids[r]] - form.MITTE) * [s, 1, 1]
        w = np.arctan2(o[:, 1] - o[:, 1].mean(), -(o[:, 0] - o[:, 0].mean()))
        raender.append([int(i) for i in r[np.argsort(-w)]])
    daten = {"punkt": b64(netz.punkt, "<u2"), "uv": b64(np.rint(netz.eck_uv * 65535), "<u2"), "dreieck": b64(netz.dreiecke, "<u2"),
             "hautdreiecke": int((netz.dreieck_art == 0).sum()), "lidrand": raender, "mimik": mimik, "koepfe": koepfe}
    assert (np.diff(netz.dreieck_art == 0).sum()) == 1, "Hautdreiecke stehen vorn"
    (a.ausgabe / "koepfe.js").write_text(
        "// Köpfe nach MakeHuman hm08 (CC0), erzeugt von werkstatt/figuren/koepfe.py. Nicht von Hand ändern.\nconst MH="
        + json.dumps(daten, separators=(",", ":")) + ";\n", encoding="utf-8")
    with ProcessPoolExecutor(4) as halle:
        for name in halle.map(male_kopf, auftraege):
            print(name, flush=True)


if __name__ == "__main__":
    main()
