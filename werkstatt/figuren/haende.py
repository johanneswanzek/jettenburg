"""Baut data/hand.js (eine linke Hand mit drei Haltungen) und die Karten hand_farbe, hand_normal, hand_orm. Läuft in der Blender-Umgebung (bpy)."""

import argparse
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from form import Grundform, Targets  # noqa: E402
from hand import Hand  # noqa: E402
from karte import Flaeche, glocke, rauschen, stufe, wolken  # noqa: E402
from koepfe import b64, normalkarte, speichere, srgb, verkleinere  # noqa: E402

LAENGE = .181    # Handwurzel bis Spitze des Mittelfingers, wie die Hand im Spiel skaliert wird
STULPE = .045    # Stück Unterarm, das im Ärmel verschwindet
GROESSE = 1024
MITTE = .72      # Die Farbkarte ist auf diesen Wert gelegt, den Hautton gibt das Spiel dazu.
NAGEL = [(8.2, 13.5), (6.2, 11.5), (6.6, 12.), (6.1, 11.5), (5., 9.5)]   # halbe Breite und Länge in Millimetern


def forme(daten):
    grund = Grundform(daten / "3dobjs/base.obj")
    t = Targets(daten / "targets", len(grund.punkte))
    # Kräftige Hände für beide: gemittelte Form, im Spiel nach Mann und Frau skaliert.
    return grund.punkte + sum(t(f"{a}-{g}-young{z}") for g in ("male", "female") for a, z in (("caucasian", ""), ("universal", "-averagemuscle-averageweight"))) / 2


def flaechen(daten, wahl):
    gruppe, aus = None, []
    for zeile in (daten / "3dobjs/base.obj").read_text(encoding="utf-8").splitlines():
        if zeile.startswith("g "):
            gruppe = zeile.split()[1]
        elif zeile.startswith("f ") and gruppe == "body":
            f = [int(e.split("/")[0]) - 1 for e in zeile.split()[1:]]
            if wahl[f].all():
                aus.append(f)
    return aus


def abwicklung(bpy, p, f):
    """Handrücken und Handfläche als zwei Inseln, die Naht läuft seitlich um die Finger."""
    import bmesh
    m = bpy.data.meshes.new("hand")
    m.from_pydata(p.tolist(), [], f)
    o = bpy.data.objects.new("hand", m)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    b = bmesh.new()
    b.from_mesh(m)
    b.normal_update()
    b.faces.ensure_lookup_table()
    seite = np.array([-1. if q.normal.x < 0 else 1. for q in b.faces])
    # Einzelne Flächen folgen ihren Nachbarn, sonst zerfällt der Rand in Splitter.
    for _ in range(12):
        seite = np.array([np.sign(seite[q.index] * 1.1 + sum(seite[g.index] for e in q.edges for g in e.link_faces if g != q)) for q in b.faces])
    for e in b.edges:
        e.seam = bool(len(e.link_faces) == 2 and seite[e.link_faces[0].index] != seite[e.link_faces[1].index])
    b.to_mesh(m)
    b.free()
    m.uv_layers.new(name="u")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=200, margin=.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.array([q.uv[:] for q in m.uv_layers[0].data])
    schleifen = [list(q.loop_indices) for q in m.polygons]
    n = np.array([q.normal[:] for q in m.vertices])
    bpy.data.objects.remove(o)
    # Beide Inseln aufrecht nebeneinander, gleich groß.
    aus = np.zeros_like(uv)
    for k, s in enumerate((-1., 1.)):
        ecken = np.array([i for q, g in zip(schleifen, seite) if g == s for i in q])
        ort = np.array([v for q, g in zip(f, seite) if g == s for v in q])
        u = uv[ecken] - uv[ecken].mean(0)
        # Drehen, bis die Finger nach unten zeigen.
        a = np.linalg.lstsq(np.column_stack((u, np.ones(len(u)))), p[ort], rcond=None)[0]
        d = a[:2, 1] / np.linalg.norm(a[:2, 1])
        u = np.column_stack((u @ [d[1], -d[0]], u @ d))
        u = (u - u.min(0)) / np.ptp(u, axis=0).max()
        aus[ecken] = [.004 + .5 * k, .004] + u * .992 * [min(1, .49 / np.ptp(u[:, 0]) / .992), 1]
    return aus, schleifen, n


def male(f, hand, q, finger, rechnen):
    """Farbe, Höhe in Millimetern und Rauheit. `q` Ort je Texel in Millimetern in den Handachsen, `finger` Anteil je Finger."""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    fein, mittel, grob = wolken(q / 2.4, 3, 1), wolken(q / 9, 3, 2), wolken(q / 28, 2, 3)
    n = np.gradient(q, axis=1), -np.gradient(q, axis=0)
    n = np.cross(n[0], n[1])
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    ruecken = stufe(-.25, .45, n[..., 0])
    flaeche_ = 1 - ruecken
    rot, hoehe, nagel, dreck, mond = .12 * grob + .10 * mittel + .05 * fein, .012 * fein, 0., 0., 0.
    welche = finger.argmax(-1)
    drin = finger.max(-1)
    gelenk = hand.lege(hand.gelenk.reshape(-1, 3), LAENGE).reshape(5, 4, 3) * 1000
    for k in range(5):
        g, hier = gelenk[k], (welche == k) * stufe(.25, .6, drin)
        for i in range(3):
            r = g[i + 1] - g[i]
            r /= np.linalg.norm(r)
            entlang = (q - g[i]) @ r
            if i:
                # Querfalten: am Rücken ein Bündel über dem Knöchel, innen zwei scharfe Furchen.
                wellig = entlang + 1.2 * mittel + .5 * fein
                bund = sum(glocke(wellig - o, .42) * w for o, w in ((-4.2, .5), (-2.5, .8), (-.9, 1.), (.8, 1.), (2.5, .75), (4.1, .45)))
                hoehe = hoehe - hier * ruecken * .17 * bund * (1 if i == 1 else .6) * (.8 + .4 * mittel)
                innen = glocke(wellig - 1.1, .55) + .8 * glocke(wellig + 1.3, .5) * (i == 1)
                hoehe = hoehe - hier * flaeche_ * .22 * innen
                dreck = dreck + hier * (.35 * ruecken * bund + .8 * flaeche_ * innen)
                rot = rot + hier * ruecken * .34 * glocke(entlang, 8)
            elif k:
                rot = rot + .30 * ruecken * glocke(np.linalg.norm(q - g[0] - [6, 0, 0], axis=-1), 11)
                wellig = entlang - 17 + 1.1 * mittel
                hoehe = hoehe - hier * flaeche_ * .2 * glocke(wellig, .6)
        rot = rot + hier * .32 * stufe(-14, 0, (q - g[3]) @ r)
        # Nagel: gerundetes Rechteck auf der Oberseite des Endglieds.
        breit, lang = NAGEL[k]
        seit = np.array([0, 0, 1.]) - r[2] * r if k else np.array([.62, 0, .78]) - np.dot([.62, 0, .78], r) * r
        if not k:
            seit = np.cross(r, hand_oben(hand, k))
        seit /= np.linalg.norm(seit)
        oben = np.cross(seit, r)
        oben = oben if oben @ hand_oben(hand, k) > 0 else -oben
        a, b, c = (q - g[3]) @ r, (q - g[3]) @ seit, n @ oben
        laengs = (a + lang * .5 - .6) / (lang * .5)
        rund = np.abs(laengs) ** 3.2 * (1 - .25 * (laengs < 0)) + np.abs(b / breit) ** 3
        feld = hier * stufe(.05, .35, c)
        n_hier = feld * (1 - stufe(.86, 1.02, rund + .03 * mittel))
        nagel = np.maximum(nagel, n_hier)
        # Nagelwall, Nagelhaut und der Trauerrand der Arbeit.
        hoehe = hoehe + feld * (.30 * glocke(rund - 1.22, .16) - .34 * glocke(rund - 1.0, .09))
        dreck = dreck + feld * (1.1 * glocke(rund - 1.0, .10) + 1.5 * n_hier * stufe(.78, .95, laengs))
        mond = mond + n_hier * (1 - stufe(-.72, -.5, laengs + .22 * (b / breit) ** 2))
        hoehe = hoehe + n_hier * (.02 * np.sin(b * 5.5 + mittel))
    # Handfläche: Lebenslinie, Kopflinie, Herzlinie.
    haupt = (1 - stufe(.3, .6, drin)) * flaeche_
    t = np.clip((z + 40) / 80, 0, 1)
    for linie, staerke in ((-66 + 26 * t ** 2 - 14 * (1 - t), .9), (-50 - 14 * t + 6 * np.sin(t * 3), .75)):
        zug = glocke(y - linie + 1.5 * mittel, .8) * stufe(-40, -26, z) * stufe(36, 22, z)
        hoehe, dreck = hoehe - haupt * .28 * staerke * zug, dreck + haupt * .5 * zug
    bogen = glocke(np.hypot(y + 26, z - 40) - 33 + 1.4 * mittel, .9) * stufe(-66, -56, y) * stufe(34, 24, z)
    hoehe, dreck = hoehe - haupt * .32 * bogen, dreck + haupt * .5 * bogen
    # Handrücken: Sehnen zu den Knöcheln, dazwischen Adern.
    wurzel = np.array([0, 0, 0.])
    sehne = ader = 0.
    for k in range(1, 5):
        g = gelenk[k][0]
        s = np.clip(((q - wurzel) @ g) / (g @ g), 0, 1.1)
        quer = np.linalg.norm((q - s[..., None] * g)[..., 1:], axis=-1)
        sehne = sehne + glocke(quer, 2.6) * stufe(.25, .7, s) * (1 - stufe(1., 1.08, s))
    ader = np.clip(1 - np.abs(rauschen(np.stack((x * 0, y / 34, z / 15), -1) + .35 * mittel[..., None], 21)) * 3.6, 0, 1) * stufe(12, -10, y) * stufe(-96, -76, y) + .8 * glocke(rauschen(q / 23, 9), .1) * stufe(-10, 20, y)
    ader = ader * ruecken * (1 - np.clip(sehne, 0, 1) * .5) * (1 - stufe(.2, .5, drin))
    hoehe = hoehe + ruecken * (.30 * sehne + .20 * ader)
    # Hautfelder: feines Netz aus Rauten.
    netz = np.minimum(np.abs(np.sin(y * 2.3 + z * 1.7 + 2.2 * mittel)), np.abs(np.sin(y * 2.0 - z * 2.1 + 2.2 * mittel)))
    hoehe = hoehe - (1 - nagel) * .035 * glocke(netz, .22)
    rot = rot + flaeche_ * (.18 + .25 * glocke(np.hypot(y + 45, z - 22), 16) + .12 * mittel) - .08 * ader
    braun = ruecken * (.30 + .10 * grob) * (1 - nagel) - .18 * flaeche_
    farbe = np.ones(q.shape, np.float32) * MITTE
    farbe *= np.exp(-rot[..., None] * np.array([.06, .55, .50]) - braun[..., None] * np.array([.24, .40, .55]))
    farbe *= np.exp(-ader[..., None] * np.array([.14, .10, .05]))
    rosa = np.array([.80, .66, .66]) * (1 - .1 * fein[..., None])
    farbe = farbe * (1 - .7 * nagel[..., None]) + rosa * .7 * nagel[..., None]
    farbe = farbe * (1 - .35 * np.clip(mond, 0, 1)[..., None]) + np.array([.86, .82, .82]) * .35 * np.clip(mond, 0, 1)[..., None]
    farbe *= np.exp(-np.clip(dreck, 0, 2)[..., None] * np.array([.52, .72, .85]) * (.8 + .4 * mittel[..., None]))
    flecke = stufe(.25, .7, wolken(q / 13, 3, 31))
    farbe *= np.exp(-.12 * flecke[..., None] * np.array([1, 1.2, 1.4]))
    rauheit = .60 + .05 * mittel + .05 * flaeche_ - .26 * nagel + .1 * np.clip(dreck, 0, 1)
    return farbe, hoehe, rauheit


def hand_oben(hand, k):
    """Richtung aus dem Nagel heraus in den Handachsen."""
    achse, richtung = hand.achsen(k)
    raus = np.cross(achse, richtung)
    raus = -raus if raus @ (hand.innen if k else hand.innen * .45 - hand.daumen) > 0 else raus
    return hand.lege(hand.wurzel + raus)


def verdeckung(p, n, dreiecke, strahlen=200, weit=.05):
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    baum = BVHTree.FromPolygons([Vector(v) for v in p], [list(map(int, d)) for d in dreiecke])
    i = np.arange(strahlen) + .5
    z, w = 1 - 2 * i / strahlen, i * np.pi * (1 + 5 ** .5)
    kugel = np.column_stack((np.sqrt(1 - z * z) * np.cos(w), np.sqrt(1 - z * z) * np.sin(w), z))
    aus = np.ones(len(p))
    for k in range(len(p)):
        c = kugel @ n[k]
        frei = [min(1, (baum.ray_cast(Vector(p[k] + n[k] * .0006), Vector(d), weit)[3] or weit) / weit) * m for d, m in zip(kugel[c > .05], c[c > .05])]
        aus[k] = sum(frei) / c[c > .05].sum()
    return aus


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("daten", type=Path, help="Ordner makehuman/data aus dem MakeHuman-Repo")
    a.add_argument("ausgabe", type=Path)
    a.add_argument("--rechnen", type=int, default=2048)
    a = a.parse_args()
    a.ausgabe.mkdir(parents=True, exist_ok=True)
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p = forme(a.daten)
    hand = Hand(a.daten, p)
    q = hand.lege(p, LAENGE)
    f = flaechen(a.daten, (p[:, 0] > 0) & (q[:, 1] < STULPE) & (np.linalg.norm(q, axis=1) < .26))
    ids = np.array(sorted({v for e in f for v in e}))
    nr = {v: i for i, v in enumerate(ids)}
    f = [[nr[v] for v in e] for e in f]
    lagen = [hand.lege(hand.beuge(name), LAENGE)[ids] for name in ("offen", "halb", "faust")]
    uv, schleifen, n = abwicklung(bpy, lagen[0], f)
    paare, dreiecke = {}, []
    for e, s in zip(f, schleifen):
        c = [paare.setdefault((v, tuple(np.round(uv[k], 5))), len(paare)) for v, k in zip(e, s)]
        dreiecke += [[c[0], c[k - 1], c[k]] for k in range(2, len(c))]
    punkt, ecke = np.array([v for v, _ in paare]), np.array([u for _, u in paare])
    dreiecke = np.array(dreiecke)
    # Verdeckung in der lockeren Haltung, so hängt die Hand meistens.
    locker = hand.lege(hand.beuge("locker"), LAENGE)[ids]
    ao = verdeckung(locker, n, punkt[dreiecke])
    fl = Flaeche(ecke, dreiecke, a.rechnen)
    farbe, hoehe, rauheit = male(fl, hand, fl.lege(q[ids][punkt] * 1000).astype(np.float64), fl.lege(hand.g.sum(2)[ids][punkt]), a.rechnen)
    n_ = verkleinere(normalkarte(hoehe * 2.2, fl.lege(q[ids][punkt] * 1000)), GROESSE)
    n_ /= np.linalg.norm(n_, axis=-1, keepdims=True)
    speichere(srgb(verkleinere(farbe, GROESSE)), a.ausgabe / "hand_farbe.webp", 86)
    speichere(n_ * .5 + .5, a.ausgabe / "hand_normal.webp", 74)
    zu = verkleinere(fl.lege(ao[punkt])[..., None], GROESSE // 2)
    speichere(np.concatenate((zu, verkleinere(rauheit[..., None], GROESSE // 2), zu * 0), -1), a.ausgabe / "hand_orm.webp", 78)
    daten = {"punkt": b64(punkt, "<u2"), "uv": b64(np.rint(ecke * 65535), "<u2"), "dreieck": b64(dreiecke, "<u2")}
    for name, lage in zip(("offen", "halb", "faust"), lagen):
        daten[name] = b64(np.rint(lage * 1e5), "<i2")
    (a.ausgabe / "hand.js").write_text("// Linke Hand nach MakeHuman hm08 (CC0), erzeugt von werkstatt/figuren/haende.py. Nicht von Hand ändern.\nconst HAND=" + json.dumps(daten, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(len(ids), "Punkte", len(paare), "Ecken", len(dreiecke), "Dreiecke")


if __name__ == "__main__":
    main()
