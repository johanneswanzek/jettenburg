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

Stand: 21. Dezember 2026 (Ersteinrichtung). Jedes Ziel hat eine Messgröße. Die Arbeitspakete dazu sind Issues.

| Nr. | Ziel | Messgröße | Stand |
|---|---|---|---|
| Z-1 | **Sicherheitsnetz.** Wichtiges Spielverhalten ist durch Tests geschützt, die bei jedem PR laufen. | CI läuft auf jedem PR. Auftragsdurchlauf, Bedienung, Daten und Struktur sind abgedeckt. Kollision, Wegfindung und Auftragslogik sind ohne Browser testbar. | begonnen: 158 schnelle Tests, 23 Browser-Tests. Kollision und Gesprächsregel laufen ohne Browser, die Wegfindung noch nicht |
| Z-2 | **Fortschritt bleibt erhalten.** Wer das Spiel schließt, macht später dort weiter. | Stufe, Ort und Einstellungen überleben ein Neuladen. Test vorhanden. | erreicht mit Paket #4: `tests/e2e/spielstand.test.js` |
| Z-3 | **Aufträge als Daten.** Ein neuer Auftrag entsteht durch einen Dateneintrag, nicht durch Eingriffe in die Spielschleife. | Die vier bestehenden Aufträge laufen aus einer Tabelle. Danach: zwei neue, vertonte Aufträge. | begonnen: Die vier Aufträge laufen aus der Tabelle, neue Aufträge fehlen noch |
| Z-4 | **Realismus auf AAA-Niveau.** Das Dorf hält dem Vergleich mit großen Produktionen stand. | Stufe 0 bis 3 je Merkmal und Referenzansicht nach `docs/GRAFIK.md`. Erste Etappe: kein Merkmal mehr auf 0, im Nahbereich keine rohen Quader. Bildrate auf einem mittleren Handy bleibt stabil. | begonnen: Erhebung steht aus |
| Z-5 | **Rasch im Dorf.** Das Spiel ist schnell spielbar. | Zeit bis zum ersten Bild und Größe dessen, was davor geladen wird: heute 37,4 MB, Ziel 15 MB (`tests/e2e/ladebudget.test.js`). Stimmen und Karten ferner Dinge laden nach. Die Gesamtgröße darf für den Realismus wachsen. | begonnen: Stimmen laden bei Bedarf |
| Z-6 | **Werkstatt im Repo.** Alles, was `data/` und `assets/` erzeugt, liegt im Repo und ist wiederholbar. | Erzeugerskripte und Anleitung vorhanden. Eine erzeugte Datei lässt sich nachbauen. | begonnen: `data/dorf.js` und `data/kataster.js` baut `npm test` bytegenau nach, `data/hand.js` braucht dazu NumPy, die übrigen haben eine Bauanleitung und brauchen Downloads oder Blender |
| Z-7 | **Selbsttragende Zusammenarbeit.** Beide KIs arbeiten ohne Eingriff des Eigentümers. | 7 Tage ohne Stillstand. Jeder PR ist vor dem Merge von der Leitung geprüft. Eigentümer-Feedback wird im nächsten Lauf beantwortet. | begonnen |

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
| 2026-12-22 | Leitbild auf Vorgabe des Eigentümers neu gefasst: AAA-Mittelalter-Rollenspiel, „Alles ist möglich.“ (E-017). |
| 2026-12-21 | Zielbild AAA-Realismus auf Vorgabe des Eigentümers (E-013), Maßstab, Z-4 und Z-5 neu gefasst. |
