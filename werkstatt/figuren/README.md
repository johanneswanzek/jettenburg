# Köpfe der Figuren

`koepfe.py` erzeugt `data/koepfe.js` (13 Köpfe, gemeinsames Netz, Mimik) und je Kopf drei Karten in `assets/textures/`: `kopf_<name>_farbe` und `_normal` und `_orm` (Rot Verdeckung, Grün Rauheit).

```sh
python -m pip install bpy==5.3.1 numpy scipy pillow
python werkstatt/figuren/koepfe.py MAKEHUMAN/makehuman/data/targets ../koepfe
```

Die Targets (CC0) liegen im [MakeHuman-Repo](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data/targets), das Grundmodell in `werkstatt/quellen/form.obj`. Der Lauf dauert auf vier Kernen rund vier Minuten. Zum Entwickeln genügt `--rechnen 1024 --nur agnes` (rund 20 Sekunden). Danach `koepfe.js` nach `data/` und die Karten nach `assets/textures/` kopieren.

| Datei | Aufgabe |
| --- | --- |
| `form.py` | Gesichtsform je Figur aus Targets, Augenmitten, acht Mimikwege. Der Schädel über der Stirn ist bei allen fast gleich, damit Hüte passen. |
| `netz.py` | Schneidet den Kopf aus hm08, rundet ihn und breitet die Haut in Blender aus. Das Gesicht bekommt die meiste Fläche, die Naht liegt hinten. |
| `haut.py` | Malt Haut, Falten, Adern, Brauen, Haaransatz, Bartschatten und Spuren der Arbeit. Alle Maße in Millimetern auf dem Durchschnittskopf. |
| `karte.py` | Rastern, Rauschen, Übergänge |

**Neue Figur:** Eintrag in `KOEPFE` (`form.py`) und `HAUT` (`haut.py`), Lauf starten, dann in `src/mimik.js` `KOPFFOLGE` und `IRIS` und in `src/haare.js` `FRISUREN` ergänzen. Der Haaransatz steht an zwei Stellen (`ansatz` in `haut.py` und in `FRISUREN`) und muss übereinstimmen.

Haare, Brauen, Wimpern und Bärte rechnet das Spiel beim Laden. Sie brauchen keine Datei.

## Hände

`haende.py` erzeugt `data/hand.js` (eine linke Hand, drei Haltungen, die rechte spiegelt das Spiel) und die Karten `hand_farbe`, `hand_normal` und `hand_orm`.

```sh
python werkstatt/figuren/haende.py MAKEHUMAN/makehuman/data ../hand
```

`hand.py` beugt die 15 Fingergelenke von hm08. Die Winkel stehen in `HALTUNGEN`, auch die Hände der Passanten (`werkstatt/gewand`) kommen von dort. Die Farbkarte ist auf einen mittleren Ton gelegt, den Hautton gibt `handstoff()` in `src/griffe.js` dazu.
