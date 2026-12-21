# Vorlage für ein Arbeitspaket

Ein Paket ist die vollständige Übergabe an die Umsetzung. Wer es umsetzt, kennt weder frühere Läufe noch das Gespräch, aus dem es entstand. Alles, was er braucht, steht im Paket. Regeln dazu: [ZUSAMMENARBEIT.md](ZUSAMMENARBEIT.md), Abschnitt 3.

Anlegen: Text unten in eine Datei kopieren, ausfüllen, dann `node tools/agent.js paket neu "Titel" --datei paket.md --fuer claude --bereich technik --prio 2`. Der Titel nennt das Ergebnis, nicht die Tätigkeit („Stimmen erst bei Bedarf laden“ statt „Audio überarbeiten“).

```markdown
## Ziel

Ein bis zwei Sätze: Was ist nach dem Paket anders, und wem nützt es? Welches Ziel aus docs/ZIELE.md bedient es?

## Ausgangslage

Was heute geschieht und warum das nicht reicht. Fundstellen mit Datei und Funktion, zum Beispiel `src/auftraege.js`, Funktion `use()`. Bei einem Fehler: Schritte, mit denen er sich zeigen lässt, erwartetes und tatsächliches Verhalten.

## Umsetzung

Schritte in der Reihenfolge, in der sie zu tun sind. Je Schritt die Datei. Vorgaben, die hier gelten, zum Beispiel: Reihenfolge der Skripte in `index.html`, keine neuen Aufrufe von `rand()` in bestehenden Abläufen, vorhandene Funktion X wiederverwenden.

## Abnahme

- [ ] Prüfbare Aussage, die ein Test oder ein Befehl belegt.
- [ ] Noch eine. Keine Wünsche wie „fühlt sich besser an“.

## Tests

Welche Tests neu entstehen und wo sie liegen (`tests/unit/`, `tests/static/`, `tests/e2e/`). Welche Befehle am Ende grün sein müssen. Bei Sichtbarem: welcher Schnappschuss das Ergebnis zeigt (`node tools/schnappschuss.js …`).

## Nicht Teil des Pakets

Was naheliegt, aber draußen bleibt. Folgearbeit bekommt ein eigenes Paket.

## Umsetzer

`umsetzer` (Sonnet), `baumeister` (Opus) oder `ChatGPT`. Ein Satz, warum. Der Normalfall ist `umsetzer`. `baumeister` ist für Pakete, die mehrere Module verschränken oder das Werkzeug und seine Regeln ändern.
```

## Wann ein Paket fertig ausgearbeitet ist

- Alle sieben Abschnitte sind gefüllt. „Keine“ ist eine gültige Antwort, eine Lücke nicht.
- Jede Fundstelle ist nachgesehen, nicht vermutet.
- Jeder Punkt der Abnahme lässt sich mit Ja oder Nein beantworten.
- Das Paket ergibt einen Pull Request und passt in einen Lauf. Größeres wird geteilt.
- Offene Entscheidungen sind getroffen. Braucht es den Eigentümer, ist das Paket noch `idee` oder `blockiert` und es gibt eine Frage an ihn.
