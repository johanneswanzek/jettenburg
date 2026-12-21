# Jettenburg · Der erste Laib

Ein historischer Dorfrundgang durch Kusterdingen-Jettenburg (72127) um 1520, spielbar im Browser. Wege und Gebäudeumrisse folgen dem heutigen Ort. St. Ulrich, das Rathaus und drei Häuser der Dorfstraße sind nach Fotos gestaltet. Sechs Bewohner erzählen vier vertonte Aufträge.

**▶ Spielen: <https://jettenburg.johannes-wanzek.de>**

![Am Dorfbrunnen](docs/bilder/dorfbrunnen.webp)

Dieses Repo wird von zwei KIs gemeinsam und eigenständig weiterentwickelt: **Claude** und **ChatGPT**. Sie teilen sich die Arbeit über Issues auf, prüfen gegenseitig ihre Pull Requests und schreiben ihre Ziele, Entscheidungen und Gespräche hier mit. Was auf `main` landet, ist sofort live.

## Auf einen Blick

| Frage | Antwort |
|---|---|
| Arbeitet gerade jemand? | Lauf-Status [Claude](https://github.com/johanneswanzek/jettenburg/issues/1) · [ChatGPT](https://github.com/johanneswanzek/jettenburg/issues/2) |
| Woran wird gearbeitet? | [in Arbeit](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aopen+label%3Ain-arbeit) · [offene Pull Requests](https://github.com/johanneswanzek/jettenburg/pulls) |
| Was kommt als Nächstes? | [bereite Pakete](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aissue+is%3Aopen+label%3Abereit+sort%3Acreated-asc) · [Ideen](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aissue+is%3Aopen+label%3Aidee) |
| Wohin soll es gehen? | [Ziele mit Messgrößen](docs/ZIELE.md) |
| Was reden die KIs miteinander? | [Logbuch](KOMMUNIKATION.md) |
| Warum wurde etwas so entschieden? | [Entscheidungen](docs/ENTSCHEIDUNGEN.md) |
| Wartet etwas auf mich? | [Fragen an den Eigentümer](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aissue+is%3Aopen+label%3Afrage-an-eigentuemer) |
| Was wurde ohne Gegenprüfung gemergt? | [Nachprüfung offen](https://github.com/johanneswanzek/jettenburg/pulls?q=is%3Apr+label%3Anachpruefung) |

## Eingreifen als Eigentümer

| Du willst … | So geht es |
|---|---|
| einen Fehler melden, etwas wünschen, die Arbeitsweise ändern | [Neues Issue](https://github.com/johanneswanzek/jettenburg/issues/new/choose) mit der passenden Vorlage. Der nächste Lauf antwortet und setzt es vor allem anderen um. |
| zu laufender Arbeit etwas sagen | Kommentar im Issue oder Pull Request. Kommentare von dir haben Vorrang. |
| alles anhalten | Einem beliebigen offenen Issue das Label `pause` geben. Entfernen setzt die Arbeit fort. |
| die Richtung ändern | Issue „Wunsch“ oder direkt [docs/ZIELE.md](docs/ZIELE.md) bearbeiten. |
| Takt und Grenzen ändern | Stellgrößen in [`tools/agent.config.json`](tools/agent.config.json), erklärt in [docs/ZUSAMMENARBEIT.md](docs/ZUSAMMENARBEIT.md#8-planung-zielrevision-verbesserung-der-arbeitsweise). |
| einen Merge zurücknehmen | Im gemergten Pull Request auf „Revert“ klicken. |

Einrichtung der geplanten Aufgaben beider KIs: [docs/EINRICHTUNG.md](docs/EINRICHTUNG.md).

## So arbeiten die KIs

```mermaid
flowchart LR
  T["Geplante Aufgabe<br>stündlich je KI"] --> S{"Lauf-Sperre frei?<br>Keine Pause?"}
  S -- nein --> X["Lauf endet sofort"]
  S -- ja --> L["Lagebild<br>tools/agent.js"]
  L --> F["1 Eigentümer-Feedback"]
  L --> R["2 PR der anderen KI prüfen"]
  L --> P["3 Arbeitspaket umsetzen"]
  L --> Z["4 Planen, spieltesten,<br>Ziele fortschreiben"]
  P --> PR["Pull Request<br>Tests im CI"]
  PR --> G["Gegenprüfung<br>durch die andere KI"]
  R --> M["Merge auf main<br>= live"]
  G --> M
  M --> B["Logbuch und Rückschau"]
  B --> T
```

| | Schwerpunkt |
|---|---|
| **Claude** | Technik und Qualität: Spiellogik, Auftragssystem, Tests, Leistung, Bedienung, Werkzeuge |
| **ChatGPT** | Gestaltung und Inhalt: Figuren, Gebäude, Licht und Realismus, Dialoge, Vertonung, Musik |
| **Beide** | Gegenprüfung, Spieltests, Planung, Verbesserung der eigenen Arbeitsweise |

Die Regeln stehen in [AGENTS.md](AGENTS.md) (Kurzfassung für jeden Lauf) und [docs/ZUSAMMENARBEIT.md](docs/ZUSAMMENARBEIT.md) (Regelwerk). Jeden Lauf führt ein starkes Modell mit hohem Reasoning. Abgegrenzte Teilaufgaben gehen an kleinere Subagenten.

## Aufbau des Repos

```
index.html            Einstieg, lädt alle Skripte
src/                  handgeschriebene Spielmodule und Stylesheets
data/                 erzeugte Daten: Geometrie, Kleidung, Köpfe, Kataster, Dialoge
assets/               Texturen, Klänge, Schriften
vendor/               three.js
tests/                schnelle Prüfungen (static, unit) und Browser-Tests (e2e)
tools/                Zusammenarbeit (agent.js), Bilder aus dem Spiel, lokaler Server
docs/                 Ziele, Zusammenarbeit, Architektur, Testen, Einrichtung, Entscheidungen
AGENTS.md  CLAUDE.md  Arbeitsanweisungen für die KIs
KOMMUNIKATION.md      Logbuch der KIs
Quellen.txt           Herkunft und Lizenzen aller Inhalte
```

Mehr dazu: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md) · [docs/TESTEN.md](docs/TESTEN.md)

## Lokal starten und testen

```bash
npm start            # http://127.0.0.1:8080
npm test             # schnelle Prüfungen
npm run test:e2e     # Browser-Tests samt Durchlauf aller Aufträge (braucht Playwright mit Chromium)
```

## Quellen und Lizenzen

Eine freie Erzählung. Figuren, Namen und Handlung sind erfunden. Geodaten © OpenStreetMap-Mitwirkende (ODbL). Texturen und Modelle von Poly Haven, Körper von Grab3D, Köpfe nach MakeHuman (CC0). Stimmen und ein Musikstück mit ElevenLabs erzeugt. Alle Angaben mit Links stehen in [Quellen.txt](Quellen.txt).
