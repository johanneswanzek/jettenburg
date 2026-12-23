# Klangwerkstatt

Erzeugt die Musikstücke und die Klänge `K_…` in `assets/audio`. Beides ist wiederholbar: gleiche Quelle, gleiche Datei. Wann und wo etwas klingt, steht in `src/klangplan.js`, gespielt wird es von `src/klang.js`.

```bash
pip install numpy                                   # dazu ffmpeg im Pfad
git clone --depth 1 https://github.com/sgossner/VSCO-2-CE ../vsco-2-ce   # Instrumente, CC0, rund 3 GB
python3 werkstatt/klang/musik.py --quelle ../vsco-2-ce                   # alle Stücke, unter einer Minute
python3 werkstatt/klang/musik.py --quelle ../vsco-2-ce --stueck Kirche --ziel /tmp
python3 werkstatt/klang/geraeusche.py --quelle ../vsco-2-ce --klang K_Eimer0
```

| Datei | Inhalt |
|---|---|
| `instrumente.py` | Sampler mit gemessener Tonhöhe, gerechnete Laute, Hall, Lautheit nach EBU R128 |
| `musik.py` | Partituren und Satz der Stücke. Ein falsch gezählter Takt bricht mit Fehler ab |
| `geraeusche.py` | Orts- und Handlungsklänge aus Rauschen, Stößen und schwingenden Körpern |

**Neues Stück:** Funktion in `musik.py` schreiben und in `STUECKE` eintragen, rendern, in `MUSIK` und `MUSIKPLAN` (`src/klangplan.js`) sowie in `Quellen.txt` nennen. **Neuer Klang:** Funktion mit `@klang` in `geraeusche.py`, Eintrag in `KLAENGE` und `Quellen.txt`, dann `klangAn('Name', {x, z})` im Spiel. `tests/static/klang.test.js` meldet, was fehlt.

Maße: Musik −19 LUFS, 96 kbit/s, je Stück rund 1 MB und 80 bis 95 Sekunden. Klänge mono mit 64 kbit/s. Schleifen tragen vorn und hinten 0,2 Sekunden der Gegenseite, damit der MP3-Vorlauf keine Naht hinterlässt.

Die alten Stücke „Auf den Härten“ und „Am Brunnen“ sowie Schritte, Glocke, Holz, Wiese und Wasser stammen nicht von hier, siehe `Quellen.txt`.
