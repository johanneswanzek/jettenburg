# Questreihen

Neben der alten Kette (`stage`, siehe [ARCHITEKTUR.md](ARCHITEKTUR.md)) gibt es Aufträge, die gleichzeitig laufen, verschiedene Auftraggeber haben und sich verzweigen. Zusammengehörige Aufträge bilden eine Reihe. Ab Stufe 3 der alten Kette bieten die Leute sie an, ein grünes Zeichen schwebt dann über ihnen.

## Wo was steht

| Datei | Inhalt |
|---|---|
| `src/reihen.js` | Alles Inhaltliche: Auftraggeber (`GAESTE`), gesprochene Zeilen (`REDE`), Reihen, Aufträge (`NEBEN`), Geplauder. Die Felder sind dort erklärt. |
| `src/reihenlauf.js` | Der Ablauf als reine Funktionen, auch in Node |
| `src/reihenspiel.js` | Gespräche mit Antworten, Orte, Zeichen, Auftragsbuch, Veltins Stand |
| `src/gans.js` | Lenes Bühne aus Reihe 4: was am Tuchstand hängt und wie es sich bewegt |
| `assets/audio/r-<schlüssel>.mp3` | Je Zeile eine Aufnahme, mono, 32 kHz, feste 96 kbit/s. Geladen erst, wenn jemand spricht |

Der Spielstand liegt unter `progress.reihen`. Alte Stände ohne diesen Eintrag laufen weiter. Passt ein gespeicherter Auftrag nicht mehr zu den Daten, beginnt nur dieser neu.

Abend wird es am Wirtstisch erst, wenn die alte Kette fertig ist und kein Auftrag einer Reihe mehr läuft. Ein erreichter Abend steht als `progress.abend` im Stand und bleibt, auch wenn danach noch ein Auftrag beginnt.

## Einen Auftrag hinzufügen

1. Zeilen in `REDE` eintragen, höchstens 88 Zeichen, dazu Aufnahme und Dauer.
2. Den Auftrag in `NEBEN` anlegen und in `REIHEN` einordnen. Die Stufe `angebot` ist das erste Gespräch.
3. Braucht ein Ort einen sichtbaren Gegenstand, eine Funktion in `REQUISITEN` ergänzen und mit `ding` nennen. Jeder Ort nennt mit `handlung` eine Bewegung aus `src/handpose.js` und mit `klang` einen Klang. Was dabei in der Hand liegt (`gibt`, `nimmt` oder `greift`), braucht eine Form in `DINGFORM` (`src/handlung.js`). Mit `spielt` bewegt ein Ort Lenes Gans.
4. Folgen über Schalter erzählen: `setzt` merkt eine Entscheidung, `wenn` fragt sie ab, auch im Geplauder.
5. `tests/static/reihen.test.js` geht jeden Weg durch und meldet Sackgassen, stumme Zeilen und fehlende Aufnahmen. Den Weg im Browser ergänzen (`tests/e2e/reihen.test.js`).

Aufträge sollen mindestens eine freie Reihenfolge, eine Wahl oder einen zweiten Weg haben. Jede Wahl ändert später etwas, das man hört oder sieht.

Der Dorfplan zeigt zu jedem Ort einen Satz, der die Taten des Spielers kennt: Prüfe, ob in `CHRONIK` (`src/planziele.js`) einer zum neuen Auftrag passt. Ziele und Siegel nimmt der Plan von selbst auf.

## Reihe 1: Das leichte Pfund

Alle kaufen beim Händler Veltin Kremer, und allen fehlt etwas. Im Boden seines Pfundsteins steckt Wachs.

| Auftrag | Auftraggeber | Freiheit | Folge |
|---|---|---|---|
| Reifen für das Fass | Jakob Binder | Glatte oder graue Weidenruten, fünf Weiden, Elsbeths Rat | Mit grauen Ruten tropft das Fass, Jakob und die Wirtin sagen es |
| Zu wenig im Sack | Agnes Beck | Zwei von drei Leuten befragen, freundlich oder grob zu Veltin | Wer grob ist, bekommt später keinen Stein geliehen |
| Die Wasserprobe | Apollonia Renz | Stein leihen oder am Stand nehmen, dann Veltin schonen oder das Dorf unterrichten | Veltin zahlt zurück und eicht neu, oder er zieht weiter. Agnes, Apollonia und er reden danach anders |

Die ersten beiden laufen nebeneinander, der dritte öffnet sich nach „Zu wenig im Sack“.

**Glaubwürdigkeit.** Herzog Ulrich ließ 1514 die Gewichte verkleinern, um eine Steuer einzutreiben. Bauern im Remstal warfen sie am 2. Mai zur Probe ins Wasser, daraus wurde der Aufstand des Armen Konrad. Darauf spielt Apollonia an. Veltin, sein hohler Stein und die Prüfung im Brunnen sind erfunden.

## Reihe 2: Die stumme Glocke

Der Riemen am Klöppel fehlt, die Mittagsglocke bleibt stumm. Lene hat ihn für Abfall gehalten und beim Schäfer gegen Wolle getauscht, liegen lassen hat ihn der Mesner selbst.

| Auftrag | Auftraggeber | Freiheit | Folge |
|---|---|---|---|
| Der fehlende Riemen | Konrad Sauter | Zwei von drei Spuren, Lene ermutigen oder decken, Leder von Veit oder Veltin | Die Glocke läutet wieder. Konrad und Lene reden je nach Wahl anders |
| Besuch aus Mähringen | Pfarrer Jodok Haug | Drei Besorgungen in freier Folge, Wachs oder Talg, drei Antworten auf die Frage nach der Glocke | Strauß und Lichter an der Kirchentür. Lene, Konrad oder die Krähe müssen es ausbaden |
| Unterm Burghügel | Veit Zimmermann | Balken am Klang erkennen, den glatten oder den mit dem Zeichen des Großvaters holen | Der gewählte Balken liegt am Turm, der andere bleibt auf der Burg |

Nach dem ersten Auftrag laufen die beiden anderen nebeneinander. Hat Veltin aus Reihe 1 seinen Ruf verloren, verkauft er weder Leder noch Kerzen, der zweite Weg bleibt offen.

**Glaubwürdigkeit.** Jettenburg war Filial der Pfarrei Mähringen, die Kapelle ist St. Ulrich und St. Pankratius geweiht und schon 1324 erwähnt. Mitten im Dorf stand auf einem Hügelchen eine Burg, von der man im 19. Jahrhundert noch Mauern sah (Beschreibung des Oberamts Tübingen). Der Pfarrer, der Balken und das Zeichen sind erfunden.

## Reihe 3: Fremde Herde

Schäfer Utz weidet am Hollbach, und das Dorf traut ihm nicht. Den alten Glockenriemen aus Reihe 2 trägt jetzt sein Lamm. Die Reihe beginnt deshalb nach „Der fehlende Riemen“.

| Auftrag | Auftraggeber | Freiheit | Folge |
|---|---|---|---|
| Das verlorene Lamm | Utz Schäfer | Zwei von drei Spuren, den Riemen zurückbringen oder verschweigen | Konrad bekommt seinen Riemen wieder und das Lamm trägt einen Strick, oder es behält den Riemen. Danach steht es bei der Herde |
| Kranke Klauen | Utz Schäfer | Weiße oder gelbe Blüten, bei falschen Blüten noch einmal suchen oder den scharfen Sud nehmen | Die Schafe heben wieder den Kopf. Utz dankt oder brummt |
| Der versetzte Stein | Schultheiß Caspar Rilling | Drei von fünf Hinweisen, dann Veit belasten, den Schäfer oder niemanden | Der Stein steht wieder auf seinen Scherben. Veit zahlt den Umtrunk oder schläft schlecht, Utz ist verbittert, oder das Dorf schimpft. Wer Veit nicht gefragt hat, kann seinen Wagen nicht nennen |

Nach dem Lamm laufen die beiden anderen nebeneinander.

**Glaubwürdigkeit.** Die Weide war an einen fremden Schäfer mit 200 Schafen verpachtet (Beschreibung des Oberamts Tübingen, 19. Jahrhundert, hier auf 1520 übertragen). Unter Grenzsteine legte man Zeugen, etwa Scherben oder Ziegelstücke, und das Verrücken wurde bestraft. Die Zeugen legte eigentlich der Untergänger allein, das Spiel lässt der Kürze halber den Schultheiß entscheiden. Dass Hahnenfuß die Haut reizt, stimmt. Sud, Strafmaß und alle Personen sind erfunden.

## Reihe 4: Die Gans, die Jettenburg fraß

Lene näht für den Markt eine Gans, die das ganze Dorf verschluckt. Auf ihr sitzt der Hut des Händlers Veltin, über den der Spieler in „Die Wasserprobe“ geurteilt hat. Die Reihe beginnt deshalb danach. Die alte Kette geht vor: Solange sie mit Elsbeth, Lene oder Veit sprechen will, bieten die drei nichts Neues an.

| Auftrag | Auftraggeber | Freiheit | Folge |
|---|---|---|---|
| Wie groß ist ein Dorf? | Lene Weber | Brunnen und Rathaus in freier Folge, dann Backhaus oder Ochsen als drittes Haus | Das gewählte Haus hängt am Tuchstand, mit Ofentür oder Hörnern |
| Der zweite Biss | Veit Zimmermann | Rote oder helle Schnur, den Holzklotz lassen oder absägen | Ohne Klotz bleibt der Schnabel beim letzten Haus stecken, und Lene erzählt es |
| Wem gehört der Hut? | Elsbeth Krämer | Veltins Hut bleibt auf der Gans, oder jedes Haus bekommt einen | Vier Schlussbilder. Lene und Veltin reden je nach Wahl und je nach dem Urteil über Veltin anders |

Die ersten beiden laufen nebeneinander, der dritte öffnet sich nach beiden. Das Bild bleibt hängen und lässt sich am roten Ring jederzeit wieder spielen. Wer den Ring genau ansieht, bekommt ihn auch angeboten, wenn Lene am Stand steht.

Die Bühne steht in `src/gans.js`. `gansBild` leitet aus dem Lauf ab, was hängt, `gansLage` und `gansProbe` sind der Zeitablauf. Ein Ort löst sie mit `spielt` aus.

**Glaubwürdigkeit.** Puppenspiel mit Handpuppen ist im Mittelalter belegt. Das Stück, die Gans und ihr Schnabel an Schnüren sind erfunden.
