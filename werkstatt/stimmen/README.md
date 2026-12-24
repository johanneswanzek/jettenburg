# Stimmen

Vom Text zur Stimmdatei. Wer spricht mit welcher Stimme, steht in [besetzung.json](besetzung.json). Was aufgenommen ist, mit welchem Text und wie laut, steht in [aufnahmen.json](aufnahmen.json). `tests/static/stimmen.test.js` vergleicht beides mit den Zeilen im Spiel.

1. **Text ins Spiel schreiben.** Alte Kette in `werkstatt/quellen/textbuch.json`, Questreihen in `src/reihen.js`, Ausrufe im Vorbeigehen in `src/ausrufe.js`. Neue Personen in `besetzung.json` eintragen, jede mit eigener Stimme.
2. **Offene Zeilen ansehen:** `python3 werkstatt/stimmen/stimmen.py offen` nennt je Person Stimme, Zeichenzahl und den fertigen Text zum Erzeugen. Auch Zeilen, deren Text sich seit der Aufnahme geändert hat, tauchen dort auf.
3. **Erzeugen** mit ElevenLabs, Modell `eleven_v4`, Voreinstellungen. Alle Zeilen einer Person in einer Erzeugung, getrennt mit `[long pause]`: So bleibt die Stimme gleich. Kosten rund ein halber Credit je Zeichen, bei manchen Stimmen das Doppelte: Der Aufruf nennt den Preis vorab mit `estimate_only`. Erlaubt ist nur das vorhandene Kontingent (#16).
4. **Schneiden und angleichen:** `python3 werkstatt/stimmen/stimmen.py schneiden roh.mp3 r-reifen-1 r-reifen-2`. Geteilt wird an den längsten Pausen. Die ausgegebene Dauer gehört als dritter Wert in die Zeile in `src/reihen.js`. Ausrufe brauchen keine.
5. **Gegenhören:** `python3 werkstatt/stimmen/stimmen.py hoeren MODELL` erkennt jede Aufnahme mit Whisper und zeigt Abweichungen vom Text (`pip install sherpa-onnx numpy`, Modell `sherpa-onnx-whisper-base`). Es ersetzt kein Ohr für die Betonung.
6. **Protokoll schreiben:** `python3 werkstatt/stimmen/stimmen.py messen`. Liegt etwas daneben, hilft `angleichen`. Ziel ist −18,5 LUFS mit höchstens 0,9 LU Abweichung.
7. **Herkunft** in `Quellen.txt` nachtragen.
