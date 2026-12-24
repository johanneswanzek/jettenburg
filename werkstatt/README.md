# Werkstatt für Jettenburg

Alle Befehle laufen vom Repo-Stamm aus. Ergebnisse gehören in einen neuen Ordner außerhalb des Arbeitsbaums. Die Werkstatt überschreibt keine vorhandenen Ausgaben. Übernimm geprüfte Änderungen gezielt in einem Arbeitszweig. Das Spiel selbst lädt nichts aus diesem Ordner.

## Erster Nachbau

Mit Python ab 3.10 und Git lässt sich das Dorf ohne Downloads nachbauen. Die beiden Git-Befehle müssen beim unveränderten Textbuch dieselbe Objektkennung ausgeben. Heißt Python auf deinem Rechner nur `python3`, setze es in allen Befehlen dieser Anleitung ein.

```sh
python werkstatt/dorf.py dorf ../nachbau
git hash-object --no-filters ../nachbau/dorf.js
git rev-parse HEAD:data/dorf.js
```

## Welche Datei entsteht wie?

`QUELLE` steht für den Pfad zur ursprünglichen Werkstatt oder einen Ordner mit den beschriebenen externen Eingaben. Die gemessenen Zeiten stammen von einem Windows-Rechner mit Python 3.13 und Node 24.

| Datei | Befehl | Eingaben | Laufzeit |
|---|---|---|---|
| `data/dorf.js` | `python werkstatt/dorf.py dorf ../nachbau` | Textbuch, Sprachdauern | ca. 1 s |
| `data/hand.js` | `python werkstatt/figuren/haende.py MAKEHUMAN/makehuman/data ../hand` (dazu `hand_*.webp`) | hm08, [MakeHuman-Daten](figuren/README.md#hände), bpy 5.3.1 | ca. 1 min |
| `data/kataster.js` | `python werkstatt/dorf.py kataster ../nachbau` | OSM-Auszug | ca. 1 s |
| `data/formen.js` | `python werkstatt/modelle/formen.py QUELLE ../nachbau` | elf [Poly-Haven-Modelle](modelle/README.md) | ca. 4 s |
| `data/pflanzen.js` | `python werkstatt/modelle/pflanzen.py QUELLE` (schreibt direkt ins Repo, dazu `pfl_*.webp`) | sieben [Poly-Haven-Pflanzen](modelle/README.md) | ca. 10 s |
| `data/koepfe.js` | `python werkstatt/figuren/koepfe.py TARGETS ../koepfe` (dazu `kopf_*.webp`) | hm08, [MakeHuman-Targets](figuren/README.md), bpy 5.3.1 | ca. 4 min |
| `data/gewand.js` | `python werkstatt/gewand/bauen.py MAKEHUMAN/makehuman/data ../gewand` (dazu `assets/modelle/gewand_*.bin`) | hm08, [MakeHuman-Daten](gewand/README.md), bpy 5.3.1 | ca. 25 min |
| `data/werkstuecke.js` | `python werkstatt/blender/bauen.py ../werkstuecke` | [Blender-Skripte](blender/README.md), bpy 5.3.1 | ca. 11 min |
| `data/dinge.js` | `python werkstatt/blender/dinge.py QUELLE ../dinge` (dazu `dinge.bin` nach `assets/modelle/`, `dinge_*.webp` nach `assets/textures/`) | zehn [Poly-Haven-Karten](blender/README.md#dorfdinge), bpy 5.3.1 | ca. 0,5 min |
| `data/ausruestung.json` | `python werkstatt/blender/ausruestung.py ../ausruestung` | [Gegenstände der Tasche](blender/README.md), bpy 5.3.1 | ca. 1 min |
| `assets/audio/K_*.mp3` | `python werkstatt/klang/geraeusche.py --quelle VSCO` | [Klangwerkstatt](klang/README.md), VSCO 2 CE | unter 1 min |

`data/werkstuecke.js`, `data/koepfe.js` und ihre Karten entstehen auf derselben Maschine wiederholbar. Bei `data/gewand.js` ist das nicht geprüft, der Stofffall kann von Lauf zu Lauf leicht abweichen. Für `data/hand.js` und die `hand_*`-Karten ist der bytegenaue Nachbau ebenfalls nicht belegt. Die Zeiten dafür stammen von einem Linux-Rechner mit vier Kernen ohne Grafikkarte. Die übrigen Dateien stimmten beim Nachbau aus den Originaleingaben bytegenau mit dem Git-Stand überein. Für die externe Werkstatt gelten die Pfade in den beiden Bauanleitungen. Die großen GLBs, glTF-Pakete und das MakeHuman-Archiv bleiben außerhalb des Repos. Spätere Änderungen an den Downloadquellen können zu Abweichungen führen. Für das Grundmodell lässt sich `quellen/form.obj` auch als `QUELLE/form.obj` verwenden.

Drei Skripte rechnen Texturen und brauchen nur `numpy` und `Pillow`: `python werkstatt/texturen/dachziegel.py ZIEL` erzeugt die Biberschwänze (`ziegel*.webp`) ohne Eingaben, `python werkstatt/texturen/pflaster.py QUELLE ZIEL` bereitet das Pflaster (`ph_dorfpflaster*.webp`) aus `cobblestone_large_01` auf. `python werkstatt/dorfplan.py BILDER [ZIEL]` druckt Ansichten des Spiels als Holzschnitte für den Dorfplan (`plan_*.webp`, ohne `ZIEL` direkt nach `assets/textures`). Die Bilder dafür, zusammen rund 20 Minuten:

```sh
node tools/schnappschuss.js --referenz ../holz --nur kirche,rathaus,dorfstrasse-4,friedrichsplatz --qualitaet hoch
node tools/schnappschuss.js --referenz ../holz --nur dorfbrunnen-nah,brunnenstrasse-nah,ochsen,hollbach --qualitaet hoch
node tools/schnappschuss.js --ort 2 --qualitaet hoch --ohne-anzeigen --out ../holz/dorfstrasse-2.png
node tools/schnappschuss.js --ort 4 --qualitaet hoch --ohne-anzeigen --out ../holz/dorfstrasse-6.png
python werkstatt/dorfplan.py ../holz
```

Mit `bpy` 5.3.1 rendert `python werkstatt/blender/bewuchs.py QUELLE ZIEL` die Äste und Grasbüschel (`bewuchs.webp`) in rund einer Minute. Welche Modelle in `QUELLE` liegen, steht im Kopf des Skripts.

## Quelldaten pflegen

- [textbuch.json](quellen/textbuch.json) enthält Figuren, Dialoge, Aufgaben, Gespräche, Versätze und Dauern. Die Nummer einer Zeile entspricht dem Index in `lines`, dem Eintrag in `durations` in Sekunden und der Aufnahme `assets/audio/vN.mp3`. Die vier nachbearbeiteten Laufzeiten für v4, v10, v12 und v22 folgen der veröffentlichten Fassung. Weitere Auftragsstufen ergänzt das Spiel zur Laufzeit.
- [ort.osm](quellen/ort.osm) bewahrt den verwendeten Kartenausschnitt mit der Reihenfolge der Wege. © OpenStreetMap-Mitwirkende, ODbL 1.0. Aus einem frischen OSM-XML-Export lässt sich mit `python werkstatt/auszug.py KARTE.osm ../ort.osm` ein neuer Auszug herstellen. Die Grenzen stehen im Element `bounds`. Prüfe vor einer Übernahme Grundstücke, Standorte und begehbare Wege im Spiel.
- Neue und geänderte Sprachzeilen: Besetzung, Schnitt, Lautheit und Prüfung stehen in [stimmen/README.md](stimmen/README.md).
- `quellen/form.obj` ist das MakeHuman-Grundmodell hm08. Die Nummern seiner Punkte bestimmen Gelenke und Gesichtsformen. Die Reihenfolge darf bei einer Bearbeitung nicht verloren gehen.
- Für alle Vorlagen gilt [Quellen.txt](../Quellen.txt). Texturen, Musikstücke und Sprachaufnahmen werden hier als vorhandene Spieldateien verwendet. Die Werkstatt ruft keine kostenpflichtigen Dienste auf.

## Einzeldatei

```sh
node werkstatt/offline.js ../Jettenburg.html
```

Der Export folgt den Verweisen in `index.html` und den Importen in `src/`. Er bettet Skripte, CSS und Schriften ein, die Module als gewöhnliche Skripte in ihrer Reihenfolge. `window.bundle` enthält Texturen und Audio unter ihren Dateinamen. Das entspricht dem Zugriff durch `file()` in `src/welt.js`. Die Quellen- und Lizenztexte stehen im HTML-Element `offline-lizenzen`. Die Datei lässt sich ohne lokalen Server öffnen. Der Export dauert wenige Sekunden. Die HTML-Datei bleibt außerhalb des Repos.

## Prüfen

`npm test` prüft die Zuordnung aller Datendateien, das Offline-Paket an einem kleinen Beispiel und die Spieldaten. Vergleiche beim Nachbau die Git-Objektkennungen wie oben. Für einen Spieltest der Offline-Datei trenne die Netzwerkverbindung im Browser, betrete das Dorf und prüfe das erste Ziel und die Stimme von Agnes. Für Änderungen am Spiel läuft zusätzlich `npm run test:e2e`.
