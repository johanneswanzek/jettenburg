"""Instrumente der Klangwerkstatt: Aufnahmen aus VSCO 2 CE (CC0) als Sampler, dazu eine gerechnete Laute.

Bausteine für Klänge und Musik. Die Tonhöhe jeder Aufnahme wird gemessen, nicht dem Dateinamen geglaubt:
Die Sammlung zählt die Oktaven je Instrument verschieden.
"""
import re
import subprocess
import wave
from pathlib import Path

import numpy as np

RATE = 44100
HALBTON = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

# Ordner, Muster der Dateien, Lage: Anschwellen und Ausklingen in Sekunden, gezupft klingt von selbst aus.
SAMMLUNG = {
    'harfe': ('Strings/Harp', r'KSHarp_[A-G][1-6]_.*\.wav', dict(an=.002, aus=.9, gezupft=True)),
    'floete': ('Woodwinds/Flute/susNV', r'.*_v1_1\.wav', dict(an=.05, aus=.14)),
    'floete_v': ('Woodwinds/Flute/susvib', r'.*_v1_1\.wav', dict(an=.06, aus=.16)),
    'schalmei': ('Woodwinds/Oboe/Sus', r'.*_v1_Main\.wav', dict(an=.02, aus=.07)),
    'dulzian': ('Woodwinds/Bassoon/sus', r'.*_v1_1\.wav', dict(an=.03, aus=.1)),
    'fidel': ('Strings/Solo Violin/Arco Vib', r'.*_p\.wav', dict(an=.045, aus=.12)),
    'bratschen': ('Strings/Viola Section/susvib', r'.*_v1_1\.wav', dict(an=.22, aus=.5)),
    'celli': ('Strings/Cello Section/susvib', r'.*_v1_1\.wav', dict(an=.16, aus=.45)),
    'zupfbass': ('Strings/Cello Section/pizzT', r'.*_v1_.*1\.wav', dict(an=.002, aus=.3, gezupft=True)),
    'bass': ('Strings/Solo Contrabass/SusNV', r'.*_v1_rr1\.wav', dict(an=.25, aus=.6)),
    'orgel': ('Keys/Organ/Quiet', r'NT5_Man3Quiet_.*\.wav', dict(an=.05, aus=.3)),
    # Das Horn reicht in der mittleren Stärke nur bis C4. Darüber hilft die leise Lage aus.
    'horn': ('Brass/F Horn/sus', r'.*(_v2|[DF]4_v1)_1\.wav', dict(an=.06, aus=.25)),
    'posaune': ('Brass/Tenor Trombone/sus', r'.*_v2_1\.wav', dict(an=.05, aus=.25)),
    'geigen': ('Strings/Violin Section/susVib', r'.*_v2\.wav', dict(an=.12, aus=.4)),
    'trompete': ('Brass/Trumpet/sus', r'.*_v3_rr1\.wav', dict(an=.03, aus=.18)),
    'tuba': ('Brass/Tuba/sus', r'.*_v2_rr1_Mid\.wav', dict(an=.06, aus=.3)),
    'celli_kurz': ('Strings/Cello Section/spic', r'.*_v2_RR1\.wav', dict(an=.002, aus=.25, gezupft=True)),
    'bratschen_kurz': ('Strings/Viola Section/spic', r'.*_v2_rr1\.wav', dict(an=.002, aus=.25, gezupft=True)),
    'pauke': ('Percussion/Timpani', r'Timpani\d+_Hit_v3_rr1_Sum\.wav', dict(an=.002, aus=1.2, gezupft=True)),
}


def lies(pfad):
    """Liest eine Tondatei über ffmpeg als Mono in RATE."""
    roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(pfad), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(roh, np.float32).astype(np.float64)


def tonhoehe(ton):
    """Grundton als MIDI-Zahl mit Bruchteil, aus der Autokorrelation eines ruhigen Stücks."""
    n = 16384
    ab = min(int(.35 * RATE), max(0, len(ton) - n))
    s = ton[ab:ab + n] * np.hanning(len(ton[ab:ab + n]))
    k = np.fft.irfft(np.abs(np.fft.rfft(s, 4 * n)) ** 2)[:n]
    fenster = np.fft.irfft(np.abs(np.fft.rfft(np.hanning(len(s)), 4 * n)) ** 2)[:n]
    k = k / k[0] / np.maximum(fenster / fenster[0], .05)
    unten, oben = int(RATE / 2400), int(RATE / 32)
    b = k[unten:oben]
    # Der erste Gipfel nahe am höchsten Wert ist die Periode. Spätere Gipfel sind Vielfache davon.
    gipfel = [i for i in range(1, len(b) - 1) if b[i] >= b[i - 1] and b[i] > b[i + 1] and b[i] > .9 * b.max()]
    i = gipfel[0] if gipfel else 1 + int(np.argmax(b[1:-1]))
    links, mitte, rechts = b[i - 1:i + 2]
    lag = unten + i + .5 * (links - rechts) / (links - 2 * mitte + rechts)
    return 69 + 12 * np.log2(RATE / lag / 440) if lag > 0 else np.nan


class Sampler:
    def __init__(self, quelle, name):
        ordner, muster, self.art = SAMMLUNG[name]
        self.name, self.toene = name, []
        for datei in sorted((Path(quelle) / ordner).iterdir()):
            if not re.fullmatch(muster, datei.name):
                continue
            ton = lies(datei)
            laut = np.abs(ton)
            start = np.argmax(laut > .06 * laut.max())
            ton = ton[max(0, start - 60):]
            hoehe = tonhoehe(ton)
            if not np.isfinite(hoehe):
                continue
            n = re.search(r'_([A-G])(#?)(\d)_', datei.name)
            if n:
                # Der Name legt den Ton fest, nur die Oktave ist unsicher. Passt beides nicht, bleibt die Aufnahme draußen.
                klasse = HALBTON[n[1]] + bool(n[2])
                if abs((hoehe - klasse + 6) % 12 - 6) > .6:
                    continue
            # Gemessen wird die lauteste halbe Sekunde: Manche Streicher schwellen erst spät an.
            if self.art.get('gezupft'):
                pegel = np.sqrt(np.mean(ton[:RATE] ** 2))
            else:
                n, q = RATE // 2, np.cumsum(ton[:6 * RATE] ** 2)
                pegel = np.sqrt(np.max(q[n:] - q[:-n]) / n) if len(q) > n else np.sqrt(np.mean(ton ** 2))
            self.toene.append((hoehe, ton / (pegel + 1e-9) * .1))
        assert self.toene, name + ': keine Aufnahme gefunden'

    def spiele(self, midi, dauer, staerke=1.):
        hoehe, ton = min(self.toene, key=lambda p: abs(p[0] - midi))
        schritt = 2 ** ((midi - hoehe) / 12)
        aus = self.art['aus']
        laenge = int((dauer + aus) * RATE)
        bedarf = laenge * schritt + 4
        if not self.art.get('gezupft') and len(ton) < bedarf:
            ton = halte(ton, int(bedarf) + 1)
        weg = np.arange(laenge) * schritt
        weg = weg[weg < len(ton) - 3]
        y = kubisch(ton, weg)
        h = np.ones(len(y))
        an = int(self.art['an'] * RATE)
        h[:an] *= np.sin(np.linspace(0, np.pi / 2, an))[:len(h)] ** 2
        ende = int(dauer * RATE)
        if ende < len(h):
            h[ende:] *= np.exp(-np.arange(len(h) - ende) / (aus * RATE / 4.5))
        h[-200:] *= np.linspace(1, 0, min(200, len(h)))
        return y * h * staerke


def halte(ton, bedarf):
    """Verlängert einen gehaltenen Ton: Die Mitte wird mit langen Überblendungen wiederholt."""
    a, b = int(.3 * len(ton)), int(.8 * len(ton))
    mitte, blende = ton[a:b], int(.35 * (b - a))
    f = np.sin(np.linspace(0, np.pi / 2, blende))
    aus = ton[:b].copy()
    while len(aus) < bedarf:
        stueck = mitte.copy()
        stueck[:blende] *= f
        aus[-blende:] *= f[::-1]
        neu = np.zeros(len(aus) + len(stueck) - blende)
        neu[:len(aus)] = aus
        neu[len(aus) - blende:] += stueck
        aus = neu
    return aus


def kubisch(y, x):
    i = x.astype(int)
    f = x - i
    p0, p1, p2, p3 = y[np.maximum(i - 1, 0)], y[i], y[i + 1], y[i + 2]
    return p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))


class Laute:
    """Gezupfte Darmsaiten als Doppelchor nach Karplus und Strong, mit Anzupfpunkt und Holzkorpus."""

    def __init__(self, saat=1520):
        self.zufall = np.random.default_rng(saat)
        self.lager = {}

    def saite(self, hz, dauer, dunkel):
        n = int(dauer * RATE)
        p = RATE / hz
        lag = int(p - .5)
        rest = p - .5 - lag
        a = (1 - rest) / (1 + rest)
        stoss = self.zufall.uniform(-1, 1, lag)
        for _ in range(3):
            stoss = .5 * (stoss + np.roll(stoss, 1))
        stoss -= np.roll(stoss, max(1, int(lag * .16)))
        y = np.zeros(n + lag + 2)
        y[1:lag + 1] = stoss
        verlust = 10 ** (-3 * p / RATE / (2.6 * (220 / hz) ** .45))
        # Blockweise rechnen: Innerhalb einer Periode hängt kein Wert vom anderen ab, nur der Allpass läuft mit.
        tief = np.zeros(lag)
        vor_x = vor_y = 0.
        for ab in range(lag + 1, n + 1, lag):
            alt = y[ab - lag:ab]
            davor = np.concatenate(([y[ab - lag - 1]], alt[:-1]))
            x = verlust * ((1 - dunkel) * alt + dunkel * davor)
            w = np.empty(lag)
            for j in range(lag):
                w[j] = vor_y = a * (x[j] - vor_y) + vor_x
                vor_x = x[j]
            ende = min(ab + lag, len(y))
            y[ab:ende] = w[:ende - ab]
        return y[1:n + 1]

    def spiele(self, midi, dauer, staerke=1.):
        schluessel = round(midi, 2)
        if schluessel not in self.lager:
            hz = 440 * 2 ** ((midi - 69) / 12)
            y = self.saite(hz, 3.2, .5) + .8 * self.saite(hz * 1.0016, 3.2, .46)
            if midi < 50:
                y += .4 * self.saite(hz * 2.001, 3.2, .4)
            y = koerper(y)
            self.lager[schluessel] = y / np.sqrt(np.mean(y[:RATE] ** 2)) * .1
        y = self.lager[schluessel].copy()
        ende = min(int((dauer + .5) * RATE), len(y))
        y = y[:ende + int(.4 * RATE)]
        h = np.ones(len(y))
        h[ende:] = np.exp(-np.arange(len(y) - ende) / (.08 * RATE))
        h[-200:] *= np.linspace(1, 0, min(200, len(h)))
        return y * h * staerke


def koerper(y):
    f = np.fft.rfftfreq(len(y), 1 / RATE)
    g = 1 / (1 + (70 / np.maximum(f, 1)) ** 4)
    for mitte, breite, hub in [(118, 30, 1.1), (215, 50, .9), (420, 110, .5), (900, 300, .25)]:
        g += hub * np.exp(-((f - mitte) / breite) ** 2)
    g /= 1 + (f / 5200) ** 2
    return np.fft.irfft(np.fft.rfft(y) * g, len(y))


def falte(x, ir):
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:len(x)]


def hall(sekunden, saat, hell=4200, vorlauf=.018):
    """Impulsantwort eines Raums, links und rechts unabhängig, hohe Anteile klingen schneller ab."""
    zufall = np.random.default_rng(saat)
    n = int(sekunden * 1.2 * RATE)
    t = np.arange(n) / RATE
    seiten = []
    for _ in range(2):
        r = zufall.standard_normal(n)
        f = np.fft.rfftfreq(n, 1 / RATE)
        dunkel = np.fft.irfft(np.fft.rfft(r) / (1 + (f / (hell * .3)) ** 2), n) * 1.7
        klar = np.fft.irfft(np.fft.rfft(r) / (1 + (f / hell) ** 2), n)
        ir = klar * np.exp(-6.9 * t / (sekunden * .45)) + dunkel * np.exp(-6.9 * t / sekunden)
        ir *= np.minimum(1, t / .012)
        ir = np.concatenate((np.zeros(int(vorlauf * RATE)), ir))
        seiten.append(ir / np.sqrt(np.sum(ir ** 2)))
    return seiten


def lautheit(datei):
    text = subprocess.run(['ffmpeg', '-nostats', '-i', str(datei), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                          capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', text)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', text)[-1])


def schreibe(pfad, seiten, ziel, rate='96k', arbeit=Path('/tmp')):
    """Schreibt Mono oder Stereo als MP3 mit der gewünschten Lautheit in LUFS."""
    y = np.atleast_2d(np.asarray(seiten))
    y = y / np.abs(y).max() * .7
    zwischen = Path(arbeit) / (Path(pfad).stem + '.wav')
    def wav():
        with wave.open(str(zwischen), 'wb') as w:
            w.setnchannels(len(y)); w.setsampwidth(2); w.setframerate(RATE)
            w.writeframes((np.clip(y, -1, 1).T * 32767).astype('<i2').tobytes())
    # Unter vier Sekunden ist die Messung nach EBU R128 unzuverlässig. Dann misst sie mehrere Wiederholungen am Stück.
    ganz, y = y, np.tile(y, max(1, int(np.ceil(4 * RATE / y.shape[1]))))
    wav()
    ist, _ = lautheit(zwischen)
    y = ganz
    y = y * 10 ** ((ziel - ist) / 20)
    spitze = np.abs(y).max()
    if spitze > .84:   # weiche Spitzen statt Übersteuern
        y = np.where(np.abs(y) > .6, np.sign(y) * (.6 + .24 * np.tanh((np.abs(y) - .6) / .24)), y)
    wav()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(zwischen), '-map_metadata', '-1', '-b:a', rate, str(pfad)], check=True)
    zwischen.unlink()
    return lautheit(pfad)
