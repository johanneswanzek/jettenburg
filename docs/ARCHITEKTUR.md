# Architektur

Jettenburg ist eine statische Seite ohne Build-Schritt. `index.html` lädt three.js und die Daten als klassische Skripte und startet danach das Spiel als ES-Module. GitHub Pages liefert das Wurzelverzeichnis von `main` aus.

## Ladereihenfolge und Module

Zuerst laufen `vendor/three.min.js` und die Dateien aus `data/`. Ihre Namen (`THREE`, `D`, `KAT` und so weiter) sind überall sichtbar. Alles in `src/` sind Module mit einem Einstieg, `src/spiel.js`, das die Welt aufbaut und die Schleife startet. An `window` hängt daraus nur `jettenburg`.

- **Reihenfolge.** Die Module tun schon beim Laden etwas und ziehen dabei Zufallszahlen. Deshalb importiert jedes zuerst seinen Vorgänger (`import './vorgaenger.js';`), und der Browser führt sie immer in derselben Folge aus. Diese erste Zeile nicht umsortieren. Reine Rechenmodule ohne Importe (`src/kollision.js` und ähnliche) stehen nicht in der Kette. Rückbezüge auf spätere Module sind erlaubt, solange der Name erst zur Laufzeit gebraucht wird.
- **Importe pflegt ein Werkzeug.** `node tools/importe.js` nennt fehlende und überflüssige Importe, `--nachziehen` ergänzt fehlende Importe und Exporte und schreibt die Zeilen `modulepreload` in `index.html` neu. `npm test` prüft dasselbe. Nach dem Einmischen von `main` einmal aufrufen. Schreibweise: `import {a,b} from './x.js';` und am Ende `export {a,b};`, je in einer Zeile.
- **Neues Modul.** Datei in `src/` mit `'use strict';` und Kopfzeile, Exporte am Ende, dann `node tools/importe.js --nachziehen`. In `index.html` ist von Hand nichts einzutragen.
- **Fremde Variablen setzen.** Eine importierte Variable lässt sich nur lesen. Wer sie ändert, ruft den Setter des Moduls auf, dem sie gehört: `setzeSpiel.stage(4)`, `setzeWelt.seed(7)`.
- **Namen sind im ganzen Spiel eindeutig.** Die Einzeldatei-Fassung (`werkstatt/offline.js`) fügt die Module wieder zu gewöhnlichen Skripten zusammen, weil der Browser Module nicht aus einer Datei lädt.
- **three.js** ist r188 aus dem npm-Paket, gebündelt zu einem klassischen Skript, weil three selbst keines mehr mitliefert und die Einzeldatei-Fassung eines braucht. Nachbauen in einem leeren Ordner: `npm i three@0.188.0 esbuild`, `echo "export * from 'three';" > eintrag.mjs`, `npx esbuild eintrag.mjs --bundle --format=iife --global-name=THREE --minify --legal-comments=inline --outfile=three.min.js`. Ein Lader kommt als weitere Zeile in `eintrag.mjs` dazu. `tests/e2e/shader.test.js` zeigt nach einem Wechsel der Fassung, welcher Eingriff in einen Shader nicht mehr trifft.
- **`tools/quelltext.min.js`** (nur für `tools/importe.js`) entsteht genauso aus `export {parse} from 'acorn'; export {analyze} from 'eslint-scope';` mit `--platform=node --format=cjs`, acorn 8.19.2 und eslint-scope 9.1.3.

Was ein Modul tut und welche Namen andere daraus benutzen, steht in seiner zweiten Zeile. Eine Liste hier gibt es mit Absicht nicht: An einer gemeinsamen Tabelle gerieten gleichzeitige Pull Requests immer wieder in Konflikt. Der Überblick über alle Module:

```bash
awk 'FNR==2 {print FILENAME ": " $0}' src/*.js
```

## Laden vor und nach dem Startknopf

Vor dem Startknopf lädt nur, was das erste Bild braucht: Code, Skripte aus `data/`, der Himmel und von jeder Karte die kleine Fassung aus `assets/klein/` (höchstens 256 Punkte). Danach holt `src/nachladen.js` den Rest, das Nächste zuerst: volle Karten, feine Kleidung, die langen Tonspuren. Das Dorf steht dadurch überall sofort, ein Kartensprung muss auf nichts warten. Scheitert ein Abruf, folgt ein neuer Versuch nach 2, 4, 8 und bis zu 60 Sekunden, solange bleibt die grobe Fassung.

- **Neue Karte.** Nach `assets/textures/` legen, `node tools/kleine-karten.js` aufrufen, mit `tex()` benutzen. Mehr ist nicht zu tun. Der erste Aufruf holt den Umwandler von npm (rund eine Minute), danach dauert eine Karte 2 bis 20 Sekunden.
- **Neues Gesicht.** Haut zerfällt in der starken Kompression in farbige Blöcke. Karten, die `FEIN` in `tools/kleine-karten.js` nennt (`kopf_*_farbe` und `_normal`), bekommen das feinere UASTC. Kleidung hat keine eigenen Karten, ihre Farben und Gewebe rechnet der Shader in `src/gewand.js`.
- **Volle Karten sind komprimiert.** `src/ktx.js` lädt sie als KTX2 aus `assets/ktx/` und lässt sie im Grafikspeicher gepackt: BC7 am Rechner, ETC2 am Handy. Das WebP in `assets/textures/` bleibt die Quelle, dazu der Ersatz für Grafikkarten ohne beides und für die Einzeldatei. Eine komprimierte Karte lässt sich nachträglich nicht spiegeln oder verkleinern, und `t.image` enthält keine Bildpunkte. `flipY=false` geht bei Karten aus `tex()` nicht. Belegten Speicher zeigt `jettenburg.kartenspeicher()`.
- **Neues Netz.** Große Netze nicht nach `data/`, sondern als Datei nach `assets/modelle/`. Ein leeres oder grobes Netz sofort aufstellen, dann `spaeter(()=>abstand,async()=>{const roh=await holeDaten(file('name.bin'));return()=>{/* einsetzen */}})`. Vorbild ist `holeFeineNetze()` in `src/gewand.js`, benutzt in `src/schritte.js`. Die Folge von `rand()` darf nicht davon abhängen, wann etwas ankommt.
- **Tests und Bilder** warten von selbst, bis alles da ist (`jettenburg.nachladen().offen`). `oeffneSpiel({nurStart:true})` wartet nur auf den Startknopf.

## Daten in `data/`

Die [Werkstatt](../werkstatt/README.md) beschreibt für jede Datei den Erzeuger. Allein aus dem Repo entstehen `dorf.js` und `kataster.js`, die übrigen brauchen Downloads oder Blender. Der Offline-Export folgt `index.html` und den Importen. **Nie vollständig lesen**: einzelne Dateien sind mehrere Megabyte groß. Für einen Blick genügt `head -c 600 data/dorf.js`. Der Nachbau lässt sich über Git-Objektkennungen vergleichen.

| Datei | Name | Inhalt |
|---|---|---|
| `dorf.js` | `D` | `people` (Bewohner mit Standorten), `lines` (Dialogzeilen als `[Sprecher, Text]`), `durations`, `talks` (Zwiegespräche), `tasks` (Auftragstexte) |
| `kataster.js` | `KAT` | Gebäudeumrisse, Wege, Bäume, Bachläufe aus OpenStreetMap (ODbL) |
| `formen.js` | `MODELS` | Gegenstände und Laub von Poly Haven |
| `pflanzen.js` | `PFLANZEN` | Wiesen- und Beetpflanzen von Poly Haven, je Art mehrere Formen, die letzte ist die leichte fürs Handy |
| `werkstuecke.js` | `WERKSTUECKE` | Werkstücke aus Blender mit eigenen PBR-Karten `werk_<key>_farbe`, `_normal` und `_orm` ([Bauanleitung](../werkstatt/blender/README.md)) |
| `dinge.js` | `DORFDINGE` | Maße, Sichtweite und Kollision der 116 Dorfdinge aus Blender. Ihre Formen liegen in `assets/modelle/dinge.bin`, ihre Karten in `dinge_*.webp`, beides lädt erst nach dem Start |
| `gewand.js` | `GEWAND` | Kleidungsteile je Mann und Frau und Hände für die Ferne, gemeinsames Skelett, Bewegungsdaten. Die feinen Netze liegen in `assets/modelle/gewand_*.bin`, je eines für Rechner und Handy |
| `koepfe.js` · `hand.js` | `MH` · `HAND` | 13 Köpfe mit gemeinsamem Netz und acht Mimikwegen (`werkstatt/figuren`), eine linke Hand mit drei Haltungen (offen, halb, Faust) nach MakeHuman. `griffe.js` baut sie mit den Karten `hand_*`. `mimik.js` baut daraus Gesichter und Augen, `haare.js` Frisuren, Brauen und Bärte, `lautform.js` die Lippen zum Text. Ein neues Gesicht: `form.py`, `haut.py`, dann `KOPFFOLGE`, `IRIS` und `FRISUREN` |

## Regeln des Codes

- **Koordinaten**: X nach Osten, Z nach Süden, Y nach oben, Einheit Meter. Ursprung bei 9,1264° Ost und 48,502° Nord. Die Geländehöhe liefert `H(x, z)`. Begehbar ist der Bereich −224 < x < 228 und −184 < z < 347.
- **Zufall mit festem Startwert**: `rand()` in `welt.js` erzeugt bei jedem Start dieselbe Folge. Die Reihenfolge der Aufrufe bestimmt das Aussehen des ganzen Dorfs. Wer beim Aufbau einen `rand()`-Aufruf einfügt, verschiebt alles, was danach entsteht. Neue Inhalte bringen deshalb einen eigenen kleinen Generator mit (Beispiel am Anfang von `bewohner.js`) oder rechnen mit festen Formeln.
- **Zeichnen in Stapeln**: `draw`, `box`, `pole` und `beam` sammeln Instanzen je Geometrie und Material. `flush()` macht daraus wenige Draw Calls. Einzelne `Mesh`-Objekte nur, wo sich etwas bewegt.
- **Kollision**: `block()` meldet ein Hindernis an, `intersects(x, z, radius)` prüft dagegen und gegen die Häuser (`hausTest`). Entschieden wird die Kollision in `src/kollision.js`, `intersects()` und `walkStep()` reichen nur durch.
- **Dichte der Dorfdinge**: `verdichte()` in `src/dichte.js` läuft am Ende von `stelleDinge()` und füllt, was noch frei ist: Höfe zwischen Haus und Weg (`HOEFE`, an Orten mit Namen `VOR_ORT`), Zäune entlang der Wege, Kleines in Lücken, Traufpflaster und Kraut am Fuß der Häuser, Trampelpfade im Boden. Bei rund 15.000 Hindernissen fragt `intersects()` nur die Nachbarn im Raster von `hindernisRaster()` (`src/kollision.js`). Die sparsame Fassung verschmilzt alle Dinge je Feld zu Netzen und zeigt Schuppen, Karren, Zäune und Mauern bis 48 m, alles Kleinere bis 26 m (`src/kleinkram.js`), die volle wechselt ab einem Drittel der Sichtweite auf die leichte Form.
- **Dorfdinge**: `src/dinge.js` ordnet Karren, Fässer, Körbe und Geschirr zu Szenen (`SZENEN`). `stelleDinge()` verteilt sie vor `flush()` an freie Hauswände des ganzen Dorfs und an die Plätze aus `DINGPLAETZE`, meldet die Hindernisse an und würfelt mit eigener Zufallsfolge. Türen, Wege, Stationen, Personen und alles, was schon steht, bleiben frei, deshalb wandern Szenen von selbst mit, wenn sich das Dorf ändert. Die Formen kommen über `spaeter()` nach dem Startknopf. Solange der Abruf scheitert, sperren die unsichtbaren Dinge auch nicht. Neues Ding: Form in `werkstatt/blender/dinge/formen.py`, dann eine Zeile in einer Szene. Am Handy verschmilzt `src/kleinkram.js` alles je Feld zu einem Netz, gebaut erst in der Nähe: Ein Zeichenaufruf steht dann für viele Arten.
- **Assets**: Texturen lädt `tex('name')`, Klänge `sound('name')` und `effect('name')`. Den Ordner ergänzt `file()` nach Dateityp. Das Einzeldatei-Paket der Werkstatt (`window.bundle`) schlägt weiter über den bloßen Dateinamen nach.
- **Stimmen bei Bedarf**: Beim Betreten lädt `unlock()` nur Schritte, Glocke, Holz und die Zeile, auf die der Auftrag wartet. Die übrigen Stimmen holt `hole('v'+i)` erst, wenn der Spieler vor einer Person steht, die Auftragsstufe wechselt oder in der Nähe ein Zwiegespräch bevorsteht, spätestens beim Sprechen. Der Text erscheint immer sofort, ein verspäteter Ton setzt ein, solange seine Zeile noch läuft.
- **Zurufe**: `src/ausrufe.js` nennt je Person, was sie beim Vorbeigehen, nach einer Tat des Spielers, angerempelt, bei der Arbeit, nach dem Läuten und zu Ereignissen sagt, `src/zuruf.js` spielt es ab. Wer etwas melden will, ruft `gruesse(person,'arbeit','holz')` oder `gruesse(person,'ereignis','bote')` auf und muss sonst nichts prüfen: Ohne passende Zeile, während eines Gesprächs, neben einem laufenden Zwiegespräch oder solange schon jemand ruft, geschieht nichts. Aufnahmen laden erst im Umkreis von 9 m, höchstens 24 bleiben entpackt.
- **Musik und Klang**: `src/klangplan.js` hält fest, was wo und wann klingt, reine Daten und Regeln ohne Browser. `MUSIKPLAN` nennt je Ort und Tageszeit die Stücke, `fuehreMusik` entscheidet je Bild über Wechsel und Überblendung: erst nach kurzem Verweilen, nie während jemand spricht, höchstens zwei Stücke zugleich, nach dem Ende einige Sekunden Stille. `src/klang.js` spielt das auf zwei festen Audio-Elementen, denn iOS erlaubt den Start nur Elementen, die eine Berührung freigeschaltet hat. Klänge spielt `klangAn('Name', {x, z})` mit Entfernung und Richtung, Dauerklänge (Feuer, Grillen, Gemurmel) stehen in `KLANGQUELLEN`. Ein neuer Klang braucht nur Datei, Eintrag in `KLAENGE` und Zeile in `Quellen.txt`. Erzeugt wird alles in der [Klangwerkstatt](../werkstatt/klang/README.md).
- **Leistungsstufen**: `small` gilt für Handys und Rechner mit wenig Kernen und senkt Details. `adapt()` regelt die Auflösung nach der Bildrate. Reicht die niedrigste nicht, setzt es `knapp`: `cull()` zeichnet dann weniger Gras und Dinge unter 70 m Sichtweite erst aus der Nähe. Jede neue Schönheit braucht eine sparsame Fassung für `small`.
- **Stil**: dichte Module mit `'use strict'`. Neue Dateien folgen dem Stil ihrer Nachbarn. Kommentare erklären das Warum.
- **Baumkronen**: `greenery()` setzt je Baum 270 der 440 Zweigkarten aus `MODELS.laub`, eine Welle je Baum lässt Lücken zwischen den Büscheln. Der Stiel jeder Karte zeigt zur Kronenmitte, beleuchtet wird nach der Richtung des Zweigs (`laubstoff()` in `welt.js`, auch für Ranken und Auengehölz). Jede Karte wählt nach ihrem Ort einen von vier Zweigen aus `laub_zweige.webp`. Das Laub würfelt mit eigener Folge je Baum, die gemeinsame Zufallsfolge läuft unverändert weiter. Volle Kronen mit Stammmodell stehen im Dorfkern, am Hollbach und am Ochsen, sonst jede vierte Karte, auf Geräten mit Fingerbedienung jede achte. Den Schatten wirft `laubSchatten` mit demselben Wind und demselben Ausschnitt (`LAUBSCHNITT`) wie das sichtbare Laub.
- **Wiese**: `wiese()` in `src/wiese.js` zeichnet 236 × 236 Büschel (sparsam 110 × 110) in einem Aufruf. Der Vertex-Shader setzt jedes Büschel fest in die Welt und schiebt nur den Ausschnitt mit der Kamera mit, JavaScript würfelt beim Gehen nichts neu. `wiesenmaske` sperrt Häuser, Hindernisse und Bach, die Wege kommen aus `mask`, den Vorplatz der Dorfstraße 4 beschreibt `vorplatz(p)` für Boden und Halme gemeinsam. `wiesenton(p)` färbt Halme und den Boden in `ground()`, dadurch ist die Kante des Feldes am Nachmittag nicht zu sehen (abends noch als Bogen). `boden()` im Shader wiederholt `H(x,z)`. Bei niedriger Qualität zeichnet `cull()` 45 Prozent der Büschel, die Reihenfolge ist dafür gemischt. Ab 2,5 m tragen Karten die Wiese (`bueschelstoff()`): ein zweites Raster niedriger Büschel, das bis rund 45 m mitzieht, dazu die hohen Büschel aus `flora()`. Zeichnung aus `bewuchs.webp`, Farbe aus `wiesenton()`, Sperren wie bei den Halmen. `wegrand(p, w)` franst den Rand der Wege aus, Boden, Halme und Büschel lesen dieselbe Kante. Unter den Halmen zeigt der Boden Krume, ab 9 m übernimmt er das Aussehen der Halme.
- **Sträucher**: `strauch(x, z, r, h, …)` in `src/strauch.js` setzt einen Strauch als eine Instanz ins laufende Bezugssystem, der Fuß folgt `H()`. Zwei Arten mit Ästen aus `bewuchs.webp`, je eine volle und eine leichte Form: Triebe aus dem Boden, darum Zweige auf einer runden Hülle, die ihre Fläche nach außen zeigen. `tiefe` drückt den Strauch an eine Wand. Eine Hecke ist eine Reihe von Aufrufen mit Abstand unter `r`. Die Kirchhecke (`src/hecke.js`) ist ein eigener Bau.
- **Fassaden**: `src/fassade.js` liefert zwei GLSL-Bausteine, die in Metern der Welt rechnen. `verwittert(farbe, ort, normale)` in `FASSADE` altert Wände: Wolken im Putz, Ausbesserungen, Laufspuren, Spritzwasser und Moos am Fuß. Die Normale kommt aus der Geometrie (Varying `wandNormale`), nicht aus Ableitungen. Bei `small` entfällt das feinste Rauschen. `scan()` in `ort.js` setzt es für die Stoffe `sandstone_blocks_04` und `grey_plaster_02` ein, `siedlung.js` für den Putz der Katasterhäuser. `bleiglas(m)` in `BLEIGLAS` zeichnet die Rautenscheiben der Fenster (`fenster.js`) und blendet ihr Netz in der Ferne aus. Beide Bausteine enden mit einem Zeilenumbruch, sonst übersetzt der Shader nicht. `wandhoehe()` wiederholt den nahen Teil von `H(x, z)`: Wer das Gelände ändert, ändert beide Stellen. `verbrettert()` macht aus Scheunenwänden senkrechte, vergraute Bretter.
- **Dächer**: `ziegelflaeche()` in `src/dach.js` zerlegt eine Dachfläche in Reihen von 16 cm und legt jede als Stufe auf die nächste, `senke` lässt den First durchhängen. `siedlung()` nutzt die Stufen nur für Häuser im Umkreis von 78 m um den Markt, `eave()` und `hip()` für die Einzelbauten. `small` bekommt dieselben Flächen eben.
- **Marktbrunnen**: `src/brunnen.js` rechnet den Wasserspiegel. Der Shader spiegelt Himmel, Dach, Pfosten, Welle und Eimer als einfache Körper, ihre Maße stehen in `market()`. Dort entsteht auch das Seil auf der Winde.
- **Pflaster**: `src/pflaster.js` gibt dem Boden am Dorfbrunnen Tiefe. Der Shader sucht je Bildpunkt, wo der Blick die Höhenkarte trifft, bis 19 m Entfernung und nur in der vollen Fassung. Die Lauffläche bleibt `H(x, z)`.

## Ablauf eines Bildes

`loop()` in `spiel.js`: Zeit fortschreiben → Bewohner (`duty`) und Passanten (`belebeDorf`) → Bewegung der Spielfigur (`move`, `walkStep`) → Dialoge (`dialogue`) → Kamera im Gespräch (`shoot`) → Anzeige (`hud`) → getragener Laib (`trageLaib`, braucht die fertige Kamera und Anzeige, senkt sich während einer Handlung) → Minikarte (`miniKarte`) → Lautstärken (`volume`) → Bild (`paint`) → Messanzeige (`zeigeMessung`).

## Aufträge heute

Dieser Abschnitt beschreibt die alte Kette. Aufträge, die gleichzeitig laufen und sich verzweigen, stehen in [questreihen.md](questreihen.md).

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

## Licht

Alle Lichtwerte stehen an einer Stelle: `STIMMUNGEN` in `src/lichtstimmung.js`. Jede Stimmung hat dieselben Felder (Belichtung, Nebel, Sonne mit Farbe, Stärke und Versatz zum Spieler, Himmelslicht, Aufheller, Tönung der Himmelskugel und der Spiegelungen, Rauchfarbe, Weite der Schattenkamera). Der Versatz der Sonne bestimmt die Länge der Schatten, `spiel.js` führt die Sonne damit dem Spieler nach.

- **Wählen:** `?licht=abend` an der Adresse. Ohne Angabe, bei Unbekanntem und bei leerem Wert gilt `nachmittag`, die Stimmung vor der Einführung. `stimmungAus(location.search)` entscheidet beim Start. Im Dialog „Steuerung & Klang“ steht das Licht auf `geschichte` („Der Tag vergeht“) oder fest auf `morgen`, `nachmittag`, `abend` oder `nacht`, der Spielstand speichert die Wahl (`settings.licht`). Eine gültige Angabe in der Adresse (`stimmungGenannt()`) hat Vorrang und überschreibt die gespeicherte Wahl nicht, bis der Spieler selbst wählt. Nach einem Neuladen gilt wieder die Adresse.
- **Uhr:** `src/tageszeit.js` rechnet ohne Browser: Eine Spielstunde dauert zwei Minuten, von 22 bis 5 Uhr eine halbe. `lichtZur(stunde)` nennt die beiden Stimmungen und den Anteil dazwischen, `mischeWerte()` mischt sie. `tagesgang(dt)` in `spiel.js` rückt die Uhr und führt das Licht viermal je Sekunde nach. Sie steht im Titel, in der Pause, im Gespräch und bei fester Lichtwahl. Der Name der Stimmung (`stimmungName`) wechselt bei halbem Anteil, ihm folgen Musik und Klänge.
- **Feierabend:** `wirdAbend()` setzt `feierabend`, sobald der Spieler nach dem letzten Auftrag am Wirtstisch sitzt und keine Auftragsreihe mehr läuft. Vor 18.30 Uhr dunkelt `blendet()` das Bild ab, stellt die Uhr im dunklen Moment auf 18.30 Uhr und hellt auf, sobald das Himmelsbild da ist, spätestens nach 4 s. Eine Wahl im Menü beendet den Übergang sofort. Bei fester Lichtwahl springt nur die Uhr.
- **Wetter:** `src/wetter.js` rechnet aus dem Tag einen Plan (klar, bedeckt, Regen, Nebel), nichts davon wird gespeichert. `mischeStimmung()` rechnet Wolken und Nebel in Licht, Himmel und Dunst ein. Das gemeinsame `wetterwerte` in `luft.js` trägt Nässe (x), Fensterlicht (y), Regen (z) und die Kraft von Sonne oder Mond (w) in jeden Stoff. Nass wird jeder Stoff mit Rauheit, außer er trägt `trocken()`: Haut, Haar und Kleidung. Neue Stoffe für Figuren brauchen das auch. Pfützen stehen in `ground()`. `src/regen.js` zeichnet die Tropfen und hält mit einer Höhenkarte von oben fest, wo ein Dach ist (`unterDach`).
- **Licht im Dorf:** `fensterlicht(stunde)` sagt, wie viele Stuben leuchten. Welches Fenster das ist, rechnen `fensterwert()` und der Shader aus seiner Lage gleich. `leuchteLaternen()` in `details.js` stellt in der vollen Fassung vier Lichter an die nächsten Laternen. Stoffe ohne Licht, die nachts nicht leuchten dürfen, laufen durch `ohneLicht()` aus `welt.js`.
- **Anwenden:** `mischeStimmung(von,nach,anteil,wetter,dt)` in `welt.js` überträgt den Stand zwischen zwei Stimmungen, ohne `dt` sofort. `setzeStimmung(name)` ist der Kurzweg für eine einzelne. Übertragen wird auf Renderer, Nebel, Sonne (samt Position über `stelleSonne()`, die auch `lightAt` in `spiel.js` nutzt, sodass der Wechsel ohne Bewegung wirkt; `setzeStimmung` liefert bei unbekannten Namen `false`), Himmelslicht, Aufheller, Himmelskugel, die gemeinsame Spiegelungs-Tönung (`spiegelToenung`, gelesen von den Shadern für Wasser in `alltag.js` und Fensterglas in `fenster.js`), die Richtung zur Sonne (`sonneRichtung`, gelesen vom Shader des Hollbachs für den Sonnenglanz) und die Rauchstoffe (`rauchStoffe`, eingetragen in `details.js`).
- **Himmelslicht:** `himmelslicht()` in `welt.js` rechnet aus der Himmelskugel und einer erdfarbenen Halbkugel darunter eine Umgebungskarte (`PMREMGenerator`) und setzt sie als `scene.environment`. Sie füllt die Schatten je nach Richtung und spiegelt sich in allen PBR-Stoffen. `spiel.js` ruft sie vor dem ersten Bild als Platzhalter auf (sonst werden alle Shader doppelt übersetzt, einmal ohne und einmal mit Umgebung) und noch einmal, sobald alle Texturen geladen sind. Im Übergang erneuert `frischeKarte()` sie höchstens alle 5 Sekunden, ein Sprung der Uhr oder eine Wahl im Menü sofort, ein wiederhergestellter WebGL-Kontext ebenfalls.
- **Fenster**: `fenster()` in `src/fenster.js` setzt je Fenster eine Fläche mit Einfassung und Bank. Der Baustein `LAIBUNG` verfolgt den Blick in die Nische: Seitenwand, Rahmen, Glas, Vorhang und Schatten der Sonne. `pane()` in `ort.js` ergänzt Läden und zieht so viele Zufallszahlen wie der frühere Bau aus einzelnen Scheiben, sonst verschiebt sich die Siedlung. `sohlspur()` legt die Laufspuren unter die Bank, `ebene` (letzter Wert von `pane()`) nennt dafür die Lage des Putzes vor der Fassade. `bluete()` setzt die Büschel in Kästen und Kübeln.
- **Dunst und Horizont:** `src/luft.js` ersetzt die Nebel-Bausteine `fog_*` von three.js. Die Farbe kommt aus `luftfarbe(Blickrichtung)`, warm zur Sonne und kühl von ihr weg, `scene.fog` liefert nur noch die Dichte (`nebelFarbe` wirkt im Bild nicht mehr). Der Shader der Himmelskugel in `welt.js` nutzt dieselbe Funktion für das Dunstband und drei Hügelketten, im Süden höher (die Alb). Sonnenrichtung, Farben und Dichte stehen je Stimmung in `LUFTWERTE` (`src/lichtstimmung.js`) und liegen in Werten, die sich alle Stoffe teilen: `setzeLuft(luft,sonneVersatz)` stellt sie zur Laufzeit um. Der Dunst beginnt bei 14 m und nimmt nach oben ab.
- **Himmelsbild und Strahlen:** `fuehreHimmel()` in `welt.js` blendet zwei Himmelskugeln ineinander, `bemaleHimmel()` dreht jedes Bild so, dass seine Sonne aus der Richtung des Lichts kommt. Das Bild der nächsten Stimmung lädt eine Spielstunde vorher (`ladeHimmel`), höchstens zwei liegen auf der Grafikkarte. Fehlt eines, bleibt der alte Himmel stehen. `himmelKarte` und `himmelVersatz` geben Bild und Drehung an Wasser und Glas weiter. `src/strahlen.js` zeichnet Lichtstrahlen unter den vollen Baumkronen in einem Aufruf, auch ohne Nachbearbeitung.
- **Tonwerte:** `CustomToneMapping` (AgX mit etwas mehr Kontrast) aus `src/luft.js` gilt mit und ohne Nachbearbeitung, also auch in der sparsamen Fassung.
- **Hintergrund im Gespräch:** `nahbildGewicht()` in `regie.js` ist im Nahbild (33°) 1, beim Verlassen fällt es über 0,42 s auf 0, sonst ist es 0. Bei positivem Gewicht ersetzt die Nachbearbeitung in `licht.js` den alten Filter durch zwölf feste Proben, die alles vor 0,35 m hinter dem Fokus auslassen. Abseits der Figur lesen sie verkleinerte Stufen (Mipmaps) des Bildes, die nur im Nahbild neu gerechnet werden. Alle Zugriffe auf das Bild nennen ihre Stufe deshalb ausdrücklich (`textureLod`). Die sparsame Fassung und die Automatik unter 80 % Auflösung behalten den alten Filter.
- **Ergänzen:** je einen Eintrag in `STIMMUNGEN` und `LUFTWERTE` mit allen Feldern anlegen, ihn in `UEBERGAENGE` und `FESTE_STUNDE` (`src/tageszeit.js`) und im Menü (`index.html`) einordnen und die Liste der Namen in `tests/unit/lichtstimmung.test.js` ergänzen. Der Test verlangt dieselben Felder und sichert die Werte des Standards einzeln zu.
- **Ansehen:** `node tools/schnappschuss.js --ort 2 --uhr 19.5 --wetter regen`. Ohne Angabe ist es 10 Uhr und klar. In Browser-Tests steht die Uhr nach dem Laden, außer mit `uhrLaeuft: true`. Browser-Tests: `licht`, `tageslauf`, `tageslauf-bild`, `tageslauf-morgen` und `wetter` in `tests/e2e/`.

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
- `nimmt`, `gibt`: je `{Gegenstand: Anzahl}` aus `DINGE`, beides beim Abschluss der Stufe. `jeStation`: Das gibt es stattdessen an jeder Station einzeln.

## Ein Gespräch in einem Auftrag ändern

1. In `AUFTRAEGE` (`src/auftragsdaten.js`) bei der Stufe `person` und `zeile` eintragen. Die Zeile muss in `D.lines` stehen und von dieser Person gesprochen werden.
2. `npm test` prüft Sprecher und Tondatei und vergleicht die Gesprächsregel mit der Vorgabe in `tests/unit/auftragsdaten.test.js`. Eine gewollte Änderung dort mit nachtragen.
3. `npm run test:e2e` spielt alle Aufträge durch.

## Tasche und Ausrüstung

`src/gegenstaende.js` enthält den Katalog `DINGE`, die Plätze am Körper `PLAETZE`, die Fundstellen `FUNDORTE` und alle Regeln als reine Funktionen auf einer Tasche `{dinge, an, funde}`. `src/inventar.js` hält die Tasche des Spielers und zeichnet das Fenster (Taste I, Knopf `#beutel`). `src/ausruestung.js` zeichnet Hände, Hut, Kerzenlicht und Fundstücke.

- **Aufträge** benutzen `erhalte(id,n)`, `gibAb(id,n)` und `besitzt(id,n)` aus `inventar.js`. Nehmen geht ganz oder gar nicht und liefert, ob es gelang. Keine der drei sichert oder meldet, das macht der Auftrag einmal am Ende seines Schritts. In `AUFTRAEGE` genügen `gibt`, `nimmt` und `jeStation`.
- **Hände:** `bewegeHaende()` läuft in der Schleife nach der Gesprächskamera. Die Faust ist die feine Hand aus `griffe.js`, `HALTUNG` nennt Lage und Neigung je Gegenstand. Im Gespräch und im Fotomodus sind die Hände verborgen, am Wirtstisch sinken sie ab.
- **Laden:** Netze (`data/ausruestung.json`), Karten und Bildtafel holt `ladeAusruestung()` erst beim Betreten, nichts davon hält den Startknopf auf. Bis dahin ist `AUSRUESTUNG` `null`, die Tasche zeigt leere Fächer und Fundstücke sind noch nicht da. Scheitert das Laden, versucht es der nächste Klick auf „Weitergehen“ erneut.
- **Laterne:** Ein weiteres Licht ändert alle Shader. `stelleKerze()` lässt sie zuerst mit `uebersetze()` für das Ziel von `paint()` übersetzen und schaltet das Licht erst danach ein.
- **Fundstücke** liegen auf Fass, Kiste oder Hackklotz. `fundstellen()` ruft kein `rand()` auf. Der Schlüssel in `FUNDORTE` steht im Spielstand und darf sich nicht ändern.
- **Neuer Gegenstand:** Anleitung in `werkstatt/blender/README.md`, Abschnitt „Ausrüstung und Habe“.

## Spielstand

Die Tasche liegt als `progress.tasche` im Eintrag, ohne neue Formatversion. Fehlt sie, leitet `tascheAusStufen()` sie aus der erreichten Stufe ab. Dazu kommt, was die ersten Questreihen in `progress.reihen.dinge` selbst zählten. Unbekannte Gegenstände fallen beim Lesen einzeln weg.

Der Fortschritt liegt im `localStorage` des Browsers unter dem Schlüssel `jettenburg.v1`, als ein JSON-Eintrag:

```json
{"v":1,"settings":{"silent":false,"music":39,"voice":90,"ambient":47,"stueck":"auto","quality":"auto","licht":"geschichte","wetter":"wechselhaft"},
 "progress":{"stage":4,"done":[true,false,false],"player":{"x":-118.4,"z":96.8,"yaw":2.345,"pitch":-0.21},"uhr":{"tag":2,"stunde":14.25}}}
```

- **Was gespeichert wird**: die Stufe, die erledigten Stationen der laufenden Stufe, Ort und Blick der Spielfigur, Ton an/aus, die drei Lautstärken, Musikstück, Bildqualität, Lichtstimmung, Wetterwahl und die Uhr des Dorfs. Fehlt die Uhr oder stimmt sie nicht, ist es Tag 1, 10 Uhr, nach beendeter Geschichte 18.30 Uhr. Das Auftragsbuch ergibt sich aus der Stufe. `progress` fehlt, solange das Dorf nie betreten wurde.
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

## Haltungen, Gesten und Lasten

`src/bewegung.js` beschreibt, was jemand neben Gehen und Stehen tut: Arme verschränken, Stirn wischen, zeigen, einen Korb tragen. Der Eintrag nennt Ziele für die Hände, `setzeHaltung()` in `schritte.js` rechnet daraus die Gelenke, `stelleFuesse()` hält im Stand die Füße am Boden. `o.tut` ist die laufende Haltung, `o.last` was jemand dauernd trägt. Passanten und Gäste wählen in `regeHaltung()` (`bewohner.js`), die sechs Hauptfiguren in `gebaerde()` (`leben.js`). Beides ohne Zufall, damit die Zufallsfolge des Dorfs gleich bleibt.

- **Neue Haltung:** ein Eintrag in `HALTUNGEN` mit Dauer und `pose(t)`, je Arm Ort, Ellbogen, Finger und Handfläche. Danach in `WARTEN`, `REDEN`, `HOEREN` oder `SPIELEN` aufnehmen, für die Hauptfiguren in `PAUSEN`.
- **Neue Last:** eine Haltung mit `ding`, ein Fall in `gibLast()` und die Träger in `TRAEGER`.
- **Rock, Schürze und Talar** hängen nicht an den Beinen, sondern an zwölf Bahnen rundum (`src/rockfall.js`). Je Bahn gibt es zwei Gelenke, `legeRock()` in `schritte.js` stellt sie, sobald die Beine für das Bild feststehen. Ein neues bodenlanges Teil kommt in `HAENGT` in `gewand.js`. Prüfen mit `jettenburg.rockdurchstoss()` und `jettenburg.roecke()`.
- `tests/unit/bewegung.test.js` prüft Übergänge, `jettenburg.haltungen()` im Browser, ob die Hände ankommen und die Füße stehen.

## Bewohner, Tagwerk und Ereignisse

Fünf Rechenmodule ohne Spielzustand: `wegenetz.js` (Netz und kürzeste Wege), `tagesplan.js` (40 Bewohner, zwölf Arbeiten, 53 Arbeitsplätze), `umfeld.js` (wer ungesehen wohin darf, Liste der Ereignisse), `arbeitshaltung.js` (Bewegungen der Arbeiten), `tierform.js` (Körper der Tiere). Darauf bauen `tageslauf.js` (schickt Leute auf Wege und an Plätze), `geraete.js` (Werkzeug in der Hand, Dinge am Platz, Ochsenkarren), `tiere.js` und `dorfregie.js` (Aufbau, Ereignisse, Nachschub). Nachts gehen die 40 Bewohner heim, Kinder und Auftraggeber bleiben (`nachtruhe` in `tageslauf.js`): Verschwinden und am Morgen wieder vor die Tür treten darf nur, wer ungesehen ist. Ereignisse und `holeHerbei` ruhen dann.

- **Ablauf je Bewohner:** `o.zweck` ist der Platz, `o.strecke` der Weg dorthin, `o.arbeit` die laufende Arbeit, `o.dienst` gehört einem Ereignis. `gangSchritt()` schaltet weiter, `weicheAus()` hilft bei versperrtem Weg.
- **Nie vor aller Augen:** Wer versetzt wird oder verschwindet, muss am alten und neuen Ort `unbeobachtet()` sein. `holeHerbei()` holt so den Entferntesten in die Nähe, wenn es um den Spieler leer ist.
- **Neue Arbeit:** Eintrag in `ARBEITEN`, Haltung in `ARBEITSHALTUNGEN`, Gerät in `geraete.js`, mindestens ein Platz in `ARBEITSPLAETZE`.
- **Neues Ereignis:** Eintrag in `EREIGNISSE` und ein Ablauf in `ABLAUF`. Er liefert `{dauert()}` oder null, wenn es gerade nicht geht.
- Prüfen: `tests/unit/tagesplan.test.js`, `tests/e2e/lebendig.test.js`, `jettenburg.regie()` und `jettenburg.ereignis(id)`.

## Hühner

Jedes Huhn in `bewohner.js` hat ein Feld `hof` (x, z): einen freien Platz neben einem Haus, den sich nahe Hühner teilen. `dorfStatistik()` liefert ihn als sechstes Feld, das siebte sagt, ob das Huhn flattert. Im Umkreis von 6 m um `hof` läuft es zu wechselnden Zielen, pickt und wartet. Kommt der Spieler näher als 2,2 m, flieht es 1,2 Sekunden flatternd, höchstens 7,8 m weit vom Hof weg. `fluchtweg()` wählt dafür die gerade Strecke, an deren Ende der Spieler am weitesten weg ist, auch an ihm vorbei. Das Huhn behält sie, bis sie versperrt ist. In `passantImWeg` zählen Hühner nicht mit.

## Eine Dialogzeile ergänzen (heutiger Weg)

1. Zeile an `D.lines` und Dauer in Sekunden an `D.durations` anhängen (`data/dorf.js`, am Dateiende).
2. Tondatei als `assets/audio/v<Index>.mp3` ablegen. Der Index ist die Position in `D.lines`.
3. Verwendung in `AUFTRAEGE` (`src/auftragsdaten.js`) oder `D.talks` eintragen.
4. `npm test` prüft, dass Sprecher, Dauer und Tondatei zueinander passen.

## Tests greifen so zu

Browser-Tests und `tools/schnappschuss.js` greifen nur über `window.jettenburg` (`src/schnittstelle.js`) ins Spiel, nie über dessen globale Namen. Die Schnittstelle ist nur für Tests und Werkzeuge da, liest die Namen erst beim Aufruf und liefert, mit Ausnahme von `tonspuren()` und `standWelt()` (Verweise für Aufrufe in der Seite), einfache Daten. Ein statischer Test in `tests/static/struktur.test.js` meldet jeden direkten Zugriff. Mehr dazu in [TESTEN.md](TESTEN.md). Was eine Funktion liefert, steht als Kommentar über ihr. Die Einträge sind nach dem Alphabet sortiert, ein neuer kommt an seinen Platz und nicht ans Ende.

## Spielgefühl: Gehen, Eingabe, Handlungen

- **Gehen:** `gang.js` rechnet Tempo, Anlauf, Schrittlänge, Wippen und Federn ohne DOM. `move()` in `spiel.js` setzt sie zusammen. `vel` ist das wirklich gegangene Tempo: An einer Wand läuft niemand auf der Stelle weiter. `stosseKopf(hoch,nicken)` gibt der Kamera einen kurzen Stoß.
- **Ruhige Kamera:** `kameraRuhig()` gilt bei „Bewegung verringern“ im System und bei „Kamerabewegung: Ruhig“ in den Einstellungen. Wippen, Neigung, Stöße und die Weitung beim Laufen fallen dann weg. Wer eine neue Kamerabewegung baut, fragt diese Funktion.
- **Eingabe:** `gehwunsch()` in `eingabe.js` fasst Tasten, Steuerkreis und Gamepad zu `{quer, vor, lauf}` zusammen. Alle Wege zur Aktion führen über `druecke()`: Sie merkt sich einen zu frühen Druck eine Viertelsekunde lang. `use()` führt nur aus.
- **Handlungen:** `HANDLUNGEN` in `handpose.js` beschreibt jede Bewegung als Schlüsselbilder samt Klang, Vibration und Stoß im Augenblick des Kontakts. `handle(art,{ding,ort,klang,ziel,beiKontakt})` startet sie. Der Spielstand ändert sich immer vorher und sofort, `beiKontakt` ändert nur, was zu sehen ist. Pause, Gespräch, Kartensprung und jede neue Handlung rufen `brichHandlungAb()`: Das führt `beiKontakt` aus und leert die Hand.
- **Nach Gesprächen** reiht `uebergib()` in `regie.js` Geben und Nehmen aus `nimmt` und `gibt` der Stufe ein. Die Hand erscheint, wenn die Gesprächskamera zurück ist.
- **Neue Handlung:** Eintrag in `HANDLUNGEN`, bei Bedarf eine Form in `DINGFORM`, dann `handle('art')` an der Stelle, die sie auslöst. Stationen nennen sie als `handlung` in `auftragsdaten.js`. Mit `jettenburg.spieleHandlung(art,ding,sekunde)` lässt sich jeder Augenblick aufnehmen. Der Test verlangt, dass die Hand nach 100 ms im Bild ist.
- **Klang:** Jede Handlung klingt beim Kontakt über `klangAn()` aus `klang.js`. Den üblichen Klang nennt `HANDLUNGEN`, ein Ort kann mit `klang` und `fassung` einen eigenen angeben.
