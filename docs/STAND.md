# Stand nach dem AAA-Maßstab

Wo steht das Spiel in den acht Bereichen aus [AAA.md](AAA.md)? Wer eine Stufe hebt, ändert im selben Pull Request die Zeile und nennt den Beleg. Die Leitung prüft die Tabelle bei jeder Standortbestimmung.

| Bereich | Stufe | Beleg | Es fehlt zur nächsten Stufe |
|---|---|---|---|
| Grafik | 1 | Gesamtbewertung vom 23.12.2026: streng gewertet meist 1 | Nahblick, gerechnetes Licht, Zielbild (#340, #345, #346) |
| Spielbarkeit | 2 | Das Ziel jedes offenen Auftrags steht zugleich auf Dorfplan, kleiner Karte und über den Leuten, ein Tipp wechselt den verfolgten (`tests/e2e/dorfplan.test.js`). Mehrere Aufträge laufen gleichzeitig (`tests/e2e/reihen.test.js`), kein Weg endet in einer Sackgasse (`tests/static/reihen.test.js`) | Mehrere Lösungswege je Auftrag, drei Entscheidungen mit späten Folgen nach `docs/AAA.md` nachweisen (#349) |
| Spielgefühl | 1 | Zwölf Handlungen mit Bewegung, Ton und Reaktion, die Hand ist binnen 100 ms im Bild, der Ton kommt beim Griff (`tests/e2e/handlungen.test.js`, #378) | Nur noch der Messwert: 30 Bilder je Sekunde am iPhone (#341) |
| Atmosphäre | 1 | Schätzung vom 23.12.2026 | Abstimmung je Schauplatz, dritte Tageszeit (#362) |
| Musik | 2 | Ein eigenes Thema, der „Ruf von den Härten“, in zehn Stücken: Auftakt beim Betreten, dann je Ort eine Fassung, am Abend eine eigene für Feld und Markt, weich überblendet. Acht spielen von selbst, Morgen und Nacht warten auf ihre Lichtstimmung (`tests/e2e/musik.test.js`, `tests/unit/klangplan.test.js`). Die Laute meldet Annahme und Abschluss. 42 Klangarten für Orte und Handlungen | Schichten, die Handlung und Stimmung folgen. Stücke für Entdeckung und das Kircheninnere liegen als Entwurf vor |
| Vertonung | 2 | 418 Aufnahmen, jede Zeile vertont, höchstens 2 LU auseinander, 55 Leute mit eigener Stimme (`tests/static/stimmen.test.js`). Jeder hat mindestens drei Ausrufe, 44 Leute sprechen über die Taten des Spielers (`tests/unit/ausrufe.test.js`, `tests/e2e/zurufe.test.js`, #360) | Die 44 Rufe zu Arbeiten und Ereignissen sind aufgenommen, im Spiel klingen sie erst mit den Tagesabläufen (#362). Prüfen, ob die Betonung in jeder Szene den Regieworten folgt, das geht nur mit dem Ohr |
| Questdichte | 2 | 16 Aufträge, davon 12 in vier Reihen, allein die Reihen haben acht Auftraggeber. Drei laufen zugleich, jeder Weg endet (`tests/static/reihen.test.js`), Entscheidungen hört und sieht man später (`tests/e2e/reihen-gans.test.js`) | 30 Aufträge mit Verzweigungen (#349) |
| Lebendigkeit | 1 | Schätzung vom 23.12.2026. Gezählt: 190 von 206 Höfen zeigen im Abstand bis 3 m vom Haus mindestens 10 Gebrauchsdinge, ohne Zäune, Pflaster und Kraut. 40 Bewohner mit Tagwerk, fünf Tierarten samt Hühnern, acht Ereignisse (#402): Auf dem Rundgang ist in 16 % statt 55 % der Momente niemand zu sehen | Die übrigen 16 Höfe, meist am Rand der Welt (#362) |

„Schätzung“ heißt: noch nicht nach den Punkten in AAA.md nachgemessen. Die nächste Standortbestimmung holt das nach.
