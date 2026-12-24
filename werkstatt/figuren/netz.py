"""Gemeinsames Netz aller Köpfe: eine UV-Lage mit viel Platz fürs Gesicht, Nahtkanten, Ringe um Mund und Lider."""

import numpy as np

MUND, AUGENHOEHLE, ZAEHNE, ZUNGE = 1, 2, 3, 4


def _insel(grund, f):
    u = grund.uv[[e[1] for e in f]].mean(0)
    return MUND if u[1] < .14 and u[0] > .7 else AUGENHOEHLE if u[0] < .2 else 0


class Kopfnetz:
    def __init__(self, bpy, grund, mittel):
        import bmesh
        flaechen = [[e[0] for e in f] for f in grund.ausschnitt()]
        self.art = np.array([_insel(grund, f) for f in grund.ausschnitt()])
        p = mittel
        self.ids = np.array(sorted({i for f in flaechen for i in f}))
        self.mitte_x = np.array([p[f][:, 0].mean() for f in flaechen])
        nr = {a: b for b, a in enumerate(self.ids)}
        self.flaechen = [[nr[i] for i in f] for f in flaechen]
        self.kopfpunkte = len(self.ids)
        netz = bpy.data.meshes.new("kopfnetz")
        netz.from_pydata(p[self.ids].tolist(), [], self.flaechen)
        o = bpy.data.objects.new("kopfnetz", netz)
        bpy.context.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        b = bmesh.new()
        b.from_mesh(netz)
        self.mundrand, self.lidrand, nachbarn = set(), set(), {}
        for e in b.edges:
            a, c = (x.index for x in e.verts)
            nachbarn.setdefault(a, []).append(c)
            nachbarn.setdefault(c, []).append(a)
            v, fs = [x.co for x in e.verts], e.link_faces
            hinten = all(abs(q.x) < .004 and q.z < (.8 if q.y > 8.3 else .55 if q.y > 7.5 else .35) for q in v)
            if len(fs) == 2 and self.art[fs[0].index] != self.art[fs[1].index]:
                e.seam = True
                (self.mundrand if MUND in (self.art[fs[0].index], self.art[fs[1].index]) else self.lidrand).update((a, c))
            elif hinten:
                e.seam = True
        b.to_mesh(netz)
        b.free()
        netz.uv_layers.new(name="u")
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=200, margin=.01)
        bpy.ops.object.mode_set(mode="OBJECT")
        uv = np.array([q.uv[:] for q in netz.uv_layers[0].data])
        schleifen = [list(f.loop_indices) for f in netz.polygons]
        bpy.data.objects.remove(o)
        self.uv = self._lege(uv, schleifen)
        self.mundring = self._ringe(nachbarn, self.mundrand)
        self.lidring = self._ringe(nachbarn, self.lidrand)
        # Ecken als Paare aus Punkt und UV, Dreiecke darüber.
        paare, self.dreiecke, self.dreieck_art = {}, [], []
        for f, s, art in zip(self.flaechen, schleifen, self.art):
            e = [paare.setdefault((i, tuple(np.round(self.uv[k], 6))), len(paare)) for i, k in zip(f, s)]
            for k in range(2, len(e)):
                self.dreiecke.append((e[0], e[k - 1], e[k]))
                self.dreieck_art.append(art)
        self._gebiss(grund, mittel, paare)
        reihe = np.argsort(np.array(self.dreieck_art) != 0, kind="stable")
        self.dreiecke, self.dreieck_art = np.array(self.dreiecke)[reihe], np.array(self.dreieck_art)[reihe]
        self.punkt = np.array([a for a, _ in paare])
        self.eck_uv = np.array([b for _, b in paare])

    def _lege(self, uv, schleifen):
        """Dreht die Kopfinsel aufrecht, vergrößert das Gesicht und stellt Mund und Augenhöhlen klein daneben."""
        aus = np.zeros_like(uv)
        inseln = {}
        for k, s in enumerate(schleifen):
            inseln.setdefault((self.art[k], self._seite(k)), []).extend(s)
        for (art, seite), s in inseln.items():
            s = np.unique(s)
            u = np.column_stack((-uv[s, 1], uv[s, 0]))
            u = (u - u.min(0)) / np.ptp(u, axis=0)
            if art == 0:
                u = np.column_stack((self._dehne(u[:, 0], .5, .19, 1.9), self._dehne(u[:, 1], .46, .19, 1.3)))
                aus[s] = [.004, .004] + u * [.992, .885]
            elif art == MUND:
                aus[s] = [.44, .895] + u * [.12, .1]
            else:
                aus[s] = [.58 + .07 * seite, .905] + u * [.06, .07]
        return aus

    def _seite(self, k):
        return 0 if self.art[k] != AUGENHOEHLE else int(self.mitte_x[k] > 0)

    @staticmethod
    def _dehne(x, mitte, weite, kraft):
        g = np.linspace(0, 1, 2001)
        d = np.cumsum(1 + kraft * np.exp(-((g - mitte) / weite) ** 2 * .5))
        return np.interp(x, g, (d - d[0]) / (d[-1] - d[0]))

    def _gebiss(self, grund, p, paare):
        """Zähne und Zunge hängen am selben Netz, damit sie jedem Mund ohne eigenen Zeichenaufruf folgen."""
        for k, (gruppe, flaechen) in enumerate(grund.gebiss.items()):
            ids = np.array(sorted({i for f in flaechen for i in f}))
            nr = {a: len(self.ids) + b for b, a in enumerate(ids)}
            q = p[ids]
            u = (q - q.min(0)) / np.ptp(q, axis=0)
            if k < 2:   # entlang des Zahnbogens
                w = np.arctan2(q[:, 0], q[:, 2] - q[:, 2].min() + .1)
                uv = np.column_stack(((w - w.min()) / np.ptp(w), u[:, 1])) * [.38, .042] + [.02, .905 + .048 * k]
            else:
                uv = u[:, [0, 2]] * [.1, .085] + [.74, .905]
            ort = {int(a): tuple(np.round(b, 6)) for a, b in zip(ids, uv)}
            self.ids = np.concatenate((self.ids, ids))
            for f in flaechen:
                e = [paare.setdefault((nr[i], ort[i]), len(paare)) for i in f]
                for j in range(2, len(e)):
                    self.dreiecke.append((e[0], e[j - 1], e[j]))
                    self.dreieck_art.append(ZAEHNE if k < 2 else ZUNGE)
        fehlt = len(self.ids) - len(self.mundring)
        self.mundring = np.concatenate((self.mundring, np.full(fehlt, 99)))
        self.lidring = np.concatenate((self.lidring, np.full(fehlt, 99)))

    def _ringe(self, nachbarn, start):
        d = np.full(len(self.ids), 99)
        rand = list(start)
        d[rand] = 0
        for i in rand:
            for j in nachbarn[i]:
                if d[j] == 99:
                    d[j] = d[i] + 1
                    rand.append(j)
        return d
