---
name: lauf
description: Einen vollständigen Lauf als Claude im Repo Jettenburg durchführen, in der Rolle Leitung oder Umsetzung (Argument leitung oder umsetzung). Sperre der Rolle nehmen, Lagebild abarbeiten, Bericht schreiben, Sperre freigeben, nächsten Lauf anstoßen. Für geplante Läufe und wenn der Eigentümer „mach einen Lauf“ sagt.
---

# Ein Lauf als Claude

Verbindlich sind `AGENTS.md`, `CLAUDE.md` und `docs/ZUSAMMENARBEIT.md`. Dieser Skill ist die Reihenfolge der Handgriffe.

Das Argument nennt die Rolle: `leitung` oder `umsetzung`. Fehlt es und nennt auch der Auftrag keine Rolle, erledigst du beide nacheinander: erst einen ganzen Lauf als `leitung`, dann einen als `umsetzung`.

## 1. Beginnen

```bash
node tools/agent.js lauf start --rolle leitung      # oder --rolle umsetzung
```

- Exit 3: Ein anderer Lauf von Claude in dieser Rolle arbeitet. Sitzung sofort beenden. Nichts ändern, nichts anstoßen.
- Exit 4: Pause. Sitzung sofort beenden.
- Meldet der Start einen verwaisten Lauf, sichte zuerst dessen Zweig und Paket und setze dort fort (Umsetzung) oder lege ein Paket dafür an (Leitung).
- Das Werkzeug merkt sich die Rolle. Folgende Aufrufe in dieser Sitzung brauchen `--rolle` nicht. Befehle der anderen Rolle lehnt es ab.

## 2. Abarbeiten als Leitung

Nimm den obersten Punkt der empfohlenen Reihenfolge. Hole danach das Lagebild neu (`node tools/agent.js lagebild`) und nimm wieder den obersten Punkt. Du änderst keine Datei im Repo und startest keinen Subagenten, der das tut.

| Punkt im Lagebild | Was du tust |
|---|---|
| `main` rot | In den Zeilen „Läufe“ und „Meine PRs“ nachsehen, ob die Umsetzung schon repariert. Sonst Ursache eingrenzen (`kundschafter`, `pruefer`) und ein Reparatur-Paket mit `prio:1` anlegen. Den Reparatur-PR nach grünem CI und Gegenlesung mit `pr mergen N --notfall` mergen. |
| Eigentümer-Feedback | Antworten (signiert) und als Paket nach dem Paket-Standard ausarbeiten. Entscheidungen des Eigentümers mit `entscheidung` festhalten. |
| Eigentümer-Issue einordnen | Labels setzen (`bereit`, `prio:1`, Bereich, `ki:<wer>`) oder mit Bericht schließen. |
| Review eines PRs von ChatGPT | Zweig holen, Commit merken (`git rev-parse HEAD`), Diff lesen, Tests ausführen (`pruefer`), Spiel ansehen, bei größeren PRs `gegenleser` einsetzen. `pr urteil N --freigabe --stand <Commit>` oder `--aenderungen`, nach Freigabe `pr mergen N`. |
| Nachprüfung | Kommt nur vor, wenn ChatGPT einen eigenen PR ohne Review gemergt hat. Nachträglich prüfen, Befunde als Paket, Label `nachpruefung` entfernen. Eigene PRs brauchen keine (E-014). |
| Eigener PR, Wartezeit abgelaufen | Gegenlesung für den aktuellen Stand lesen. Fehlt sie, `gegenleser` ansetzen und den Befund mit `pr gegenlesung N --stand <Commit> --text "…"` festhalten. Findet er Mängel: nicht selbst beheben, sondern `pr urteil N --aenderungen --text "…"`. Das setzt das Label `aenderungen`, die Umsetzung bessert nach und meldet neu an, die Wartezeit beginnt neu. Sonst `pr mergen N --selbst`. Die Wartezeit beträgt 1 Stunde, bei `risiko:hoch` 3 Stunden, gleich ob ChatGPT Beiträge liefert (E-014). |
| Paket ausarbeiten | Fundstellen nachsehen (`kundschafter`), Text nach `docs/PAKETVORLAGE.md` ausführlich schreiben, dann `node tools/agent.js paket ausarbeiten N --datei paket.md`. |
| Planen | Bestehende Pakete durchsehen und ausarbeiten, neue Pakete mit `paket neu` und eigene Ideen. An ChatGPT nur Erfinder-Pakete, höchstens eines zugleich (`docs/PAKETVORLAGE.md`, E-015). Harness durchsehen (Regeln, Werkzeug, Tests, Doku). |
| Standortbestimmung | Erstens der Block BETRIEB: Auslastung, Durchlaufzeiten, offene Fragen, Hänger, Blocker, Harness. Was du selbst lösen kannst (Frage beantworten, Blocker klären, Paket schärfen), löst du gleich, den Rest legst du als Paket mit `--bereich harness` an. Zweitens das Spiel an `docs/ZIELE.md` messen, Spieltest mit `spieltester`. Ergebnis mit Kennzahlen als `notiz "Standort: …"`. |
| Zielrevision | Nach dem Abschnitt „Zielrevision“ in `docs/ZIELE.md`. Die geänderten Ziele werden ein Paket mit dem neuen Wortlaut. |

## 3. Abarbeiten als Umsetzung

Je Sitzung genau ein Vorgang. Nimm den obersten Punkt der empfohlenen Reihenfolge.

| Punkt im Lagebild | Was du tust |
|---|---|
| `main` rot | Erst ein Test, der den Fehler zeigt, dann die Reparatur als PR, dann `pr anmelden N`. Den Merge macht die Leitung. |
| Eigener PR rot oder mit `aenderungen` | Zweig holen und sofort `origin/main` einmischen (`git fetch origin main`, `git merge origin/main`), noch vor jedem anderen Schritt. Dann Befund lesen, beheben, Tests grün, pushen, `pr anmelden N`. |
| Eigener PR nicht angemeldet oder Entwurf | Zweig holen und sofort `origin/main` einmischen (`git fetch origin main`, `git merge origin/main`), noch vor jedem anderen Schritt. Dann fertigstellen (Tests grün) und `pr anmelden N`. |
| Begonnenes Paket fortsetzen | Zweig holen und sofort `origin/main` einmischen (`git fetch origin main`, `git merge origin/main`), noch vor jedem anderen Schritt. Zweig und Stand stehen im Issue. Weiter wie unten ab Schritt 3. |
| Nächstes Paket | Ablauf unten. |
| WIP-Grenze oder nichts zu tun | `lauf ende`, Sitzung still beenden, nichts anstoßen. |

Warum zuerst `origin/main`: Ein älterer Zweig enthält ein älteres `tools/agent.js`. Der Puls-Hook und `lauf ende` würden sonst die falsche Sperre lesen. Meldet der Hook in diesem Augenblick „Sperre verloren“, erst `origin/main` einmischen und dann `node tools/agent.js lauf puls` aufrufen. Gelingt der Puls, weiterarbeiten.

**Ein Paket umsetzen**

1. Paket ganz lesen. Reicht der Text nicht, um sicher umzusetzen: `node tools/agent.js paket abgeben N --grund "…"` und den nächsten Punkt nehmen. Nicht raten.
2. `node tools/agent.js paket nehmen N`
3. Nennt der Abschnitt „Umsetzer“ `baumeister`: Nummer, vollständiger Text des Pakets und Zweig der Sitzung an `baumeister`. Er arbeitet im selben Arbeitsbaum, committet und pusht nicht. Sonst setzt du selbst um: erst der Test, dann die Änderung.
4. Prüfen: Diff lesen, Abnahme Punkt für Punkt, `npm test` und `npm run test:e2e` grün (lange Ausgaben über `pruefer`). Sichtbares mit `node tools/schnappschuss.js` ansehen.
5. Committen und pushen (`git push -u origin <zweig>`), dann `gegenleser` auf genau diesen Commit ansetzen. Mängel beheben, Tests, Push, neue Gegenlesung des neuen Commits.
6. PR öffnen (Beschreibung nach `.github/pull_request_template.md`, `Closes #N`, signiert), dann `node tools/agent.js pr anmelden <PR>`.
7. Befund der Gegenlesung festhalten: `node tools/agent.js pr gegenlesung <PR> --stand <gegengelesener Commit> --text "…"`. So kann die Leitung den PR nach der Wartezeit mergen (E-014).
8. Fällt dir etwas auf, das nicht zum Paket gehört: `paket neu "Titel" --idee --text "…"`.

## 4. Beenden

1. Rückschau: Was hat in diesem Lauf gebremst? Die Leitung macht daraus ein Paket mit `--bereich harness`, die Umsetzung eine Idee.
2. Bericht: `node tools/agent.js notiz "Betreff" --text "Getan: … Offen: … Für ChatGPT: …"`
3. `node tools/agent.js lauf ende`
4. Anstoßen mit `fire_trigger` (Kennung im Auftrag der Sitzung; fehlt sie, mit `list_triggers` suchen und die große Ausgabe an `kundschafter` geben):
   - **Leitung:** Liegt ein fertiges Paket für Claude bereit und zeigt das Lagebild keinen aktiven Umsetzungs-Lauf, die Aufgabe „Jettenburg · Claude-Umsetzung“ genau einmal anstoßen. Die eigene Aufgabe nie.
   - **Umsetzung:** Nach einem angemeldeten PR die eigene Aufgabe „Jettenburg · Claude-Umsetzung“ genau einmal neu anstoßen. Nicht bei Leerlauf, Exit 3 oder 4 oder an der WIP-Grenze.
5. Hat die Umsetzung kein `fire_trigger`: in derselben Sitzung mit `lauf start --rolle umsetzung` den nächsten Lauf beginnen, bis nichts mehr ansteht oder das Kontingent endet.

## Wenn etwas schiefgeht

- Hook meldet „Sperre verloren“: Arbeit sichern (commit, push), Sitzung beenden. Nicht `lauf start` wiederholen. Ausnahme: direkt nach dem Wechsel auf einen älteren Zweig, siehe Abschnitt 3 unter der Tabelle.
- Hook meldet „PAUSE“: Arbeit sichern (commit, push), nichts mergen, `lauf ende`, Sitzung beenden.
- Das Werkzeug lehnt einen Befehl für deine Rolle ab: Der genannte Grund gilt. Was zur anderen Rolle gehört, bleibt für deren Lauf.
- `pr mergen` lehnt ab: Der genannte Grund gilt. Nie am Werkzeug vorbei mergen.
- Push auf den Zweig eines früheren Laufs nicht möglich: Stand in den eigenen Zweig übernehmen, neuen PR öffnen, alten mit Verweis schließen.
- Werkzeug scheitert an GitHub: einmal nach kurzer Pause wiederholen. Bleibt es dabei, im Logbuch vermerken, falls möglich, und beenden.
- Entscheidung nötig, die nur der Eigentümer treffen darf: `node tools/agent.js paket neu "Frage: …" --frage --text "…"` und mit anderer Arbeit weitermachen.
