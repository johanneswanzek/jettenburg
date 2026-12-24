# Werkstücke aus Blender

Ein Werkstück ist ein Python-Skript in `modelle/`. Ein Befehl baut daraus ein feines und ein grobes Modell, bäckt Farbe, Normalen, Verdeckung und Rauheit vom feinen auf das grobe und schreibt Geometrie und Karten für das Spiel. Blender läuft dabei als Python-Modul ohne Fenster und ohne Grafikkarte.

## Einrichten

Die Umgebung ist rund 1 GB groß und liegt außerhalb des Repos. Geprüft mit Python 3.13 unter Linux.

```sh
python3 -m venv ../blender-venv
../blender-venv/bin/pip install -r werkstatt/blender/requirements.txt
```

## Bauen

```sh
../blender-venv/bin/python werkstatt/blender/bauen.py ../werkstuecke
```

`../werkstuecke` ist ein neuer Ordner außerhalb des Arbeitsbaums. Liegt dort schon etwas, bricht der Befehl ab und ändert nichts, auch wenn es nur Karten eines abgebrochenen Laufs sind. Zum Entwickeln verkürzen `--nur KEY` und `--groesse 512` den Lauf. Mit `--nur` enthält `werkstuecke.js` nur dieses eine Werkstück und eignet sich nicht zum Übernehmen.

| Ausgabe | Inhalt |
|---|---|
| `werkstuecke.js` | Geometrie aller Werkstücke, kommt nach `data/` |
| `werk_<key>_farbe.webp` | Farbe, sRGB, kommt nach `assets/textures/` |
| `werk_<key>_normal.webp` | Normalen im Tangentenraum, Grün zeigt nach oben, kommt nach `assets/textures/` |
| `werk_<key>_orm.webp` | Rot Verdeckung, Grün Rauheit, Blau 0 (frei für Metall), kommt nach `assets/textures/` |
| `<key>_soll.png` | Vorschau des feinen Modells |
| `<key>_spiel.png` | Vorschau des groben Modells mit den gebackenen Karten |

Die Vorschaubilder bleiben außerhalb des Repos. Übernimm `werkstuecke.js` und die Karten unverändert und immer gemeinsam aus einem Lauf.

Gemessen auf einem Linux-Rechner mit vier Kernen ohne Grafikkarte: rund 11 Minuten für den Laufbrunnen bei 2048 Pixeln (3,6 Millionen feine Dreiecke), rund 3,5 Minuten mit `--groesse 512`. Die meiste Zeit braucht das Backen. Zwei Läufe auf derselben Maschine liefern bytegleiche Dateien.

## Ausrüstung und Habe

Die Gegenstände der Tasche haben einen eigenen Erzeuger, `ausruestung.py`. Kleine Dinge brauchen kein feines Modell: Die Werkstoffe werden direkt auf das Spielnetz gebacken, alle Netze teilen sich einen Kartensatz von 1024 Pixeln.

```sh
../blender-venv/bin/python werkstatt/blender/ausruestung.py ../ausruestung
```

`ausruestung.json` kommt nach `data/`, die vier Karten `ausruestung_*.webp` nach `assets/textures/`, immer gemeinsam aus einem Lauf. `ausruestung_tafel.webp` enthält je Gegenstand ein gerendertes Bild für das Fenster. Ein neuer Gegenstand braucht:

1. einen Eintrag in `DINGE` (`src/gegenstaende.js`),
2. eine Funktion mit seinem Namen in `ausruestung.py`, die Teile aus Stoff, Form und Fase liefert,
3. eine Zeile in `TAFEL` für sein Bild und, wenn man ihn hält oder findet, seinen Namen in `NETZE`,
4. bei Dingen für die Hand eine `HALTUNG` in `src/ausruestung.js`. Der Ursprung des Netzes liegt dort, wo die Faust greift.

`tests/unit/gegenstaende.test.js` meldet, was davon fehlt.

## Vertrag eines Modellskripts

Der Dateiname ohne Endung ist der Schlüssel des Werkstücks. Er darf in `MODELS` (`data/formen.js`) nicht vorkommen. Das Skript stellt eine Funktion bereit:

```python
def baue(bpy):
    return fein, grob
```

- Die Szene ist beim Aufruf leer.
- `fein` ist eine Liste von Objekten mit prozeduralen Materialien. Sie werden nur gebacken und dürfen Millionen Dreiecke haben.
- `grob` ist ein Objekt mit genau einer UV-Karte im Bereich 0 bis 1, ohne Überlappung. `bauen.py` prüft das. Zwischen zwei Blättern bleiben 32 Pixel bei 2048, denn der Backrand ist 16 Pixel breit. Material und Karten bekommt es beim Backen.
- Maße in Metern, z zeigt nach oben, der Boden liegt bei z = 0. Teile unter dem Boden haben negative Werte.
- Beide Modelle liegen höchstens 2 cm auseinander (`KAEFIG` in `bauen.py`). Größere Brüche oder Fasen gehören auch in das grobe Modell.
- Zufall kommt aus festen Startwerten. Zwei Läufe müssen dasselbe ergeben.

## Datenformat

`const WERKSTUECKE={"<key>":{"hoehe":2.38,"teile":[["werk_<key>","<Ecken>","<Index>"]]}};`

Die Ecken sind Int16 in Base64, acht Werte je Ecke wie in `MODELS`: Ort, Normale, Texturkoordinate. Der Ort ist das Weltmaß geteilt durch `hoehe` mal 10000. `hoehe` ist die Höhe des groben Modells in Metern, und der Ursprung von Blender bleibt der Ursprung. Die Normale ist mal 10000 genommen, u und 1 − v mal 4096. Der Index ist Uint16. Im Spiel liest `objects()` in `src/details.js` die Daten, und `werkstueck(id,x,y,z,a)` zeichnet das Modell in seinen eigenen Metern.

## Fallstricke

- **Achsen**: Spiel (x, y, z) = Blender (x, z, −y). Der Umlaufsinn der Dreiecke bleibt dabei richtig.
- **Ort einer Ecke**: `ecke.co` steht im Objektraum. Erst `objekt.matrix_world @ ecke.co` gibt Weltmaße. Normalen brauchen den Drehanteil.
- **Datenkarten**: Normalen, Verdeckung und Rauheit brauchen `colorspace_settings.name = "Non-Color"`.
- **Speichern**: `bild.save()` nehmen. `bild.save_render()` rechnet die Ansichts-Transformation der Szene in die Farbe ein.
- **Backen**: Das Material des groben Modells braucht einen Bildknoten, und dieser Knoten muss aktiv sein.
- **Enge Lücken**: Ist ein Spalt schmaler als `KAEFIG`, beginnt der Strahl im Nachbarteil und die Karte wird dort falsch. Normalen, die dabei nach innen zeigen, ersetzt `bauen.py` durch neutrale, Farbe und Verdeckung bleiben falsch. Solche Spalten mit Mörtel füllen.
- **Normalen des groben Modells**: Große Flächen sollen die Normale ihrer Ecken bestimmen. Sonst zieht sich ein Verlauf über die ganze Fläche, den die Normalenkarte nur mühsam ausgleicht.
- **Einseitig gezeichnet**: Das Spiel zeigt keine Rückseiten. Weglassen darf das grobe Modell nur Flächen, die aus keiner Richtung zu sehen sind, auch nicht schräg von unten. `tests/static/werkstuecke.test.js` sucht nach solchen Löchern.
- **`use_nodes`**: Blender 5.3 kündigt den Schalter für Version 6.0 ab. Die Warnung ist harmlos und in `bauen.py` ausgeblendet.

## So entsteht ein neues Werkstück

1. Maße, Teile und Alter des Gegenstands klären und `modelle/<key>.py` mit `baue(bpy)` anlegen. `laufbrunnen.py` ist das Beispiel.
2. Mit `--nur <key> --groesse 512` bauen, jeder Lauf in einen neuen Ordner, und beide Vorschaubilder ansehen, bis das feine Modell stimmt und das grobe ihm gleicht.
3. Ohne Schalter in einen neuen Ordner bauen. `werkstuecke.js` nach `data/`, die Karten nach `assets/textures/` kopieren.
4. Im Spiel mit `werkstueck('<key>',x,y,z,a)` aufstellen, mit `block()` ein Hindernis setzen und mit `tools/schnappschuss.js` ansehen.
5. Herkunft in `Quellen.txt` eintragen, `npm test` und `npm run test:e2e` ausführen.

## Dorfdinge

`dinge.py` baut die 116 Dinge, die das Dorf füllen, vom Apfel bis zum Leiterwagen. Anders als ein Werkstück bekommt nicht jedes Ding eigene Karten: Alle teilen sich eine Tafel aus drei Karten und einen Stoff. Ton, Schatten in den Winkeln und Erde vom Boden stecken in den Farben der Ecken. So kosten 116 Dinge weniger als zwei Werkstücke.

```sh
../blender-venv/bin/python werkstatt/blender/dinge.py QUELLE ../dinge
```

`QUELLE` enthält je Poly-Haven-Karte drei Dateien in 1k: `<name>_d.jpg` (Farbe), `<name>_n.jpg` (Normalen, `nor_gl`) und `<name>_r.jpg` (Rauheit). Die Namen stehen in `Quellen.txt`. Zum Entwickeln verkürzt `--nur apfel,karren` den Lauf, ohne Vorschaubilder (`--ohne-bilder`) dauert er eine halbe Minute, mit ihnen knapp vier.

| Datei | Inhalt |
|---|---|
| `dinge/atlas.py` | Tafel mit 27 Feldern (`FELDER`), aus Fotokarten und gerechneten Mustern |
| `dinge/bau.py` | Bausteine: Brett, Rohr, Drehteil, Fläche, Knolle, Halm |
| `dinge/formen.py` | je Ding eine Funktion, am Ende `DINGE` mit Sichtweite und Kollision |
| `dinge/raum.py` | die größeren Dinge, die Höfe und Wege fassen: Zäune, Mauern, Schuppen, Beete, Traufpflaster, Kraut (`RAUM`) |
| `dinge.py` | baut jedes Ding fein und leicht (sparsame Fassung), bäckt die Verdeckung, schreibt `dinge.bin` und `dinge.js` |

Die Vorderseite zeigt in Blender nach −y, was an einer Wand lehnt, lehnt nach +y. `dinge.bin` beginnt mit `DING`, der Länge des Kopfs und dem Kopf als JSON: je Ding zwei Fassungen `[Ort der Ecken, Zahl, Ort des Index, Zahl, Maßstab]`. Eine Ecke hat 16 Bytes, Aufbau in `packe()`. Übernimm alle fünf Dateien immer gemeinsam aus einem Lauf.
