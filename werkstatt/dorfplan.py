"""Druckt Ansichten des Spiels als Holzschnitt für den Dorfplan: python3 werkstatt/dorfplan.py BILDORDNER [ZIELORDNER]

Je PNG oder JPG im Bildordner entsteht plan_NAME.webp (480 x 288). Braucht nur NumPy und Pillow, feste Saat, gleiche Eingabe gleiches Ergebnis.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

BREIT, HOCH, FEIN = 480, 288, 2
PAPIER, OCKER, TINTE = (np.array(c) / 255 for c in ([234, 217, 172], [207, 174, 114], [55, 44, 32]))


def weich(a, r):
    return np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(r)), float) / 255


def druck(quelle, ziel):
    w, h = BREIT * FEIN, HOCH * FEIN
    bild = Image.open(quelle).convert('RGB')
    b, t = bild.size
    # Mittiger Zuschnitt auf 5:3.
    cb, ch = min(b, int(t * 5 / 3)), min(t, int(b * 3 / 5))
    x0, y0 = (b - cb) // 2, (t - ch) // 2
    farbe = np.asarray(bild.crop((x0, y0, x0 + cb, y0 + ch)).resize((w, h), Image.LANCZOS), float) / 255
    grau = farbe @ [.3, .59, .11]
    saat = np.random.default_rng(1520)

    def rauschen(r):
        a = np.asarray(Image.fromarray(np.uint8(saat.random((h, w)) * 255)).filter(ImageFilter.GaussianBlur(r)), float)
        return (a - a.mean()) / a.std()

    # Halb Rang, halb Helligkeit: Auch eine dunkle Ansicht behält helle Flächen.
    rang = np.argsort(np.argsort(weich(grau, 5).ravel())).reshape(h, w) / grau.size
    ton = .6 * rang + .4 * np.clip(weich(grau, 3) * 1.4, 0, 1)
    # Gras und Laub bleiben auch im Schatten hell, sonst verschwinden Bach, Steine und Zäune in ihrer Schraffur.
    rot, gruen, blau = (weich(farbe[..., i], 3) for i in range(3))
    ton += (.95 - ton) * .55 * weich(((gruen > rot * .97) & (gruen > blau * 1.25)).astype(float), 4)
    # Umrisse: dunkler als die Umgebung. Einzelne Sprenkel (Wolken, Körnung) fallen weg.
    kante = weich(grau, 5) - weich(grau, 1.6) > .03
    kante &= weich(kante.astype(float), 6) > .14
    y, x = np.mgrid[0:h, 0:w]
    welle = 1.6 * rauschen(14)

    def schraffur(winkel, staerke):
        a = np.deg2rad(winkel)
        lage = (x * np.sin(a) + y * np.cos(a) + welle) % 11 / 11
        return staerke / 2 > np.abs(lage - .5)

    dunkel, tief = .62 > ton, .26 > ton
    linien = schraffur(28, .12 + np.clip(.62 - ton, 0, 1)) & dunkel
    kreuz = schraffur(-42, .1 + .5 * np.clip((.26 - ton) / .26, 0, 1)) & tief
    tinte = weich((linien | kreuz | kante) * (rauschen(.9) > -2), .7)[..., None]
    flaeche = (weich((.5 > ton).astype(float), 1.2) * .75)[..., None]
    blatt = (PAPIER * (1 - flaeche) + OCKER * flaeche) * (1 + .012 * rauschen(2)[..., None])
    blatt = blatt * (1 - tinte) + TINTE * tinte
    Image.fromarray(np.uint8(np.clip(blatt, 0, 1) * 255)).resize((BREIT, HOCH), Image.LANCZOS).save(ziel, 'WEBP', quality=62, method=6)


if __name__ == '__main__':
    ordner = Path(sys.argv[1])
    ziel = Path(sys.argv[2] if len(sys.argv) > 2 else 'assets/textures')
    for quelle in sorted(p for p in ordner.iterdir() if p.suffix in ('.png', '.jpg')):
        datei = ziel / f'plan_{quelle.stem}.webp'
        druck(quelle, datei)
        print(datei, round(datei.stat().st_size / 1024), 'kB')
