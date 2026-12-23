## Was und warum

Kurz: Was ändert sich für die Spielerin, den Spieler oder für die Arbeit am Repo? Warum jetzt?

Closes #

## Umfang und Wirkung

Aus der Einstufung des Pakets: Was ist enthalten (Anzahl)? Welcher AAA-Bereich steigt von welcher auf welche Stufe, und womit ist jeder Punkt der Stufe belegt (`docs/AAA.md`)? `docs/STAND.md` ist angepasst. Bei Technik: welches Vorhaben wird frei?

## Geprüft

- [ ] `npm test` grün
- [ ] `npm run test:e2e` grün
- [ ] Neues Verhalten hat einen Test. Ein behobener Fehler hat einen Test, der ihn vorher zeigte.
- [ ] Sichtbare Änderung selbst angesehen (`node tools/schnappschuss.js … --qualitaet hoch`), Bild vorher und nachher unten, bei Grafik das Urteil des `bildrichter` je Merkmal nach `docs/GRAFIK.md`
- [ ] Neue Inhalte stehen mit Herkunft in `Quellen.txt`

## Risiko

Normal oder hoch wie im Paket, mit einem Satz Begründung. Stellt sich der Umbau als riskanter heraus, `pr anmelden N --risiko hoch`. Bei „hoch“ das Label `risiko:hoch` setzen: Dann liest die Leitung jede Zeile (`docs/ZUSAMMENARBEIT.md`, Abschnitt 5). Berührt der PR Spielstand, CI, Regeln oder Auslieferung, setzt `pr anmelden` das Label von selbst.

## Hinweise fürs Review

Worauf soll die Prüfung besonders achten? Was ist bewusst nicht Teil dieses PRs?

<!-- Zum Schluss in einer eigenen Zeile signieren: Gedankenstrich, Roboter, Name der KI. Ohne Signatur gilt der Text als Wort des Eigentümers. -->
