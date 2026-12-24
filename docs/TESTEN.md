# Testen

Kein Merge ohne grüne Tests. Das CI führt bei jedem PR dieselben Tests aus wie unten.

## Befehle

```bash
npm test             # statische Prüfungen und Unit-Tests, rund 15 Sekunden, keine Installation nötig
npm run test:e2e     # Browser-Tests im kopflosen Chromium, am Stück rund 40 Minuten
npm run test:all     # beides
```

Die Dauer der Browser-Tests ist am 22.12.2026 im CI gemessen (Stand #298: 34 bis 37 Minuten Testzeit), je nach Rechner schwankt sie bis zum Doppelten. Wie im CI lassen sie sich auch lokal aufteilen, etwa wenn ein Aufruf höchstens 10 Minuten dauern darf:

```bash
node tools/e2e-teil.js 1/5   # danach 2/5 bis 5/5
```

Das Skript verteilt ganze Dateien so, dass alle Teile ähnlich lange dauern. Grundlage ist die Tabelle `DAUER` darin. Jeder Teil führt zwei Dateien zugleich aus. `npm run test:e2e` läuft weiter nacheinander, das ist der ruhige Weg zum Nachstellen.

Die schnellen Tests brauchen nur Node 22. Git-Tests laufen mit einer leeren Konfigurationsdatei aus `tests/unit/git-umgebung.js`, das CI führt `npm test` zusätzlich unter Windows aus, mit Node 22 und mit Node 24. Ob `tools/agent.js` dort geordnet abbricht (richtiger Exitcode, eine Meldung, kein Absturz), zeigt der kurze Aufruf:

```bash
node --test --test-name-pattern="Geordneter Abbruch" tests/unit/agent.test.js
```

Die Browser-Tests brauchen Playwright mit Chromium:

- **Claude-Cloud-Sitzungen**: vorinstalliert. Kein `npm install`, kein `playwright install`.
- **Anderswo und im CI**: `npm ci && npx playwright install chromium`.

Das Spiel läuft dabei über SwiftShader, also ohne Grafikkarte. Es rendert langsam (wenige Bilder je Sekunde), aber vollständig.

## Was geprüft wird

| Ebene | Ort | Inhalt |
|---|---|---|
| Struktur | `tests/static/struktur.test.js` | Erlaubte Dateien im Wurzelverzeichnis, Dateitypen je Ordner, Ladereihenfolge, Syntax aller Skripte, Funktionsnamen nur einmal vergeben, Größenbudget, Pflichtdokumente, tote Verweise in der Doku, Paketvorlage, Modelle der Subagenten, WIP-Grenze in der Doku, Status-Issues und Prompts je KI und Rolle |
| Werkstücke | `tests/static/werkstuecke.test.js` | Geometrie aus `data/werkstuecke.js`, drei Karten je Teil, wirkliche Höhe, ein Modellskript je Schlüssel |
| Dorfdinge | `tests/static/dinge.test.js`, `tests/e2e/dinge.test.js` | `dinge.bin` passt zu Maßen und Szenen, Dreiecke und Dateigröße im Budget. Im Spiel: laden nach dem Start, jeder Ort ist belebt (mindestens 40 Dinge in 25 m), Questorte bleiben frei, nichts steht in Haus, Tür oder Weg. Ohne Netz bleiben keine unsichtbaren Hindernisse |
| Stimmen | `tests/static/stimmen.test.js` | Jede Person hat eine eigene Stimme, jede Zeile eine Aufnahme mit ihrem heutigen Text. Lautheit höchstens 2 LU auseinander, Dauer passt |
| Klang | `tests/static/klang.test.js`, `tests/unit/klangplan.test.js` | Jede Tondatei steht im Klangplan und hat eine Herkunft, jeder Klang seine Datei. Ortswahl, Überblendung, Stille und Hysterese der Musik |
| Daten | `tests/static/daten.test.js` | Jede Dialogzeile hat Sprecher, Dauer und Tondatei. Zwiegespräche, Bewohner, Kataster, Lizenzdateien, Herkunft jeder Textur in `Quellen.txt` |
| Nachbau | `tests/unit/nachbau.test.js` | `werkstatt/dorf.py` erzeugt `data/dorf.js` und `data/kataster.js` Byte für Byte neu. Braucht Python ab 3.10, ohne Python lokal übersprungen, im CI Pflicht |
| Spielstand | `tests/unit/spielstand.test.js` | Speicherform: Hin und zurück, beschädigte Einträge, unbekannte Version, Grenzen von Stufe, Ort und Einstellungen, Umzug älterer Formate |
| Lenes Gans | `tests/unit/gans.test.js` | Vier Schlussbilder, drei Bisse ohne Sprung, der klemmende Schnabel, wann die Häuser Hüte tragen |
| Ballspiel | `tests/unit/ballspiel.test.js` | Bahn des Balls gegen feste Werte der alten Formel, Wahl des Kindes samt Gleichstand, Hindernis auf der Strecke, Platz neben der Schussbahn |
| Kollision | `tests/unit/kollision.test.js` | Gebäude gegen eine unabhängige Prüfung, gedrehte Rechtecke, Weltgrenzen, Schritt der Spielfigur (gleiten, ausweichen, nie ins Haus), freier Startpunkt |
| Regeln | `tests/unit/agent-logik.test.js` | Lauf-Sperre, Ansprüche mehrerer Umsetzer und gemeinsame Dateien, Rollen und erlaubte Befehle je Rolle, Signaturen, Erkennen von Eigentümer-Feedback, Auswertung des CI, Merge-Regeln, Rangfolge im Lagebild je Rolle, Standortbestimmung, Betriebsbild, Paket-Standard, Berichte |
| Leitstand | `tests/unit/dashboard.test.js` | Phase je Paket, Zuordnung der Agenten samt Prüfern, Meldung und Wache je Sitzung, Ausfall von GitHub, stört nie |
| Entscheidungen über git | `tests/unit/agent-git.test.js` | Eintrag als Commit auf neuem Zweig gegen ein lokales Repo, Arbeitsbaum und Index bleiben unberührt |
| Werkzeug gegen nachgestelltes GitHub | `tests/unit/agent.test.js` | `tools/agent.js` als Kindprozess: Lauf-Sperre (gleichzeitige Läufe, verwaist, Pause), mehrere Prüfer (je PR einer, Planung nur einmal), mehrere Umsetzer (gleichzeitiger Start, Obergrenze, Nacharbeit, Übernahme), Merge-Regeln in allen Zweigen (auch Änderungen zwischen Prüfung und Merge), Berichte als Kommentare, Entscheidungen mit Wiederholung, `paket neu`, Lagebild, geordneter Abbruch (Exitcode, eine Meldung, danach keine Anfrage mehr), Schutz der Umleitung `JETTENBURG_API` |
| Laden und Bedienung | `tests/e2e/laden.test.js` | Fehlerfreier Start, jede Datei wird geladen und keine liegt ungenutzt herum, Pause, Karte, Auftragsbuch, Fotomodus, Ton, Baumkronen, Wiesenblumen. Was ein Teil des Dorfs in der Szene zeigt, prüft seine Datei in `tests/e2e/laden/` |
| Tageslauf | `tests/unit/tageszeit.test.js`, `tests/e2e/tageslauf.test.js` | Uhr über Mitternacht und Tempowechsel, Mischung der Stimmungen, der Tag läuft von selbst, die Uhr steht in Gespräch und Pause, Zahl der erleuchteten Fenster, fehlendes Himmelsbild |
| Übergänge im Bild | `tests/e2e/tageslauf-bild.test.js`, `tests/e2e/tageslauf-morgen.test.js` | In keinem der vier Übergänge springt die Helligkeit um mehr als 1,5 Prozent, auch nicht bei neuer Umgebungskarte |
| Wetter | `tests/unit/wetter.test.js`, `tests/e2e/wetter.test.js`, `tests/e2e/wetter-voll.test.js` | Anteile über 200 Tage, Wolken vor Regen, Nebel nur morgens, unter Dach fällt kein Regen, Kosten in der sparsamen Fassung, Shader der vollen Fassung nachts im Regen |
| Tuch am Brotstand | `tests/e2e/markttuch.test.js` | Der Saum weht, die Bindungen halten, reduzierte Bewegung und Pause beruhigen ihn |
| Importe | `tests/unit/importe.test.js` | `tools/importe.js` zieht fehlende Importe nach und meldet Tippfehler, Überflüssiges und Zuweisungen an fremde Namen |
| Shader | `tests/e2e/shader.test.js` | Jeder Eingriff in einen Shader von three.js trifft, alle Shader übersetzen, in voller und sparsamer Fassung |
| Komprimierte Karten | `tests/unit/ktx.test.js`, `tests/e2e/ktx.test.js`, `tests/static/kleine-karten.test.js` | Wahl des Formats, Grenze für den Grafikspeicher, Ersatz durch WebP, jede Karte liegt aktuell und mit allen Stufen vor |
| Nachladen | `tests/unit/nachladen.test.js`, `tests/e2e/nachladen.test.js`, `tests/static/kleine-karten.test.js` | Reihenfolge nach Entfernung, neuer Versuch nach Netzausfall, jede Karte hat eine aktuelle kleine Fassung |
| Menge vor dem Start | `tests/e2e/ladebudget.test.js` | Harte Grenze für alle Dateien, die bis zum Startknopf laden, in voller und sparsamer Fassung |
| Erreichbarkeit | `tests/e2e/erreichbar.test.js` | Jedes Ziel und jede Figur ist zu Fuß erreichbar, niemand steht in einem Hindernis |
| Zeigersperre | `tests/e2e/zeigersperre.test.js` | Mit echter Zeigersperre: Ihr Verlust pausiert, „Weitergehen“ sperrt neu, selbst pausieren gibt sie frei |
| Stimmen hinter Wänden | `tests/e2e/stimme.test.js` | Fremdes Zwiegespräch klingt hinter der Kirchenecke leise und dumpf, eigenes Gespräch bleibt klar. Eine fehlende oder kaputte Aufnahme hält kein Gespräch auf |
| Zurufe | `tests/unit/ausrufe.test.js`, `tests/e2e/zurufe.test.js` | Bedingungen der Taten gibt es wirklich, beide Ausgänge der Wasserprobe. Im Spiel: laden erst in der Nähe, einmal schimpfen je 20 Sekunden, höchstens eine Antwort auf das Läuten, Gespräche gehen vor, ohne Aufnahme bleibt der Text |
| Musik und Klang im Spiel | `tests/e2e/musik.test.js` | Rundgang durch alle Orte, Wechsel ohne Loch, höchstens zwei Stücke zugleich, Handlungsklänge |
| Volle und sparsame Fassung | `tests/e2e/fassung.test.js` | Mit acht gemeldeten Kernen baut das Spiel die volle Fassung, mit vier die sparsame. `kerne` und `vorab` wirken zusammen. Was ein Teil des Dorfs je Fassung zeigt, prüft seine Datei in `tests/e2e/fassung/` |
| Nahbild im Gespräch | `tests/e2e/nahbild.test.js`, `tests/e2e/nahbild-ersatz.test.js` | Hintergrundunschärfe: Schnitt, Ausklang, Abbruch, reduzierte Bewegung. Ohne Wirkung im freien Gang, im Ersatz mit 48° und in der sparsamen Fassung |
| Ansprechen im Unterbau | `tests/e2e/ansprechen.test.js` | Finden und Ansprechen einer Person geschehen im selben Aufruf, dazwischen vergeht kein Bild |
| Zeichenlast | `tests/e2e/zeichenlast.test.js` | Budgets aus `tools/referenzansichten.json`; wer eines anhebt, begründet es im Pull Request. `?messung=1` zeigt Bildrate und Zeichenlast im Spiel |
| Bedienung am Handy | `tests/e2e/handy.test.js` | Mit echten Berührungen: betreten, Steuerkreis, Wischen, Ansprechen, Pass zu den Kindern. Im Hoch- und Querformat ragt keine Anzeige aus dem Bild oder überdeckt den Steuerkreis. Kantenglättung, Ton trotz Stummschalter, Schließen-Knopf im Querformat |
| Aufträge | `tests/e2e/auftraege.test.js` | Stimmige Auftragstabellen. Kompletter Durchlauf aller Stufen bis zum Abschluss |
| Hollbach am Abend | `tests/e2e/bach.test.js` | Das Wasser bleibt im Abendlicht kühl, das Moos auf den Steinen zeigt kein Raster aus Zweierpaaren von Bildpunkten |
| Figuren | `tests/e2e/figuren.test.js` | Sohlen berühren im Stand und im Gang den Boden, unter dem Rock sticht kein Körper durch den Stoff, am Startplatz liegen Standflecken unter den Figuren, alle Shader übersetzen |
| Hühner | `tests/e2e/huehner.test.js` | Sieben Hühner bleiben an ihrem Hof, weichen dem Spieler flatternd aus, kommen auch von einer Hauswand frei und halten ihn nicht auf |
| Questreihen | `tests/e2e/reihen.test.js`, `tests/e2e/reihen-wege.test.js`, `tests/e2e/reihen-glocke.test.js`, `tests/e2e/burg-und-besuch.test.js`, `tests/e2e/reihen-herde.test.js`, `tests/e2e/lamm-und-grenzstein.test.js`, `tests/e2e/reihen-gans.test.js` | Aufträge laufen gleichzeitig, Wege und Ausgänge der Reihen, Neuladen, Antworten mit Tasten, abgebrochenes Gespräch, Auftragsbuch |
| Dorfplan | `tests/unit/planziele.test.js`, `tests/e2e/dorfplan.test.js` | Jeder offene Auftrag steht auf Plan und kleiner Karte, Marken überdecken weder sich noch den Spieler, Folgen per Liste und Marke, Zeichen über den Leuten, Sätze zu den Taten, Bildschirmgrößen, fehlender Holzschnitt |
| Feierabend | `tests/e2e/feierabend.test.js`, `tests/e2e/feierabend-reihen.test.js` | Der Abend kommt beim Platznehmen, wartet auf laufende Aufträge der Reihen und bleibt nach dem Neuladen |
| Platz am Wirtstisch | `tests/e2e/wirtstisch.test.js` | Erst nach dem letzten Ausschank, hinsetzen, umsehen, aufstehen, Abbruch, Kartensprung, Neuladen, reduzierte Bewegung |
| Gehen und Handlungen | `tests/unit/gang.test.js`, `tests/unit/handlung.test.js` | Anlauf unabhängig von der Bildrate, Steuerkreis ohne Sprung, Federn kommen zur Ruhe. Jede Handbewegung läuft stetig durch ihre Schlüsselbilder |
| Handlungen im Spiel | `tests/e2e/handlungen.test.js` | Jede Handlung ist nach 100 ms Spielzeit im Bild. Pause und Gespräch leeren die Hand, die Welt stimmt mit dem Stand überein. Vorgemerkter Druck, Anklopfen, Steinwurf |
| Steuerung und Kamera | `tests/e2e/steuerung.test.js` | Laufen baut sich auf, „Bewegung verringern“ und „Ruhig“ nehmen jede Kamerabewegung heraus, Gamepad, neue Einstellungen überstehen das Neuladen |
| Tasche und Ausrüstung | `tests/unit/gegenstaende.test.js`, `tests/e2e/tasche.test.js` | Regeln fürs Tragen und Anlegen, Bild und Netz je Gegenstand, Fundstücke aufheben, Waffe und Laterne in der Hand, Essen, Neuladen, alte Spielstände, Bedienung per Tipp |
| Ballspiel am Dorfbrunnen | `tests/e2e/ballspiel.test.js` | Pass zu beiden Kindern, Doppeldruck, liegen lassen, weggehen, im Weg stehen, Vorrang des Auftragsziels, Kartensprung, kein Sprung und kein Schweben in jedem Bild |
| Speichern und Fortsetzen | `tests/e2e/spielstand.test.js` | Beschädigter Eintrag, Schreiben bei Stufenwechsel und in Abständen, der getragene Laib zwischen Agnes und Konrad, Fortsetzen nach dem Neuladen, zweiter Tab, Neuladen mitten im Gespräch, „Neu beginnen“ vom Titelbild und aus der Pause, voller und gesperrter Speicher |
| Die Maus am Rathaus | `tests/e2e/maus.test.js` | Angebot nur an der richtigen Stelle, Fund im Auftragsbuch und im Speicher, Neuladen, „Neu beginnen“ |
| Lenes Webstuhl | `tests/e2e/webstuhl.test.js` | Nachschlag bis zur Übergabe, Abstand und Pause, Innehalten, Neuladen, „Neu beginnen“ |

## Neue Tests schreiben

- **Reine Logik** kommt als Unit-Test nach `tests/unit/`. Dafür Logik so schneiden, dass sie ohne Renderer und DOM läuft. Vorbild: `tools/agent-logik.js`. Reine Rechenmodule wie `src/spielstand.js` lädt der Test mit `require`. Importiert das Modul andere, führt `fuehreAus()` aus `tools/module.js` es allein aus (Beispiel `tests/unit/rauch.test.js`).
- **Spielverhalten** kommt als Browser-Test nach `tests/e2e/`. Zugriff auf das Spiel nur über die Hilfen in `tests/e2e/harness.js` und über `window.jettenburg`:

```js
const { oeffneSpiel } = require('./harness.js');
const spiel = await oeffneSpiel();          // lädt das Spiel, wartet auf „Dorf betreten“
await spiel.betreten();
await spiel.sprichMit(0);                   // stellt die Figur vor Agnes, spricht sie an, überspringt die Vertonung
await spiel.erledigeStationen();            // alle Stationen der aktuellen Stufe
await spiel.spieleBis(5);                   // Stufe um Stufe bis zur genannten, ohne Angabe bis zum Abschluss
await spiel.neuLaden();                     // wie F5, der Speicher des Browsers bleibt
await spiel.gespeichert();                  // der abgelegte Spielstand als Objekt
const { stage: stufe, aufgabe } = await spiel.zustand();
await spiel.page.evaluate(() => jettenburg.zustand().x);  // nur über window.jettenburg, nie über Spielglobale
await spiel.schliessen();
```

- Scheitert der Start, schließt `oeffneSpiel` selbst den bereits gestarteten Browser und stoppt den Server. Neue Startschritte gehören deshalb in die Funktion `ladeSpiel` oder in den `try`-Block von `oeffneSpiel`.
- Neue Zugriffe auf das Spiel bekommen zuerst eine Funktion in `src/schnittstelle.js` (dünner Durchgriff, einfache Daten) und werden dann im Test über `jettenburg.…` aufgerufen. Der statische Test „Tests sprechen das Spiel nur über window.jettenburg an“ meldet jeden direkten Zugriff auf Spielglobale.
- **Unterschiede zwischen voller und sparsamer Fassung** bekommen je Teil des Dorfs eine eigene Datei in `tests/e2e/fassung/` (Vorbild `rauch.js`: `lies`, `voll`, `sparsam`). `fassung.test.js` führt sie alle in denselben zwei Seitenaufrufen aus und bleibt dabei unverändert. Die Reihenfolge der Dateien darf keine Rolle spielen.
- **Prüfungen an der fertigen Szene** (Zahl, Maße, Material eines Gegenstands) bekommen eine eigene Datei in `tests/e2e/laden/` (Vorbild `bachsteine.js`: `name`, `pruefe`). `laden.test.js` führt sie auf derselben Seite aus. Sie verlassen sich nicht auf eine Reihenfolge und hinterlassen Ort und Zustand, wie sie waren. Was im CI länger als eine Minute dauert, bekommt eine eigene Testdatei.
- **Mit oder ohne Bild:** `oeffneOhneBild` statt `oeffneSpiel` lässt das Spiel vollständig laufen, nur gemalt wird nicht. Das ist rund dreimal so schnell und die Regel für alles, was Zustände prüft: Aufträge, Wege, Spielstand, Klang, Bewegung. JavaScript-Fehler und Shader, die sich nicht übersetzen lassen, fallen auch dort auf. Mit Bild laufen Tests, die Farben, Nachbearbeitung oder Bildschirminhalt auswerten, dazu `auftraege`, `handy`, `figuren`, `fassung` und `laden`, damit der ganze Weg bis zum gemalten Bild geprüft bleibt.
- Tests warten auf Zustände (`page.waitForFunction`), nie auf feste Zeiten. Die Bildrate schwankt je nach Maschine stark.
- **Das Werkzeug `tools/agent.js`** wird nie gegen das echte GitHub getestet. `tests/unit/github-attrappe.js` ist ein nachgestelltes GitHub im Testprozess (Zustand im Speicher, Hilfen für Ausgangszustand und Fehler). `JETTENBURG_API=http://127.0.0.1:<Port>/` schickt die Anfragen des Werkzeugs dorthin und gilt nur für den eigenen Rechner. Ein Endpunkt, den die Attrappe nicht kennt, erscheint in `unbekannt` und lässt den Test scheitern. Neue Aufrufe in `agent.js` brauchen daher auch eine Route in der Attrappe.
- Ein Fehler bekommt zuerst einen Test, der ihn zeigt. Danach die Behebung.
- Ein Test, der ohne die Änderung nicht fehlschlagen würde, prüft nichts.
- Jeder Seitenaufruf kostet rund 15 Sekunden, im CI bis zu 35. Mehrere Prüfungen teilen sich deshalb eine geladene Seite (`before`/`after`). Wer einen Zustand vor dem ersten Laden braucht, gibt `oeffneSpiel({ vorab })` ein Skript mit, statt dafür neu zu laden.
- Ein Bild dauert unter SwiftShader rund eine halbe Sekunde, im CI länger. Tests, denen das Aussehen gleich ist, öffnen ein kleines Fenster (`oeffneSpiel({ breite: 640, hoehe: 360 })`).
- Das Harness schaltet die Zeigersperre ab. Nach `betreten()` und nach jeder Pause ist die Blickrichtung die des Spiels. Bloßes Bewegen der Maus dreht dann nichts, Ziehen mit gedrückter Taste schon. Wer die Sperre braucht, öffnet mit `oeffneSpiel({ zeigersperre: true })`. Dann meldet kopfloses Chromium beim Erteilen gelegentlich eine Mausbewegung, die den Blick dreht.
- Ein Gespräch läuft in Echtzeit weiter, während der Test zum Browser unterwegs ist. Eine Zeile dauert drei bis sechs Sekunden, danach gilt die Stufe als erfüllt. Wer einen Zustand mitten im Gespräch prüfen will, hält es mit `beginneGespraech(i, { anhalten: true })` im selben Aufruf an.

**Berührungen.** Zeigerereignisse aus `dispatchEvent` haben keinen aktiven Zeiger, `setPointerCapture` wirft dann einen Fehler. Tests für das Handy öffnen das Spiel mit `oeffneSpiel({ mobil: true, breite: 390, hoehe: 844 })` und senden echte Berührungen über das Chrome-Protokoll: `cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] })`, die Sitzung `cdp` liefert `page.context().newCDPSession(page)`. Zwischen `touchStart` und `touchMove` muss ein Bild vergehen, sonst fasst Chromium beide zusammen. Zum Antippen genügt `page.tap(selektor)`. Vorbild: `tests/e2e/handy.test.js`.

**Damit es auch im CI grün ist.** Erfahrungen vom 22. und 23.12.2026:

- Die Rechner im CI brauchen bis zum Vierfachen der örtlichen Zeit. `ZEITLIMIT` (1500 s) in `tools/e2e-teil.js` gilt je Testdatei. Neue eigene Zeitlimits in Tests liegen bei mindestens 120 s, weil sich zwei Dateien den Rechner teilen. Umfangreiches kommt in eine eigene Datei, Fälle der vollen Fassung (`kerne: 8`) erst recht.
- Neue Fälle nicht ans Ende von `tests/e2e/laden.test.js` hängen: Dort stoßen parallele PRs zusammen. Besser eine eigene Datei.
- Wer Spielzeit braucht, rechnet sie mit `jettenburg.rechne(s)` vor, statt auf Bilder zu warten.
- Eine Gesprächszeile endet mit ihrem Ton in Echtzeit. Stört das, liefert der Test die Tondatei mit `page.route` leer aus.
- Das CI nutzt ein anderes Chrome (Playwright 1.63, Chrome 153) als die Cloud-Sitzungen (159). Feste Koordinaten von Bewohnern und Tieren und die Gesamtzahl der Hindernisse unterscheiden sich. Solche Zahlen nicht prüfen.

## Selbst hinsehen

Grafik und Spielgefühl lassen sich nicht allein mit Zusicherungen prüfen. `tools/schnappschuss.js` macht Bilder aus dem laufenden Spiel:

```bash
node tools/schnappschuss.js --liste                              # Orte der Karte mit Nummern
node tools/schnappschuss.js --ort 0 --ohne-anzeigen --out /tmp/kirche.png
node tools/schnappschuss.js --person 3                           # Nahaufnahme einer Bewohnerin
node tools/schnappschuss.js --x -36 --z -14 --yaw -0.9 --warte 3 # freie Position
node tools/schnappschuss.js --weg "-37,-17,-0.8,0/-34,-17,-0.8,0" --schritte 9 --out ../weg   # neun Bilder auf gerader Strecke (x,z,yaw,pitch)
node tools/schnappschuss.js --mobil --breite 390 --hoehe 844     # Handy-Hochformat
node tools/schnappschuss.js --ort 7 --qualitaet hoch --ohne-anzeigen --out ../bilder/hoch.png   # Qualität: hoch, auto (Vorgabe), niedrig
node tools/schnappschuss.js --referenz ../referenz               # alle festen Ansichten aus tools/referenzansichten.json in voller Qualität
node tools/schnappschuss.js --referenz ../referenz --nur kirche,person-nah   # nur diese Ansichten
node tools/schnappschuss.js --referenz ../sparsam --nur hollbach --sparsam   # Fassung für schwache Rechner
```

Ohne Grafikkarte regelt das Spiel bei `auto` die Auflösung weit herunter, die Bilder sind dann grob gerastert. Über Kanten, Material und Licht urteilst du nur an Bildern mit `--qualitaet hoch`. Sie zeigen wie der Referenzlauf die volle Fassung, auch auf Rechnern mit vier Kernen. Mit `--sparsam` entsteht die Fassung für schwache Rechner, mit `--mobil` die für Handys. Welche es ist, steht auf stderr. Der Referenzlauf schreibt `ORDNER/<name>.png` je Eintrag, blendet die Anzeigen aus und braucht ohne Grafikkarte rund 30 Sekunden je Ansicht (alle neun in 4 Minuten 41 Sekunden auf vier Kernen, wenn nichts anderes läuft). Die Dauer schwankt je nach Maschine: Vier Ansichten samt Laden brauchten in Cloud-Sitzungen zwischen 3 Minuten 39 Sekunden und 5 Minuten 4 Sekunden. Starte Aufnahmen nacheinander, nicht gleichzeitig, und gib dem Aufruf ein Zeitlimit von 10 Minuten. Die Zählung von `--ort` beginnt bei 0. Der Ordner muss außerhalb des Repos liegen, sonst bricht der Befehl ab. Neue Ansichten kommen in `tools/referenzansichten.json` (`name` und genau eine Ortsangabe: `ort`, `person` oder `x` und `z` mit `yaw` und `pitch`), ein statischer Test prüft die Liste.

Bei sichtbaren Änderungen gehört ein Vorher-Nachher-Paar in den PR. Bilder werden nicht ins Repo eingecheckt, sondern im PR beschrieben oder dort hochgeladen. Einzige Ausnahme ist das Titelbild der README in `docs/bilder/`.

## CI

`.github/workflows/ci.yml` startet bei jedem Pull Request und bei jedem Push auf `main` nebeneinander den Job **Tests** mit den schnellen Prüfungen und fünf Jobs **Browser-Tests (1/5)** bis **(5/5)**. `tools/e2e-teil.js` verteilt ganze Testdateien nach gemessener Dauer. Eine neue Datei gilt als mittel lang, bis ihr Wert in `DAUER` steht. Brauchen die Teile über 20 Minuten, kommt ein Teil dazu: Matrix, Jobname und Aufruf in `ci.yml`, dazu `ciPruefungen` in `tools/agent.config.json`. Ein statischer Test vergleicht beide.

Die schnellen Prüfungen laufen immer. Die Browser-Tests entfallen nur in einem Pull Request, der ausschließlich Markdown ändert. Auf `main` läuft immer nur ein CI-Lauf, und er läuft zu Ende. Kommen inzwischen mehrere Merges dazu, prüft GitHub danach nur den neuesten Stand, die übersprungenen Commits bleiben ohne Prüfung. Der Stand des neuesten geprüften Commits steht für den ganzen Zweig. Wird er rot, kommen alle Commits seit dem letzten grünen Stand in Frage. Einträge in den Entscheidungen (Zweige `…/log-…`) werden erst auf `main` geprüft.

Das Werkzeug mergt nur, wenn der Job **Tests** und alle fünf Browser-Jobs gelaufen und bestanden sind. Ein offener PR, dessen Zweig die aktuelle Aufteilung noch nicht kennt (`CI keine`), mischt `main` ein. Deshalb werden Jobs nur umbenannt, wenn es sein muss: Den PR, der `ciPruefungen` ändert, kann das Werkzeug von `main` nicht mergen, dafür braucht es eine einmalige Freigabe des Eigentümers. Neu starten lässt sich ein Lauf aus den Sitzungen nicht (403). Nach einem Abbruch am Zeitlimit hilft das Einmischen von `main`, sonst ein Commit, der die Ursache behebt. GitHub führt rund 20 Jobs gleichzeitig aus: Viele offene PRs mischen `main` gestaffelt ein. Ein übersprungener oder abgebrochener Job gilt nicht als grün. Wird ein Lauf wiederholt, zählt der spätere. Schlägt ein Browser-Test im CI fehl, lädt der Job ein Bild des Spiels als Artefakt `test-bilder-<Teil>` hoch.
