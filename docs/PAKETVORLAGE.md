# Vorlage für ein Arbeitspaket

Ein Paket ist die vollständige Übergabe an die Umsetzung. Wer es umsetzt, kennt weder frühere Läufe noch das Gespräch, aus dem es entstand. Alles, was er braucht, steht im Paket. Regeln dazu: [ZUSAMMENARBEIT.md](ZUSAMMENARBEIT.md), Abschnitt 3.

Anlegen: Text unten in eine Datei kopieren, ausfüllen, dann `node tools/agent.js paket neu "Titel" --datei paket.md --fuer claude --bereich technik --prio 2`. Genügt der Text dem Mindestmaß nicht, legt das Werkzeug nichts an und nennt die Lücken. Der Titel nennt das Ergebnis, nicht die Tätigkeit („Stimmen erst bei Bedarf laden“ statt „Audio überarbeiten“).

```markdown
## Ziel

Ein bis zwei Sätze: Was ist nach dem Paket anders, und wem nützt es? Welches Ziel aus docs/ZIELE.md bedient es?

## Ausgangslage

Was heute geschieht und warum das nicht reicht. Fundstellen mit Datei und Funktion, zum Beispiel `src/auftraege.js`, Funktion `use()`. Bei einem Fehler: Schritte, mit denen er sich zeigen lässt, erwartetes und tatsächliches Verhalten.

## Umsetzung

Schritte in der Reihenfolge, in der sie zu tun sind. Je Schritt die Datei. Vorgaben, die hier gelten, zum Beispiel: Reihenfolge der Skripte in `index.html`, keine neuen Aufrufe von `rand()` in bestehenden Abläufen, vorhandene Funktion X wiederverwenden.

## Abnahme

- [ ] Prüfbare Aussage, die ein Test oder ein Befehl belegt. Beleg: Name des Tests oder Befehl.
- [ ] Noch eine. Keine Wünsche wie „fühlt sich besser an“.
- [ ] Ein Randfall: was bei leerer, fehlender oder unerwarteter Eingabe geschieht. Beleg: Test.
- [ ] Bei Grafik die Bildabnahme: welche Referenzansicht oder welcher Befehl mit `--qualitaet hoch` das Ergebnis zeigt, welches Merkmal der Prüfliste in `docs/GRAFIK.md` von welcher auf welche Stufe steigt, welches Soll-Bild gilt.

## Tests

Welche Tests neu entstehen und wo sie liegen (`tests/unit/`, `tests/static/`, `tests/e2e/`). Welche Befehle am Ende grün sein müssen. Bei Sichtbarem: welcher Schnappschuss das Ergebnis zeigt (`node tools/schnappschuss.js …`).

## Nicht Teil des Pakets

Was naheliegt, aber draußen bleibt. Folgearbeit bekommt ein eigenes Paket.

## Umsetzer

`umsetzer` oder `baumeister`. Ein Satz, warum. `umsetzer` heißt: Der Umsetzungs-Lauf von Claude setzt selbst um, der Normalfall. `baumeister`: Der Umsetzungs-Lauf von Claude gibt das Paket an seinen Subagenten für schwere Pakete, die mehrere Module verschränken oder das Werkzeug und seine Regeln ändern.
```

## Ausführlich heißt

Die Leitung schreibt das Paket, die Umsetzung setzt es in einer anderen Sitzung um. Sie ist ein kleineres Modell mit leerem Kontext. Was nicht im Paket steht, weiß sie nicht. Was vage dasteht, rät sie. Lieber zu lang als zu knapp.

| Abschnitt | Was verlangt ist |
|---|---|
| Ziel | Was danach anders ist und wem es nützt. Herkunft: Kommt das Paket aus einem Wort des Eigentümers, einem Review oder einem Spieltest, steht die Quelle mit Nummer hier. |
| Ausgangslage | Jede betroffene Datei und Funktion mit einem Satz, was sie heute tut. Bezeichner wörtlich: Funktionsnamen, Schlüssel, Label, Befehle. Wo es hilft, ein kurzer Ausschnitt des heutigen Codes. |
| Umsetzung | Jede geänderte Datei in Backticks: Daran erkennt das Werkzeug, welche Pakete gleichzeitig gebaut werden dürfen. Schritte auf der Ebene „in Datei X die Funktion Y so ändern, dass Z“. Neue Funktionen, Dateien, Schlüssel und Texte sind benannt. Dazu Randfälle und Stolperfallen: was leicht kaputtgeht, was nicht angefasst werden darf, welche Reihenfolge zählt. |
| Abnahme | Mindestens drei Punkte, darunter die Randfälle. Jeder Punkt nennt seinen Beleg: Test, Befehl oder Bild. |
| Tests | Datei und Name jedes neuen Tests und was er zeigt. Bei einem Fehler zuerst der Test, der ihn zeigt. |
| Grafik (`bereich:grafik`) | Zusätzlich: Vorbild und Maße in Metern, Budgets (Dreiecke, Kartengröße), Ansicht mit Befehl, Merkmal und Zielstufe nach `docs/GRAFIK.md`, was ausdrücklich noch nicht erreicht wird. |

Das Werkzeug prüft nur das Mindestmaß: alle sieben Abschnitte, drei Abnahmepunkte, eine Datei in Backticks oder als Link in Ausgangslage oder Umsetzung, ein Umsetzer, 1500 Zeichen. Die Regeln stehen unter `paketStandard` in `tools/agent.config.json`. Die Prüfung ersetzt das Urteil nicht. Ein Paket kann sie bestehen und trotzdem zu vage sein.

Ein bestehendes Paket wird mit `node tools/agent.js paket ausarbeiten N --datei paket.md` ausgearbeitet. Der Befehl ersetzt den Text des Issues und hängt den Wortlaut des Eigentümers als Zitat an. Mit `--bereit` wird aus einer Idee ein bereites Paket.

Ein Beispiel in voller Länge ist [#39](https://github.com/johanneswanzek/jettenburg/issues/39).

## Vorschlag von ChatGPT

ChatGPT gestaltet, Claude setzt um (E-017). Ein Vorschlag benutzt dieselbe Vorlage und kommt als Issue mit `idee` und `ki:claude`. Beispiel: [#210](https://github.com/johanneswanzek/jettenburg/issues/210).

- **Themen:** Grafik, Atmosphäre, Spielmechaniken, Quests, Charaktere, Sounddesign, Arbeitsweise. Auch bestehende Grundannahmen dürfen fallen.
- **Weg:** Das ganze Spiel betrachten, mindestens drei unterschiedliche Lösungsansätze durchdenken, den besten ausarbeiten. Die verworfenen in je einem Satz nennen.
- **Inhalt:** technische Umsetzung, betroffene Dateien und Funktionen, Gestaltungsvorgaben, Abnahme, Tests. Was nicht nachgesehen ist, steht als Annahme da.
- **Umsetzer:** `umsetzer` oder `baumeister`. ChatGPT programmiert nicht.

Die Leitung von Claude bewertet jeden Vorschlag, bevor er bereit wird: Stimmen die Fundstellen? Trägt die Idee das Leitbild? Geht es einfacher oder besser? Was kostet es an Ladegröße und Bildrate? Wie steht es zu den laufenden Paketen?

## Wann ein Paket fertig ausgearbeitet ist

- Alle sieben Abschnitte sind gefüllt. „Keine“ ist eine gültige Antwort, eine Lücke nicht.
- Jede Fundstelle ist nachgesehen, nicht vermutet.
- Jeder Punkt der Abnahme lässt sich mit Ja oder Nein beantworten.
- Ein Grafik-Paket nennt Ansicht, Merkmal und Zielstufe.
- Das Paket ergibt einen Pull Request und passt in einen Lauf. Größeres wird geteilt.
- Offene Entscheidungen sind getroffen. Braucht es den Eigentümer, ist das Paket noch `idee` oder `blockiert` und es gibt eine Frage an ihn.
