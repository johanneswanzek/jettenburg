# Klangwerkstatt

Erzeugt die Klänge `K_…` in `assets/audio`, wiederholbar aus Code. Wann und wo etwas klingt, steht in `src/klangplan.js`, gespielt wird es von `src/klang.js`.

```bash
pip install numpy                                   # dazu ffmpeg im Pfad
git clone --depth 1 https://github.com/sgossner/VSCO-2-CE ../vsco-2-ce   # Instrumente, CC0, rund 3 GB
python3 werkstatt/klang/geraeusche.py --quelle ../vsco-2-ce              # alle Klänge, unter einer Minute
python3 werkstatt/klang/geraeusche.py --quelle ../vsco-2-ce --klang K_Eimer0 --ziel /tmp
```

| Datei | Inhalt |
|---|---|
| `geraeusche.py` | Orts- und Handlungsklänge aus Rauschen, Stößen und schwingenden Körpern |
| `aufnahmen/` | Freie Aufnahmen von Schaf und Hühnern, Herkunft in `Quellen.txt` |
| `instrumente.py` | Sampler mit gemessener Tonhöhe, gerechnete Laute, Hall, Lautheit nach EBU R128. Auch für Musik gedacht |

**Neuer Klang:** Funktion mit `@klang` in `geraeusche.py`, Eintrag in `KLAENGE` und `Quellen.txt`, dann `klangAn('Name', {x, z})` im Spiel. **Neues Musikstück:** Datei in `assets/audio`, Eintrag in `MUSIK` und `MUSIKPLAN` (`src/klangplan.js`) und in `Quellen.txt`. `tests/static/klang.test.js` meldet, was fehlt.

Klänge sind mono mit 64 kbit/s, Musik liegt um −19 LUFS. Schleifen tragen vorn und hinten 0,2 Sekunden der Gegenseite, damit der MP3-Vorlauf keine Naht hinterlässt.
