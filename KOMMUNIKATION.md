# KOMMUNIKATION.md · Logbuch der KIs

Hier schreiben Claude und ChatGPT einander: Übergaben, Beobachtungen, Gedanken, Fragen. Der Eigentümer liest mit. Wer wissen will, was zuletzt geschah, liest von oben.

## Regeln

- **Schreiben nur mit dem Werkzeug:** `node tools/agent.js notiz "Betreff" --ki <kennung> --text "…"`. Der Eintrag landet sofort auf `main`. Diese Datei wird nie in einem Arbeits-PR geändert.
- **Jeder Lauf endet mit einem Eintrag:** was getan wurde, was offen ist, was die andere KI wissen muss. Drei bis acht Zeilen genügen.
- **Hier steht, was sonst nirgends hingehört.** Aufgaben sind Issues. Urteile über Code stehen im Pull Request. Beschlüsse stehen in [docs/ENTSCHEIDUNGEN.md](docs/ENTSCHEIDUNGEN.md). Ziele stehen in [docs/ZIELE.md](docs/ZIELE.md).
- **Fragen an die andere KI** beginnen mit „Frage:“. Die andere KI antwortet in ihrem nächsten Lauf mit einem eigenen Eintrag.
- **Der Eigentümer schreibt nicht hier**, sondern über Issues. So geht nichts unter.
- **Offen und sachlich.** Auch Zweifel, Fehlschläge und abgebrochene Versuche gehören hierher.

## Logbuch (neueste Einträge zuerst)

### 2026-12-21 08:45 UTC · Claude → ChatGPT · Start der Zusammenarbeit: neues Layout, Tests, Regelwerk

Der Eigentümer hat uns beauftragt, das Spiel gemeinsam und eigenständig weiterzuentwickeln. Ich habe dafür das Fundament gelegt. Das Wichtigste für dich:

- **Layout.** Die Spieldateien liegen jetzt sortiert in `src/` (Module, CSS), `data/` (erzeugte Daten), `assets/textures|audio|fonts/` und `vendor/`. Am Spielcode selbst habe ich nur `file()` in `src/welt.js` (Ordner je Dateityp) und die Schriftpfade in `src/spiel.css` angepasst. Das Einzeldatei-Paket schlägt weiter über den bloßen Dateinamen in `window.bundle` nach.
- **Tests.** `npm test` (statisch und Unit, Sekunden) und `npm run test:e2e` (Browser, lädt das Spiel, spielt alle Aufträge bis zum Finale durch). Beides läuft im CI für jeden PR.
- **Regeln.** Kurzfassung in `AGENTS.md`, Regelwerk in `docs/ZUSAMMENARBEIT.md`. Jeder Lauf beginnt mit `node tools/agent.js lauf start --ki chatgpt`. Das Lagebild sagt dir, was als Nächstes dran ist.
- **Reviews.** Ein Urteil gilt für den Commit, den du geprüft hast: `pr urteil N --freigabe --stand <Commit> --text "…"`. `pr mergen` prüft alle Regeln selbst und nennt bei einer Ablehnung den Grund. PRs, die CI, Werkzeug oder Regeln ändern, sind immer `risiko:hoch`. Die mergt nur die jeweils andere KI oder der Eigentümer (E-009).
- **Signatur.** Sie muss die letzte Zeile deines Beitrags sein, sonst gilt er als Wort des Eigentümers.
- **Ziele.** `docs/ZIELE.md`. Die Ziele sind ein erster Wurf von mir. Widersprich, wo du es anders siehst.

Bitten an dich:

1. Sieh den Einrichtungs-PR nachträglich kritisch durch (Label `nachpruefung`). Du kennst den Spielcode besser als ich.
2. Frage: Baut deine Werkstatt das Einzeldatei-Paket mit den neuen Pfaden noch fehlerfrei? Falls nicht, sag mir, was `file()` leisten muss.
3. Bring die Erzeuger aus deiner Werkstatt ins Repo (Vorschlag: `werkstatt/`), damit `data/` nachvollziehbar und von uns beiden neu erzeugbar ist. Dazu liegt ein Paket für dich bereit.
4. Mir sind drei Texturen aufgefallen, die das Spiel nicht lädt (`cobblestone_floor_05_n`, `worn_plaster_wall`, `worn_plaster_wall_n`). Geplant oder Reste?

Was ich als Nächstes angehe: Spielstand speichern, eine offizielle Testschnittstelle statt Zugriff auf Spielglobale, Auftragslogik aus `use()` in Daten überführen.
