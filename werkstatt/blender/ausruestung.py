"""Baut Ausrüstung und Habe der Tasche mit Blender: ausruestung.json, einen gemeinsamen Kartensatz und die Bildtafel.

Maße in Metern, z nach oben. Was in die Hand kommt, hat seinen Ursprung dort, wo die Faust greift.
Schneiden zeigen nach -y (im Spiel +z). Alle Netze teilen sich drei Karten, damit die Ladegröße klein bleibt.
Die Reihenfolge in TAFEL ist die Reihenfolge der Bilder und steht in ausruestung.json.
"""

import argparse
import base64
import json
import math
import sys
import warnings
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[2]
PI, TAU = math.pi, 2 * math.pi
BILD, SPALTEN = 192, 7
RNG = np.random.RandomState


def rauschen(p, saat=0):
    """Weiches Rauschen aus wenigen Wellen, je Punkt ein Wert um 0."""
    zufall, p = RNG(saat), np.asarray(p, float)
    summe = np.zeros(len(p))
    for k in range(6):
        richtung = zufall.normal(size=3)
        summe += np.sin(p @ (richtung / np.linalg.norm(richtung)) * (1 + k * .7) + zufall.uniform(0, TAU)) / (1 + k * .5)
    return summe / 2.6


# --- Formen: jede liefert (Punkte, Flächen) ---------------------------------------------------

def drehform(profil, n=24, stauch=1., rund=0):
    """Profil [(Radius, Höhe)] um z. Radius 0 schließt die Form. rund schneidet so oft die Ecken des Profils ab."""
    for _ in range(rund):
        q = np.array(profil, float)
        mitten = np.stack((q[:-1] * .75 + q[1:] * .25, q[:-1] * .25 + q[1:] * .75), 1).reshape(-1, 2)
        profil = np.concatenate((q[:1], mitten[1:-1], q[-1:]))
    punkte, ringe, flaechen = [], [], []
    for r, z in profil:
        if r <= 1e-6:
            ringe.append([len(punkte)] * n)
            punkte.append((0, 0, z))
        else:
            ringe.append(list(range(len(punkte), len(punkte) + n)))
            punkte += [(r * math.cos(TAU * i / n), r * stauch * math.sin(TAU * i / n), z) for i in range(n)]
    for a, b in zip(ringe, ringe[1:]):
        for i in range(n):
            j = (i + 1) % n
            f = list(dict.fromkeys((a[i], a[j], b[j], b[i])))
            if len(f) > 2:
                flaechen.append(f)
    return np.array(punkte, float), flaechen


def zug(schnitte):
    """Verbindet gleich lange Querschnitte der Reihe nach und schließt beide Enden."""
    n = len(schnitte[0])
    flaechen = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
                for k in range(len(schnitte) - 1) for i in range(n)]
    flaechen += [tuple(range(n))[::-1], tuple(range((len(schnitte) - 1) * n, len(schnitte) * n))]
    return np.concatenate([np.asarray(s, float) for s in schnitte]), flaechen


def rohr(weg, radien, n=10, flach=1.):
    """Rundholz, Draht oder Riemen (flach < 1) entlang eines Wegs."""
    weg = np.asarray(weg, float)
    radien = np.broadcast_to(radien, len(weg))
    richtung = np.gradient(weg, axis=0)
    richtung /= np.linalg.norm(richtung, axis=1)[:, None]
    quer = np.cross(richtung[0], (0, 1, 0) if abs(richtung[0][1]) < .9 else (1, 0, 0))
    schnitte = []
    for p, d, r in zip(weg, richtung, radien):
        quer = quer - d * (quer @ d)
        quer /= np.linalg.norm(quer)
        hoch = np.cross(d, quer)
        schnitte.append([p + r * (math.cos(TAU * i / n) * hoch + flach * math.sin(TAU * i / n) * quer) for i in range(n)])
    return zug([s[::-1] for s in schnitte])


def klinge(stationen, dick):
    """Einschneidige Klinge: (z, Rücken y, Schneide y). Der Keilschliff beginnt auf einem Drittel."""
    schnitte = []
    for z, ruecken, schneide in stationen:
        d, m = dick / 2, ruecken + (schneide - ruecken) * .38
        schnitte.append([(-d, ruecken, z), (-d, m, z), (-.0004, schneide, z), (.0004, schneide, z), (d, m, z), (d, ruecken, z)])
    return zug(schnitte)


def quader(mitte, mass):
    x, y, z = np.array(mass) / 2
    p = [(sx * x, sy * y, sz * z) for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return np.array(p) + mitte, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def innen(p, u):
    """Je Punkt: liegt er im Vieleck u, Abstand zum Rand, nächster Randpunkt."""
    drin, best, nah = np.zeros(len(p), bool), np.full(len(p), np.inf), p.copy()
    for a, b in zip(u, np.roll(u, -1, 0)):
        d = b - a
        if d[1]:
            drin ^= ((a[1] > p[:, 1]) != (b[1] > p[:, 1])) & (p[:, 0] < d[0] * (p[:, 1] - a[1]) / d[1] + a[0])
        q = a + np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)[:, None] * d
        weit = np.linalg.norm(p - q, axis=1)
        m = weit < best
        best[m], nah[m] = weit[m], q[m]
    return drin, best, nah


def kissen(umriss, hoehe, n=90, falten=0., saat=0):
    """Flaches, gefülltes Stück über einem Umriss in x und z, etwa ein Hemd. Beide Seiten geschlossen."""
    u = np.array(umriss, float)
    tief, hoch = u.min(0), u.max(0)
    gx, gz = np.meshgrid(np.linspace(tief[0], hoch[0], n), np.linspace(tief[1], hoch[1], n), indexing="ij")
    p = np.stack((gx.ravel(), gz.ravel()), -1)
    drin, abstand, nah = innen(p, u)
    weite = (hoch - tief).max() / n * 1.5
    rand = ~drin & (abstand < weite)
    p[rand] = nah[rand]
    gueltig = (drin | rand).reshape(n, n)
    w = np.where(drin, np.minimum(abstand / .05, 1), 0)
    h = hoehe * np.sqrt(np.clip(w * (2 - w), 0, 1))
    p3 = np.stack((p[:, 0], np.zeros(len(p)), p[:, 1]), -1)
    welle = falten * rauschen(p3 * np.array((60, 1, 14)), saat) * w
    vorn, hinten = p3 + np.outer(-(h + welle), (0, 1, 0)), p3 + np.outer(h, (0, 1, 0))
    nr, flaechen = np.arange(n * n).reshape(n, n), []
    for i in range(n - 1):
        for j in range(n - 1):
            if gueltig[i:i + 2, j:j + 2].all():
                f = (nr[i, j], nr[i + 1, j], nr[i + 1, j + 1], nr[i, j + 1])
                flaechen += [f, tuple(k + n * n for k in f[::-1])]
    return np.concatenate((vorn, hinten)), flaechen


def blatt(start, richtung, laenge, breite, hoch=(0, 0, 1)):
    """Gewölbtes Blatt mit Dicke, als kleiner Zug."""
    d = np.array(richtung, float) / np.linalg.norm(richtung)
    quer = np.cross(d, hoch)
    quer /= np.linalg.norm(quer)
    n, schnitte = np.cross(quer, d), []
    for t in np.linspace(.0, 1, 8):
        b = breite / 2 * (math.sin(PI * min(1, t * 1.02 + .02)) ** .7 + .03)
        m = np.array(start) + d * laenge * t - n * laenge * .28 * t * t
        schnitte.append([m - quer * b + n * b * .35, m, m + quer * b + n * b * .35, m - n * .0006])
    return zug(schnitte)


# --- Werkstoffe -------------------------------------------------------------------------------

# hell, dunkel (sRGB), Frequenz, Streckung (x, y, z), Relief, Rauheit, Schärfe des Musters
STOFFE = {
    "esche": ("b08d5e", "6f5232", 55, (1, 1, .06), .25, .62, .5),
    "eiche": ("9a7448", "54381f", 60, (1, 1, .07), .35, .72, .6),
    "hasel": ("7c6244", "3d2c1c", 70, (1, 1, .35), .3, .75, .5),
    "weide": ("b3843f", "6d5a24", 60, (1, 1, .1), .2, .55, .5),
    "eisen": ("8e8d8a", "4b4845", 45, (1, 1, .5), .18, .42, .5),
    "schneide": ("aeb0ae", "7b7a76", 160, (1, 1, .05), .05, .28, .4),
    "rost": ("7d4a2a", "33241b", 90, (1, 1, 1), .8, .9, .7),
    "messing": ("b48a43", "6f4f22", 60, (1, 1, 1), .12, .36, .4),
    "leder": ("7a4d2b", "3f2614", 120, (1, 1, 1), .35, .68, .5),
    "horn": ("e0b56a", "a8742c", 22, (1, 1, .3), .05, .35, .5),
    "geweih": ("cbb48c", "7a5d3b", 70, (1, 1, .12), .6, .6, .6),
    "stroh": ("d8b767", "9b7630", 190, (1, 1, 1), .5, .82, .6),
    "leinen": ("cabd9d", "9d8f70", 260, (1, 1, 1), .35, .95, .5),
    "loden": ("59624a", "363d2c", 180, (1, 1, 1), .6, 1., .5),
    "blau": ("3e5a88", "22365c", 240, (1, 1, 1), .35, .93, .5),
    "sack": ("bda67d", "86704a", 260, (1, 1, 1), .55, .97, .5),
    "kruste": ("b9783a", "6b3a17", 24, (1, 1, 1), .5, .85, .8),
    "mehl": ("eadfc8", "c99a62", 34, (1, 1, 1), .4, .95, .8),
    "teig": ("d3a35c", "a9702f", 40, (1, 1, 1), .4, .8, .6),
    "zwetschge": ("5a2140", "2b0f22", 50, (1, 1, 1), .15, .3, .6),
    "apfel": ("b8402a", "b9a13c", 13, (1, 1, .35), .03, .34, .9),
    "minze": ("5d8a3c", "2f5324", 70, (1, 1, 1), .4, .6, .5),
    "bluete": ("b79ac9", "8562a0", 120, (1, 1, 1), .5, .8, .5),
    "ton": ("a9663f", "70402a", 34, (1, 1, .35), .2, .6, .5),
    "stein": ("a59c8b", "6b6457", 40, (1, 1, 1), .7, .93, .6),
    "wachs": ("e8d6a2", "c9ac68", 16, (1, 1, 1), .08, .45, .4),
    "wurzel": ("4b382b", "1f1712", 60, (1, 1, .3), .8, .95, .6),
    "altarleinen": ("ece6d6", "c9c0aa", 260, (1, 1, 1), .3, .95, .5),
    "borte": ("8c2f2a", "5a1a1c", 240, (1, 1, 1), .35, .93, .5),
    "salbei": ("93a582", "5f7355", 90, (1, 1, 1), .5, .8, .5),
    "rosmarin": ("55704a", "2c4030", 80, (1, 1, 1), .3, .7, .5),
    "birnholz": ("9c5f3c", "6a3a22", 70, (1, 1, .3), .1, .38, .5),
    "gefieder": ("2a3350", "12151f", 90, (1, 1, .2), .2, .4, .5),
    "gaensefahne": ("dbd4c2", "b9b09c", 90, (1, 1, .2), .2, .6, .5),
    "mark": ("efe6cf", "cdbf9d", 60, (1, 1, 1), .2, .7, .5),
    "vlies": ("efe7d6", "b9ab90", 75, (1, 1, 1), .8, .97, .5),
    "fell": ("a98f72", "7c654e", 130, (1, 1, 1), .3, .85, .5),
    "hirsch": ("b58958", "805a34", 110, (1, 1, 1), .3, .78, .5),
    "bluetenweiss": ("f3efe2", "cfc8ae", 260, (1, 1, 1), .4, .8, .5),
    "rinde": ("6f5c47", "2f251b", 70, (1, 1, .22), 1., .95, .6),
    "sud": ("4d4a20", "2a2a12", 30, (1, 1, 1), .05, .12, .5),
    "sandstein": ("b9a078", "75684f", 36, (1, 1, 1), .7, .94, .6),
    "silber": ("c6c1b4", "8d877a", 300, (1, 1, 1), .02, .34, .4),
}

# Anteil Metall im blauen Kanal der ORM-Karte. Was fehlt, ist keins.
METALL = {"eisen": .8, "schneide": .95, "messing": .9, "silber": .9}


def linear(hexfarbe):
    return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)
                 for v in (int(hexfarbe[i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1.,)


def werkstoff(bpy, name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    hell, dunkel, freq, streck, relief, rau, scharf = STOFFE[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    k, v = m.node_tree.nodes, m.node_tree.links
    bsdf, ort, dehnen = k["Principled BSDF"], k.new("ShaderNodeTexCoord"), k.new("ShaderNodeMapping")
    dehnen.inputs["Scale"].default_value = streck
    v.new(ort.outputs["Object"], dehnen.inputs["Vector"])
    fein, grob = k.new("ShaderNodeTexNoise"), k.new("ShaderNodeTexNoise")
    for knoten, f in ((fein, freq * 4), (grob, freq)):
        knoten.inputs["Scale"].default_value, knoten.inputs["Detail"].default_value = f, 5
        v.new(dehnen.outputs["Vector"], knoten.inputs["Vector"])
    summe = k.new("ShaderNodeMath")
    summe.operation, summe.inputs[1].default_value, summe.inputs[2].default_value = "MULTIPLY_ADD", .5, 0
    v.new(fein.outputs[0], summe.inputs[0])
    halb = k.new("ShaderNodeMath")
    halb.operation, halb.inputs[1].default_value = "MULTIPLY", .5
    v.new(grob.outputs[0], halb.inputs[0])
    v.new(halb.outputs[0], summe.inputs[2])
    rampe = k.new("ShaderNodeValToRGB")
    rand = .30 * (1 - scharf) + .02
    rampe.color_ramp.elements[0].position, rampe.color_ramp.elements[1].position = .5 - rand, .5 + rand
    rampe.color_ramp.elements[0].color, rampe.color_ramp.elements[1].color = linear(dunkel), linear(hell)
    v.new(summe.outputs[0], rampe.inputs[0])
    v.new(rampe.outputs[0], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rau
    stoss = k.new("ShaderNodeBump")
    stoss.inputs["Strength"].default_value, stoss.inputs["Distance"].default_value = min(1, relief * 1.6), .004
    v.new(summe.outputs[0], stoss.inputs["Height"])
    v.new(stoss.outputs[0], bsdf.inputs["Normal"])
    return m


# --- Gegenstände: Liste aus (Stoff, Form, Fase) ------------------------------------------------

def drall(n, r, tief, hoch, windungen, spiel=.0):
    t = np.linspace(0, 1, n)
    w = t * TAU * windungen
    return np.stack((r * np.cos(w), r * np.sin(w), tief + (hoch - tief) * t + spiel * np.sin(w)), -1)


def stange(tief, hoch, r0, r1, saat, stoff, krumm=.004, n=26, ecken=10):
    z = np.linspace(tief, hoch, n)
    weg = np.stack((krumm * np.sin(z * 4.1 + saat), krumm * np.sin(z * 3.3 + 2 * saat), z), -1)
    weg[:, :2] -= [np.interp(0, z, weg[:, k]) for k in (0, 1)]
    r = np.linspace(r0, r1, n) * (1 + .05 * RNG(saat).normal(size=n))
    return stoff, rohr(weg, r, ecken), 0


def wanderstab():
    teile = [stange(-1.08, .30, .0125, .0175, 3, "esche", .007)]
    teile.append(("esche", drehform([(0, .285), (.017, .289), (.024, .305), (.025, .322), (.018, .338), (0, .343)], 14), 0))
    teile.append(("eisen", drehform([(0, -1.16), (.004, -1.15), (.009, -1.12), (.0155, -1.09), (.016, -1.05), (.0135, -1.048)], 12), 0))
    teile.append(("leder", rohr(drall(64, .0165, -.07, .07, 8), .0052, 4, .6), 0))
    return teile


def messergriff(lang, stoff):
    """Zwei Griffschalen mit Nieten auf durchgehender Angel, von -lang bis knapp über die Faust."""
    teile, zs = [], np.linspace(-lang, .045, 9)
    for s in (-1, 1):
        schnitte = []
        for z in zs:
            t = (z + lang) / (lang + .045)
            b, y = .0135 + .0025 * math.cos(t * TAU) + .004 * (1 - t) ** 4, -.006 * (1 - t) ** 3
            schnitte.append([(s * .0022, y - b, z), (s * .0085, y - b * .75, z), (s * .0105, y, z), (s * .0085, y + b * .75, z), (s * .0022, y + b, z)][::s])
        teile.append((stoff, zug(schnitte), 0))
        for z in (-lang + .022, -lang / 2 + .02, .028):
            p, f = drehform([(.0032, 0), (.0032, .0112), (.002, .0122), (0, .0126)], 8)
            teile.append(("messing", (p[:, [2, 1, 0]] * (s, 1, 1) + (0, 0, z), f if s < 0 else [g[::-1] for g in f]), 0))
    teile.append(("eisen", quader((0, -.001, (.045 - lang) / 2), (.0044, .026, lang + .045)), 0))
    return teile


def bauernwehr():
    s = [(.045, .014, -.017), (.06, .0145, -.0195), (.16, .0145, -.0205), (.26, .0145, -.0205), (.31, .013, -.0185), (.345, .003, -.0145), (.37, -.0085, -.0105)]
    teile = messergriff(.085, "eiche")
    teile.append(("schneide", klinge(s, .0046), 0))
    teile.append(("eisen", quader((0, -.002, .048), (.017, .040, .007)), .0015))
    # Der Nagel schützt die Knöchel und steht rechts ab.
    teile.append(("eisen", rohr([(.004, 0, .050), (.022, 0, .051), (.036, 0, .056)], (.0045, .004, .0055), 8), 0))
    return teile


def wirtsmesser():
    s = [(.045, .009, -.0105), (.10, .0095, -.0125), (.17, .008, -.0115), (.215, .001, -.0065), (.232, -.0045, -.0055)]
    return messergriff(.075, "geweih") + [("schneide", klinge(s, .003), 0), ("messing", quader((0, -.001, .047), (.013, .026, .006)), .001)]


def beil():
    z = np.linspace(-.30, .17, 16)
    weg = np.stack((0 * z, .010 * np.sin((z + .3) * 9) - .006, z), -1)
    weg[:, 1] -= np.interp(0, z, weg[:, 1])
    teile = [("esche", rohr(weg, np.linspace(.0165, .0135, 16) + .004 * (z < -.27), 12, .68), 0)]
    y0 = float(weg[-3, 1])
    schnitte = []
    for y, tief, hoch, d in ((.030, .118, .160, .012), (.012, .116, .162, .0165), (-.016, .116, .162, .0165), (-.034, .112, .160, .010), (-.065, .096, .163, .0062), (-.098, .070, .170, .0032), (-.112, .062, .174, .0004)):
        schnitte.append([(-d, y0 + y, tief), (d, y0 + y, tief), (d, y0 + y, hoch), (-d, y0 + y, hoch)])
    teile.append(("eisen", zug(schnitte[:6]), .0012))
    teile.append(("schneide", zug([[(x * 1.02, y, q) for x, y, q in schnitte[5]], schnitte[6]]), 0))
    return teile


def spiess():
    teile = [stange(-1.12, .62, .0145, .0125, 5, "esche", .003, 30)]
    teile.append(("eisen", drehform([(.0132, .56), (.0145, .565), (.0145, .60), (.011, .66), (.009, .70)], 12), 0))
    schnitte = []
    for z, b, d in ((.69, .008, .008), (.715, .017, .0065), (.755, .0245, .006), (.80, .021, .0052), (.86, .0115, .0036), (.915, .0008, .0008)):
        schnitte.append([(-d, 0, z), (0, -b, z), (d, 0, z), (0, b, z)])
    teile.append(("schneide", zug(schnitte), 0))
    teile.append(("eisen", drehform([(0, -1.17), (.006, -1.15), (.015, -1.10), (.0158, -1.06)], 10), 0))
    for s in (-1, 1):
        teile.append(("eisen", quader((s * .0138, 0, .50), (.003, .011, .15)), .001))
    return teile


def hirtenstab():
    teile = [stange(-1.05, .42, .0125, .0155, 8, "hasel", .008)]
    w = np.linspace(0, PI * 1.32, 14)
    haken = [(0, 0, .40), (0, 0, .46)] + [(0, -.042 + .042 * math.cos(a), .50 + .045 * math.sin(a)) for a in w]
    teile.append(("eisen", rohr(haken, np.linspace(.0075, .0042, len(haken)), 8), 0))
    teile.append(("eisen", drehform([(.0165, .37), (.0175, .375), (.0175, .415), (.009, .43)], 12), 0))
    schaufel = [[(-b, -d, z), (b, -d, z), (b, d, z), (-b, d, z)][::-1] for z, b, d in ((-1.02, .016, .016), (-1.07, .017, .012), (-1.10, .026, .004), (-1.17, .030, .0025), (-1.19, .027, .0008))]
    teile.append(("eisen", zug(schaufel), .001))
    teile.append(("leder", rohr(drall(56, .0162, -.06, .06, 7), .005, 4, .6), 0))
    return teile


# Laterne: Der Ursprung liegt am Ring in der Faust. Die Hornscheiben sind ein eigenes Netz, weil sie leuchten.
def laterne():
    r, teile = .056, []
    teile.append(("eisen", drehform([(0, -.305), (r + .006, -.305), (r + .008, -.300), (r + .006, -.292), (r - .004, -.288), (0, -.288)], 20), 0))
    teile.append(("eisen", drehform([(r - .004, -.150), (r + .007, -.150), (r + .008, -.143), (r - .006, -.132), (.040, -.108), (.022, -.088), (.021, -.076), (.024, -.074), (.012, -.062), (0, -.058)], 20), 0))
    for i in range(4):
        a = TAU * (i + .5) / 4
        teile.append(("eisen", rohr([(r * math.cos(a), r * math.sin(a), z) for z in (-.292, -.22, -.147)], .0036, 6), 0))
    for z in (-.262, -.178):
        teile.append(("eisen", rohr([(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, TAU, 21)], .0018, 5), 0))
    a = np.linspace(0, TAU, 19)
    teile.append(("eisen", rohr(np.stack((.030 * np.sin(a), 0 * a, -.030 + .030 * np.cos(a)), -1), .0032, 7), 0))
    return teile


def laternenhorn():
    return [("horn", drehform([(.050, -.289), (.0525, -.22), (.050, -.149)], 20), 0)]


def strohhut():
    aussen = [(0, .118), (.045, .114), (.075, .100), (.090, .070), (.096, .020), (.100, .006), (.13, -.004), (.17, -.012), (.205, -.016)]
    innen = [(.206, -.020), (.17, -.016), (.13, -.008), (.099, .001), (.092, .018), (.086, .068), (.071, .096), (.043, .109), (0, .113)]
    p, f = drehform(aussen + innen, 40, 1.06)
    r, w = np.hypot(p[:, 0], p[:, 1]), np.arctan2(p[:, 1], p[:, 0])
    p[:, 2] += np.clip((r - .10) / .1, 0, 1) * (.012 * np.sin(2 * w + .6) + .006 * np.sin(3 * w)) + .0016 * np.sin(r * 520)
    p2, f2 = drehform([(.0955, .034), (.0985, .032), (.1005, .012), (.099, .008)], 40, 1.06)
    return [("stroh", (p, [g[::-1] for g in f]), 0), ("leder", (p2, [g[::-1] for g in f2]), 0)]


def lage(z, x, y, d, saat, n=18):
    """Eine gefaltete Stofflage: Polster mit runder Kante, leicht verzogen."""
    schnitte = []
    for t in np.linspace(-1, 1, n):
        e = (1 - abs(t) ** 14) ** .5
        schnitte.append([(x * t, y * s * (1 - .05 * abs(t) ** 6), z + d * h * max(e, .25)) for s, h in ((-1, -.3), (-.96, -.9), (0, -1), (.96, -.9), (1, -.3), (1, .3), (.96, .9), (.5, 1), (0, 1), (-.5, 1), (-.96, .9), (-1, .3))])
    p, f = zug(schnitte)
    p[:, 2] += d * .5 * rauschen(p * (14, 14, 0), saat)
    p[:, 0] += .006 * rauschen(p * (0, 20, 40), saat + 1)
    return p, f


def umhang():
    teile = [("loden", lage(.022 + i * .034, .17 - .005 * i, .12 - .004 * i, .019, 20 + i), 0) for i in range(4)]
    teile.append(("leder", rohr([(.03, -.123, .0), (.032, -.128, .07), (.03, -.10, .149), (.03, .10, .149), (.03, .124, .07), (.03, .122, 0)], .013, 6, .22), 0))
    p, f = drehform([(0, .006), (.012, .005), (.017, .001), (.017, -.003), (0, -.004)], 14)
    teile.append(("messing", (p[:, [0, 2, 1]] * (1, -1, 1) + (.031, -.131, .075), f), 0))
    return teile


def apfel():
    prof = [(0, .012), (.008, .006), (.020, .001), (.031, .010), (.037, .028), (.035, .046), (.026, .060), (.014, .063), (.006, .057), (0, .052)]
    p, f = drehform(prof, 22, rund=1)
    w = np.arctan2(p[:, 1], p[:, 0])
    p[:, :2] *= (1 + .025 * np.sin(5 * w) + .02 * np.sin(w))[:, None]
    return [("apfel", (p, f), 0), ("hasel", rohr([(0, 0, .050), (.001, 0, .064), (.006, .002, .076)], (.0014, .0012, .0019), 5), 0)]


# Nur für die Bildtafel. Diese Stücke kommen nicht als Netz ins Spiel.
def kittel():
    um = [(-.11, .34), (-.05, .325), (0, .315), (.05, .325), (.11, .34), (.21, .30), (.36, .10), (.29, .055), (.19, .17), (.20, -.10), (.225, -.36), (-.225, -.36), (-.20, -.10), (-.19, .17), (-.29, .055), (-.36, .10), (-.21, .30)]
    guertel = ("leder", rohr([(x, -.052 - .008 * math.cos(x * 7), -.045 - .012 * math.cos(x * 6)) for x in np.linspace(-.198, .198, 14)], .013, 8, .3), 0)
    schlitz = ("hasel", rohr([(.004, -.050, .305), (0, -.056, .25), (.003, -.056, .19)], .0028, 5), 0)
    return [("leinen", kissen(um, .045, 120, .010, 4), 0), guertel, schlitz]


def schuh(x0, dreh, saat):
    schnitte = []
    for y, b, h in ((.115, .020, .030), (.108, .030, .060), (.08, .034, .092), (.045, .034, .098), (.015, .035, .080), (-.03, .040, .060), (-.075, .043, .046), (-.115, .036, .034), (-.138, .020, .022)):
        n = 14
        schnitte.append([(b * math.cos(a), y, .004 + h / 2 + h / 2 * math.sin(a) * (1 if math.sin(a) > 0 else .98)) for a in np.linspace(0, TAU, n, endpoint=False)])
    form = zug([s[::-1] for s in schnitte])
    sohle = zug([[(b * 1.05, y, 0), (b * 1.05, y, .008), (-b * 1.05, y, .008), (-b * 1.05, y, 0)] for y, b in ((.118, .02), (.10, .032), (.03, .034), (-.05, .043), (-.10, .041), (-.143, .02))])
    a = np.linspace(0, TAU, 22)
    riemen = rohr(np.stack((.036 * np.cos(a), .060 + .047 * np.sin(a), .096 + .006 * np.sin(2 * a + saat)), -1), .006, 6, .5)
    knoten = rohr([(-.03, -.02, .085), (-.012, .004, .092), (.0, .012, .096), (.014, .004, .092), (.045, -.03, .07), (.06, -.06, .02)], .0035, 6)
    loch = drehform([(0, .0945), (.028, .0955)], 18, 1.3)
    c, s = math.cos(dreh), math.sin(dreh)
    def setze(form_):
        p, f = form_
        return np.stack((x0 + p[:, 0] * c - p[:, 1] * s, p[:, 0] * s + p[:, 1] * c, p[:, 2]), -1), f
    loch = (loch[0] + (0, .062, .004), [g[::-1] for g in loch[1]])
    return [("leder", setze(form), 0), ("wurzel", setze(sohle), 0), ("eiche", setze(riemen), 0), ("eiche", setze(knoten), 0), ("wurzel", setze(loch), 0)]


def bundschuhe():
    return schuh(-.055, .16, 1) + schuh(.058, -.22, 3)


def brotlaib():
    p, f = drehform([(0, 0), (.10, 0), (.135, .015), (.148, .045), (.135, .080), (.10, .108), (.05, .122), (0, .126)], 80, rund=2)
    p[:, 2] += .006 * rauschen(p * 30, 2) * (p[:, 2] > .02)
    teile = [("kruste", (p, f), 0)]
    for a in (.4, .4 + PI / 2):
        t = np.linspace(-1, 1, 15)
        weg = np.stack((.085 * t * math.cos(a), .085 * t * math.sin(a), .1235 - .030 * t * t), -1)
        teile.append(("mehl", rohr(weg, .013 * (1 - .75 * t * t) + .001, 8, .45), 0))
    return teile


def fladen():
    def keil(z0, z1, weit):
        rand = [(0, .10)] + [(weit * math.sin(a), .10 - weit * math.cos(a)) for a in np.linspace(-.42, .42, 9)]
        return zug([[(x, y, z) for x, y in rand] for z in (z0, z1)])
    teile = [("teig", keil(0, .022, .20), .004)]
    a = np.linspace(-.44, .44, 9)
    teile.append(("kruste", rohr(np.stack((.198 * np.sin(a), .10 - .198 * np.cos(a), .022 + 0 * a), -1), .013, 8), 0))
    for r, w in ((.055, 0), (.10, -.2), (.10, .2), (.15, -.29), (.15, 0), (.15, .29)):
        p, f = drehform([(0, -.004), (.017, 0), (.021, .005), (.015, .010), (.006, .009), (0, .0075)], 14, 1.35)
        c, s = math.cos(w), math.sin(w)
        p = np.stack((p[:, 0] * c - p[:, 1] * s + r * math.sin(w), p[:, 0] * s + p[:, 1] * c + .10 - r * math.cos(w), p[:, 2] + .024), -1)
        teile.append(("zwetschge", (p, f), 0))
    return teile


def krautstiel(saat, hoehe, laub, stoff="minze"):
    teile, z = [(stoff, rohr([(.006 * math.sin(3 * t + saat), 0, hoehe * t) for t in np.linspace(0, 1, 9)], .0028, 6), 0)], RNG(saat)
    for i, t in enumerate(np.linspace(.22, .95, laub)):
        for s in (0, PI):
            a = i * PI / 2 + s + z.uniform(-.2, .2)
            gross = .085 * (1.1 - .55 * t)
            teile.append((stoff, blatt((.006 * math.sin(3 * t + saat), 0, hoehe * t), (math.cos(a), math.sin(a), .55), gross, gross * .55), 0))
    return teile


def bachminze():
    teile = []
    for k, kipp in enumerate((-.32, 0, .34)):
        stiel = krautstiel(k + 1, .24 - .02 * k, 5)
        kugel, f = drehform([(0, -.012), (.010, -.008), (.014, 0), (.010, .009), (0, .013)], 24, rund=2)
        kugel = kugel * (1 + .16 * rauschen(kugel * 500, k))[:, None] + (.006 * math.sin(3 + k + 1), 0, .25 - .02 * k)
        c, s = math.cos(kipp), math.sin(kipp)
        for stoff, (p, g), fase in stiel + [("bluete", (kugel, f), 0)]:
            teile.append((stoff, (np.stack((p[:, 0] * c + p[:, 2] * s, p[:, 1] + .012 * k, p[:, 2] * c - p[:, 0] * s), -1), g), fase))
    return teile


def eichenkeil():
    p = [(-.03, -.022, 0), (.03, -.022, 0), (.03, .022, 0), (-.03, .022, 0), (-.028, -.0025, .15), (.028, -.0025, .15), (.028, .0025, .15), (-.028, .0025, .15)]
    return [("eiche", zug([p[:4], p[4:]]), .0025)]


def minzkrug():
    prof = [(0, 0), (.052, 0), (.060, .01), (.078, .06), (.080, .10), (.064, .145), (.048, .172), (.047, .19), (.055, .208), (.051, .210), (.043, .192), (.043, .172), (.05, .15), (0, .15)]
    henkel = rohr([(.046, 0, .19), (.082, 0, .192), (.106, 0, .165), (.108, 0, .125), (.095, 0, .09), (.078, 0, .075)], .0085, 9, .7)
    teile = [("ton", drehform(prof, 60, rund=2), 0), ("ton", henkel, 0)]
    for k in range(3):
        for stoff, (p, f), fase in krautstiel(k + 7, .12, 4):
            kipp = (k - 1) * .5
            c, s = math.cos(kipp), math.sin(kipp)
            teile.append((stoff, (np.stack((p[:, 0] * c + p[:, 2] * s, p[:, 1] + (k - 1) * .01, .165 + p[:, 2] * c - p[:, 0] * s), -1), f), fase))
    return teile


def leinen():
    teile = [("blau", lage(.014 + i * .022, .13 - .004 * i, .09 - .002 * i, .0125, 40 + i), 0) for i in range(5)]
    return teile + [("leinen", rohr([(0, -.092, 0), (0, -.096, .06), (0, -.075, .116), (0, .075, .116), (0, .095, .06)], .007, 6, .3), 0)]


def weidenruten():
    z, teile = RNG(4), []
    for _ in range(13):
        a, r, t = z.uniform(0, TAU), .017 * z.uniform(0, 1) ** .5, np.linspace(-1, 1, 12)
        auf = 1 + 1.6 * t * t
        weg = np.stack((r * math.cos(a) * auf + .02 * t * t * z.uniform(-1, 1), r * math.sin(a) * auf, .24 * t * z.uniform(.9, 1.1)), -1)
        teile.append(("weide", rohr(weg, np.linspace(.0045, .0022, 12), 6), 0))
    teile.append(("sack", rohr(drall(50, .0225, -.012, .012, 4), .0035, 5), 0))
    return teile


def mehlprobe():
    p, f = drehform([(0, 0), (.05, .002), (.066, .02), (.068, .05), (.055, .085), (.028, .108), (.018, .116), (.026, .128), (.040, .145), (.036, .147), (.018, .13), (0, .128)], 90, rund=2)
    w = np.arctan2(p[:, 1], p[:, 0])
    p[:, :2] *= (1 + (.03 + .10 * np.clip((p[:, 2] - .07) / .05, 0, 1)) * np.sin(9 * w + 3 * p[:, 2] * 20))[:, None]
    return [("sack", (p, f), 0), ("hasel", rohr(drall(40, .021, .113, .120, 3), .0028, 5), 0)]


def gewichtsstein():
    p, f = drehform([(0, 0), (.05, 0), (.062, .012), (.066, .045), (.058, .078), (.036, .092), (0, .095)], 60, rund=2)
    p *= (1 + .05 * rauschen(p * 45, 6))[:, None]
    a = np.linspace(0, TAU, 19)
    ring = rohr(np.stack((.024 * np.cos(a), 0 * a, .112 + .024 * np.sin(a)), -1), .0042, 7)
    marke = [("wurzel", rohr([(x0, -.0665 - .001, z0), (x1, -.0665 - .001, z1)], .0024, 5), 0) for x0, z0, x1, z1 in ((-.016, .03, .016, .062), (.016, .03, -.016, .062), (0, .026, 0, .066))]
    return [("stein", (p, f), 0), ("eisen", ring, 0)] + marke


def riemen():
    t = np.linspace(0, 1, 40)
    w = -.5 * PI + t * TAU * 1.12
    weg = np.stack(((.085 + .012 * t) * np.cos(w), .03 * t, .10 + (.085 + .012 * t) * np.sin(w)), -1)
    p, f = rohr(weg, .0035, 10)
    # Der Riemen ist in y breit und quer dazu dünn.
    p[:, 1] = np.repeat(weg[:, 1], 10) + (p[:, 1] - np.repeat(weg[:, 1], 10)) * 5.5
    rahmen = rohr([(-.024, -.024, 0), (.024, -.024, 0), (.024, .026, 0), (-.024, .026, 0), (-.024, -.024, 0)], .004, 7)
    dorn = rohr([(-.024, .001, .001), (.0, .001, .007), (.027, .001, .003)], .003, 6)
    return [("leder", (p, f), 0)] + [("eisen", (q + (.0, -.001, .009), g), 0) for q, g in (rahmen, dorn)]


def kerzen():
    teile = []
    for x, kipp, lang in ((-.017, -.05, 1.), (.017, .09, .93)):
        p, f = drehform([(0, 0), (.0155, 0), (.016, .004), (.0145, .10), (.0135, .19), (.012, .197), (.005, .194), (0, .192)], 18)
        p[:, :2] *= (1 + .03 * rauschen(p * 60, 9))[:, None]
        docht, g = rohr([(0, 0, .19), (.001, 0, .204), (.004, 0, .212)], .0014, 5)
        for stoff, q, h in (("wachs", p, f), ("wurzel", docht, g)):
            teile.append((stoff, (np.stack((q[:, 0] + x + q[:, 2] * lang * kipp, q[:, 1], q[:, 2] * lang), -1), h), 0))
    return teile


def burgnagel():
    schnitte = [[(x * r + .010 * math.sin(z * 14), y * r, z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for z, r in ((0, .0008), (.03, .0032), (.07, .0048), (.11, .0056), (.125, .006))]
    p, f = drehform([(0, .122), (.013, .121), (.016, .126), (.011, .134), (0, .137)], 7)
    return [("rost", zug(schnitte), .0006), ("rost", (p + (.0098, 0, 0), f), .0008)]


def beinwell():
    teile = []
    for a, l, r in ((0, .17, .013), (.55, .12, .009), (-.6, .13, .008)):
        t = np.linspace(0, 1, 10)
        teile.append(("wurzel", rohr(np.stack((math.sin(a) * l * t + .008 * np.sin(t * 7), .006 * np.sin(t * 5 + a), .02 - math.cos(a) * l * t), -1), r * (1 - .8 * t) + .001, 9), 0))
    teile.append(("mark", drehform([(0, .031), (.0085, .030), (.0115, .024)], 12), 0))
    for a, l in ((-.5, .13), (.1, .16), (.6, .12)):
        teile.append(("minze", blatt((.004 * a, .004, .02), (math.sin(a), -.15, math.cos(a)), l, l * .36, (0, 1, 0)), 0))
    return teile


def lammglocke():
    prof = [(0, .062), (.016, .060), (.024, .050), (.029, .02), (.035, 0), (.032, 0), (.026, .02), (.020, .048), (0, .054)]
    p, f = drehform(prof, 48, .8, 2)
    a = np.linspace(-.35 * PI, 1.35 * PI, 24)
    weg = np.stack((.050 * np.cos(a), 0 * a, .115 + .050 * np.sin(a)), -1)
    q, g = rohr(weg, .0028, 10)
    q[:, 1] *= 4.2
    buegel = rohr([(-.012, 0, .058), (-.010, 0, .072), (.010, 0, .072), (.012, 0, .058)], .003, 6)
    kloeppel = drehform([(0, -.012), (.006, -.008), (.006, -.002), (.002, .004), (.002, .05)], 10)
    return [("messing", (p, [h[::-1] for h in f]), 0), ("leder", (q, g), 0), ("eisen", buegel, 0), ("eisen", kloeppel, 0)]


def daubenbecher():
    teile, n = [], 12
    for i in range(n):
        a0, a1 = TAU * (i + .03) / n, TAU * (i + .97) / n
        schnitte = [[(r * k * math.cos(a), r * k * math.sin(a), z) for r_, a in ((1, a0), (1, a1), (.86, a1), (.86, a0)) for k in (r_,)] for z, r in ((0, .036), (.05, .040), (.105, .044))]
        teile.append(("eiche" if i % 3 == 0 else "esche", zug(schnitte), .0008))
    teile.append(("esche", drehform([(0, .008), (.034, .008), (.034, .014), (0, .014)], 20), 0))
    for z, r in ((.018, .0385), (.080, .0432)):
        for dz in (0, .0055):
            teile.append(("weide", rohr([(r * math.cos(a), r * math.sin(a), z + dz) for a in np.linspace(0, TAU, 33)], .0032, 6), 0))
    return teile


def altartuch():
    teile = [("altarleinen", lage(.010 + i * .017, .15 - .004 * i, .085 - .002 * i, .0095, 60 + i), 0) for i in range(4)]
    # Gewebter Streifen über der obersten Lage.
    return teile + [("borte", rohr([(x, -.090, .012), (x, -.092, .045), (x, -.070, .0735), (x, .070, .0735), (x, .090, .045)], .0075, 6, .25), 0) for x in (-.095, .095)]


def balken():
    # Ein handlanges Stück genügt fürs Bild: Kanten vom Beil, Stirnseite mit Zapfen.
    z = RNG(11)
    schnitte = []
    for t in np.linspace(0, .52, 14):
        r = .048 + z.uniform(-.002, .002, 4)
        schnitte.append([(-r[0], -r[1], t), (r[1], -r[2], t), (r[2], r[3], t), (-r[3], r[0], t)])
    return [("eiche", zug(schnitte), .004), ("eiche", quader((0, 0, .555), (.036, .070, .07)), .002)]


def kraeuterstrauss():
    teile = []
    for k, (kipp, tief) in enumerate(((-.42, .0), (-.2, .014), (0, -.012), (.22, .012), (.44, 0))):
        c, s = math.cos(kipp), math.sin(kipp)
        if k % 2:
            # Rosmarin: ein Stiel mit schmalen Nadeln.
            zweig, zufall = [("hasel", rohr([(0, 0, h) for h in np.linspace(0, .25, 6)], .0022, 6), 0)], RNG(k)
            for h in np.linspace(.08, .25, 26):
                a = zufall.uniform(0, TAU)
                zweig.append(("rosmarin", blatt((0, 0, h), (math.cos(a), math.sin(a), 1.1), .034, .0065), 0))
        else:
            zweig = krautstiel(k + 3, .24 - .015 * abs(k - 2), 5, "salbei")
        for stoff, (p, f), fase in zweig:
            h = p[:, 2] - .06
            teile.append((stoff, (np.stack((p[:, 0] * c + h * s, p[:, 1] + tief, h * c - p[:, 0] * s), -1), f), fase))
    return teile + [("leinen", rohr(drall(40, .017, -.008, .010, 3), .0035, 5), 0)]


def kreisel():
    koerper = drehform([(0, .004), (.005, .012), (.030, .048), (.036, .062), (.034, .070), (.010, .075), (.0065, .082), (.0055, .112), (.004, .116), (0, .117)], 48, rund=1)
    ringe = [("wurzel", rohr([(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, TAU, 41)], .0011, 5), 0) for z, r in ((.044, .0275), (.0665, .0355))]
    return [("eiche", koerper, 0), ("eisen", drehform([(0, 0), (.0025, .002), (.005, .013), (0, .014)], 12), 0)] + ringe


def rosenkranz():
    def weg(a):
        return np.array((.072 * math.cos(a), .004 * math.sin(5 * a), .086 * math.sin(a) * (1 - .10 * math.cos(2 * a))))

    teile = [("sack", rohr([weg(a) for a in np.linspace(0, TAU, 90)], .0011, 5), 0)]
    for i in range(44):
        r = .0058 if i % 11 == 0 else .0042
        kugel, f = drehform([(0, -r), (r * .7, -r * .7), (r, 0), (r * .7, r * .7), (0, r)], 14, rund=2)
        teile.append(("birnholz", (kugel + weg(-PI / 2 + TAU * i / 44), f), 0))
    teile.append(("sack", rohr([(0, 0, -.093), (0, 0, -.122)], .0012, 5), 0))
    teile += [("birnholz", quader((0, 0, -.148), (.007, .006, .054)), .001), ("birnholz", quader((0, 0, -.138), (.034, .006, .007)), .001)]
    return teile


def schwalbenfeder(lang=1, breit=1, stoff="gefieder"):
    def kiel(t):
        return np.array((.030 * t * t, 0, .20 * t)) * lang

    # Die Steuerfeder ist außen schmal und innen breit, an der Spitze läuft sie aus.
    teile = [("mark", rohr([kiel(t) for t in np.linspace(-.18, .97, 16)], np.linspace(.0021, .0005, 16) * lang, 7), 0)]
    for seite, breite in ((-1, .008 * breit), (1, .019 * breit)):
        schnitte = []
        for t in np.linspace(.08, 1, 30):
            b = breite * min(1, (t - .06) * 7) * (1 - t ** 5) + .0006
            m, aussen = kiel(t), kiel(t) + (seite * b, -.0015, b * .9)
            quer = [m + (0, -.0005, 0), aussen + (0, -.0002, 0), aussen + (0, .0002, 0), m + (0, .0005, 0)]
            schnitte.append(quer if seite > 0 else quer[::-1])
        teile.append((stoff, zug(schnitte), 0))
    return teile


def gaensefeder():
    return schwalbenfeder(1.4, 1.5, "gaensefahne")


def kugel(mitte, radien, rau=0., saat=0, dicht=60, n=28):
    """Ellipsoid mit Buckeln, etwa ein Büschel Wolle."""
    w = np.linspace(-PI / 2, PI / 2, max(6, n // 2))
    p, f = drehform([(math.cos(a) if abs(a) < PI / 2 - 1e-6 else 0, math.sin(a)) for a in w], n)
    p = p * np.array(radien)
    return p * (1 + rau * rauschen(p * dicht, saat))[:, None] + np.array(mitte), f


def lamm():
    # Steht quer im Bild und schaut nach -y. Das rechte Ohr ist schwarz.
    teile = [("vlies", kugel((0, .02, .30), (.105, .185, .118), .11, 3, 95, 72), 0), ("vlies", kugel((0, -.165, .405), (.058, .062, .075), .10, 4, 120, 48), 0), ("vlies", kugel((0, -.235, .515), (.038, .036, .028), .12, 5, 150, 32), 0), ("vlies", kugel((0, .215, .27), (.022, .026, .065), .12, 6, 130, 28), 0)]
    for x in (-.055, .055):
        for y in (-.095, .125):
            teile += [("fell", rohr([(x, y, .24), (x, y + .008, .15), (x, y - .004, .085), (x, y, .02)], (.024, .013, .0095, .011), 12), 0), ("wurzel", rohr([(x, y - .003, .026), (x, y - .006, .0)], (.0115, .0145), 10), .002)]
    teile += [("fell", kugel((0, -.255, .470), (.044, .062, .050)), 0), ("fell", kugel((0, -.312, .447), (.028, .042, .030)), 0), ("wurzel", kugel((0, -.350, .449), (.013, .008, .009)), 0)]
    for s in (-1, 1):
        teile += [("wurzel", kugel((s * .037, -.280, .484), (.007, .009, .009)), 0), ("wurzel" if s > 0 else "fell", blatt((s * .035, -.235, .490), (s, .1, -.32), .088, .044, (0, -1, .3)), 0)]
    a = np.linspace(0, TAU, 33)
    teile.append(("hirsch", rohr(np.stack((.064 * np.cos(a), -.185 + .066 * np.sin(a), .405 + .024 * np.sin(a)), -1), .011, 8, .45), 0))
    p, f = drehform([(0, .040), (.010, .038), (.016, .028), (.021, .004), (.024, 0), (0, .004)], 24, rund=1)
    return teile + [("messing", (p + (0, -.258, .335), f), 0)]


def floete():
    teile = [("esche", drehform([(.0045, -.14), (.0098, -.14), (.0105, -.13), (.0100, 0), (.0096, .12), (.0088, .142), (.0045, .142), (.0045, .11), (0, .11)], 28), 0)]
    # Grifflöcher, Aufschnitt und zwei eingeritzte Ringe.
    teile += [("wurzel", rohr([(0, -.0106, z), (0, -.006, z)], .0034, 12), 0) for z in (-.092, -.066, -.040, -.012, .014)]
    teile.append(("wurzel", quader((0, -.0085, .088), (.0085, .0035, .009)), 0))
    return teile + [("wurzel", rohr([(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, TAU, 33)], .0007, 5), 0) for z, r in ((-.118, .0103), (-.114, .0103), (.112, .0097), (.116, .0096))]


def hirschriemen():
    # Aufgerollt, das Ende hängt heraus. In y breit und quer dazu dünn.
    t = np.linspace(0, 1, 96)
    w, r = -.5 * PI - t * TAU * 2.6, .070 - .040 * t
    weg = np.stack((r * np.cos(w), .004 * np.sin(5 * t), r * np.sin(w)), -1)
    lose = np.array([(.150, .0, -.052), (.112, .0, -.060), (.075, .0, -.069), (.038, .0, -.0705)])
    weg = np.concatenate((lose, weg))
    p, f = rohr(weg, .0034, 10)
    p[:, 1] = np.repeat(weg[:, 1], 10) + (p[:, 1] - np.repeat(weg[:, 1], 10)) * 8
    loecher = [("wurzel", rohr([(x, y, z + .0052), (x, y, z - .004)], .0032, 9), 0) for x, z in ((.136, -.0545), (.112, -.060)) for y in (0,)]
    return [("hirsch", (p, f), 0)] + loecher


def kraut():
    teile = []
    for k, (kipp, tief) in enumerate(((-.34, .006), (-.12, -.010), (.10, .010), (.32, -.004))):
        c, s, h0 = math.cos(kipp), math.sin(kipp), .235 - .012 * abs(k - 1.5)
        zweig = krautstiel(k + 21, h0, 5, "salbei")
        for i in range(34):
            # Flacher Schirm aus kleinen weißen Körbchen.
            a, r = i * 2.4, .040 * math.sqrt(i / 34)
            m = (r * math.cos(a), r * math.sin(a), h0 + .012 - r * .22 + .002 * math.sin(i * 5))
            zweig += [("bluetenweiss", kugel(m, (.0058, .0058, .0042), .1, i, 300, 10), 0)]
            if i % 5 == 0:
                zweig.append(("salbei", rohr([(0, 0, h0 - .035), m], .0009, 5), 0))
        for stoff, (p, f), fase in zweig:
            h = p[:, 2] - .05
            teile.append((stoff, (np.stack((p[:, 0] * c + h * s, p[:, 1] + tief, h * c - p[:, 0] * s), -1), f), fase))
    teile.append(("sack", rohr(drall(40, .015, -.008, .008, 3), .003, 5), 0))
    # Drei gewölbte Stücke Eichenrinde davor.
    for k, (x, z, dreh, lang) in enumerate(((-.036, -.058, .30, .105), (.030, -.066, -.22, .12), (0, -.082, .9, .085))):
        zufall, schnitte = RNG(k + 5), []
        for t in np.linspace(-.5, .5, 9):
            b, aussen = np.linspace(-1, 1, 9), .022 * zufall.uniform(.86, 1.1)
            y = -.030 - .012 * k - .010 * (1 - b * b) - .003 * zufall.uniform(0, 1, 9)
            q = np.concatenate((np.stack((b * aussen, y, np.full(9, t * lang)), -1), np.stack((b * aussen, y + .006, np.full(9, t * lang)), -1)[::-1]))
            schnitte.append(np.stack((q[:, 0] * math.cos(dreh) + q[:, 2] * math.sin(dreh) + x, q[:, 1], q[:, 2] * math.cos(dreh) - q[:, 0] * math.sin(dreh) + z), -1))
        teile.append(("rinde", zug(schnitte), 0))
    return teile


def sud():
    prof = [(0, 0), (.046, 0), (.056, .008), (.082, .05), (.086, .085), (.070, .125), (.064, .138), (.074, .150), (.071, .153), (.059, .138), (.062, .122), (0, .122)]
    griff = rohr([(.066, 0, .142), (.098, 0, .146), (.118, 0, .122), (.112, 0, .092), (.084, 0, .072)], .0085, 9, .7)
    teile = [("ton", drehform(prof, 60, rund=2), 0), ("ton", griff, 0), ("sud", drehform([(0, .131), (.0615, .131), (.0615, .120), (0, .120)], 40), 0)]
    # Ein Holzlöffel lehnt am Rand, dazu ein paar Blüten im Sud.
    teile.append(("birnholz", rohr([(-.018, .012, .118), (-.050, .018, .168), (-.090, .026, .232)], (.0062, .0050, .0066), 9), 0))
    return teile + [("bluetenweiss", kugel((.034 * math.cos(a), .034 * math.sin(a), .132), (.006, .006, .0025), .1, i, 300, 10), 0) for i, a in enumerate((.3, 1.7, 3.6, 4.6, 5.5))]


def wolle():
    p, f = drehform([(0, 0), (.058, .002), (.076, .022), (.080, .055), (.070, .088), (.058, .104), (.066, .120), (.062, .121), (.052, .104), (0, .098)], 96, rund=2)
    w = np.arctan2(p[:, 1], p[:, 0])
    p[:, :2] *= (1 + (.02 + .06 * np.clip((p[:, 2] - .06) / .05, 0, 1)) * np.sin(10 * w + 40 * p[:, 2]))[:, None]
    teile = [("sack", (p, f), 0)]
    for k, (x, y, z, r) in enumerate(((0, 0, .132, .046), (-.030, -.022, .124, .032), (.032, -.016, .126, .033), (.004, .030, .130, .034), (.006, -.028, .140, .028))):
        teile.append(("vlies", kugel((x, y, z), (r, r, r * .85), .15, k + 8, 170, 48), 0))
    return teile


def grenzstein():
    schnitte, n = [], 40
    for t in np.linspace(0, 1, 26):
        kuppe = math.sqrt(max(0., 1 - max(0., (t - .74) / .26) ** 2)) * (1 - .10 * t) + .004
        ring = []
        for i in range(n):
            a = TAU * i / n
            c, s = math.cos(a), math.sin(a)
            e = (abs(c) ** 4.5 + abs(s) ** 4.5) ** (-1 / 4.5)
            ring.append((.105 * c * e * kuppe, .075 * s * e * kuppe, .46 * t))
        schnitte.append(ring)
    p, f = zug(schnitte)
    p[:, :2] *= (1 + .035 * rauschen(p * 26, 6) + .012 * rauschen(p * 90, 7))[:, None]
    # Das Kreuz ist eingehauen: dunkle Rillen dicht vor der Fläche.
    vorn = lambda x, z: p[np.argmin((p[:, 0] - x) ** 2 + (p[:, 2] - z) ** 2 + 9 * (p[:, 1] > 0)), 1] + .0015
    kreuz = [rohr([(x, vorn(x, z), z) for x, z in weg], .0052, 7) for weg in ([(0, z) for z in np.linspace(.22, .36, 8)], [(x, .305) for x in np.linspace(-.046, .046, 8)])]
    return [("sandstein", (p, f), 0)] + [("wurzel", k, 0) for k in kreuz]


def heller():
    teile = []
    for nr, (x, y, z, dreh) in enumerate(((-.0052, 0, .001, -.16), (.0062, .0025, -.0015, .3))):
        # Dünnes, nicht ganz rundes Silberblech mit Perlrand. Vorn die Hand, dahinter das Kreuz.
        p, f = drehform([(0, -.0005), (.0092, -.0005), (.0095, 0), (.0092, .0005), (0, .0005)], 48)
        p[:, :2] *= (1 + .018 * rauschen(p * 260, 3 + nr))[:, None]
        bild = [("silber", (np.stack((p[:, 0], p[:, 2], p[:, 1]), -1), [g[::-1] for g in f]), 0)]
        bild += [("silber", kugel((.0080 * math.cos(a), -.0006, .0080 * math.sin(a)), (.00042, .0004, .00042), 0, 0, 1, 10), 0) for a in np.linspace(0, TAU, 33)[:-1]]
        if nr == 0:
            bild.append(("silber", kugel((0, -.0006, -.0014), (.0023, .0005, .0026)), 0))
            for a, l in ((-.36, .0044), (-.12, .0053), (.10, .0054), (.34, .0046)):
                bild.append(("silber", rohr([(math.sin(a) * .0018, -.0007, -.0002), (math.sin(a) * l * 1.2, -.0007, math.cos(a) * l - .0002)], (.00055, .00042), 8), 0))
            bild += [("silber", rohr([(.0014, -.0007, -.0022), (.0038, -.0007, .0002)], (.0006, .00045), 8), 0), ("silber", rohr([(0, -.0006, -.0034), (0, -.0006, -.0062)], (.0015, .0017), 8, .4), 0)]
        else:
            bild += [("silber", rohr([(-.0055 * math.cos(a), -.0006, -.0055 * math.sin(a)), (.0055 * math.cos(a), -.0006, .0055 * math.sin(a))], .0006, 7), 0) for a in (PI / 4, -PI / 4)]
        c, s = math.cos(dreh), math.sin(dreh)
        teile += [(stoff, (np.stack((q[:, 0] * c + q[:, 2] * s + x, q[:, 1] + y, q[:, 2] * c - q[:, 0] * s + z), -1), g), fase) for stoff, (q, g), fase in bild]
    return teile


# Netze fürs Spiel. laternenhorn gehört zur Laterne und hat kein eigenes Bild.
NETZE = ("wanderstab", "bauernwehr", "wirtsmesser", "beil", "spiess", "hirtenstab", "laterne", "laternenhorn", "strohhut", "umhang", "apfel")
SCHAERFE = {"umhang": .45, "bauernwehr": 1.6, "wirtsmesser": 1.6, "beil": 1.5, "laterne": 1.3, "apfel": 1.4, "spiess": .8, "wanderstab": .8, "hirtenstab": .8, "strohhut": .9}
# Bild: Neigung im Bild, Drehung um z, Blick von oben (Grad), dazu wahlweise Ausschnitt (Mitte z, halbe Weite)
TAFEL = {
    "kittel": (0, 0, 0), "umhang": (0, 28, 32), "strohhut": (0, 20, 24), "bundschuhe": (0, -28, 34),
    "wanderstab": (38, 0, 5, .12, .25), "bauernwehr": (45, 62, 0), "beil": (32, 72, 0), "spiess": (38, 75, 0, .66, .30), "laterne": (0, 22, 14),
    "brotlaib": (0, 20, 36), "bachminze": (0, 0, 12), "eichenkeil": (50, 35, 10), "minzkrug": (0, -25, 14), "leinen": (0, 32, 34),
    "fladen": (0, 40, 44), "apfel": (0, 10, 16),
    "weidenruten": (50, 0, 8), "mehlprobe": (0, 0, 14), "gewichtsstein": (0, 24, 14), "riemen": (0, 24, 16), "kerzen": (18, 0, 12),
    "burgnagel": (48, 30, 6), "beinwell": (20, 0, 6), "lammglocke": (0, 26, 6), "daubenbecher": (0, 0, 28), "wirtsmesser": (45, 62, 0), "hirtenstab": (38, 90, 0, .36, .22),
    "altartuch": (0, 32, 34), "balken": (52, 30, 14), "kraeuterstrauss": (12, 0, 8), "kreisel": (22, 20, 18), "rosenkranz": (0, 12, 10), "schwalbenfeder": (32, 0, 6),
    "lamm": (0, 52, 14), "floete": (48, 14, 6), "hirschriemen": (0, 24, 18), "kraut": (0, 0, 8), "sud": (0, -20, 26), "wolle": (0, 12, 18), "grenzstein": (0, 24, 12), "heller": (0, 8, 6),
    "gaensefeder": (32, 0, 6),
}


def baue(bpy, name):
    """Alle Teile eines Gegenstands als ein Objekt mit einem Werkstoff je Teil."""
    import bmesh

    gesamt, stoffe = bmesh.new(), []
    for stoff, (punkte, flaechen), fase in globals()[name]():
        bm = bmesh.new()
        ecken = [bm.verts.new(p) for p in punkte]
        for f in flaechen:
            try:
                bm.faces.new([ecken[i] for i in f])
            except ValueError:
                pass  # doppelte Fläche an einer geschlossenen Spitze
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        if fase:
            bmesh.ops.bevel(bm, geom=[k for k in bm.edges if k.is_manifold and k.calc_face_angle(0) > .5], offset=fase, segments=2, affect="EDGES", profile=.6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if stoff not in stoffe:
            stoffe.append(stoff)
        for f in bm.faces:
            f.material_index, f.smooth = stoffe.index(stoff), True
        for k in bm.edges:
            k.smooth = k.calc_face_angle(0) < .75
        netz = bpy.data.meshes.new("teil")
        bm.to_mesh(netz)
        gesamt.from_mesh(netz)
        bm.free()
    netz = bpy.data.meshes.new(name)
    gesamt.to_mesh(netz)
    gesamt.free()
    for stoff in stoffe:
        netz.materials.append(werkstoff(bpy, stoff))
    objekt = bpy.data.objects.new(name, netz)
    bpy.context.scene.collection.objects.link(objekt)
    return objekt


def nur(bpy, objekt):
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = o is not objekt
            o.select_set(o is objekt)
    bpy.context.view_layer.objects.active = objekt


def lege_aus(bpy, objekte):
    """Ein gemeinsamer Kartensatz: gleiche Auflösung je Meter, alle Inseln in einem Quadrat."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objekte:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objekte[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    # Was man aus der Nähe in der Hand sieht, bekommt mehr Bildpunkte als ein gefalteter Umhang.
    for o in objekte:
        uv = o.data.uv_layers.active.data
        roh = np.empty(len(uv) * 2, np.float32)
        uv.foreach_get("uv", roh)
        uv.foreach_set("uv", roh * SCHAERFE.get(o.name, 1))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=.003, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")


def backe(bpy, objekte, groesse, ziel):
    szene = bpy.context.scene
    bilder = {}
    for art, (typ, proben, grund) in {"farbe": ("DIFFUSE", 8, (.4, .3, .2)), "normal": ("NORMAL", 8, (.5, .5, 1)), "ao": ("AO", 48, (1, 1, 1)), "rauheit": ("ROUGHNESS", 1, (.8, .8, .8)), "metall": ("ROUGHNESS", 1, (0, 0, 0))}.items():
        bild = bilder[art] = bpy.data.images.new(art, groesse, groesse, alpha=False)
        if art != "farbe":
            bild.colorspace_settings.name = "Non-Color"
        bild.pixels.foreach_set(np.tile(np.array((*grund, 1), np.float32), groesse * groesse))
        for m in bpy.data.materials:
            if m.name in STOFFE:
                k = m.node_tree.nodes.get("ziel") or m.node_tree.nodes.new("ShaderNodeTexImage")
                k.name, k.image = "ziel", bild
                m.node_tree.nodes.active = k
                # Metall hat keinen eigenen Durchgang und geht deshalb über den der Rauheit.
                m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = METALL.get(m.name, 0) if art == "metall" else STOFFE[m.name][5]
        szene.cycles.samples = proben
        for o in objekte:
            nur(bpy, o)
            bpy.ops.object.bake(type=typ, margin=4, margin_type="EXTEND", use_clear=False, **({"pass_filter": {"COLOR"}} if art == "farbe" else {}))
    orm = np.zeros((groesse * groesse, 4), np.float32)
    for kanal, art in enumerate(("ao", "rauheit", "metall")):
        roh = np.empty(groesse * groesse * 4, np.float32)
        bilder[art].pixels.foreach_get(roh)
        orm[:, kanal] = roh[::4]
    orm[:, 3] = 1
    bild = bpy.data.images.new("orm", groesse, groesse, alpha=False)
    bild.colorspace_settings.name = "Non-Color"
    bild.pixels.foreach_set(orm.ravel())
    for name, werte in STOFFE.items():
        if name in bpy.data.materials:
            bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = werte[5]
    for art, quelle, guete in (("farbe", bilder["farbe"], 88), ("normal", bilder["normal"], 74), ("orm", bild, 80)):
        quelle.filepath_raw, quelle.file_format = str(ziel / f"ausruestung_{art}.webp"), "WEBP"
        quelle.save(quality=guete)


def packe(objekt):
    """Wie MODELS in data/formen.js, geteilt durch 1 m statt durch die Höhe. Achsen: Spiel (x, y, z) = Blender (x, z, -y)."""
    netz = objekt.data
    netz.calc_loop_triangles()
    uv, ecken, nummern, index = netz.uv_layers.active.data, [], {}, []
    for dreieck in netz.loop_triangles:
        for li in dreieck.loops:
            o, n, (u, v) = netz.vertices[netz.loops[li].vertex_index].co, netz.corner_normals[li].vector, uv[li].uv
            e = tuple(round(w * 1e4) for w in (o.x, o.z, -o.y, n.x, n.z, -n.y)) + (round(u * 4096), round((1 - v) * 4096))
            index.append(nummern.setdefault(e, len(ecken)))
            if index[-1] == len(ecken):
                ecken.append(e)
    b64 = lambda werte, art: base64.b64encode(np.array(werte, art).tobytes()).decode("ascii")
    print(f"  {objekt.name}: {len(ecken)} Ecken, {len(index) // 3} Dreiecke", flush=True)
    return [b64(ecken, "<i2"), b64(index, "<u2")]


def male_tafel(bpy, objekte, ziel):
    """Rendert jeden Gegenstand vor durchsichtigem Grund und setzt die Bilder zu einer Tafel zusammen."""
    from mathutils import Matrix, Vector

    szene = bpy.context.scene
    szene.render.resolution_x = szene.render.resolution_y = BILD
    szene.render.resolution_percentage, szene.render.film_transparent = 100, True
    szene.render.image_settings.file_format, szene.render.image_settings.color_mode = "PNG", "RGBA"
    szene.cycles.samples, szene.cycles.use_denoising = 48, True
    szene.view_settings.view_transform = "AgX"
    szene.view_settings.look = "AgX - Medium High Contrast"
    szene.view_settings.exposure = .55
    welt = bpy.data.worlds.new("Stube")
    szene.world, welt.use_nodes = welt, True
    welt.node_tree.nodes["Background"].inputs[0].default_value = (.55, .60, .72, 1)
    welt.node_tree.nodes["Background"].inputs[1].default_value = .55
    for ort, staerke, farbe in (((-.7, -1, 1.1), 4.2, (1, .86, .66)), ((1, .5, .6), 2.0, (.7, .8, 1))):
        licht = bpy.data.lights.new("Licht", "SUN")
        licht.energy, licht.color, licht.angle = staerke, farbe, .2
        lampe = bpy.data.objects.new("Licht", licht)
        lampe.rotation_euler = (-Vector(ort)).to_track_quat("-Z", "Y").to_euler()
        szene.collection.objects.link(lampe)
    kamera = bpy.data.cameras.new("Kamera")
    kamera.type = "ORTHO"
    auge = szene.camera = bpy.data.objects.new("Kamera", kamera)
    auge.location, auge.rotation_euler = (0, -4, 0), (PI / 2, 0, 0)
    kamera.clip_start = .01
    szene.collection.objects.link(auge)

    zeilen = math.ceil(len(TAFEL) / SPALTEN)
    tafel = np.zeros((zeilen * BILD, SPALTEN * BILD, 4), np.float32)
    for nr, (name, (kipp, dreh, oben, *ausschnitt)) in enumerate(TAFEL.items()):
        o = objekte[name]
        nur(bpy, o)
        horn = objekte["laternenhorn"]
        horn.hide_render = name != "laterne"
        blick = Matrix.Rotation(math.radians(kipp), 4, "Y") @ Matrix.Rotation(math.radians(oben), 4, "X") @ Matrix.Rotation(math.radians(dreh), 4, "Z")
        orte = [blick @ v.co for v in o.data.vertices]
        if ausschnitt:
            mitte, weite = blick @ Vector((0, 0, ausschnitt[0])), ausschnitt[1] * 2
        else:
            tief, hoch = (Vector(f(p[i] for p in orte) for i in range(3)) for f in (min, max))
            mitte, weite = (tief + hoch) / 2, max(hoch.x - tief.x, hoch.z - tief.z) * 1.12
        for teil in (o, horn):
            teil.matrix_world = Matrix.Translation(-mitte) @ blick
        kamera.ortho_scale = weite
        pfad = ziel / "bild.png"
        szene.render.filepath = str(pfad)
        bpy.ops.render.render(write_still=True)
        bild = bpy.data.images.load(str(pfad), check_existing=False)
        roh = np.empty(BILD * BILD * 4, np.float32)
        bild.pixels.foreach_get(roh)
        bpy.data.images.remove(bild)
        zeile, spalte = zeilen - 1 - nr // SPALTEN, nr % SPALTEN
        tafel[zeile * BILD:(zeile + 1) * BILD, spalte * BILD:(spalte + 1) * BILD] = roh.reshape(BILD, BILD, 4)
        for teil in (o, horn):
            teil.matrix_world = Matrix.Identity(4)
        pfad.unlink()
    bild = bpy.data.images.new("tafel", SPALTEN * BILD, zeilen * BILD, alpha=True)
    bild.pixels.foreach_set(tafel.ravel())
    bild.filepath_raw, bild.file_format = str(ziel / "ausruestung_tafel.webp"), "WEBP"
    bild.save(quality=86)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ziel", type=Path, metavar="ZIEL", help="neuer Ordner außerhalb des Arbeitsbaums")
    parser.add_argument("--groesse", type=int, default=1024, metavar="PIXEL", help="Kantenlänge der Karten")
    args = parser.parse_args()
    ziel = args.ziel.resolve()
    if ziel.is_relative_to(REPO) or ziel.exists() and (not ziel.is_dir() or any(ziel.iterdir())):
        parser.exit(1, f"ausruestung.py: {args.ziel} liegt im Arbeitsbaum oder ist nicht leer\n")
    try:
        import bpy
    except ImportError as error:
        parser.exit(1, f"ausruestung.py benötigt Blender als Python-Modul ({error}), siehe werkstatt/blender/README.md\n")
    warnings.filterwarnings("ignore", ".*use_nodes", DeprecationWarning)
    ziel.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    szene = bpy.context.scene
    szene.render.engine, szene.cycles.device, szene.cycles.seed = "CYCLES", "CPU", 0
    szene.world = bpy.data.worlds.new("Welt")
    szene.world.light_settings.distance = .12
    objekte = {name: baue(bpy, name) for name in dict.fromkeys((*NETZE, *TAFEL))}
    netze = [objekte[name] for name in NETZE]
    lege_aus(bpy, netze)
    daten = {name: packe(objekte[name]) for name in NETZE}
    backe(bpy, netze, args.groesse, ziel)
    male_tafel(bpy, objekte, ziel)
    with (ziel / "ausruestung.json").open("x", encoding="utf-8", newline="\n") as datei:
        datei.write(json.dumps({"spalten": SPALTEN, "bilder": list(TAFEL), "netze": daten}, separators=(",", ":")) + "\n")
    print(ziel / "ausruestung.json")


if __name__ == "__main__":
    main()
