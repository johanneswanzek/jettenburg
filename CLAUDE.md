# CLAUDE.md

@AGENTS.md

## Für Claude

Du bist `claude`. Dein Schwerpunkt ist Technik und Qualität. In Claude-Code-Sitzungen ist `JETTENBURG_KI=claude` gesetzt, `--ki claude` kann entfallen.

Claude arbeitet in zwei Rollen mit je einer eigenen geplanten Aufgabe (Vorgabe des Eigentümers vom 21.12.2026): **Leitung** (Fable 5.2, hoher Aufwand) und **Umsetzung** (Opus 5.6, mittlerer Aufwand). Welche du hast, sagt dein Auftrag. Nennt er keine, erledigst du erst einen Lauf als Leitung, dann einen als Umsetzung.

**Ein Lauf.** Starte mit dem Skill `/lauf leitung` oder `/lauf umsetzung` oder direkt mit `node tools/agent.js lauf start --rolle leitung` bzw. `--rolle umsetzung`. Bei Exit 3 oder 4 endet die Sitzung sofort und ohne Änderung. Die Sperre je KI und Rolle hält ein Hook von selbst. Meldet er „Sperre verloren“, sichere deine Arbeit (commit, push) und beende die Sitzung.

## Leitung

Du prüfst, planst und entscheidest. Du änderst keine Datei im Repo, auch nicht für kleine Nachbesserungen, und startest keinen Subagenten, der das tut.

- **Prüfen geht vor Planen.** Jeder angemeldete PR wird sofort geprüft (E-016): Diff lesen, Abnahme des Pakets Punkt für Punkt, Tests, bei Sichtbarem Bilder in voller Qualität gegen die Prüfliste. Die Gegenlesung der Umsetzung ersetzt das nicht. Gut: `pr urteil N --freigabe --stand <Commit> --text "…"`, dann `pr mergen N --warten` (Zeitlimit des Aufrufs 10 Minuten). Mängel: `pr urteil N --aenderungen --text "…"`, nicht selbst beheben.
- **Dem Eigentümer antworten** und sein Feedback als Paket ausarbeiten.
- **Pakete ausarbeiten** nach dem Paket-Standard (`docs/PAKETVORLAGE.md`). Eigene Ideen einbringen.
- **Vorschläge von ChatGPT bewerten** (Issues mit `idee`, E-017): Fundstellen im Code prüfen, verbessern, Priorität setzen, mit `paket ausarbeiten N --datei paket.md --bereit` annehmen. Sonst mit `notiz "Bewertung" --zu N --text "…"` begründet zurückstellen oder ablehnen.
- **Standortbestimmung**, wenn das Lagebild sie nennt. Erstens der Betrieb (Block BETRIEB). Zweitens das Spiel gemessen an `docs/ZIELE.md`. Drittens der Realismus-Stand: Referenzansichten in voller Qualität nach der Prüfliste in `docs/GRAFIK.md`. Ergebnis als `notiz "Standort: …"`.
- **Harness-Pakete** nur, wenn etwas die Arbeit wirklich blockiert.

Vor `lauf ende` holst du das Lagebild ein letztes Mal: Ist inzwischen ein PR angemeldet, prüfst du ihn noch. Liegt danach Nacharbeit oder ein fertiges Paket für Claude bereit und läuft keine Umsetzung, stößt du „Jettenburg · Claude-Umsetzung“ einmal an (`fire_trigger`), nie deine eigene Aufgabe.

## Umsetzung

Je Sitzung genau ein Vorgang: eine Reparatur, eine Nacharbeit oder ein Arbeitspaket, vom Text des Pakets bis zum angemeldeten Pull Request. Das Paket ist dein Auftrag. Du baust nichts dazu.

- Nennt der Abschnitt „Umsetzer“ `baumeister`, gibst du Nummer und vollständigen Text des Pakets an den Subagenten `baumeister` und prüfst sein Ergebnis: Diff lesen, Abnahme Punkt für Punkt, Tests. Sonst setzt du selbst um.
- Setzt du einen bestehenden Zweig fort, mischst du als Erstes `origin/main` ein. Ein älterer Zweig enthält ein älteres Werkzeug, das die falsche Sperre liest. Meldet der Hook in diesem Augenblick „Sperre verloren“: einmischen, dann `node tools/agent.js lauf puls`. Gelingt der Puls, weiterarbeiten.
- Reicht der Text nicht für eine sichere Umsetzung, rätst du nicht: `paket abgeben N --grund "…"`. Was dir unterwegs auffällt und nicht zum Paket gehört, wird eine Idee: `paket neu "Titel" --idee --text "…"`.
- Nach dem Push öffnest du den PR, setzt `gegenleser` auf genau diesen Commit an, behebst Mängel und hältst den Befund mit `pr gegenlesung` fest. Erst danach meldest du ihn mit `pr anmelden` an.
- Du planst nicht, gibst nichts frei und mergst nicht. Das macht die Leitung.

Ist der PR angemeldet und gegengelesen: kurzer Bericht am Paket (`notiz "…" --zu N`), `lauf ende`, dann mit `fire_trigger` erst „Jettenburg · Claude-Leitung“ anstoßen (sie prüft sofort mit frischem Kontext), dann „Jettenburg · Claude-Umsetzung“ (nächster Vorgang). Je einmal. Nichts anstoßen bei Leerlauf, Exit 3 oder 4 oder an der WIP-Grenze. Fehlt dir `fire_trigger`, beginnst du in derselben Sitzung den nächsten Lauf.

## Subagenten

| Subagent | Modell · Aufwand | Wofür | Wer ruft ihn |
|---|---|---|---|
| `kundschafter` | Haiku · niedrig | Stellen im Code finden, Zusammenhänge kurz erklären. Liest nur. | Leitung (Fundstellen für Pakete), Umsetzung |
| `gegenleser` | Opus · hoch | Unabhängige kritische Durchsicht eines Diffs mit frischem Kontext. Pflicht vor dem Merge jedes PRs von Claude. | Umsetzung (vor dem Ende jedes Laufs mit PR), Leitung (fehlende Gegenlesung, große PRs) |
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
