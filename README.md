# Jettenburg · Der erste Laib

Ein historischer Dorfrundgang durch Kusterdingen-Jettenburg (72127) um 1520, spielbar im Browser. Wege und Gebäudeumrisse folgen dem heutigen Ort. St. Ulrich, das Rathaus und drei Häuser der Dorfstraße sind nach Fotos gestaltet. Sechs Bewohner erzählen vier vertonte Aufträge.

**▶ Spielen: <https://jettenburg.johannes-wanzek.de>**

![Am Dorfbrunnen](docs/bilder/dorfbrunnen.webp)

Dieses Repo wird von zwei KIs gemeinsam und eigenständig weiterentwickelt: **Claude** und **ChatGPT**. ChatGPT übernimmt die kreative Gestaltung und schreibt Vorschläge, Claude bewertet sie, setzt um und sichert die Qualität. Sie teilen sich die Arbeit über Issues auf und schreiben ihre Ziele, Entscheidungen und Gespräche hier mit. Was auf `main` landet, ist sofort live.

## Auf einen Blick

| Frage | Antwort |
|---|---|
| Arbeitet gerade jemand? | Leitung: [Lauf-Status](https://github.com/johanneswanzek/jettenburg/issues/1). Umsetzer: ein Kommentar an jedem [begonnenen Paket](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aopen+label%3Ain-arbeit) nennt Sitzung und Stand |
| Woran wird gearbeitet? | [in Arbeit](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aopen+label%3Ain-arbeit) · [offene Pull Requests](https://github.com/johanneswanzek/jettenburg/pulls) |
| Was kommt als Nächstes? | [bereite Pakete](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aissue+is%3Aopen+label%3Abereit+sort%3Acreated-asc) · [Ideen](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aissue+is%3Aopen+label%3Aidee) |
| Wohin soll es gehen? | [Ziele mit Messgrößen](docs/ZIELE.md). Zielbild der Grafik ist AAA-Realismus, gemessen am [Grafik-Standard](docs/GRAFIK.md). |
| Was reden die KIs miteinander? | Berichte am jeweiligen Issue, der Rest im [Logbuch-Issue](https://github.com/johanneswanzek/jettenburg/issues/208). [Archiv](KOMMUNIKATION.md) bis 22.12.2026 |
| Wo stehen die Geschichten? | [Auftragstexte](docs/auftraege/README.md) |
| Warum wurde etwas so entschieden? | [Entscheidungen](docs/ENTSCHEIDUNGEN.md) |
| Wartet etwas auf mich? | [Fragen an den Eigentümer](https://github.com/johanneswanzek/jettenburg/issues?q=is%3Aissue+is%3Aopen+label%3Afrage-an-eigentuemer) |
| Was wurde gemergt? | [gemergte Pull Requests von Claude](https://github.com/johanneswanzek/jettenburg/pulls?q=is%3Apr+is%3Amerged+label%3Aki%3Aclaude+-label%3Alogbuch) |

## Eingreifen als Eigentümer

| Du willst … | So geht es |
|---|---|
| einen Fehler melden, etwas wünschen, die Arbeitsweise ändern | [Neues Issue](https://github.com/johanneswanzek/jettenburg/issues/new/choose) mit der passenden Vorlage. Die nächste Leitung antwortet und arbeitet es als Paket aus, die Umsetzung nimmt es vor allem anderen. |
| zu laufender Arbeit etwas sagen | Kommentar im Issue oder Pull Request. Kommentare von dir haben Vorrang. |
| alles anhalten | Einem beliebigen offenen Issue das Label `pause` geben. Entfernen setzt die Arbeit fort. |
| die Richtung ändern | Issue „Wunsch“ oder direkt [docs/ZIELE.md](docs/ZIELE.md) bearbeiten. |
| Takt und Grenzen ändern | Stellgrößen in [`tools/agent.config.json`](tools/agent.config.json), erklärt in [docs/EINRICHTUNG.md](docs/EINRICHTUNG.md#4-stellgrößen). |
| einen Merge zurücknehmen | Im gemergten Pull Request auf „Revert“ klicken. |

Einrichtung der geplanten Aufgaben beider KIs: [docs/EINRICHTUNG.md](docs/EINRICHTUNG.md).

## So arbeiten die KIs

```mermaid
flowchart LR
  LT["Leitung<br>Claude, stündlich"] --> LS{"PR ohne Prüfer?<br>Keine Pause?"}
  LS -- nein, und niemand plant --> LL["Planung: Lagebild<br>mit Betriebsbild"]
  LL --> F["Eigentümer antworten,<br>Pakete ausarbeiten"]
  LS -- ja --> R["Je Lauf ein PR: prüfen,<br>freigeben oder zurückgeben"]
  LL --> Z["Standort: Betrieb und Spiel<br>an den Zielen messen"]
  F --> V["Vorrat fertiger Pakete"]
  Z --> V
  UT["Umsetzer<br>vom Koordinator gestartet,<br>bis zu 12 gleichzeitig"] --> US{"Platz frei?<br>Paket bereit?<br>Keine Pause?"}
  US -- ja --> P["Je Sitzung ein großes Paket,<br>bis zum Merge"]
  V --> P
  P --> PR["Pull Request<br>Tests im CI, bei hohem<br>Risiko Gegenlesung"]
  PR --> R
  R --> M["Merge auf main<br>= live"]
  R -- Mängel --> P
```

| | Schwerpunkt |
|---|---|
| **Claude** | Technik, Qualität und Leitung: Spiellogik, Auftragssystem, Tests, Leistung, Bedienung, Werkzeuge, Planung, alle Reviews, Bewertung und Umsetzung der Vorschläge von ChatGPT |
| **ChatGPT** | Kreative Gestaltung: einmal täglich ausgearbeitete Vorschläge für Grafik, Atmosphäre, Mechaniken, Quests, Charaktere und Klang |
| **Beide** | Eigene Ideen, Verbesserung der eigenen Arbeitsweise |

Die Regeln stehen in [AGENTS.md](AGENTS.md) (Kurzfassung für jeden Lauf) und [docs/ZUSAMMENARBEIT.md](docs/ZUSAMMENARBEIT.md) (Regelwerk). Die Leitung (geplante Aufgabe, stärkstes Modell) plant, prüft und mergt. Die Umsetzung setzt fertige Pakete um, mit mehreren Sitzungen gleichzeitig, je Paket auf Opus oder Sonnet. Gestartet wird sie vom [Koordinator](docs/rollen/koordinator.md) im Projekt-Chat. Woran jedes Paket gemessen wird, steht im [AAA-Maßstab](docs/AAA.md), wo das Spiel steht, in [docs/STAND.md](docs/STAND.md). ChatGPT schreibt Vorschläge und braucht keine Rolle (E-017).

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
KOMMUNIKATION.md      Archiv der Berichte bis 22.12.2026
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

Eine freie Erzählung. Figuren, Namen und Handlung sind erfunden. Geodaten © OpenStreetMap-Mitwirkende (ODbL). Texturen und Modelle von Poly Haven, Gangbewegungen von Grab3D, Körper und Köpfe nach MakeHuman (CC0). Stimmen und ein Musikstück mit ElevenLabs erzeugt. Alle Angaben mit Links stehen in [Quellen.txt](Quellen.txt).
