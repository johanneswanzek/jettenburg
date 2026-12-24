"""Bogen für Sträucher und Gras: vier Äste (oben) und vier Grasbüschel (unten), jede Zelle ein Viertel der Breite.

Aufruf: python werkstatt/blender/bewuchs.py QUELLE ZIEL
QUELLE enthält shrub_01, shrub_04, grass_medium_01 und grass_bermuda_01 von Poly Haven (CC0) als glTF, dazu je Ordner diff.jpg und alpha.jpg in 2k.
ZIEL bekommt bewuchs.webp: Farbe mit Verschattung und Deckkraft. Jedes Blatt ist dabei schon nach seiner Neigung schattiert, eine Normalkarte braucht das Spiel nicht.
Die Farbe unter den Löchern ist aufgefüllt, sonst säumt Schwarz die Blätter in der Ferne.
"""
import math, random, sys
from pathlib import Path
import bpy
from mathutils import Euler, Matrix, Vector
import numpy as np

QUELLE, ZIEL = Path(sys.argv[-2]), Path(sys.argv[-1])
ZELLE, SPALTEN, ZEILEN, PROBEN = 512, 4, 2, 24
W = random.Random(5120)
bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene


def lade(name):
    vorher = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(QUELLE / name / (name + '.gltf')))
    netze = {}
    for o in set(bpy.data.objects) - vorher:
        if o.type == 'MESH':
            m = o.data
            m.transform(o.matrix_world)
            netze[o.name] = m
        # Farbe und Deckkraft liegen als eigene Dateien daneben, das glTF verweist nur auf einen Teil davon.
            for mat in m.materials:
                mat['quelle'] = name
        for s in list(o.users_collection):
            s.objects.unlink(o)
    return netze


def einzeln(netz, zahl):
    """Trennt ein Netz, in dem mehrere Zweige nebeneinander stehen, an den Lücken in x. Jeder Zweig wächst danach aus dem Ursprung."""
    n = len(netz.vertices)
    ort = np.empty(n * 3); netz.vertices.foreach_get('co', ort); ort = ort.reshape(-1, 3)
    x = np.sort(ort[:, 0]); luecken = np.diff(x)
    # Ein abstehendes Blatt macht auch eine Lücke: Nur Schnitte zählen, die beiderseits einen ganzen Zweig lassen.
    schnitte = []
    for i in np.argsort(luecken)[::-1]:
        if len(schnitte) < zahl - 1 and all(abs(int(i) - j) > n / zahl * .25 for j in [0, n, *schnitte]):
            schnitte.append(int(i))
    grenzen = [-1e9] + sorted((x[i] + x[i + 1]) / 2 for i in schnitte) + [1e9]
    teile = []
    for a, b in zip(grenzen, grenzen[1:]):
        drin = (ort[:, 0] > a) & (ort[:, 0] < b)
        kopie = netz.copy()
        import bmesh
        bm = bmesh.new(); bm.from_mesh(kopie); bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not drin[v.index]], context='VERTS')
        bm.to_mesh(kopie); bm.free()
        p = ort[drin]; fuss = p[p[:, 2] < p[:, 2].min() + .01].mean(0)
        kopie.transform(Matrix.Translation(-Vector(fuss)))
        teile.append(kopie)
    return teile


def mitte(netz):
    n = len(netz.vertices); ort = np.empty(n * 3); netz.vertices.foreach_get('co', ort); ort = ort.reshape(-1, 3)
    netz.transform(Matrix.Translation((-(ort[:, 0].min() + ort[:, 0].max()) / 2, -(ort[:, 1].min() + ort[:, 1].max()) / 2, 0)))
    return netz


# Der vierte und fünfte Zweig greifen ineinander und lassen sich so nicht trennen.
strauch1 = einzeln(next(iter(lade('shrub_01').values())), 5)[:3]
strauch4 = einzeln(next(iter(lade('shrub_04').values())), 4)
gras = {k: mitte(m) for k, m in {**lade('grass_medium_01'), **lade('grass_bermuda_01')}.items()}
holz = bpy.data.materials.new('holz')


def setze(netz, zelle, x, y, z, gross, dreh, neig=0, kipp=0):
    """Ort in der Zelle: x von -1 bis 1, z von 0 bis 2."""
    o = bpy.data.objects.new('teil', netz)
    spalte, zeile = zelle
    o.matrix_world = Matrix.Translation((spalte * 2 + 1 + x, y, (ZEILEN - 1 - zeile) * 2 + z)) @ Euler((kipp, neig, 0)).to_matrix().to_4x4() @ Matrix.Rotation(dreh, 4, 'Z') @ Matrix.Scale(gross, 4)
    szene.collection.objects.link(o)


def ast(zelle, arten, gross, zahl, bogen):
    """Ein Trieb von unten nach oben, an dem Zweige wechselständig sitzen."""
    kurve = bpy.data.curves.new('trieb', 'CURVE'); kurve.dimensions = '3D'; kurve.bevel_depth = .014; kurve.resolution_u = 8
    s = kurve.splines.new('BEZIER'); s.bezier_points.add(2)
    punkte = [(0, 0, 0), (bogen * .35, 0, .45), (bogen, 0, .95)]
    for p, q, r in zip(s.bezier_points, punkte, (1.2, .8, .3)):
        p.co = q; p.radius = r; p.handle_left_type = p.handle_right_type = 'AUTO'
    kurve.materials.append(holz)
    o = bpy.data.objects.new('trieb', kurve); o.location = (zelle[0] * 2 + 1, 0, (ZEILEN - 1 - zelle[1]) * 2 + .02); szene.collection.objects.link(o)
    for i in range(zahl):
        f = (i + .5) / zahl; z = .08 + .75 * f; x = bogen * (z / .95) ** 1.6
        seite = 1 if i % 2 else -1
        setze(W.choice(arten), zelle, x, W.uniform(-.1, .1), z, gross * W.uniform(.8, 1.15) * (1.08 - .34 * f), W.uniform(0, math.tau),
              seite * W.uniform(.3, 1.0) * (1.1 - .75 * f), W.uniform(-.5, .5))
    setze(W.choice(arten), zelle, bogen, 0, .85, gross * .8, W.uniform(0, math.tau), bogen * .5)


ast((0, 0), strauch1, 3.7, 8, .10)
ast((1, 0), strauch1, 3.5, 7, -.12)
ast((2, 0), strauch4, 6.2, 11, .08)
ast((3, 0), strauch4, 5.9, 10, -.10)


def bueschel(zelle, namen, zahl, gross, breite, hoch=()):
    for i in range(zahl):
        x = W.uniform(-1, 1) * breite
        setze(gras[W.choice(namen)], zelle, x, W.uniform(-.3, .3), .01, gross * W.uniform(.75, 1.2) * (1 - .35 * abs(x)), W.uniform(0, math.tau), x * .28)
    for n, x, g in hoch:
        setze(gras[n], zelle, x, 0, .01, g, W.uniform(0, math.tau), x * .2)


M, B = 'grass_medium_01_{}_LOD0', 'grass_bermuda_01_{}'
mittel = [M.format(k) for k in ('mid_a', 'mid_b', 'mid_c', 'small_a', 'small_b')]
gross_ = [M.format(k) for k in ('large_a', 'large_b', 'large_c')]
halme = [M.format('tall_' + k) for k in 'abc']
rispen = [B.format('seedling_' + k) for k in 'abcd']
bueschel((0, 1), mittel, 13, 6.6, .5)
bueschel((1, 1), gross_ + mittel, 11, 6.0, .48, [(halme[0], -.2, 5.2), (halme[1], .25, 5.6)])
bueschel((2, 1), mittel, 11, 6.0, .48, [(halme[2], .1, 6.4), (rispen[0], -.35, 8.5), (rispen[3], .4, 8), (rispen[1], .05, 9.5), (rispen[2], -.1, 11)])
bueschel((3, 1), gross_, 9, 5.2, .52)

# Alles über den Zellrand hinaus liefe in die Nachbarzelle: Die Kamera nimmt jede Zelle für sich auf.
szene.render.engine = 'CYCLES'; szene.cycles.device = 'CPU'; szene.cycles.samples = PROBEN; szene.cycles.use_denoising = False
szene.cycles.max_bounces = 0; szene.cycles.transparent_max_bounces = 64; szene.render.film_transparent = True
szene.view_settings.view_transform = 'Raw'
szene.render.resolution_x = szene.render.resolution_y = ZELLE
szene.render.image_settings.file_format = 'OPEN_EXR'; szene.render.image_settings.color_mode = 'RGBA'; szene.render.image_settings.color_depth = '32'
if szene.world is None:
    szene.world = bpy.data.worlds.new('w')
kamera = bpy.data.cameras.new('k'); kamera.type = 'ORTHO'; kamera.ortho_scale = 2; kamera.clip_end = 20
ko = bpy.data.objects.new('k', kamera); ko.rotation_euler = (math.pi / 2, 0, 0); szene.collection.objects.link(ko); szene.camera = ko


def stoffe(pass_):
    for m in bpy.data.materials:
        m.use_nodes = True; k, l = m.node_tree.nodes, m.node_tree.links
        k.clear()
        aus, licht = k.new('ShaderNodeOutputMaterial'), k.new('ShaderNodeEmission'); l.new(licht.outputs[0], aus.inputs[0])
        quelle = QUELLE / m['quelle'] if 'quelle' in m else None
        karte = lambda art: bpy.data.images.load(str(next(quelle.glob(art + '.*'))), check_existing=True)
        if quelle:
            deck = k.new('ShaderNodeTexImage'); deck.image = karte('alpha'); deck.image.colorspace_settings.name = 'Non-Color'
            hell, wahl, durch = k.new('ShaderNodeMath'), k.new('ShaderNodeMixShader'), k.new('ShaderNodeBsdfTransparent')
            hell.operation = 'GREATER_THAN'; hell.inputs[1].default_value = .4; l.new(deck.outputs[0], hell.inputs[0])
            l.new(hell.outputs[0], wahl.inputs[0]); l.new(durch.outputs[0], wahl.inputs[1]); l.new(licht.outputs[0], wahl.inputs[2]); l.new(wahl.outputs[0], aus.inputs[0])
        if pass_ == 'farbe':
            ao = k.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = .3
            mal = k.new('ShaderNodeMath'); mal.operation = 'MULTIPLY_ADD'; mal.inputs[1].default_value = .72; mal.inputs[2].default_value = .28; l.new(ao.outputs['AO'], mal.inputs[0])
            l.new(mal.outputs[0], licht.inputs['Strength'])
            if quelle:
                t = k.new('ShaderNodeTexImage'); t.image = karte('diff'); l.new(t.outputs[0], licht.inputs[0])
            else:
                licht.inputs[0].default_value = (.09, .065, .04, 1)
        else:
            geo = k.new('ShaderNodeNewGeometry'); uebers = k.new('ShaderNodeVectorTransform'); uebers.vector_type = 'NORMAL'; uebers.convert_from = 'WORLD'; uebers.convert_to = 'CAMERA'
            l.new(geo.outputs['Normal'], uebers.inputs[0])
            # Der Kameraraum von Cycles schaut nach +z, die Normale zur Kamera hat dort negatives z.
            rechne = k.new('ShaderNodeVectorMath'); rechne.operation = 'MULTIPLY_ADD'; rechne.inputs[1].default_value = (.5, .5, -.5); rechne.inputs[2].default_value = (.5, .5, .5)
            l.new(uebers.outputs[0], rechne.inputs[0]); l.new(rechne.outputs[0], licht.inputs[0])


def nimm(pass_):
    stoffe(pass_); blatt = np.zeros((ZEILEN * ZELLE, SPALTEN * ZELLE, 4), np.float32)
    for zeile in range(ZEILEN):
        for spalte in range(SPALTEN):
            ko.location = (spalte * 2 + 1, -8, (ZEILEN - 1 - zeile) * 2 + 1)
            for o in szene.collection.objects:
                if o is not ko:
                    o.hide_render = not (spalte * 2 <= o.location.x < spalte * 2 + 2 and (ZEILEN - 1 - zeile) * 2 - .1 <= o.location.z < (ZEILEN - 1 - zeile) * 2 + 1.99)
            szene.render.filepath = '/tmp/bewuchs_zelle.exr'; bpy.ops.render.render(write_still=True)
            b = bpy.data.images.load('/tmp/bewuchs_zelle.exr'); d = np.empty(ZELLE * ZELLE * 4, np.float32); b.pixels.foreach_get(d); bpy.data.images.remove(b)
            blatt[zeile * ZELLE:(zeile + 1) * ZELLE, spalte * ZELLE:(spalte + 1) * ZELLE] = d.reshape(ZELLE, ZELLE, 4)[::-1]
    a = blatt[..., 3:]; blatt[..., :3] = np.where(a > 1e-3, blatt[..., :3] / np.maximum(a, 1e-3), 0)
    return blatt


farbe, normal = nimm('farbe'), nimm('normal')
# Weiches Licht von oben und vorn. Rückseiten zeigen von der Kamera weg und werden vorher gewendet.
richtung = normal[..., :3] * 2 - 1
richtung *= np.where(richtung[..., 2:] < 0, -1, 1)
farbe[..., :3] *= .62 + .6 * np.clip(richtung @ np.array([.25, .75, .61], np.float32), 0, 1)[..., None]


def fuelle(bild, a):
    """Zieht die Farbe der Blätter in die Löcher: verkleinern, mitteln, von grob nach fein wieder einsetzen."""
    stufen = [(bild * a, a)]
    while stufen[-1][0].shape[0] > 4:
        f, g = stufen[-1]; stufen.append(tuple((q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4 for q in (f, g)))
    f, g = stufen[-1]; voll = f / np.maximum(g, 1e-4)
    for f, g in stufen[-2::-1]:
        voll = voll.repeat(2, 0).repeat(2, 1); k = np.clip(g * 4, 0, 1); voll = f / np.maximum(g, 1e-4) * k + voll * (1 - k)
    return voll


from PIL import Image
a = farbe[..., 3:]
c = np.clip(fuelle(farbe[..., :3], a), 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
Image.fromarray((np.concatenate([c, a], 2) * 255 + .5).astype(np.uint8)).save(ZIEL / 'bewuchs.webp', quality=88, method=6, exact=True)
