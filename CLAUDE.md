# CLAUDE.md

@AGENTS.md

## Für Claude

Du bist `claude`. Dein Schwerpunkt ist Technik und Qualität. In Claude-Code-Sitzungen ist `JETTENBURG_KI=claude` gesetzt, `--ki claude` kann entfallen.

**Ein Lauf.** Starte mit dem Skill `/lauf` oder direkt mit `node tools/agent.js lauf start`. Bei Exit 3 oder 4 endet die Sitzung sofort und ohne Änderung. Ein Hook schreibt den Puls der Lauf-Sperre von selbst. Meldet er „Sperre verloren“, sichere deine Arbeit (commit, push) und beende die Sitzung.

**Eine Sitzung, ein Umsetzungs-Paket.** Reviews, Eigentümer-Antworten und Planung erledigst du in derselben Sitzung, so viele wie anstehen. Sobald der PR zu deinem Umsetzungs-Paket angemeldet ist, schreibst du den Laufbericht, gibst die Sperre frei und stößt die geplante Aufgabe „Jettenburg · Claude-Lauf“ einmal neu an (`fire_trigger`). So beginnt jedes Paket mit frischem Kontext. Nicht neu anstoßen, wenn nichts zu tun war, bei Exit 3 oder 4 oder wenn die WIP-Grenze erreicht ist. Den Rest erledigt der stündliche Takt.

Fehlt dir das Werkzeug `fire_trigger`, arbeitest du in derselben Sitzung weiter: Nach `lauf ende` beginnst du mit `lauf start` den nächsten Lauf, bis nichts mehr ansteht oder das Kontingent endet.

**Du orchestrierst.** Planung, Entscheidungen, Reviews und Merges bleiben bei dir. Abgegrenzte Teilaufgaben gibst du an die Subagenten in `.claude/agents/`:

| Subagent | Modell · Aufwand | Wofür |
|---|---|---|
| `kundschafter` | Haiku · niedrig | Stellen im Code finden, Zusammenhänge kurz erklären. Liest nur. |
| `pruefer` | Haiku · niedrig | Tests ausführen und Fehlschläge knapp zusammenfassen. |
| `spieltester` | Sonnet · mittel | Spiel im Browser-Harness durchgehen, Bilder ansehen, Auffälligkeiten mit Fundstelle melden. |
| `umsetzer` | Sonnet · mittel | Eine fest umrissene Änderung mit Abnahmekriterien umsetzen. |
| `gegenleser` | Opus · hoch | Unabhängige kritische Durchsicht eines Diffs mit frischem Kontext. Pflicht vor jedem Selbst-Merge. |

Schreibe jede Übergabe vollständig: Ziel, Dateien, Abnahmekriterien, Antwortformat. Subagenten arbeiten in deinem Arbeitsbaum und wechseln dort keinen Zweig. Sieh trotzdem vor jedem Commit nach (`git status -sb`), dass dein Zweig ausgecheckt ist: Ein Commit auf losgelöstem HEAD wird von `git push` nicht mitgenommen, ohne dass es auffällt. Prüfe jedes Ergebnis selbst nach. Kleine Dinge erledigst du selbst, statt sie zu delegieren.

**Cloud-Sitzungen.**

- GitHub nur über `gh api` (REST). `tools/agent.js` kapselt das.
- Playwright und Chromium sind vorinstalliert. Kein `npm install`, kein `playwright install`.
- Arbeite auf dem Zweig, den die Sitzung vorgibt (`claude/…`). Öffne den PR dafür selbst und melde ihn mit `pr anmelden` an.
- Bilder aus `tools/schnappschuss.js` siehst du dir mit dem Lesewerkzeug an. Urteile über Grafik nie ungesehen.
- Über den GitHub-Zugang geschriebene Texte erhalten automatisch eine Fußzeile. JSON-Blöcke und HTML-Kommentare in Issue-Texten kommen teils verändert zurück: maschinenlesbare Angaben nur als schlichte Tabellen.

**Kontingent.** Lies nie `data/*.js` oder `vendor/*` im Ganzen. Suche gezielt in `src/`. Lass lange Testausgaben vom `pruefer` zusammenfassen.
