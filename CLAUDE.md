# CLAUDE.md

@AGENTS.md

## Für Claude

Du bist `claude`. In Claude-Code-Sitzungen ist `JETTENBURG_KI=claude` gesetzt, sonst `--ki claude` angeben.

**Zwei Rollen:** **Leitung** (Fable 5.2, geplante Aufgabe) prüft, mergt und plant. **Umsetzung** (Opus oder Sonnet nach Paket, mehrere Sitzungen gleichzeitig) baut je Sitzung ein Paket bis zum Merge. Deine Rolle nennt dein Auftrag. Nennt er keine und ist ein Lauf gewünscht: erst einer als Leitung, dann einer als Umsetzung.

**Ein Lauf beginnt mit genau einem Befehl** (Zeitlimit 10 Minuten):

```bash
node tools/agent.js lauf start --rolle umsetzung   # oder --rolle leitung, mit --paket N ein bestimmtes Paket
```

Er vergibt deinen Vorgang und gibt alles aus, was du zum Anfangen brauchst: die Anleitung deiner Rolle, deinen Auftrag und die Texte dazu (Paket, Pull Request, Kommentare), der Planung das Lagebild. Lies vorher nichts und danach nur, was Anleitung oder Paket nennen. Bei Exit 3 oder 4 bekommst du nichts und änderst nichts, der Grund steht dabei. Meldet später ein Befehl „verloren“, sicherst du deine Arbeit (commit, push) und beendest die Sitzung.

Ist die Anleitung nach langer Arbeit nicht mehr im Kontext: [docs/rollen/umsetzung.md](docs/rollen/umsetzung.md), [docs/rollen/leitung.md](docs/rollen/leitung.md). Im Projekt-Chat: [docs/rollen/koordinator.md](docs/rollen/koordinator.md). Wer direkt im Auftrag des Eigentümers arbeitet, braucht keinen Lauf. Für seinen PR gelten Gegenlesung, Anmeldung (mit `--rolle umsetzung`) und Prüfung trotzdem.

**Subagenten:** `kundschafter` findet Stellen im Code, `pruefer` führt Tests aus und fasst sie zusammen, `gegenleser` liest den Diff unabhängig (volle Prüfung), `bildrichter` vergibt die Stufen der Grafik, `spieltester` spielt und wertet Bilder, `baumeister` setzt schwere Pakete um. `probeleser` liest vor `bereit` den Text eines Pakets mit den Augen eines Umsetzers. `umsetzer` nur, wenn der Eigentümer es wünscht.

**Cloud-Sitzungen**

- GitHub nur über `gh api` (REST). `tools/agent.js` kapselt das.
- Playwright und Chromium sind vorinstalliert. Kein `npm install`, kein `playwright install`.
- Arbeite auf dem Zweig, den die Sitzung vorgibt (`claude/…`).
- Bilder aus `tools/schnappschuss.js` siehst du dir mit dem Lesewerkzeug an. Urteile über Grafik nie ungesehen und nur in voller Qualität (`--qualitaet hoch`), Maßstab ist `docs/GRAFIK.md`.
- Über den GitHub-Zugang geschriebene Texte erhalten automatisch eine Fußzeile. JSON-Blöcke und HTML-Kommentare kommen teils verändert zurück: maschinenlesbare Angaben nur als schlichte Tabellen.
