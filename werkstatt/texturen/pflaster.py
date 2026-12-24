"""Bereitet das Pflaster des Marktplatzes aus cobblestone_large_01 (Poly Haven, CC0) auf.

Aufruf: python werkstatt/texturen/pflaster.py QUELLE ZIELORDNER
QUELLE enthält die 2k-Karten cobblestone_large_01_{Diffuse,nor_gl,AO,Rough}.jpg und _Displacement.png.
Schreibt ph_dorfpflaster.webp, _n.webp und _arm.webp: Verdeckung (rot), Rauheit (grün), Höhe (blau) für src/pflaster.js.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def hoehe(quelle):
    """Höhe der einzelnen Steine. Die weiten Mulden der Aufnahme werden abgezogen, sonst versinken halbe Kacheln im Boden."""
    roh = np.asarray(Image.open(quelle).convert("RGB"), np.float32)[..., 0]
    n = roh.shape[0]
    weit = Image.fromarray(np.tile(roh, (2, 2)).astype(np.uint8)).resize((1024, 1024)).filter(ImageFilter.GaussianBlur(50))
    weit = np.asarray(weit.resize((2 * n, 2 * n), Image.Resampling.BICUBIC), np.float32)
    # Aus der Mitte der verdoppelten Kachel, dort läuft die Unschärfe über die Naht hinweg.
    weit = np.roll(weit[n // 2:n // 2 + n, n // 2:n // 2 + n], (n // 2, n // 2), (0, 1))
    stein = roh - .75 * weit
    tief, hoch = np.percentile(stein, (2, 99))
    return Image.fromarray((np.clip((stein - tief) / (hoch - tief), 0, 1) * 255).astype(np.uint8))


def main():
    quelle, ziel = map(Path, sys.argv[1:3])

    def karte(endung):
        return quelle / f"cobblestone_large_01_{endung}"

    def grau(endung):
        return Image.open(karte(endung)).convert("L")

    fein = Image.Resampling.LANCZOS
    Image.open(karte("Diffuse.jpg")).convert("RGB").resize((1536, 1536), fein).save(ziel / "ph_dorfpflaster.webp", quality=76, method=6)
    Image.open(karte("nor_gl.jpg")).convert("RGB").resize((1024, 1024), fein).save(ziel / "ph_dorfpflaster_n.webp", quality=82, method=6)
    arm = Image.merge("RGB", (grau("AO.jpg"), grau("Rough.jpg"), hoehe(karte("Displacement.png"))))
    arm.resize((1024, 1024), fein).save(ziel / "ph_dorfpflaster_arm.webp", quality=85, method=6)


if __name__ == "__main__":
    main()
