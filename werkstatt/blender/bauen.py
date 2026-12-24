"""Baut die Werkstücke aus modelle/*.py mit Blender: werkstuecke.js, Karten und Vorschaubilder."""

import argparse
import base64
import importlib.util
import json
import math
import sys
import time
import warnings
from pathlib import Path

HIER = Path(__file__).resolve().parent
REPO = HIER.parents[1]
INSTALLATION = "python -m pip install -r werkstatt/blender/requirements.txt"

RAND = 16
# Der Käfig bleibt eng, damit Strahlen in schmalen Lücken nicht im Nachbarteil beginnen.
KAEFIG = .02
REICHWEITE = .06
# Umkreis der Verdeckung in Metern
VERDECKUNG = 1.
# Karte: Abtastungen, Datenkarte, Füllfarbe unbenutzter Flächen
KARTEN = {
    "farbe": (16, False, (.55, .48, .38)),
    "normal": (16, True, (.5, .5, 1.)),
    "ao": (64, True, (1., 1., 1.)),
    "rauheit": (16, True, (.85, .85, .85)),
}
WEBP = {"farbe": 90, "normal": 73, "orm": 85}


def pruefe_grob(objekt, np):
    """Hält den Vertrag eines Modellskripts ein: eine UV-Karte, 0 bis 1, ohne Überlappung."""
    netz = objekt.data
    if len(netz.uv_layers) != 1:
        raise ValueError(f"das grobe Modell braucht genau eine UV-Karte, nicht {len(netz.uv_layers)}")
    netz.calc_loop_triangles()
    uv = np.array([e.uv[:] for e in netz.uv_layers[0].data])
    if uv.min() < 0 or uv.max() > 1:
        raise ValueError("die UV-Karte verlässt den Bereich 0 bis 1")
    # Jedes Dreieck belegt die Rasterpunkte in seinem Inneren. Doppelte Belegung ist eine Überlappung.
    seite, belegt, doppelt = 1024, None, 0
    belegt = np.zeros((seite, seite), bool)
    for dreieck in netz.loop_triangles:
        a, b, c = uv[list(dreieck.loops)] * seite
        flaeche = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(flaeche) < 1e-6:
            continue
        links, unten = np.floor(np.min((a, b, c), 0)).astype(int)
        rechts, oben = np.minimum(np.ceil(np.max((a, b, c), 0)).astype(int), seite)
        x, y = np.meshgrid(np.arange(links, rechts) + .5, np.arange(unten, oben) + .5)
        innen = np.ones(x.shape, bool)
        for p, q in ((a, b), (b, c), (c, a)):
            abstand = ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) * np.sign(flaeche)
            innen &= abstand > 1e-3 * math.hypot(*(q - p))
        feld = belegt[unten:oben, links:rechts]
        doppelt += int((feld & innen).sum())
        feld |= innen
    if doppelt:
        raise ValueError(f"die UV-Karte überlappt sich an {doppelt} von {seite * seite} Rasterpunkten")
    return belegt.mean()


def backe(bpy, np, fein, grob, groesse):
    """Bäckt die vier Karten vom feinen auf das grobe Modell und gibt sie als Bilder zurück."""
    szene = bpy.context.scene
    szene.render.engine = "CYCLES"
    szene.cycles.device = "CPU"
    szene.cycles.seed = 0
    szene.cycles.use_adaptive_sampling = False
    szene.world = szene.world or bpy.data.worlds.new("Welt")
    szene.world.light_settings.distance = VERDECKUNG

    material = bpy.data.materials.new("grob")
    material.use_nodes = True
    knoten = material.node_tree.nodes.new("ShaderNodeTexImage")
    material.node_tree.nodes.active = knoten
    grob.data.materials.clear()
    grob.data.materials.append(material)

    bpy.ops.object.select_all(action="DESELECT")
    for objekt in fein:
        objekt.select_set(True)
    grob.select_set(True)
    bpy.context.view_layer.objects.active = grob

    bilder = {}
    for name, (abtastungen, daten, grund) in KARTEN.items():
        bild = bpy.data.images.new(name, groesse, groesse, alpha=False)
        if daten:
            bild.colorspace_settings.name = "Non-Color"
        bild.pixels.foreach_set(np.tile(np.array((*grund, 1.), np.float32), groesse * groesse))
        knoten.image = bild
        szene.cycles.samples = abtastungen
        art = {"farbe": "DIFFUSE", "normal": "NORMAL", "ao": "AO", "rauheit": "ROUGHNESS"}[name]
        zusatz = {"pass_filter": {"COLOR"}} if name == "farbe" else {}
        bpy.ops.object.bake(
            type=art, use_selected_to_active=True, cage_extrusion=KAEFIG, max_ray_distance=REICHWEITE,
            margin=RAND, margin_type="EXTEND", use_clear=False, **zusatz,
        )
        bilder[name] = bild
    return bilder


def speichere_karten(bpy, np, bilder, ziel, name):
    """Fasst Verdeckung und Rauheit zusammen und schreibt drei WebP-Karten."""
    breite, hoehe = bilder["ao"].size
    puffer = {}
    for quelle in ("ao", "rauheit"):
        puffer[quelle] = np.empty(breite * hoehe * 4, np.float32)
        bilder[quelle].pixels.foreach_get(puffer[quelle])
    orm = np.zeros((breite * hoehe, 4), np.float32)
    orm[:, 0] = puffer["ao"][::4]
    orm[:, 1] = puffer["rauheit"][1::4]
    orm[:, 3] = 1
    bild = bpy.data.images.new("orm", breite, hoehe, alpha=False)
    bild.colorspace_settings.name = "Non-Color"
    bild.pixels.foreach_set(orm.ravel())

    # Beginnt ein Strahl in einem Nachbarteil, zeigt die Normale nach innen und die Stelle leuchtet im Schatten.
    normale = np.empty(breite * hoehe * 4, np.float32)
    bilder["normal"].pixels.foreach_get(normale)
    normale = normale.reshape(-1, 4)
    normale[normale[:, 2] < .5, :3] = KARTEN["normal"][2]
    bilder["normal"].pixels.foreach_set(normale.ravel())

    pfade = {}
    for art, quelle in (("farbe", bilder["farbe"]), ("normal", bilder["normal"]), ("orm", bild)):
        pfade[art] = ziel / f"{name}_{art}.webp"
        quelle.filepath_raw = str(pfade[art])
        quelle.file_format = "WEBP"
        # Nicht save_render: Es rechnet bei Farbbildern die Ansichts-Transformation der Szene ein.
        quelle.save(quality=WEBP[art])
    return pfade


def packe(bpy, np, objekt, name):
    """Packt das grobe Netz wie MODELS in data/formen.js, im Achsensystem des Spiels."""
    ausgewertet = objekt.evaluated_get(bpy.context.evaluated_depsgraph_get())
    netz = ausgewertet.to_mesh()
    netz.calc_loop_triangles()
    welt = objekt.matrix_world
    drehung = welt.to_3x3().inverted().transposed()
    orte = [welt @ ecke.co for ecke in netz.vertices]
    tief, hoch = min(o.z for o in orte), max(o.z for o in orte)
    hoehe = hoch - tief
    uv = netz.uv_layers.active.data
    ecken, nummern, index = [], {}, []
    for dreieck in netz.loop_triangles:
        for li in dreieck.loops:
            ort = orte[netz.loops[li].vertex_index]
            normale = (drehung @ netz.corner_normals[li].vector).normalized()
            u, v = uv[li].uv
            # Spiel (x, y, z) = Blender (x, z, -y)
            ecke = (
                round(ort.x / hoehe * 1e4), round(ort.z / hoehe * 1e4), round(-ort.y / hoehe * 1e4),
                round(normale.x * 1e4), round(normale.z * 1e4), round(-normale.y * 1e4),
                round(u * 4096), round((1 - v) * 4096),
            )
            if ecke not in nummern:
                nummern[ecke] = len(ecken)
                ecken.append(ecke)
            index.append(nummern[ecke])
    dreiecke = len(index) // 3
    ausgewertet.to_mesh_clear()
    if len(ecken) > 65535:
        raise ValueError(f"{len(ecken)} Ecken, höchstens 65535 passen in den Index")
    werte = np.array(ecken)
    if werte.min() < -32768 or werte.max() > 32767:
        raise ValueError("ein Wert passt nicht in Int16, das Modell ist im Verhältnis zur Höhe zu breit")
    eintrag = {
        "hoehe": round(hoehe, 4),
        "teile": [[
            name,
            base64.b64encode(werte.astype("<i2").tobytes()).decode("ascii"),
            base64.b64encode(np.array(index, "<u2").tobytes()).decode("ascii"),
        ]],
    }
    return eintrag, len(ecken), dreiecke


def material_mit_karten(bpy, pfade):
    """Vorschau-Material des groben Modells aus den geschriebenen Karten, gemischt wie im Spiel."""
    material = bpy.data.materials.new("karten")
    material.use_nodes = True
    baum = material.node_tree
    bsdf = baum.nodes["Principled BSDF"]
    bild = {}
    for art, pfad in pfade.items():
        bild[art] = baum.nodes.new("ShaderNodeTexImage")
        bild[art].image = bpy.data.images.load(str(pfad))
        if art != "farbe":
            bild[art].image.colorspace_settings.name = "Non-Color"
    trennen = baum.nodes.new("ShaderNodeSeparateColor")
    baum.links.new(bild["orm"].outputs["Color"], trennen.inputs["Color"])
    baum.links.new(trennen.outputs["Green"], bsdf.inputs["Roughness"])
    normale = baum.nodes.new("ShaderNodeNormalMap")
    baum.links.new(bild["normal"].outputs["Color"], normale.inputs["Color"])
    baum.links.new(normale.outputs["Normal"], bsdf.inputs["Normal"])
    # Cycles verschattet die groben Formen selbst. Die Karte kommt deshalb nur zur Hälfte dazu.
    mischen = baum.nodes.new("ShaderNodeMix")
    mischen.data_type = "RGBA"
    mischen.blend_type = "MULTIPLY"
    mischen.inputs["Factor"].default_value = .5
    baum.links.new(bild["farbe"].outputs["Color"], mischen.inputs[6])
    baum.links.new(trennen.outputs["Red"], mischen.inputs[7])
    baum.links.new(mischen.outputs[2], bsdf.inputs["Base Color"])
    return material


def richte_buehne(bpy, grob):
    """Sonne, heller Himmel, Bodenplatte und eine Kamera schräg von vorn auf die Hüllkugel."""
    from mathutils import Vector

    szene = bpy.context.scene
    orte = [grob.matrix_world @ e.co for e in grob.data.vertices]
    tief = Vector(min(o[i] for o in orte) for i in range(3))
    hoch = Vector(max(o[i] for o in orte) for i in range(3))
    mitte = (tief + hoch) / 2
    radius = max((o - mitte).length for o in orte)

    welt = szene.world
    welt.use_nodes = True
    welt.node_tree.nodes["Background"].inputs["Color"].default_value = (.62, .75, 1, 1)
    welt.node_tree.nodes["Background"].inputs["Strength"].default_value = .55
    licht = bpy.data.lights.new("Sonne", "SUN")
    licht.energy, licht.angle, licht.color = 3.6, .02, (1, .92, .8)
    sonne = bpy.data.objects.new("Sonne", licht)
    sonne.rotation_euler = Vector((-.62, .5, -.72)).to_track_quat("-Z", "Y").to_euler()
    szene.collection.objects.link(sonne)

    netz = bpy.data.meshes.new("Boden")
    w = radius * 12
    netz.from_pydata([(-w, -w, 0), (w, -w, 0), (w, w, 0), (-w, w, 0)], [], [(0, 1, 2, 3)])
    boden = bpy.data.objects.new("Boden", netz)
    erde = bpy.data.materials.new("Boden")
    erde.use_nodes = True
    erde.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.2, .165, .12, 1)
    erde.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .95
    netz.materials.append(erde)
    szene.collection.objects.link(boden)

    kamera = bpy.data.cameras.new("Kamera")
    kamera.lens = 42
    szene.render.resolution_x, szene.render.resolution_y = 1280, 720
    szene.render.resolution_percentage = 100
    blick = Vector((-.62, -1, .34)).normalized()
    halb = math.atan(kamera.sensor_width / kamera.lens / 2 * 720 / 1280)
    auge = bpy.data.objects.new("Kamera", kamera)
    auge.location = mitte + blick * radius * .80 / math.sin(halb)
    auge.rotation_euler = (-blick).to_track_quat("-Z", "Y").to_euler()
    szene.collection.objects.link(auge)
    szene.camera = auge

    szene.cycles.samples = 64
    szene.cycles.use_denoising = True
    szene.view_settings.view_transform = "AgX"
    szene.render.image_settings.file_format = "PNG"


def zeige(bpy, sichtbar, verborgen, pfad):
    for objekt in sichtbar:
        objekt.hide_render = False
    for objekt in verborgen:
        objekt.hide_render = True
    bpy.context.scene.render.filepath = str(pfad)
    bpy.ops.render.render(write_still=True)


def baue_werkstueck(bpy, np, skript, ziel, groesse):
    beginn, key = time.monotonic(), skript.stem
    bpy.ops.wm.read_factory_settings(use_empty=True)
    vorgabe = importlib.util.spec_from_file_location("modell_" + key, skript)
    modell = importlib.util.module_from_spec(vorgabe)
    vorgabe.loader.exec_module(modell)
    fein, grob = modell.baue(bpy)
    bpy.context.view_layer.update()
    belegung = pruefe_grob(grob, np)

    name = "werk_" + key
    eintrag, ecken, dreiecke = packe(bpy, np, grob, name)
    # Kleine Stücke begnügen sich mit weniger Bildpunkten.
    groesse = min(groesse, getattr(modell, "GROESSE", groesse))
    bilder = backe(bpy, np, fein, grob, groesse)
    pfade = speichere_karten(bpy, np, bilder, ziel, name)

    grob.data.materials.clear()
    grob.data.materials.append(material_mit_karten(bpy, pfade))
    richte_buehne(bpy, grob)
    zeige(bpy, fein, [grob], ziel / f"{key}_soll.png")
    zeige(bpy, [grob], fein, ziel / f"{key}_spiel.png")

    karten = ", ".join(f"{art} {pfad.stat().st_size / 1024:.0f} KB" for art, pfad in pfade.items())
    summe = sum(pfad.stat().st_size for pfad in pfade.values()) / 1024
    feine = sum(len(p.vertices) - 2 for o in fein for p in o.data.polygons)
    print(
        f"{key}: Höhe {eintrag['hoehe']} m, {ecken} Ecken, {dreiecke} Dreiecke (fein {feine}), "
        f"UV-Belegung {belegung:.0%}\n"
        f"  Karten {groesse} px: {karten}, zusammen {summe:.0f} KB\n"
        f"  Dauer {time.monotonic() - beginn:.0f} s", flush=True,
    )
    return key, eintrag


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ziel", type=Path, metavar="ZIEL", help="neuer Ordner außerhalb des Arbeitsbaums")
    parser.add_argument("--nur", metavar="KEY", help="nur dieses Werkstück, zum Entwickeln")
    parser.add_argument("--groesse", type=int, default=2048, metavar="PIXEL", help="Kantenlänge der Karten")
    args = parser.parse_args()

    ziel, ausgabe = args.ziel.resolve(), args.ziel / "werkstuecke.js"
    if ziel.is_relative_to(REPO):
        parser.exit(1, f"bauen.py: {args.ziel} liegt im Arbeitsbaum, nimm einen Ordner außerhalb\n")
    # Auch ein abgebrochener Lauf hinterlässt Karten und Bilder. Nichts davon wird überschrieben.
    if ziel.exists() and (not ziel.is_dir() or any(ziel.iterdir())):
        parser.exit(1, f"bauen.py: {args.ziel} ist kein leerer Ordner (nicht leer oder eine Datei), nimm einen neuen Ordner\n")
    skripte = sorted((HIER / "modelle").glob("*.py"), key=lambda pfad: pfad.stem)
    if args.nur:
        skripte = [pfad for pfad in skripte if pfad.stem == args.nur]
    if not skripte:
        parser.exit(1, f"bauen.py: kein Modellskript {args.nur or ''} in {HIER / 'modelle'}\n")
    try:
        import bpy
        import numpy as np
    except ImportError as error:
        parser.exit(1, f"bauen.py benötigt Blender als Python-Modul ({error}). Installation:\n  {INSTALLATION}\n")

    sys.dont_write_bytecode = True
    # Blender 5.3 kündigt use_nodes für 6.0 ab. Bis dahin braucht es den Aufruf.
    warnings.filterwarnings("ignore", ".*use_nodes", DeprecationWarning)
    try:
        ziel.mkdir(parents=True, exist_ok=True)
        werkstuecke = dict(baue_werkstueck(bpy, np, skript, ziel, args.groesse) for skript in skripte)
        text = json.dumps(werkstuecke, separators=(",", ":"), sort_keys=True, allow_nan=False)
        with ausgabe.open("x", encoding="utf-8", newline="\n") as datei:
            datei.write("const WERKSTUECKE=" + text + ";")
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(1, f"bauen.py: {error}\n")
    print(ausgabe)


if __name__ == "__main__":
    main()
