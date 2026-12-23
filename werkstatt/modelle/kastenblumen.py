# Schneidet Blätter und Blüten für Fensterkästen und Kübel aus den Poly-Haven-Karten (CC0) aus und legt sie auf eine Karte.
# Aufruf aus dem Projektordner: python werkstatt/modelle/kastenblumen.py assets/textures
# Vier Felder: oben zwei Blätter (Stiel unten), unten Ringelblume und rote Nelke.
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
ordner = sys.argv[1]
karte = lambda n: Image.open(f'{ordner}/pfl_{n}.webp').convert('RGBA')
F = 256
def frei(bild, kasten, drehung=0):
    b = bild.crop(kasten)
    r, g, l, a = b.split()
    hell = ImageChops.lighter(ImageChops.lighter(r, g), l).point(lambda v: 255 if v > 48 else 0)
    maske = ImageChops.multiply(hell, a.point(lambda v: 255 if v > 128 else 0)).filter(ImageFilter.MedianFilter(3))
    # Nur der Fleck in der Mitte zählt, Nachbarn im Ausschnitt und schwarze Reste fallen weg. Ein Pixel Rand kostet der dunkle Saum.
    ImageDraw.floodfill(maske, (b.width // 2, b.height // 2), 128)
    b.putalpha(maske.point(lambda v: 255 if v == 128 else 0).filter(ImageFilter.MinFilter(3)))
    b = b.rotate(drehung, expand=True, resample=Image.BICUBIC)
    return b.crop(b.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox())
def feld(b, breit, hoch):
    b = b.resize((breit, hoch), Image.LANCZOS)
    # Unter dem Durchsichtigen liegt die mittlere Farbe des Deckenden, sonst säumen die kleinen Bildstufen dunkel.
    px = [p for p in list(b.getdata()) if p[3] > 200]
    mittel = tuple(sum(p[i] for p in px) // len(px) for i in range(3))
    grund = Image.new('RGBA', (F, F), mittel + (0,))
    voll = Image.new('RGB', b.size, mittel); voll.paste(b.convert('RGB'), mask=b.getchannel('A'))
    voll.putalpha(b.getchannel('A'))
    grund.paste(voll, ((F - breit) // 2, (F - hoch) // 2)); return grund
im, ri = karte('immergruen'), karte('ringelblume')
blatt1 = frei(im, (328, 815, 625, 995), 61)
blatt2 = frei(im, (618, 815, 905, 995), 58)
ringel = frei(ri, (480, 230, 800, 500))
nelke = frei(im, (300, 245, 530, 500))
h, s, v = nelke.convert('RGB').convert('HSV').split()
rot = Image.merge('HSV', (h.point(lambda x: 250), s.point(lambda x: min(255, int(x * 1.75))), v.point(lambda x: int(x * .84)))).convert('RGB')
rot.putalpha(nelke.getchannel('A'))
atlas = Image.new('RGBA', (2 * F, 2 * F))
for b, p, m in ((blatt1, (0, 0), (150, 248)), (blatt2, (F, 0), (150, 248)), (ringel, (0, F), (248, 248)), (rot, (F, F), (248, 248))):
    atlas.paste(feld(b, *m), p)
atlas.save(f'{ordner}/kastenblumen.webp', quality=86, method=6, exact=True)
