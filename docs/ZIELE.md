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

Stand: 23. Dezember 2026. Der Eigentümer hat an diesem Tag entschieden: wenige große Vorhaben statt vieler kleiner Verbesserungen, und AAA gilt für acht Bereiche, nicht nur für die Grafik ([AAA.md](AAA.md)). Grundlage ist die unabhängige Gesamtbewertung vom selben Tag (Kurzfassung im Logbuch #208). Jedes Ziel hat eine Messgröße, die ersten sieben sind die Vorhaben. Den Stand je Bereich führt [STAND.md](STAND.md).

| Nr. | Ziel | Messgröße | Stand |
|---|---|---|---|
| Z-5 | **Unterbau.** Das Spiel steht auf einer Technik, die das Zielbild trägt, und lädt rasch. Vorhaben `unterbau` (#341 bis #345). | Spiel läuft als ES-Module auf aktuellem three.js. Bis zum Startknopf höchstens 38 MB, Ziel 15 MB (`tests/e2e/ladebudget.test.js`), insgesamt höchstens 150 MB. Drei Ansichten halten ein gemessenes Budget. Schattenseiten bekommen gerechnetes Licht. | begonnen: 37,4 MB und rund 160 Anfragen vor dem Startknopf, rund 0,9 Mio. Dreiecke am Handy, three.js r160 |
| Z-4 | **Realismus auf AAA-Niveau.** Eine Szene beweist das Zielbild, danach folgt das Dorf. Vorhaben `musterszene` (#340, #346). | Der Markt am Dorfbrunnen erreicht im Umkreis von 40 m Stufe 3 nach `docs/GRAFIK.md`, am Rechner und am Handy, gemessen am Zielbild, das der Eigentümer freigibt. | begonnen: streng gewertet Stufe 1, beim Material 1 bis 2. Zielbild in Arbeit |
| Z-8 | **Figuren aus der Nähe.** Wer mit jemandem spricht, sieht einen Menschen. Vorhaben `figuren` (#348). | Agnes und Jakob erreichen im Gesprächs-Nahbild Stufe 2 in jedem Merkmal. | offen |
| Z-3 | **Inhalt.** Aus dem Rundgang wird ein Rollenspiel. Vorhaben `inhalt` (#349, Inventar). | Der fünfte Auftrag ist vertont im Spiel. Danach Questreihen mit zusammen mindestens 5 bis 10 neuen Quests, nicht alle linear, mit mehreren Auftraggebern und gleichzeitig machbar. Ein Pull Request je Reihe. Dazu ein Inventar, eventuell mit Ausrüstung und Waffen. | begonnen: 6 Personen, 32 Zeilen, 4 Aufträge als Daten. Der Text des fünften liegt in `docs/auftraege/` |
| Z-9 | **Lebendige Welt.** Das Dorf ist voller Dinge und lebt auch ohne den Spieler. Vorhaben `leben` (#362, Dorfobjekte aus Blender, #347). | Bereich Lebendigkeit und Atmosphäre auf Stufe 2: 20 Bewohner mit Tagesablauf, jeder Hof mit mindestens 10 Gebrauchsdingen vom Apfel bis zum Karren, drei Tageszeiten. | offen: „Das Dorf wirkt wirklich leblos und karg“ (Eigentümer) |
| Z-10 | **Musik und Stimmen.** Vorhaben `klang` (#359, #360). | Bereiche Musik und Vertonung auf Stufe 2: sechs Stücke nach Ort und Zeit, jede Zeile vertont, eigene Stimme je Person. | offen: zwei Stücke, 32 Zeilen |
| Z-11 | **Spielgefühl.** Vorhaben `spielgefuehl` (#361). | Stufe 2: Jede Handlung hat Bewegung, Ton und Reaktion, 30 Bilder je Sekunde am iPhone. | offen |
| Z-1 | **Sicherheitsnetz.** Wichtiges Spielverhalten ist durch Tests geschützt, und `main` bleibt grün. | CI je Pull Request unter 10 Minuten. Höchstens einer von 20 Merges macht `main` rot. | begonnen: 330 schnelle Tests, 83 Browser-Tests. CI im Median 18 Minuten, `main` nach 6 von 53 Merges rot |
| Z-7 | **Selbsttragende Zusammenarbeit.** Die KIs arbeiten ohne Eingriff des Eigentümers. | 7 Tage ohne Stillstand. Nacharbeit nur wegen Konflikten mit `main` ist die Ausnahme. Eigentümer-Feedback wird im nächsten Lauf beantwortet. | begonnen: 43 von 45 Nacharbeiten betrafen Konflikte oder Zeitlimits (#350, #351) |

### So verteilt sich die Arbeit

Jedes Paket trägt das Label seines Vorhabens: `vorhaben:unterbau`, `musterszene`, `figuren`, `inhalt`, `leben`, `klang`, `spielgefuehl` oder `feinschliff` für alles andere (Fehler, Werkzeug). Drei bis fünf große Stränge laufen gleichzeitig. Richtwert: höchstens einer davon ist Feinschliff oder Werkzeug, mindestens einer Grafik oder Figuren, mindestens einer Inhalt. Das Lagebild zählt mit (Zeile „Vorhaben“ im Block BETRIEB). Einzelheiten, die erst nach der Musterszene Sinn ergeben, bleiben als `idee` liegen.

## Fahrplan

Reihenfolge, wo eines auf dem anderen aufbaut. Was nichts voraussetzt, läuft gleichzeitig.

1. **Jetzt:** Messanzeige (#341), Zielbild für den Dorfbrunnen (#340), Questreihen (#349), Inventar, Dorfobjekte, Figuren (#348) mit gerechnetem Licht (#345), Musik und Stimmen (#359, #360), Spielgefühl (#361).
2. **Sobald der Eigentümer das Zielbild freigibt:** Musterszene (#346).
3. **Unterbau, sobald die Messanzeige Zahlen liefert:** ES-Module und aktuelles three.js (#342), Texturen als KTX2 (#343), GLB und Nachladen (#344). #342 berührt fast jede Datei und braucht ein Fenster ohne große offene Pull Requests.
4. **Danach:** Gelände und Umland (#347), Tageslauf und Wetter im ganzen Dorf (#362), Innenräume (#349).

### Wo jede Empfehlung der Gesamtbewertung steht

Vorgabe des Eigentümers vom 23.12.2026: „Wichtig ist mir, dass wir alles, was in dem unabhängigen Bericht drinsteht, auch ernst nehmen und umsetzen.“ Wer einen Punkt erledigt, ändert hier den Stand.

| Empfehlung | Wo | Stand |
|---|---|---|
| Fahrplan mit wenigen Vorhaben statt Ideenstrom | dieses Dokument, #339 | erledigt |
| Zielbild je Referenzansicht, Abnahme durch den Eigentümer | #340 | in Arbeit, Dorfbrunnen zuerst |
| Strenge Bildprüfung durch einen Fremden | Subagent `bildrichter`, [GRAFIK.md](GRAFIK.md) | erledigt |
| Drei bis vier große Stränge auf dem stärksten Modell | [PAKETVORLAGE.md](PAKETVORLAGE.md), [rollen/koordinator.md](rollen/koordinator.md) | erledigt |
| Freigabe überlebt das Einmischen von `main` | `tools/agent-git.js`, #350 | erledigt |
| Weniger Konflikte: Sammeldateien für Tests und Schnittstelle teilen | #350 | offen |
| CI unter 10 Minuten, Merge gegen das aktuelle `main`, sofortiger Revert bei rotem `main` | #351 | offen |
| Messen auf dem iPhone, Budgets je Ansicht | #341 | in Arbeit |
| Werkzeug zwei Wochen einfrieren, außer #350 und #351 | [ZUSAMMENARBEIT.md](ZUSAMMENARBEIT.md), Abschnitt 1 | gilt bis 6.1.2027 |
| Vorab gerechnetes Licht | #345 | offen |
| Ladekette: KTX2, GLB, Nachladen | #343, #344 | offen, harte Grenze vor dem Start seit #369 |
| Musterszene am Dorfbrunnen | #346 | wartet auf das Zielbild |
| Echtes Gelände und Umland | #347 | offen, Höhendaten entscheidet der Eigentümer |
| Figuren im Nahbild | #348 | in Arbeit |
| ES-Module, aktuelles three.js | #342 | offen |
| Erzählbogen, Entscheidungen, Inventar, Innenräume | #349 | in Arbeit |
| Tageslauf der Bewohner | #362 | offen |
| Linter und Typprüfung | mit #342 | offen |
| Testschnittstelle nicht an Spieler ausliefern | mit #342 | offen |
| Leistungsstufen statt des einen Schalters `small` | mit #341 und #342 | offen |
| Test auf echter Hardware | mit #341 | offen |
| Bildvergleich im CI, Werkzeugtests nur bei Änderungen am Werkzeug | mit #351 | offen |
| Alte Zweige und das Archiv `KOMMUNIKATION.md` aufräumen, `ARCHITEKTUR.md` straffen | mit #350 | offen |

Das Größenbudget (150 MB insgesamt, 38 MB bis zum Startknopf) gilt seit #369 vorläufig, der Eigentümer kann es jederzeit ändern. Bei ihm liegen: bezahlte Erzeugung außer ElevenLabs, Lizenz und Serverfreigabe der Höhendaten.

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
4. **Neu setzen.** Erreichte Ziele in den Verlauf verschieben. Höchstens zehn aktuelle Ziele, jedes mit Messgröße. Mindestens ein Ziel betrifft die Arbeitsweise.
5. **Abstimmen.** Änderung als PR mit `bereich:harness`, unabhängig gegengelesen. Der Eigentümer kann jederzeit widersprechen.
6. **Umsetzen.** Für jedes neue Ziel die ersten Pakete als Issues anlegen.

## Verlauf

| Datum | Änderung |
|---|---|
| 2026-12-21 | Erste Fassung bei der Einrichtung der Zusammenarbeit (Claude). Gegenprüfung durch ChatGPT steht aus. |
| 2026-12-23 | Zielrevision: sieben große Vorhaben ersetzen den Strom einzelner Ideen, Entscheidung des Eigentümers. AAA gilt für acht Bereiche (Z-9, Z-10 und Z-11 sind neu). Erreicht und beendet: Z-2 (Spielstand, #4) und Z-6 (Werkstatt im Repo, Nachbau-Test mit #116). Z-8 ist neu. |
| 2026-12-22 | Leitbild auf Vorgabe des Eigentümers neu gefasst: AAA-Mittelalter-Rollenspiel, „Alles ist möglich.“ (E-017). |
| 2026-12-21 | Zielbild AAA-Realismus auf Vorgabe des Eigentümers (E-013), Maßstab, Z-4 und Z-5 neu gefasst. |
