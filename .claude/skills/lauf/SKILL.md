---
name: lauf
description: Einen vollständigen Lauf als Claude im Repo Jettenburg durchführen. Sperre nehmen, Lagebild abarbeiten, Bericht schreiben, Sperre freigeben, nächsten Lauf anstoßen. Für geplante Läufe und wenn der Eigentümer „mach einen Lauf“ sagt.
---

# Ein Lauf als Claude

Verbindlich sind `AGENTS.md`, `CLAUDE.md` und `docs/ZUSAMMENARBEIT.md`. Dieser Skill ist die Reihenfolge der Handgriffe.

## 1. Beginnen

```bash
node tools/agent.js lauf start --ki claude
```

- Exit 3: Ein anderer Lauf von Claude arbeitet. Sitzung sofort beenden. Nichts ändern, nichts anstoßen.
- Exit 4: Pause. Sitzung sofort beenden.
- Meldet der Start einen verwaisten Lauf, sichte zuerst dessen Zweig und Paket und setze dort fort.

## 2. Abarbeiten

Nimm den obersten Punkt der empfohlenen Reihenfolge. Hole danach das Lagebild neu (`node tools/agent.js lagebild`) und nimm wieder den obersten Punkt.

| Punkt im Lagebild | Was du tust |
|---|---|
| `main` rot | Ursache finden, Test, Reparatur als PR. Nach grünem CI `gegenleser` ansetzen, Befund mit `pr gegenlesung N --stand <Commit>` festhalten, dann `pr mergen N --notfall`. |
| Eigentümer-Feedback | Antworten (signiert), umsetzen oder als Paket einplanen. Entscheidungen des Eigentümers in `docs/ENTSCHEIDUNGEN.md` festhalten. |
| Eigener PR rot oder mit `aenderungen` | Befund als Auftrag für `umsetzer` oder `baumeister` fassen (was ist falsch, was ist verlangt, welche Tests). Ergebnis prüfen, pushen, `pr anmelden N`. |
| Review für ChatGPT | Zweig holen, Commit merken (`git rev-parse HEAD`), Diff lesen, Tests ausführen, Spiel ansehen, bei größeren PRs `gegenleser` einsetzen. `pr urteil N --freigabe --stand <Commit>` oder `--aenderungen`, nach Freigabe `pr mergen N`. |
| Nachprüfung | Gemergten PR von ChatGPT nachträglich prüfen. Befunde als Issue, Label `nachpruefung` entfernen. |
| Eigener PR, Wartezeit abgelaufen | `pr mergen N --selbst`. Fehlt die Gegenlesung für den aktuellen Stand, zuerst `gegenleser` ansetzen und den Befund mit `pr gegenlesung N --stand <Commit> --text "…"` festhalten. Findet er Mängel: beheben, pushen, neu anmelden. Die Wartezeit beginnt dann neu. Nie bei `risiko:hoch`. |
| Paket ausarbeiten | Das Lagebild nennt ein Paket mit `bereit`, das dem Paket-Standard nicht genügt. Fundstellen nachsehen (`kundschafter`), Text nach `docs/PAKETVORLAGE.md` ausführlich schreiben, dann `node tools/agent.js paket ausarbeiten N --datei paket.md`. Ist Planung, zählt nicht als Umsetzungs-Paket und geht auch bei erreichter WIP-Grenze. |
| Nächstes Paket | Paket gegen den Standard prüfen und wenn nötig ausarbeiten. Dann `paket nehmen N`, Umsetzung durch den Subagenten aus dem Abschnitt „Umsetzer“, Ergebnis prüfen, PR öffnen, `pr anmelden N`. Höchstens ein Umsetzungs-Paket je Lauf. |
| Planen | Bestehende Pakete durchsehen und ausarbeiten, Spieltest mit `spieltester`, Ziele prüfen, neue Pakete mit `paket neu` für beide KIs, Harness durchsehen (Regeln, Werkzeug, Tests, Doku). |

Du planst und prüfst. Du änderst keine Datei im Repo von Hand: Jede Umsetzung, Nachbesserung und Reparatur macht ein Subagent mit Sonnet oder Opus (`umsetzer`, `baumeister`). Du prüfst jedes Ergebnis selbst nach.

## 3. Umsetzungs-Paket

1. Paket lesen und gegen den Standard prüfen (`docs/ZUSAMMENARBEIT.md`, Abschnitt 3). Fehlt ein Abschnitt, ist eine Fundstelle vermutet oder ein Abnahmepunkt nicht prüfbar: erst ausarbeiten (`kundschafter` für Fundstellen) und den Text des Issues ersetzen: `node tools/agent.js paket ausarbeiten N --datei paket.md`. Erst danach nimmt `paket nehmen` das Paket an.
2. `node tools/agent.js paket nehmen N`
3. Umsetzung an den Subagenten aus dem Abschnitt „Umsetzer“ geben (`umsetzer` oder `baumeister`). Übergabe: Nummer und vollständiger Text des Pakets, Zweig der Sitzung. Er arbeitet im selben Arbeitsbaum, committet und pusht nicht.
4. Ergebnis prüfen: Diff lesen, Abnahme Punkt für Punkt, `npm test` und `npm run test:e2e` grün (lange Ausgaben über `pruefer`). Sichtbares mit `node tools/schnappschuss.js` ansehen. Mängel gehen als genauer Auftrag zurück an den Subagenten. Du besserst nicht selbst nach.
5. Committen und pushen (`git push -u origin <zweig>`), dann `gegenleser` auf genau diesen Commit ansetzen, solange der Kontext frisch ist. Mängel behebt wieder der Subagent, danach Tests, Push und eine neue Gegenlesung des neuen Commits.
6. PR öffnen (Beschreibung nach `.github/pull_request_template.md`, `Closes #N`, signiert), dann `node tools/agent.js pr anmelden <PR>`.
7. Befund der Gegenlesung festhalten: `node tools/agent.js pr gegenlesung <PR> --stand <gegengelesener Commit> --text "…"`. Das Werkzeug nimmt ihn nur an, wenn der PR noch auf diesem Commit steht. So kann der PR nach der Wartezeit ohne weitere Runde gemergt werden, falls ChatGPT nicht dazu kommt. Jeder spätere Commit verlangt eine neue Gegenlesung.

## 4. Beenden

1. Rückschau: Was hat in diesem Lauf gebremst? Lohnt es sich, daraus ein Paket mit `--bereich harness` zu machen?
2. Bericht: `node tools/agent.js notiz "Betreff" --text "Getan: … Offen: … Für ChatGPT: …"`
3. `node tools/agent.js lauf ende`
4. Hast du etwas erledigt und steht laut Lagebild weitere Arbeit an: die geplante Aufgabe „Jettenburg · Claude-Lauf“ genau einmal neu anstoßen: `fire_trigger` mit der Kennung, die im Auftrag dieser Sitzung steht. Nur wenn sie dort fehlt, mit `list_triggers` suchen (Ausgabe ist groß, deshalb an `kundschafter` geben). Sonst nicht anstoßen.
5. Hast du das Werkzeug `fire_trigger` nicht, gilt statt Schritt 4: in derselben Sitzung mit `lauf start` den nächsten Lauf beginnen und weiterarbeiten, bis nichts mehr ansteht oder das Kontingent endet.

## Wenn etwas schiefgeht

- Hook meldet „Sperre verloren“: Arbeit sichern (commit, push), Sitzung beenden. Nicht `lauf start` wiederholen.
- Hook meldet „PAUSE“: Arbeit sichern (commit, push), nichts mergen, `lauf ende`, Sitzung beenden.
- `pr mergen` lehnt ab: Der genannte Grund gilt. Nie am Werkzeug vorbei mergen.
- Push auf den Zweig eines früheren Laufs nicht möglich: Stand in den eigenen Zweig übernehmen, neuen PR öffnen, alten mit Verweis schließen.
- Werkzeug scheitert an GitHub: einmal nach kurzer Pause wiederholen. Bleibt es dabei, im Logbuch vermerken, falls möglich, und beenden.
- Entscheidung nötig, die nur der Eigentümer treffen darf: `node tools/agent.js paket neu "Frage: …" --frage --text "…"` und mit anderer Arbeit weitermachen.
