"""Baut die Dorfdinge mit Blender: Kartentafel, Geometrie in zwei Fassungen, Maße und Vorschaubilder.

Aufruf: python werkstatt/blender/dinge.py QUELLE ZIEL [--nur KEY,KEY] [--ohne-bilder]
QUELLE enthält die Fotokarten von Poly Haven (siehe README.md), ZIEL ist ein neuer Ordner außerhalb des Repos.
"""

import argparse
import json
import math
import struct
import sys
import time
import warnings
from pathlib import Path

HIER = Path(__file__).resolve().parent
REPO = HIER.parents[1]
sys.path.insert(0, str(HIER / "dinge"))
sys.dont_write_bytecode = True

import numpy as np  # noqa: E402

TON = 128  # Ein Farbwert von 128 heißt: Karte unverändert. Das Spiel nimmt die Ecken deshalb doppelt.


def netz_in_blender(bpy, name, ort, norm, uv, ton, dreieck):
    netz = bpy.data.meshes.new(name)
    netz.from_pydata(ort.tolist(), [], dreieck.tolist())
    karte = netz.uv_layers.new(name="UVMap")
    ecke = np.empty(len(netz.loops), np.int64)
    netz.loops.foreach_get("vertex_index", ecke)
    karte.data.foreach_set("uv", uv[ecke].astype(np.float32).ravel())
    netz.shade_smooth()
    netz.normals_split_custom_set_from_vertices(norm.tolist())
    for art, werte in (("Ton", ton), ("Verdeckung", np.ones_like(ton))):
        farbe = netz.color_attributes.new(art, "FLOAT_COLOR", "POINT")
        farbe.data.foreach_set("color", np.c_[werte, np.ones(len(ton))].astype(np.float32).ravel())
    objekt = bpy.data.objects.new(name, netz)
    bpy.context.scene.collection.objects.link(objekt)
    return objekt


def richte_aus(ort, norm, dreieck):
    """Jedes Dreieck zeigt dorthin, wohin seine Normalen zeigen. Entartete entfallen."""
    a, b, c = (ort[dreieck[:, i]] for i in range(3))
    n = np.cross(b - a, c - a)
    gross = np.linalg.norm(n, axis=1) > 1e-10
    falsch = np.einsum("ij,ij->i", n, norm[dreieck].sum(1)) < 0
    dreieck = dreieck.copy()
    dreieck[falsch] = dreieck[falsch][:, [0, 2, 1]]
    return dreieck[gross]


def backe_verdeckung(bpy, objekt, frei, weite):
    """Verdeckung je Ecke mit Cycles. Auf dem Boden steht eine Platte, was hängt oder auf Tischen liegt, bekommt keine."""
    szene = bpy.context.scene
    szene.render.engine = "CYCLES"
    szene.cycles.device, szene.cycles.samples, szene.cycles.seed = "CPU", 96, 0
    szene.world = szene.world or bpy.data.worlds.new("Welt")
    szene.world.light_settings.distance = weite
    if not frei:
        platte = bpy.data.meshes.new("Platte")
        platte.from_pydata([(-9, -9, -.004), (9, -9, -.004), (9, 9, -.004), (-9, 9, -.004)], [], [(0, 1, 2, 3)])
        boden = bpy.data.objects.new("Platte", platte)
        szene.collection.objects.link(boden)
    netz = objekt.data
    if not netz.materials:
        netz.materials.append(bpy.data.materials.new("leer"))
    netz.color_attributes.active_color = netz.color_attributes["Verdeckung"]
    bpy.ops.object.select_all(action="DESELECT")
    objekt.select_set(True)
    bpy.context.view_layer.objects.active = objekt
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    werte = np.empty(len(netz.vertices) * 4, np.float32)
    netz.color_attributes["Verdeckung"].data.foreach_get("color", werte)
    if not frei:
        bpy.data.objects.remove(boden)
    return np.clip(werte.reshape(-1, 4)[:, 0], 0, 1)


def packe(ort, norm, uv, farbe, dreieck):
    """16 Byte je Ecke: Ort 3 x Int16 (mit Maßstab), Karte 2 x Uint16, Normale 3 x Int8, Farbe 3 x Uint8. Spiel (x, y, z) = Blender (x, z, -y)."""
    mal = max(np.abs(ort).max(), .01) / 32000
    ort, norm = ort[:, [0, 2, 1]] * [1, 1, -1], norm[:, [0, 2, 1]] * [1, 1, -1]
    satz = np.zeros(len(ort), np.dtype([("o", "<i2", 3), ("u", "<u2", 2), ("n", "i1", 3), ("f", "u1", 3)]))
    satz["o"], satz["n"] = np.round(ort / mal), np.round(norm * 127)
    satz["u"] = np.round(np.clip(uv, 0, 1) * 65535)
    satz["f"] = np.clip(np.round(farbe * TON), 0, 255)
    einzel, wohin = np.unique(satz, return_inverse=True)
    if len(einzel) > 65535:
        raise ValueError(f"{len(einzel)} Ecken passen nicht in den Index")
    index = wohin.reshape(-1)[dreieck].astype("<u2")
    index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])]
    # Nach erstem Gebrauch sortiert, damit die Grafikkarte Ecken wiederverwendet und gzip besser packt.
    folge, erste = np.unique(index.ravel(), return_index=True)
    reihe = folge[np.argsort(erste)]
    neu = np.zeros(len(einzel), "<u2")
    neu[reihe] = np.arange(len(reihe))
    return mal, einzel[reihe], neu[index]


def material(bpy, karten):
    m = bpy.data.materials.new("tafel")
    m.use_nodes = True
    baum, bsdf = m.node_tree, m.node_tree.nodes["Principled BSDF"]
    bild = {}
    for art in ("farbe", "normal", "orm"):
        bild[art] = baum.nodes.new("ShaderNodeTexImage")
        bild[art].image = bpy.data.images.load(str(karten / f"dinge_{art}.webp"))
        if art != "farbe":
            bild[art].image.colorspace_settings.name = "Non-Color"
    ton, mal = baum.nodes.new("ShaderNodeVertexColor"), baum.nodes.new("ShaderNodeMix")
    ton.layer_name = "Fertig"
    mal.data_type, mal.blend_type, mal.inputs["Factor"].default_value = "RGBA", "MULTIPLY", 1
    baum.links.new(bild["farbe"].outputs["Color"], mal.inputs[6])
    baum.links.new(ton.outputs["Color"], mal.inputs[7])
    baum.links.new(mal.outputs[2], bsdf.inputs["Base Color"])
    teile = baum.nodes.new("ShaderNodeSeparateColor")
    baum.links.new(bild["orm"].outputs["Color"], teile.inputs["Color"])
    baum.links.new(teile.outputs["Green"], bsdf.inputs["Roughness"])
    baum.links.new(teile.outputs["Blue"], bsdf.inputs["Metallic"])
    n = baum.nodes.new("ShaderNodeNormalMap")
    baum.links.new(bild["normal"].outputs["Color"], n.inputs["Color"])
    baum.links.new(n.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def zeige(bpy, objekt, pfad, seite=420):
    from mathutils import Vector
    szene = bpy.context.scene
    orte = [Vector(e.co) for e in objekt.data.vertices]
    tief, hoch = Vector(min(o[i] for o in orte) for i in range(3)), Vector(max(o[i] for o in orte) for i in range(3))
    mitte, radius = (tief + hoch) / 2, max((o - (tief + hoch) / 2).length for o in orte)
    szene.world.use_nodes = True
    grund = szene.world.node_tree.nodes["Background"]
    grund.inputs["Color"].default_value, grund.inputs["Strength"].default_value = (.62, .75, 1, 1), .6
    licht = bpy.data.lights.new("Sonne", "SUN")
    licht.energy, licht.angle, licht.color = 3.6, .03, (1, .92, .8)
    sonne = bpy.data.objects.new("Sonne", licht)
    sonne.rotation_euler = Vector((.62, .7, -.8)).to_track_quat("-Z", "Y").to_euler()
    w, netz = radius * 14, bpy.data.meshes.new("Boden")
    z = min(0, tief.z)
    netz.from_pydata([(-w, -w, z), (w, -w, z), (w, w, z), (-w, w, z)], [], [(0, 1, 2, 3)])
    erde = bpy.data.materials.new("Boden")
    erde.use_nodes = True
    erde.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.24, .2, .15, 1)
    netz.materials.append(erde)
    kamera = bpy.data.cameras.new("Kamera")
    kamera.lens, kamera.clip_start = 60, .01
    auge, blick = bpy.data.objects.new("Kamera", kamera), Vector((-.55, -1, .55)).normalized()
    auge.location = mitte + blick * radius * 1.02 / math.sin(math.atan(18 / 60))
    auge.rotation_euler = (-blick).to_track_quat("-Z", "Y").to_euler()
    for neu in (sonne, bpy.data.objects.new("Boden", netz), auge):
        szene.collection.objects.link(neu)
    szene.camera = auge
    szene.render.resolution_x = szene.render.resolution_y = seite
    szene.cycles.samples, szene.cycles.use_denoising = 24, True
    szene.view_settings.view_transform = "AgX"
    szene.render.image_settings.file_format = "PNG"
    szene.render.filepath = str(pfad)
    bpy.ops.render.render(write_still=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("quelle", type=Path)
    parser.add_argument("ziel", type=Path)
    parser.add_argument("--nur", help="nur diese Dinge, zum Entwickeln")
    parser.add_argument("--ohne-bilder", action="store_true")
    args = parser.parse_args()
    ziel = args.ziel.resolve()
    if ziel.is_relative_to(REPO):
        parser.exit(1, f"dinge.py: {args.ziel} liegt im Arbeitsbaum, nimm einen Ordner außerhalb\n")
    if ziel.exists() and (not ziel.is_dir() or any(ziel.iterdir())):
        parser.exit(1, f"dinge.py: {args.ziel} ist nicht leer, nimm einen neuen Ordner\n")
    try:
        import bpy
    except ImportError as fehler:
        parser.exit(1, f"dinge.py benötigt Blender als Python-Modul ({fehler}), siehe README.md\n")
    warnings.filterwarnings("ignore", ".*use_nodes", DeprecationWarning)
    import atlas
    from bau import Bau
    from formen import DINGE
    from raum import RAUM
    dinge = {**DINGE, **RAUM}

    ziel.mkdir(parents=True, exist_ok=True)
    atlas.baue(args.quelle, ziel)
    namen = args.nur.split(",") if args.nur else list(dinge)
    masse, kopf, rumpf = {}, {}, bytearray()
    for name in namen:
        beginn = time.monotonic()
        form, sicht, fest = dinge[name]
        start = 1520 + sum(ord(z) * (i + 7) for i, z in enumerate(name))
        haengt, teile, grenzen = name in ("zwiebelzopf", "kraeuterbund"), [], None
        for fein in (True, False):
            bpy.ops.wm.read_factory_settings(use_empty=True)
            b = Bau(start, fein)
            form(b)
            ort, norm, uv, ton, dreieck = b.fertig()
            dreieck = richte_aus(ort, norm, dreieck)
            objekt = netz_in_blender(bpy, name, ort, norm, uv, ton, dreieck)
            offen = backe_verdeckung(bpy, objekt, haengt, min(.6, max(.08, .5 * np.ptp(ort, axis=0).max())))
            # Verdeckung dunkelt nach unten hin, dazu Erde an allem, was am Boden steht.
            schmutz = 1 - .22 * np.clip(1 - ort[:, 2] / .16, 0, 1)[:, None] * [.8, 1, 1.25] * (fest and not haengt)
            fertig = ton * (.3 + .7 * offen[:, None] ** .7) * schmutz
            mal, ecken, index = packe(ort, norm, uv, fertig, dreieck)
            teile.append([len(rumpf), len(ecken), len(rumpf) + ecken.nbytes, index.size, mal])
            if fein:
                grenzen = [round(float(v), 3) for v in (ort[:, 0].min(), ort[:, 0].max(), -ort[:, 1].max(), -ort[:, 1].min(), ort[:, 2].max())]
            rumpf += ecken.tobytes() + index.tobytes()
            rumpf += b"\0" * (-len(rumpf) % 2)
            if fein and not args.ohne_bilder:
                farbe = objekt.data.color_attributes.new("Fertig", "FLOAT_COLOR", "POINT")
                farbe.data.foreach_set("color", np.c_[fertig, np.ones(len(ton))].astype(np.float32).ravel())
                objekt.data.materials[0] = material(bpy, ziel)
                zeige(bpy, objekt, ziel / f"{name}.png")
        masse[name] = {"m": grenzen, "sicht": sicht, "fest": int(fest)}
        kopf[name] = teile
        print(f"{name}: {teile[0][3] // 3} / {teile[1][3] // 3} Dreiecke, {time.monotonic() - beginn:.1f} s", flush=True)
    text = json.dumps(kopf, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 8) % 4)
    (ziel / "dinge.bin").write_bytes(b"DING" + struct.pack("<I", len(text)) + text + bytes(rumpf))
    zeilen = ",\n".join(f' {n}:{{m:{json.dumps(a["m"], separators=(",", ":"))},sicht:{a["sicht"]},fest:{a["fest"]}}}' for n, a in masse.items())
    (ziel / "dinge.js").write_text(
        "// Maße der Dorfdinge aus Blender (werkstatt/blender/dinge.py). m: x von, x bis, z von, z bis, Höhe in Metern. sicht: Sichtweite. fest: steht im Weg.\n"
        "const DORFDINGE={\n" + zeilen + "\n};\n", encoding="utf-8", newline="\n")
    print(f"dinge.bin {(ziel / 'dinge.bin').stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
