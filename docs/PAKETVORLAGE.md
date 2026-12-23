# Vorlage für ein Arbeitspaket

Ein Paket ist die vollständige Übergabe an die Umsetzung. Wer es umsetzt, kennt weder frühere Läufe noch das Gespräch, aus dem es entstand. Alles, was er braucht, steht im Paket. Regeln dazu: [ZUSAMMENARBEIT.md](ZUSAMMENARBEIT.md), Abschnitt 3.

Anlegen: Text unten in eine Datei kopieren, ausfüllen, dann `node tools/agent.js paket neu "Titel" --datei paket.md --fuer claude --bereich technik --prio 2`. Genügt der Text dem Mindestmaß nicht, legt das Werkzeug nichts an und nennt die Lücken. Der Titel nennt das Ergebnis, nicht die Tätigkeit („Stimmen erst bei Bedarf laden“ statt „Audio überarbeiten“).

```markdown
## Einstufung

| Angabe | Wert |
|---|---|
| Art | spiel |
| Vorhaben | klang |
| Umfang | 6 Musikstücke, 15 Klänge |
| Wirkung | Musik 1 → 2 |
| Modell | opus |
| Risiko | normal |

## Ziel

Ein bis zwei Sätze: Was ist nach dem Paket anders, und wem nützt es? Welches Ziel aus docs/ZIELE.md bedient es?

## Ausgangslage

Geprüft: main <Commit>, Probelesung ohne offene Frage

Was heute geschieht und warum das nicht reicht. Fundstellen mit Datei und Funktion, zum Beispiel `src/auftraege.js`, Funktion `use()`. Bei einem Fehler: Schritte, mit denen er sich zeigen lässt, erwartetes und tatsächliches Verhalten.

## Umsetzung

Schritte in der Reihenfolge, in der sie zu tun sind. Je Schritt die Datei. Vorgaben, die hier gelten, zum Beispiel: Reihenfolge der Skripte in `index.html`, keine neuen Aufrufe von `rand()` in bestehenden Abläufen, vorhandene Funktion X wiederverwenden.

## Abnahme

- [ ] Der AAA-Bereich aus der Einstufung erreicht seine Stufe oder den genannten Anteil: jeder Punkt dieser Stufe aus `docs/AAA.md` einzeln. Beleg: der dort genannte.
- [ ] Prüfbare Aussage, die ein Test oder ein Befehl belegt. Beleg: Name des Tests oder Befehl.
- [ ] Noch eine. Keine Wünsche wie „fühlt sich besser an“. Beleg: Test, Befehl oder Bild.
- [ ] Ein Randfall: was bei leerer, fehlender oder unerwarteter Eingabe geschieht. Beleg: Test.
- [ ] Bei Grafik die Bildabnahme: welche Referenzansicht oder welcher Befehl mit `--qualitaet hoch` das Ergebnis zeigt, welches Merkmal der Prüfliste in `docs/GRAFIK.md` von welcher auf welche Stufe steigt, welches Soll-Bild gilt.

## Tests

Welche Tests neu entstehen und wo sie liegen (`tests/unit/`, `tests/static/`, `tests/e2e/`). Welche Befehle am Ende grün sein müssen. Bei Sichtbarem: welcher Schnappschuss das Ergebnis zeigt (`node tools/schnappschuss.js …`).

## Nicht Teil des Pakets

Was naheliegt, aber draußen bleibt. Folgearbeit bekommt ein eigenes Paket.

## Umsetzer

`umsetzer` oder `baumeister`. Ein Satz, warum. `umsetzer` heißt: Die Sitzung setzt selbst um, der Normalfall und bei Modell `opus` immer richtig. `baumeister`: Eine Sitzung auf Sonnet gibt schwere Teile an diesen Subagenten auf Opus.
```

## Einstufung

Die Leitung stuft jedes Paket ein, bevor es bereit wird. Das Werkzeug lehnt die Freigabe sonst ab und setzt aus der Tabelle die Labels für Vorhaben, Modell und Risiko. Pakete, die vor dem 23.12.2026 freigegeben wurden, werden ohne Einstufung fertig.

**Art.** Vorgabe des Eigentümers vom 23.12.2026: „weniger Kleinkram machen, mehr große Änderungen am Stück“.

| Art | Wofür | Zusätzlich verlangt | Abnahme |
|---|---|---|---|
| `spiel` | alles, was Spieler sehen, hören oder tun | Umfang mit Mindestmaß und Wirkung in einem AAA-Bereich | mindestens 8 Punkte |
| `technik` | Unterbau, Werkzeug, Tests | Zeile „Schaltet frei“ mit der Nummer des Vorhabens, das ohne das Paket nicht geht | mindestens 5 |
| `sammel` | kleine Fehler | Umfang „5 Fehler“ oder mehr, möglichst aus einem Bereich | mindestens 5 |
| `dringend` | ein einzelner Fehler, der Spieler behindert oder die Arbeit blockiert | Zeile „Grund“ mit der Wirkung des Fehlers | mindestens 3 |

**Umfang.** Ein Paket ist ein Pull Request. Er bringt mindestens eines davon: eine vollständige Questreihe mit mindestens 3 Quests, 15 Objekte, 5 Figuren, 8 Animationen, 4 Musikstücke, 15 Klänge, 40 Sprechzeilen, 1 ganzer Schauplatz oder 1 ganzes Spielsystem. Schreibweise mit Zahl und diesem Wort, zum Beispiel `4 Quests, 45 Sprechzeilen`. Kleineres wird mit Verwandtem verbunden. Nach oben gilt: so viel, wie zusammen einen spielbaren Stand ergibt. Ein Paket darf mehrere Tage dauern.

**Wirkung.** Bereich und Stufe vorher und nachher nach [AAA.md](AAA.md). Der heutige Stand steht in [STAND.md](STAND.md).

**Modell wählen.** Der Koordinator startet das Paket auf diesem Modell und darf begründet abweichen.

| `opus` | `sonnet` |
|---|---|
| Geschichten, Dialoge, Regie | Bau nach einem Text, der jede Entscheidung schon trifft |
| Grafik, Modelle, Figuren, Animation, Licht | Daten nach Muster eintragen, fertige Listen vertonen |
| Architektur, neue Spielsysteme, Werkzeug und Regeln | Sammelpakete aus eingegrenzten Fehlern |
| alles, was beim Bauen noch Urteil braucht oder woran Sonnet gescheitert ist | Tests für bestehendes Verhalten |

Passt beides, entscheidet die schwerste Stelle. Eine Sitzung auf Opus kostet ein Mehrfaches (gemessen: rund 25 $ gegen 1 bis 2 $), ein gescheiterter Bau auf Sonnet aber auch Prüfung und Nacharbeit.

**Risiko.** Es bestimmt, wie streng geprüft wird ([ZUSAMMENARBEIT.md](ZUSAMMENARBEIT.md), Abschnitt 5).

| `hoch` | `normal` |
|---|---|
| Spielstand und seine Umzüge, Ladekette, Renderer, zentrale Schleife oder Steuerung, Kollision, Werkzeug, Regeln, CI, Auslieferung, Löschen von Inhalten | Neue Inhalte über bestehende Wege, ein abgegrenztes Modul mit eigenen Tests, Klang, Modelle, Texte |

Im Zweifel `hoch`. Berührt der Pull Request einen der `risikoPfade`, stuft ihn das Werkzeug ohnehin hoch. `index.html` und `src/spiel.js` gehören nicht dazu, weil fast jedes Paket dort eine Zeile einträgt. Wer dort mehr als das ändert, stuft selbst hoch ein.

## Ausführlich heißt

Die Leitung schreibt das Paket, die Umsetzung setzt es in einer anderen Sitzung um. Sie beginnt mit leerem Kontext, oft auf einem kleineren Modell. Was nicht im Paket steht, weiß sie nicht. Was vage dasteht, rät sie. Lieber zu lang als zu knapp.

| Abschnitt | Was verlangt ist |
|---|---|
| Ziel | Was danach anders ist und wem es nützt. Herkunft: Kommt das Paket aus einem Wort des Eigentümers, einem Review oder einem Spieltest, steht die Quelle mit Nummer hier. |
| Ausgangslage | Jede betroffene Datei und Funktion mit einem Satz, was sie heute tut. Bezeichner wörtlich: Funktionsnamen, Schlüssel, Label, Befehle. Wo es hilft, ein kurzer Ausschnitt des heutigen Codes. |
| Umsetzung | Jede geänderte Datei in Backticks: So sieht jeder, wo beim Einmischen Konflikte entstehen können. Schritte auf der Ebene „in Datei X die Funktion Y so ändern, dass Z“. Neue Funktionen, Dateien, Schlüssel und Texte sind benannt. Dazu Randfälle und Stolperfallen: was leicht kaputtgeht, was nicht angefasst werden darf, welche Reihenfolge zählt. |
| Abnahme | Punkte nach der Art des Pakets, darunter die feste Abnahme für seinen Inhalt aus [AAA.md](AAA.md) und die Randfälle. Jeder Punkt nennt seinen Beleg: Test, Befehl oder Bild. |
| Tests | Datei und Name jedes neuen Tests und was er zeigt. Bei einem Fehler zuerst der Test, der ihn zeigt. |
| Grafik (`bereich:grafik`) | Zusätzlich: Vorbild und Maße in Metern, Budgets (Dreiecke, Kartengröße), Ansicht mit Befehl, Merkmal und Zielstufe nach `docs/GRAFIK.md`, was ausdrücklich noch nicht erreicht wird. |

Bei der Übernahme prüft das Werkzeug nur das Mindestmaß: alle sieben Abschnitte, drei Abnahmepunkte, eine Datei in Backticks oder als Link in Ausgangslage oder Umsetzung, ein Umsetzer, 1500 Zeichen. Beim Freigeben kommen Einstufung, geprüfter Stand und Belege dazu. Die Regeln stehen unter `paketStandard` und `einstufung` in `tools/agent.config.json`. Die Prüfung ersetzt das Urteil nicht. Ein Paket kann sie bestehen und trotzdem zu vage sein.

Ein bestehendes Paket wird mit `node tools/agent.js paket ausarbeiten N --datei paket.md` ausgearbeitet. Der Befehl ersetzt den Text des Issues und hängt den Wortlaut des Eigentümers als Zitat an. Mit `--bereit` wird aus einer Idee ein bereites Paket.

Ein Beispiel in voller Länge ist [#222](https://github.com/johanneswanzek/jettenburg/issues/222), ein älteres noch ohne Probelesung [#39](https://github.com/johanneswanzek/jettenburg/issues/39).

## Reif für bereit

Nur für die Leitung. Vorgabe des Eigentümers vom 22.12.2026: „Schau bitte dass der Leitungs agents die stories wirkling detailiert schreibt“. Anlass war eine Durchsicht von 15 bereiten Paketen: 14 hatten Lücken, an denen ein Umsetzer gescheitert wäre oder geraten hätte. Jede Frage unten steht für eine solche Lücke. Die Antwort gehört ins Paket, nicht in die Regeln.

| Frage vor `bereit` | So sah die Lücke aus |
|---|---|
| **Stimmt jede Aussage noch auf dem heutigen `main`?** Fundstellen, Zahlen und Verweise auf andere Pakete und PRs neu nachsehen. Was inzwischen gemergt ist, als vorhanden nennen, samt Funktion, die zu benutzen ist. | „Bis dahin `blockiert`“, obwohl die Voraussetzung längst lag (#212). „Legt #210 die Funktion zuerst an …“, sie war schon da (#221). |
| **Widerspricht sich etwas?** Jeden Punkt der Abnahme gegen Umsetzung, „Nicht Teil des Pakets“ und den heutigen Code halten. Gilt eine Grenze schon heute nicht, entsprechend einschränken. | „Kein Vogel näher als 6 m“ und „übrige Vögel wie heute“, heute fliegen zwei näher (#222). CI-Datei nicht ändern und im CI Node 24 ergänzen (#154). |
| **Sind alle Entscheidungen getroffen?** Kein „falls“, „zum Beispiel“ oder „die Ursache prüfen“ an einer Stelle, die den Bau bestimmt. Namen, Signaturen, Ort im Skript und Zahlen festlegen. Bei Form und Farbe Startwerte nennen. | Der Umbau hing an einer offenen Vermutung über die Ursache (#154). „Unregelmäßige Falten“ ohne Maße (#157). |
| **Prüft der Test wirklich das Neue?** Mit höchstens 4 Kernen baut das Spiel die sparsame Fassung. Die volle braucht `kerne: 8`, dazu die Qualität ausdrücklich setzen. Zu jedem Messwert den Ausgangswert und die Messvorschrift angeben. | Der Rauchtest hätte nur den Pfad ohne Rauch geprüft (#250). „`renderer.info`“ ohne Anleitung (#212). |
| **Lässt sich fertiger Code übernehmen?** Codeblöcke, Commits und Rechnungen vorher in einer Wegwerf-Kopie außerhalb des Repos ausprobieren und das Ergebnis hinschreiben, auch Konflikte und ihre Lösung. | `cherry-pick` lief in einen Konflikt, von dem nichts dastand (#212). |
| **Kann der Umsetzer es dort, wo er arbeitet?** Cloud-Container ohne Grafikkarte und ohne Windows, Aufrufe enden nach 10 Minuten. Fehlt etwas, den Weg zum Nachweis oder den Abbruch vorgeben. | Verlangt war eine Probe unter Windows (#154), ein Bau von 11 Minuten ohne Hinweis (#126). |
| **Wo stößt es mit anderen Paketen zusammen?** Offene Pakete und PRs mit denselben Stellen nennen und sagen, welche Seite bleibt. Dazu Eigenheiten der Datei wie Windows-Zeilenenden. | Zwei Pakete fügen an derselben Stelle in `index.html` ein Skript ein. |
| **Sind Modell und Umsetzer richtig gewählt?** Modell nach „Modell wählen“. Auf Sonnet `baumeister`, wenn Geometrie, Bewegung oder Zustand über mehrere Stellen zusammenpassen müssen. | Rocksaum und Wäsche standen auf `umsetzer` (#253, #157). |

**Probelesung.** Zuletzt bekommt der Subagent `probeleser` nur die Datei mit dem Text. Er läuft mit Modell und Aufwand der Umsetzer und nennt jede Stelle, an der er raten müsste. Jede Rückfrage im Text beantworten. Nach größeren Änderungen einmal wiederholen, höchstens zwei Runden. Bleibt danach etwas offen, bleibt das Paket `idee`.

**Fallen beim Schreiben.** Der GitHub-Zugang verändert Text, auch im Codeblock: Ein Ausrufezeichen vor einer eckigen Klammer verschwindet, `<` direkt vor einem Buchstaben kommt als `&lt;` zurück. In Unterschieden `<` durch `‹` ersetzen und im Holbefehl zurücksetzen (`sed 's/‹/</g'`), danach den Text aus dem Issue zurücklesen und probeweise anwenden. Ist das Paket schon vergeben, nach `paket ausarbeiten` mit `notiz --zu N` auf die Änderung hinweisen. `--ort` zählt ab 0.

Das Ergebnis der Probelesung steht als Zeile in der Ausgangslage, zum Beispiel: `Geprüft: main 1a2b3c4, Probelesung mit 3 Rückfragen, alle im Text beantwortet`. `paket neu` und `paket ausarbeiten` (mit `--bereit` oder an einem bereiten oder begonnenen Paket) lehnen ein Paket ohne diese Zeile ab, ebenso einen Punkt der Abnahme ohne Beleg und eine Datei in der Ausgangslage, die es nicht gibt. Lieber ein reifes Paket weniger als ein vages mehr.

## Vorschlag von ChatGPT

ChatGPT gestaltet, Claude setzt um (E-017). Ein Vorschlag benutzt dieselbe Vorlage und kommt als Issue mit `idee` und `ki:claude`. Beispiel: [#210](https://github.com/johanneswanzek/jettenburg/issues/210).

- **Themen:** Grafik, Atmosphäre, Spielmechaniken, Quests, Charaktere, Sounddesign, Arbeitsweise. Auch bestehende Grundannahmen dürfen fallen.
- **Weg:** Das ganze Spiel betrachten, mindestens drei unterschiedliche Lösungsansätze durchdenken, den besten ausarbeiten. Die verworfenen in je einem Satz nennen.
- **Größe:** Ein Vorschlag erfüllt das Mindestmaß für den Umfang (Abschnitt „Einstufung“) und nennt den AAA-Bereich, den er hebt. Die Tabelle füllt er als Vorschlag aus, die Leitung entscheidet.
- **Vorhaben:** Der Abschnitt „Ziel“ nennt das Vorhaben aus [ZIELE.md](ZIELE.md), dem der Vorschlag dient. Vorschläge ohne Bezug stellt die Leitung zurück.
- **Inhalt:** technische Umsetzung, betroffene Dateien und Funktionen, Gestaltungsvorgaben, Abnahme, Tests. Was nicht nachgesehen ist, steht als Annahme da.
- **Umsetzer:** `umsetzer` oder `baumeister`. ChatGPT programmiert nicht.
- **Zeile „Geprüft: …“:** weglassen. Die trägt nur die Leitung ein, nach ihrer Prüfung und der Probelesung.

Die Leitung von Claude bewertet jeden Vorschlag, bevor er bereit wird: Stimmen die Fundstellen? Trägt die Idee das Leitbild? Geht es einfacher oder besser? Was kostet es an Ladegröße und Bildrate? Wie steht es zu den laufenden Paketen?

## Wann ein Paket fertig ausgearbeitet ist

- Alle Fragen aus „Reif für bereit“ sind beantwortet, die Probelesung hat nichts Offenes.
- Die Einstufung stimmt: Umfang, Wirkung, Modell, Risiko.
- Alle sieben Abschnitte sind gefüllt. „Keine“ ist eine gültige Antwort, eine Lücke nicht.
- Jede Fundstelle ist nachgesehen, nicht vermutet.
- Jeder Punkt der Abnahme lässt sich mit Ja oder Nein beantworten.
- Ein Grafik-Paket nennt Ansicht, Merkmal und Zielstufe.
- Das Paket ergibt einen Pull Request und einen spielbaren Stand. Es darf mehrere Tage dauern.
- Offene Entscheidungen sind getroffen. Braucht es den Eigentümer, ist das Paket noch `idee` oder `blockiert` und es gibt eine Frage an ihn.
