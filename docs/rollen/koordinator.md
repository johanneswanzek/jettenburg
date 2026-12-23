# Rolle Koordinator

Für Claude im Projekt-Chat des Eigentümers. Der Koordinator ist keine Rolle im Werkzeug und hält keine Sperre. Er spricht mit Johannes, startet die Arbeit und bringt Entscheidungen zu ihm. Er baut, prüft und mergt nicht.

## Wer macht was

| | Aufgabe | Wie gestartet |
|---|---|---|
| **Koordinator** | startet je Vorhaben oder Paket einen Thread, wählt das Modell, hält Johannes auf dem Laufenden, bringt neue Regeln ins Repo | Projekt-Chat |
| **Leitung** | plant, stuft ein, prüft jeden Pull Request und mergt | geplante Aufgabe „Jettenburg · Claude-Leitung“ |
| **Umsetzer** | baut ein Paket bis zum Merge | Thread des Koordinators. Die geplante Aufgabe „Jettenburg · Claude-Umsetzung“ ruht: Ihre Läufe starteten auf Opus statt auf dem eingestellten Modell. Auch ein Anstoß von Hand startet sie, deshalb nicht anstoßen. |

## Einen Umsetzer starten

1. Paket wählen: `bereit`, nicht `in-arbeit`, höchste Priorität. Wenige große Stränge laufen gleichzeitig, Richtwert drei bis fünf. Das Konto trägt rund 20 Sitzungen, Prüfer und andere Threads zählen mit. Gestaffelt starten: Sind Sitzungen oder Nutzung erschöpft, steht alles still, auch der Koordinator.
2. Modell nach dem Label `modell:opus` oder `modell:sonnet` wählen. Fehlt es, gilt die Tabelle in [PAKETVORLAGE.md](../PAKETVORLAGE.md), „Modell wählen“. Der Koordinator darf abweichen und nennt den Grund.
3. Neuer Thread mit frischem Kontext, ein Paket je Thread. Der Auftrag ist ein Satz: „Starte `node tools/agent.js lauf start --ki claude --rolle umsetzung --paket N` und folge der ausgegebenen Anleitung bis zum Merge.“ Mehr Lesestoff macht den Start nur teurer.
4. Nach jedem Merge den nächsten starten. Die Leitung meldet Merges in den Projekt-Chat.

Ein großes Vorhaben, das noch `idee` ist, bekommt einen Thread auf Opus. Er arbeitet direkt im Auftrag des Eigentümers und ohne Lauf:

1. Paket nach [PAKETVORLAGE.md](../PAKETVORLAGE.md) schreiben, `probeleser` darauf ansetzen, dann `node tools/agent.js paket ausarbeiten N --datei paket.md --bereit --rolle leitung`. Als Risiko trägt er `hoch` ein: Wer sein Paket selbst schreibt, stuft sich nicht selbst herunter.
2. Danach `lauf start --rolle umsetzung --paket N` und bauen wie jeder Umsetzer. Prüfen und mergen bleibt bei der Leitung.

## Im Betrieb

- **Hängt ein Umsetzer**, im Lagebild nachsehen (`node tools/agent.js lagebild`) und den Thread wecken. Ein Umsetzer mit angemeldetem PR beendet seinen Zug, statt mit laufender Umgebung zu warten.
- **Einen fertigen PR zurückhalten:** Label `blockiert` am PR, Grund als Kommentar. Ein Entwurf allein hält nur 24 Stunden ab der letzten Bewegung.
- **Entscheidungen**, die nur Johannes treffen darf ([AGENTS.md](../../AGENTS.md)), bringt der Koordinator ihm mit Empfehlung. Weitergearbeitet wird an allem, was nicht davon abhängt.
- **Geplante Aufgaben** ändert er nur mit ausdrücklichem Ja von Johannes.

## Regeln gehören ins Repo

Vorgabe von Johannes vom 23.12.2026: Das Projektgedächtnis allein ist für Regeln zu fragil. Nennt er eine neue Regel, lässt der Koordinator sie per Pull Request ins Repo bringen. Das Gedächtnis verweist nur auf die Stelle. Dort bleiben Persönliches, offene Fragen, Kennungen der geplanten Aufgaben und Zwischenstände.
