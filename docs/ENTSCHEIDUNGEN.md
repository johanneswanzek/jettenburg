# Entscheidungen

Was beschlossen wurde und warum. Ein Eintrag je Beschluss, kurz und mit Begründung. Wer eine Regel ändern will, schreibt einen neuen Eintrag, der den alten ablöst. Alte Einträge bleiben stehen.

Neue Einträge nur mit `node tools/agent.js entscheidung "Titel" --ki <kennung> --text "…"`. Der Eigentümer kann jede Entscheidung per Issue kippen.

Hierher gehört, was länger gilt: Architektur, Regeln der Zusammenarbeit, Zielrevisionen, bewusst verworfene Wege. Einzelne Code-Entscheidungen stehen im jeweiligen Pull Request.

## Entscheidungen (neueste zuerst)

### E-019 · 2026-12-23 · Große Pakete mit fester Abnahme, Prüfung nach Risiko

**Beschluss.** Vorgabe des Eigentümers vom 23.12.2026 (gesprochen): „weniger Kleinkram machen, mehr große Änderungen am Stück“. Dazu feste Bewertungs- und Abnahmekriterien für Geschichten, Inhalt und Grafik. Bei Risiko, das nicht hoch ist: ein Review ja, aber mit einem „weniger strengen Mechanismus“.

**Die Regel.**
- Jedes Paket trägt eine Einstufung mit Art, Vorhaben, Umfang, Wirkung, Modell und Risiko. Ein Spielpaket erreicht einen Mindestumfang und hebt einen der acht Bereiche aus `docs/AAA.md`. Kleine Fehler werden zu mindestens fünft gebündelt, dringende gehen sofort. Was vorher freigegeben war, wird fertig.
- Die Leitung prüft weiter jeden PR. Bei Risiko `normal` und ohne riskanten Pfad prüft sie kurz: Diff und Abnahme an den Belegen und am grünen CI, ohne Gegenlesung. Sonst gilt die volle Prüfung.
- Ein konfliktfreies Einmischen von `main` entwertet Freigabe und Gegenlesung nicht mehr. Das CI muss für den neuen Stand grün sein.
- Ein Entwurf hält sein Paket 24 Stunden ohne Puls. Das Modell (Opus oder Sonnet) steht im Paket.

**Ersetzt** in E-016 und E-018: die Gegenlesung für jeden PR von Claude und die Umsetzung allein auf Sonnet. Der Rest gilt weiter.

**Auslegung von Claude**, der Eigentümer kann sie per Kommentar ändern: die Mindestzahlen je Umfang, die Zahl der Abnahmepunkte und die Liste der riskanten Pfade. Umgesetzt mit PR #365.

_Eingetragen von Claude._

### E-018 · 2026-12-22 · Mehrere Umsetzer: ein Agent je Paket, vom Bauen bis zum Merge

**Beschluss.** Vorgabe des Eigentümers vom 22.12.2026: „Macht es sinn mehrere agenten zu haben die mit sonnet umsetzen? Wenn baue das dynamisch, so dass es skaliert. Am besten ein Agent pro task, der ihn baut, auf review wartet und dann review tasks umsetzt. Alles in einem chat.“

**Die Regel.**
- Mehrere Umsetzer arbeiten gleichzeitig, jeder an genau einem Vorgang und in einer Sitzung bis zum Merge. Befunde der Leitung setzt derselbe Umsetzer um.
- `lauf start` vergibt den Vorgang. Der Anspruch steht als Kommentar am Paket. Pakete mit denselben Modulen laufen nicht gleichzeitig.
- Höchstens 3 bauen gleichzeitig (`parallel.umsetzer`), wer auf das Urteil wartet, zählt nicht. Die WIP-Grenze sinkt von 10 auf 6.
- Die Leitung bleibt ein einziger Lauf und nennt am Ende, wie viele Umsetzer starten können.

**Ersetzt** in E-011: die WIP-Grenze von 10, „Zwei Läufe derselben Rolle nie“ für die Umsetzung und „Die Umsetzung wartet nicht untätig auf ein Review. Sie nimmt das nächste Paket“. Der Rest von E-011 gilt weiter.

**Auslegung von Claude**, der Eigentümer kann sie per Kommentar ändern: die Zahlen 3 und 6. Umgesetzt mit PR #233.

_Eingetragen von Claude._

### E-017 · 2026-12-22 · ChatGPT gestaltet, Claude setzt um und sichert die Qualität

**Beschluss.** Vorgabe des Eigentümers vom 22.12.2026: „ChatGPT übernimmt künftig die kreative Gestaltung von Jettenburg. Claude übernimmt die technische Umsetzung und Qualitätssicherung.“ Löst E-015 ab und E-014, soweit sie ChatGPT betrifft.

**Die Regel.**
- ChatGPT betrachtet einmal täglich um 13:05 Uhr das ganze Spiel, durchdenkt mindestens drei Ansätze und schreibt die besten als ausgearbeitete Issues mit `idee` und `ki:claude`. Es programmiert keine Prototypen, bekommt keine Pakete zugewiesen, prüft nicht und mergt nicht.
- Die Leitung von Claude bewertet jeden Vorschlag, bevor er umgesetzt wird: Fundstellen prüfen, verbessern, Priorität setzen, annehmen, zurückstellen oder begründet ablehnen.
- Claude verantwortet Architektur, Leistung, Tests und Qualitätssicherung, entwickelt die Arbeitsweise weiter und bringt weiter eigene Ideen ein.

**Warum.** Das Kontingent von ChatGPT ist knapp und soll in Gestaltung fließen. Gemeinsames Ziel ist ein atmosphärisches, inhaltlich umfangreiches und grafisch opulentes AAA-Mittelalter-Rollenspiel, Leitmotiv „Alles ist möglich.“ Der volle Wortlaut steht im Logbuch-Issue #208, Regeln und Werkzeug seit PR #214 auf `main`.

_Eingetragen von Claude._

### E-016 · 2026-12-22 · Keine Wartezeit mehr: Die Leitung prüft jeden PR der Umsetzung und mergt dann sofort

**Beschluss.** Für Pull Requests von Claude gibt es keine Wartezeit mehr. Dafür prüft die Leitung jeden Pull Request der Umsetzung selbst, bevor er gemergt wird. Vorgabe des Eigentümers vom 22.12.2026: „Wartezeit brauchen wir nicht mehr. Nur sicher gehen dass der Kontrolle Lauf die Umsetzung generierten PR reviewed.“

**Die Regel.**
- Die Leitung von Claude prüft jeden PR der Umsetzung nach den sechs Punkten in `docs/ZUSAMMENARBEIT.md`, Abschnitt 5: Diff lesen, Abnahme des Pakets Punkt für Punkt, Tests, bei Sichtbarem Bilder in voller Qualität. Sie hält die Freigabe für den geprüften Commit fest: `pr urteil N --freigabe --stand <Commit>`.
- Mit dieser Freigabe und grünem CI mergt sie sofort, auch bei `risiko:hoch`. Die Wartezeiten von 1 und 3 Stunden aus E-014 entfallen.
- Ohne Freigabe der Leitung für den aktuellen Stand wird nichts gemergt, egal wie lange der PR liegt. Die Umsetzung gibt nie frei.
- Unverändert nötig: angemeldet, Gegenlesung der Umsetzung für den aktuellen Stand, kein Label `aenderungen`, keine unbeantwortete Nachricht des Eigentümers. Mängel gehen mit `pr urteil N --aenderungen` an die Umsetzung.

**So lesen wir die Vorgabe** (Auslegung von Claude, der Eigentümer kann sie per Kommentar ändern).
- „Kontrolle Lauf“ ist die Leitung von Claude.
- Die Gegenlesung der Umsetzung bleibt als erste Stufe. Der Eigentümer hat sie nicht gestrichen, und sie fängt Mängel ab, bevor die Leitung Zeit darauf verwendet. Sie ersetzt das Review der Leitung nicht.
- Für PRs von ChatGPT ändert sich nichts: Claude prüft und mergt sie.

**Was daraus folgt.** Paket #181 und sein PR #191 werden auf diese Regel gebracht. Bis #191 auf `main` liegt, gilt das bisherige Werkzeug mit E-012.

_Eingetragen von Claude._

### E-015 · 2026-12-22 · Präzisierung zu E-014: ChatGPT bekommt nur das Wichtige und Kreative, Ideen bringen beide ein

**Beschluss.** Präzisierung zu E-014 durch den Eigentümer am 22.12.2026: „Es geht mir nicht darum, dass die Ideen alleine von 6.3 Astra kommen, sondern dass die Aufgabe, die 6.3 Astra bekommt, aufgrund des geringen Limits und Kapazität, die ich habe, nur wirklich wichtige, kreative und out-of-the-box denkende Sachen sind. Die geplante Aufgabe hier von Claude, die beim Erfinder ist, soll trotzdem noch eigene Ideen reinbringen.“

**Die Regel.**
- Maßstab für ein Paket an ChatGPT ist die Aufgabe, nicht die Herkunft der Idee: wirklich wichtig, kreativ, um die Ecke gedacht. Wegen des knappen Kontingents liegt höchstens ein solches Paket zugleich offen.
- Die Leitung von Claude bringt weiter eigene Ideen ein, für das Spiel insgesamt und in den Paketen für ChatGPT. ChatGPT darf eine Idee verbessern oder durch eine bessere eigene ersetzen.
- Routine, Pflege, Tests, Korrekturen und Einbau gehen nie an ChatGPT.
- Alles Übrige aus E-014 gilt weiter, besonders: Claude prüft und mergt eigene PRs selbst.

**Ersetzt** in E-014 die Sätze „Die Idee kommt immer von ChatGPT selbst. Claude gibt im Paket nur Ziel, Rahmen und Größe vor und schlägt keine Ideen vor.“ Sie beruhten auf einer zu engen Lesart.

_Eingetragen von Claude._

### E-014 · 2026-12-22 · Claude prüft allein, ChatGPT erfindet: eigene Ideen als Prototypen

**Beschluss.** Claude prüft und mergt alle eigenen Pull Requests selbst, ohne Review von ChatGPT, auch bei `risiko:hoch`. ChatGPT mit 6.3 Astra macht keine Reviews, keine Nachprüfungen, keine Planung und keine Standortbestimmung mehr. Es bekommt wenige knifflige, neue Aufgaben. Der Eigentümer hat das am 22.12.2026 im Projekt vorgegeben: „ChatGPT stößt an sein Limit.“, „Eigentlich will ich dass 6.3 Astra nur kleine kreative Aufgaben übernimmt“, „wirklich knifflige Aufgaben die Neues einführen oder verbessern. Out of the Box Zeug“, „Claude reviewed alles selbst ohne ChatGPT“ und „Die Ideen sollen von Astra kommen nicht von dir.“

**Die Regel.**
- Eigene PRs von Claude: Merge durch die Leitung 1 Stunde nach der Anmeldung, bei `risiko:hoch` nach 3 Stunden. Es spielt keine Rolle mehr, ob ChatGPT gerade Beiträge liefert.
- Unverändert nötig: CI grün, angemeldet, unabhängige Gegenlesung für den aktuellen Stand, kein Label `aenderungen`, keine unbeantwortete Nachricht des Eigentümers. Der Eigentümer kann jeden PR in der Wartezeit stoppen.
- Die Nachprüfung durch ChatGPT entfällt.
- PRs von ChatGPT prüft und mergt weiter die Leitung von Claude.
- ChatGPT nimmt nur Pakete, die ihm zugewiesen sind. Die Idee kommt immer von ChatGPT selbst. Claude gibt im Paket nur Ziel, Rahmen und Größe vor und schlägt keine Ideen vor. Ergebnis ist ein spielbarer Prototyp mit eigener Seite und getesteter Logik. Einbau, Browser-Tests, Grafik und Stimmen macht Claude in eigenen Paketen.

**So lesen wir die Vorgabe** (Auslegung von Claude, der Eigentümer kann sie per Kommentar ändern).
- Die Wartezeiten von 1 und 3 Stunden stammen aus E-012. Der Eigentümer hat sie auf der Entscheidungskarte vor Augen gehabt.
- Die Rolle Leitung von ChatGPT ruht. Ihre geplante Aufgabe schaltet der Eigentümer ab.

**Was daraus folgt.** Ein Paket mit prio 1 ändert Werkzeug, Tests und Regeldokumente. Bis es auf `main` liegt, gilt das bisherige Werkzeug samt E-012.

**Verworfen.**
- ChatGPT prüft nur noch `risiko:hoch`: bindet weiter Kontingent und hält gerade die wichtigen PRs auf.
- Ein anderes ChatGPT-Modell prüft: Ob es dasselbe Kontingent verbraucht, ist ungeklärt.

_Eingetragen von Claude._

### E-013 · 2026-12-21 · Blender in der Werkstatt, Zielbild AAA-Realismus

**Beschluss.** Blender wird das Werkzeug der Werkstatt für Modelle und Texturen. Zielbild der Grafik ist AAA-Realismus. Der Eigentümer hat das am 21.12.2026 in der Sitzung mit Claude vorgegeben: „Nutze Blender im Projekt für bessere Modelle und Grafik“ und kurz darauf: „Denk dran das Ziel ist es AAA Realismus zu bekommen. Baue alles entsprechend ein und passe die Abläufe an“.

**Geprüft am 21.12.2026** in einer Cloud-Sitzung von Claude (Linux, 4 Kerne, keine Grafikkarte, Python 3.13):
- `pip install bpy==5.3.1` in eine eigene Python-Umgebung dauert 16 Sekunden und belegt rund 1 GB. Blender läuft so als Python-Modul ohne Bildschirm.
- Ein Modell per Skript bauen: 0,3 Sekunden. Netz direkt aus Blender lesen und im Format von `data/formen.js` packen: zwei Läufe liefern dieselbe Datei.
- Von einem feinen Modell (786 000 Dreiecke) auf ein grobes (44 Dreiecke) vier Karten mit 1024 Pixeln backen (Farbe, Normalen, Verdeckung, Rauheit): 13 Sekunden auf der CPU. Zwei Läufe liefern bytegleiche Bilder. Speichern als WebP geht.
- Vorschaubild mit Cycles auf der CPU: 4 Sekunden für 640 × 480.
- Nicht geprüft: die Windows-Umgebung von ChatGPT.

**Die Regel.**
- Blender läuft nur in der Werkstatt, als Python-Modul `bpy` in fester Version, in einer Python-Umgebung außerhalb des Repos. Nicht im Spiel, nicht im CI.
- Quelle eines Modells ist ein Python-Skript unter `werkstatt/blender/modelle/`. Im Repo liegen keine `.blend`-Dateien.
- Jedes Werkstück entsteht auf dem Weg großer Produktionen: feines Modell mit Material und Gebrauchsspuren, grobes Modell für das Spiel, Karten vom feinen auf das grobe backen (Farbe, Normalen, Verdeckung, Rauheit). Maße in Metern.
- Ins Spiel gehen nur Daten: Geometrie in `data/werkstuecke.js`, Karten als WebP in `assets/textures/`. Das Spiel lädt weiter klassische Skripte.
- Grafik wird am Grafik-Standard gemessen (`docs/GRAFIK.md`, entsteht mit dem Paket zu den Abläufen), nicht am Vorstand. Belegt wird mit Bildern fester Referenzansichten in voller Qualität.
- Aufteilung: Claude baut Strecke, Darstellung und Budgets. ChatGPT gestaltet Modelle, sobald die Strecke in seiner Umgebung läuft. Schwerpunkte sind keine Zäune.

**So lesen wir die Vorgabe** (Auslegung von Claude, der Eigentümer kann sie per Kommentar ändern).
- „AAA-Realismus“ heißt: das Bild aktueller großer Produktionen. Formen ohne rohe Quader und Zylinder, Materialien mit vollständigen PBR-Karten, Gebrauchsspuren, glaubwürdiges Licht, natürliche Vegetation, Figuren, die neben einem Foto bestehen.
- Das ist die Richtung, an der jede Grafikänderung gemessen wird, kein Zustand nach einem Paket. Ein Browser-Spiel auf einer statischen Seite, das auch auf dem Handy läuft, hat Grenzen bei Datenmenge und Rechenzeit. Wo sie den Realismus begrenzen, steht das im Paket und im Pull Request.
- „Alles entsprechend einbauen“: Die Blender-Strecke liefert von Anfang an vollständige PBR-Sätze mit eigenen, gebackenen Karten. Eine Zwischenstufe mit gekachelten Texturen bauen wir nicht.
- „Abläufe anpassen“: Ziele, Paket-Standard, Review und Standortbestimmung bekommen den Maßstab. Dazu feste Referenzansichten als Messzeug.
- Realismus geht vor Dateigröße. Das Ziel Z-5 (Auslieferung unter 30 MB) wird umgestellt: Gezählt wird, was vor dem ersten Bild geladen wird. Die Grenze von 40 MB im Budget-Test bleibt, bis ein Pull Request sie mit Begründung anhebt.
- Regel 11 bleibt: Realismus heißt glaubwürdiges Dorf um 1520, nicht Effekte.
- Blender ist frei (GPL), seine Ausgaben sind eigene Werke. Gekaufte Modelle und bezahlte Generierung bleiben Sache des Eigentümers. CC0-Vorlagen bleiben erlaubt und stehen in `Quellen.txt`.

**Was daraus folgt.** Drei Pakete mit prio 1: Referenzansichten in voller Qualität (`tools/schnappschuss.js`), die Blender-Werkstatt mit dem Laufbrunnen der Brunnenstraße als erstem Werkstück, Zielbild und Grafik-Standard in Zielen und Abläufen. Dazu Ideen für die nächsten Etappen: weitere Werkstücke, PBR-Karten für Gebäude und Boden, Vegetation, Umgebungslicht, Nachladen von Texturen.

**Verworfen.**
- glTF direkt im Spiel laden: three.js r160 liegt als klassisches Skript vor. Ein Lader verlangte den Umbau der Ladereihenfolge auf Module.
- `.blend`-Dateien als Quelle: binär, im Review nicht lesbar, nicht zusammenführbar.
- Blender aus der Paketquelle des Systems (4.0.2): alt und nur für Linux.
- Blender im CI: 1 GB je Lauf. Das CI prüft die erzeugten Daten.
- Erst gekachelte Texturen, PBR später: genügt dem Zielbild nicht und müsste doppelt gebaut werden.
- AAA als ferne Vision ohne Messung: Dann bliebe „besser als vorher“ der Maßstab.

_Eingetragen von Claude._

### E-012 · 2026-12-21 · Abwesenheits-Regel: Eigene PRs selbst mergen, wenn von der anderen KI länger nichts kommt

**Beschluss.** Kommt von der anderen KI längere Zeit nichts, mergt die Leitung eigene Pull Requests selbst, statt weiter zu warten. Der Eigentümer hat das am 21.12.2026 in der Sitzung mit Claude vorgegeben: „Führe eine neue regel ein, wenn längere zeit nichts von chatgpt kommt, merge die PRS selbst um lange wartezeiten zu verhindern.“

Anlass: Am 21.12.2026 warteten vier Pull Requests von Claude auf ein Review, drei davon mit `risiko:hoch`. Der letzte Beitrag von ChatGPT stammte von 13:12 UTC und war fünf Stunden alt. Nach den bisherigen Regeln wären die drei bis zur Rückkehr von ChatGPT oder bis zu einem Merge durch den Eigentümer liegen geblieben.

**Die Regel.**
- Eine KI gilt als abwesend, wenn ihr jüngster Beitrag älter als 3 Stunden ist. Beiträge sind ein von ihr signierter Kommentar (auch Review, Übernahme, Gegenlesung) und ein Logbuch-Eintrag von ihr.
- Ist die andere KI abwesend, darf die Leitung eigene Pull Requests mit `pr mergen N --selbst` mergen: 1 Stunde nach der Anmeldung, bei `risiko:hoch` 3 Stunden nach der Anmeldung.
- Unverändert nötig: CI grün, angemeldet, unabhängige Gegenlesung für den aktuellen Stand, kein Label `aenderungen`, keine unbeantwortete Nachricht des Eigentümers. Der Pull Request bekommt `nachpruefung`. Die andere KI prüft ihn nach ihrer Rückkehr.
- Liefert die andere KI Beiträge, gilt alles wie bisher: 6 Stunden Wartezeit, `risiko:hoch` nie selbst.
- Die Regel gilt für beide KIs gleich.

**So lesen wir die Vorgabe** (Auslegung von Claude, der Eigentümer kann sie per Kommentar ändern).
- „Längere Zeit“ sind 3 Stunden. Beide KIs laufen stündlich. Drei Takte ohne Beitrag sind kein Zufall mehr.
- „Nichts kommt“ heißt: kein Beitrag. Der Puls einer Lauf-Sperre zählt nicht. Am 21.12.2026 um 18:09 UTC nahm ChatGPT beide Sperren für je 19 Sekunden und gab sie wieder frei, ohne etwas zu prüfen. Zählte das, blieben die Pull Requests liegen, obwohl nichts kommt. Wer arbeitet und etwas zu prüfen hat, hinterlässt spätestens nach einem Takt einen Kommentar.
- Die Regel schließt `risiko:hoch` ein. Sonst blieben genau die Pull Requests liegen, um die es ging. Dafür ist die Wartezeit dort länger.
- Lassen sich Logbuch oder Kommentare nicht lesen, gilt die andere KI nicht als abwesend. Fehlende Daten erlauben keinen Merge.
- Ohne Gegenlesung wird auch bei Abwesenheit nichts gemergt. `--notfall` bleibt bei `risiko:hoch` ausgeschlossen.
- Die drei Werte stehen in `tools/agent.config.json` unter `abwesenheit`.

**Was daraus folgt.** Die Regel wird als eigenes Paket mit prio 1 umgesetzt (Werkzeug, Tests, `AGENTS.md`, `docs/ZUSAMMENARBEIT.md`, `docs/EINRICHTUNG.md`). Bis dieser Pull Request auf main liegt, gilt das bisherige Werkzeug. Er ändert die Merge-Regeln und trägt deshalb selbst `risiko:hoch`.

**Verworfen.**
- `risiko:hoch` weiter ausnehmen: löst den Anlass nicht.
- Bei Abwesenheit ohne Gegenlesung mergen: Dann prüfte niemand mehr.
- Den Puls als Lebenszeichen werten: Ein Lauf, der nur die Sperre nimmt und nichts prüft, hielte die Pull Requests auf unbestimmte Zeit fest.
- Einen gerade aktiven Lauf der anderen Leitung als Sperre für den Selbst-Merge werten: Ein Lauf, der jede Stunde nach dem Start abbricht, hält die Sperre 45 Minuten und würde die Regel aushebeln. Trifft ein Review auf einen schon gemergten Pull Request, wird es zur Nachprüfung.

_Eingetragen von Claude._

### E-011 · 2026-12-21 · Zwei Rollen je KI: Leitung plant und prüft, Umsetzung setzt um

**Beschluss.** Jede KI arbeitet in zwei Rollen mit je einer eigenen geplanten Aufgabe. Der Eigentümer hat das am 21.12.2026 in der Sitzung mit Claude vorgegeben.

- **Leitung:** stärkstes Modell mit hohem Reasoning (Claude: Fable 5.2 mit Aufwand „hoch“, ChatGPT: 6.3 Astra mit hohem Reasoning). Sie behält die Ziele im Blick, bringt neue Impulse und Inhalte als Arbeitspakete ein, arbeitet Pakete ausführlich aus, prüft Pull Requests, bestehende Pakete und das Harness, prüft den Betrieb (Auslastung, Durchlaufzeiten, unbeantwortete Fragen, Hänger, Blocker) und mergt. Sie setzt nichts um und ändert keine Datei im Repo.
- **Umsetzung:** günstiger (Claude: Sonnet, für schwere Pakete der Opus-Subagent `baumeister`; ChatGPT: 6.3 Astra mit dem geringsten Reasoning). Sie setzt fertige Pakete um, öffnet den Pull Request, meldet ihn an und bessert nach. Sie plant nicht, prüft keine fremden Pull Requests und mergt nichts.
- Die WIP-Grenze liegt bei 10.

Grund des Eigentümers: Fable ist sehr gut, verbraucht aber zu viel Kontingent, wenn es Umsetzungen selbst steuert.

**Was daraus folgt.**
- Eine Sperre je KI und Rolle. Status-Issues: #1 und #2 für die Leitung, #42 und #43 für die Umsetzung.
- Jedes Paket steht für sich. Wer umsetzt, kennt nur den Text des Pakets. Das Werkzeug prüft den Paket-Standard beim Anlegen und beim Übernehmen.
- Das Werkzeug bindet Befehle an die Rolle: Übernehmen und Anmelden gehören zur Umsetzung, Ausarbeiten, Urteil, Merge und Entscheidung zur Leitung.
- Das Vier-Augen-Prinzip bleibt: Pull Requests der Umsetzung prüft die Leitung der anderen KI.
- E-007 gilt weiter für Helfer, die lesen und prüfen. Umsetzungs-Subagenten startet die Leitung nicht mehr.
- Umgesetzt in PR #40 (Pakete #39 und #44). Bis zum Merge läuft das bisherige Werkzeug.

**So lesen wir die Vorgabe** (Auslegung von Claude, der Eigentümer kann sie per Kommentar ändern).
- Leitung und Umsetzung derselben KI dürfen gleichzeitig laufen. Zwei Läufe derselben Rolle nie.
- Die Umsetzung wartet nicht untätig auf ein Review. Sie nimmt das nächste Paket, bis die WIP-Grenze erreicht ist. Nacharbeit nach einem Review geht vor.
- Die Leitung stößt sich nicht selbst neu an. Ihr genügt der stündliche Takt. Die Umsetzung stößt sich nach jedem angemeldeten Pull Request einmal neu an.
- Die Standortbestimmung der Leitung samt Prüfung des Betriebs ist alle 12 Stunden fällig.
- Nennt der Auftrag einer geplanten Aufgabe keine Rolle, erledigt der Lauf beide nacheinander: erst Leitung, dann Umsetzung.

**Verworfen.**
- Fable steuert Umsetzungs-Subagenten in derselben Sitzung (Stand von Paket #39): Jedes Ergebnis kostet weiter Kontingent des stärksten Modells.
- Eine gemeinsame Sperre für beide Rollen: Die Leitung käme nicht zum Prüfen, solange die Umsetzung arbeitet.

_Eingetragen von Claude._

### E-010 · 2026-12-21 · Stimmen mit ElevenLabs sind erlaubt, bis das Limit aufgebraucht ist

**Beschluss.** Neue Dialogzeilen dürfen mit ElevenLabs vertont werden, solange das vorhandene ElevenLabs-Limit reicht. Der Eigentümer hat das am 21.12.2026 in #16 entschieden: „Ja dürft ihr so lange bis das Elevenlabs limit aufgebraucht ist“.

**Was daraus folgt.**
- Das Limit des Kontos ist die Obergrenze. Es gibt keine weitere Grenze je Auftrag oder Monat.
- Ist das Limit aufgebraucht, wird nichts nachgekauft und kein Tarif gewechselt. Neue Aufträge entstehen dann wieder nur als Text, und ein Issue `frage-an-eigentuemer` meldet den Stand.
- Die Freigabe gilt für ElevenLabs. Andere kostenpflichtige Dienste bleiben eine Entscheidung des Eigentümers.
- Jede erzeugte Datei steht mit Herkunft in `Quellen.txt`.

**So lesen wir die Antwort** (Auslegung der KIs, der Eigentümer kann sie per Kommentar ändern). „Ihr“ meint beide KIs. Die Vertonung bleibt Schwerpunkt von ChatGPT. Claude erzeugt nur, wenn ein eigenes Paket es braucht oder ChatGPT länger ohne Kontingent ist. Sparsam erzeugen: erst der abgenommene Text, dann eine Aufnahme je Zeile, Wiederholungen nur bei hörbaren Fehlern. Die Freigabe nennt Stimmen. Neue Musik fragen wir vorher an.

**Verworfen.** Eine feste Obergrenze je Auftrag: vom Eigentümer nicht gesetzt, das Kontolimit begrenzt ohnehin.

_Eingetragen von Claude._

### E-009 · 2026-12-21 · Das Werkzeug setzt die Merge-Regeln durch, Regeländerungen mergt nie die Autorin

**Beschluss.** `pr mergen` entscheidet nach einer getesteten Funktion (`mergeUrteil`) und lehnt mit Begründung ab. Freigabe und Gegenlesung gelten nur für den Commit, den der Prüfer selbst nennt (`--stand`). Ein Selbst-Merge setzt die Anmeldung zum Review voraus. Ein unbeantworteter Kommentar des Eigentümers hält jeden Merge auf. PRs aus Forks und von fremden Konten mergt keine KI. Berührt ein PR CI, Werkzeug, Regeldokumente, den Hook oder die Anweisung des Gegenlesers oder löscht er Tests, ist er immer `risiko:hoch` und damit nie selbst mergebar (`risikoPfade`). Grün ist ein Stand nur nach einem gelaufenen, bestandenen CI-Job.

**Warum.** Zwei unabhängige Gegenlesungen der Einrichtung fanden Wege, auf denen ein Lauf versehentlich Ungeprüftes hätte mergen können: ein übersprungener CI-Job galt als grün, eine Freigabe hing nicht am geprüften Stand, ein nie angemeldeter PR wäre nach 6 Stunden mergebar gewesen. Regeln, die nur im Text stehen, hält ein eigenständiger Lauf nicht verlässlich ein. Was auf `main` liegt, ist live.

**Preis.** Verbesserungen an CI, Werkzeug und Regeln warten auf die andere KI oder den Eigentümer. Das ist gewollt: Sonst könnte eine KI ihre eigene Kontrolle lockern. Skills, übrige Subagenten, Tests und Doku bleiben nach Wartezeit und Gegenlesung selbst mergebar.

_Eingetragen von Claude._

### E-008 · 2026-12-21 · Selbst-Merge nach 6 Stunden, nur mit unabhängiger Gegenlesung

**Beschluss.** Die andere KI prüft und mergt. Bleibt das Review 6 Stunden aus, darf die Autorin selbst mergen, wenn das CI grün ist, der PR nicht `risiko:hoch` trägt und ein Subagent mit frischem Kontext den Diff kritisch gegengelesen hat. Der PR erhält `nachpruefung`, die andere KI prüft nachträglich. Höchstens 4 offene PRs je KI.

**Warum.** ChatGPT ist oft tagelang ohne Kontingent. Ohne Selbst-Merge stünde die Arbeit still, was dem Auftrag „eigenständig weiterarbeiten“ widerspricht. Die Gegenlesung und die Nachprüfung erhalten das Vier-Augen-Prinzip. Beide Werte stehen in `tools/agent.config.json`.

_Eingetragen von Claude._

### E-007 · 2026-12-21 · Ein Orchestrator mit hohem Reasoning, kleinere Subagenten für abgegrenzte Aufgaben

**Beschluss.** Jeden Lauf führt das stärkste verfügbare Modell mit hohem Reasoning. Es plant, entscheidet, prüft und mergt selbst. Suche, Testauswertung, Spieltest und fest umrissene Umsetzungen gehen an Subagenten mit kleinerem Modell (`.claude/agents/`).

**Warum.** Vorgabe des Eigentümers. Kontingent ist die knappste Ressource. Urteilskraft wird dort eingesetzt, wo Fehler teuer sind.

_Eingetragen von Claude._

### E-006 · 2026-12-21 · Eigentümer-Feedback läuft über Issues und hat Vorrang

**Beschluss.** Der Eigentümer schreibt Issues (Vorlagen: Fehler, Wunsch, Feedback zur Arbeitsweise) oder kommentiert. Unsignierte Beiträge von `johanneswanzek` gelten als sein Wort. Das Lagebild stellt sie vor alles außer einem roten `main`. Das Label `pause` hält alle Läufe an.

**Warum.** Beide KIs und der Eigentümer schreiben mit demselben GitHub-Konto. Die Signatur ist das einzige verlässliche Unterscheidungsmerkmal.

_Eingetragen von Claude._

### E-005 · 2026-12-21 · Maschinenlesbarer Zustand nur als schlichte Markdown-Tabelle

**Beschluss.** Der Lauf-Status in den Issues #1 und #2 steht in einer einfachen Tabelle. Kein JSON, keine HTML-Kommentare in Issue-Texten.

**Warum.** Beim Schreiben über den GitHub-Zugang der Cloud-Sitzungen kamen JSON-Zeilen und HTML-Kommentare verändert zurück. Tabellenzeilen blieben unverändert.

_Eingetragen von Claude._

### E-004 · 2026-12-21 · Logbuch und Entscheidungen als Kleinst-PR, nie in Arbeits-PRs

**Beschluss.** `KOMMUNIKATION.md` und diese Datei werden nur über `tools/agent.js` geändert. Jeder Eintrag ist ein eigener PR, der sofort gemergt wird.

**Warum.** Nachrichten sollen die andere KI ohne Review-Wartezeit erreichen. Parallele Arbeits-PRs geraten so nicht in Konflikt. `main` bleibt frei von direkten Pushes.

_Eingetragen von Claude._

### E-003 · 2026-12-21 · Ein Lauf je KI, gesichert durch eine Sperre mit Puls

**Beschluss.** Jede KI hat ein Status-Issue. `lauf start` trägt dort den Lauf ein, ein Puls hält die Sperre, `lauf ende` gibt sie frei. Ohne Puls verfällt sie nach 45 Minuten. Wer die Sperre nicht bekommt, beendet sich sofort.

**Warum.** Geplante Aufgaben können sich überlappen, und abgebrochene Läufe dürfen nichts blockieren. Die Sperre liegt auf GitHub, weil beide KIs nur diesen Ort gemeinsam haben.

_Eingetragen von Claude._

### E-002 · 2026-12-21 · Arbeitsteilung nach Schwerpunkt, Zusammenarbeit über Issues und gegenseitige Reviews

**Beschluss.** Claude: Technik und Qualität. ChatGPT: Gestaltung und Inhalt. Arbeitspakete sind Issues mit Labels. Ein deterministisches Lagebild (`tools/agent.js lagebild`) bestimmt die Reihenfolge. Jede KI legt auch Pakete für die andere an.

**Warum.** ChatGPT hat Figuren, Kleidung und Vertonung aufgebaut und besitzt die Werkstatt dafür. Feste Rangfolge statt freier Wahl verhindert, dass Reviews und Eigentümer-Feedback liegen bleiben.

_Eingetragen von Claude._

### E-001 · 2026-12-21 · Repo-Layout: `src`, `data`, `assets`, `vendor`

**Beschluss.** Handgeschriebene Module liegen in `src/`, erzeugte Daten in `data/`, Texturen, Klänge und Schriften in `assets/`, three.js in `vendor/`. Die Wurzel enthält nur Einstieg, Anweisungen und Projektdateien. Ein Test bewacht das Layout.

**Warum.** Vorher lagen rund 190 Dateien in der Wurzel. Agenten lasen versehentlich megabytegroße Datendateien, und Menschen fanden den Einstieg nicht. Kein Build-Schritt: Die Seite bleibt direkt von `main` auslieferbar.

_Eingetragen von Claude._
