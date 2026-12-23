# AAA-Maßstab

Woran jedes Spielpaket gemessen wird. Vorgabe des Eigentümers vom 23.12.2026: „Triple-A-Spiel heißt nicht nur Grafik, es heißt auch, wie ist die Spielbarkeit, das Spielgefühl, Atmosphäre, Musik, Vertonung, Questdichte, Lebendigkeit der Welt.“

## So wird er benutzt

- Jeder Bereich hat die Stufen 0 bis 3. Das Ziel ist überall 3. Der heutige Stand steht in [STAND.md](STAND.md).
- Ein Paket der Art `spiel` nennt in seiner Einstufung mindestens einen Bereich, den es um eine Stufe hebt, zum Beispiel `Musik 1 → 2` ([PAKETVORLAGE.md](PAKETVORLAGE.md)). Die Stufe gilt für das ganze Spiel oder für den Schauplatz, den das Paket nennt. Reicht ein Paket allein nicht für eine Stufe, die gezählt wird, nennt es seinen Anteil: `Questdichte 0 → 1 (3 von 8 Aufträgen)`.
- Eine Stufe gilt erst, wenn **jeder** Punkt dieser Stufe und der Stufen darunter belegt ist. Im Zweifel gilt die niedrigere.
- Der Pull Request belegt die Stufe oder den Anteil und aktualisiert die Zeile in [STAND.md](STAND.md). Die Stufe dort steigt erst, wenn sie im ganzen Spiel gilt. „Besser als vorher“ ist kein Beleg.
- Kein anderer Bereich darf schlechter werden.

## Die acht Bereiche

Stufe 0 heißt überall: Es fehlt oder bricht die Illusion sofort.

| Bereich | Stufe 1 | Stufe 2 | Stufe 3 | Beleg |
|---|---|---|---|---|
| **Grafik** | Erkennbar Spielgrafik. Kein Merkmal der Prüfliste auf 0. | Jedes Merkmal der Prüfliste in [GRAFIK.md](GRAFIK.md) mindestens auf 2, auch im Nahblick. | Jedes Merkmal auf 3, gemessen am freigegebenen Zielbild. | Urteil des Subagenten `bildrichter` |
| **Spielbarkeit** | Jeder Auftrag ist am Rechner und am Handy bis zum Ende spielbar und übersteht das Neuladen. | Mehrere Aufträge laufen gleichzeitig. Das Ziel jedes offenen Auftrags ist immer zu sehen. Keine Reihenfolge führt in eine Sackgasse. | Aufträge haben mehrere Lösungswege. Mindestens drei Entscheidungen ändern spätere Zeilen, Orte oder Belohnungen. | Browser-Test mit verschiedenen Reihenfolgen |
| **Spielgefühl** | Gehen, Umsehen und Ansprechen funktionieren ohne Haken. | Jede Handlung hat Bewegung, Ton und Reaktion der Welt, die erste Rückmeldung kommt binnen 100 ms. 30 Bilder je Sekunde am iPhone. | Übergänge zwischen Gehen, Greifen, Gespräch und Sitzen ohne Schnitt. Getragenes hat Gewicht. 60 Bilder je Sekunde am Rechner. | Tabelle aller Handlungen, Test der Reaktionszeit, Messwert nach #341 |
| **Atmosphäre** | Eine Lichtstimmung trägt das Dorf, Umgebungsklang ist da. | Licht, Dunst und Klang sind an jedem der festen Schauplätze aufeinander abgestimmt. Drei Tageszeiten. | Tageslauf und mindestens drei Wetterlagen verändern Licht, Boden, Klang und Verhalten im ganzen Dorf. | Bilder je Ort und Tageszeit, Browser-Test |
| **Musik** | Ein Stück läuft, die Lautstärke ist einstellbar. | Mindestens 6 Stücke. Ort und Tageszeit wählen das Stück von selbst, Übergänge sind weich. Eigene Klangzeichen für Annahme und Abschluss. | Schichten der Musik folgen Handlung und Stimmung einer Szene. | Browser-Test liest das laufende Stück, Unit-Test der Überblendung |
| **Vertonung** | Alle Zeilen der Hauptpersonen haben Ton. | Jede Zeile im Spiel hat Ton. Jede Person hat eine eigene Stimme. Lautheit höchstens 2 LU auseinander. | Betonung folgt den Regieworten der Szene. Dazu Ausrufe und Reaktionen, mindestens 3 je Person. | `tests/static/daten.test.js`, Messprotokoll |
| **Questdichte** | 8 Aufträge von 5 Auftraggebern. | 15 Aufträge von 8 Auftraggebern. Mindestens 3 lassen sich gleichzeitig offen halten. | 30 Aufträge mit Verzweigungen. Folgen sind im Dorf zu sehen. | Zählung aus den Auftragsdaten im Test |
| **Lebendigkeit** | Bewohner bewegen sich und haben eine Tätigkeit. | 20 Bewohner mit Ort und Tätigkeit je Tageszeit. Jeder Hof zeigt mindestens 10 Gebrauchsdinge. Vier Tierarten. | Bewohner reagieren auf Taten des Spielers, Wetter und einander. Ereignisse wie Markttag oder Kirchgang. | Browser-Test mit vorgerechnetem Tag, Zählung |

## Feste Abnahme je Inhalt

Diese Punkte stehen in jedem Paket, das solchen Inhalt bringt, zusätzlich zu den eigenen.

**Geschichten**

- Die Reihe hat Anfang, Wendung und Lohn. Jeder Auftrag erzählt etwas, das die anderen nicht erzählen, und höchstens ein Drittel sind reine Botenwege.
- Mindestens zwei Auftraggeber. Mindestens zwei Aufträge der Reihe lassen sich gleichzeitig erledigen.
- Mindestens eine Entscheidung mit sichtbarer Folge je Reihe.
- Jede Person spricht unverwechselbar. Zeilen höchstens 88 Zeichen ([auftraege/README.md](auftraege/README.md)), glaubwürdig für 1520, nichts Modernes.
- Der Durchlauf im Browser-Test spielt die Reihe in mindestens zwei Reihenfolgen. Alte Spielstände laden weiter.

**Dinge und Gebäude**

- Modell aus Blender nach [GRAFIK.md](GRAFIK.md): Maße nach Vorbild, vollständiger PBR-Satz, Gebrauchsspuren, Budget eingehalten.
- Jedes Ding steht dort, wo es jemand benutzt, nicht als gleichmäßige Streuung. Wiederholungen unterscheiden sich in Drehung, Abnutzung oder Inhalt.
- Wege, Kollision und Stationen bleiben frei, geprüft mit den vorhandenen Tests.

**Figuren und Bewegung**

- Nahbild im Gespräch und ganze Figur im Gang, beide vom `bildrichter` gewertet. Füße rutschen nicht, nichts durchdringt sich.

**Klang**

- Quelle im Raum, Herkunft in `Quellen.txt`, kein hörbarer Schnitt in Schleifen. Vor dem ersten Bild lädt nichts zusätzlich.
