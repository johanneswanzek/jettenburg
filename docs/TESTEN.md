# Testen

Kein Merge ohne grüne Tests. Das CI führt bei jedem PR dieselben Befehle aus wie unten.

## Befehle

```bash
npm test             # statische Prüfungen und Unit-Tests, rund 15 Sekunden, keine Installation nötig
npm run test:e2e     # Browser-Tests im kopflosen Chromium, rund 90 Sekunden
npm run test:all     # beides
```

Die schnellen Tests brauchen nur Node 22. Die Browser-Tests brauchen Playwright mit Chromium:

- **Claude-Cloud-Sitzungen**: vorinstalliert. Kein `npm install`, kein `playwright install`.
- **Anderswo und im CI**: `npm ci && npx playwright install chromium`.

Das Spiel läuft dabei über SwiftShader, also ohne Grafikkarte. Es rendert langsam (wenige Bilder je Sekunde), aber vollständig.

## Was geprüft wird

| Ebene | Ort | Inhalt |
|---|---|---|
| Struktur | `tests/static/struktur.test.js` | Erlaubte Dateien im Wurzelverzeichnis, Dateitypen je Ordner, Ladereihenfolge, Syntax aller Skripte, Größenbudget, Pflichtdokumente, tote Verweise in der Doku |
| Daten | `tests/static/daten.test.js` | Jede Dialogzeile hat Sprecher, Dauer und Tondatei. Zwiegespräche, Bewohner, Kataster, Lizenzdateien |
| Regeln | `tests/unit/agent-logik.test.js` | Lauf-Sperre, Signaturen, Erkennen von Eigentümer-Feedback, Auswertung des CI, Merge-Regeln, Rangfolge im Lagebild, Logbuch |
| Logbuch über git | `tests/unit/agent-git.test.js` | Eintrag als Commit auf neuem Zweig gegen ein lokales Repo, Arbeitsbaum und Index bleiben unberührt |
| Werkzeug gegen nachgestelltes GitHub | `tests/unit/agent.test.js` | `tools/agent.js` als Kindprozess: Lauf-Sperre (gleichzeitige Läufe, verwaist, Pause), Merge-Regeln in allen Zweigen, Logbuch mit Wiederholung, `paket neu`, Lagebild, Schutz der Umleitung `JETTENBURG_API` |
| Laden und Bedienung | `tests/e2e/laden.test.js` | Fehlerfreier Start, jede Datei wird geladen und keine liegt ungenutzt herum, Pause, Karte, Auftragsbuch, Fotomodus, Ton |
| Aufträge | `tests/e2e/auftraege.test.js` | Stimmige Auftragstabellen. Kompletter Durchlauf aller Stufen bis zum Abschluss |

## Neue Tests schreiben

- **Reine Logik** kommt als Unit-Test nach `tests/unit/`. Dafür Logik so schneiden, dass sie ohne Renderer und DOM läuft. Vorbild: `tools/agent-logik.js`.
- **Spielverhalten** kommt als Browser-Test nach `tests/e2e/`. Zugriff auf das Spiel nur über die Hilfen in `tests/e2e/harness.js`:

```js
const { oeffneSpiel } = require('./harness.js');
const spiel = await oeffneSpiel();          // lädt das Spiel, wartet auf „Dorf betreten“
await spiel.betreten();
await spiel.sprichMit(0);                   // stellt die Figur vor Agnes, spricht sie an, überspringt die Vertonung
await spiel.erledigeStationen();            // alle Stationen der aktuellen Stufe
const { stage, aufgabe } = await spiel.zustand();
await spiel.page.evaluate(() => player.x);  // direkter Zugriff, wenn eine Hilfe fehlt: dann die Hilfe ergänzen
await spiel.schliessen();
```

- Tests warten auf Zustände (`page.waitForFunction`), nie auf feste Zeiten. Die Bildrate schwankt je nach Maschine stark.
- **Das Werkzeug `tools/agent.js`** wird nie gegen das echte GitHub getestet. `tests/unit/github-attrappe.js` ist ein nachgestelltes GitHub im Testprozess (Zustand im Speicher, Hilfen für Ausgangszustand und Fehler). `JETTENBURG_API=http://127.0.0.1:<Port>/` schickt die Anfragen des Werkzeugs dorthin und gilt nur für den eigenen Rechner. Ein Endpunkt, den die Attrappe nicht kennt, erscheint in `unbekannt` und lässt den Test scheitern. Neue Aufrufe in `agent.js` brauchen daher auch eine Route in der Attrappe.
- Ein Fehler bekommt zuerst einen Test, der ihn zeigt. Danach die Behebung.
- Ein Test, der ohne die Änderung nicht fehlschlagen würde, prüft nichts.
- Jeder Seitenaufruf kostet rund 15 Sekunden. Mehrere Prüfungen teilen sich deshalb eine geladene Seite (`before`/`after`).

## Selbst hinsehen

Grafik und Spielgefühl lassen sich nicht allein mit Zusicherungen prüfen. `tools/schnappschuss.js` macht Bilder aus dem laufenden Spiel:

```bash
node tools/schnappschuss.js --liste                              # Orte der Karte mit Nummern
node tools/schnappschuss.js --ort 0 --ohne-anzeigen --out /tmp/kirche.png
node tools/schnappschuss.js --person 3                           # Nahaufnahme einer Bewohnerin
node tools/schnappschuss.js --x -36 --z -14 --yaw -0.9 --warte 3 # freie Position
node tools/schnappschuss.js --mobil --breite 390 --hoehe 844     # Handy-Hochformat
```

Bei sichtbaren Änderungen gehört ein Vorher-Nachher-Paar in den PR. Bilder werden nicht ins Repo eingecheckt, sondern im PR beschrieben oder dort hochgeladen. Einzige Ausnahme ist das Titelbild der README in `docs/bilder/`.

## CI

`.github/workflows/ci.yml` startet bei jedem Pull Request und bei jedem Push auf `main` den Job **Tests**. Die schnellen Prüfungen laufen immer. Die Browser-Tests entfallen nur in einem Pull Request, der ausschließlich Markdown ändert. Auf `main` laufen sie nach jedem Push, auch nach einem Logbuch-Eintrag, und kein Lauf wird dort abgebrochen: Der Stand des neuesten geprüften Commits steht für den ganzen Zweig. Einträge ins Logbuch (Zweige `…/log-…`) werden erst auf `main` geprüft.

Das Werkzeug mergt nur, wenn der Job gelaufen und bestanden ist. Ein übersprungener oder abgebrochener Job gilt nicht als grün. Wird ein Lauf wiederholt, zählt der spätere. Schlägt ein Browser-Test im CI fehl, lädt der Job ein Bild des Spiels als Artefakt hoch.
