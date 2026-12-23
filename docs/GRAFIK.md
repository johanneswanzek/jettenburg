# Grafik-Standard

Maßstab für alles Sichtbare im Spiel, für beide KIs. Beschluss und Auslegung stehen in [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md), E-013.

## Zielbild

Vorgabe des Eigentümers vom 21.12.2026 (E-013): „Denk dran das Ziel ist es AAA Realismus zu bekommen. Baue alles entsprechend ein und passe die Abläufe an“.

AAA-Realismus heißt das Bild aktueller großer Produktionen. Gemessen wird am Zielbild, nicht am Vorstand.

Jede Referenzansicht bekommt ein Zielbild, das der Eigentümer freigibt (#340). Es zeigt denselben Standpunkt so, wie er am Ende aussehen soll. Bis dahin gilt das Vergleichsfoto des Pakets. Ohne freigegebenes Zielbild oder Foto erreicht kein Merkmal Stufe 3.

Grafik ist einer von acht Bereichen. Die übrigen stehen in [AAA.md](AAA.md).

Es gibt Grenzen: Das Spiel läuft im Browser mit WebGL (three.js r188), als statische Seite, auch auf dem Handy. Wo eine Grenze den Realismus beschränkt, steht das im Paket und im Pull Request.

Regel 11 aus [AGENTS.md](../AGENTS.md) bleibt: Realismus heißt glaubwürdiges Dorf um 1520.

## Prüfliste

Jedes Merkmal bekommt je Ansicht eine Stufe von 0 bis 3.

| Merkmal | Frage |
|---|---|
| **Form** | Stimmen Silhouette und Maße? Keine rohen Quader und Zylinder, Kanten gefast, nichts schnurgerade, was von Hand gemacht ist? |
| **Material** | Vollständiger PBR-Satz (Farbe, Normalen, Verdeckung, Rauheit)? Genug Texel aus der Nähe? Keine sichtbare Kachelung, nichts verzogen? |
| **Spuren und Einbindung** | Abnutzung, Schmutz, Moos und Nässe dort, wo sie hingehören? Steht das Ding im Boden statt darauf zu schweben? |
| **Licht** | Sonne und Himmel plausibel, weiche Schatten, Licht in Ecken und unter Dächern glaubwürdig, nichts ausgebrannt? |
| **Gelände und Vegetation** | Übergänge zwischen Weg, Wiese und Mauer weich? Bäume, Sträucher und Gras mit Tiefe statt flacher Karten? |
| **Figuren** | Proportion, Gesicht, Hände, Stoff, Stand auf dem Boden, Bewegung? |
| **Atmosphäre und Wasser** | Dunst und Tiefe, Rauch und Staub, Wasser mit Spiegelung und Bewegung? |
| **Bildruhe** | Kein Flimmern, keine Treppen an Kanten, kein Aufploppen, keine Durchdringung? |

| Stufe | Bedeutung |
|---|---|
| 0 | Bricht die Illusion auf den ersten Blick. |
| 1 | Erkennbar Spielgrafik. |
| 2 | Glaubwürdig aus üblichem Abstand. |
| 3 | Besteht in der Nahaufnahme neben einem Foto. |

## Regeln für neue Inhalte

- Maße in Metern nach einem benannten Vorbild.
- Im Nahbereich (8 m um Wege und Stationen) entsteht nichts Neues aus rohen Quadern. Kanten sind gefast.
- Jedes neue Modell bringt den vollständigen PBR-Satz mit: Farbe, Normalen, Verdeckung, Rauheit.
- Texeldichte mindestens 400 Pixel je Meter bei allem, an das man herantritt, sonst 200.
- Farbkarten ohne eingebackenes Licht, Werte zwischen sRGB 30 und 240.
- Rauheit ist nie eine einzige Zahl über das ganze Modell.
- Spuren folgen der Nutzung.
- Höchstens 12 000 Dreiecke und Karten bis 2048 Pixel je Werkstück. Abweichungen begründet das Paket.
- Herkunft nach Regel 10 in `Quellen.txt`.

## Der Weg über Blender

1. Feines Modell mit Material und Gebrauchsspuren.
2. Grobes Modell für das Spiel.
3. Karten vom feinen auf das grobe Modell backen.
4. Daten ins Spiel: Geometrie in `data/werkstuecke.js`, Karten in `assets/textures/`.
5. Soll-Bild aus Blender, an dem sich das Bild aus dem Spiel messen lässt.

Die Anleitung steht in `werkstatt/blender/README.md`. Blender läuft nur in der Werkstatt, nicht im Spiel und nicht im CI.

## Bildabnahme

Bilder immer in voller Qualität. Eine einzelne Ansicht oder alle festen Standpunkte aus [`tools/referenzansichten.json`](../tools/referenzansichten.json):

```bash
node tools/schnappschuss.js --qualitaet hoch …          # eine Ansicht, zum Beispiel --ort 0 --out ../kirche.png
node tools/schnappschuss.js --referenz ORDNER           # alle Referenzansichten, Ordner außerhalb des Repos
```

- Ein Grafik-Paket nennt Ansicht, Merkmal und Zielstufe.
- **Wer baut, vergibt keine Stufe.** Eine unabhängige Bewertung fand die eigenen Stufen rund eine zu hoch. Der Subagent `bildrichter` bekommt nur die Bildpfade und das Zielbild und wertet streng. Sein Urteil steht mit Tabelle im Pull Request.
- Wer eine Stufe eines ganzen Meilensteins behauptet (Musterszene, Figuren im Nahbild), legt die Bilder dem Eigentümer vor. Er nimmt ab.
- Der Pull Request nennt die Befehle für Vorher und Nachher und die Stufen vorher und nachher.
- `--qualitaet hoch` und `--referenz` zeigen die volle Fassung des Spiels, wie sie ein gewöhnlicher Rechner zeigt. `--sparsam` zeigt die Fassung für schwache Rechner, `--mobil` die für Handys. Vorher und Nachher entstehen immer in derselben Fassung.
- Für einen Teil der Referenzansichten genügt `--nur`, zum Beispiel `--referenz ORDNER --nur kirche,hollbach`.
- Bilder liegen nie im Repo.

## Budgets

- Bildrate auf einem mittleren Handy und die Zeit bis zum ersten Bild dürfen nicht leiden (Z-5 in [ZIELE.md](ZIELE.md)). Wer sie verschlechtert, nennt die Zahl im Pull Request.
- Bis zum Startknopf lädt das Spiel höchstens 10 MB (`tests/e2e/ladebudget.test.js`, Stand 23.12.2026: 7,9 MB). Diese Grenze ist hart und sinkt nur. Volle Karten, feine Netze und Klänge laden danach, das Nächste zuerst (`src/nachladen.js`). Zu jeder neuen Karte schreibt `node tools/kleine-karten.js` die kleine Fassung für das erste Bild und die komprimierte für die Grafikkarte.
- Alle Karten zusammen belegen höchstens 300 MB Grafikspeicher, in der sparsamen Fassung 200 MB, am Handy 150 MB (`tests/e2e/ktx.test.js`, Stand 23.12.2026: 205, 127 und 94 MB).
- Die Gesamtgröße darf für den Realismus wachsen, bis 150 MB („Auslieferung bleibt im Größenbudget“ in `tests/static/struktur.test.js`). Angehoben wird sie nur mit Begründung.
- Kirche, Dorfbrunnen und Ochsen haben ein Budget für Dreiecke und Zeichenaufrufe (`tools/referenzansichten.json`, geprüft von `tests/e2e/zeichenlast.test.js`). Wer eines anhebt, begründet es im Pull Request. `?messung=1` zeigt die Werte im Spiel. Die Zahl schwankt mit den Passanten um bis zu ein Fünftel, das Budget ist der gemessene Höchstwert plus 10 %.

## Etappen

1. **Messzeug und Strecke.** Referenzansichten, Blender-Werkstatt, erstes Werkstück.
2. **Nahbereich.** Alles, an das man herantritt, wird ein Werkstück.
3. **Flächen.** PBR-Karten für Mauern, Putz, Dächer, Wege und Wiesen, weiche Übergänge.
4. **Vegetation.**
5. **Licht und Atmosphäre.** Umgebungslicht aus dem Himmel, Kontaktschatten, Dunst, Wasser.
6. **Figuren.**

Die Reihenfolge ist ein Vorschlag. Welches Vorhaben zuerst kommt, bestimmt der Fahrplan in [ZIELE.md](ZIELE.md).

## Erster Befund

Befund vom 21.12.2026 an fünf Bildern in voller Qualität. Diese Bilder entstanden in der sparsamen Fassung. Licht, Schatten und die fünf Hauptgebäude tragen schon. Am weitesten vom Zielbild entfernt sind:

- Dinge aus rohen Quadern im Nahbereich (Laufbrunnen, Bänke, Stände)
- Bäume aus flachen Laubkarten
- die einfachen Häuser im Hintergrund mit flachen Wänden
- harte Übergänge zwischen Weg und Wiese
- Putzflächen ohne Schmutz und Sockelschatten
- Wasser als farbige Platte
- die Figuren
