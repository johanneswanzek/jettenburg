# Kleidung bauen

Der Generator schreibt aus sechs Grab3D-Figuren `schneider.js` und `kleider6.js`. Die Dateien enthalten Skelett, Bewegungen und das grobe Netz jedes Kleidungsstücks. Das feine Netz schreibt er nach `kleid_*.bin`, diese Dateien gehören nach `assets/modelle/`. Das Spiel lädt sie erst nach dem Startknopf. Davor lädt es `schneider.js` und ergänzt die Daten anschließend aus `kleider6.js`.

## Eingaben

Die Quellen stammen von Grab3D (CC0, siehe [Quellen.txt](../../Quellen.txt)). Der Quellordner entspricht dem vorhandenen Ordner `Jettenburg/Werkstatt`.

| GLB im Quellordner | Grab3D-Modell | Schlüssel im Spiel |
|---|---|---|
| `Figuren5/witch.glb` | [Witch](https://grab3d.com/models/characters/witch/) | `tracht` |
| `Figuren5/mann.glb` | [Medieval Villager](https://grab3d.com/models/characters/medieval-villager/) | `kittel` |
| `Figuren5/leather-armor-warrior.glb` | [Leather Armor Warrior](https://grab3d.com/models/characters/leather-armor-warrior/) | `wams` |
| `Figuren6/king.glb` | [King](https://grab3d.com/models/characters/king/) | `kaufmann` |
| `Figuren6/pirate.glb` | [Pirate](https://grab3d.com/models/characters/pirate/) | `wirt` |
| `Figuren6/queen.glb` | [Queen](https://grab3d.com/models/characters/queen/) | `leinen` |

Der Generator erwartet die ursprünglichen GLB-2-Exporte mit eingebettetem BIN-Chunk, indizierten Dreiecken, Skin und Animationsspuren. Kragenhöhe und Zuschnitte sind auf diese Modelle abgestimmt. Die vorhandenen WebP-Texturen gehören zum Spiel und werden beim Kleidungsbau nicht erzeugt.

## Aufruf aus dem Repository

Vorausgesetzt sind Python ab 3.11, NumPy, SciPy und Node.js. Die Werkstatt verwendet `meshoptimizer` 1.3.0.

```sh
python -m pip install numpy==2.2.5 scipy==1.17.0
npm install --prefix werkstatt/kleidung --no-package-lock
python werkstatt/kleidung/bauen.py "PFAD/ZU/Jettenburg/Werkstatt" "../kleidung-ausgabe"
```

Wähle einen neuen Ausgabeordner. Der Generator legt die beiden JavaScript-Dateien und die sechs Netze dort ab und räumt seine temporären Dateien automatisch auf.

Ein Durchlauf mit den sechs Originalen dauerte unter Windows rund 5,4 Sekunden (Python 3.13, NumPy 2.2.5, SciPy 1.17, Node.js 24). Beide Ausgaben hatten dieselben Git-Blob-Hashes wie die eingecheckten Dateien in `data/`. Seit dem 23.12.2026 liegen die feinen Netze getrennt. Die Aufteilung ist aus den eingecheckten Dateien entstanden, ein Durchlauf mit den Originalen steht dafür noch aus.
