# Modelle erzeugen

Die Werkstatt erzeugt `koepfe.js` mit sechs Figurenköpfen und den zugehörigen Haar-, Brauen- und Augengeometrien sowie `formen.js` mit Dorfobjekten, Pflanzen und Blattpositionen. Die bestehenden Spieltexturen werden separat gepflegt. Herkunft und Lizenzen stehen in [Quellen.txt](../../Quellen.txt).

## Aufruf

Die Skripte wurden mit Python 3.13, NumPy 2.2.5 und fast-simplification 0.2.0 geprüft. `koepfe.py` benötigt nur NumPy. Für beide Generatoren lassen sich die geprüften Abhängigkeiten gemeinsam installieren.

```sh
python -m pip install numpy==2.2.5 fast-simplification==0.2.0
python werkstatt/modelle/koepfe.py SOURCE OUTPUT
python werkstatt/modelle/formen.py SOURCE OUTPUT
```

Die Pfade beziehen sich beim Aufruf auf das aktuelle Arbeitsverzeichnis. `SOURCE` ist der Werkstattordner mit den unten aufgeführten Eingaben. `OUTPUT` ist ein temporärer Ordner außerhalb von `data/`. Die Skripte legen ihn bei Bedarf an und brechen ab, wenn die jeweilige Zieldatei bereits existiert. Mit den Originaleingaben dauerten die Läufe auf dem Prüfgerät rund zwei Sekunden für die Köpfe und drei bis fünf Sekunden für die Formen. Beide lieferten bytegleich die eingecheckten JS-Dateien.

## MakeHuman für `koepfe.js`

Lege [`base.obj`](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) als `SOURCE/form.obj` ab. Verwende für die Targets [denselben MakeHuman-Stand](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets). Lade die Dateien aus den angegebenen Unterordnern und lege sie ohne Zwischenordner in `SOURCE/Rohstoffe/` ab.

| Unterordner in MakeHuman | Dateien (jeweils mit Endung `.target`) |
| --- | --- |
| `macrodetails/` | `caucasian-female-old`, `caucasian-female-young`, `caucasian-male-old`, `caucasian-male-young` |
| `head/` | `head-age-incr`, `head-fat-incr`, `head-oval`, `head-rectangular`, `head-round`, `head-square` |
| `nose/` | `nose-base-down`, `nose-curve-convex`, `nose-hump-incr`, `nose-point-up` |

Speichere das ZIP aus dem [MakeHuman System Asset Pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) als `SOURCE/Rohstoffe/makehuman_system_assets.zip`. Der Generator liest daraus die OBJ-Dateien in `hair/short04`, `hair/bob02`, `hair/short03`, `eyebrows/eyebrow001` und `eyes/low-poly`. Das geprüfte Archiv hat die SHA-256-Prüfsumme `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107`.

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
