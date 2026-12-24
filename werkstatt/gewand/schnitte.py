"""Schnitte der Kleidung um 1520. Jeder Teil ist ein eigenes Netz: Das Spiel stellt daraus die Trachten zusammen."""

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from leib import NAMEN
from form import augen  # noqa: E402  (den Pfad legt leib)
from naehen import aus_leib, feiner, feste, hindernis, netz, normalen, punkte, rock, setze, simuliere, wende_an

ARM = [NAMEN.index(n) for n in ("LeftArm", "LeftForeArm", "RightArm", "RightForeArm")]
HAND = [NAMEN.index(n) for n in ("LeftHand", "RightHand")]
FUSS = [NAMEN.index(n) for n in ("LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase")]
BEIN = [NAMEN.index(n) for n in ("LeftUpLeg", "LeftLeg", "RightUpLeg", "RightLeg")]
TIGHTS = ["helper-tights"]


def stufe(a, b, x):
    q = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return q * q * (3 - 2 * q)


def gewichte(o):
    g = np.zeros((len(o.data.vertices), 24))
    for v in o.data.vertices:
        for q in v.groups:
            name = o.vertex_groups[q.group].name
            if name.isdigit():
                g[v.index, int(name)] = q.weight
    return g


def glatter_rand(o, runden=90, wahl=None):
    """Glättet nur die offenen Kanten: Der Zuschnitt folgt sonst den Treppen der Vierecke."""
    zahl, nachbar = {}, {}
    for f in o.data.polygons:
        for k in f.edge_keys:
            zahl[k] = zahl.get(k, 0) + 1
    for (a, b), n in zahl.items():
        if n == 1:
            nachbar.setdefault(a, []).append(b)
            nachbar.setdefault(b, []).append(a)
    p = punkte(o)
    rand = [v for v, n in nachbar.items() if len(n) == 2 and (wahl is None or wahl(p[v]))]
    links, rechts = (np.array([nachbar[v][s] for v in rand], dtype=int) for s in (0, 1))
    for _ in range(runden):
        p[rand] = p[rand] * .4 + .3 * (p[links] + p[rechts])
    setze(o, p)
    return o


KANTENWEITE = .05


def merke_kante(o, wahl=None):
    """Abstand zum offenen Rand als Punktgruppe `kante`: 1 am Rand, 0 ab KANTENWEITE. Daraus malt das Spiel Besatz, Nähte und Abrieb."""
    zahl = {}
    for f in o.data.polygons:
        for k in f.edge_keys:
            zahl[k] = zahl.get(k, 0) + 1
    p = punkte(o)
    # Zwischen den Randpunkten mitmessen, sonst wellt sich der Abstand.
    rand = [p[a] + (p[b] - p[a]) * t for (a, b), n in zahl.items() if n == 1 for t in (0, .5)]
    if wahl:
        rand = [q for q in rand if wahl(q)]
    baum = KDTree(len(rand))
    for i, q in enumerate(rand):
        baum.insert(Vector(q), i)
    baum.balance()
    g = o.vertex_groups.new(name="kante")
    for i, q in enumerate(p):
        g.add([i], max(0., 1 - baum.find(Vector(q))[2] / KANTENWEITE), "REPLACE")
    return o


def saum(o, dicke=.0035, rand=None):
    """Umgeschlagene Kante: ein schmaler Steg nach innen an jedem offenen Rand."""
    merke_kante(o, rand)
    s = o.modifiers.new("saum", "SOLIDIFY")
    s.thickness, s.offset, s.use_rim, s.use_rim_only = dicke, -1, True, True
    return wende_an(o)


def ruhig(o, runden=2):
    """Nimmt einzelne herausgesprungene Punkte zurück, Falten bleiben."""
    s = o.modifiers.new("ruhig", "SMOOTH")
    s.factor, s.iterations = .5, runden
    return wende_an(o)


def aufgeblasen(o, abstand):
    setze(o, punkte(o) + normalen(o) * np.broadcast_to(abstand, (len(o.data.vertices),))[:, None])
    return o


def lege_unter(o, oben, tief=.004, kraft=None):
    """Drückt `o` unter das Netz `oben`, wo es darunterliegt. `kraft(p)` von 0 bis 1 begrenzt den Bereich."""
    p = punkte(o)
    baum = BVHTree.FromPolygons([Vector(q) for q in punkte(oben)], [tuple(f.vertices) for f in oben.data.polygons])
    for i in range(len(p)):
        k = 1. if kraft is None else kraft(p[i])
        if k <= 0:
            continue
        ort, normale, f, d = baum.find_nearest(Vector(p[i]), .05)
        if ort is None:
            continue
        weg = p[i] - np.array(ort)
        hoch = weg @ np.array(normale)
        # Neben dem Rand von `oben` liegt der nächste Punkt schräg, dort bleibt der Stoff frei.
        if hoch > -tief and np.linalg.norm(weg - hoch * np.array(normale)) < .003:
            p[i] -= np.array(normale) * (hoch + tief) * k
    setze(o, p)
    return o


def rohr(linie, dicke, seiten=6, zu=True):
    """Schnur entlang einer Linie aus Punkten."""
    q = np.asarray(linie, dtype=float)
    r = np.gradient(q, axis=0)
    r /= np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-9)
    a = np.cross(r, [0, 0, 1.])
    a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
    b = np.cross(r, a)
    w = np.linspace(0, 2 * np.pi, seiten, endpoint=False)
    p = [q[i] + dicke * (np.cos(v) * a[i] + np.sin(v) * b[i]) for i in range(len(q)) for v in w]
    f = [[i * seiten + j, i * seiten + (j + 1) % seiten, (i + 1) * seiten + (j + 1) % seiten, (i + 1) * seiten + j] for i in range(len(q) - 1) for j in range(seiten)]
    if zu:
        f += [list(range(seiten))[::-1], [(len(q) - 1) * seiten + j for j in range(seiten)]]
    return p, f


class Bund:
    """Umriss des Rumpfs auf einer Höhe, abgefragt nach dem Winkel (0 vorn)."""

    def __init__(self, leib, y, plus):
        p = leib.p[sorted(leib.grund.gruppen["helper-tights"])]
        p = p[(abs(p[:, 1] - y) < .03) & (abs(p[:, 0]) < .22)]
        self.y, self.plus, self.z = y, plus, (p[:, 2].min() + p[:, 2].max()) / 2
        w = np.arctan2(p[:, 0], p[:, 2] - self.z)
        r = np.hypot(p[:, 0], p[:, 2] - self.z)
        # Glatte Reihe statt einzelner Ecken.
        self.w = np.linspace(-np.pi, np.pi, 65)[:-1]
        k = np.exp(6 * (np.cos(self.w[:, None] - w[None]) - 1) * 6)
        self.r = (k * r).sum(1) / k.sum(1)

    def __call__(self, w, plus=0.):
        r = np.interp((w + np.pi) % (2 * np.pi) - np.pi, self.w, self.r, period=2 * np.pi) + self.plus + plus
        return np.array([r * np.sin(w), self.y, self.z + r * np.cos(w)])


def band(name, bund, hoehe, dicke, schraeg=0., seiten=72):
    """Gürtel oder Schürzenband: ein flacher, gerundeter Reif am Bund."""
    form = [(-1, -.4), (-1, .5), (-.6, 1), (.6, 1), (1, .5), (1, -.4)]
    p, f, m = [], [], len(form)
    for i in range(seiten):
        w = 2 * np.pi * i / seiten
        for y, r in form:
            q = bund(w, dicke * r)
            q[1] += y * hoehe / 2 + schraeg * np.cos(w)
            p.append(q)
    for i in range(seiten):
        k = (i + 1) % seiten
        f += [[i * m + j, i * m + j + 1, k * m + j + 1, k * m + j][::-1] for j in range(m - 1)]
    return netz(name, p, f)


def reif(leib, seite, von, nach, t, halb, weite, dicke=.004, seiten=28):
    """Bündchen quer um den Arm, `t` zwischen zwei Gelenken."""
    a, b = leib.gelenke[NAMEN.index(seite + von)], leib.gelenke[NAMEN.index(seite + nach)]
    d = (b - a) / np.linalg.norm(b - a)
    x = np.cross(d, [0, 0, 1.])
    x /= np.linalg.norm(x)
    y, m = np.cross(d, x), a + (b - a) * t
    nah = leib.p[sorted(leib.grund.gruppen["helper-tights"])]
    nah = nah[abs((nah - m) @ d) < .025]
    nah = nah[np.linalg.norm(nah - m, axis=1) < .09]
    m = m + ((nah - m).mean(0) - ((nah - m).mean(0) @ d) * d)
    r = np.linalg.norm((nah - m) - ((nah - m) @ d)[:, None] * d, axis=1).mean() + weite
    form = [(-1, -.5), (-1, .5), (-.5, 1), (.5, 1), (1, .5), (1, -.5)]
    p = [m + d * halb * s + (r + dicke * q) * (np.cos(w) * x + np.sin(w) * y) for w in np.linspace(0, 2 * np.pi, seiten, endpoint=False) for s, q in form]
    k = len(form)
    f = [[(i + 1) % seiten * k + j, (i + 1) % seiten * k + j + 1, i * k + j + 1, i * k + j] for i in range(seiten) for j in range(k - 1)]
    return p, f


def vereint(name, teile):
    p, f = [], []
    for q, g in teile:
        f += [[i + len(p) for i in e] for e in g]
        p += list(q)
    return netz(name, p, f)


class Schneider:
    def __init__(self, leib, art, seed=1520):
        self.leib, self.frau, self.rng = leib, art == "frau", np.random.default_rng(seed)
        k = 1.61 / 1.70 if self.frau else 1.
        self.taille = 1.0 if self.frau else 1.045
        self.hals, self.k = 1.40 if self.frau else 1.50, k
        self.wand = aus_leib("wand", leib, TIGHTS, lambda p, g: True)
        hindernis(self.wand)
        self.teile = {}

    # Grundformen
    def _handnah(self, p):
        return np.minimum(*(np.linalg.norm(p - self.leib.gelenke[j], axis=1) for j in HAND))

    def _oberteil(self, name, oben, unten, arm=None, fein=2):
        """Rumpf aus dem Grundmodell. `arm` ist das Gewicht, bis zu dem der Ärmel mitgeht: 1 lang, .5 ohne Ärmel."""
        o = aus_leib(name, self.leib, TIGHTS, lambda p, g: unten < p[:, 1].mean() and p[:, 1].max() < oben and (arm is None or g[:, ARM + HAND].sum(1).mean() < arm))
        return glatter_rand(feiner(o, fein))

    def _gerade(self, o, oben=None, unten=None, arm=None, vorn=None, armloch=None):
        """Schneidet an Ebenen ab: Halsloch, Bund, Ärmelende (von, nach, Anteil) und offene Vorderkante werden gerade."""
        ebenen = [(np.array([0, oben, 0.]), np.array([0, 1., 0]), lambda p, w: w < .5)] if oben else []
        if unten:
            ebenen.append((np.array([0, unten, 0.]), np.array([0, -1., 0]), lambda p, w: w < .5))
        for seite, s in (("Left", 1), ("Right", -1)):
            if arm:
                a, b = (self.leib.gelenke[NAMEN.index(seite + n)] for n in arm[:2])
                ebenen.append((a + (b - a) * arm[2], (b - a) / np.linalg.norm(b - a), lambda p, w, s=s: p[0] * s > 0 and w > .5))
            if armloch:
                a = self.leib.gelenke[NAMEN.index(seite + "Arm")]
                ebenen.append((a - np.array([s * armloch, 0, 0]), np.array([s * .99, -.12, 0]), lambda p, w, s=s, y=a[1] - .105: p[0] * s > .08 and p[1] > y))
            if vorn:
                # Als Paar (unten, oben) öffnet sich die Kante nach oben.
                eng, weit = vorn if isinstance(vorn, tuple) else (vorn, vorn)
                ebenen.append((np.array([s * eng, self.taille, 0.]), np.array([-s, (weit - eng) / .3, 0.]), lambda p, w, s=s: p[2] > .05 and p[0] * s > 0 and w < .3))
        for ort, normale, wahl in ebenen:
            w = gewichte(o)[:, ARM + HAND].sum(1)
            m = bmesh.new()
            m.from_mesh(o.data)
            f = [q for q in m.faces if wahl(q.calc_center_median(), np.mean([w[v.index] for v in q.verts]))]
            teile = list({v for q in f for v in q.verts}) + list({e for q in f for e in q.edges}) + f
            bmesh.ops.bisect_plane(m, geom=teile, dist=.0004, plane_co=ort, plane_no=normale, clear_outer=True)
            m.to_mesh(o.data)
            m.free()
        return o

    def _aermel(self, o, weit, eng, vorn=.07):
        """Bauscht die Ärmel und hält sie an Schulter und Handgelenk."""
        self._gerade(o, self.hals - .03, self.taille - .02, ("ForeArm", "Hand", .92))
        p, g = punkte(o), gewichte(o)
        w, d = g[:, ARM + HAND].sum(1), self._handnah(p)
        aufgeblasen(o, np.where(w > .5, np.minimum(eng, .006 + eng * stufe(.04, .1, d)), eng) + weit * stufe(.2, .9, w) * stufe(.05, .13, d))
        feste(o, np.clip((w < .35) * 1. + (d < vorn), 0, 1))
        return o

    def _buendchen(self, weite=.010, halb=.012):
        # Es reicht ein Stück den Arm hinauf, damit auch ein gestauchter Ärmel darin endet.
        return vereint("buendchen", [reif(self.leib, s, "ForeArm", "Hand", .88, halb + .007, weite, .005) for s in ("Left", "Right")])

    # Teile
    def hemd(self):
        o = self._aermel(self._oberteil("hemd", self.hals, self.taille - .06), .026, .006)
        simuliere([o], 45, shrink_min=-.08, bending_stiffness=.5, use_self_collision=True, self_distance_min=.004)
        ruhig(o)
        self.teile["hemd"] = verbinde([saum(o), self._buendchen()])

    def aermel(self):
        """Enge Wollärmel, am Ellenbogen gestaucht."""
        o = self._oberteil("aermel", self.hals - .02, self.taille - .05)
        o = self._aermel(o, .009, .013)
        simuliere([o], 40, shrink_min=-.07, bending_stiffness=1.2, use_self_collision=True, self_distance_min=.004)
        ruhig(o)
        self.teile["aermel"] = verbinde([saum(o), self._buendchen(.012, .016)])

    def mieder(self):
        """Geschnürtes Mieder: gerader Ausschnitt mit Trägern, vorn eine Handbreit offen über dem Hemd."""
        o = self._gerade(self._oberteil("mieder", 1.335, self.taille - .05, .62), 1.295, self.taille - .02, armloch=.022, vorn=(.011, .025))
        aufgeblasen(o, .017)
        # Das Mieder schnürt: Zwischen den Brüsten spannt der Stoff.
        p = punkte(o)
        s = np.exp(-(p[:, 0] / .05) ** 2) * stufe(1.05, 1.12, p[:, 1]) * stufe(1.27, 1.2, p[:, 1]) * (p[:, 2] > .05)
        p[:, 2] += .016 * s
        # Am Armloch liegt darunter der bauschige Ärmel, dort steht der Rand etwas ab.
        p += normalen(o) * (.006 * stufe(.09, .14, abs(p[:, 0])))[:, None]
        # Zwischen den Ösen zieht die Schnur den Rand in flache Bögen.
        vorn = (p[:, 2] > .05) * np.exp(-((abs(p[:, 0]) - .018) / .03) ** 2)
        p[:, 2] -= .0022 * vorn * np.cos((p[:, 1] - self.taille - .028) / self.OESE * 2 * np.pi)
        setze(o, p)
        self.teile["mieder"] = saum(glatter_rand(glatter_rand(o, 60, lambda q: abs(q[0]) > .1 and q[1] < 1.285), 4), .005, lambda q: q[1] > self.taille - .005 and (abs(q[0]) < .03 or q[1] > 1.285))
        for unten in ("hemd", "aermel"):
            if unten in self.teile:
                lege_unter(self.teile[unten], o, kraft=lambda q: float(stufe(.165, .125, abs(q[0]))))
        self._schnuerung(o)

    OESE = .031

    def _schnuerung(self, o):
        """Kreuzweise geführte Schnur mit Ösen, unten zur Schleife gebunden."""
        baum = BVHTree.FromPolygons([Vector(q) for q in punkte(o)], [tuple(f.vertices) for f in o.data.polygons])

        def auf(x, y, hoch=.003):
            treffer = baum.ray_cast(Vector((x, y, .4)), Vector((0, 0, -1)))
            return np.array([x, y, treffer[0].z + hoch]) if treffer[0] is not None and treffer[0].z > 0 else None

        reihen = int((1.272 - self.taille - .028) / self.OESE)
        halb = lambda y: .011 + .014 * (y - self.taille) / .3
        loch = [[auf(s * (halb(y) + .009), y) for s in (-1, 1)] for y in self.taille + .028 + np.arange(reihen + 1) * self.OESE]
        teile = []
        for i, paar in enumerate(loch):
            for q in paar:
                w = np.linspace(0, 2 * np.pi, 9)
                teile.append(rohr(np.column_stack((q[0] + .0040 * np.cos(w), q[1] + .0040 * np.sin(w), np.full(9, q[2] - .0012))), .0013, 5, False))
            if i < reihen:
                for k, (a, b) in enumerate(((paar[0], loch[i + 1][1]), (paar[1], loch[i + 1][0]))):
                    t = np.linspace(0, 1, 7)[:, None]
                    linie = a + (b - a) * t
                    linie[:, 2] += (.0016 + .0022 * k) * np.sin(np.pi * t[:, 0]) + .001
                    teile.append(rohr(linie, .0017))
        a, b = loch[0]
        t = np.linspace(0, 1, 7)[:, None]
        teile.append(rohr(a + (b - a) * t + [0, 0, .002], .0017))
        # Schleife mit zwei Bögen und zwei hängenden Enden.
        m = (a + b) / 2 + [0, -.002, .005]
        for s in (-1, 1):
            w = np.linspace(0, 2 * np.pi, 13)
            teile.append(rohr(m + np.column_stack((s * .015 * (1 - np.cos(w)), -.007 * np.sin(w) - .006 * (1 - np.cos(w)), .003 * np.sin(w / 2))), .0015))
            t = np.linspace(0, 1, 9)
            ende = m + np.column_stack((s * (.012 * t + .004 * np.sin(t * 5)), -.058 * t - .006 * (s > 0) * t, .010 * np.sin(t * 2.2)))
            teile.append(rohr(ende, .0015))
        teile.append(rohr(m + np.column_stack((np.linspace(-.004, .004, 4), np.zeros(4), np.full(4, .001))), .0034))
        self.teile["schnur"] = vereint("schnur", teile)

    def kragen(self):
        """Stehender Hemdkragen, in feine Falten gelegt, vorn einen Spalt offen."""
        koerper = aus_leib("halsform", self.leib, ["body"], lambda p, g: p[:, 1].mean() > self.hals - .15)
        baum = BVHTree.FromPolygons([Vector(q) for q in punkte(koerper)], [tuple(f.vertices) for f in koerper.data.polygons])
        bpy.data.objects.remove(koerper)
        a, b = (self.leib.gelenke[NAMEN.index(n)] for n in ("neck", "Head"))
        achse = (b - a) / np.linalg.norm(b - a)
        n, m, spalt = 132, 9, .16
        p, f = [], []
        for i in range(n):
            w = spalt + (2 * np.pi - 2 * spalt) * i / (n - 1)
            falte = np.sin(w * 33 + .8 * np.sin(5 * w))
            for j in range(m):
                t = j / (m - 1)
                mitte = a + achse * (-.034 + .066 * t) + [0, -.016 * np.cos(w) * (1 - t), 0]
                aussen = np.array([np.sin(w), 0, np.cos(w)])
                aussen -= achse * (aussen @ achse)
                aussen /= np.linalg.norm(aussen)
                treffer = baum.ray_cast(Vector(mitte), Vector(aussen), .2)
                r = treffer[3] if treffer[3] is not None else .06
                bauch = .006 + .012 * stufe(.45, 0, t) + .008 * stufe(.70, 1, t)
                p.append(mitte + aussen * (r + bauch + .0021 * falte * (.35 + .65 * abs(2 * t - .9))))
        for i in range(n - 1):
            f += [[i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1] for j in range(m - 1)]
        self.teile["kragen"] = saum(netz("kragen", p, f), .002)

    def rock(self):
        b = Bund(self.leib, self.taille, .013)
        r = rock("rock", b, .085, .20, 288, 44, 30, .017, self.rng)
        feste(r, (np.arange(len(r.data.vertices)) % 44 < 1) * 1.)
        simuliere([r], 55, bending_stiffness=1.6)
        self.teile["rock"] = saum(ruhig(r), .006)

    def schuerze(self):
        """Leinenschürze vor dem Rock, oben in kleine Falten gelegt."""
        h = bpy.data.objects["rock"]
        hindernis(h, .004)
        b, bogen = Bund(self.leib, self.taille - .005, .024), 1.75
        p, f, n, m = [], [], 90, 34
        for i in range(n):
            w = (i / (n - 1) - .5) * bogen
            a = b(w)
            aussen = np.array([np.sin(w), 0, np.cos(w)])
            for j in range(m):
                t = j / (m - 1)
                q = a + aussen * (.215 * stufe(0, .5, t) + .045 * t + .006 * np.sin(i / n * 2 * np.pi * 9 + .6 * np.sin(i * .13)) * (1 - .3 * t))
                q[1] = a[1] - .68 * t
                p.append(q)
        for i in range(n - 1):
            for j in range(m - 1):
                f.append([i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j])
        o = netz("schuerze", p, f)
        feste(o, (np.arange(n * m) % m < 1) * 1.)
        simuliere([o], 55, bending_stiffness=1.2, distance_min=.007)
        h.modifiers.clear()
        ruhig(o, 3)
        self.teile["schuerze"] = verbinde([saum(o), band("bund", Bund(self.leib, self.taille - .002, .022), .03, .003)])

    def guertel(self):
        """Riemen mit Schnalle, das Ende hängt vorn herunter."""
        y, plus = self.taille - (0 if self.frau else .005), .021 if self.frau else .040
        b = Bund(self.leib, y, plus)
        riemen = band("guertel", b, .034, .0035, -.006)
        # Das Riemenende steckt durch die Schnalle und fällt über den Schoß.
        w0, n, p, f = .10, 15, [], []
        for i in range(n):
            t = i / (n - 1)
            q = b(w0 - .30 * min(1, t * 2.2), .0065 + .004 * np.sin(np.pi * min(1, t * 2.2)) + (.030 if not self.frau else .02) * stufe(.45, 1, t))
            q[1] += -.006 - .115 * stufe(.38, 1, t) * t
            quer = np.array([np.sin(1.2 * stufe(.3, .6, t)), np.cos(1.2 * stufe(.3, .6, t)), 0]) * (.0135 if i < n - 1 else .004)
            p += [q - quer, q + quer]
        f = [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(n - 1)]
        ende = netz("ende", p, f)
        d = ende.modifiers.new("dick", "SOLIDIFY")
        d.thickness = .0028
        self.teile["guertel"] = verbinde([riemen, wende_an(ende)])
        m, teile = b(w0, .007) + [0, -.006, 0], []
        aussen = np.array([np.sin(w0), 0, np.cos(w0)])
        x = np.array([np.cos(w0), 0, -np.sin(w0)])
        w = np.linspace(0, 2 * np.pi, 21)
        rund = lambda v: np.sign(v) * abs(v) ** .55
        teile.append(rohr([m + x * .019 * rund(np.cos(v)) + np.array([0, .023 * rund(np.sin(v)), 0]) + aussen * .001 for v in w], .0026, 6, False))
        teile.append(rohr([m + x * v + aussen * h for v, h in ((-.019, .003), (-.006, .005), (.010, .005), (.021, .002))], .0017, 6))
        self.teile["schnalle"] = vereint("schnalle", teile)

    def beutel(self):
        """Gürteltasche aus Leder an der rechten Hüfte, mit Klappe und Knopf."""
        w0, b = -.92, Bund(self.leib, self.taille - .005, .044)
        baum = [BVHTree.FromPolygons([Vector(q) for q in punkte(o)], [tuple(f.vertices) for f in o.data.polygons]) for o in (self.teile["wams"], self.teile["kittel"])]
        aussen, x = np.array([np.sin(w0), 0, np.cos(w0)]), np.array([np.cos(w0), 0, -np.sin(w0)])
        achse = np.array([0, 0, b.z])

        def wand(u, y):
            ort = achse + x * u + aussen * .6 + [0, y, 0]
            z = [t[0] for t in (k.ray_cast(Vector(ort), Vector(-aussen), .6) for k in baum) if t[0] is not None]
            return max([(np.array(q) - achse) @ aussen for q in z], default=.2)

        breit, hoch, tief, oben = .058, .122, .036, self.taille - .030
        def schale(von, bis, plus, n=17, m=13):
            p, f = [], []
            for i in range(m):
                t = von + (bis - von) * i / (m - 1)
                halb = breit * (.80 + .20 * np.sin(np.pi * min(1, .15 + t))) * (1 - max(0, t - .8) ** 2 * 6) + plus
                y = oben - hoch * t
                for k in range(n):
                    v = np.pi * k / (n - 1)
                    c, s_ = -np.cos(v), np.sin(v)
                    u = halb * np.sign(c) * abs(c) ** .7
                    bauch = tief * (.35 + .65 * np.sin(np.pi * min(1, .1 + t * .75))) * (1 - max(0, t - .82) ** 2 * 22) + plus
                    p.append(achse + x * u + aussen * (wand(u * .5, y) + .002 + bauch * s_ ** .7) + [0, y, 0])
            f = [[i * n + k, (i + 1) * n + k, (i + 1) * n + k + 1, i * n + k + 1] for i in range(m - 1) for k in range(n - 1)]
            return p, f

        sack = saum(netz("sack", *schale(0, 1, 0)), .003)
        p, f = schale(-.03, .62, .0035, 17, 11)
        p = np.array(p)
        # Die Klappe endet als Bogen.
        for i in range(11):
            for k in range(17):
                p[i * 17 + k][1] += .030 * (i / 10) ** 2 * abs(1 - 2 * k / 16) ** 2
        klappe = saum(netz("klappe", p, f), .003)
        laschen = []
        for s in (-1, 1):
            u = s * .032
            r = wand(u, oben) + .012
            t = [achse + x * u + aussen * (r + d) + [0, oben + h, 0] for d, h in ((.012, -.006), (.012, .018), (.006, .050), (-.012, .054))]
            q = [e + x * k for e in t for k in (-.007, .007)]
            laschen.append((q, [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(3)]))
        self.teile["beutel"] = verbinde([sack, klappe, saum(vereint("laschen", laschen), .002)])
        # Der Knopf gehört zur Schnalle, beide sind aus Messing.
        y = oben - hoch * .53
        m = achse + aussen * (wand(0, y) + .002 + tief + .006) + [0, y, 0]
        ringe = [(1, -.003), (.9, .002), (.45, .005)]
        q = [m + (.0085 * c) * (np.cos(v) * x + np.sin(v) * np.array([0, 1, 0])) + aussen * h for c, h in ringe for v in np.linspace(0, 2 * np.pi, 12, endpoint=False)]
        f = [[i * 12 + j, i * 12 + (j + 1) % 12, (i + 1) * 12 + (j + 1) % 12, (i + 1) * 12 + j] for i in range(2) for j in range(12)] + [[24 + j for j in range(12)]]
        self.teile["knopf"] = netz("knopf", q, f)

    def beine(self):
        """Gestrickte oder genähte Hosen, an Knie und Knöchel in Falten."""
        oben = .42 if self.frau else self.taille + .02
        o = feiner(aus_leib("beine", self.leib, TIGHTS, lambda p, g: p[:, 1].mean() < oben and p[:, 1].min() > .055 and g[:, ARM + HAND].sum() < .1), 2)
        p = punkte(o)
        # Unter dem Schoß des Wamses liegt die Hose eng an, sonst sticht der Schenkel im Gang durch.
        weit = .006 if self.frau else .006 + .003 * stufe(.45, .6, p[:, 1]) - .008 * stufe(.80, .86, p[:, 1])
        aufgeblasen(o, weit)
        y = p[:, 1]
        feste(o, np.clip((y > oben - .05) * 1. + (y < .10) + (.5 * np.exp(-((y - .52) / .03) ** 2)), 0, 1))
        simuliere([o], 40, shrink_min=-.05, bending_stiffness=.7)
        self.teile["beine"] = ruhig(o)

    def schuhe(self):
        """Kuhmaulschuh: breite, stumpfe Spitze, flache Sohle, Riemen über dem Rist."""
        o = feiner(aus_leib("schuhe", self.leib, TIGHTS, lambda p, g: p[:, 1].mean() < .115), 2)
        aufgeblasen(o, .008)
        p = punkte(o)
        for s, a, b in ((1, 3, 4), (-1, 7, 8)):
            wahl = p[:, 0] * s > 0
            q = p[wahl]
            d = self.leib.gelenke[b] - self.leib.gelenke[a]
            d[1] = 0
            d /= np.linalg.norm(d)
            quer = np.array([d[2], 0, -d[0]])
            m = self.leib.gelenke[b]
            l, x = (q - m) @ d, (q - m) @ quer
            # Vorn breit, die Zehen verschwinden unter dem Leder.
            weit = 1 + .2 * stufe(-.03, .05, l)
            q = q + quer * (x * (weit - 1))[:, None]
            q[:, 1] = np.maximum(q[:, 1], 0) + .006 * stufe(.0, .05, l) * (q[:, 1] < .05)
            p[wahl] = q
        setze(o, p)
        s = o.modifiers.new("glatt", "SMOOTH")
        s.factor, s.iterations = .5, 5
        wende_an(o)
        p = punkte(o)
        p[:, 1] = np.where(p[:, 1] < .012, 0, p[:, 1])
        setze(o, p)
        # Die Sohle steht als Rand vor.
        n = normalen(o)
        p += n * [1, 0, 1] * (.0035 * stufe(.016, .008, p[:, 1]))[:, None]
        setze(o, p)
        self.teile["schuhe"] = saum(glatter_rand(o), .006)

    def wams(self):
        """Gestepptes Wams mit kurzem Schoß, vorn geknöpft."""
        o = self._oberteil("wams", self.hals - .02, self.taille - .02)
        o = self._aermel(o, .010, .017)
        simuliere([o], 40, shrink_min=-.06, bending_stiffness=2.2, use_self_collision=True, self_distance_min=.004)
        ruhig(o)
        r = rock("schoss", Bund(self.leib, self.taille - .005, .022), self.taille - .19, .075, 200, 16, 16, .007, self.rng, .05)
        feste(r, (np.arange(len(r.data.vertices)) % 16 < 1) * 1.)
        simuliere([r], 35, bending_stiffness=3.)
        p, f = [], []
        for i in range(9):
            y = self.taille + .03 + i * .042
            m = self._vorn(o, y) + np.array([0, 0, .003])
            e = [m + np.array([.0075 * np.cos(w) * c, .0075 * np.sin(w) * c, z]) for c, z in ((1, 0), (.8, .004), (.3, .006)) for w in np.linspace(0, 2 * np.pi, 10, endpoint=False)]
            n = len(p)
            p += e
            f += [[n + k * 10 + j, n + k * 10 + (j + 1) % 10, n + (k + 1) * 10 + (j + 1) % 10, n + (k + 1) * 10 + j] for k in range(2) for j in range(10)] + [[n + 20 + j for j in range(10)]]
        self.teile["wams"] = verbinde([saum(o), saum(r, .005), self._buendchen(.012, .02)])
        self.teile["knoepfe"] = netz("knoepfe", p, f)

    def talar(self):
        """Langes Gewand eines Geistlichen, geschnitten wie der Kittel, bis auf die Schuhe."""
        self.kittel("talar", .075, .20)

    def kittel(self, name="kittel", unten=.56, weite=.15):
        """Weiter Bauernkittel bis übers Knie, in der Taille gegürtet."""
        o = self._aermel(self._oberteil(name, self.hals - .015, self.taille - .01), .024, .018)
        p, g = punkte(o), gewichte(o)
        bausch = stufe(1.32, 1.12, p[:, 1]) * stufe(self.taille + .02, self.taille + .07, p[:, 1]) * (1 - stufe(.1, .5, g[:, ARM + HAND].sum(1)))
        aufgeblasen(o, .03 * bausch * (1 + .5 * np.sin(np.arctan2(p[:, 0], p[:, 2] - .05) * 22)))
        halt = (p[:, 1] > 1.36) * 1. * (g[:, ARM].sum(1) < .3) + (p[:, 1] < self.taille + .015) * (g[:, ARM].sum(1) < .3) + (self._handnah(p) < .07)
        feste(o, np.clip(halt, 0, 1))
        simuliere([o], 50, shrink_min=-.07, bending_stiffness=1., use_self_collision=True, self_distance_min=.004)
        ruhig(o)
        r = rock("schoss", Bund(self.leib, self.taille - .005, .030), unten, weite, 260, 30, 24, .013, self.rng)
        feste(r, (np.arange(len(r.data.vertices)) % 30 < 1) * 1.)
        simuliere([r], 50, bending_stiffness=1.3)
        self.teile[name] = verbinde([saum(o), saum(r, .005), self._buendchen(.011, .014)])

    def schaube(self):
        """Offener Überrock der Wohlhabenden: weite Ärmel bis zum Ellenbogen, breiter Kragen, Saum an der Wade."""
        weg = lambda p, g: abs(p[:, 0]).max() < .05 and p[:, 2].mean() > .06
        o = aus_leib("schaube", self.leib, TIGHTS, lambda p, g: p[:, 1].mean() > self.taille - .02 and p[:, 1].max() < self.hals and not weg(p, g)
                     and (g[:, [13, 21]].sum(1).mean() > .35 or g[:, ARM + HAND].sum(1).mean() < .55))
        o = self._gerade(glatter_rand(feiner(o, 2)), self.hals - .03, self.taille + .005, ("Arm", "ForeArm", .97), .066)
        p, g = punkte(o), gewichte(o)
        w = g[:, ARM].sum(1)
        aufgeblasen(o, .034 + .05 * stufe(.3, 1., w))
        feste(o, (w < .3) * 1.)
        simuliere([o], 45, shrink_min=-.04, bending_stiffness=2.)
        b = Bund(self.leib, self.taille + .012, .030)
        r = rock("bahn", b, .33, .19, 240, 34, 15, .016, self.rng, .75)
        feste(r, (np.arange(len(r.data.vertices)) % 34 < 1) * 1.)
        simuliere([r], 50, bending_stiffness=2.2)
        self.teile["schaube"] = verbinde([saum(o, .008), saum(r, .008)])

    def _umhang(self, name, lang, falten, tiefe, oben, luft, gegen, steif=.5, wulst=0., spalten=104, eigen=.007):
        """Tuch um den Hals, das frei auf Schultern und Brust fällt. `lang(w)` ist die Länge der Bahn im Winkel w (0 vorn)."""
        for h in gegen:
            hindernis(h, .003)
        hals = self.leib.gelenke[NAMEN.index("neck")]
        p = self.leib.p[sorted(self.leib.grund.gruppen["body"])]
        y0 = hals[1] + oben
        ring = p[(abs(p[:, 1] - y0) < .02) & (abs(p[:, 0]) < .1)]
        mitte = np.array([0, y0, (ring[:, 2].min() + ring[:, 2].max()) / 2])
        rx, rz = abs(ring[:, 0]).max() + luft, np.ptp(ring[:, 2]) / 2 + luft
        n, m, q, f = spalten, 17, [], []
        phase = self.rng.uniform(-.6, .6, 64)
        for i in range(n):
            w = 2 * np.pi * i / n
            aussen = np.array([np.sin(w), 0, np.cos(w)])
            welle = np.sin(falten * w + .7 * np.sin(2 * w + phase[0]) + phase[1]) + .5 * np.sin((falten * 2 - 3) * w + phase[2])
            for j in range(m):
                t = j / (m - 1)
                weg = lang(w) * t
                r = np.array([rx * np.sin(w), 0, rz * np.cos(w)]) + aussen * (weg * (.93 - .50 * max(0, np.cos(w)) ** 1.5 - .12 * max(0, -np.cos(w))))
                e = mitte + r
                # Vorn liegt der Kragen tiefer als im Nacken, die Bahn beginnt knapp über der Schulter.
                e[1] += -(.030 + 2 * max(0, wulst - .02)) * (.5 + .5 * np.cos(w)) - weg * (.10 + .76 * max(0, np.cos(w)) ** 1.5 + .2 * max(0, -np.cos(w))) + tiefe * welle * stufe(.12, .5, t) + wulst * np.sin(np.pi * min(1, t / .3))
                q.append(e)
        for i in range(n):
            k = (i + 1) % n
            f += [[i * m + j, i * m + j + 1, k * m + j + 1, k * m + j] for j in range(m - 1)]
        o = netz(name, q, f)
        t = np.arange(n * m) % m
        feste(o, (t < 1) * 1.)
        simuliere([o], 75, bending_stiffness=steif, shear_stiffness=3, distance_min=.006, mass=.45, collision_quality=6, use_self_collision=True, self_distance_min=eigen)
        o = feiner(o, 1)
        for h in gegen:
            h.modifiers.clear()
        return ruhig(o, 6)

    def gugel(self):
        """Umgelegte Gugel: weiter Wollkragen, am Hals zu einem Wulst gestaucht."""
        o = self._umhang("gugel", lambda w: .235 + .02 * np.cos(w) + .012 * np.sin(3 * w), 6, .007, .045, .009, [self.teile["wams"], self.teile["kittel"]], .7, .03)
        self.teile["gugel"] = saum(o, .007)

    def brusttuch(self):
        """Leinentuch über Schultern und Brust, vorn zur Spitze gelegt."""
        o = self._umhang("brusttuch", lambda w: .165 + .085 * max(0, np.cos(w)) ** 5 + .05 * max(0, -np.cos(w)) ** 3, 9, .005, .035, .006, [self.teile["aermel"], self.teile["mieder"]], .3, 0., 76, .0035)
        self.teile["brusttuch"] = saum(o, .003)

    def kopftuch(self):
        """Leinentuch über dem Haar: vorn am Ansatz festgesteckt, seitlich und hinten fällt es auf die Schultern."""
        kopf = aus_leib("kopf", self.leib, ["body"], lambda p, g: g[:, [NAMEN.index("Head"), NAMEN.index("neck")]].sum(1).mean() > .9)
        # Unter dem Tuch liegt das aufgesteckte Haar.
        auge = augen(self.leib.grund, self.leib.p)[0].mean(0)
        q = punkte(kopf)
        haar = .010 * stufe(.02, .06, q[:, 1] - auge[1]) + .014 * stufe(.02, -.05, q[:, 2] - auge[2] + .09) * stufe(-.10, -.03, q[:, 1] - auge[1])
        aufgeblasen(kopf, haar)
        for h in (kopf, self.teile["brusttuch"]):
            hindernis(h, .003)
        q = punkte(kopf)
        radius, scheitel = abs(q[:, 0]).max() + .012, q[:, 1].max() + .010
        vorn = q[abs(q[:, 1] - auge[1] - .056) < .012][:, 2].max() + .004
        n, m, breit, lang = 78, 58, .65, .50
        p, f, fest = [], [], []
        for i in range(n):
            s = (i / (n - 1) - .5) * breit
            w = np.clip(s / radius, -np.pi / 2, np.pi / 2)
            unten = max(0, abs(s) - radius * np.pi / 2)
            for j in range(m):
                t = j / (m - 1)
                # Vorderkante: über der Stirn am weitesten vorn, zu den Schläfen hin zurück.
                z = vorn - .030 * (1 - np.cos(w)) - .035 * stufe(0, .12, unten) - t * lang
                hoch = scheitel - radius + radius * np.cos(w) - unten
                hoch -= (scheitel - auge[1] - .060) * np.exp(-t * lang / .035) * np.cos(w)
                p.append([radius * np.sin(w), hoch, z])
                fest.append((1. if j == 0 else .25 if j < 9 else 0.) * stufe(1.5, .7, abs(w)))
        for i in range(n - 1):
            f += [[i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1] for j in range(m - 1)]
        o = netz("kopftuch", p, f)
        feste(o, fest)
        simuliere([o], 80, bending_stiffness=2.2, shear_stiffness=4., distance_min=.005, mass=.35, collision_quality=5, use_self_collision=True, self_distance_min=.0035)
        # Die Seiten fallen frei verschieden, eine davon knüllt. Die glattere wird gespiegelt, am Hinterkopf bleibt der eigene Fall.
        p = punkte(o).reshape(n, m, 3)
        unruhe = [np.abs(np.diff(p[s, :], 2, axis=0)).sum() for s in (slice(0, n // 2), slice(n // 2, n))]
        gut = p if unruhe[0] < unruhe[1] else p[::-1] * (-1, 1, 1)
        w = np.linspace(-1, 1, n)[:, None, None]
        spiegel = np.where(w > 0, gut[::-1] * (-1, 1, 1), gut)
        setze(o, (spiegel + (gut - spiegel) * stufe(.35, .1, abs(w))).reshape(-1, 3))
        for h in (kopf, self.teile["brusttuch"]):
            h.modifiers.clear()
        self.teile["kopftuch"] = saum(ruhig(feiner(o, 1), 6), .003)

    def _vorn(self, o, y):
        p = punkte(o)
        q = p[(abs(p[:, 1] - y) < .012) & (abs(p[:, 0]) < .02)]
        return np.array([0, y, q[:, 2].max()])


def verbinde(teile):
    """Mehrere Netze zu einem, Reihenfolge der Punkte bleibt."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in teile:
        o.select_set(True)
    bpy.context.view_layer.objects.active = teile[0]
    bpy.ops.object.join()
    return teile[0]


FRAU = ("hemd", "aermel", "mieder", "kragen", "rock", "schuerze", "guertel", "beine", "schuhe", "brusttuch", "kopftuch")
MANN = ("hemd", "beine", "schuhe", "wams", "kittel", "schaube", "guertel", "beutel", "kragen", "gugel", "talar")
