# Architektur

Jettenburg ist eine statische Seite ohne Build-Schritt. `index.html` lädt three.js und danach klassische Skripte, die sich einen globalen Namensraum teilen. Es gibt keine Module und keine Abhängigkeiten zur Laufzeit. GitHub Pages liefert das Wurzelverzeichnis von `main` aus.

## Ladereihenfolge

`index.html` bindet die Skripte in dieser Reihenfolge ein. Spätere Dateien benutzen Namen aus früheren. `tests/static/struktur.test.js` wacht darüber.

```
vendor/three.min.js
data/dorf.js  data/kataster.js
src/kollision.js  src/lichtstimmung.js  src/luft.js
src/welt.js
data/formen.js  data/werkstuecke.js   src/rauch.js  src/details.js
data/hand.js  data/koepfe.js   src/mimik.js  src/webtakt.js  src/leben.js  src/markttuch.js  src/licht.js
src/fassade.js  src/ort.js  src/siedlung.js  src/schwalbenflug.js  src/waeschetuch.js  src/alltag.js
data/schneider.js  data/kleider6.js   src/griffe.js  src/schritte.js  src/ballspiel.js  src/bewohner.js
src/auftragsdaten.js  src/auftrag.js  src/gruen.js  src/wegweiser.js  src/tagwerk.js  src/regie.js  src/spielstand.js  src/schnittstelle.js
src/spiel.js        ← baut die Welt auf und startet die Schleife
```

## Module in `src/`

| Datei | Aufgabe | Wichtige Namen |
|---|---|---|
| `kollision.js` | Kollision als reine Funktionen ohne DOM und three.js (auch im Unit-Test geladen): Weltgrenzen, Häuser, gedrehte Rechtecke, Schritt der Spielfigur | `GRENZEN` `inDerWelt` `baueHausTest` `trifftRechteck` `trifft` `schritt` |
| `lichtstimmung.js` | Lichtstimmungen als reine Daten, ohne DOM und three.js (auch im Unit-Test geladen) | `STIMMUNGEN` `stimmungAus` |
| `luft.js` | Dunst nach Blickrichtung und Tonwertkurve: ersetzt Shader-Bausteine von three.js, muss vor dem ersten Material laufen | `LUFTFARBE` |
| `welt.js` | Fundament: Kurzformen, Zufall, Szene, Licht, Texturen, Instanz-Zeichnen, Kollision, Gelände, Boden, Markt, Bewuchs | `T` `$` `V` `C` `rand` `tex` `file` `draw` `box` `here` `flush` `block` `intersects` `H` `onRoad` |
| `rauch.js` | Rauchfahnen über den Dächern: Bahn eines Partikels als reine Funktion (auch im Unit-Test geladen), Darstellung aller Quellen in einem Stapel. `atmosphere()` baut sie, `paint()` richtet sie nach `cull()` aus. Die sparsame Fassung bleibt ohne Rauch | `rauchProbe` `baueRauch` `richteRauch` |
| `details.js` | Gegenstände aus `MODELS` (Fass, Korb, Leiter), Werkstücke aus `WERKSTUECKE` in eigenen Metern, Atmosphäre, Feinschliff | `obj` `werkstueck` `objects` `details` `atmosphere` |
| `mimik.js` | Köpfe, Haare, Bärte, Gesichtsformen | `besetzeKopf` |
| `webtakt.js` | Lenes Arbeitstakt am Webstuhl als reine Funktion ohne DOM (auch im Unit-Test geladen): Fällt zwischen zwei Bildern ein Schlag? | `webtakt` |
| `leben.js` | Die sechs sprechenden Bewohner und ihr Tagesablauf | `resident` `duty` `villagers` |
| `markttuch.js` | Tuch über dem Brotstand: ein bewegtes Netz mit Böe, Nähten und Durchlicht. Die Form ist eine reine Funktion (auch im Unit-Test geladen) | `spanneMarkttuch` `tuchPunkt` `tuchRaster` |
| `licht.js` | Bildausgabe mit Kontaktschatten und Hintergrundunschärfe im Gespräch | `paint` `cull` |
| `fassade.js` | Alterung der Wände und Bleiglas als GLSL-Bausteine, ohne eigene Karten und Geometrie | `FASSADE` `BLEIGLAS` |
| `ort.js` | Karte der Sehenswürdigkeiten, Fassaden-Baukasten, die fünf Einzelbauten | `landmarks` `ortskern` `streetscape` |
| `siedlung.js` | Übrige Häuser aus Kataster-Umrissen samt Kollision | `siedlung` `hausTest` `einzelbau` |
| `schwalbenflug.js` | Flugbahn der Schwalben samt Ausweichen beim Glockenschlag, reine Funktion ohne DOM und three.js (auch im Unit-Test geladen) | `flugpose` `turmNummer` |
| `waeschetuch.js` | Form der Wäsche auf der Leine als reine Funktionen ohne DOM und three.js (auch im Unit-Test geladen): Höhe der Leine, Falten, Wind | `TUCH` `leinenhoehe` `tuchanlage` `tuchform` |
| `alltag.js` | Dorfplan, Wasser, Wirtshaus, Waschtag, Handwerk, Schwalben | `plot` `waterAt` `wirtschaft` |
| `griffe.js` · `schritte.js` | Hände für Nahaufnahmen, Kleidung am Skelett, Gangarten | `anziehen` `belebt` |
| `ballspiel.js` | Rechnung für das Ballspiel der Kinder als reine Funktionen ohne DOM und three.js (auch im Unit-Test geladen): Bahn des Balls, Wahl des Kindes, freie Strecke | `ballbahn` `waehleKind` `streckeFrei` |
| `bewohner.js` | Passanten, Kinder und Hühner ohne Sprechrolle, Ballspiel mit dem Spieler | `mehrLeben` `belebeDorf` `passantImWeg` `ballAngebot` `ballspielAus` |
| `auftragsdaten.js` | Die Aufträge als Tabelle (Stufen, Stationen, Hinweise, Abschlusstexte), ihre Ableitungen und die Gesprächsregel als reine Funktion ohne DOM | `AUFTRAEGE` `STUFEN` `KAPITEL` `PERSONEN` `PLAUDERN` `gespraechsSchritt` `folgeErreicht` |
| `auftrag.js` | Auftragssystem, Stationen samt Gegenständen, Hinweisrolle, Minikarte | `chapters` `questPeople` `errands` `GEGENSTAENDE` `questGoal` `interactSite` |
| `gruen.js` · `wegweiser.js` | Baumkronen, Wegweiser an Kreuzungen | `begruenen` `wegweiser` |
| `tagwerk.js` | Werkzeuge und Werkstücke, Wegfindung der Bewohner | `bereiteWege` `weg` `beiseite` |
| `regie.js` | Gesprächskamera, Weiterschalten der Aufträge, Auftragsbuch, Schritt der Spielfigur | `startFilm` `fulfill` `journal` `walkStep` |
| `spielstand.js` | Speicherform des Spielstands als reine Funktionen ohne DOM: packen, lesen, prüfen, migrieren | `STAND_SCHLUESSEL` `packeStand` `leseStand` `migriereStand` |
| `schnittstelle.js` | `window.jettenburg`: dünne Durchgriffe für Browser-Tests und `tools/schnappschuss.js`, nur zu deren Gebrauch, das Spiel ruft sie nie | `jettenburg.zustand()` `versetze` `personen` `auftraege` `orte` |
| `spiel.js` | Spielzustand, Klang, Dialoge, Anzeige, Eingabe, Schleife, Aufbau der Welt, Sichern und Fortsetzen | `player` `stage` `use` `line` `hud` `loop` `sichern` `setzeStand` |

## Daten in `data/`

Die [Werkstatt](../werkstatt/README.md) erzeugt alle acht Dateien aus dem Textbuch, dem Kartenausschnitt, den Modellvorlagen und den Blender-Skripten. Der Offline-Export folgt der Ladereihenfolge in `index.html`. **Nie vollständig lesen**: einzelne Dateien sind mehrere Megabyte groß. Für einen Blick genügt `head -c 600 data/dorf.js`. Der Nachbau lässt sich über Git-Objektkennungen vergleichen.

| Datei | Name | Inhalt |
|---|---|---|
| `dorf.js` | `D` | `people` (Bewohner mit Standorten), `lines` (Dialogzeilen als `[Sprecher, Text]`), `durations`, `talks` (Zwiegespräche), `tasks` (Auftragstexte), Kopfgeometrie |
| `kataster.js` | `KAT` | Gebäudeumrisse, Wege, Bäume, Bachläufe aus OpenStreetMap (ODbL) |
| `formen.js` | `MODELS` | Gegenstände und Laub von Poly Haven |
| `werkstuecke.js` | `WERKSTUECKE` | Werkstücke aus Blender mit eigenen PBR-Karten `werk_<key>_farbe`, `_normal` und `_orm` ([Bauanleitung](../werkstatt/blender/README.md)) |
| `schneider.js` · `kleider6.js` | `KLEID` | Körper, Kleidung, Skelette, Bewegungsdaten |
| `koepfe.js` · `hand.js` | `MH` · `HAND` | Kopf- und Handgeometrie nach MakeHuman |

## Regeln des Codes

- **Koordinaten**: X nach Osten, Z nach Süden, Y nach oben, Einheit Meter. Ursprung bei 9,1264° Ost und 48,502° Nord. Die Geländehöhe liefert `H(x, z)`. Begehbar ist der Bereich −224 < x < 228 und −184 < z < 347.
- **Zufall mit festem Startwert**: `rand()` in `welt.js` erzeugt bei jedem Start dieselbe Folge. Die Reihenfolge der Aufrufe bestimmt das Aussehen des ganzen Dorfs. Wer beim Aufbau einen `rand()`-Aufruf einfügt, verschiebt alles, was danach entsteht. Neue Inhalte bringen deshalb einen eigenen kleinen Generator mit (Beispiel am Anfang von `bewohner.js`) oder rechnen mit festen Formeln.
- **Zeichnen in Stapeln**: `draw`, `box`, `pole` und `beam` sammeln Instanzen je Geometrie und Material. `flush()` macht daraus wenige Draw Calls. Einzelne `Mesh`-Objekte nur, wo sich etwas bewegt.
- **Kollision**: `block()` meldet ein Hindernis an, `intersects(x, z, radius)` prüft dagegen und gegen die Häuser (`hausTest`). Entschieden wird die Kollision in `src/kollision.js`, `intersects()` und `walkStep()` reichen nur durch.
- **Assets**: Texturen lädt `tex('name')`, Klänge `sound('name')` und `effect('name')`. Den Ordner ergänzt `file()` nach Dateityp. Das Einzeldatei-Paket der Werkstatt (`window.bundle`) schlägt weiter über den bloßen Dateinamen nach.
- **Stimmen bei Bedarf**: Beim Betreten lädt `unlock()` nur Schritte, Rufe, Glocke, Holz und die Zeile, auf die der Auftrag wartet. Die übrigen Stimmen holt `hole('v'+i)` erst, wenn der Spieler vor einer Person steht, die Auftragsstufe wechselt oder in der Nähe ein Zwiegespräch bevorsteht, spätestens beim Sprechen. Der Text erscheint immer sofort, ein verspäteter Ton setzt ein, solange seine Zeile noch läuft.
- **Leistungsstufen**: `small` gilt für Handys und Rechner mit wenig Kernen und senkt Details. `adapt()` regelt die Auflösung nach der Bildrate. Jede neue Schönheit braucht eine sparsame Fassung für `small`.
- **Stil**: dichte, klassische Skripte mit `'use strict'`. Neue Dateien folgen dem Stil ihrer Nachbarn. Kommentare erklären das Warum.
- **Baumkronen**: `greenery()` setzt je Baum 440 Zweigkarten aus `MODELS.laub`. Der Stiel jeder Karte zeigt zur Kronenmitte, beleuchtet wird nach der Richtung des Zweigs (`leaf.onBeforeCompile` in `welt.js`). Das Laub würfelt mit eigener Folge je Baum, die gemeinsame Zufallsfolge läuft unverändert weiter. Volle Kronen mit Stammmodell stehen im Dorfkern, am Hollbach und am Ochsen, sonst jede vierte Karte, auf Geräten mit Fingerbedienung jede achte. Den Schatten wirft `laubSchatten` mit demselben Wind und demselben Ausschnitt (`LAUBSCHNITT`) wie das sichtbare Laub.
- **Fassaden**: `src/fassade.js` liefert zwei GLSL-Bausteine, die in Metern der Welt rechnen. `verwittert(farbe, ort, normale)` in `FASSADE` altert Wände: Wolken im Putz, Ausbesserungen, Laufspuren, Spritzwasser und Moos am Fuß. Die Normale kommt aus der Geometrie (Varying `wandNormale`), nicht aus Ableitungen. Bei `small` entfällt das feinste Rauschen. `scan()` in `ort.js` setzt es für die Stoffe `plastered_wall_04`, `sandstone_blocks_04` und `grey_plaster_02` ein, `siedlung.js` für den Putz der Katasterhäuser. `bleiglas(m)` in `BLEIGLAS` zeichnet die Rautenscheiben des Materials `panes` und blendet ihr Netz in der Ferne aus. Beide Bausteine enden mit einem Zeilenumbruch, sonst übersetzt der Shader nicht. `wandhoehe()` wiederholt den nahen Teil von `H(x, z)`: Wer das Gelände ändert, ändert beide Stellen.

## Ablauf eines Bildes

`loop()` in `spiel.js`: Zeit fortschreiben → Bewohner (`duty`) und Passanten (`belebeDorf`) → Bewegung der Spielfigur (`move`, `walkStep`) → Dialoge (`dialogue`) → Kamera im Gespräch (`shoot`) → Anzeige (`hud`, `miniKarte`) → Lautstärken (`volume`) → Bild (`paint`).

## Aufträge heute

Der Fortschritt ist eine Zahl: `stage` von 0 bis `finale`. Je Stufe gibt es entweder eine Person (`questPeople[stage]`) oder Stationen (`errands[stage]`).

| Stufe | Kapitel | Ziel | Auslöser |
|---|---|---|---|
| 0 | Der erste Laib | Agnes ansprechen | Gespräch |
| 1 | | Konrad das Brot bringen | Gespräch |
| 2 | | zu Agnes zurück | Gespräch |
| 3 | Minze am Hollbach | Elsbeth fragen | Gespräch |
| 4 | | drei Zweige pflücken | 3 Stationen |
| 5 | Der lose Keil | Lene fragen | Gespräch |
| 6 | | Veit um den Keil bitten | Gespräch |
| 7 | | Lene den Keil bringen | Gespräch |
| 8 | Durst im Ochsen | Krug füllen | 1 Station |
| 9 | | an drei Tischen ausschenken | 3 Stationen |
| 10 | | alles erfüllt | |

So greift es ineinander: Welche Person in welcher Stufe welche Zeile spricht und welche Stufe folgt, steht in der Tabelle `AUFTRAEGE` in `src/auftragsdaten.js`. `gespraechsSchritt()` entscheidet daraus, `use()` in `spiel.js` spricht die Zeile und merkt die nächste Stufe vor. `auftragsdaten.js` leitet `KAPITEL`, `PERSONEN` und `AUFGABEN` aus der Tabelle ab, `auftrag.js` übernimmt sie als `chapters`, `questPeople` und `D.tasks` und baut `errands` aus den Stufen mit Stationen. `fulfill()` in `regie.js` schaltet nach dem Gespräch weiter. `interactSite()` in `auftrag.js` erledigt Stationen. `questNotice()` zeigt die Hinweisrolle.

Eine Stufe kann mit `folge` einen Schlüssel tragen: `folgeErreicht(stage,schluessel)` sagt, ob sie abgeschlossen ist und die Welt sich deshalb ändert, heute der Platz am Wirtstisch (`'wirtstisch'`) und Lenes Webstuhl, dessen loser Keil nach der Reparatur nicht mehr nachklappert (`'webstuhl-fest'`). Ein Ziel in `near` darf statt einer Station eine eigene Funktion `tue` mitbringen, die `use()` aufruft: So setzt `hinsetzen()` den Zustand `sitz`, mit dem `move()` nur die Kamera auf die Bank führt, während die Spielfigur davor stehen bleibt.

Ebenso der Pass am Dorfbrunnen: Bleibt der Spieler bei den Kindern stehen, führt `game.mit` in `bewohner.js` von `'zumSpieler'` über `'amFuss'` nach `'zurueck'` (die Taste ruft `tue` aus `ballAngebot()`) oder `'holen'` (der Ball blieb liegen) und wieder zu `null`, sobald beide Kinder auf ihren Plätzen stehen. `ballspielAus()` bricht das bei Kartensprung und Neubeginn sofort ab.

**Bekannte Schulden**, jeweils als Issue erfasst:

- Kollision, Gesprächsregel und Spielstand sind ohne Browser testbar. Die Wegfindung der Bewohner (`bereiteWege()`), die Stationen und die Anmeldung der Hindernisse (`block()`) hängen noch an Renderer und DOM (Ziel Z-1).
- three.js r160 wird als klassisches Skript geladen. Diese Bauform ist abgekündigt.

## Licht

Alle Lichtwerte stehen an einer Stelle: `STIMMUNGEN` in `src/lichtstimmung.js`. Jede Stimmung hat dieselben Felder (Belichtung, Nebel, Sonne mit Farbe, Stärke und Versatz zum Spieler, Himmelslicht, Aufheller, Tönung der Himmelskugel und der Spiegelungen, Rauchfarbe, Weite der Schattenkamera). Der Versatz der Sonne bestimmt die Länge der Schatten, `spiel.js` führt die Sonne damit dem Spieler nach.

- **Wählen:** `?licht=abend` an der Adresse. Ohne Angabe, bei Unbekanntem und bei leerem Wert gilt `nachmittag`, die Stimmung vor der Einführung. `stimmungAus(location.search)` entscheidet beim Start. Es gibt zwei feste Stimmungen, keine Nacht und keinen Verlauf im Spiel. Der Spielstand speichert die Stimmung nicht.
- **Anwenden:** `setzeStimmung(name)` in `welt.js` überträgt eine Stimmung auf Renderer, Nebel, Sonne (samt Position über `stelleSonne()`, die auch `lightAt` in `spiel.js` nutzt, sodass der Wechsel ohne Bewegung wirkt; unbekannte Namen liefern `false`), Himmelslicht, Aufheller, Himmelskugel, die gemeinsame Spiegelungs-Tönung (`spiegelToenung`, gelesen von den Shadern für Wasser in `alltag.js` und Fensterglas in `ort.js`), die Richtung zur Sonne (`sonneRichtung`, gelesen vom Shader des Hollbachs für den Sonnenglanz) und die Rauchstoffe (`rauchStoffe`, eingetragen in `details.js`).
- **Himmelslicht:** `himmelslicht()` in `welt.js` rechnet aus der Himmelskugel und einer erdfarbenen Halbkugel darunter eine Umgebungskarte (`PMREMGenerator`) und setzt sie als `scene.environment`. Sie füllt die Schatten je nach Richtung und spiegelt sich in allen PBR-Stoffen. `spiel.js` ruft sie vor dem ersten Bild als Platzhalter auf (sonst werden alle Shader doppelt übersetzt, einmal ohne und einmal mit Umgebung) und noch einmal, sobald alle Texturen geladen sind. `setzeStimmung()` erneuert sie bei jedem Wechsel, ein wiederhergestellter WebGL-Kontext ebenfalls.
- **Dunst und Horizont:** `src/luft.js` ersetzt die Nebel-Bausteine `fog_*` von three.js. Die Farbe kommt aus `luftfarbe(Blickrichtung)`, warm zur Sonne und kühl von ihr weg, `scene.fog` liefert nur noch die Dichte (`nebelFarbe` wirkt im Bild nicht mehr). Der Shader der Himmelskugel in `welt.js` nutzt dieselbe Funktion für das Dunstband und drei Hügelketten, im Süden höher (die Alb). Die Sonnenrichtung wird beim Laden aus `?licht=` gelesen und bleibt bei `setzeStimmung()` stehen.
- **Tonwerte:** `CustomToneMapping` (AgX mit etwas mehr Kontrast) aus `src/luft.js` gilt mit und ohne Nachbearbeitung, also auch in der sparsamen Fassung.
- **Hintergrund im Gespräch:** `nahbildGewicht()` in `regie.js` ist im Nahbild (33°) 1, beim Verlassen fällt es über 0,42 s auf 0, sonst ist es 0. Bei positivem Gewicht ersetzt die Nachbearbeitung in `licht.js` den alten Filter durch zwölf feste Proben, die alles vor 0,35 m hinter dem Fokus auslassen. Abseits der Figur lesen sie verkleinerte Stufen (Mipmaps) des Bildes, die nur im Nahbild neu gerechnet werden. Alle Zugriffe auf das Bild nennen ihre Stufe deshalb ausdrücklich (`textureLod`). Die sparsame Fassung und die Automatik unter 80 % Auflösung behalten den alten Filter.
- **Ergänzen:** einen Eintrag in `STIMMUNGEN` mit allen Feldern anlegen und die Liste der Namen in `tests/unit/lichtstimmung.test.js` ergänzen. Der Test verlangt dieselben Felder und sichert die Werte des Standards einzeln zu.
- **Ansehen:** `node tools/schnappschuss.js --ort 2 --licht abend`. Browser-Test: `tests/e2e/licht.test.js`.

## Einen Auftrag hinzufügen

Ein Auftrag mit bekannten Gegenständen ist ein neuer Eintrag in `AUFTRAEGE` (`titel`, `lohn`, `stufen`). Jede Stufe hat `aufgabe` und `art`, ein Gespräch dazu `person` und `zeile`. Weitere Felder:

- `ort`: Name der Station im Wegweiser.
- `aktion`: Text der Schaltfläche an der Station.
- `hoehe`: Höhe der Markierung über dem Boden in Metern.
- `orte`: Liste der Stationen als `[x,z]`.
- `gegenstand`: Name aus `GEGENSTAENDE` in `src/auftrag.js`, falls die Station etwas zeigt.
- `danach`: `'weg'` (geerntet) oder `'da'` (abgestellt), Pflicht bei `gegenstand`.
- `hinweis`: Zeile unter dem Ziel, wenn diese Stufe beginnt.
- `glocke`: Zahl der Glockenschläge, wenn ein Gespräch zu dieser Stufe führt.

## Ein Gespräch in einem Auftrag ändern

1. In `AUFTRAEGE` (`src/auftragsdaten.js`) bei der Stufe `person` und `zeile` eintragen. Die Zeile muss in `D.lines` stehen und von dieser Person gesprochen werden.
2. `npm test` prüft Sprecher und Tondatei und vergleicht die Gesprächsregel mit der Vorgabe in `tests/unit/auftragsdaten.test.js`. Eine gewollte Änderung dort mit nachtragen.
3. `npm run test:e2e` spielt alle Aufträge durch.

## Spielstand

Der Fortschritt liegt im `localStorage` des Browsers unter dem Schlüssel `jettenburg.v1`, als ein JSON-Eintrag:

```json
{"v":1,"settings":{"silent":false,"music":39,"voice":90,"ambient":47,"score":"Haerten","quality":"auto"},
 "progress":{"stage":4,"done":[true,false,false],"player":{"x":-118.4,"z":96.8,"yaw":2.345,"pitch":-0.21}}}
```

- **Was gespeichert wird**: die Stufe, die erledigten Stationen der laufenden Stufe, Ort und Blick der Spielfigur, Ton an/aus, die drei Lautstärken, Musikstück und Bildqualität. Das Auftragsbuch ergibt sich aus der Stufe. `progress` fehlt, solange das Dorf nie betreten wurde.
- **Wann**: `sichern()` in `spiel.js` schreibt bei jedem Stufenwechsel (`fulfill`, `interactSite`), bei jeder erledigten Station, beim Pausieren, beim Verlassen der Seite, nach einer geänderten Einstellung und sonst alle 12 Sekunden Spielzeit. Geschrieben wird nur, wenn sich der Eintrag geändert hat.
- **Lesen**: `ladeStand()` läuft einmal beim Laden, nach dem Aufbau der Welt. `leseStand()` wirft nie. Fehlender oder beschädigter Eintrag und unsinnige Version ergeben einen Neustart. Passt nur ein Teil nicht mehr (Ort außerhalb der Welt oder inzwischen verbaut, Stationsliste mit falscher Länge, einzelne Einstellung), fällt nur dieser Teil auf seinen Anfangswert zurück.
- **Mitten im Gespräch**: Die Stufe schaltet erst nach dem Gespräch weiter (`fulfill`). Wer vorher neu lädt, steht wieder vor der Person und spricht sie erneut an.
- **Ohne `localStorage`** (privates Fenster, Sperre) bleibt `speicher` leer und das Spiel läuft ohne Speichern. Ein voller Speicher wird beim nächsten Anlass erneut versucht.
- **Mehrere Tabs**: Bei gleicher unterstützter Fassung gewinnt der zuletzt bespielte Tab. Erkennt ein laufender Tab vor dem Schreiben eine neuere Fassung, bleibt diese erhalten. Das Pausenmenü weist darauf hin. Nur ein für diesen Stand bestätigter Neubeginn ersetzt ihn. Ein Tab, der nur das Titelbild zeigt, schreibt nicht, wenn ein anderer seit seinem Laden gespeichert hat. Wird er dann doch betreten, liest er den neueren Stand zuerst ein (`standVeraltet`, `ladeStand`).
- **Stand einer neueren Fassung**: Ist `v` größer als die bekannte Fassung, meldet `leseStand()` `fremd` und deutet den Inhalt nicht. `sichern()` liest den Eintrag vor jedem nötigen Schreiben neu (`liesStand`) und lässt ihn stehen, wenn er fremd ist oder sich nicht lesen lässt. Auf dem Titelbild öffnet „Dorf betreten“ stattdessen die Rückfrage mit einem Hinweis. Aus dem fremden Stand gilt nichts: Ton, Lautstärken, Musikstück und Bildqualität bleiben, wie sie in diesem Tab zuletzt geladen oder eingestellt waren. Wer das Format ändert, erhöht deshalb immer die Fassung über `STAND_UMZUEGE`.
- **Fremden Stand ersetzen**: `frageNeustart()` merkt sich in `gewarnt` den Text, vor dem die Rückfrage warnt. `neuBeginnen()` ersetzt nur genau diesen, einmal und sofort. Hat sich der Eintrag seither geändert oder kam er erst dazu, fragt das Spiel erneut, bevor es etwas zurücksetzt.
- **Ende der Sperre**: Liegt wieder eine bekannte Fassung oder kein Eintrag vor, speichert ein laufender Tab weiter, sobald sich bei ihm etwas ändert. Was während der Sperre geschah, trägt er nicht von sich aus nach. Ein Tab auf dem Titelbild liest die bekannte Fassung beim Betreten ein.
- **Technische Grenze**: Prüfen und Schreiben sind zwei getrennte Zugriffe auf `localStorage`. Schreiben zwei Tabs im selben Augenblick, schützt die Prüfung nicht.
- **Neu beginnen** im Pausenmenü fragt nach und ruft `setzeStand(null)`. Dieselbe Funktion stellt auch einen geladenen Stand her. Die Einstellungen bleiben.
- **Kapitelzeile**: Die Zeile unter dem Spieltitel im Titelbild und im Pausenmenü folgt `stage` über `zeigeKapitel()`, aufgerufen aus `setzeStand()` und `pause()`.
- **Format ändern**: Versionsnummer `v` erhöhen, indem ein Umzug an `STAND_UMZUEGE` angehängt wird. Er hebt einen Eintrag der alten Version auf die neue. Neuer Spielzustand, der ein Neuladen überleben soll, gehört in `sichern()`, `setzeStand()` und `leseStand()` und bekommt einen Fall in `tests/unit/spielstand.test.js`. Ändert sich die Zählung der Stufen, braucht es einen Umzug.

## Hühner

Jedes Huhn in `bewohner.js` hat ein Feld `hof` (x, z): einen freien Platz neben einem Haus, den sich nahe Hühner teilen. `dorfStatistik()` liefert ihn als sechstes Feld, das siebte sagt, ob das Huhn flattert. Im Umkreis von 6 m um `hof` läuft es zu wechselnden Zielen, pickt und wartet. Kommt der Spieler näher als 2,2 m, flieht es 1,2 Sekunden flatternd, höchstens 7,8 m weit vom Hof weg. In `passantImWeg` zählen Hühner nicht mit.

## Eine Dialogzeile ergänzen (heutiger Weg)

1. Zeile an `D.lines` und Dauer in Sekunden an `D.durations` anhängen (`data/dorf.js`, am Dateiende).
2. Tondatei als `assets/audio/v<Index>.mp3` ablegen. Der Index ist die Position in `D.lines`.
3. Verwendung in `AUFTRAEGE` (`src/auftragsdaten.js`) oder `D.talks` eintragen.
4. `npm test` prüft, dass Sprecher, Dauer und Tondatei zueinander passen.

## Tests greifen so zu

Browser-Tests und `tools/schnappschuss.js` greifen nur über `window.jettenburg` (`src/schnittstelle.js`) ins Spiel, nie über dessen globale Namen. Die Schnittstelle ist nur für Tests und Werkzeuge da, liest die Namen erst beim Aufruf und liefert, mit Ausnahme von `tonspuren()` und `standWelt()` (Verweise für Aufrufe in der Seite), einfache Daten. Ein statischer Test in `tests/static/struktur.test.js` meldet jeden direkten Zugriff. Mehr dazu in [TESTEN.md](TESTEN.md). Die Funktionen:

- `zustand()`: flacher Überblick (Stufe, Gespräch, Kamerafahrt, Kapitel, Ort und Blick, Spielzeit, stumm, Hinweis, Stationen, Schlusstext, ob der Spieler am Wirtstisch sitzt, Höhe der Kamera über dem Boden).
- `versetze({x,z,yaw,pitch})`: setzt die übergebenen Felder der Spielfigur. `spule(s)`: lässt Spielzeit verstreichen.
- `personen()`: Name und Ort der Bewohner. `nah()`: das aktuelle Gegenüber oder `null`. `gegenueber(i)`: ob Person `i` das Gegenüber ist.
- `stelleVorPerson(i)`, `stelleVorStation()`: stellen die Figur vor eine Person oder die nächste offene Station. `offeneStationen()`, `stationBereit()`: Stand der Stationen.
- `benutze()`: wie die Aktionstaste. `ueberspringe()`: beendet Vertonung und Kamerafahrt. `gespraech()`: Gesprächsstand. `bankTon()`: wie oft die Bank geknarrt hat. `webstuhl()`: ob der Keil sitzt, dazu die gezählten Anschläge und Nachschläge an Lenes Webstuhl. `steheFest()`: ob die Spielfigur in einem Hindernis steht.
- `auftraege()`: Aufgabentexte, Personen, Kapitel und Stationen je Stufe. `stationenSichtbar()`: Sichtbarkeit der Werkstücke.
- `erreichbar()`: Flutfüllung vom Startpunkt aus. Je Ziel (Station, Person, Sehenswürdigkeit) der Abstand zur nächsten zu Fuß erreichten Stelle, je Figur, ob sie in einem Hindernis steht. Rechnet ein bis zwei Sekunden.
- `kamerabild()`: Ort, Blick und Bildwinkel der Kamera, Fokus, Weg des letzten Bildes (`nachbearbeitung` oder `direkt`), Puffergröße, dazu Fokus und Nahbild-Gewicht, mit denen die Nachbearbeitung lief.
- `orte()`: Sehenswürdigkeiten mit Ort und Hindernis-Prüfung. `besuche(i)`: springt zu einem Ort. `foto(an)`: Fotomodus. `statistik()`: ob Statisten angelegt sind.
- `rauchbild()`: Mündungen der Rauchquellen, Zahl der gezeichneten Partikel (0 in der sparsamen Fassung) und Werte des hintersten und des vordersten.
- `huehner()`: je Huhn Ort, Hof, ob es flattert, und ob an seiner Stelle ein Mensch den Weg sperrt. `belebe(s)`: rechnet das Treiben der Statisten um `s` Sekunden weiter, ohne Bilder. `rechne(s)`: ebenso, samt Spieluhr und Bewohnern.
- `laufwasser()`: Mündung, Auftreffpunkt sowie Außenradius und Stärke der ersten Welle am Laufbrunnen, in Metern des Brunnens.
- `kinder()`: die beiden Kinderspiele mit Ort, Runden, Lage der Kinder und des Balls, Bodenhöhe unter dem Ball, `mit` (Abschnitt des Spiels mit dem Spieler) und `zusammen` (Pässe des Spielers).
- `markttuch()`: Zahl der bewegten Tücher, Dreiecke, die zwei Bindepunkte und die Mitte des Saums, gelesen aus dem gezeichneten Netz.
- `standSchluessel()`, `standWelt()`: Schlüssel und Weltangaben des Spielstands. `tonspuren()`: die Audioelemente.
