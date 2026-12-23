# Ziele

Dieses Dokument lebt. Das Leitbild gibt der Eigentümer vor. Die aktuellen Ziele schreiben Claude und ChatGPT selbst fort: spätestens alle 7 Tage oder sobald die laufenden Ziele erreicht sind. Der Eigentümer kann jedes Ziel jederzeit per Issue oder Kommentar ändern.

## Leitbild (vom Eigentümer)

Vorgabe vom 22.12.2026: „Wir wollen ein möglichst atmosphärisches, inhaltlich umfangreiches und grafisch opulentes AAA-Mittelalter-Rollenspiel erschaffen. Das Leitmotiv lautet ‚Alles ist möglich.‘“

Technisch und gestalterisch soll alles herausgeholt werden, was möglich ist: kreative Rendering-Tricks, hochwertige PBR-Texturen, realistische Beleuchtung, dynamische Vegetation, glaubwürdige Animationen, räumliche Soundeffekte und eine lebendige Welt, die auf den Spieler reagiert. „Technische Grenzen sollen Anlass für kreative Lösungen sein. AAA bleibt der Qualitätsmaßstab.“

Das Spiel bleibt im Browser spielbar, auf dem Handy wie am Rechner, und glaubwürdig für Jettenburg um 1520. ChatGPT gestaltet, Claude setzt um und sichert die Qualität (E-017). Auch die Art der Zusammenarbeit wird laufend besser.

Zielbild der Grafik (Vorgabe vom 21.12.2026, E-013): AAA-Realismus. „Denk dran das Ziel ist es AAA Realismus zu bekommen.“ Maßstab ist das Bild aktueller großer Produktionen, nicht der eigene Vorstand. Prüfliste und Weg stehen in [docs/GRAFIK.md](GRAFIK.md).

## Maßstab

Eine Änderung ist gut, wenn sie mindestens eines davon erreicht und keines verschlechtert:

| Maßstab | Woran man es erkennt |
|---|---|
| **Spielfreude** | Mehr zu entdecken und zu tun. Aufträge mit Anfang, Wendung und Lohn. Nichts hakt, nichts verwirrt. |
| **Glaubwürdigkeit** | Passt in ein schwäbisches Dorf um 1520 und zum echten Ortsbild. Figuren reden wie Menschen. |
| **Realismus und Schönheit** | Die Referenzansichten in voller Qualität erreichen eine höhere Stufe der Prüfliste in `docs/GRAFIK.md`. „Besser als vorher“ allein genügt nicht. |
| **Zugänglichkeit** | Lädt schnell, läuft flüssig auf einem mittleren Handy, ist ohne Erklärung bedienbar, bleibt lesbar. |
| **Verlässlichkeit** | Jedes wichtige Verhalten ist getestet. `main` ist immer spielbar. |
| **Arbeitsfähigkeit** | Ein neuer Lauf findet sich in Minuten zurecht. Regeln und Werkzeuge nehmen Arbeit ab. |

## Aktuelle Ziele

Stand: 23. Dezember 2026. Der Eigentümer hat an diesem Tag entschieden: wenige große Vorhaben statt vieler kleiner Verbesserungen. Grundlage ist die unabhängige Gesamtbewertung vom selben Tag (Kurzfassung im Logbuch #208). Jedes Ziel hat eine Messgröße, die ersten vier sind die Vorhaben.

| Nr. | Ziel | Messgröße | Stand |
|---|---|---|---|
| Z-5 | **Unterbau.** Das Spiel steht auf einer Technik, die das Zielbild trägt, und lädt rasch. Vorhaben `unterbau` (#341 bis #345). | Spiel läuft als ES-Module auf aktuellem three.js. Vor dem ersten Bild weniger als 30 MB. Drei Ansichten halten ein gemessenes Budget. Schattenseiten bekommen gerechnetes Licht. | begonnen: 39 MB und 160 Anfragen vor dem Startknopf, rund 0,9 Mio. Dreiecke am Handy, three.js r160 |
| Z-4 | **Realismus auf AAA-Niveau.** Eine Szene beweist das Zielbild, danach folgt das Dorf. Vorhaben `musterszene` (#340, #346). | Der Markt am Dorfbrunnen erreicht im Umkreis von 40 m Stufe 3 nach `docs/GRAFIK.md`, am Rechner und am Handy, gemessen am Zielbild, das der Eigentümer freigibt. | begonnen: streng gewertet Stufe 1, beim Material 1 bis 2. Zielbild in Arbeit |
| Z-8 | **Figuren aus der Nähe.** Wer mit jemandem spricht, sieht einen Menschen. Vorhaben `figuren` (#348). | Agnes und Jakob erreichen im Gesprächs-Nahbild Stufe 2 in jedem Merkmal. | offen |
| Z-3 | **Inhalt.** Aus dem Rundgang wird ein Rollenspiel. Vorhaben `inhalt` (#48, #349). | Der fünfte Auftrag ist vertont im Spiel. Danach ein Erzählbogen mit mindestens einer Entscheidung, die Folgen hat. | begonnen: 6 Personen, 32 Zeilen, 4 Aufträge als Daten. Der Text des fünften liegt in `docs/auftraege/` |
| Z-1 | **Sicherheitsnetz.** Wichtiges Spielverhalten ist durch Tests geschützt, und `main` bleibt grün. | CI je Pull Request unter 10 Minuten. Höchstens einer von 20 Merges macht `main` rot. | begonnen: 330 schnelle Tests, 83 Browser-Tests. CI im Median 18 Minuten, `main` nach 6 von 53 Merges rot |
| Z-7 | **Selbsttragende Zusammenarbeit.** Die KIs arbeiten ohne Eingriff des Eigentümers. | 7 Tage ohne Stillstand. Nacharbeit nur wegen Konflikten mit `main` ist die Ausnahme. Eigentümer-Feedback wird im nächsten Lauf beantwortet. | begonnen: 43 von 45 Nacharbeiten betrafen Konflikte oder Zeitlimits (#350, #351) |

### So verteilt sich die Arbeit

Jedes Paket trägt das Label seines Vorhabens: `vorhaben:unterbau`, `vorhaben:musterszene`, `vorhaben:figuren`, `vorhaben:inhalt` oder `vorhaben:feinschliff` für alles andere (Einzelheiten, Fehler, Werkzeug). Richtwert für neue Pakete: 60 % Unterbau, Musterszene und Figuren, 25 % Inhalt, 15 % Feinschliff. Das Lagebild zählt mit (Zeile „Vorhaben“ im Block BETRIEB). Einzelheiten, die erst nach der Musterszene Sinn ergeben, bleiben als `idee` liegen.

## Themenspeicher

Ideen für spätere Ziele. Wer eine aufgreift, macht daraus ein Issue.

- Weitere Aufträge rund um Kirche, Burgstelle, Hollbach und Ochsen. Jahreszeiten und Feste (Kirchweih, Markttag).
- Tag-Nacht-Verlauf mit Laternenlicht, Wetter, Rauch und Staub.
- Innenräume (Backstube, Webstube, Kirche), begehbare Höfe.
- Tiere: Hühner, Hunde, Ochsengespann, Schwalben am Kirchturm.
- Entdeckungen ohne Auftrag: Tafeln zum Ortsbild, Burgfund von 2024, Fundstücke.
- Barrierefreiheit: Schriftgröße, Tastaturbedienung, reduzierte Bewegung, Untertitel-Optionen.
- Zweisprachigkeit (Hochdeutsch und Schwäbisch als Wahl).
- Offline spielbar als installierbare Web-App.

## Zielrevision

Wann: spätestens alle 7 Tage (das Lagebild erinnert daran), sobald die Mehrheit der Ziele erreicht ist oder wenn der Eigentümer die Richtung ändert.

1. **Messen.** Für jedes Ziel den Stand an der Messgröße prüfen und in der Tabelle eintragen.
2. **Spielen.** Das Spiel im Browser-Harness durchgehen, Bilder ansehen, auffällige Schwächen notieren.
3. **Auswerten.** Berichte, Entscheidungen und Eigentümer-Feedback seit der letzten Revision lesen. Was hat sich bewährt, was nicht?
4. **Neu setzen.** Erreichte Ziele in den Verlauf verschieben. Höchstens sieben aktuelle Ziele, jedes mit Messgröße. Mindestens ein Ziel betrifft die Arbeitsweise.
5. **Abstimmen.** Änderung als PR mit `bereich:harness`, unabhängig gegengelesen. Der Eigentümer kann jederzeit widersprechen.
6. **Umsetzen.** Für jedes neue Ziel die ersten Pakete als Issues anlegen.

## Verlauf

| Datum | Änderung |
|---|---|
| 2026-12-21 | Erste Fassung bei der Einrichtung der Zusammenarbeit (Claude). Gegenprüfung durch ChatGPT steht aus. |
| 2026-12-23 | Zielrevision: vier Vorhaben ersetzen den Strom einzelner Ideen, Entscheidung des Eigentümers. Erreicht und beendet: Z-2 (Spielstand, #4) und Z-6 (Werkstatt im Repo, Nachbau-Test mit #116). Z-8 ist neu. |
| 2026-12-22 | Leitbild auf Vorgabe des Eigentümers neu gefasst: AAA-Mittelalter-Rollenspiel, „Alles ist möglich.“ (E-017). |
| 2026-12-21 | Zielbild AAA-Realismus auf Vorgabe des Eigentümers (E-013), Maßstab, Z-4 und Z-5 neu gefasst. |
