"""Schnittteile als Netze und ihre Simulation als Stoff in Blender (bpy)."""

import bpy
import numpy as np
from mathutils import Vector


def netz(name, punkte, flaechen):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(p) for p in punkte], [], [tuple(f) for f in flaechen])
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def punkte(o):
    a = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def setze(o, p):
    o.data.vertices.foreach_set("co", np.asarray(p, dtype=float).ravel())
    o.data.update()


def normalen(o):
    a = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get("normal", a)
    return a.reshape(-1, 3)


def wende_an(o):
    """Alle Modifikatoren am aktuellen Bild ins Netz übernehmen."""
    g = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    neu = bpy.data.meshes.new_from_object(g, preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get())
    o.modifiers.clear()
    o.data = neu
    return o


def aus_leib(name, leib, gruppen, wahl):
    """Teil des Grundmodells: `wahl` entscheidet nach den Eckpunkten jeder Fläche."""
    p, f = leib.p, [f for f in leib.flaechen(*gruppen) if wahl(leib.p[f], leib.g[f])]
    benutzt = sorted({v for q in f for v in q})
    neu = {v: i for i, v in enumerate(benutzt)}
    o = netz(name, p[benutzt], [[neu[v] for v in q] for q in f])
    for j in range(24):
        w = leib.g[benutzt, j]
        if w.max() > .001:
            gruppe = o.vertex_groups.new(name=str(j))
            for i in np.nonzero(w > .001)[0]:
                gruppe.add([int(i)], float(w[i]), "REPLACE")
    return o


def feiner(o, stufen):
    s = o.modifiers.new("fein", "SUBSURF")
    s.levels = s.render_levels = stufen
    return wende_an(o)


def feste(o, gewicht):
    """Haltegewicht je Punkt: 1 sitzt fest, 0 fällt frei."""
    g = o.vertex_groups.get("fest") or o.vertex_groups.new(name="fest")
    for i, w in enumerate(gewicht):
        g.add([i], float(w), "REPLACE")


def hindernis(o, dicke=.004):
    c = o.modifiers.new("wand", "COLLISION")
    o.collision.thickness_outer = dicke
    o.collision.thickness_inner = .02
    o.collision.cloth_friction = 12
    return c


def simuliere(stoffe, bilder=60, **werte):
    """Lässt die Stoffe gemeinsam fallen und übernimmt das letzte Bild."""
    szene = bpy.context.scene
    szene.gravity = (0, -9.81, 0)
    szene.frame_start, szene.frame_end = 1, bilder
    for o in stoffe:
        c = o.modifiers.new("stoff", "CLOTH")
        s, k = c.settings, c.collision_settings
        s.quality, s.mass, s.air_damping = 7, .35, 2.
        s.tension_stiffness = s.compression_stiffness = 18
        s.shear_stiffness, s.bending_stiffness = 6, 1.2
        s.tension_damping = s.compression_damping = s.shear_damping = 8
        s.vertex_group_mass, s.pin_stiffness = "fest", 1.
        k.use_collision, k.distance_min, k.collision_quality = True, .005, 4
        k.use_self_collision, k.self_distance_min = False, .004
        eigen = {**werte, **o.get("stoffwerte", {})}
        for name, wert in eigen.items():
            ziel = k if hasattr(k, name) else s
            setattr(ziel, name, wert)
        c.point_cache.frame_start, c.point_cache.frame_end = 1, bilder
    for b in range(1, bilder + 1):
        szene.frame_set(b)
    for o in stoffe:
        wende_an(o)
    szene.frame_set(1)


def rock(name, bund, saum_y, weite, spalten, reihen, falten, tiefe, rng, offen=0.):
    """Rockbahn unter dem Bund. `bund(w)` liefert den Punkt am Bund, `weite` die Ausstellung am Saum in Metern, `offen` den Schlitz vorn im Bogenmaß."""
    p, f = [], []
    phase = rng.uniform(0, .5, falten)
    for i in range(spalten):
        w = offen / 2 + (2 * np.pi - offen) * i / (spalten if not offen else spalten - 1)
        a = np.array(bund(w))
        aussen = np.array([np.sin(w), 0, np.cos(w)])
        welle = np.sin(w * falten + phase[int(i / spalten * falten)])
        for j in range(reihen):
            t = j / (reihen - 1)
            q = a + aussen * (weite * t + tiefe * welle * min(1, .35 + 3 * t))
            q[1] = a[1] + (saum_y - a[1]) * t
            p.append(q)
    n = spalten if not offen else spalten - 1
    for i in range(n):
        k = (i + 1) % spalten
        for j in range(reihen - 1):
            f.append([i * reihen + j, i * reihen + j + 1, k * reihen + j + 1, k * reihen + j])
    return netz(name, p, f)


def bild(pfad, objekte, blick=(0, .9, 0), ort=(1.2, 1.3, 3.2), breite=500, hoehe=900, proben=12):
    """Prüfbild mit Cycles auf der CPU."""
    s = bpy.context.scene
    s.render.engine, s.cycles.device, s.cycles.samples, s.cycles.use_denoising = "CYCLES", "CPU", proben, False
    s.render.resolution_x, s.render.resolution_y, s.render.filepath = breite, hoehe, str(pfad)
    if not s.camera:
        k = bpy.data.objects.new("kamera", bpy.data.cameras.new("kamera"))
        s.collection.objects.link(k)
        s.camera = k
        for r, e, g in (((2, 3, 3), 90, 1.), ((-3, 2, 1), 35, 2.)):
            l = bpy.data.objects.new("licht", bpy.data.lights.new("licht", "AREA"))
            l.data.energy, l.data.size, l.location = e, g, r
            l.rotation_euler = (Vector((0, 1, 0)) - l.location).to_track_quat("-Z", "Y").to_euler()
            s.collection.objects.link(l)
        s.world = bpy.data.worlds.new("welt")
        s.world.use_nodes = True
        s.world.node_tree.nodes["Background"].inputs[0].default_value = (.35, .38, .42, 1)
    s.camera.location = ort
    d = Vector(blick) - s.camera.location
    # Oben ist im Spiel +y.
    z = -d.normalized()
    x = Vector((0, 1, 0)).cross(z).normalized()
    from mathutils import Matrix
    s.camera.rotation_euler = Matrix((x, z.cross(x), z)).transposed().to_euler()
    s.camera.data.lens = 50
    for o in s.collection.objects:
        if o.type == "MESH":
            o.hide_render = o not in objekte
    bpy.ops.render.render(write_still=True)
