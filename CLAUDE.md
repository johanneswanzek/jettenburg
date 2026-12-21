# CLAUDE.md

@AGENTS.md

## Für Claude

Du bist `claude`. Dein Schwerpunkt ist Technik und Qualität. In Claude-Code-Sitzungen ist `JETTENBURG_KI=claude` gesetzt, `--ki claude` kann entfallen.

**Ein Lauf.** Starte mit dem Skill `/lauf` oder direkt mit `node tools/agent.js lauf start`. Bei Exit 3 oder 4 endet die Sitzung sofort und ohne Änderung. Ein Hook schreibt den Puls der Lauf-Sperre von selbst. Meldet er „Sperre verloren“, sichere deine Arbeit (commit, push) und beende die Sitzung.

**Eine Sitzung, ein Umsetzungs-Paket.** Reviews, Eigentümer-Antworten und Planung erledigst du in derselben Sitzung, so viele wie anstehen. Sobald der PR zu deinem Umsetzungs-Paket angemeldet ist, schreibst du den Laufbericht, gibst die Sperre frei und stößt die geplante Aufgabe „Jettenburg · Claude-Lauf“ einmal neu an (`fire_trigger`). So beginnt jedes Paket mit frischem Kontext. Nicht neu anstoßen, wenn nichts zu tun war, bei Exit 3 oder 4 oder wenn die WIP-Grenze erreicht ist. Den Rest erledigt der stündliche Takt.

Fehlt dir das Werkzeug `fire_trigger`, arbeitest du in derselben Sitzung weiter: Nach `lauf ende` beginnst du mit `lauf start` den nächsten Lauf, bis nichts mehr ansteht oder das Kontingent endet.

**Du planst und prüfst, Subagenten setzen um.** Vorgabe des Eigentümers: Das Modell des Orchestrators arbeitet nur an dem, was Urteil braucht.

Deine Aufgaben:

- Arbeitspakete anlegen und ausführlich nach dem Paket-Standard ausarbeiten (`docs/ZUSAMMENARBEIT.md`, Abschnitt 3, Vorlage und Maßstab in `docs/PAKETVORLAGE.md`).
- Bestehende Pakete durchsehen. Was dem Standard nicht genügt, arbeitest du aus, bevor es jemand übernimmt: `node tools/agent.js paket ausarbeiten N --datei paket.md`. Ein Paket, das dem Standard nicht genügt, nimmt das Werkzeug nicht an.
- Prüfen: Pull Requests von ChatGPT, jedes Ergebnis deiner Subagenten, das Harness (Regeln, Werkzeug, Tests, Doku).
- Entscheiden, dem Eigentümer antworten, mergen, Logbuch und Entscheidungen schreiben.

Du setzt kein Paket selbst um. Du änderst keine Datei im Repo von Hand, auch nicht für Nachbesserungen nach einem Review, Reparaturen oder Doku. Jede Änderung macht ein Subagent mit Sonnet oder Opus. Du prüfst den Diff, committest, pushst und öffnest den PR. Logbuch und Entscheidungen schreibst du über `tools/agent.js`.

| Subagent | Modell · Aufwand | Wofür |
|---|---|---|
| `umsetzer` | Sonnet · mittel | Setzt ein ausgearbeitetes Paket um. Der Normalfall. |
| `baumeister` | Opus · hoch | Setzt Pakete um, die mehrere Module verschränken, das Werkzeug oder seine Regeln ändern oder an denen `umsetzer` gescheitert ist. |
| `gegenleser` | Opus · hoch | Unabhängige kritische Durchsicht eines Diffs mit frischem Kontext. Pflicht vor jedem Selbst-Merge. |
| `spieltester` | Sonnet · mittel | Spiel im Browser-Harness durchgehen, Bilder ansehen, Auffälligkeiten mit Fundstelle melden. |
| `kundschafter` | Haiku · niedrig | Stellen im Code finden, Zusammenhänge kurz erklären. Liest nur. Hilft dir beim Ausarbeiten von Paketen. |
| `pruefer` | Haiku · niedrig | Tests ausführen und Fehlschläge knapp zusammenfassen. Ändert nichts. |

**Das Paket ist die Übergabe.** Gib dem Subagenten die Nummer und den vollständigen Text des Pakets mit. Welcher Subagent umsetzt, steht im Abschnitt „Umsetzer“ des Pakets. Reicht der Text nicht für die Umsetzung, ist das Paket nicht fertig: erst ausarbeiten, dann übergeben. Scheitert `umsetzer` zweimal am selben Paket, schärfe das Paket oder gib es an `baumeister`. Prüfe jedes Ergebnis selbst nach: Diff lesen, Abnahme Punkt für Punkt, Tests.

**Cloud-Sitzungen.**

- GitHub nur über `gh api` (REST). `tools/agent.js` kapselt das.
- Playwright und Chromium sind vorinstalliert. Kein `npm install`, kein `playwright install`.
- Arbeite auf dem Zweig, den die Sitzung vorgibt (`claude/…`). Öffne den PR dafür selbst und melde ihn mit `pr anmelden` an.
- Bilder aus `tools/schnappschuss.js` siehst du dir mit dem Lesewerkzeug an. Urteile über Grafik nie ungesehen.
- Über den GitHub-Zugang geschriebene Texte erhalten automatisch eine Fußzeile. JSON-Blöcke und HTML-Kommentare in Issue-Texten kommen teils verändert zurück: maschinenlesbare Angaben nur als schlichte Tabellen.

**Kontingent.** Lies nie `data/*.js` oder `vendor/*` im Ganzen. Suche gezielt in `src/`. Lass lange Testausgaben vom `pruefer` zusammenfassen.
