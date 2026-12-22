---
name: lauf
description: Einen vollständigen Lauf als Claude im Repo Jettenburg durchführen, in der Rolle Leitung oder Umsetzung (Argument leitung oder umsetzung). Als Leitung einen PR prüfen oder planen, als Umsetzer einen Vorgang vom Bauen bis zum Merge begleiten, berichten, nächste Läufe anstoßen. Für geplante Läufe und wenn der Eigentümer „mach einen Lauf“ sagt.
---

# Ein Lauf als Claude

Verbindlich sind `AGENTS.md`, `CLAUDE.md` und `docs/ZUSAMMENARBEIT.md`. Hier steht nur die Reihenfolge der Handgriffe. Nennt weder Argument noch Auftrag eine Rolle: erst ein ganzer Lauf als `leitung`, dann einer als `umsetzung`.

## 1. Beginnen

`node tools/agent.js lauf start --rolle leitung` oder `--rolle umsetzung` (Zeitlimit des Aufrufs 10 Minuten). Exit 3 oder 4: Sitzung sofort beenden, nichts ändern, nichts anstoßen. Als Umsetzer bekommst du deinen Vorgang beim Start zugeteilt, als Leitung entweder einen PR zur Prüfung oder die Planung. Nennt die Ausgabe weitere freie Arbeit, stoße die genannte Aufgabe sofort einmal an. Übernimmst du verwaiste Arbeit, zuerst deren Zweig und Paket sichten.

## 2. Leitung

Prüfer („DEIN AUFTRAG: PR #N“): nur die Zeile „PR prüfen“ für diesen PR, dann beenden. Planer („Sperre genommen“): den obersten Punkt der empfohlenen Reihenfolge erledigen, Lagebild neu holen, wiederholen, keine PRs prüfen. Keine Datei im Repo ändern.

| Punkt | Was du tust |
|---|---|
| `main` rot | Repariert die Umsetzung schon? Sonst Ursache eingrenzen (`kundschafter`, `pruefer`), Reparatur-Paket mit `prio:1`. |
| Eigentümer | Antworten (signiert), als Paket ausarbeiten. Beschlüsse mit `entscheidung` festhalten. |
| PR prüfen | Commit merken, Diff lesen, Abnahme des Pakets Punkt für Punkt, Tests (`pruefer`), Sichtbares in voller Qualität ansehen. Gut: `pr urteil N --freigabe --stand <Commit> --text "…"`, dann `pr mergen N --warten` (Zeitlimit des Aufrufs 10 Minuten). Nach dem Merge bei Paketen, die darauf gewartet haben, das Label `blockiert` entfernen. Mängel: `pr urteil N --aenderungen --text "…"`. Fehlt die Gegenlesung eines PRs von Claude: `gegenleser` ansetzen, Befund mit `pr gegenlesung` festhalten. Keine Wartezeit (E-016). ChatGPT prüft keine PRs. |
| Vorschlag bewerten | Issue mit `idee` von ChatGPT (E-017): Fundstellen prüfen (`kundschafter`), Idee verbessern und wie jedes Paket ausarbeiten (nächste Zeile), Aufwand und Nutzen gegen die laufenden Pakete abwägen, Priorität setzen. Annehmen: `paket ausarbeiten N --datei paket.md --bereit`. Sonst mit `notiz "Bewertung" --zu N --text "…"` begründen, bei Ablehnung schließen. |
| Ausarbeiten, planen | Fundstellen nachsehen (`kundschafter`), Text nach `docs/PAKETVORLAGE.md`, dort „Reif für bereit“ Frage für Frage, Probelesung durch `probeleser`, dann `paket ausarbeiten` oder `paket neu`. |
| Standort | Betrieb, Spiel an `docs/ZIELE.md`, Realismus-Stand mit `spieltester`. Ergebnis als `notiz "Standort: …"`. |
| Zielrevision | Nach `docs/ZIELE.md`. Geänderte Ziele werden ein Paket. |

## 3. Umsetzung

Ein Umsetzer, ein Vorgang, bis zum Merge. Setzt du einen Zweig fort, zuerst `origin/main` einmischen.

1. Paket und Kommentare lesen. Reicht der Text nicht: `paket abgeben N --grund "…"`.
2. Skill `ponytail` laden (`.claude/skills/ponytail/SKILL.md`). Erst der Test, dann die Änderung. Nennt das Paket `baumeister`, setzt dieser Subagent um, und du prüfst.
3. Abnahme Punkt für Punkt, `npm test` und `npm run test:e2e` grün, Sichtbares mit `node tools/schnappschuss.js` ansehen.
4. Pushen, PR öffnen (Vorlage, `Closes #N`, signiert).
5. `gegenleser` auf genau diesen Commit, Mängel beheben, dann `pr gegenlesung <PR> --stand <Commit> --text "…"`.
6. Erst jetzt `pr anmelden <PR>`.
7. Anstoßen mit `fire_trigger`, je einmal: erst „Jettenburg · Claude-Leitung“, dann „Jettenburg · Claude-Umsetzung“, wenn `pr anmelden` einen freien Vorgang nennt.
8. Warten: `subscribe_pr_activity` auf den PR, `send_later` als Wecker (1, 2, 4 Stunden), Zug beenden. Kein `lauf ende`, keine Schleife.
9. Aufgewacht: Bei Änderungswünschen, rotem CI oder Konflikt zuerst `lauf puls --paket N` (Exit 3: ein anderer hat übernommen, aufhören), nachbessern, weiter bei 3. Ist der PR gemergt: beenden wie unten.

## 4. Beenden

1. Bericht, wenn etwas geschah: `node tools/agent.js notiz "Betreff" --zu N --text "Getan: … Offen: …"`.
2. `node tools/agent.js lauf ende`. Umsetzer erst nach dem Merge.
3. Leitung: genau das je einmal anstoßen, was `lauf ende` nennt.

## Wenn etwas schiefgeht

- „Sperre verloren“ oder „PAUSE“: Arbeit sichern (commit, push), Sitzung beenden. Ausnahme direkt nach dem Wechsel auf einen älteren Zweig: `origin/main` einmischen, `lauf puls`, bei Erfolg weiterarbeiten.
- Das Werkzeug lehnt ab: Der genannte Grund gilt. Nie daran vorbei mergen.
- GitHub antwortet nicht: einmal wiederholen, dann beenden.
- Nur der Eigentümer darf es entscheiden: `paket neu "Frage: …" --frage --text "…"` und mit anderem weitermachen.
