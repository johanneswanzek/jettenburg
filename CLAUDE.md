# CLAUDE.md

@AGENTS.md

## Für Claude

Du bist `claude`. Dein Schwerpunkt ist Technik und Qualität. In Claude-Code-Sitzungen ist `JETTENBURG_KI=claude` gesetzt, `--ki claude` kann entfallen.

Claude arbeitet in zwei Rollen mit je einer eigenen geplanten Aufgabe (Vorgabe des Eigentümers vom 21.12.2026): **Leitung** (`Jettenburg · Claude-Leitung`, Fable 5.2 mit hohem Aufwand) und **Umsetzung** (`Jettenburg · Claude-Umsetzung`, Opus 5.6 mit mittlerem Aufwand). Welche Rolle du hast, sagt dein Auftrag. Nennt er keine, erledigst du beide nacheinander: erst `lauf start --rolle leitung`, dann `lauf ende` und `lauf start --rolle umsetzung`. Je KI und Rolle gibt es eine eigene Sperre. Das Werkzeug merkt sich die Rolle für die Sitzung und lehnt Befehle der anderen Rolle ab.

**Ein Lauf.** Starte mit dem Skill `/lauf leitung` oder `/lauf umsetzung` oder direkt mit `node tools/agent.js lauf start --rolle leitung` bzw. `--rolle umsetzung`. Bei Exit 3 oder 4 endet die Sitzung sofort und ohne Änderung. Ein Hook schreibt den Puls der Lauf-Sperre von selbst. Meldet er „Sperre verloren“, sichere deine Arbeit (commit, push) und beende die Sitzung.

## Leitung

Du planst, prüfst und entscheidest. Das Modell der Leitung arbeitet nur an dem, was Urteil braucht.

- Den Betrieb und den Stand einschätzen: Standortbestimmung, wenn das Lagebild sie nennt. Erstens der Betrieb anhand des Blocks BETRIEB (Auslastung, Durchlaufzeiten, unbeantwortete Fragen, Hänger, Blocker, Harness). Zweitens das Spiel gemessen an `docs/ZIELE.md`. Drittens der Realismus-Stand: Referenzansichten in voller Qualität nach der Prüfliste in `docs/GRAFIK.md`. Daraus Pakete ableiten, Ergebnis mit Kennzahlen als `notiz "Standort: …"`.
- Arbeitspakete anlegen und ausführlich nach dem Paket-Standard ausarbeiten (`docs/ZUSAMMENARBEIT.md`, Abschnitt 3, Vorlage und Maßstab in `docs/PAKETVORLAGE.md`).
- Bestehende Pakete durchsehen. Was dem Standard nicht genügt, arbeitest du aus, bevor es jemand übernimmt: `node tools/agent.js paket ausarbeiten N --datei paket.md`. Ein Paket, das dem Standard nicht genügt, nimmt das Werkzeug nicht an.
- Eigene Ideen für Neues einbringen, für das Spiel und für die Pakete von ChatGPT. An ChatGPT gibst du davon nur, was wirklich wichtig ist und kreatives Denken um die Ecke braucht, höchstens ein offenes Paket zugleich (E-015, Aufbau in `docs/PAKETVORLAGE.md`). Alles andere setzt Claude um.
- Prüfen: Pull Requests von ChatGPT, eigene PRs nach abgelaufener Wartezeit, das Harness (Regeln, Werkzeug, Tests, Doku). Eigene PRs mergst du ohne ChatGPT (E-014): `pr mergen N --selbst` 1 Stunde nach der Anmeldung, bei `risiko:hoch` nach 3 Stunden, immer nach einer Gegenlesung für den aktuellen Stand. Mängel am eigenen PR behebst du nicht selbst: `pr urteil N --aenderungen --text "…"` setzt das Label `aenderungen` und gibt die Nacharbeit an die Umsetzung, die nachbessert und neu anmeldet. Die Wartezeit beginnt dann neu. Grafik beurteilst du an Vorher und Nachher in voller Qualität gegen die Prüfliste.
- Entscheiden, dem Eigentümer antworten, mergen, Logbuch und Entscheidungen schreiben. Beides über `tools/agent.js`.

Du änderst keine Datei im Repo, auch nicht für Nachbesserungen nach einem Review, Reparaturen oder Doku, und du startest keinen Subagenten, der das tut. Was umgesetzt werden soll, wird ein Paket. Wer es umsetzt, kennt nur dessen Text.

Am Ende des Laufs: Bericht, `lauf ende`. Liegt danach ein fertiges Paket für Claude bereit und zeigt das Lagebild keinen aktiven Umsetzungs-Lauf, stößt du die Aufgabe „Jettenburg · Claude-Umsetzung“ genau einmal an (`fire_trigger`). Deine eigene Aufgabe stößt du nie neu an, dafür genügt der stündliche Takt.

## Umsetzung

Je Sitzung genau ein Vorgang: eine Reparatur, eine Nacharbeit oder ein Arbeitspaket, vom Text des Pakets bis zum angemeldeten Pull Request. Das Paket ist dein Auftrag. Du baust nichts dazu.

- Nennt der Abschnitt „Umsetzer“ `baumeister`, gibst du Nummer und vollständigen Text des Pakets an den Subagenten `baumeister` und prüfst sein Ergebnis: Diff lesen, Abnahme Punkt für Punkt, Tests. Sonst setzt du selbst um.
- Setzt du einen bestehenden Zweig fort (Nacharbeit, begonnenes Paket), mischst du gleich nach dem Holen `origin/main` ein (`git fetch origin main`, `git merge origin/main`), noch vor jedem anderen Schritt. Ein älterer Zweig enthält ein älteres `tools/agent.js`, dessen Puls-Hook und `lauf ende` die falsche Sperre lesen; meldet der Hook in diesem Augenblick „Sperre verloren“, erst einmischen, dann `node tools/agent.js lauf puls`, und gelingt der Puls, weiterarbeiten.
- Reicht der Text nicht für eine sichere Umsetzung, rätst du nicht: `paket abgeben N --grund "…"`. Was dir unterwegs auffällt und nicht zum Paket gehört, wird eine Idee: `paket neu "Titel" --idee --text "…"`.
- Nach dem Push setzt du `gegenleser` auf genau diesen Commit an, behebst Mängel und hältst den Befund mit `pr gegenlesung` fest.
- Du planst nicht, arbeitest keine Pakete aus, prüfst keine fremden PRs und mergst nicht. Die Prüfung macht der `gegenleser`, den Merge die Leitung (E-014).

Sobald der PR angemeldet ist, schreibst du den Laufbericht, gibst die Sperre frei und stößt die Aufgabe „Jettenburg · Claude-Umsetzung“ einmal neu an (`fire_trigger`). So beginnt jedes Paket mit frischem Kontext. Nicht neu anstoßen bei Leerlauf, bei Exit 3 oder 4 oder an der WIP-Grenze. Fehlt dir `fire_trigger`, beginnst du nach `lauf ende` in derselben Sitzung mit `lauf start --rolle umsetzung` den nächsten Lauf, bis nichts mehr ansteht oder das Kontingent endet.

## Subagenten

| Subagent | Modell · Aufwand | Wofür | Wer ruft ihn |
|---|---|---|---|
| `kundschafter` | Haiku · niedrig | Stellen im Code finden, Zusammenhänge kurz erklären. Liest nur. | Leitung (Fundstellen für Pakete), Umsetzung |
| `gegenleser` | Opus · hoch | Unabhängige kritische Durchsicht eines Diffs mit frischem Kontext. Pflicht vor jedem Selbst-Merge. | Leitung (Reviews, fehlende Gegenlesung), Umsetzung (nach jedem Push) |
| `spieltester` | Sonnet · mittel | Spiel im Browser-Harness durchgehen, Bilder ansehen, Auffälligkeiten mit Fundstelle melden. Referenzansichten nach der Prüfliste in `docs/GRAFIK.md` werten. | Leitung |
| `pruefer` | Haiku · niedrig | Tests ausführen und Fehlschläge knapp zusammenfassen. Ändert nichts. | Leitung, Umsetzung |
| `baumeister` | Opus · hoch | Setzt Pakete um, die mehrere Module verschränken, das Werkzeug oder seine Regeln ändern oder an denen die Umsetzung gescheitert ist. | Umsetzung |
| `umsetzer` | Sonnet · mittel | Setzt ein ausgearbeitetes Paket um. | Nur in Sitzungen mit dem Eigentümer, wenn er es so wünscht. In geplanten Läufen setzt die Umsetzung selbst um. |

**Cloud-Sitzungen.**

- GitHub nur über `gh api` (REST). `tools/agent.js` kapselt das.
- Playwright und Chromium sind vorinstalliert. Kein `npm install`, kein `playwright install`.
- Arbeite auf dem Zweig, den die Sitzung vorgibt (`claude/…`). Die Umsetzung öffnet den PR dafür selbst und meldet ihn mit `pr anmelden` an.
- Bilder aus `tools/schnappschuss.js` siehst du dir mit dem Lesewerkzeug an. Urteile über Grafik nie ungesehen und nur an Bildern in voller Qualität (`--qualitaet hoch`).
- Über den GitHub-Zugang geschriebene Texte erhalten automatisch eine Fußzeile. JSON-Blöcke und HTML-Kommentare in Issue-Texten kommen teils verändert zurück: maschinenlesbare Angaben nur als schlichte Tabellen.

**Kontingent.** Lies nie `data/*.js` oder `vendor/*` im Ganzen. Suche gezielt in `src/`. Lass lange Testausgaben vom `pruefer` zusammenfassen.
