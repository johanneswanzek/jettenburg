# Modelle erzeugen

Die Werkstatt erzeugt `formen.js` mit Dorfobjekten, Pflanzen und Blattpositionen. Die bestehenden Spieltexturen werden separat gepflegt. Die Köpfe entstehen in [figuren](../figuren/README.md). Herkunft und Lizenzen stehen in [Quellen.txt](../../Quellen.txt).

## Aufruf

Die Skripte wurden mit Python 3.13, NumPy 2.2.5 und fast-simplification 0.2.0 geprüft.

```sh
python -m pip install numpy==2.2.5 fast-simplification==0.2.0
python werkstatt/modelle/formen.py SOURCE OUTPUT
```

Die Pfade beziehen sich beim Aufruf auf das aktuelle Arbeitsverzeichnis. `SOURCE` ist der Werkstattordner mit den unten aufgeführten Eingaben. `OUTPUT` ist ein temporärer Ordner außerhalb von `data/`. Die Skripte legen ihn bei Bedarf an und brechen ab, wenn die jeweilige Zieldatei bereits existiert. Mit den Originaleingaben dauerte der Lauf auf dem Prüfgerät drei bis fünf Sekunden und lieferte bytegleich die eingecheckte JS-Datei.

## Poly Haven für `formen.js`

Lade jedes Modell in der Variante **glTF 1K** herunter. Verwende zum Nachschlagen `https://polyhaven.com/a/<Asset-ID>`. In den Download-Metadaten unter `https://api.polyhaven.com/files/<Asset-ID>` findest du unter `gltf → 1k → gltf` die Adresse der glTF-Datei (`url`) und die zugehörigen Dateien (`include`).

Speichere die glTF-Datei als `SOURCE/objekte/<Asset-ID>/model.gltf`. Lege die `.bin`-Datei im selben Verzeichnis unter dem in `buffers[].uri` genannten Namen ab. Die Bilddateien sind für die Geometrieerzeugung entbehrlich. Der Generator übernimmt bestimmte Mesh-Indizes aus den Originalmodellen. Die Zuordnung setzt die Mesh-Reihenfolge dieser Downloads voraus.

| Schlüssel im Spiel | Asset-ID |
| --- | --- |
| `baum`, `laub` | `tree_small_02` (die Blattpositionen der Kronen in `data/formen.js` stammen noch aus `island_tree_01`) |
| `strauch` | `shrub_02` |
| `gras` | `grass_medium_01` |
| `fass` | `wooden_barrels_01` |
| `licht` | `wooden_lantern_01` |
| `eimer` | `wooden_bucket_01` |
| `korb` | `wicker_basket_01` |
| `leiter` | `wooden_ladder` |
| `kiste` | `wooden_crate_01` |
| `krug` | `jug_01` |
| `topf` | `ceramic_pot` |

## Zweigkarten der Bäume

`python werkstatt/modelle/zweige.py QUELLE` braucht `numpy`, `scipy` und `Pillow` und schreibt `assets/textures/laub_zweige.webp` (vier Zweige, 1024 x 1024) in rund 30 Sekunden. QUELLE enthält `tree_small_02/alpha.png` (Karte `leaves_alpha`, 2k) und `tree_small_02/textures/tree_small_02_leaves_diff_2k.jpg`. Die Adressen liefert `https://api.polyhaven.com/files/tree_small_02`. Der Zufall ist fest, die Zweige bleiben bei jedem Lauf dieselben.

## Poly Haven für `pflanzen.js`

`python werkstatt/modelle/pflanzen.py QUELLE` braucht `numpy`, `scipy`, `Pillow` und `fast-simplification`. QUELLE enthält je Pflanze einen Ordner mit dem Namen des Assets: `m.gltf` (Fassung 1k), die `.bin`-Datei, `textures/` und, wo vorhanden, `alpha.png` (Karte Alpha, 1k). Für `ph_biber` und `ph_trampelpfad` liegen in `clay_roof_tiles_03/` und `grass_path_2/` die 2k-Karten `Diffuse.jpg`, `nor_gl.jpg` und (nur für das Dach) `arm.jpg`. Die Adressen liefert `https://api.polyhaven.com/files/<Asset>`. Jede Form wird auf 350 bis 2600 Dreiecke vereinfacht und hat die Höhe 1, ihre natürliche Höhe in Metern steht vor den Ecken.
