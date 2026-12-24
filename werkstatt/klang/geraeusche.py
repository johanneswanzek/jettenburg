"""Rechnet die Orts- und Handlungsklänge des Spiels und schreibt sie nach assets/audio.

    python3 werkstatt/klang/geraeusche.py --quelle ../vsco-2-ce [--klang K_Saege0] [--ziel assets/audio]

Fast alles ist reine Rechnung: Rauschen, Stöße und schwingende Körper. Amboss und Schellen sind Aufnahmen aus VSCO 2 CE (CC0).
Jede Datei heißt K_<Name><Nummer>, die Nummern sind Fassungen desselben Klangs. Schleifen tragen vorn und hinten je RAND
Sekunden der Gegenseite, damit das Spiel ohne Naht dazwischen kreisen kann.
"""
import argparse
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from instrumente import RATE, Laute, falte, hall, lies, schreibe

RAND = .2
KLAENGE = {}


def klang(name, fassungen=1, ziel=-20., rate='64k', schleife=None):
    def merke(f):
        for i in range(fassungen):
            KLAENGE[f'K_{name}{i}'] = (f, i, ziel, rate, schleife)
        return f
    return merke


# --- Bausteine --------------------------------------------------------------------------------------------------------

def zeit(sek):
    return np.arange(int(sek * RATE)) / RATE


def band(y, unten, oben, steil=2):
    f = np.fft.rfftfreq(len(y), 1 / RATE)
    g = 1 / np.sqrt(1 + (unten / np.maximum(f, .1)) ** (2 * steil)) / np.sqrt(1 + (f / oben) ** (2 * steil))
    return np.fft.irfft(np.fft.rfft(y) * g, len(y))


def rausch(r, sek, unten, oben, steil=2):
    y = band(r.standard_normal(int(sek * RATE)), unten, oben, steil)
    return y / np.sqrt(np.mean(y ** 2))


def setze(ziel, y, sek, g=1.):
    i = max(0, int(sek * RATE))
    y = y[:max(0, len(ziel) - i)]
    ziel[i:i + len(y)] += y * g


def setze_rund(ziel, y, sek, g=1.):
    """Wie setze, aber am Ende geht es vorn weiter. Für Schleifen."""
    i = (int(sek * RATE) + np.arange(len(y))) % len(ziel)
    np.add.at(ziel, i, y * g)


def stoss(r, toene, sek, anschlag=.004, rauschen=.3, hell=5000):
    """Angeschlagener Körper. toene: (Frequenz, Nachklang bis -60 dB, Stärke)."""
    t = zeit(sek)
    y = np.zeros(len(t))
    for hz, nach, g in toene:
        hz *= r.uniform(.99, 1.01)
        y += g * np.sin(2 * np.pi * hz * t + r.uniform(0, 1)) * np.exp(-6.9 * t / nach)
    y += rauschen * rausch(r, sek, 300, hell) * np.exp(-6.9 * t / (anschlag * 6))
    return y * np.minimum(1, t / .0006)


def holz(r, hz, sek=.25, dumpf=1.):
    return stoss(r, [(hz, .11 * dumpf, 1), (hz * 2.31, .07 * dumpf, .6), (hz * 3.9, .045, .4), (hz * 6.2, .03, .25)], sek, .003, .35)


def huelle(sek, *punkte):
    return np.interp(zeit(sek), *zip(*punkte))


def draussen(y, r, anteil=.12, sek=.5):
    """Etwas Hofhall, damit nichts am Ohr klebt."""
    lang = np.concatenate((y, np.zeros(int(.35 * RATE))))
    return lang + anteil * falte(lang, hall(sek, int(r.integers(1e6)), 3000)[0]) * 1.5


def wander(r, sek, schnell):
    """Langsame Zufallskurve zwischen 0 und 1, die an ihrem Ende wieder am Anfang ankommt."""
    n = max(3, int(sek * schnell))
    p = r.uniform(0, 1, n)
    x = np.linspace(0, n, int(sek * RATE), endpoint=False)
    i = x.astype(int)
    f = .5 - .5 * np.cos(np.pi * (x - i))
    return p[i % n] * (1 - f) + p[(i + 1) % n] * f


# --- Schleifen --------------------------------------------------------------------------------------------------------

@klang('Feuer', ziel=-26, schleife=11)
def feuer(r, i, q):
    """Herdfeuer: tiefes Fauchen und Knacken in Schüben."""
    sek = 11
    y = .5 * rausch(r, sek, 60, 420, 1) * (.5 + .5 * wander(r, sek, 1.6)) + .1 * rausch(r, sek, 900, 5200, 1) * (.3 + .7 * wander(r, sek, 3))
    dichte = wander(r, sek, .8)
    for _ in range(330):
        s = r.uniform(0, sek)
        if r.random() > dichte[int(s * RATE)]:
            continue
        l = r.uniform(.002, .012)
        k = rausch(r, .05, r.uniform(700, 2200), r.uniform(3500, 9000)) * np.exp(-zeit(.05) / l)
        setze_rund(y, k, s, r.exponential(.55))
    for _ in range(9):
        setze_rund(y, holz(r, r.uniform(420, 900), .12, .5), r.uniform(0, sek), r.uniform(1, 2.4))
    return y


@klang('Grillen', ziel=-31, schleife=12)
def grillen(r, i, q):
    """Feldgrillen am Abend: Jede zirpt in ihrem Takt, die Trägertöne liegen bei 4 bis 5 kHz."""
    sek = 12
    y = .015 * rausch(r, sek, 2500, 9000)
    for g in (1, .8, .55, .4, .33, .28, .2, .16):
        hz, takt = r.uniform(3900, 4900), sek / round(sek / r.uniform(.34, .62))
        ab = r.uniform(0, takt)
        t = zeit(.013)
        for k in range(round(sek / takt)):
            if r.random() < .06:
                continue
            for p in range(4):   # ein Zirpen sind vier Flügelschläge, der erste ist der leiseste
                puls = np.sin(2 * np.pi * hz * r.uniform(.998, 1.002) * t) * np.sin(np.pi * t / t[-1]) ** 1.3
                setze_rund(y, puls, ab + k * takt + p * .0235, g * (.45 + .18 * p) * r.uniform(.85, 1.1))
    return y


@klang('Laub', ziel=-29, schleife=13)
def laub(r, i, q):
    """Wind in den Bäumen: Rauschen, das mit den Böen heller wird."""
    sek = 13
    boe = wander(r, sek, .45) ** 1.5
    fein = .65 + .35 * wander(r, sek, 7)
    return (.35 * rausch(r, sek, 120, 700, 1) * (.4 + .6 * boe) + .8 * rausch(r, sek, 900, 4200, 1) * boe * fein + .5 * rausch(r, sek, 3000, 8500, 1) * boe ** 2 * fein)


@klang('Regen', ziel=-27, schleife=14)
def regen(r, i, q):
    """Landregen: breites Rauschen, das leicht an- und abschwillt, davor einzelne Tropfen auf Blatt, Stein und Holz."""
    sek = 14
    y = (.8 + .2 * wander(r, sek, .6)) * (.75 * rausch(r, sek, 500, 6500, 1) + .3 * rausch(r, sek, 120, 600, 1))
    for _ in range(1500):
        hz = r.uniform(900, 4200)
        t = zeit(.03)
        tropfen = np.sin(2 * np.pi * hz * (1 + 2 * t) * t) * np.exp(-t / r.uniform(.002, .006)) * np.minimum(1, t / .0006)
        setze_rund(y, tropfen, r.uniform(0, sek), min(5, r.exponential(1.1)))
    return y


@klang('Bienen', ziel=-30, schleife=9)
def bienen(r, i, q):
    """Schwarm im Birnbaum: viele leicht verstimmte Flügeltöne um 230 Hz, einzelne kommen vorbei."""
    sek, t = 9, zeit(9)
    y = np.zeros(len(t))
    for k in range(26):
        hz = r.uniform(195, 265)
        phase = 2 * np.pi * np.cumsum(hz * (1 + .035 * (wander(r, sek, 2.5) - .5))) / RATE
        # Eine ganze Zahl von Schwingungen, damit die Schleife schließt.
        phase *= 2 * np.pi * np.round(phase[-1] / (2 * np.pi)) / phase[-1]
        nah = wander(r, sek, .7) ** (5 if k < 5 else 1)
        ton = sum(np.sin(m * phase + r.uniform(0, 6)) / m ** .9 for m in (1, 2, 3, 4, 5, 7))
        y += ton * nah * (1.5 if k < 5 else .45)
    return band(y, 170, 2600)


@klang('Gemurmel', ziel=-27, schleife=16)
def gemurmel(r, i, q):
    """Stimmengewirr aus dem Ochsen: eigene Dialogzeilen, durcheinander, verstimmt und durch die Wand gedämpft."""
    sek, ton = 16, Path(__file__).resolve().parents[2] / 'assets/audio'
    y = np.zeros(sek * RATE)
    for datei in [ton / f'v{k}.mp3' for k in range(32)] * 2:
        z = lies(datei)
        z = np.interp(np.arange(0, len(z) - 1, r.uniform(.86, 1.08)), np.arange(len(z)), z)
        setze_rund(y, z[:12 * RATE] / (np.sqrt(np.mean(z ** 2)) + 1e-9), r.uniform(0, sek), r.uniform(.3, 1))
    y = band(y, 140, 900)
    for _ in range(9):   # Becher auf Holz
        setze_rund(y, holz(r, r.uniform(300, 520), .2, .9), r.uniform(0, sek), np.sqrt(np.mean(y ** 2)) * r.uniform(2, 4))
    return y


# --- Handwerk und Hof -------------------------------------------------------------------------------------------------

@klang('Amboss', 3, ziel=-22)
def amboss(r, i, q):
    y = lies(Path(q) / 'Percussion' / f'Anvil_Hit1_v{i + 1}_Sum.wav')[:int(1.6 * RATE)]
    y = y / np.abs(y).max()
    # Schmiede irgendwo im Dorf: drei Schläge, der letzte prallt nach.
    aus = np.zeros(int(3.4 * RATE))
    for s, g in ((0, 1), (.62 + .03 * i, .85), (1.24 + .05 * i, 1), (1.24 + .05 * i + .17, .3)):
        setze(aus, y, s, g)
    return draussen(band(aus, 180, 3800), r, .35, 1.1)


@klang('Fass', 4, ziel=-21)
def fass(r, i, q):
    """Der Büttner treibt einen Reifen: Eisen auf Eisen und dahinter der hohle Bauch."""
    y = stoss(r, [(118 + 7 * i, .34, 1.2), (196 + 9 * i, .24, .8), (331, .16, .5), (612, .09, .3)], .7, .003, .4)
    y += .28 * stoss(r, [(1430, .12, 1), (2310, .09, .7), (3640, .06, .5)], .7, .002, .2, 9000)
    return draussen(y, r, .16)


@klang('Saege', 3, ziel=-24)
def saege(r, i, q):
    """Handsäge in Eiche: Stoß und Zug, die Zähne rattern im Takt der Bewegung."""
    zuege, l = 5 + i % 2, .47
    y = np.zeros(int((zuege * l + .3) * RATE))
    for k in range(zuege):
        d = l * r.uniform(.86, .98)
        t = zeit(d)
        tempo = np.sin(np.pi * t / d) ** .7
        zahn = np.cumsum((90 + 120 * tempo)) / RATE
        ratter = np.maximum(0, np.sin(2 * np.pi * zahn)) ** 3
        vor = k % 2 == 0
        z = rausch(r, d, 700 if vor else 1100, 4600 if vor else 6200, 1) * (.35 + ratter) + .5 * rausch(r, d, 230, 520, 2) * ratter
        setze(y, z * tempo * (1 if vor else .6), k * l)
    return draussen(y, r, .14)


@klang('Holzhacken', 3, ziel=-22)
def hacken(r, i, q):
    """Ein Beil spaltet einen Klotz, die Hälften fallen."""
    y = np.zeros(int(1.3 * RATE))
    setze(y, holz(r, 165 + 14 * i, .4, 1.6), 0, 1.3)
    setze(y, rausch(r, .09, 900, 7000) * np.exp(-zeit(.09) / .015), .004, .5)
    for s, hz, g in ((.33, 390, .3), (.45 + .04 * i, 520, .22), (.58, 455, .12)):
        setze(y, holz(r, hz, .3), s, g)
    return draussen(y, r, .25, .8)


@klang('Eimer', 2, ziel=-22)
def eimer(r, i, q):
    """Ein Eimer taucht ein, läuft voll und wird tropfend gehoben."""
    y = np.zeros(int(2.8 * RATE))
    setze(y, holz(r, 210, .35, 1.4), 0, .5)
    setze(y, rausch(r, .7, 250, 3800, 1) * huelle(.7, (0, 0), (.02, 1), (.15, .45), (.7, 0)), .02, .8)
    blasen(r, y, 60, .05, 1.2, 280, 1100, .5)
    blasen(r, y, 26, 1.3, 2.6, 900, 2600, .28)
    return draussen(y, r, .2, .7)


def blasen(r, y, zahl, von, bis, tief, hoch, g):
    """Luftblasen: kurze Töne, die beim Aufsteigen höher werden."""
    for _ in range(zahl):
        l, hz = r.uniform(.012, .06), np.exp(r.uniform(np.log(tief), np.log(hoch)))
        t = zeit(l * 2)
        setze(y, np.sin(2 * np.pi * hz * (t + 1.6 * t * t / l * .5)) * np.exp(-t / (l * .35)) * np.minimum(1, t / .002), r.uniform(von, bis), g * r.uniform(.2, 1))


@klang('Besen', 3, ziel=-29)
def besen(r, i, q):
    y = np.zeros(int(2.2 * RATE))
    for k in range(3):
        d = r.uniform(.34, .46)
        reisig = np.clip(r.standard_normal(int(d * RATE)), -9, 9) ** 3
        y_k = band(reisig, 1300, 7500, 1) * huelle(d, (0, 0), (.3 * d, 1), (.6 * d, .7), (d, 0))
        setze(y, y_k, .05 + k * .68 + r.uniform(-.03, .03), r.uniform(.8, 1))
    return draussen(y, r, .08)


# --- Tiere und Ferne --------------------------------------------------------------------------------------------------

def ruf(sek, bahn, laut, obertoene=(1,), hauch=0., r=None):
    t = zeit(sek)
    phase = 2 * np.pi * np.cumsum(np.interp(t, *zip(*bahn))) / RATE
    y = sum(g * np.sin((k + 1) * phase) for k, g in enumerate(obertoene)) * np.interp(t, *zip(*laut))
    return y + (hauch * band(r.standard_normal(len(t)), 300, 1500) * np.interp(t, *zip(*laut)) if hauch else 0)


@klang('Kuckuck', 2, ziel=-27)
def kuckuck(r, i, q):
    """Große oder kleine Terz abwärts, wie sie der Vogel im Frühling singt, aus einiger Entfernung."""
    y = np.zeros(int((3.9 + i * 1.3) * RATE))
    terz = (1.25, 1.2)[i]
    for k in range(3 + i):
        s = k * 1.27 + r.uniform(-.02, .02)
        setze(y, ruf(.2, [(0, 640), (.05, 665), (.2, 650)], [(0, 0), (.03, 1), (.13, .8), (.2, 0)], (1, .1, .03), .12, r), s)
        setze(y, ruf(.3, [(0, 660 / terz), (.3, 640 / terz)], [(0, 0), (.04, .9), (.2, .7), (.3, 0)], (1, .12, .03), .12, r), s + .33)
    return draussen(y, r, .7, 1.6)


@klang('Eule', 2, ziel=-27)
def eule(r, i, q):
    """Waldkauz: ein langer Ruf, eine Pause, dann das bebende Huhuhu."""
    y = np.zeros(int(6.2 * RATE))
    setze(y, ruf(.85, [(0, 700), (.25, 830), (.85, 720)], [(0, 0), (.1, .8), (.5, 1), (.85, 0)], (1, .13, .05), .1, r), 0)
    if i == 0:
        setze(y, ruf(.12, [(0, 760), (.12, 740)], [(0, 0), (.03, .5), (.12, 0)], (1, .1), .1, r), 2.4)
    d = 1.5
    t = zeit(d)
    beben = .35 + .65 * np.maximum(0, np.sin(2 * np.pi * 7.5 * t)) ** .8
    setze(y, ruf(d, [(0, 730), (.4, 800), (1.5, 690)], [(0, 0), (.15, .6), (1, 1), (1.5, 0)], (1, .13, .05), .1, r) * beben, 3.4)
    return draussen(y, r, .8, 2.2)


@klang('Specht', 2, ziel=-27)
def specht(r, i, q):
    y = np.zeros(int(1.4 * RATE))
    s, n = 0., 13 + 3 * i
    for k in range(n):
        setze(y, holz(r, 540 + 60 * i, .12, .9), s, .55 + .45 * np.sin(np.pi * (k + 1) / (n + 1)))
        s += .062 - .0012 * k
    return draussen(y, r, .7, 1.4)


@klang('Frosch', 3, ziel=-27)
def frosch(r, i, q):
    """Grasfrösche am Bach: ein tiefes Knurren aus dichten Pulsen."""
    y = np.zeros(int(2.4 * RATE))
    for s0, g, hoehe in ((0, 1, 1), (.75 + .1 * i, .6, 1.12), (1.35, .8, .97)):
        d, s = r.uniform(.38, .6), 0
        while s < d:
            k = stoss(r, [(430 * hoehe, .035, 1), (820 * hoehe, .028, .7), (1350 * hoehe, .02, .3)], .05, .001, .06)
            setze(y, k, s0 + s, g * np.sin(np.pi * s / d) ** .5)
            s += r.uniform(.95, 1.05) / 31
    return draussen(y, r, .2, .8)


@klang('Wankheim', ziel=-27)
def wankheim(r, i, q):
    """Das Geläut des Nachbarorts, das Konrad bei Westwind hört: zwei kleine Glocken, weit weg."""
    y = np.zeros(int(15 * RATE))
    teil = [(.5, 9, .5), (1, 7, 1), (1.19, 5, .55), (1.5, 4, .4), (2, 4, .7), (2.52, 2.4, .3), (3.01, 2, .25)]
    for hz, takt, ab in ((392, 1.31, .2), (466.2, 1.13, .75)):
        s = ab
        while s < 10.5:
            setze(y, stoss(r, [(hz * f, n * .8, g) for f, n, g in teil], 5, .002, .02), s, r.uniform(.7, 1) * min(1, s / 2.5 + .3))
            s += takt * r.uniform(.985, 1.015)
    y = band(y, 220, 1500) * huelle(15, (0, .5), (4, 1), (9, .7), (15, 0))
    return draussen(y, r, 1.6, 2.6)


@klang('Kuhglocke', 3, ziel=-27)
def kuhglocke(r, i, q):
    """Geschmiedete Schelle eines weidenden Tiers: unregelmäßig, je nachdem wie es den Kopf bewegt."""
    y = np.zeros(int(3 * RATE))
    s = 0.
    while s < 2.2:
        k = stoss(r, [(392 + 30 * i, .34, 1), (655 + 44 * i, .26, .8), (1010 + 60 * i, .18, .6), (1730, .1, .35)], .5, .002, .1)
        setze(y, k, s, r.uniform(.35, 1))
        s += r.choice([.16, .3, .42, .7]) * r.uniform(.9, 1.15)
    return draussen(y, r, .5, 1.2)


@klang('Lammglocke', 2, ziel=-23)
def lammglocke(r, i, q):
    y = np.zeros(int(1.5 * RATE))
    s = 0.
    for k in range(5):
        setze(y, stoss(r, [(1480 + 60 * i, .4, 1), (2630, .3, .6), (3990, .2, .4), (5700, .12, .2)], .6, .001, .05, 9000), s, r.uniform(.4, 1))
        s += r.uniform(.09, .26)
    return draussen(y, r, .15)


# --- Tiere, aus freien Aufnahmen in aufnahmen/ -------------------------------------------------------------------------

AUFNAHMEN = Path(__file__).resolve().parent / 'aufnahmen'


def schneller(y, faktor):
    return np.interp(np.arange(0, len(y) - 1, faktor), np.arange(len(y)), y)


@klang('Schaf', 2, ziel=-25)
def schaf(r, i, q):
    y = lies(AUFNAHMEN / ('schaf0.ogg', 'schaf1.flac')[i])
    return draussen(band(y / np.abs(y).max(), 200, 4500), r, .5, 1.2)


@klang('Lamm', 2, ziel=-24)
def lamm(r, i, q):
    """Dieselben Tiere kleiner: höher und kürzer."""
    y = schneller(lies(AUFNAHMEN / ('schaf0.ogg', 'schaf1.flac')[i]), (1.32, 1.45)[i])
    return draussen(band(y / np.abs(y).max(), 350, 7000), r, .12)


@klang('Huhn', 4, ziel=-26)
def huhn(r, i, q):
    """0 und 1: ruhiges Gackern beim Picken. 2 und 3: aufgeschreckt."""
    y = lies(AUFNAHMEN / 'huehner.ogg')
    a, b = ((.02, .95), (1.2, 3.3), (5.6, 6.85), (8.5, 10.2))[i]
    y = band(y, 350, 5200)
    # Zwischen den Rufen rauscht die alte Aufnahme. Leises wird noch leiser.
    n = int(.012 * RATE)
    h = np.sqrt(np.convolve(y ** 2, np.ones(n) / n, 'same'))
    y = y * np.clip(h / np.percentile(h, 80), 0, 1) ** 1.2
    y = y[int(a * RATE):int(b * RATE)]
    y[:300] *= np.linspace(0, 1, 300)
    return draussen(y / np.abs(y).max(), r, .12)


def stimme(r, hz, sek, formanten, rau=.12, zisch=.2):
    """Tierstimme: rauer Sägezahn mit wanderndem Grundton durch einige Resonanzen. hz: Stützstellen (Anteil, Frequenz)."""
    t = zeit(sek)
    f = np.interp(t / sek, *zip(*hz))
    f *= 1 + rau * np.interp(t, np.arange(0, sek + .01, .006), r.standard_normal(int((sek + .01) / .006) + 1)[:len(np.arange(0, sek + .01, .006))])
    p = np.cumsum(f) / RATE
    y = 2 * (p % 1) - 1 + zisch * r.standard_normal(len(t))
    F = np.fft.rfftfreq(len(y), 1 / RATE)
    g = sum(a / (1 + ((F - m) / b) ** 2) for m, b, a in formanten)
    return np.fft.irfft(np.fft.rfft(y) * g, len(y))


@klang('Hund', 3, ziel=-24)
def hund(r, i, q):
    """Bellen eines mittelgroßen Hofhunds: ein, zwei oder drei Laute."""
    y = np.zeros(int(1.6 * RATE))
    s = 0.
    for k in range(i + 1):
        d = r.uniform(.15, .2)
        b = stimme(r, [(0, 300), (.18, 520), (.5, 430), (1, 210)], d, [(620, 170, 1), (1250, 260, .7), (2600, 500, .25)], .09, .5)
        setze(y, b * huelle(d, (0, 0), (.012, 1), (d * .55, .75), (d, 0)), s, r.uniform(.8, 1))
        s += d + r.uniform(.16, .3)
    return draussen(y / np.abs(y).max(), r, .35, .8)


@klang('Gans', 3, ziel=-25)
def gans(r, i, q):
    """0 und 1: Schnattern. 2: Zischen."""
    if i == 2:
        return draussen(rausch(r, .8, 1800, 6500, 1) * huelle(.8, (0, 0), (.15, 1), (.55, .7), (.8, 0)), r, .12)
    y = np.zeros(int(1.5 * RATE))
    s = 0.
    for k in range(3 + i):
        d = r.uniform(.11, .2)
        b = stimme(r, [(0, 330), (.3, 470), (1, 380)], d, [(900, 130, 1), (1500, 200, .9), (2900, 350, .35)], .05, .15)
        setze(y, b * huelle(d, (0, 0), (.015, 1), (d * .7, .8), (d, 0)), s, r.uniform(.5, 1))
        s += d + r.uniform(.05, .17)
    return draussen(y / np.abs(y).max(), r, .3, .8)


@klang('Schwein', 3, ziel=-26)
def schwein(r, i, q):
    """Grunzen beim Wühlen."""
    y = np.zeros(int(1.4 * RATE))
    s = 0.
    for k in range(2 + i % 2):
        d = r.uniform(.16, .3)
        b = stimme(r, [(0, 75), (.4, 105), (1, 62)], d, [(330, 120, 1), (780, 190, .55), (1700, 400, .15)], .3, 1.1)
        setze(y, b * huelle(d, (0, 0), (.03, 1), (d * .6, .7), (d, 0)), s, r.uniform(.5, 1))
        s += d + r.uniform(.08, .3)
    return draussen(y / np.abs(y).max(), r, .15)


# --- Handlungen -------------------------------------------------------------------------------------------------------

def rascheln(r, sek, unten, oben, koerner):
    """Stoff und Papier: viele winzige Reibstöße unter einer Hüllkurve."""
    y = np.zeros(int(sek * RATE))
    for _ in range(koerner):
        s = sek * r.beta(2, 2.4) * .85
        l = r.uniform(.004, .03)
        setze(y, rausch(r, l * 2.5, unten, oben, 1) * np.exp(-zeit(l * 2.5) / l), s, r.exponential(.5))
    return y


@klang('Aufheben', 3, ziel=-25)
def aufheben(r, i, q):
    y = np.zeros(int(.6 * RATE))
    setze(y, rascheln(r, .5, 500, 3800, 34), 0, .5)
    setze(y, holz(r, 260 + 40 * i, .2, .8), .02, .5)
    return y


@klang('Ablegen', 3, ziel=-23)
def ablegen(r, i, q):
    y = np.zeros(int(.6 * RATE))
    setze(y, rascheln(r, .3, 500, 3200, 14), 0, .35)
    setze(y, holz(r, 150 + 18 * i, .35, 1.5), .13, 1)
    setze(y, holz(r, 235, .2, .8), .165, .3)
    return y


@klang('Blatt', 3, ziel=-27)
def blatt(r, i, q):
    """Eine Seite im Auftragsbuch wendet sich."""
    d = .5
    y = rascheln(r, d, 1500, 9000, 60) * .5
    return y + rausch(r, d, 1800, 7000, 1) * huelle(d, (0, 0), (.12, .15), (.26 + .03 * i, .6), (.33 + .03 * i, .1), (d, 0))


@klang('Karte', 2, ziel=-26)
def karte(r, i, q):
    """Pergament rollt auf: steifer als Papier, mit zwei kleinen Schlägen."""
    y = rascheln(r, .9, 700, 5200, 110)
    for s in (.3 + .05 * i, .62):
        setze(y, rausch(r, .06, 500, 3000) * np.exp(-zeit(.06) / .012), s, 1.1)
    return y


@klang('Antwort', 2, ziel=-29)
def antwort(r, i, q):
    return holz(r, 880 + 120 * i, .12, .5) + .3 * holz(r, 440, .12, .4)


@klang('Rute', 3, ziel=-23)
def rute(r, i, q):
    """Weidenrute schneiden: Das Messer zieht durch, die Rute schnellt."""
    y = np.zeros(int(.7 * RATE))
    d = .1
    setze(y, rausch(r, d, 1500, 7500, 1) * huelle(d, (0, 0), (.07, 1), (d, .1)), .03, .5)
    setze(y, stoss(r, [(1150 + 90 * i, .03, 1), (2300, .02, .6)], .08, .002, .9, 9000), .12, 1)
    setze(y, rausch(r, .22, 500, 2600, 1) * huelle(.22, (0, 0), (.05, .8), (.22, 0)), .15, .3)
    return y


@klang('Stein', 2, ziel=-21)
def stein(r, i, q):
    """Ein schwerer Stein schleift an und setzt auf Holz auf."""
    y = np.zeros(int(1.1 * RATE))
    schleif = rausch(r, .4, 250, 2600, 1) * (.4 + .6 * wander(r, .4, 40)) * huelle(.4, (0, 0), (.1, 1), (.35, .8), (.4, 0))
    setze(y, schleif, 0, .35)
    setze(y, holz(r, 105 + 12 * i, .5, 2.2), .45, 1.5)
    setze(y, stoss(r, [(740, .05, 1), (1260, .04, .7), (2050, .03, .5)], .15, .002, .5), .45, .5)
    setze(y, holz(r, 128, .3, 1.5), .56, .35)
    return y


@klang('Steinwasser', 1, ziel=-24)
def steinwasser(r, i, q):
    """Der Stein sinkt, seine Luft steigt in einer langen Kette von Blasen auf."""
    y = np.zeros(int(3.6 * RATE))
    setze(y, stoss(r, [(140, .18, 1), (230, .12, .7)], .4, .01, .6, 2500), .02, .9)
    setze(y, rausch(r, .8, 300, 4200, 1) * huelle(.8, (0, 0), (.015, 1), (.12, .35), (.8, 0)), .02, .8)
    blasen(r, y, 30, .1, .8, 220, 700, .7)
    blasen(r, y, 55, .8, 3.3, 420, 1500, .5)
    return y


@klang('Schnalle', 2, ziel=-24)
def schnalle(r, i, q):
    """Leder knarzt, der Dorn der Schnalle greift."""
    y = np.zeros(int(1. * RATE))
    s = .02
    while s < .55:
        setze(y, stoss(r, [(420, .02, 1), (770, .015, .7), (1300, .01, .4)], .05, .001, .4, 4000), s, .4 * np.sin(np.pi * s / .57) + .05)
        s += r.uniform(.008, .021)
    for s, g in ((.62, 1), (.7, .5)):
        setze(y, stoss(r, [(2350 + 150 * i, .09, 1), (3900, .06, .7), (6100, .04, .5)], .2, .001, .2, 10000), s, g * .6)
    return y


@klang('Kerze', 1, ziel=-27)
def kerze(r, i, q):
    """Ein Docht fängt Feuer: leises Fauchen, zwei Knacker, Ruhe."""
    d = 1.5
    y = rausch(r, d, 250, 1800, 1) * huelle(d, (0, 0), (.12, .4), (.3, 1), (.55, .35), (d, 0)) * (.6 + .4 * wander(r, d, 18))
    for s in (.2, .29, .7):
        setze(y, rausch(r, .03, 1500, 8000) * np.exp(-zeit(.03) / .004), s, 1)
    return y


@klang('Balken', 3, ziel=-21)
def balken(r, i, q):
    """Klopfen am alten Balken. Fassung 2 klingt hohl: Dort ist etwas dahinter."""
    y = np.zeros(int(1. * RATE))
    for s in (0, .24, .47):
        if i == 2:
            setze(y, stoss(r, [(96, .3, 1.3), (171, .22, .9), (290, .12, .5)], .5, .003, .3, 2500), s, r.uniform(.8, 1))
        else:
            setze(y, holz(r, 235 + 20 * i, .25, 1.1), s, r.uniform(.8, 1))
    return y


@klang('Graben', 3, ziel=-23)
def graben(r, i, q):
    """Eine Wurzel ausgraben: Erde bricht, Krümel fallen, eine Faser reißt."""
    y = np.zeros(int(1.5 * RATE))
    d = .35
    setze(y, rausch(r, d, 160, 1500, 1) * huelle(d, (0, 0), (.06, 1), (.2, .6), (d, 0)) * (.4 + .6 * wander(r, d, 60)), .02, 1)
    for _ in range(45):
        setze(y, stoss(r, [(r.uniform(500, 1600), .02, 1)], .04, .001, .6, 4000), .3 + r.exponential(.25), r.exponential(.16))
    setze(y, stoss(r, [(620, .03, 1), (1450, .02, .7)], .08, .002, .8), .75 + .05 * i, .6)
    return y


@klang('Muenzen', 2, ziel=-24)
def muenzen(r, i, q):
    y = np.zeros(int(.9 * RATE))
    s = .01
    for k in range(5 + 2 * i):
        hz = r.uniform(4200, 6800)
        setze(y, stoss(r, [(hz, .16, 1), (hz * 1.47, .1, .7), (hz * 2.09, .06, .4)], .3, .0008, .15, 12000), s, r.uniform(.4, 1))
        s += r.uniform(.03, .11)
    return y


@klang('Erde', 6, ziel=-25)
def erde(r, i, q):
    """Schritt auf festgetretener Erde mit etwas Splitt: Ferse, dann rollt der Ballen ab. 0 bis 2 rechts, 3 bis 5 links."""
    y = np.zeros(int(.42 * RATE))
    setze(y, stoss(r, [(84 + 4 * i, .09, 1.2), (150, .06, .6)], .2, .006, .5, 1400), .01, 1)
    setze(y, rausch(r, .16, 260, 2300, 1) * huelle(.16, (0, 0), (.03, 1), (.16, 0)), .1, .22)
    for _ in range(16):
        setze(y, rausch(r, .012, 1200, 6500) * np.exp(-zeit(.012) / .002), r.uniform(.02, .27), r.exponential(.22))
    return y


@klang('Scharren', 2, ziel=-27)
def scharren(r, i, q):
    """Anlaufen und Abstoppen: Die Sohle schiebt sich über den Boden."""
    d = .3
    return rausch(r, d, 350, 3200, 1) * (.4 + .6 * wander(r, d, 45)) * huelle(d, (0, 0), (.07, 1), (.17, .5), (d, 0))


@klang('Anstoss', 2, ziel=-26)
def anstoss(r, i, q):
    y = np.zeros(int(.45 * RATE))
    setze(y, stoss(r, [(74 + 8 * i, .14, 1), (128, .09, .5)], .3, .008, .4, 900), 0, 1)
    setze(y, rascheln(r, .3, 400, 2600, 16), .02, .25)
    return y


@klang('Nahe', 1, ziel=-33)
def nahe(r, i, q):
    """Kaum hörbares Ticken: Hier lässt sich etwas tun."""
    return holz(r, 1180, .09, .35)


@klang('Ja', 2, ziel=-28)
def ja(r, i, q):
    y = np.zeros(int(.22 * RATE))
    setze(y, holz(r, 620 + 30 * i, .12, .6), 0, .8)
    setze(y, holz(r, 830 + 40 * i, .12, .6), .055, 1)
    return y


@klang('Nein', 1, ziel=-28)
def nein(r, i, q):
    y = np.zeros(int(.3 * RATE))
    setze(y, holz(r, 310, .14, .9), 0, 1)
    setze(y, holz(r, 232, .16, 1), .1, .9)
    return y


def zeichen(folge):
    """Kurze Lautenfigur nur aus D und A, sie verträgt sich mit jedem Stück."""
    laute, y = Laute(), np.zeros(int(3.4 * RATE))
    for ab, midi, staerke in folge:
        setze(y, laute.spiele(midi, 1.7, staerke), ab, 1)
    return y


@klang('Auftrag', 1, ziel=-24)
def auftrag(r, i, q):
    return zeichen([(0, 57, .8), (.17, 62, .9), (.34, 69, 1)])


@klang('Abschluss', 1, ziel=-23)
def abschluss(r, i, q):
    return zeichen([(0, 62, .8), (.16, 69, .9), (.32, 74, 1), (.72, 50, .9), (.74, 57, .7), (.76, 62, .8), (.79, 69, .8), (.82, 74, 1)])


def baue(auftrag):
    name, quelle, ziel = auftrag
    f, i, laut, rate, schleife = KLAENGE[name]
    y = f(np.random.default_rng(zlib.crc32(name.encode())), i, quelle)
    if schleife:
        assert len(y) == schleife * RATE, name
        n = int(RAND * RATE)
        y = np.concatenate((y[-n:], y, y[:n]))
    else:
        leise = np.nonzero(np.abs(y) > 10 ** -3.2 * np.abs(y).max())[0][-1]   # Stille am Ende weg
        y = y[:leise + 1]
        n = min(int(.03 * RATE), len(y))
        y[-n:] *= np.linspace(1, 0, n)
    pfad = Path(ziel) / (name + '.mp3')
    l, spitze = schreibe(pfad, y, laut, rate)
    return f'{name}: {len(y) / RATE:.2f} s, {l:.1f} LUFS, Spitze {spitze:.1f} dB, {pfad.stat().st_size / 1000:.0f} kB'


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--quelle', required=True, help='Klon von https://github.com/sgossner/VSCO-2-CE')
    p.add_argument('--klang', choices=KLAENGE, action='append')
    p.add_argument('--ziel', default=str(Path(__file__).resolve().parents[2] / 'assets/audio'))
    o = p.parse_args()
    with ProcessPoolExecutor() as pool:
        for zeile in pool.map(baue, [(n, o.quelle, o.ziel) for n in o.klang or KLAENGE]):
            print(zeile, flush=True)
