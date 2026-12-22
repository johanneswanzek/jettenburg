"""Laufbrunnen der Brunnenstraße: Stockbrunnen aus Stubensandstein mit eisernem Rohr, um 1520.

Maße in Metern, z nach oben, Boden bei z = 0. Der Stock steht am Ende -x, die Schauseite ist -y.
Das feine Modell entsteht aus dichten Gittern, die NumPy Stein für Stein verformt und einfärbt.
"""

import math
from concurrent.futures import ThreadPoolExecutor

import numpy as np

FAEDEN = ThreadPoolExecutor()

SCHRITT = .004           # Gitterweite des feinen Steins
WASSER = .57             # Wasserspiegel, wie in src/alltag.js
ROHR_X, STOCK_X = -.195, -.90
# Für beide Modelle gleich: Mörtel zwischen Schaft und Trog, abgeplatzte Ecke am Trog (drei Punkte auf den Kanten)
ZWICKEL = ((-.715, -.234, .44), (-.645, .234, .655))
BRUCH = np.array(((1.135, -.60, .68), (1.26, -.485, .68), (1.26, -.60, .585)))


# --- Rauschen -------------------------------------------------------------------------------

def _streu(i, j, k, saat):
    """Ganzzahl-Streuung je Gitterpunkt, auf jeder Maschine gleich. Der Überlauf in 32 Bit ist gewollt."""
    i, j, k = (np.asarray(n).astype(np.int64).astype(np.uint32) for n in (i, j, k))
    h = i * np.uint32(374761393) + j * np.uint32(668265263) + k * np.uint32(2147483647)
    h = h + np.uint32(saat * 1274126177 & 0xFFFFFFFF)
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h = (h ^ (h >> np.uint32(16))) * np.uint32(2246822519)
    return (h ^ (h >> np.uint32(15))) / 4294967296


# Gedrehtes Gitter: Auf achsparallelen Flächen zeichnet sich das Raster des Rauschens sonst als Kästchen ab.
DREHUNG = np.array(((2, -2, 1), (1, 2, 2), (2, 1, -2))) / 3 @ np.array(((3, -4, 0), (4, 3, 0), (0, 0, 5))) / 5


def _rauschen(p, frequenz, saat, stufen):
    p = p @ DREHUNG
    summe, staerke, gesamt = np.zeros(len(p)), 1., 0.
    for stufe_ in range(stufen):
        q = p * frequenz * 2 ** stufe_ + 17.3 * stufe_
        g = np.floor(q)
        f = q - g
        g = g.astype(np.int64)
        f = f * f * f * (f * (f * 6 - 15) + 10)
        fx, fy, fz = f.T
        w = [_streu(g[:, 0] + a, g[:, 1] + b, g[:, 2] + c, saat + stufe_) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
        for t in (fz, fy, fx):
            w = [u + (v - u) * t for u, v in zip(w[::2], w[1::2])]
        summe += staerke * (w[0] * 2 - 1)
        gesamt += staerke
        staerke *= .5
    return summe / gesamt


def rauschen(p, frequenz, saat=0, stufen=1):
    """Werterauschen zwischen -1 und 1, jede Stufe doppelt so fein und halb so stark."""
    if len(p) < 40000:
        return _rauschen(p, frequenz, saat, stufen)
    teile = np.array_split(p, len(p) // 20000)
    return np.concatenate(list(FAEDEN.map(lambda teil: _rauschen(teil, frequenz, saat, stufen), teile)))


def stufe(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- Feiner Stein ---------------------------------------------------------------------------

class Stein:
    """Quader aus dichten Flächengittern. Jeder Punkt kennt seine Flächen und wird danach verformt."""

    def __init__(self, tief, hoch, saat, schritt=SCHRITT, ohne=()):
        self.tief, self.hoch, self.saat = np.array(tief, float), np.array(hoch, float), saat
        n = np.maximum(2, np.round((self.hoch - self.tief) / schritt).astype(int))
        schluessel, vierecke = [], []
        for achse in range(3):
            u, v = (achse + 1) % 3, (achse + 2) % 3
            for seite in (0, 1):
                if (achse, seite) in ohne:
                    continue
                gu, gv = np.meshgrid(np.arange(n[u] + 1), np.arange(n[v] + 1), indexing="ij")
                gitter = np.zeros((*gu.shape, 3), np.int64)
                gitter[..., achse], gitter[..., u], gitter[..., v] = seite * n[achse], gu, gv
                k = gitter[..., 0] + (n[0] + 1) * (gitter[..., 1] + (n[1] + 1) * gitter[..., 2])
                vier = np.stack((k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]), -1).reshape(-1, 4)
                schluessel.append(k.ravel())
                vierecke.append(vier if seite else vier[:, ::-1])
        alle = np.unique(np.concatenate(schluessel))
        self.vierecke = np.searchsorted(alle, np.concatenate(vierecke))
        ijk = np.stack((alle % (n[0] + 1), alle // (n[0] + 1) % (n[1] + 1), alle // (n[0] + 1) // (n[1] + 1)), -1)
        self.p = self.tief + (self.hoch - self.tief) * ijk / n
        self.roh = self.p.copy()
        self.seiten = {(a, s): ijk[:, a] == s * n[a] for a in range(3) for s in (0, 1)}
        self.kante = np.zeros(len(self.p))     # abgegriffen
        self.bruch = np.zeros(len(self.p))     # frisch gebrochen
        self.tiefe = np.zeros(len(self.p))     # Grund der Hiebe
        self.alt = np.zeros(len(self.p))       # abgesandet

    def brich_kante(self, a, sa, b, sb, mass, fase=False):
        """Rundet oder fast die Kante zwischen zwei Flächen. `mass` ist Zahl oder Feld je Punkt."""
        va, vb = 2 * sa - 1, 2 * sb - 1
        la, lb = (self.hoch if sa else self.tief)[a], (self.hoch if sb else self.tief)[b]
        mass = np.broadcast_to(mass, len(self.p))
        x, y = (self.p[:, a] - la) * va + mass, (self.p[:, b] - lb) * vb + mass
        m = (x > 0) & (y > 0)
        x, y = x[m], y[m]
        lang = x + y if fase else np.hypot(x, y)
        k = np.maximum(x, y) / lang
        # Beide Abbildungen lassen die Ränder der Kante stehen, Fugen und Risse wandern mit.
        self.p[m, a] += va * x * (k - 1)
        self.p[m, b] += vb * y * (k - 1)
        self.kante[m] = np.maximum(self.kante[m], np.minimum(x, y) / np.maximum(mass[m], 1e-6))

    def behaue(self, art, staerke=1., seiten=None):
        """Hiebe auf den Flächen: `scharriert` mit Randschlag oder `gespitzt`."""
        for (a, s), auf in self.seiten.items():
            if seiten and (a, s) not in seiten:
                continue
            m = np.flatnonzero(auf)
            if not len(m):
                continue
            q, saat = self.roh[m], self.saat * 7 + a * 2 + s
            u, v = {0: (1, 2), 1: (0, 2), 2: (0, 1)}[a]
            ru = np.minimum(q[:, u] - self.tief[u], self.hoch[u] - q[:, u])
            rv = np.minimum(q[:, v] - self.tief[v], self.hoch[v] - q[:, v])
            rand = np.minimum(ru, rv)
            if art == "gespitzt":
                grob = np.abs(rauschen(q, 21, saat)) + .6 * np.abs(rauschen(q, 47, saat + 1))
                tief = np.clip(1 - 1.5 * grob, 0, 1)
                hub = -.0050 * tief + .0022 * rauschen(q, 9, saat + 2, 2)
                hub *= stufe(0, .03, rand)
            else:
                krumm = .004 * rauschen(q, 9, saat)
                # Der Steinmetz arbeitet in Bahnen von einer Eisenbreite.
                bahn = (q[:, v] + krumm + .030 * rauschen(q, 2.3, saat + 5)) / .098
                nr = np.floor(bahn).astype(np.int64)
                neigung = .20 + .22 * _streu(nr, nr * 0, nr * 0, saat)
                laengs = q[:, u] + neigung * q[:, v] + krumm + _streu(nr, nr * 0 + 1, nr * 0, saat)
                takt = laengs / .0145 + .28 * rauschen(q, 26, saat + 3)
                hieb = 1 - np.abs(2 * (takt - np.floor(takt)) - 1)
                hieb = .45 + (hieb - .45) * stufe(0, .10, np.minimum(bahn - nr, 1 - bahn + nr))
                hieb *= np.clip(.75 + .7 * rauschen(q, 7, saat + 4, 2), .12, 1.3)
                saum = np.where(ru < rv, q[:, v], q[:, u]) / .0098 + .3 * rauschen(q, 30, saat + 6)
                rand_hieb = (1 - np.abs(2 * (saum - np.floor(saum)) - 1)) * np.clip(.6 + .6 * rauschen(q, 12, saat + 7), 0, 1)
                innen = stufe(.026, .034, rand + .004 * rauschen(q, 14, saat + 8))
                tief = innen * hieb + (1 - innen) * (.35 * rand_hieb + .3)
                hub = -.0022 * tief * stufe(.001, .009, rand)
                # Wo der Sandstein absandet, verschwinden die Hiebe und die Haut liegt tiefer.
                alt = stufe(.10, .42, rauschen(q, 4.2, 57, 3) + .30 * stufe(.32, .10, q[:, 2]) - .06) * stufe(.004, .05, rand)
                hub = hub * (1 - .9 * alt) - alt * (.0030 + .0016 * rauschen(q, 42, 58, 2))
                self.alt[m] = np.maximum(self.alt[m], alt)
                tief = tief * (1 - alt)
            hub *= staerke
            self.p[m, a] += (2 * s - 1) * hub
            self.tiefe[m] = np.maximum(self.tiefe[m], np.clip(tief, 0, 1) * min(1, staerke))

    def platze(self, *stellen):
        """Muschelige Abplatzungen: Kugeln (Mitte, Halbmesser) schneiden in den Stein."""
        for mitte, halb in stellen:
            v = self.p - mitte
            d = np.linalg.norm(v, axis=1)
            m = np.flatnonzero(d < halb * 1.2)
            weit = halb * (1 + .13 * rauschen(self.roh[m], 42, self.saat + 31, 3))
            tief = np.maximum(0, weit - d[m])
            self.p[m] += v[m] / d[m, None] * tief[:, None]
            self.bruch[m] = np.maximum(self.bruch[m], stufe(0, .005, tief))

    def bestosse(self, a, sa, b, sb, anzahl, von=None, bis=None, tiefe=(.003, .010)):
        """Verteilt Abplatzungen entlang einer Kante."""
        zufall = np.random.RandomState(self.saat * 101 + a * 8 + sa * 4 + b * 2 + sb)
        laengs = 3 - a - b
        von = self.tief[laengs] if von is None else von
        bis = self.hoch[laengs] if bis is None else bis
        for _ in range(anzahl):
            mitte = np.zeros(3)
            mitte[laengs] = zufall.uniform(von, bis)
            halb, tief, dreh = zufall.uniform(.02, .06), zufall.uniform(*tiefe), zufall.uniform(.35, 1.2)
            mitte[a] = (self.hoch if sa else self.tief)[a] + (2 * sa - 1) * (halb - tief) * math.cos(dreh)
            mitte[b] = (self.hoch if sb else self.tief)[b] + (2 * sb - 1) * (halb - tief) * math.sin(dreh)
            self.platze((mitte, halb))

    def verwittere(self, staerke=1.):
        """Unregelmäßiger Wuchs: großes Rauschen verzieht den Stein, kleines nagt Löcher hinein."""
        for achse in range(3):
            self.p[:, achse] += staerke * (
                .0026 * rauschen(self.roh, 4.5, self.saat + 40 + achse, 2) + .0007 * rauschen(self.roh, 38, self.saat + 50 + achse))


def bruchflaeche(p, saat):
    """Schneidet die Trogecke ab. Gibt Orte und den Anteil der Bruchfläche zurück."""
    n = np.cross(BRUCH[1] - BRUCH[0], BRUCH[2] - BRUCH[0])
    n /= np.linalg.norm(n)
    n *= np.sign(n[2])
    d = (p - BRUCH[0]) @ n + .010 * rauschen(p, 19, saat, 3) + .004
    m = d > 0
    p = p.copy()
    p[m] -= d[m, None] * n
    return p, stufe(0, .004, d)


# --- Farbe ----------------------------------------------------------------------------------

def farbton(text):
    return np.array([int(text[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def linear(farbe):
    return np.where(farbe <= .04045, farbe / 12.92, ((farbe + .055) / 1.055) ** 2.4)


def mische(farbe, ziel, anteil):
    return farbe + (ziel - farbe) * np.clip(anteil, 0, 1)[:, None]


def faerbe_stein(p, normale, roh, saat, kante, bruch, tiefe, alt, fuge):
    """Farbe (sRGB) und Rauheit je Punkt, dazu der Bewuchs. Lager, Adern, Alter, Schmutz und Nässe."""
    x, y, z = p.T
    wert = _streu(np.array([saat]), np.array([3]), np.array([5]), 9)[0]
    f = np.tile(farbton("b9a78a") * (.96 + .09 * wert), (len(p), 1))
    f = mische(f, farbton("cdbe9f"), .55 * stufe(-.1, .6, rauschen(p, 2.6, 60 + saat, 3)))
    f = mische(f, farbton("a18d6d"), .55 * stufe(0, .6, rauschen(p, 3.7, 61 + saat, 3)))
    # Eisenhaltige Bänder folgen dem Lager des Steins, je Stein anders geneigt. Sie treten nur stellenweise auf.
    lager = roh[:, 2] + (.36 * wert - .18) * roh[:, 0] + .2 * roh[:, 1] + .07 * rauschen(roh, 1.7, 62 + saat, 2)
    lager = lager + .004 * rauschen(roh, 21, 69 + saat, 3)
    stelle = stufe(-.08, .42, rauschen(roh * np.array((1, 1, 2.2)), 1.5, 63 + saat, 3))
    ader = stufe(.45, 1., np.sin(lager * 118 + 9 * wert)) * stufe(-.5, .5, rauschen(roh, 9, 59 + saat, 2))
    f = mische(f, farbton("a57f4c"), .72 * ader * stelle)
    f = mische(f, farbton("b3905f"), .42 * stelle)
    f *= (1 + .07 * rauschen(p, 55, 65 + saat, 2))[:, None]

    # Alter: graue Patina auf Wetterflächen, Staub im Grund der Hiebe, helle Grate und Brüche.
    f = mische(f, farbton("958567"), .42 * stufe(-.35, .5, rauschen(p, 5.5, 66, 3)) * (1 - bruch))
    f = mische(f, farbton("66553f"), .46 * tiefe * (1 - bruch))
    f = mische(f, farbton("c3ad84"), .45 * alt)
    f = mische(f, farbton("d2c4a6"), .55 * stufe(.05, .4, kante) * (.7 + .5 * rauschen(p, 24, 67, 2)))
    f = mische(f, farbton("d3bf97"), .60 * bruch)
    f = mische(f, farbton("7d7059"), .75 * fuge)
    rau = .87 + .05 * rauschen(p, 17, 68, 2) - .06 * stufe(.1, .5, kante)

    im_becken = (x > -.53) & (x < 1.13) & (np.abs(y) < .47) & (z > .14)
    zum_strahl = np.hypot(x - ROHR_X, y)
    fleck, fein = rauschen(p, 6, 70, 3), rauschen(p, 34, 71, 2)

    # Erdspritzer am Fuß
    spritz = stufe(.40, .02, z + .10 * fleck) * (~im_becken)
    f = mische(f, farbton("66523a"), .72 * spritz * (.75 + .5 * fein))
    # Regenfahnen unter Deckplatte und Trogrand, Laufspuren vom überschwappenden Wasser
    steil = (~im_becken) & (np.abs(normale[:, 2]) < .8)
    faden = rauschen(p * np.array((1, 1, .045)), 26, 72, 3)
    oben = np.where(x < -.665, 2.05, .68)
    regen = stufe(.02, .55, faden + .25 * fleck) * stufe(1.0, .05, oben - z) * steil * (z < oben) * (z > .10)
    f = mische(f, farbton("70614a"), .58 * regen)
    lauf = np.zeros(len(p))
    for wo, breite, laenge in ((.02, .040, .50), (.47, .016, .34), (.61, .050, .55), (.98, .020, .28), (-.36, .024, .42)):
        spur = np.exp(-((x - wo - .012 * rauschen(p, 4, 74, 2)) / breite) ** 2) * stufe(.68 - laenge, .66, z)
        lauf = np.maximum(lauf, spur * steil * (x > -.67))
    tropf = np.exp(-((y - .012 * rauschen(p, 7, 74, 2)) / .055) ** 2) * stufe(.44, .75, z) * stufe(1.56, 1.46, z)
    lauf = np.maximum(lauf, tropf * (x > -.72) * (x < -.6)) * stufe(-.55, .30, faden)
    f = mische(f, farbton("544c3a"), .66 * lauf)

    # Bewuchs sitzt, wo es feucht bleibt: Sockelfugen, Rückseite, Ränder der Laufspuren
    auf_platte = (z < .13) & (normale[:, 2] > .5)
    am_stein = np.minimum(np.maximum(np.abs(x - .30) - .96, np.abs(y) - .60), np.maximum(np.abs(x + .90) - .30, np.abs(y) - .30))
    winkel = stufe(.09, .0, am_stein)
    f = mische(f, farbton("5c4b36"), auf_platte * (.30 + .45 * winkel) * (.8 + .5 * fein))
    feucht = np.maximum.reduce((
        .70 * auf_platte * winkel, .17 * auf_platte, .85 * stufe(.035, .0, z - .10) * (z > .095),
        .72 * stufe(.045, .0, np.abs(z - .46)) * (x < -.68) * (np.abs(y) < .30),
        .40 * stufe(.35, .05, z), .45 * lauf, .50 * (y > .2) * stufe(.7, .1, z), .70 * fuge,
        .42 * (z > 2.10) * stufe(.3, .8, normale[:, 2])))
    moos = stufe(.50, .80, feucht + .60 * rauschen(p, 9, 75, 3) + .28 * fein) * (1 - .7 * bruch) * (~im_becken)
    f = mische(f, farbton("4c4f2a"), .82 * moos)
    f = mische(f, farbton("767a3e"), .60 * moos * stufe(-.1, .6, rauschen(p, 60, 77, 2)))
    # Helle Flechten auf Stock und Deckplatte
    flechte = stufe(.48, .60, rauschen(p, 13, 76, 3)) * stufe(.6, 1.2, z) * (1 - lauf)
    f = mische(f, farbton("bdbba0"), .45 * flechte)
    rau += .06 * moos + .03 * spritz

    # Becken: unter dem Spiegel dunkel und grünlich, darüber ein feuchter Saum
    pegel = z - .018 * fleck - .010 * fein
    nass = im_becken * stufe(WASSER + .050, WASSER - .010, pegel + .02 * faden)
    spray = stufe(.46, .12, zum_strahl + .10 * fleck) * (z < .80) * (z > .5)
    nass = np.maximum(nass, .85 * spray * (x > -.665))
    f = mische(f, farbton("4a4a34"), .82 * nass)
    f = mische(f, farbton("3d4a27"), .60 * nass * stufe(-.25, .45, fleck) * (z < WASSER + .02))
    saum = im_becken * stufe(.035, 0, np.abs(pegel - WASSER - .035))
    f = mische(f, farbton("a9a083"), .35 * saum)
    feuchte = np.clip(np.maximum(nass, .55 * lauf), 0, 1)
    rau = rau + (.43 + .05 * fein - rau) * feuchte
    return np.clip(f, .09, .90), np.clip(rau, .35, .95), moos


def faerbe_eisen(p):
    fleck, fein = rauschen(p, 24, 80, 3), rauschen(p, 95, 81, 2)
    f = np.tile(farbton("2f2b28"), (len(p), 1))
    f = mische(f, farbton("45403b"), .6 * stufe(-.2, .6, fein))
    rost = stufe(.08, .42, fleck + .3 * fein)
    f = mische(f, farbton("5c3a26"), .80 * rost)
    f = mische(f, farbton("744a2c"), .50 * rost * stufe(.1, .6, fein))
    return np.clip(f, .09, .90), np.clip(.58 + .14 * rost + .05 * fein, .5, .8), 0 * fleck


# --- Blender-Objekte ------------------------------------------------------------------------

def neues_netz(bpy, name, punkte, vierecke):
    netz = bpy.data.meshes.new(name)
    netz.vertices.add(len(punkte))
    netz.vertices.foreach_set("co", punkte.astype(np.float32).ravel())
    netz.loops.add(vierecke.size)
    netz.loops.foreach_set("vertex_index", vierecke.astype(np.int32).ravel())
    netz.polygons.add(len(vierecke))
    netz.polygons.foreach_set("loop_start", np.arange(0, vierecke.size, 4, dtype=np.int32))
    netz.polygons.foreach_set("use_smooth", np.ones(len(vierecke), bool))
    netz.update(calc_edges=True)
    objekt = bpy.data.objects.new(name, netz)
    bpy.context.scene.collection.objects.link(objekt)
    return objekt


def male(objekt, material, faerber):
    """Legt Farbe, Rauheit und Bewuchs als Attribute an die Punkte."""
    netz = objekt.data
    normale = np.empty(len(netz.vertices) * 3, np.float32)
    netz.vertices.foreach_get("normal", normale)
    farbe, rau, moos = faerber(normale.reshape(-1, 3).astype(float))
    werte = np.ones((len(farbe), 4), np.float32)
    werte[:, :3] = linear(farbe)
    netz.color_attributes.new("farbe", "FLOAT_COLOR", "POINT").data.foreach_set("color", werte.ravel())
    werte[:, 0], werte[:, 1], werte[:, 2] = rau, moos, 0
    netz.color_attributes.new("flaeche", "FLOAT_COLOR", "POINT").data.foreach_set("color", werte.ravel())
    netz.materials.append(material)
    return objekt


def werkstoff(bpy, name, korn, relief, streuung):
    """Material aus den Punktfarben, dazu ein Korn, das feiner ist als das Gitter."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    baum, bsdf = material.node_tree, material.node_tree.nodes["Principled BSDF"]

    def knoten(art, **werte):
        k = baum.nodes.new("ShaderNode" + art)
        for feld, wert in werte.items():
            setattr(k, feld, wert)
        return k

    def rechne(art, a, b):
        k = knoten("Math", operation=art)
        for eingang, wert in zip(k.inputs, (a, b)):
            if isinstance(wert, (int, float)):
                eingang.default_value = wert
            else:
                baum.links.new(wert, eingang)
        return k.outputs[0]

    ort = knoten("NewGeometry").outputs["Position"]
    farbe = knoten("Attribute", attribute_name="farbe").outputs["Color"]
    trennen = knoten("SeparateColor")
    baum.links.new(knoten("Attribute", attribute_name="flaeche").outputs["Color"], trennen.inputs["Color"])

    def wolke(mass, tiefe):
        k = knoten("TexNoise")
        baum.links.new(ort, k.inputs["Vector"])
        k.inputs["Scale"].default_value, k.inputs["Detail"].default_value = mass, tiefe
        return k.outputs["Fac"]

    sand, polster = wolke(korn, 2), wolke(130, 3)
    # Poren: kleine Zellen, von denen nur einzelne tief genug sind
    zelle = knoten("TexVoronoi")
    baum.links.new(ort, zelle.inputs["Vector"])
    zelle.inputs["Scale"].default_value = korn * .28
    pore = rechne("MULTIPLY", rechne("LESS_THAN", zelle.outputs["Distance"], .30), rechne("GREATER_THAN", wolke(14, 2), .56))

    hell = rechne("ADD", 1 - streuung / 2, rechne("MULTIPLY", sand, streuung))
    hell = rechne("SUBTRACT", hell, rechne("MULTIPLY", pore, .16))
    ton = knoten("Mix", data_type="RGBA", blend_type="MULTIPLY")
    ton.inputs["Factor"].default_value = 1
    baum.links.new(farbe, ton.inputs[6])
    baum.links.new(hell, ton.inputs[7])
    baum.links.new(ton.outputs[2], bsdf.inputs["Base Color"])
    baum.links.new(trennen.outputs["Red"], bsdf.inputs["Roughness"])

    hoehe = rechne("SUBTRACT", sand, rechne("MULTIPLY", pore, .9))
    hoehe = rechne("ADD", hoehe, rechne("MULTIPLY", rechne("MULTIPLY", polster, trennen.outputs["Green"]), 6))
    beule = knoten("Bump")
    beule.inputs["Distance"].default_value = relief
    baum.links.new(hoehe, beule.inputs["Height"])
    baum.links.new(beule.outputs["Normal"], bsdf.inputs["Normal"])
    return material


# --- Eisen: Rosette und Rohr, fein und grob aus denselben Formeln ---------------------------

def rosette(ringe, ecken):
    """Achtblättrige Scheibe am Schaft. Ringe von außen nach innen, Blick aus +x."""
    r = np.array(ringe)[:, None]
    phi = np.linspace(0, math.tau, ecken, endpoint=False)[None]
    blatt = 1 - .13 * np.abs(np.sin(4 * phi)) ** 6 * r
    flach = .005 + .011 * np.clip(1 - r ** 2, 0, 1) ** .6
    rippe = -.0035 * np.abs(np.sin(4 * phi)) ** 5 * stufe(.45, .75, r)
    weit = .062 * r * blatt
    hub = np.broadcast_to(flach + rippe, weit.shape)
    ort = np.stack((STOCK_X + .216 + hub, weit * np.cos(phi), 1.533 + weit * np.sin(phi)), -1)
    fuss = ort[:1].copy()
    fuss[..., 0] = STOCK_X + .205
    return np.concatenate((fuss, ort))


def rohr(schritte, bogen, ecken, fein=False):
    """Leicht fallendes Rohr, das vor der Mündung nach unten biegt. Letzte Ringe: das Innere."""
    fall, r = math.radians(4), .06
    mitte = np.array((ROHR_X - r, 1.4437))
    knick = mitte + r * np.array((math.sin(fall), math.cos(fall)))
    start = np.array((-.70, knick[1] + (knick[0] + .70) * math.tan(fall)))
    t = np.linspace(0, 1, schritte, endpoint=False)[:, None]
    gerade = start + (knick - start) * t
    w = np.linspace(math.pi / 2 - fall, 0, bogen)
    kurve = mitte + r * np.stack((np.cos(w), np.sin(w)), -1)
    ende = kurve[-1] - np.array(((0, .010), (0, .013), (0, .029), (0, .031)))
    achse = np.concatenate((gerade, kurve, ende, ende[-1:], ende[-1:] + np.array(((0, .030),))))
    halb = np.concatenate((np.full(schritte + bogen, .0235), (.0235, .0250, .0250, .0235, .0185, .0185)))
    richtung = np.concatenate((
        np.tile((math.cos(fall), -math.sin(fall)), (schritte, 1)),
        np.stack((np.sin(w), -np.cos(w)), -1), np.tile((0., -1.), (6, 1))))
    phi = np.linspace(0, math.tau, ecken, endpoint=False) - math.pi / 2
    quer = np.stack((-richtung[:, 1], richtung[:, 0]), -1)      # in der Ebene x, z nach oben
    halb = np.broadcast_to(halb[:, None], (len(achse), ecken))
    if fein:
        # Freiform geschmiedet: flache Schlagstellen
        s = np.arange(len(achse))[:, None] * .004 * np.ones(ecken)
        feld = np.stack((s, np.cos(phi) * halb, np.sin(phi) * halb), -1).reshape(-1, 3)
        halb = halb + .0009 * rauschen(feld, 40, 90, 2).reshape(halb.shape)
    ort = np.empty((len(achse), ecken, 3))
    ort[..., 0] = achse[:, :1] + quer[:, :1] * np.sin(phi) * halb
    ort[..., 1] = np.cos(phi) * halb
    ort[..., 2] = achse[:, 1:] + quer[:, 1:] * np.sin(phi) * halb
    return ort


def mantel(ringe, umkehr=False):
    """Vierecke zwischen aufeinanderfolgenden geschlossenen Ringen."""
    m, n = ringe.shape[:2]
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing="ij")
    k = (j + 1) % n
    vier = np.stack((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j), -1).reshape(-1, 4)
    return vier[:, ::-1] if umkehr else vier


# --- Feines Modell --------------------------------------------------------------------------

def feine_steine():
    """Alle Steine als (Stein, Fuge?). Die Reihenfolge ist fest, die Saat bestimmt das Aussehen."""
    steine = []

    platte = Stein((-1.28, -.65, -.13), (1.28, .65, .10), 1, ohne=((2, 0),))
    platte.behaue("gespitzt")
    # Vor dem Trog hat das Wasserholen die Kante ausgetreten.
    tritt = .020 + .030 * np.exp(-((platte.roh[:, 0] - .15) / .42) ** 2) + .010 * rauschen(platte.roh, 3, 11, 2)
    for a, s in ((1, 0), (1, 1), (0, 0), (0, 1)):
        platte.brich_kante(a, s, 2, 1, tritt if (a, s) == (1, 0) else .020 + .008 * rauschen(platte.roh, 4, 12 + a + s, 2))
        platte.bestosse(a, s, 2, 1, 8 if a else 5, tiefe=(.006, .016))
    for a in (0, 1):
        for b in (0, 1):
            platte.brich_kante(0, a, 1, b, .03)
    platte.verwittere(1.5)
    steine.append((platte, 0))

    # Trog: zwei Stirnplatten über die ganze Breite, dazwischen die Langseiten
    fuge, unten, oben = .003, .104, .68
    for nr, (x0, x1) in enumerate(((-.66, -.51), (1.11, 1.26))):
        s = Stein((x0, -.60, unten), (x1, .60, oben), 2 + nr)
        s.behaue("scharriert")
        aussen = nr
        s.brich_kante(0, 0, 2, 1, .024 + .008 * rauschen(s.roh, 5, 20 + nr, 2))
        s.brich_kante(0, 1, 2, 1, .024 + .008 * rauschen(s.roh, 5, 22 + nr, 2))
        for q in (0, 1):
            s.brich_kante(1, q, 2, 1, .022)
            s.brich_kante(0, aussen, 1, q, .013 + .005 * rauschen(s.roh, 6, 24 + q))
            s.brich_kante(0, 1 - aussen, 1, q, .006)
            s.brich_kante(1, q, 2, 0, .006)
            s.bestosse(0, aussen, 1, q, 3)
        s.brich_kante(0, aussen, 2, 0, .007)
        s.bestosse(0, aussen, 2, 1, 5)
        s.bestosse(0, 1 - aussen, 2, 1, 3)
        s.verwittere()
        if nr:
            s.p, bruch = bruchflaeche(s.p, 27)
            s.bruch = np.maximum(s.bruch, bruch)
        steine.append((s, 0))
    for nr, (y0, y1) in enumerate(((-.60, -.45), (.45, .60))):
        s = Stein((-.51 + 2 * fuge, y0, unten), (1.11 - 2 * fuge, y1, oben), 4 + nr)
        s.behaue("scharriert")
        aussen = nr
        # Der Rand ist dort am rundesten, wo die Eimer aufsetzen.
        griff = .024 + .012 * np.exp(-((s.roh[:, 0] - .05) / .28) ** 2) + .006 * rauschen(s.roh, 5, 30 + nr, 2)
        s.brich_kante(1, 0, 2, 1, griff)
        s.brich_kante(1, 1, 2, 1, griff)
        s.brich_kante(1, aussen, 2, 0, .007)
        for q in (0, 1):
            s.brich_kante(0, q, 1, aussen, .006)
            s.brich_kante(0, q, 2, 1, .006)
        s.bestosse(1, aussen, 2, 1, 9)
        s.bestosse(1, 1 - aussen, 2, 1, 4)
        s.bestosse(1, aussen, 2, 0, 5)
        s.p[:, 2] -= .005 * np.exp(-((s.roh[:, 0] - .05) / .3) ** 2) * stufe(.5, .68, s.roh[:, 2])
        s.verwittere()
        steine.append((s, 0))
    boden = Stein((-.53, -.47, .15), (1.13, .47, .22), 6, .006, ohne=((2, 0),))
    boden.behaue("gespitzt", .6)
    boden.verwittere()
    steine.append((boden, 0))

    sockel = Stein((STOCK_X - .30, -.30, unten), (-.664, .30, .447), 7)
    sockel.behaue("scharriert")
    for a, s in ((0, 0), (1, 0), (1, 1)):
        sockel.brich_kante(a, s, 2, 1, .022 + .006 * rauschen(sockel.roh, 6, 34 + a + s, 2))
        sockel.brich_kante(a, s, 2, 0, .006)
        sockel.bestosse(a, s, 2, 1, 3)
    for q in (0, 1):
        sockel.brich_kante(0, 0, 1, q, .013)
        sockel.bestosse(0, 0, 1, q, 2)
    sockel.verwittere()
    steine.append((sockel, 0))

    schaft = Stein((STOCK_X - .22, -.22, .453), (STOCK_X + .22, .22, 2.047), 8)
    schaft.behaue("scharriert")
    fase = .006 + .040 * stufe(.53, .62, schaft.roh[:, 2])
    for a in (0, 1):
        for b in (0, 1):
            schaft.brich_kante(0, a, 1, b, fase, fase=True)
            schaft.bestosse(0, a, 1, b, 5, .5, 1.9, (.012, .022))
    schaft.verwittere()
    # Die Fase ist gewollt und kein Abrieb: nur ihre Ränder gelten als Kante.
    schaft.kante = np.where(schaft.kante > 0, .35 * (1 - stufe(0, .12, schaft.kante)) + .12, 0)
    steine.append((schaft, 0))

    deckel = Stein((STOCK_X - .28, -.28, 2.05), (STOCK_X + .28, .28, 2.25), 9)
    deckel.behaue("scharriert", .6)
    lot = deckel.p - np.array((STOCK_X, 0, 0))
    hoehe = (deckel.roh[:, 2] - 2.05) / .20
    weit = np.interp(hoehe * .12, [q[1] for q in PROFIL], [q[0] for q in PROFIL]) / .28
    seitlich = ~(deckel.seiten[2, 1] | deckel.seiten[2, 0])
    z = 2.053 + hoehe * .117 + (deckel.p[:, 2] - deckel.roh[:, 2])
    dach = np.maximum(np.abs(lot[:, 0]), np.abs(lot[:, 1])) / .28
    z = np.where(deckel.seiten[2, 1], 2.25 - .08 * dach + (deckel.p[:, 2] - deckel.roh[:, 2]), z)
    faktor = np.where(seitlich | deckel.seiten[2, 0], weit, 1)
    deckel.p = np.stack((STOCK_X + lot[:, 0] * faktor, lot[:, 1] * faktor, z), -1)
    zufall = np.random.RandomState(77)
    for _ in range(9):
        ecke, seite, vor = zufall.uniform(-.27, .27), zufall.randint(0, 4), zufall.randint(0, 2)
        halb, tief = zufall.uniform(.02, .05), zufall.uniform(.004, .011)
        w = .28 + .7 * (halb - tief)
        xy = ((ecke, -w), (ecke, w), (-w, ecke), (w, ecke))[seite]
        deckel.platze((np.array((STOCK_X + xy[0], xy[1], 2.168 + .6 * (halb - tief) if vor else 2.112 - .6 * (halb - tief))), halb))
    deckel.verwittere(.8)
    rand = np.minimum(np.abs(np.abs(lot[:, 0]) - .28), np.abs(np.abs(lot[:, 1]) - .28))
    deckel.kante = np.where(deckel.seiten[2, 1], .5 * stufe(.014, 0, rand), .5 * stufe(.016, 0, np.abs(z - 2.165)))
    steine.append((deckel, 0))

    # Kalkmörtel in den Fugen, einige Millimeter zurückgesetzt
    def moertel(tief, hoch, saat, fase=0):
        s = Stein(tief, hoch, saat)
        if fase:
            for a in (0, 1):
                for b in (0, 1):
                    s.brich_kante(0, a, 1, b, fase, fase=True)
            s.kante[:] = 0
        s.p += .0022 * np.stack([rauschen(s.roh, 40, saat + a, 2) for a in range(3)], -1)
        steine.append((s, 1))

    for nr, x in enumerate((-.507, 1.107)):
        for seite, y in enumerate((-.525, .525)):
            moertel((x - .012, y - .069, .10), (x + .012, y + .069, .674), 200 + 10 * nr + seite)
    moertel((-.652, -.592, .09), (1.252, .592, .118), 230)
    moertel((-1.192, -.292, .09), (-.65, .292, .118), 231)
    moertel((-.675, -.292, .10), (-.652, .292, .440), 232)
    moertel((-1.112, -.212, .435), (-.688, .212, .465), 233)
    moertel((-1.112, -.212, 2.035), (-.688, .212, 2.060), 234, .044)
    # Zwischen Schaft und Trog bleiben 2 cm. Die volle Fuge steht seitlich etwas vor, sonst klafft dort ein schwarzer Spalt.
    zwickel = Stein(ZWICKEL[0], ZWICKEL[1], 235)
    for a, sa, b, sb in ((0, 0, 1, 0), (0, 0, 1, 1), (1, 0, 2, 1), (1, 1, 2, 1), (0, 0, 2, 1)):
        zwickel.brich_kante(a, sa, b, sb, .009)
    zwickel.kante[:] = 0
    zwickel.verwittere(.8)
    steine.append((zwickel, 1))
    return steine


# Halbe Breite der Deckplatte über ihrer Unterkante: Platte, Kehle, Leiste
PROFIL = ((.226, 0), (.236, .004), (.238, .016), (.243, .028), (.253, .040), (.266, .048), (.268, .052),
          (.279, .055), (.280, .058), (.280, .112), (.277, .118), (.272, .120))


def baue_fein(bpy):
    stein = werkstoff(bpy, "Stubensandstein", 420, .0011, .34)
    eisen = werkstoff(bpy, "Schmiedeeisen", 300, .0005, .20)
    objekte = []
    for nr, (s, fuge) in enumerate(feine_steine()):
        objekt = neues_netz(bpy, f"stein{nr}", s.p, s.vierecke)
        objekte.append(male(objekt, stein, lambda n, s=s, fuge=fuge: faerbe_stein(
            s.p, n, s.roh, s.saat, s.kante, s.bruch, s.tiefe, s.alt, np.full(len(s.p), float(fuge)))))
    scheibe = rosette(np.linspace(1, .02, 40), 240)
    leitung = rohr(115, 40, 96, fein=True)
    for name, ringe in (("rosette", scheibe), ("rohr", leitung)):
        p = ringe.reshape(-1, 3)
        objekte.append(male(neues_netz(bpy, name, p, mantel(ringe)), eisen, lambda n, p=p: faerbe_eisen(p)))
    return objekte


# --- Grobes Modell --------------------------------------------------------------------------

class Huelle:
    """Sammelt grobe Flächen. Jede Fläche gehört zu einem Blatt der UV-Karte."""

    def __init__(self):
        self.punkte, self.flaechen, self.blaetter, self.blatt = [], [], [], 0
        self.naehte, self.hart = set(), set()

    def dazu(self, punkte, flaechen, blaetter):
        beginn = len(self.punkte)
        self.punkte += [tuple(map(float, p)) for p in punkte]
        self.flaechen += [tuple(beginn + int(i) for i in f) for f in flaechen]
        self.blaetter += [self.blatt + b for b in blaetter]
        self.blatt += max(blaetter) + 1

    def gruppe(self, flaeche):
        """Harte Blätter behalten ihre eigene Normale, alle übrigen Flächen teilen sie an der Ecke."""
        blatt = self.blaetter[flaeche]
        return blatt if blatt in self.hart else -1

    def ringe(self, ringe, deckel=False, trennung=()):
        """Mantel aus geschlossenen Ringen. `trennung` nennt Ringe, an denen ein neues Blatt beginnt."""
        m, n = ringe.shape[:2]
        beginn = len(self.punkte)
        self.naehte |= {(beginn + i * n, beginn + (i + 1) * n) for i in range(m - 1)}
        flaechen, blaetter = [tuple(f) for f in mantel(ringe)], []
        for i in range(m - 1):
            blaetter += [sum(i >= t for t in trennung)] * n
        if deckel:
            flaechen.append(tuple((m - 1) * n + j for j in range(n)))
            blaetter.append(blaetter[-1])
        self.dazu(ringe.reshape(-1, 3), flaechen, blaetter)


def koerper(bpy, huelle, punkte, flaechen, fasen, segmente, weg=None, schnitte=(), ecke=False, teile=None):
    """Fast die Kanten eines einfachen Körpers und nimmt ihn ohne verdeckte Flächen auf.

    `fasen(a, b)` nennt die Fasenbreite der Kante zwischen zwei Punkten, `weg(mitte, normale)` verdeckte Flächen.
    `teile(mitte)` zerlegt die Oberseite in Streifen, die sich dichter packen lassen als ein Rahmen.
    """
    import bmesh
    from mathutils import Vector

    netz = bpy.data.meshes.new("koerper")
    netz.from_pydata(punkte, [], flaechen)
    netz.update(calc_edges=True)
    breiten = [fasen(np.array(netz.vertices[k.vertices[0]].co), np.array(netz.vertices[k.vertices[1]].co)) for k in netz.edges]
    netz.attributes.new("bevel_weight_edge", "FLOAT", "EDGE").data.foreach_set("value", [b / max(breiten) for b in breiten])
    objekt = bpy.data.objects.new("koerper", netz)
    bpy.context.scene.collection.objects.link(objekt)
    fase = objekt.modifiers.new("fase", "BEVEL")
    fase.width, fase.segments, fase.limit_method, fase.use_clamp_overlap = max(breiten), segmente, "WEIGHT", False
    fertig = objekt.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    b = bmesh.new()
    b.from_mesh(fertig)
    bpy.data.objects.remove(objekt)
    for achse, lage in schnitte:
        richtung = Vector((achse == 0, achse == 1, achse == 2))
        bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=1e-5, plane_co=richtung * lage, plane_no=richtung)
    if ecke:
        n = Vector(np.cross(BRUCH[1] - BRUCH[0], BRUCH[2] - BRUCH[0])).normalized()
        n *= math.copysign(1, n.z)
        schnitt = bmesh.ops.bisect_plane(
            b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=1e-5, plane_co=Vector(BRUCH[0]), plane_no=n, clear_outer=True)
        bmesh.ops.contextual_create(b, geom=[k for k in schnitt["geom_cut"] if isinstance(k, bmesh.types.BMEdge)])
    b.normal_update()
    if weg:
        bmesh.ops.delete(b, geom=[f for f in b.faces if weg(f.calc_center_median(), f.normal)], context="FACES")
    b.verts.index_update()
    blaetter = []
    for f in b.faces:
        werte = [f.normal.x, -f.normal.x, f.normal.y, -f.normal.y, f.normal.z - .02, -f.normal.z]
        blatt = 6 if ecke and f.normal.dot(n) > .999 else max(range(6), key=lambda i: (round(werte[i], 3), i))
        blaetter.append(7 + teile(f.calc_center_median()) if teile and blatt == 4 else blatt)
    if ecke:
        huelle.hart.add(huelle.blatt + 6)
    huelle.dazu([v.co for v in b.verts], [[v.index for v in f.verts] for f in b.faces], blaetter)
    b.free()


def quader(tief, hoch):
    (a, b, c), (d, e, f) = tief, hoch
    punkte = [(a, b, c), (d, b, c), (d, e, c), (a, e, c), (a, b, f), (d, b, f), (d, e, f), (a, e, f)]
    return punkte, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def baue_grob(bpy):
    h = Huelle()
    # Fundament ohne Unterseite und ohne die Fläche unter Trog und Sockel
    verdeckt = ((-.63, 1.23, .57), (-1.17, -.63, .27))
    koerper(
        bpy, h, *quader((-1.28, -.65, -.13), (1.28, .65, .10)),
        lambda a, b: 0 if a[2] < 0 and b[2] < 0 else .022, 2,
        lambda m, n: n.z < -.9 or n.z > .9 and any(x0 < m.x < x1 and abs(m.y) < y for x0, x1, y in verdeckt),
        [(0, -1.17), (0, -.63), (0, 1.23), (1, -.57), (1, -.27), (1, .27), (1, .57)],
        teile=lambda m: 0 if m.y < -.57 else 1 if m.y > .57 else 2 if m.x > 0 else 3)

    # Trog als ein Körper, die Fugen trägt die Normalenkarte
    aussen, flaechen = quader((-.66, -.60, .10), (1.26, .60, .68))
    innen, _ = quader((-.51, -.45, .22), (1.11, .45, .68))
    trog = [f for i, f in enumerate(flaechen) if i > 1]
    trog += [(4 + i, 4 + (i + 1) % 4, 12 + (i + 1) % 4, 12 + i) for i in range(4)]
    trog += [(8 + (i + 1) % 4, 8 + i, 12 + i, 12 + (i + 1) % 4) for i in range(4)] + [(8, 9, 10, 11)]

    def trogkante(a, b):
        if a[2] < .15 and b[2] < .15:
            return 0
        return .026 if a[2] > .6 and b[2] > .6 else .012

    def trogseite(m):
        if m.z < .4:
            return 4
        laengs = abs(m.x - .30) - .885 < abs(m.y) - .525
        return (m.y > 0) if laengs else 2 + (m.x > .30)

    koerper(bpy, h, aussen + innen, trog, trogkante, 3, ecke=True, teile=trogseite)

    # Sockel, rechts stößt er an den Trog
    koerper(
        bpy, h, *quader((-1.20, -.30, .10), (-.655, .30, .45)),
        lambda a, b: 0 if max(a[2], b[2]) < .2 or min(a[0], b[0]) > -.7 else .020 if min(a[2], b[2]) > .4 else .012, 2,
        lambda m, n: n.z < -.9 or n.x > .9 or n.z > .9 and -1.10 < m.x and abs(m.y) < .20,
        [(0, -1.10), (1, -.20), (1, .20)])
    punkte, flaechen = quader(*ZWICKEL)
    h.hart |= {h.blatt + i for i in range(4)}
    h.dazu(punkte, [flaechen[i] for i in (1, 2, 4, 5)], range(4))

    # Schaft: Achteck, dessen Fasen über dem Sockel auslaufen
    def achteck(halb, fase, z):
        g = halb - fase
        return [(STOCK_X + x, y, z) for x, y in (
            (-g, -halb), (g, -halb), (halb, -g), (halb, g), (g, halb), (-g, halb), (-halb, g), (-halb, -g))]

    ringe = np.array([achteck(.22, f, z) for f, z in ((.007, .445), (.007, .53), (.020, .568), (.040, .596), (.046, .62), (.046, 2.055))])
    flaechen, blaetter = [tuple(f) for f in mantel(ringe)], []
    for _ in range(len(ringe) - 1):
        blaetter += [0, 0, 1, 1, 2, 2, 3, 3]
    h.dazu(ringe.reshape(-1, 3), flaechen, blaetter)

    # Deckplatte mit Profil und flacher Pyramide. Der erste Ring liegt im Schaft und schließt die Unterseite,
    # die an den breiten Fasen des Schafts offen zu sehen ist. Sie bekommt eigene Blätter und eine harte Kante.
    ringe = np.array([achteck(.214, .046, 2.047)] + [achteck(w, .006, 2.05 + z) for w, z in (
        (.224, -.003), (.237, .006), (.243, .028), (.253, .040), (.267, .049), (.280, .058), (.280, .110), (.270, .1215))]
        + [achteck(.012, .004, 2.25)])
    flaechen, blaetter = [tuple(f) for f in mantel(ringe)], []
    for i in range(len(ringe) - 1):
        blaetter += [5, 5, 6, 6, 7, 7, 8, 8] if i == 0 else [4] * 8 if i == len(ringe) - 2 else [0, 0, 1, 1, 2, 2, 3, 3]
    flaechen.append(tuple((len(ringe) - 1) * 8 + j for j in range(8)))
    h.hart |= {h.blatt + i for i in range(5, 9)}
    h.dazu(ringe.reshape(-1, 3), flaechen, blaetter + [4])

    h.ringe(rosette((1, .82, .55, .3), 32))
    leitung = rohr(1, 6, 14)
    h.ringe(leitung, deckel=True, trennung=(len(leitung) - 2,))

    return huelle_zu_objekt(bpy, h)


def huelle_zu_objekt(bpy, h):
    """Netz mit Nähten an den Blattgrenzen, flächengewichteten Normalen und gepackter UV-Karte."""
    import bmesh

    netz = bpy.data.meshes.new("laufbrunnen")
    netz.from_pydata(h.punkte, [], h.flaechen)
    netz.update(calc_edges=True)
    netz.shade_smooth()
    b = bmesh.new()
    b.from_mesh(netz)
    b.faces.ensure_lookup_table()
    for kante in b.edges:
        an = {h.blaetter[f.index] for f in kante.link_faces}
        kante.seam = len(an) != 1 or tuple(sorted(v.index for v in kante.verts)) in h.naehte
    b.to_mesh(netz)
    b.free()
    objekt = bpy.data.objects.new("laufbrunnen", netz)
    bpy.context.scene.collection.objects.link(objekt)

    bpy.context.view_layer.objects.active = objekt
    objekt.select_set(True)
    netz.uv_layers.new(name="uv")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=.001)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="AXIS_ALIGNED", margin_method="FRACTION", margin=.004, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")

    # Große Flächen bestimmen die Normale ihrer Ecken. So bleiben sie eben, und nur die Fasen verlaufen.
    summen = {}
    for f in netz.polygons:
        for v in f.vertices:
            k = (v, h.gruppe(f.index))
            summen[k] = summen.get(k, 0) + np.array(f.normal) * f.area
    netz.normals_split_custom_set([
        tuple(n / np.linalg.norm(n)) for f in netz.polygons for v in f.vertices
        for n in (summen[v, h.gruppe(f.index)],)])
    return objekt


def baue(bpy):
    return baue_fein(bpy), baue_grob(bpy)
