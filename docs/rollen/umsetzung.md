# Rolle Umsetzung

`lauf start --rolle umsetzung` gibt diesen Text und dein Paket aus. Mehr musst du vor dem Bauen nicht lesen, außer die Ausgabe oder das Paket nennt es. Endet die Ausgabe nicht mit „===== ENDE DER AUSGABE =====“, wurde sie abgeschnitten: Rest nachlesen. Hintergrund: `docs/ZUSAMMENARBEIT.md`.

Ein Umsetzer, ein Vorgang, eine Sitzung, bis zum Merge. Das Paket ist dein Auftrag, du baust nichts dazu. Du planst nicht, gibst nichts frei und mergst nicht. N ist im Folgenden die Nummer deines Vorgangs.

1. **Beginnen.** Nennt `lauf start` unter „Vor dem Bauen“ einen weiteren freien Vorgang, zuerst „Jettenburg · Claude-Umsetzung“ einmal anstoßen (`fire_trigger`). Setzt du einen bestehenden Zweig fort, mischst du als Erstes `origin/main` ein. Ein älterer Zweig enthält ein älteres Werkzeug. Meldet ein Befehl dabei „verloren“: einmischen, dann `lauf puls`. Gelingt er, weiterarbeiten.
2. **Text reicht nicht?** Nicht raten: `paket abgeben N --grund "…"`, Sitzung beenden. Was nicht zum Paket gehört, wird eine Idee: `paket neu "Titel" --idee --text "…"`.
3. **Bauen.** Zuerst den Skill `ponytail` laden (`.claude/skills/ponytail/SKILL.md`): die kleinste Lösung, die das Paket ganz erfüllt. Das Paket hat Vorrang. Der Test kommt vor der Änderung. Nennt der Abschnitt „Umsetzer“ `baumeister`, gibst du Nummer und vollständigen Text an diesen Subagenten und prüfst sein Ergebnis. Sonst setzt du selbst um. Andere arbeiten gleichzeitig, auch an denselben Dateien. Konflikte löst du beim Einmischen von `origin/main` und prüfst, dass auch die Änderung des anderen noch wirkt. `docs/ENTSCHEIDUNGEN.md` fasst du nie an.
4. **Prüfen.** Abnahme Punkt für Punkt, `npm test` und `npm run test:e2e` grün, Sichtbares mit `node tools/schnappschuss.js` ansehen (`docs/GRAFIK.md`). Tests nie abschwächen. Vor dem Push `origin/main` einmischen und `lauf puls --paket N`: Exit 3 oder 4 heißt Arbeit sichern (commit, push) und aufhören.
5. **Pull Request.** Pushen, PR öffnen (`.github/pull_request_template.md`, `Closes #N` nur bei einem Paket, bei Grafik Vorher, Nachher und Stufen, signiert), mit `subscribe_pr_activity` abonnieren. `gegenleser` auf genau diesen Commit ansetzen, Mängel beheben, Befund festhalten: `pr gegenlesung <PR> --stand <Commit> --text "…"`. Erst danach `pr anmelden <PR>`.
6. **Anstoßen**, je einmal: erst „Jettenburg · Claude-Leitung“, dann „Jettenburg · Claude-Umsetzung“, wenn `pr anmelden` einen freien Vorgang nennt.
7. **Auf das Urteil warten.** Wecker mit `send_later` (1, 2, 4 Stunden), Zug beenden. Kein `lauf ende`, keine Schleife, kein `sleep`. Beim dritten Wecker ohne Urteil die Leitung noch einmal anstoßen.
8. **Nacharbeit** bei Änderungswünschen, rotem CI oder Konflikt: zuerst `lauf puls --paket N` (Exit 3: ein anderer hat übernommen, aufhören), nachbessern, weiter bei 4.
9. **Beenden**, wenn der PR gemergt oder geschlossen ist: `notiz "Betreff" --zu N --text "Getan: … Offen: …"`, dann `lauf ende --paket N`. Kein zweites Paket in derselben Sitzung.

Alle Befehle ohne Programm laufen über `node tools/agent.js`. Lehnt das Werkzeug ab, gilt der genannte Grund. Antwortet GitHub nicht: einmal wiederholen, dann Arbeit sichern und beenden.
