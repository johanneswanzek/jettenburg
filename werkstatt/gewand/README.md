# Kleidung um 1520

`bauen.py` schneidert die Kleidung der Figuren in Blender und schreibt `data/gewand.js` (Netze für die Ferne) und `assets/modelle/gewand_*.bin` (feine Netze, laden nach dem Startknopf): Einzelteile für Mann und Frau in drei Detailstufen (nah, fern, nah auf dem Handy), dazu Hände, ein gemeinsames Skelett und die Gangspuren.

```sh
python -m pip install bpy==5.3.1 numpy scipy pillow
python werkstatt/gewand/bauen.py MAKEHUMAN/makehuman/data ../gewand
```

`--art frau` oder `--art mann` baut nur eine Hälfte (rund 12 Minuten, beide gleichzeitig rund 20), die andere übernimmt der Lauf aus dem Ausgabeordner. Danach `gewand.js` nach `data/` und die vier `gewand_*.bin` nach `assets/modelle/` kopieren.

| Datei | Aufgabe |
| --- | --- |
| `leib.py` | Körper aus hm08 und Targets, 24 Gelenke und ihre Gewichte |
| `naehen.py` | Handgriffe in Blender: Netze aus dem Körper lösen, Stoff fallen lassen, Säume, Glätten |
| `schnitte.py` | Die Kleidungsstücke, je eines pro Methode von `Schneider` |
| `gang.json` | Gehen und Laufen als Drehungen der Gelenke, von Grab3D (CC0) |

`--packen` überspringt den Stofffall und nimmt die zuletzt genähten Teile (`genaeht_*.blend` im Ausgabeordner), wenn sich nur Detailstufen, Gewichte oder Hände ändern.

**Neues Teil:** Methode in `schnitte.py`, Eintrag in `FRAU` oder `MANN`, Zahl der Dreiecke in `FEIN` (`bauen.py`), im Spiel Stoffart in `FAECHER`, Farbe in `NATUR` und Verwendung in `TRACHTEN` oder `trachtFuer` (`src/gewand.js`). Farben vergibt nur das Spiel.

Jedes Teil fällt über die Teile darunter. Grobe Netze mit Selbstkollision und danach feiner teilen geht schneller und reißt seltener als fein simulieren.

**Säume:** `merke_kante()` legt je Punkt ab, wie nah der Stoffrand ist. Daraus malt das Spiel Umschlag, Stiche, Borte und Pelz. Wer ein Teil ohne Saum will, ruft `saum()` nicht auf.

**Durchstöße:** `lege_unter()` drückt einen Stoff unter den darüber, zum Beispiel das Hemd unter das Mieder.
