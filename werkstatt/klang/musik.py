"""Komponiert und rendert die Musikstücke des Spiels nach assets/audio.

    python3 werkstatt/klang/musik.py --quelle ../vsco-2-ce [--stueck Kirche] [--ziel assets/audio]

Alle Melodien und Sätze sind eigene Kompositionen für Jettenburg in Kirchentonarten der Zeit um 1520.
Die Partitur steht unten in STUECKE: Takte trennt |, ein Ton heißt „d5:2“ (Tonname, Oktave, Länge in Schlägen), r ist eine Pause.
Akkorde stehen je Takt, zwei in einem Takt teilen ihn. D5 ist die leere Quinte.
"""
import argparse
import re
from concurrent.futures import ProcessPoolExecutor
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
    from itertools import product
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

    def schrumm(self, name, ab, akkorde, staerke, unten, oben, schlaege, pan=0.):
        """Angeschlagene Akkorde, die Saiten kurz nacheinander."""
        for s, l, k in self.harmonie(ab, akkorde):
            for z in schlaege:
                if z < l:
                    for j, n in enumerate(lage(k, unten, oben)):
                        self.ton(name, s + z + j * .018 / self.spb, 1.6, n, staerke * (1 if z == 0 else .7), pan, .7, .004)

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


# --- Die Stücke -------------------------------------------------------------------------------------------------------

def morgen(q):
    """Erstes Licht, G mixolydisch: Harfe allein, dann singt die Flöte, die Bratschen kommen mit der Sonne."""
    s = Satz(q, 88, 3, 40, 11, 1.7, .5)
    a = 'g4 a4 b4 | d5:2 b4 | c5 b4 a4 | b4:3 | g4 a4 b4 | e5:2 d5 | b4 a4:1.5 g4:.5 | a4:3 | g4 a4 b4 | d5:2 e5 | g5 e5 d5 | e5:3 | c5 d5 e5 | d5 b4 g4 | a4 b4:.5 a4:.5 f#4 | g4:3'
    ha = 'G|G|C|G|G|C|Em|D|G|G|C|C|C|G|D|G'
    b = 'd5 e5 d5 | c5:2 a4 | c5 d5 c5 | b4:2 g4 | a4 b4 c5 | d5 c5 a4 | c5 a4 f4 | g4:3'
    hb = 'G|F|F|G|Am|Dm|F|G'
    A, B = takte(a, 3), takte(b, 3)
    w = [0, 2, 3, 4, 3, 2]
    s.zupfen('harfe', 0, 'G|G|C|G', .75, 57, 74, w, -.25)
    s.zupfen('harfe', 12, ha, .7, 57, 74, w, -.25)
    s.melodie('floete', 12, A, .85, .2, 12, .25)
    s.flaeche('bratschen', 12 + 24, 'G|G|C|C|C|G|D|G', .2, 55, 71)
    s.zupfen('harfe', 60, hb, .7, 57, 74, w, -.25)
    s.melodie('fidel', 60, B, .7, -.12, 0, .3)
    s.grund('celli', 60, hb, .4, 43)
    s.flaeche('bratschen', 60, hb, .22, 55, 71)
    s.zupfen('harfe', 84, 'G|G|C|C|C|G|D|G|C|G|G|G5', .7, 57, 74, w, -.25)
    s.melodie('floete', 84, A[8:], .85, .2, 12, .25)
    s.melodie('fidel', 84, takte('b4:3|b4:2 c5|e5 c5 b4|c5:3|a4 b4 c5|b4 g4 d4|c5:2 a4|b4:3', 3), .42, -.2)
    s.grund('celli', 84, 'G|G|C|C|C|G|D|G|C|G|G|G5', .42, 43)
    s.flaeche('bratschen', 84, 'G|G|C|C|C|G|D|G|C|G|G|G', .22, 55, 71)
    return s.fertig()


def kirche(q):
    """Sankt Ulrich, D dorisch: Orgel und tiefe Streicher unter einer Linie wie aus dem Choral."""
    s = Satz(q, 58, 4, 20, 23, 4.2, .95, 6.)
    a = 'd4:2 f4 e4 | d4:3 c4 | d4 f4 g4:2 | a4:4 | a4:2 c5 b4 | a4 g4 f4:2 | f4 g4 e4:2 | d4:4'
    ha = 'Dm|Dm C|Dm C|Am|Am|F Dm|Dm C|D5'
    b = 'a4:2 d5:2 | c5 b4 a4:2 | g4:2 a4 b4 | c5:4 | a4:2 g4 f4 | e4:2 g4:2 | f4 e4 d4 c4 | d4:4'
    hb = 'Dm|Am|G|C|F|C|Dm C|D5'
    A, B = takte(a, 4), takte(b, 4)
    s.grund('celli', 0, 'D5|D5', .5, 38)
    s.melodie('orgel', 8, A, .62, 0, 0)
    s.flaeche('orgel', 8, ha, .24, 50, 66)
    s.grund('celli', 8, ha, .42, 38)
    s.melodie('bratschen', 40, B, .75, -.1, 0)
    s.melodie('floete', 56, takte('c5:4|a4:2 c5:2|g4:2 c5:2|a4:2 g4:2|a4:4', 4), .38, .25, 0)
    s.flaeche('orgel', 40, hb, .22, 50, 66)
    s.grund('celli', 40, hb, .5, 38)
    s.melodie('orgel', 72, takte('d4:4|d4:4', 4), .4)
    s.flaeche('orgel', 72, 'Dm|D5', .2, 50, 66)
    s.grund('bass', 72, 'D5|D5', .5, 38)
    return s.fertig()


def ochsen(q):
    """Tanz im Ochsen, D dorisch im Sechsertakt: Schalmei und Fidel über Laute, Zupfbass, Trommel und Schellen."""
    s = Satz(q, 318, 6, 68, 37, .8, .3, 3.)
    a = 'd5:2 e5 f5:2 e5 | d5:2 c5 a4:3 | c5:2 d5 e5 d5 c5 | d5:3 a4:3 | d5:2 e5 f5:2 g5 | a5:2 g5 f5 e5 d5 | e5:2 d5 c5:2 e5 | d5:6'
    ha = 'Dm|Dm Am|C|Dm|Dm|Dm|C|Dm'
    b = 'a5:2 a5 g5:2 f5 | g5:2 g5 f5:2 e5 | f5:2 e5 d5 e5 f5 | e5:3 c5:3 | a5:2 a5 g5:2 f5 | g5:2 f5 e5:2 c5 | d5:2 e5 c5:2 e5 | d5:6'
    hb = 'F|C|Dm|C|F|C|Dm C|Dm'
    c = 'a4:2 d5 d5 c5 a4 | g4:2 a4 g4:3 | f4:2 g4 a4:2 c5 | a4:6 | a4:2 d5 d5 c5 a4 | c5:2 d5 e5:3 | f5:2 e5 d5:2 c5 | d5:6'
    hc = 'Dm|C|F|Am|Dm|C|Dm C|Dm'
    A, B, C = (takte(x, 6) for x in (a, b, c))
    a2 = takte('f4:3 a4:3|f4:3 e4:3|e4:3 g4:3|f4:6|f4:3 a4:3|c5:3 a4:3|g4:3 e4:3|f4:6', 6)
    b2 = takte('c5:3 a4:3|e5:3 c5:3|a4:3 f4:3|g4:6|c5:3 a4:3|e5:3 g4:3|a4:3 g4:3|f4:6', 6)
    trommel = [f'Tumba-HitN_v2_rr{i}_Sum.wav' for i in (1, 2)]
    rand = [f'Tumba-Tap1_v1_rr{i}_Sum.wav' for i in (1, 2)]
    schellen = [f'Tamb1-Hit_v1_rr{i}_Sum.wav' for i in (1, 2)]

    def rhythmus(ab, n, voll):
        for i in range(n):
            t = ab + 6 * i
            for z, d, k in ((0, trommel, .75), (2, rand, .4), (3, trommel, .5), (5, rand, .45)):
                s.schlagwerk(d, t + z, k, -.1, .4, .82)
            if voll:
                s.schlagwerk(schellen, t + 3, .26, .3)
                s.schlagwerk(schellen, t + 5, .14, .3)

    rhythmus(0, 4, False)
    s.schrumm('laute', 0, 'Dm|Dm|Dm|Dm', .5, 50, 67, (0, 2, 3, 5), .3)
    # Teil, Harmonie, führend, zweite Stimme, voll
    plan = [(A, ha, 'fidel', None, 0), (A, ha, 'schalmei', a2, 1), (B, hb, 'schalmei', b2, 1), (C, hc, 'floete', None, 0),
            (C, hc, 'fidel', None, 1), (A, ha, 'fidel', a2, 1), (B, hb, 'schalmei', b2, 1), (A, ha, 'schalmei', a2, 1)]
    for i, (mel, har, wer, zweite, voll) in enumerate(plan):
        ab = 24 + 48 * i
        s.melodie(wer, ab, mel, {'fidel': .8, 'schalmei': .5, 'floete': .8}[wer], -.15, 12 if wer == 'floete' else 0, .3)
        if zweite:
            s.melodie('fidel' if wer == 'schalmei' else 'dulzian', ab, zweite, .5, .2, 0 if wer == 'schalmei' else -12)
        s.grund('zupfbass', ab, har, .95, 38, .05, 2)
        s.schrumm('laute', ab, har, .5, 50, 67, (0, 2, 3, 5), .3)
        rhythmus(ab, 8, voll)
    return s.fertig()


def bach(q):
    """Am Hollbach, F ionisch, fließende Sechser: Die Harfe ist das Wasser, die Flöte schaut hinein."""
    s = Satz(q, 192, 6, 40, 41, 2.1, .6, 5.)
    a = 'c5:3 a4:3 | c5:2 d5 c5:3 | a4:3 c5:3 | f5:4 e5:2 | d5:3 c5:3 | a4:6 | g4:3 a4:3 | bb4:4 a4:2 | g4:3 e4:3 | f4:6'
    ha = 'F|F|F|Dm|Bb F|F|Gm F|Bb|C|F'
    b = 'd5:3 e5:3 | f5:4 d5:2 | c5:3 d5 c5 a4 | g4:6 | bb4:3 a4:3 | g4:4 f4:2 | g4:3 e4:3 | f4:6'
    hb = 'Dm|Dm|F|C|Gm F|Gm|C|F'
    A, B = takte(a, 6), takte(b, 6)
    w = [0, 1, 2, 3, 2, 4]
    h2 = [1, 2, 3, 4, 3, 2]
    s.zupfen('harfe', 0, 'F|F', .7, 53, 70, w, -.3)
    s.zupfen('harfe', 12, ha, .66, 53, 70, w, -.3)
    s.melodie('floete_v', 12, A, .85, .15, 12, .15)
    s.zupfen('harfe', 72, hb, .66, 53, 70, w, -.3)
    s.zupfen('laute', 72, hb, .34, 57, 74, h2, .35)
    s.melodie('fidel', 72, B, .62, -.05)
    s.grund('celli', 72, hb, .36, 41)
    s.zupfen('harfe', 120, 'F|F', .7, 53, 70, w, -.3)
    s.zupfen('laute', 120, 'F|F', .34, 57, 74, h2, .35)
    s.zupfen('harfe', 132, ha, .66, 53, 70, w, -.3)
    s.zupfen('laute', 132, ha, .3, 57, 74, h2, .35)
    s.melodie('floete_v', 132, A, .85, .15, 12, .15)
    s.melodie('fidel', 132, takte('a4:6|a4:6|f4:3 a4:3|a4:4 g4:2|f4:3 a4:3|f4:6|d4:3 f4:3|d4:4 f4:2|c4:6|c4:6', 6), .4, -.2)
    s.flaeche('bratschen', 132, ha, .17, 53, 69)
    s.grund('celli', 132, ha, .36, 41)
    s.zupfen('harfe', 192, hb, .66, 53, 70, w, -.3)
    s.melodie('floete_v', 192, B, .75, .15, 12, .15)
    s.flaeche('bratschen', 192, hb, .17, 53, 69)
    s.grund('celli', 192, hb, .38, 41)
    return s.fertig()


def burg(q):
    """Auf der Burgstelle, A äolisch: leere Quinten, eine ferne Trommel und ein Cello, das sich erinnert."""
    s = Satz(q, 60, 4, 22, 53, 3.0, .8, 6.)
    a = 'a3:3 b3 | c4:2 b3 a3 | e4:3 d4 | c4:2 b3:2 | a3:2 c4 e4 | g4:2 f4 e4 | d4 c4 b3:2 | a3:4'
    ha = 'Am|Am|C|F G|Am|C F|G|A5'
    b = 'e4:2 a4:2 | g4:2 e4 d4 | f4:3 e4 | d4:4 | c4:2 d4 e4 | f4:2 e4:2 | d4 c4 b3:2 | a3:4'
    hb = 'Am|C|F|Dm|Am|F C|G|A5'
    A, B = takte(a, 4), takte(b, 4)
    fell = [f'BDrumNewhit_v2_rr{i}_Sum.wav' for i in (1, 2)]
    for i in range(20):
        s.schlagwerk(fell, 4 * i, .5, 0, 1.)
        if i % 2:
            s.schlagwerk(fell, 4 * i + 3.5, .28, 0, 1.)
    s.grund('bass', 0, 'A5|A5', .6, 33)
    s.melodie('celli', 8, A, .95, -.1)
    s.grund('bass', 8, ha, .55, 33)
    s.zupfen('harfe', 40, hb, .5, 52, 69, [0, None, 2, None, 3, None, 2, None], .35)
    s.melodie('celli', 40, B, .85, -.1)
    s.melodie('fidel', 40, takte('c5:4|e5:4|c5:4|a4:4|e5:4|c5:2 g4:2|b4:4|a4:4', 4), .32, .3)
    s.flaeche('bratschen', 40, hb, .26, 52, 69)
    s.grund('bass', 40, hb, .55, 33)
    s.melodie('floete', 72, takte('e5:2 d5 c5|b4:2 a4:2|a4:4|a4:4', 4), .6, .2, 0, .2)
    s.flaeche('bratschen', 72, 'Am|Em|A5|A5', .22, 52, 69)
    s.grund('bass', 72, 'A5|E5|A5|A5', .5, 33)
    return s.fertig()


def abend(q):
    """Feierabend, D ionisch: Eine Laute vor dem Haus, die Bratschen summen mit."""
    s = Satz(q, 72, 3, 36, 61, 1.9, .5, 5.)
    a = 'f#4:2 a4 | d5:2 c#5 | b4:2 a4 | f#4:3 | g4:2 b4 | a4:2 f#4 | e4:2 f#4 | e4:3 | f#4:2 a4 | d5:2 e5 | f#5:2 e5 | d5:2 b4 | a4:2 f#4 | g4 f#4 e4 | e4:2 c#4 | d4:3'
    ha = 'D|Bm|G|D|G|D|A|A|D|Bm|D|G|D|Em|A|D'
    b = 'b4:2 d5 | a4:2 d5 | g4:2 b4 | f#4:3 | e4 f#4 g4 | a4:2 b4 | g4 f#4 e4 | d4:3'
    hb = 'G|D|Em|Bm|Em|A|A|D'
    A, B = takte(a, 3), takte(b, 3)
    w = [0, 2, 3, 4, 3, 2]
    s.zupfen('laute', 0, 'D|D', .8, 54, 70, w, .12)
    s.zupfen('laute', 6, ha, .72, 54, 70, w, .12)
    s.melodie('laute', 6, A, 1.15, .02, 12)
    s.flaeche('bratschen', 30, 'D|Bm|D|G|D|Em|A|D', .18, 54, 70)
    s.zupfen('laute', 54, hb, .72, 54, 70, w, .12)
    s.melodie('bratschen', 54, B, .72, -.15)
    s.grund('celli', 54, hb, .36, 38)
    s.zupfen('laute', 78, 'D|Bm|D|G|D|Em|A|D', .72, 54, 70, w, .12)
    s.melodie('fidel', 78, A[8:], .6, -.15, 0, .25)
    s.melodie('laute', 78, A[8:], .7, .02, 12)
    s.flaeche('bratschen', 78, 'D|Bm|D|G|D|Em|A|D', .2, 54, 70)
    s.grund('celli', 78, 'D|Bm|D|G|D|Em|A|D', .4, 38)
    s.zupfen('laute', 102, 'G|D5', .6, 54, 70, w, .12)
    s.flaeche('bratschen', 102, 'G|D', .18, 54, 70)
    return s.fertig()


def nacht(q):
    """Unter Sternen, E äolisch: einzelne Harfentöne, viel Raum, am Ende eine Flöte über dem Dorf."""
    s = Satz(q, 54, 3, 26, 71, 3.6, .9, 6.)
    a = 'b4:3 | e5:2 d5 | b4:3 | a4:2 f#4 | g4:3 | e4:2 f#4 | a4:3 | b4:3'
    ha = 'Em|Em|G|D|Em|Em|Am|Bm'
    b = 'e5:3 | f#5:2 e5 | d5:3 | b4:2 a4 | g4:2 a4 | b4:2 f#4 | e4:3 | e4:3'
    hb = 'Em|D|G|G|Em|Bm|Em|Em'
    A, B = takte(a, 3), takte(b, 3)
    duenn, dicht = [0, None, 2, None, 3, None], [0, None, 2, 3, 4, None]
    s.zupfen('harfe', 0, 'Em|Em', .6, 55, 71, duenn, -.2)
    s.melodie('harfe', 6, A, .95, .1, 12)
    s.zupfen('harfe', 6, ha, .5, 55, 71, duenn, -.2)
    s.flaeche('bratschen', 18, 'Em|Em|Am|Bm', .15, 52, 67)
    s.zupfen('harfe', 30, hb, .55, 55, 71, dicht, -.2)
    s.melodie('floete', 30, B, .6, .25, 0)
    s.flaeche('bratschen', 30, hb, .16, 52, 67)
    s.grund('celli', 30, hb, .3, 40)
    s.melodie('harfe', 54, A, .85, .1, 12)
    s.zupfen('harfe', 54, ha, .5, 55, 71, duenn, -.2)
    s.melodie('floete', 66, takte('b4:3|g4:3|c5:2 b4|f#4:3', 3), .36, .3)
    s.grund('celli', 54, ha, .3, 40)
    s.flaeche('bratschen', 54, ha, .14, 52, 67)
    return s.fertig()


STUECKE = {'Morgen': morgen, 'Kirche': kirche, 'Ochsen': ochsen, 'Bach': bach, 'Burg': burg, 'Abend': abend, 'Nacht': nacht}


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
