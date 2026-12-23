"""Komponiert und rendert die Musikstücke des Spiels nach assets/audio.

    python3 werkstatt/klang/musik.py --quelle ../vsco-2-ce [--stueck Kirche] [--ziel assets/audio]

Alle Stücke tragen dasselbe Thema, den „Ruf von den Härten“ in D dorisch: eine eigene Komposition für Jettenburg.
Jeder Ort und jede Tageszeit setzt es anders, langsam und weit, die Streicher tragen. Takte trennt |, ein Ton heißt „d5:2“ (Tonname, Oktave, Länge in Schlägen), r ist eine Pause.
Akkorde stehen je Takt, zwei in einem Takt teilen ihn. D5 ist die leere Quinte.
"""
import argparse
import re
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np

from instrumente import HALBTON, RATE, SAMMLUNG, Laute, Sampler, falte, hall, lies, schreibe

ZIEL_LUFS = -19.


def midi(name):
    m = re.fullmatch(r'([a-g])(#|b)?(\d)', name)
    return 12 * (int(m[3]) + 1) + HALBTON[m[1].upper()] + {'#': 1, 'b': -1, None: 0}[m[2]]


def takte(text, schlaege):
    """Melodie als Liste je Takt von (Beginn, Länge, Ton oder None). Ein falsch gezählter Takt bricht ab."""
    aus = []
    for nr, takt in enumerate(text.split('|')):
        an, liste = 0., []
        for wort in takt.split():
            ton, _, laenge = wort.partition(':')
            l = float(laenge or 1)
            liste.append((an, l, None if ton == 'r' else midi(ton)))
            an += l
        assert abs(an - schlaege) < 1e-6, f'Takt {nr + 1} hat {an} statt {schlaege} Schläge: {takt}'
        aus.append(liste)
    return aus


def akkord(name):
    m = re.fullmatch(r'([A-G])(#|b)?(m|5)?', name)
    grund = (HALBTON[m[1]] + {'#': 1, 'b': -1, None: 0}[m[2]]) % 12
    return [grund, (grund + 7) % 12] if m[3] == '5' else [grund, (grund + (3 if m[3] else 4)) % 12, (grund + 7) % 12]


def lage(klassen, unten, oben, vorher=None):
    """Drei Stimmen im Bereich, möglichst nah an der vorigen Lage."""
    toene = {k: [n for n in range(unten, oben + 1) if n % 12 == k] for k in klassen}
    # Die leere Quinte verdoppelt Grundton oder Quinte, je nachdem, was in den Bereich passt.
    wahl = [klassen] if len(klassen) == 3 else [klassen + [k] for k in klassen]
    kandidaten = [sorted(c) for w in wahl for c in product(*(toene[k] for k in w)) if len(set(c)) == 3 and max(c) - min(c) < 20]
    mitte = vorher or [unten + (oben - unten) * f for f in (.25, .5, .75)]
    return min(kandidaten, key=lambda c: sum(abs(a - b) for a, b in zip(c, mitte)))


class Satz:
    """Ein Stück beim Entstehen: Spuren sammeln Töne in Schlägen, zum Schluss entsteht das Stereobild."""
    lager = {}

    def __init__(self, quelle, tempo, schlaege, takte_gesamt, saat, raum, nass, schluss=4.):
        self.quelle, self.spb, self.schlaege = quelle, 60 / tempo, schlaege
        self.zufall = np.random.default_rng(saat)
        self.ende = takte_gesamt * schlaege
        self.dauer = self.zeit(self.ende) + schluss
        n = int(self.dauer * RATE)
        self.trocken, self.nass = np.zeros((2, n)), np.zeros((2, n))
        self.raum, self.anteil = hall(raum, saat), nass

    def zeit(self, schlag):
        # Die letzten vier Schläge werden breiter.
        z = max(0, schlag - (self.ende - 4))
        return (schlag + .055 * z * z) * self.spb

    def instrument(self, name):
        if name not in Satz.lager:
            Satz.lager[name] = Laute() if name == 'laute' else Sampler(self.quelle, name)
        return Satz.lager[name]

    def mische(self, y, sekunde, pan, hallanteil):
        assert sekunde < self.dauer, 'Ton hinter dem Ende des Stücks, Zahl der Takte prüfen'
        i = max(0, int(sekunde * RATE))
        y = y[:self.trocken.shape[1] - i]
        w = (pan + 1) * np.pi / 4
        for k, g in enumerate((np.cos(w), np.sin(w))):
            self.trocken[k, i:i + len(y)] += y * g
            self.nass[k, i:i + len(y)] += y * (.5 * g + .35) * hallanteil

    def ton(self, name, schlag, laenge, n, staerke, pan=0., hallanteil=1., frei=.012):
        s = self.zeit(schlag)
        d = self.zeit(schlag + laenge) - s
        s += self.zufall.normal(0, frei)
        self.mische(self.instrument(name).spiele(n, d * .97, staerke * self.zufall.uniform(.92, 1.08)), s, pan, hallanteil)

    def schlagwerk(self, dateien, schlag, staerke, pan=0., hallanteil=.6, hoehe=1.):
        datei = dateien[self.zufall.integers(len(dateien))]
        if datei not in Satz.lager:
            y = lies(Path(self.quelle) / 'Percussion' / datei)
            y = y[max(0, np.argmax(np.abs(y) > .05 * np.abs(y).max()) - 40):][:3 * RATE]
            Satz.lager[datei] = y / np.abs(y).max() * .5
        y = Satz.lager[datei]
        if hoehe != 1.:
            y = np.interp(np.arange(0, len(y) - 1, hoehe), np.arange(len(y)), y)
        y = y.copy()
        y[-2000:] *= np.linspace(1, 0, 2000)
        self.mische(y * staerke * self.zufall.uniform(.85, 1.1), self.zeit(schlag) + self.zufall.normal(0, .006), pan, hallanteil)

    def melodie(self, name, ab, noten, staerke, pan=0., versatz=0, triller=0., hallanteil=1.):
        """Gesungene Linie: Bogen über vier Takte, betonte Taktanfänge, bei triller > 0 Pralltriller auf langen Tönen."""
        for i, takt in enumerate(noten):
            for an, l, n in takt:
                if n is None:
                    continue
                bogen = .86 + .2 * np.sin(np.pi * ((i % 4) + an / self.schlaege) / 4)
                s, n = ab + i * self.schlaege + an, n + versatz
                k = staerke * bogen * (1.06 if an == 0 else 1)
                if triller and l >= 2 and self.zufall.random() < triller:
                    kurz = min(.16, .07 / self.spb)
                    stufe = 2 if (n % 12) not in (4, 11, 9) else 1
                    self.ton(name, s, kurz, n, k, pan, hallanteil, .003)
                    self.ton(name, s + kurz, kurz, n + stufe, k * .85, pan, hallanteil, .003)
                    self.ton(name, s + 2 * kurz, l - 2 * kurz, n, k, pan, hallanteil, .003)
                else:
                    self.ton(name, s, l, n, k, pan, hallanteil)

    def flaeche(self, name, ab, akkorde, staerke, unten, oben, pan=0.):
        vorher = None
        for s, l, k in self.harmonie(ab, akkorde):
            vorher = lage(k, unten, oben, vorher)
            for j, n in enumerate(vorher):
                self.ton(name, s, l, n, staerke, pan + (j - 1) * .22, 1.2, .025)

    def grund(self, name, ab, akkorde, staerke, unten, pan=0., teile=1):
        """Grundton je Akkord, bei teile = 2 mit der Quinte auf der zweiten Hälfte."""
        for s, l, k in self.harmonie(ab, akkorde):
            n = unten + (k[0] - unten) % 12
            self.ton(name, s, l / teile, n, staerke, pan)
            if teile == 2:
                self.ton(name, s + l / 2, l / 2, n + 7 if n + 7 < unten + 14 else n - 5, staerke * .8, pan)

    def zupfen(self, name, ab, akkorde, staerke, unten, oben, muster, pan=0.):
        """Gebrochene Akkorde. muster: Stufen 0 bis 4 je Schritt, None pausiert, alle Schritte füllen den Takt."""
        vorher = None
        for s, l, k in self.harmonie(ab, akkorde):
            vorher = lage(k, unten, oben, vorher)
            leiter = [unten - 12 + (k[0] - unten) % 12, *vorher, vorher[0] + 12]
            schritt = self.schlaege / len(muster)
            for i in range(int(round(l / schritt))):
                m = muster[i % len(muster)]
                if m is not None:
                    self.ton(name, s + i * schritt, schritt * 2.4, leiter[m], staerke * (1.15 if i == 0 else .82), pan, .9)

    def harmonie(self, ab, akkorde):
        for i, takt in enumerate(akkorde.split('|')):
            teile = takt.split()
            l = self.schlaege / len(teile)
            for j, name in enumerate(teile):
                yield ab + i * self.schlaege + j * l, l, akkord(name)

    def fertig(self):
        nass = np.array([falte(self.nass[k], self.raum[k]) for k in (0, 1)])
        y = self.trocken + nass * self.anteil
        aus = int(2.5 * RATE)
        y[:, -aus:] *= np.cos(np.linspace(0, np.pi / 2, aus)) ** 2
        f = np.fft.rfftfreq(y.shape[1], 1 / RATE)
        g = 1 / (1 + (38 / np.maximum(f, 1)) ** 4) / (1 + (f / 13500) ** 6)
        return np.array([np.fft.irfft(np.fft.rfft(k) * g, len(k)) for k in y])


# --- Das Thema und seine Fassungen ----------------------------------------------------------------------------------

THEMA = 'd4:1.5 a4:.5 a4:2 | f4:1.5 c5:.5 c5:2 | c5:1.5 d5:.5 e5:2 | d5:3 b4 | f5:2 e5:1.5 d5:.5 | c5:2 a4:1.5 c5:.5 | d5:1.5 b4:.5 c#5:2 | d5:4'
HARMONIE = 'Dm|F|C|G|Dm|F|G A|D5'
# Äolisch für die Burgstelle: B statt H, die Subdominante wird Moll.
THEMA_MOLL, HARMONIE_MOLL = THEMA.replace('b4', 'bb4'), 'Dm|F|C|Gm|Dm|F|Gm A|D5'
RUF = 'd4:1.5 a4:.5 a4:2 | a4:4'
GEGEN = 'a3:4 | a3:2 c4:2 | g3:2 c4:2 | b3:4 | a3:2 d4:2 | c4:2 f4:2 | d4:2 e4:2 | d4:4'
VIERTEL = [0, 2, 3, 2]


def tief(s, ab, har, kraft=1.):
    """Der Bass: Kontrabass und Celli im Einklang, dazu Celli eine Oktave höher, damit er auch auf kleinen Lautsprechern trägt."""
    s.grund('bass', ab, har, 1.05 * kraft, 38)
    s.grund('celli', ab, har, .6 * kraft, 38)
    s.grund('celli', ab, har, .42 * kraft, 50)


def weit(q, tempo, saat, raum, nass, ruf, eins, zwei, zupf=None, grundklang='bratschen', gegen=None, pauke=False,
         blech=False, fell=False, moll=False, bass=1., schluss='fidel'):
    """Die gemeinsame Form: Ruf, Thema, Ruf, Thema voller, Ausklang mit dem Ruf.
    ruf und schluss: (Instrument, Oktavversatz). eins, zwei: Listen aus (Instrument, Stärke, Pan, Versatz). zupf: (Instrument, Muster, Stärke)."""
    s = Satz(q, tempo, 4, 26, saat, raum, nass, 6.)
    har = HARMONIE_MOLL if moll else HARMONIE
    T = takte(THEMA_MOLL if moll else THEMA, 4)
    g4 = 'Gm' if moll else 'G'

    def teil(ab, akkorde, stark):
        s.flaeche(grundklang, ab, akkorde, .2 * stark, 53 if grundklang == 'bratschen' else 50, 69 if grundklang == 'bratschen' else 66)
        tief(s, ab, akkorde, bass * stark)
        if zupf:
            s.zupfen(zupf[0], ab, akkorde, zupf[2], 57 if zupf[0] == 'harfe' else 50, 74 if zupf[0] == 'harfe' else 67, zupf[1], .35)
        if fell:
            for i in range(len(akkorde.split('|'))):
                s.schlagwerk([f'BDrumNewhit_v2_rr{k}_Sum.wav' for k in (1, 2)], ab + 4 * i, .4, 0, 1.)

    teil(0, 'D5|D5', .8)
    s.melodie(ruf[0], 0, takte(RUF, 4), .5, .25, ruf[1])
    for name, k, pan, v in eins:
        s.melodie(name, 8, T, k, pan, v)
    teil(8, har, 1.)
    s.melodie(ruf[0], 40, takte(RUF, 4), .55, .25, ruf[1])
    teil(40, 'Dm|' + g4, 1.)
    for name, k, pan, v in zwei:
        s.melodie(name, 48, T, k, pan, v)
    if gegen:
        s.melodie(gegen, 48, takte(GEGEN.replace('b3', 'bb3') if moll else GEGEN, 4), .5, .3)
    teil(48, har, 1.15)
    if blech:
        s.flaeche('posaune', 64, 'Dm|F|' + g4 + ' A|D5', .16, 45, 62)
    if pauke:
        for t in (48, 64):
            s.ton('pauke', t, 2, 38, .45, .15, 1., .004)
    s.melodie(ruf[0], 80, takte('d4:1.5 a4:.5 a4:2 | f4:1.5 c5:.5 c5:2', 4), .5, .25, ruf[1])
    s.melodie(schluss[0] if isinstance(schluss, tuple) else schluss, 88, takte('d4:1.5 a4:.5 a4:2 | d5:4', 4), .55, -.1, schluss[1] if isinstance(schluss, tuple) else 0)
    teil(80, 'Dm|F|Dm|D5', .9)
    s.flaeche(grundklang, 96, 'D5|D5', .18, 53, 69)
    tief(s, 96, 'D5|D5', bass * .8)
    return s.fertig()


def ochsen(q):
    """Im Ochsen: das Thema im wiegenden Dreier, Fidel und Geigen über gezupftem Bass, die Laute leise."""
    s = Satz(q, 96, 3, 40, 241, 1.2, .4, 4.)
    t = 'd4 a4:2 | f4 c5:2 | c5 d5 e5 | d5:2 b4 | f5:2 e5:.5 d5:.5 | c5:2 a4 | d5 b4 c#5 | d5:3'
    h = 'Dm|F|C|G|Dm|F|A|D5'
    T = takte(t, 3)

    def wiegen(ab, har, stark=1.):
        s.grund('zupfbass', ab, har, .9 * stark, 38, .05)
        s.grund('celli', ab, har, .36 * stark, 38)
        s.grund('celli', ab, har, .24 * stark, 50)
        s.zupfen('laute', ab, har, .2, 50, 67, [None, 2, 3], .4)
        s.flaeche('bratschen', ab, har, .18 * stark, 53, 69)
        for i in range(len(har.split('|'))):
            s.schlagwerk([f'Tumba-HitN_v2_rr{k}_Sum.wav' for k in (1, 2)], ab + 3 * i, .3, -.1, .5, .82)

    wiegen(0, 'D5|D5|D5|D5', .8)
    s.melodie('fidel', 6, takte('d4 a4:2 | a4:3', 3), .6, -.15)
    s.melodie('fidel', 12, T, .8, -.15, 0, .15)
    wiegen(12, h)
    s.melodie('geigen', 36, T, .85, -.2)
    s.melodie('fidel', 36, takte('f4:3|a4:3|g4:3|g4:3|a4:3|a4:2 f4|e4:3|f#4:3', 3), .45, .15)
    wiegen(36, h)
    s.melodie('horn', 60, takte('d4 a4:2 | a4:3 | f4 c5:2 | c5:3', 3), .5, .25)
    wiegen(60, 'Dm|Dm|F|C')
    s.melodie('geigen', 72, T, .8, -.2, 12)
    s.melodie('fidel', 72, T, .65, .1)
    s.melodie('horn', 72, takte('a3:3|a3:3|g3:3|b3:3|a3:3|c4:3|c#4:3|d4:3', 3), .4, .3)
    wiegen(72, h, 1.1)
    s.melodie('fidel', 96, takte('d4 a4:2 | f4 c5:2 | d4 a4:2 | d5:3', 3), .65, -.15)
    wiegen(96, 'Dm|F|Dm|D5', .9)
    wiegen(108, 'D5|D5|D5|D5', .7)
    return s.fertig()


def ruf(q):
    """Der Ruf von den Härten. D dorisch: Quintruf D–A im Horn, zweimal höher gesetzt, Gipfel auf F, dorische Sexte H."""
    s = Satz(q, 88, 4, 26, 211, 3.2, .7, 6.)
    T = takte(THEMA, 4)
    trommel = [f'BDrumNewhit_v5_rr{i}_Sum.wav' for i in (1, 2)]

    def treiben(name, ab, akkorde, staerke, unten, pan):
        """Kurze Striche in Achteln: Grundton, Grundton, Quinte, Grundton."""
        for a, l, k in s.harmonie(ab, akkorde):
            g = unten + (k[0] - unten) % 12
            for i in range(int(l * 2)):
                n = g + (7 if i % 4 == 2 else 12 if i % 8 == 7 else 0)
                s.ton(name, a + i / 2, .4, n, staerke * (1.25 if i % 4 == 0 else .8), pan, .7, .006)

    def pauke(schlag, n, staerke):
        s.ton('pauke', schlag, 2, n, staerke, .15, 1., .004)

    # Vorspiel: tiefes D, ferner Ruf
    s.schlagwerk(['gongHit_mf.wav'], 0, .5, 0, 1.2)
    s.grund('bass', 0, 'D5|D5|D5|D5', .5, 38)
    s.grund('celli', 0, 'D5|D5|D5|D5', .3, 38)
    treiben('celli_kurz', 8, 'D5|D5', .3, 38, -.2)
    s.melodie('horn', 8, takte('d4:1.5 a4:.5 a4:2 | a4:4', 4), .5, .25)
    # Erstes Mal: Horn allein über treibenden Celli
    s.melodie('horn', 16, T, .8, .2)
    treiben('celli_kurz', 16, HARMONIE, .36, 38, -.2)
    s.grund('bass', 16, HARMONIE, .5, 38)
    s.flaeche('bratschen', 16, HARMONIE, .2, 53, 69)
    s.flaeche('geigen', 32, 'Dm|F|G A|D5', .2, 62, 78)
    treiben('bratschen_kurz', 32, 'Dm|F|G A|D5', .26, 50, .2)
    for t in range(4, 12):
        pauke(4 * t, 38, .3 if t < 8 else .45)
        s.schlagwerk(trommel, 4 * t, .25 if t < 8 else .4, 0, .8)
    # Anlauf
    s.melodie('geigen', 48, takte('d5:2 g5:2 | a5:4', 4), .7, -.2)
    s.melodie('horn', 48, takte('b3:2 d4:2 | e4:2 c#4:2', 4), .7, .2)
    s.flaeche('posaune', 48, 'G|A', .4, 45, 62)
    s.grund('tuba', 48, 'G|A', .5, 38)
    s.grund('bass', 48, 'G|A', .6, 38)
    treiben('celli_kurz', 48, 'G|A', .45, 38, -.2)
    treiben('bratschen_kurz', 48, 'G|A', .35, 50, .2)
    for i in range(16):
        pauke(52 + i / 4, 45, .12 + .05 * i)
    # Zweites Mal: alle
    s.schlagwerk(['cymbal-crash1_ff_rr1.wav'], 56, .5, 0, 1.)
    s.schlagwerk(['cymbal-crash1_mf_rr1.wav'], 72, .45, 0, 1.)
    s.melodie('geigen', 56, T, 1.1, -.25, 12)
    s.melodie('geigen', 56, T, .7, -.15)
    s.melodie('trompete', 56, T, .55, .1)
    s.melodie('horn', 56, takte('a3:4 | a3:2 c4:2 | g3:2 c4:2 | b3:4 | a3:2 d4:2 | c4:2 f4:2 | d4:2 e4:2 | d4:4', 4), .8, .3)
    s.flaeche('posaune', 56, HARMONIE, .42, 45, 62)
    s.flaeche('orgel', 56, HARMONIE, .16, 50, 66)
    s.grund('tuba', 56, HARMONIE, .55, 38)
    s.grund('bass', 56, HARMONIE, .65, 38)
    treiben('celli_kurz', 56, HARMONIE, .5, 38, -.2)
    treiben('bratschen_kurz', 56, HARMONIE, .4, 50, .2)
    for a, l, k in s.harmonie(56, HARMONIE):
        g = 38 + (k[0] - 38) % 12
        pauke(a, g, .9)
        s.schlagwerk(trommel, a, .7, 0, .8)
        if l == 4:
            pauke(a + 2.5, g, .4)
            pauke(a + 3, g, .55)
            pauke(a + 3.5, g, .7)
    # Schluss: der Klang steht, dann bleibt der Ruf allein in der Fidel
    s.schlagwerk(['gongHit_f.wav'], 88, .5, 0, 1.2)
    for z, n in ((0, 38), (1.5, 45), (2, 38)):
        pauke(88 + z, n, .9)
    s.schlagwerk(trommel, 88, .8, 0, .8)
    s.flaeche('posaune', 88, 'D5|D5', .4, 45, 62)
    s.flaeche('geigen', 88, 'D5|D5|D5|D5', .5, 62, 81)
    s.melodie('horn', 88, takte('d4:4|a3:4', 4), .7, .3)
    s.grund('tuba', 88, 'D5|D5', .5, 38)
    s.grund('bass', 88, 'D5|D5|D5|D5', .6, 38)
    s.melodie('fidel', 96, takte('d4:1.5 a4:.5 a4:2 | d5:4', 4), .6, -.1)
    return s.fertig()


STUECKE = {
    'Markt': lambda q: weit(q, 72, 227, 2.8, .7, ('horn', 0), [('celli', .9, -.15, -12)], [('geigen', .9, -.2, 0), ('celli', .6, .1, -12)],
                            ('harfe', VIERTEL, .4), gegen='horn', pauke=True, blech=True),
    'Feld': lambda q: weit(q, 76, 251, 2.4, .6, ('floete', 12), [('fidel', .8, -.15, 0)], [('geigen', .85, -.2, 0), ('floete', .4, .25, 12)],
                           ('harfe', VIERTEL, .4), gegen='horn', schluss=('floete', 12)),
    'Kirche': lambda q: weit(q, 60, 257, 4.2, .95, ('orgel', 0), [('orgel', .6, 0, 0)], [('bratschen', .8, -.1, 0), ('celli', .6, .1, -12)],
                             grundklang='orgel', gegen='horn', schluss=('orgel', 0)),
    'Bach': lambda q: weit(q, 69, 263, 2.2, .6, ('floete_v', 12), [('floete_v', .8, .15, 12)], [('geigen', .8, -.2, 0), ('floete_v', .45, .2, 12)],
                           ('harfe', [0, None, 2, 3, 4, None, 3, 2], .34), bass=.85, schluss=('floete_v', 12)),
    'Burg': lambda q: weit(q, 58, 269, 3.2, .8, ('celli', -12), [('celli', .95, -.1, -12)], [('horn', .7, .2, 0), ('celli', .7, -.15, -12)],
                           ('harfe', [0, None, 2, None], .36), fell=True, moll=True, schluss=('celli', -12)),
    'Morgen': lambda q: weit(q, 66, 271, 2.4, .6, ('floete', 12), [('floete', .8, .15, 12)], [('geigen', .7, -.2, 0), ('fidel', .5, .1, 0)],
                             ('harfe', VIERTEL, .45), bass=.8, schluss=('floete', 12)),
    'Abend': lambda q: weit(q, 63, 277, 1.9, .5, ('fidel', 0), [('fidel', .8, -.1, 0)], [('celli', .9, -.15, -12), ('fidel', .5, .15, 0)],
                            ('laute', VIERTEL, .22), gegen='horn'),
    'Nacht': lambda q: weit(q, 56, 281, 3.6, .9, ('harfe', 12), [('harfe', .9, .1, 12)], [('floete', .55, .2, 12), ('harfe', .6, -.1, 0)],
                            ('harfe', [0, None, 3, None], .3), bass=.8, schluss=('harfe', 12)),
    'Ochsen': ochsen,
    'Ruf': ruf,
}


def baue(auftrag):
    name, quelle, ziel = auftrag
    y = STUECKE[name](quelle)
    pfad = Path(ziel) / (name + '.mp3')
    laut, spitze = schreibe(pfad, y, ZIEL_LUFS)
    return f'{name}: {y.shape[1] / RATE:.1f} s, {laut:.1f} LUFS, Spitze {spitze:.1f} dB, {pfad.stat().st_size / 1e6:.2f} MB'


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--quelle', required=True, help='Klon von https://github.com/sgossner/VSCO-2-CE')
    p.add_argument('--stueck', choices=STUECKE, action='append')
    p.add_argument('--ziel', default=str(Path(__file__).resolve().parents[2] / 'assets/audio'))
    o = p.parse_args()
    with ProcessPoolExecutor() as pool:
        for zeile in pool.map(baue, [(n, o.quelle, o.ziel) for n in o.stueck or STUECKE]):
            print(zeile, flush=True)
