'use strict';
// Die Questreihen als Daten: Personen, gesprochene Zeilen, Aufträge mit Stufen, Zielen, Antworten und Folgen. Wichtige Namen: GAESTE, REDE, REIHEN, NEBEN, GEPLAUDER, REDE_NR.
// Kein DOM. Den Ablauf rechnet src/reihenlauf.js, ins Spiel bringt ihn src/reihenspiel.js. Bauanleitung: docs/questreihen.md.
//
// Personen: 0 bis 5 wie in D.people. Ab 6 stehen sie hier, an festem Ort, mit blick in Grad (0 nach Süden) und figur (Aussehen in bewohner.js: gerade Zahlen Frauen, ungerade Männer). stoff ersetzt die Farbe des Gewands, talar kleidet einen Geistlichen samt Holzkreuz.
const GAESTE=[
 {name:'Apollonia Renz',trade:'Ochsenwirtin',x:149.6,z:53.6,blick:20,figur:8},
 {name:'Veltin Kremer',trade:'Händler',x:-36.65,z:66.5,blick:90,figur:15},
 {name:'Jodok Haug',trade:'Pfarrer',x:-4.4,z:4.6,blick:-60,figur:21,stoff:0x232127,talar:true},
 {name:'Utz Schäfer',trade:'Schäfer',x:-92,z:76,blick:60,figur:3,stoff:0x5f5443},
 {name:'Caspar Rilling',trade:'Schultheiß',x:-17.6,z:-21.4,blick:-90,figur:13}
];
// Jede Zeile: [Person, Text, Dauer der Aufnahme in Sekunden]. Der Schlüssel ist der Dateiname der Stimme: assets/audio/r-<schlüssel>.mp3.
const REDE={
 // Reifen für das Fass (docs/auftraege/05-reifen-fuer-das-fass.md)
 'reifen-1':[1,'Jetzt bricht mir der letzte Reifen! Grad wie ich ihn festzieh.',3.53],
 'reifen-2':[1,'Bis Herbst will die Ochsenwirtin ihr Fass. Durst haben sie ja genug im Ochsen.',4.57],
 'reifen-3':[1,'Schneidest du mir am Hollbach drei Bund frische Weidenruten für die Fassreifen?',3.67],
 'reifen-4':[3,'Schau, gleich bei der Minze stehen die Weiden. Nimm die langen, glatten Ruten.',4.75],
 'reifen-5':[3,'Bieg die Rute mal um deine Hand. Knackt sie, lass sie stehen.',4.0],
 'reifen-6':[1,'Drei Bund Weidenruten! Und so schön lang. Da hast du gut ausgesucht.',4.75],
 'reifen-6b':[1,'Drei Bund, ja. Aber die grauen da knacken mir schon unterm Daumen.',4.03],
 'reifen-7':[1,'Schau, die Rute leg ich ums Fass. Hier, wo die Enden übereinanderliegen, bind ich zu.',6.95],
 'reifen-8':[1,'Hör mal, wie die Dauben klingen! Der Reifen sitzt.',3.02],
 'reifen-8b':[1,'Na ja. Für dies Jahr wird es halten. Klingt halt ein bissle müd.',3.92],
 'reifen-9':[1,'Der kleine Daubenbecher ist für dich. Hab ich selber gemacht. Trink einen auf mich!',4.25],
 // Zu wenig im Sack
 'sack-1':[0,'Sag, kannst du zählen? Zwölf Laibe hab ich immer aus einem Sack gebacken.',4.82],
 'sack-2':[0,'Seit dem Frühjahr sind es bloß noch elf. Und ich back doch nicht anders!',4.14],
 'sack-3':[0,'Das Mehl kommt vom Veltin am Friedrichsplatz. Frag die andern. Aber leise.',4.36],
 'sack-konrad':[2,'Das Wachs für die Kerzen? Ein Pfund, hat er gesagt. Nach drei Tagen war es weg.',5.11],
 'sack-lene':[5,'Meine Wolle vom Veltin hab ich daheim nachgewogen. Da fehlt fast jede zehnte Flocke!',5.44],
 'sack-wirtin':[6,'Salz, Schmalz, Mehl, alles vom Veltin. Und jedes Mal ist der Hafen früher leer.',6.26],
 'sack-veltin':[7,'Zu leicht? Ich wieg jeden Sack vor aller Augen. Da, der Stein. Heb ihn ruhig!',5.83],
 'sack-freundlich':[7,'Ein Säckchen zum Probieren? Freilich. So einen Kunden hab ich gern.',4.75],
 'sack-grob':[7,'Betrug? Pass auf, was du sagst. Da, nimm das Säckchen und wieg es doch selber!',5.29],
 'sack-ende':[0,'Gib her. Das ist zu leicht, das spür ich in der Hand. Zwanzig Jahr back ich schon.',4.25],
 'sack-ende-2':[0,'Bloß ist meine Hand kein Beweis. Die Apollonia im Ochsen, die hat noch eine alte Waage.',4.93],
 // Die Wasserprobe
 'probe-1':[6,'Die Agnes schickt dich? Dann mach die Tür zu. Na ja, wenn hier eine wär.',5.22],
 'probe-2':[6,'Der Pfundstein von meinem Großvater ist ehrlich. Gegen den ist dein Säckchen zu leicht.',5.11],
 'probe-3':[6,'Jetzt brauch ich den Stein vom Veltin. Frag ihn, oder schau dich an seinem Stand um.',5.18],
 'probe-leihen':[7,'Meinen Stein willst du leihen? Meinetwegen. Aber heut Abend liegt er wieder hier.',5.04],
 'probe-nein':[7,'Du schon wieder. Für dich ist mein Stand zu.',2.95],
 'probe-ertappt':[7,'Leise! Das Wachs war schon drin, als ich den Stein gekauft hab. Glaub ich.',4.9],
 'probe-still':[7,'Jeden Heller zahl ich zurück, beim heiligen Ulrich! Und der Stein kommt in den Bach.',4.79],
 'probe-laut':[7,'Vor dem ganzen Dorf? Dann kauft mir hier keiner mehr auch nur eine Nadel ab.',4.39],
 'probe-wirtin':[6,'Hohl, und mit Wachs zugemacht! Wegen so was gab es anno vierzehn den Aufstand.',4.97],
 'probe-wirtin-2':[6,'Den häng ich in die Stube, dass ihn jeder sieht. Der Veltin wiegt hier nichts mehr.',4.72],
 'probe-dank-still':[6,'Der Veltin hat mir heut das Salz nachgewogen. Ungefragt! Das warst doch du.',5.04],
 'probe-dank-laut':[6,'Das ganze Dorf redet von dem hohlen Stein. Jetzt wiegt jeder nach. Gut so.',4.86],
 'probe-lohn':[6,'Da, das Messer war von meinem Mann. Bei dir ist es besser aufgehoben als in der Truhe.',5.11],
 // Danach und zwischendurch
 'plausch-wirtin':[6,'Setz dich nur. Wer hier steht, der macht mir die andern durstig.',4.21],
 'plausch-fass-gut':[6,'Dem Jakob sein Fass ist dicht wie ein Stein. Da hast du gute Ruten gebracht.',4.57],
 'plausch-fass-schlecht':[6,'Sag dem Jakob, sein Fass tropft. Was hat der bloß für Ruten genommen?',4.32],
 'plausch-veltin':[7,'Nadeln, Salz, Wachs, Wolle! Schau nur, schauen kostet nichts.',4.75],
 'plausch-veltin-still':[7,'Neuer Stein, mit Marke vom Amt. Heb ihn ruhig. Diesmal darfst du wirklich.',5.04],
 'plausch-veltin-laut':[7,'Mit dir red ich nicht mehr. Morgen pack ich zusammen und zieh nach Reutlingen.',4.21],
 'plausch-agnes-still':[0,'Zwei Säcke hat mir der Veltin hingestellt. Einfach so! Was hast du dem bloß gesagt?',4.97],
 'plausch-agnes-laut':[0,'Jetzt hol ich mein Mehl selber in Mähringen. Weit, aber der Sack ist voll.',4.18],
 'plausch-jakob':[1,'Wenn ich bei der Agnes anklopf, dann ruf ich gleich noch nach einem Wecken!',3.71],
 // Der fehlende Riemen
 'riemen-1':[2,'Hast du heut Mittag die Glocke gehört? Ich auch nicht. Der Klöppel liegt am Boden.',4.72],
 'riemen-2':[2,'Der Riemen ist weg, an dem er hängt. Gutes Hirschleder! Heut früh war er noch da.',5.01],
 'riemen-3':[2,'Der Veit war im Turm, und der Jakob braucht Leder. Frag sie. Aber klag keinen an!',5.15],
 'riemen-veit':[4,'Ich hab bloß nach dem Balken gesehen. Da lag der Riemen unten auf der Stufe.',4.25],
 'riemen-veit-2':[4,'Frisch gefettet war er. Den hat einer hingelegt, nicht verloren.',4.21],
 'riemen-jakob':[1,'Leder brauch ich immer. Aber aus dem Turm? Da ess ich lieber meinen Schlegel!',5.15],
 'riemen-jakob-2':[1,'Die Lene hab ich dort gesehen. Mit der Hand unter der Schürze.',3.71],
 'riemen-lene':[5,'Ja, ich war es. Voller Fett lag er da. Ich hab gedacht, den wirft er weg!',5.87],
 'riemen-lene-2':[5,'Jetzt hat ihn der Schäfer. Einen ganzen Sack Wolle hat er mir dafür gegeben.',4.57],
 'riemen-mut':[5,'Selber hingehen? Mir zittern die Knie. Aber recht hast du. Ich geh gleich.',5.26],
 'riemen-dank':[5,'Das vergess ich dir nicht. Und wenn du mal Leinen brauchst, dann komm zu mir.',4.21],
 'riemen-neu-veit':[4,'Nimm den Riemen von meiner Axt. Rindsleder, der hält. Ich bind sie halt mit Hanf.',4.79],
 'riemen-neu-veltin':[7,'Für die Glocke? Da, Rossleder, zwei Finger breit. Von der Kirche nehm ich nichts.',6.12],
 'riemen-ende-mut':[2,'Die Lene war schon da und hat geweint. Dabei hab ich ihn selber liegen lassen!',4.1],
 'riemen-ende-still':[2,'Keiner war es? Hm. Dann hat ihn eine Krähe geholt. Eine mit langen Fingern.',4.93],
 'riemen-ende':[2,'Gib her, ich häng den Klöppel ein. Und du halt dir besser die Ohren zu!',3.78],
 // Besuch aus Mähringen
 'besuch-1':[8,'Na endlich, sie läutet wieder! Ich bin der Jodok, der Pfarrer. Morgen ist hier Messe.',6.37],
 'besuch-2':[8,'Aber drinnen sieht es aus wie im Hühnerstall. Kerzen brauch ich, und ein Altartuch.',5.69],
 'besuch-3':[8,'Und etwas, das gut riecht. Frag herum. Du kennst die Leute hier besser als ich.',5.26],
 'besuch-veltin':[7,'Zwei Wachskerzen für die Messe? Da, nimm. Und sag dem Pfarrer, von wem sie sind.',5.62],
 'besuch-wirtin':[6,'Wachs hab ich keins, bloß Talglichter vom Hammel. Hell sind die auch. Sie stinken halt.',6.23],
 'besuch-lene-mut':[5,'Nimm das Tuch da vom Stuhl. Ich bin der Kirche noch was schuldig.',3.46],
 'besuch-lene-dank':[5,'Mein gutes Leinen? Für dich schon. Du hast ja auch was für mich getan.',4.64],
 'besuch-elsbeth':[3,'Salbei und Rosmarin. Häng den Strauß an die Tür, dann riecht es bis zum Altar.',5.44],
 'besuch-wachs':[8,'Wachs und Leinen und Salbei. So riecht der Sonntag! Das hast du gut gemacht.',6.08],
 'besuch-talg':[8,'Talg? Jetzt riecht die ganze Kirche nach Hammel. Na ja. Hell ist es immerhin.',5.62],
 'besuch-frage':[8,'Aber sag mir noch eins. Warum war die Glocke heut Mittag stumm?',4.0],
 'besuch-lene':[8,'Die Weberin? Dann webt sie mir ein neues Altartuch, und die Sache ist vergessen.',4.57],
 'besuch-konrad':[8,'Der Konrad! Vergesslich war er schon als Bub. Ich red mit ihm. In aller Ruhe.',6.05],
 'besuch-kraehe':[8,'Eine Krähe. Soso. Dann beten wir morgen für die Krähe. Und ein bissle auch für dich.',6.52],
 'besuch-lohn':[8,'Da, ein Rosenkranz aus Birnholz. Den hat mein Vorgänger schon glatt gebetet.',5.04],
 // Unterm Burghügel
 'burg-1':[4,'Hörst du, wie es im Turm knarrt? Der Balken unter der Glocke ist morsch.',4.14],
 'burg-2':[4,'Oben auf der Burg liegt altes Eichenholz. Klopf dran! Klingt es hell, ist es gesund.',5.22],
 'burg-elsbeth':[3,'Auf der Burg hat meine Ahne noch Mauern gesehen. Nimm nicht alles mit von dort.',4.57],
 'burg-zeichen':[4,'Ein Beil mit drei Kerben? Das ist das Zeichen von meinem Großvater!',4.32],
 'burg-zeichen-2':[4,'Dann hat er dort oben gebaut. Und nie was gesagt! Such du den Balken aus. Ich trau dir.',5.76],
 'burg-ahn':[4,'Du bringst den vom Großvater! Jetzt trägt er die Glocke. Da schlaf ich gleich besser.',5.11],
 'burg-glatt':[4,'Den glatten? Gut so. Dem Großvater seiner soll liegen, wo er ihn hingelegt hat.',5.04],
 'burg-lohn':[4,'Der Kreisel ist aus dem morschen Balken. Das letzte gute Stück. Lass ihn tanzen!',4.75],
 // Danach
 'plausch-jodok-stumm':[8,'Den ganzen Weg von Mähringen bin ich gelaufen. Und hier läutet nicht mal die Glocke!',4.93],
 'plausch-jodok':[8,'Morgen läutet der Konrad, und ich steh pünktlich da. Wenn der Riemen hält.',5.08],
 'plausch-lene-tuch':[5,'Ein Altartuch soll ich weben, drei Ellen lang! Na ja. Billig bin ich davongekommen.',6.19],
 'plausch-konrad-pfarrer':[2,'Vergesslich, sagt der Pfarrer! Wo hab ich denn jetzt den Schlüssel hingelegt?',3.96],
 'plausch-konrad-kraehe':[2,'Für eine Krähe will er beten! Was hast du dem Pfarrer bloß erzählt?',4.0],
 'plausch-veit-ahn':[4,'Jeden Abend, wenn es läutet, denk ich: Gut gemacht, Großvater.',3.82],
 'plausch-veit-glatt':[4,'Am Sonntag geh ich auf die Burg und zeig meinem Buben das Zeichen.',3.6],
 // Das verlorene Lamm
 'lamm-1':[9,'Hast du ein Lamm gesehen? Weiß, mit schwarzem Ohr. Seit heut Nacht fehlt es mir.',5.26],
 'lamm-2':[9,'Es hat ein Glöckchen am Hals. Geh du suchen! Ich kann hier nicht weg.',4.0],
 'lamm-agnes':[0,'Ein Lamm? Das hat mir in den Mehlsack geniest! Dann ist es die Gasse hinauf.',4.93],
 'lamm-elsbeth':[3,'Mein halber Salbei ist weg. Ein Hase war das nicht! Zur Brunnenstraße ist es gerannt.',5.72],
 'lamm-dank':[9,'Da bist du ja, du Streunerin! Vergelt es dir Gott, dass du sie heimbringst.',4.82],
 'lamm-riemen':[9,'Aus dem Kirchturm? Den hat mir die Weberin gegeben! Da, nimm. Ein Strick tut es auch.',5.69],
 'lamm-schoen':[9,'Gell, ein schöner Riemen. So weiches Leder findest du auf keinem Markt.',4.9],
 'lamm-lohn':[9,'Die Flöte hab ich im Winter geschnitzt. Blas leise, sonst laufen dir alle nach.',4.93],
 'lamm-konrad':[2,'Mein Riemen! Jetzt hab ich zwei. Einen für die Glocke und einen für die Hose.',5.08],
 // Kranke Klauen
 'klauen-1':[9,'Drei Schafe hinken mir. Die Klauen sind heiß und faul. Geht das um, dann bin ich arm.',6.05],
 'klauen-bitter':[9,'Drei Gulden zahl ich wegen dir! Aber die Schafe können nichts dafür. Drei hinken.',5.9],
 'klauen-2':[9,'Die Elsbeth kennt ein Kraut. Frag du sie. Zu mir sagt sie bloß, ich stink nach Schaf.',5.58],
 'klauen-elsbeth':[3,'Schafgarbe und Eichenrinde, daraus koch ich einen Sud. Drei Hände voll brauch ich.',5.36],
 'klauen-elsbeth-2':[3,'Weiße Blüten, hörst du? Das Gelbe ist Hahnenfuß. Der brennt auf der Haut.',5.26],
 'klauen-gut':[3,'Lauter Weißes, und gute Rinde. Jetzt noch sieden. Da, trag den Topf vorsichtig.',5.58],
 'klauen-gelb':[3,'Da ist Hahnenfuß drin! Siehst du das Gelbe? Das brennt den Schafen die Haut weg.',5.0],
 'klauen-nochmal':[3,'Recht so. Drüben am Bach steht noch genug. Weiß, hörst du? Nicht gelb!',4.79],
 'klauen-trotzdem':[3,'Auf deine Verantwortung! Ich tu Schmalz dazu, dann brennt es halb so arg.',4.5],
 'klauen-nachher':[3,'Siehst du, geht doch. Jetzt sieden, und dann trägst du mir den Topf hinunter.',4.43],
 'klauen-ende-gut':[9,'Schau, sie tritt schon wieder auf! Sag der Elsbeth, ich wasch mich, bevor ich komm.',4.86],
 'klauen-ende-scharf':[9,'Geschrien haben sie, als wär der Wolf da. Na ja. Hinken tun sie bloß noch halb.',5.51],
 'klauen-lohn':[9,'Da, ein Säckchen Wolle. Die feinste, vom Hals. Für ein Kissen reicht es.',4.97],
 'klauen-lohn-bitter':[9,'Da, ein Säckchen Wolle. Ich bleib keinem was schuldig. Dir auch nicht.',4.79],
 // Der versetzte Stein
 'stein-1':[10,'Du kommst viel herum. Unten am Hollbach steht ein Grenzstein drei Schritt zu weit.',5.44],
 'stein-2':[10,'Alle sagen, der Schäfer war es. Schau dir den Stein an und hör dich um.',4.72],
 'stein-3':[10,'Aber sei gescheit. Was du mir sagst, das gilt. Einer muss dafür zahlen.',5.0],
 'stein-utz':[9,'Ich? Meine Schafe fressen Gras und keine Steine! Frag lieber, wer einen Wagen hat.',5.69],
 'stein-veit':[4,'Der Stein? Ja. Im Frühjahr ist mein Wagen dran hängen geblieben. Da hat es geruckt.',5.72],
 'stein-veit-2':[4,'Ich hätt was sagen sollen. Aber auf so was steht Strafe. Und ich hab vier Kinder.',5.29],
 'stein-jakob':[1,'Der Schäfer war es, das weiß doch jeder! Gesehen? Nein. Gesehen hab ich nichts.',5.72],
 'stein-aussage':[10,'So, jetzt red. Wer hat den Stein versetzt?',3.17],
 'stein-urteil-veit':[10,'Der Veit, mit dem Wagen? Dann setzt du ihn zurück, und er zahlt den Umtrunk.',4.82],
 'stein-urteil-utz':[10,'Hab ich es doch gewusst! Dann zahlt er drei Gulden. Und du setzt den Stein zurück.',5.15],
 'stein-urteil-keiner':[10,'Keiner also. Dann zahlt das ganze Dorf, und alle schimpfen auf mich. Danke schön!',5.33],
 'stein-ende':[10,'Steht er wieder auf den Scherben? Gut. Die legt man drunter, damit keiner lügen kann.',4.97],
 'stein-lohn':[10,'Fünf Heller aus der Gemeindekasse. Zähl nach! Ich mach das auch immer.',4.25],
 // Danach
 'plausch-utz':[9,'Zweihundert Stück hab ich. Die andern stehen drüben auf der Brache.',3.96],
 'plausch-utz-gut':[9,'Alle fressen wieder, und keins hinkt. So soll ein Herbst anfangen.',4.61],
 'plausch-utz-riemen':[9,'Der Riemen hält. Das Lamm hör ich jetzt bis hinunter an den Bach.',4.28],
 'plausch-utz-schuld':[9,'Drei Gulden! Für einen Stein, den ich nie angerührt hab. Such deine Lämmer selber.',5.65],
 'plausch-veit-schuld':[4,'Jetzt zahlt der Schäfer für mich. Ich schlaf nicht mehr gut. War das recht von uns?',5.51],
 'plausch-veit-umtrunk':[4,'Den Umtrunk hab ich bezahlt. War gar nicht so teuer. Und leichter ist mir auch.',4.9],
 'plausch-caspar':[10,'Ich bin der Schultheiß. Wer Streit hat, kommt zu mir. Also kommen alle.',4.93],
 'plausch-caspar-keiner':[10,'Acht Heller zahlt jedes Haus. Und wem schimpfen sie nach? Mir!',4.39],
 // Die Gans, die Jettenburg fraß
 'gans-bild-1':[5,'Ich näh eine Gans, die unser ganzes Dorf verschluckt. Zum Lachen für den Markt!',4.72],
 'gans-bild-2':[5,'Aber der Stoff reicht bloß für drei Häuser. Drei! Wie soll da ein Dorf drauf?',4.97],
 'gans-bild-3':[5,'Schau dir den Brunnen an und das Rathaus. Woran kennst du sie, wenn es dunkel ist?',4.97],
 'gans-naht-1':[5,'Ein spitzes Dach und ein runder Bogen. Halt mir mal den Faden!',3.89],
 'gans-naht-2':[5,'Und den Hut hab ich vom Veltin abgeschaut. Der kriegt den Hals auch nie voll.',4.43],
 'gans-naht-3':[5,'Jetzt fehlt mir das dritte Haus. Was frisst sie zuerst?',3.82],
 'gans-backhaus':[5,'Dann näh ich eine Ofentür drauf. Ob die Agnes lacht? Ich glaub schon.',4.36],
 'gans-ochsen':[5,'Den Ochsen, freilich! Mit Hörnern. Da hat sie was zu kauen.',4.28],
 'gans-bild-lohn':[5,'Da, vom blauen Leinen ist was übrig. Für dich. Du hast gute Augen.',5.11],
 'gans-maul-1':[4,'Der Lene bau ich einen Gänseschnabel. Schnappt tadellos. Einmal.',4.32],
 'gans-maul-2':[4,'Danach hängt er fest, und einer muss der Gans den Hals umdrehen.',4.18],
 'gans-maul-3':[4,'Der neue hängt am Tuchstand. Zieh an einer Schnur und sag mir, was sich rührt.',4.32],
 'gans-hebel-rot':[4,'Von allein wieder auf? Das hat bei mir noch keiner getan.',3.53],
 'gans-hebel-flachs':[4,'Es wackelt was? Ach, der Klotz. Den hab ich bloß noch nicht abgesägt.',4.39],
 'gans-hebel':[4,'Hinten steht noch ein Stück Holz über. Soll ich das wegsägen?',3.2],
 'gans-klotz-dran':[4,'Als Gewicht! Und ich Depp säg das jedes Mal ab. Drei Schnäbel sind schon hin.',5.4],
 'gans-klotz-ab':[4,'Hab ich auch gemeint. So, weg damit. Jetzt sieht er sauber aus.',4.0],
 'gans-maul-lohn':[4,'Da, zwei Äpfel. Die Gans kriegt keinen, die hat ein ganzes Dorf.',4.21],
 'gans-hut-1':[3,'Auf der Gans sitzt ja dem Veltin sein Hut! Das Nachbarskind hat ihn gleich erkannt.',5.0],
 'gans-hut-laut':[3,'Der Mann hat schon alles verloren. Muss er jetzt auch noch der Narr sein?',3.89],
 'gans-hut-still':[3,'Du weißt was über ihn, gell? Ich seh dir das an. Soll es jetzt die Gans verraten?',4.61],
 'gans-hut-2':[3,'Weggeschaut haben wir alle. So einen Hut hätten wir auch verdient.',3.56],
 'gans-wahl-hut':[3,'Gut. Aber dann schau auch hin, wenn das Lachen aufhört.',3.06],
 'gans-wahl-alle':[3,'Mein Haus auch? Recht so. Dann lach ich wenigstens über mich selber.',3.96],
 'gans-glatt':[5,'Geschnappt hat sie wie eine echte! Die Kleinen haben sich hinter mir versteckt.',4.43],
 'gans-klemmt':[5,'Beim letzten Haus ist sie stecken geblieben! Da haben sie am lautesten gelacht.',4.36],
 'gans-ende-hut':[5,'Dann ist einer gegangen, den Hut in der Hand. Da war es auf einmal still.',4.54],
 'gans-ende-alle':[5,'Und jeder hat seinen Hut gesucht! Sogar der Schultheiß hat gegrinst.',4.07],
 'gans-lohn':[5,'Die Feder ist für dich. Und wenn du wieder spielen willst, zieh am roten Ring.',4.54],
 'plausch-lene-hut':[5,'Seit der Gans probiert hier keiner mehr einen Hut an.',3.17],
 'plausch-lene-alle':[5,'Nächstes Mal frisst die Gans mich zuerst. Das haben die Kinder so bestimmt.',4.36],
 'plausch-veltin-gans-still':[7,'Die Gans trägt meinen Hut. Hat da einer geschwatzt? Du doch nicht!',4.64],
 'plausch-veltin-gans-laut':[7,'Sogar die Kinder schnattern mir nach. Ja, lach du nur.',4.1],
 'plausch-veltin-gans-alle':[7,'Ein Hut für jedes Haus! Da hab ich selber lachen müssen.',3.74]
};
// Eine Reihe fasst Aufträge zusammen, die eine Geschichte erzählen.
const REIHEN=[
 {id:'pfund',titel:'Das leichte Pfund',auftraege:['reifen','sack','probe']},
 {id:'glocke',titel:'Die stumme Glocke',auftraege:['riemen','besuch','burg']},
 {id:'herde',titel:'Fremde Herde',auftraege:['lamm','klauen','stein']},
 {id:'gans',titel:'Die Gans, die Jettenburg fraß',auftraege:['gansbild','gansmaul','gansspiel']}
];
// Bedingungen (wenn): fertig [Aufträge], schalter [gesetzt], ohne [nicht gesetzt]. Alles muss gelten.
//
// Ein Auftrag: titel, lohn, wenn, stufen. Die Stufe 'angebot' ist das erste Gespräch, vorher steht nichts im Buch.
// Eine Stufe: aufgabe (Buchtext), hinweis (Zeile auf der Rolle), ziele, brauche (Zahl der nötigen Ziele, sonst alle ohne frei), nach (nächste Stufe).
// Ein Ziel ist ein Gespräch {person, rede, wahl} oder ein Ort {ort, aktion, x, z, hoehe, richtung/dreh (Drehung des Orts oder des Gegenstands), ding, danach, bleibt, fund, klang, fassung (des Klangs), handlung, greift}. handlung nennt die Bewegung der eigenen Hand aus handpose.js, greift das Ding darin, wenn es nicht das aus gibt oder nimmt ist. spielt: Bewegung an Lenes Gans, die bei Kontakt der Hand beginnt ('rot', 'hell' oder 'spiel'). bleibt: Was der Spieler nicht genommen hat, steht auch nach der Stufe noch da. klang nennt einen Klang für klangAn(), ohne fassung wechselt sie zufällig. Beide kennen:
//  wenn (sonst gibt es das Ziel nicht), frei (hilft, ist aber nicht nötig), setzt [Schalter], gibt/nimmt {Gegenstand: Anzahl}, laeutet (Schläge der Kirchenglocke), nach (springt sofort weiter).
// rede: Schlüssel aus REDE oder {wenn, zeile}. wahl: [{text, rede, wenn (sonst steht die Antwort nicht zur Wahl), setzt, gibt, nimmt, nach}]. fund: Text, der nach der Aktion erscheint.
// nach:'fertig' beendet den Auftrag.
const NEBEN={
 reifen:{titel:'Reifen für das Fass',lohn:'Ein kleiner Daubenbecher',stufen:{
  angebot:{aufgabe:'Sprich mit Jakob Binder an der Werkstatt',nach:'ruten',ziele:[{person:1,rede:['reifen-1','reifen-2','reifen-3']}]},
  ruten:{aufgabe:'Schneide drei Bund Weidenruten am Hollbach',hinweis:'Elsbeth kennt die Weiden am Bach',brauche:3,nach:'bringen',ziele:[
   {person:3,rede:['reifen-4','reifen-5'],frei:true},
   ...[[-116.6,90.9],[-109.5,90.7],[-101.6,95.6]].map(([x,z])=>({ort:'Weiden am Hollbach',aktion:'Glatte Ruten schneiden',x,z,hoehe:2.35,ding:'weideGlatt',danach:'weg',bleibt:true,klang:'Rute',handlung:'pfluecken',gibt:{weidenruten:1}})),
   ...[[-113.6,99.4],[-98.6,103]].map(([x,z])=>({ort:'Weiden am Hollbach',aktion:'Graue Ruten schneiden',x,z,hoehe:2.35,ding:'weideGrau',danach:'weg',bleibt:true,klang:'Rute',handlung:'pfluecken',gibt:{weidenruten:1},setzt:['ruten-sproede'],fund:'Die Ruten knacken beim Schneiden'}))
  ]},
  bringen:{aufgabe:'Bring Jakob Binder die Ruten zur Werkstatt',hinweis:'Geschnitten · Drei Bund Weidenruten',nach:'fertig',ziele:[
   {person:1,rede:[{wenn:{ohne:['ruten-sproede']},zeile:'reifen-6'},{wenn:{schalter:['ruten-sproede']},zeile:'reifen-6b'},'reifen-7',
    {wenn:{ohne:['ruten-sproede']},zeile:'reifen-8'},{wenn:{schalter:['ruten-sproede']},zeile:'reifen-8b'},'reifen-9'],nimmt:{weidenruten:3},gibt:{daubenbecher:1}}]}
 }},
 sack:{titel:'Zu wenig im Sack',lohn:'Ein Stück Zwetschgenfladen',stufen:{
  angebot:{aufgabe:'Sprich mit Agnes Beck',nach:'fragen',ziele:[{person:0,rede:['sack-1','sack-2','sack-3']}]},
  fragen:{aufgabe:'Frag zwei Leute nach Veltins Ware',hinweis:'Konrad, Lene und die Ochsenwirtin kaufen bei ihm',brauche:2,nach:'haendler',ziele:[
   {person:2,rede:['sack-konrad']},{person:5,rede:['sack-lene']},{person:6,rede:['sack-wirtin']}]},
  haendler:{aufgabe:'Stell Veltin Kremer am Friedrichsplatz zur Rede',hinweis:'Allen fehlt etwas',nach:'zurueck',ziele:[
   {person:7,rede:['sack-veltin'],gibt:{mehlprobe:1},wahl:[
    {text:'Ich nehme ein Säckchen Mehl zum Probieren.',rede:['sack-freundlich']},
    {text:'Du betrügst die Agnes!',rede:['sack-grob'],setzt:['veltin-gewarnt']}]}]},
  zurueck:{aufgabe:'Bring Agnes Beck das Säckchen Mehl',hinweis:'Erhalten · Ein Säckchen Mehl',nach:'fertig',ziele:[
   {person:0,rede:['sack-ende','sack-ende-2'],gibt:{fladen:1}}]}
 }},
 probe:{titel:'Die Wasserprobe',lohn:'Das Messer des Wirts',wenn:{fertig:['sack']},stufen:{
  angebot:{aufgabe:'Sprich mit Apollonia Renz am Ochsen',nach:'stein',ziele:[{person:6,rede:['probe-1','probe-2','probe-3'],nimmt:{mehlprobe:1}}]},
  stein:{aufgabe:'Besorg den Gewichtsstein von Veltin',hinweis:'Frag ihn, oder sieh dich an seinem Stand um',brauche:1,ziele:[
   {person:7,wenn:{ohne:['veltin-gewarnt']},rede:['probe-leihen'],gibt:{gewichtsstein:1},setzt:['stein-geliehen'],nach:'wasser'},
   {person:7,wenn:{schalter:['veltin-gewarnt']},rede:['probe-nein'],frei:true},
   {ort:'Veltins Stand',aktion:'Kleinen Stein prüfen',x:-35.45,z:67.1,hoehe:1.4,klang:'Stein',handlung:'aufnehmen',greift:'gewichtsstein',fund:'Eingeschlagene Marke, der Boden ist glatt. Der ist echt.',frei:true},
   {ort:'Veltins Stand',aktion:'Großen Stein prüfen',x:-35.45,z:65.95,hoehe:1.4,ding:'pfundstein',danach:'weg',klang:'Stein',handlung:'aufnehmen',fund:'Unten klebt Wachs. Du steckst den Stein ein.',gibt:{gewichtsstein:1},nach:'wasser'}]},
  wasser:{aufgabe:'Leg den Stein in den Brunnen der Brunnenstraße',hinweis:'Erhalten · Veltins Gewichtsstein',nach:'urteil',ziele:[
   {ort:'Brunnenstraße',aktion:'Stein ins Wasser legen',x:56.58,z:31.14,hoehe:1.96,klang:'Steinwasser',handlung:'geben',greift:'gewichtsstein',fund:'Blasen steigen aus dem Wachs. Der Stein ist hohl!'}]},
  urteil:{aufgabe:'Entscheide: zu Veltin oder zu Apollonia?',hinweis:'Der Stein ist hohl',brauche:1,ziele:[
   {person:7,rede:['probe-ertappt'],nimmt:{gewichtsstein:1},wahl:[
    {text:'Zahl allen zurück, dann schweige ich.',rede:['probe-still'],setzt:['veltin-still'],nach:'bericht'},
    {text:'Das erfährt das ganze Dorf.',rede:['probe-laut'],setzt:['veltin-laut'],nach:'bericht'}]},
   {person:6,rede:['probe-wirtin','probe-wirtin-2','probe-lohn'],nimmt:{gewichtsstein:1},gibt:{wirtsmesser:1},setzt:['veltin-laut'],nach:'fertig'}]},
  bericht:{aufgabe:'Geh zu Apollonia Renz am Ochsen',hinweis:'Du hast entschieden',nach:'fertig',ziele:[
   {person:6,rede:[{wenn:{schalter:['veltin-still']},zeile:'probe-dank-still'},{wenn:{schalter:['veltin-laut']},zeile:'probe-dank-laut'},'probe-lohn'],gibt:{wirtsmesser:1}}]}
 }},
 riemen:{titel:'Der fehlende Riemen',lohn:'Eine Schwalbenfeder vom Turm',stufen:{
  angebot:{aufgabe:'Sprich mit Konrad Sauter an der Kirche',nach:'spuren',ziele:[{person:2,rede:['riemen-1','riemen-2','riemen-3']}]},
  spuren:{aufgabe:'Finde zwei Spuren zum Glockenriemen',hinweis:'Frag Veit und Jakob, sieh dir die Kirchenstufe an',brauche:2,nach:'lene',ziele:[
   {person:4,rede:['riemen-veit','riemen-veit-2']},{person:1,rede:['riemen-jakob','riemen-jakob-2']},
   {ort:'Kirchenstufe von St. Ulrich',aktion:'Stufe absuchen',handlung:'aufnehmen',x:-12.04,z:3.14,richtung:.54,hoehe:1,ding:'fussel',danach:'weg',klang:'Aufheben',fund:'Ein Fettfleck, daneben blaue Wolle. Frisch gefärbt.'}]},
  lene:{aufgabe:'Sprich mit Lene Weber über den Riemen',hinweis:'Alles führt zur Weberin',nach:'ersatz',ziele:[
   {person:5,rede:['riemen-lene','riemen-lene-2'],wahl:[
    {text:'Geh selber zum Konrad und sag es ihm.',rede:['riemen-mut'],setzt:['lene-mut']},
    {text:'Von mir erfährt es keiner.',rede:['riemen-dank'],setzt:['lene-gedeckt']}]}]},
  ersatz:{aufgabe:'Besorg einen neuen Riemen für den Klöppel',hinweis:'Veit und der Händler haben Leder',brauche:1,nach:'haengen',ziele:[
   {person:4,rede:['riemen-neu-veit'],gibt:{riemen:1}},
   {person:7,wenn:{ohne:['veltin-laut']},rede:['riemen-neu-veltin'],gibt:{riemen:1}}]},
  haengen:{aufgabe:'Bring Konrad Sauter den neuen Riemen',hinweis:'Erhalten · Ein Lederriemen',nach:'fertig',ziele:[
   {person:2,rede:[{wenn:{schalter:['lene-mut']},zeile:'riemen-ende-mut'},{wenn:{schalter:['lene-gedeckt']},zeile:'riemen-ende-still'},'riemen-ende'],nimmt:{riemen:1},gibt:{schwalbenfeder:1},laeutet:3}]}
 }},
 besuch:{titel:'Besuch aus Mähringen',lohn:'Ein Rosenkranz aus Birnholz',wenn:{fertig:['riemen']},stufen:{
  angebot:{aufgabe:'Sprich mit Pfarrer Jodok an der Kirche',nach:'sammeln',ziele:[{person:8,rede:['besuch-1','besuch-2','besuch-3']}]},
  sammeln:{aufgabe:'Besorg Kerzen, ein Altartuch und Kräuter',hinweis:'Kerzen haben der Händler und die Ochsenwirtin',brauche:3,nach:'schmuecken',ziele:[
   {person:7,wenn:{ohne:['veltin-laut','kerzen']},rede:['besuch-veltin'],gibt:{kerzen:2},setzt:['kerzen']},
   {person:6,wenn:{ohne:['kerzen']},rede:['besuch-wirtin'],gibt:{kerzen:2},setzt:['kerzen','talg']},
   {person:5,rede:[{wenn:{schalter:['lene-mut']},zeile:'besuch-lene-mut'},{wenn:{schalter:['lene-gedeckt']},zeile:'besuch-lene-dank'}],gibt:{altartuch:1}},
   {person:3,rede:['besuch-elsbeth'],gibt:{kraeuterstrauss:1}}]},
  schmuecken:{aufgabe:'Schmück die Kirchentür von St. Ulrich',hinweis:'Kerzen, Altartuch und Kräuter sind beisammen',nach:'frage',ziele:[
   {ort:'Kirchentür von St. Ulrich',aktion:'Strauß und Kerzen richten',handlung:'geben',greift:'kraeuterstrauss',x:-12.04,z:3.14,richtung:.54,hoehe:2.2,ding:'kirchenschmuck',danach:'da',klang:'Kerze',nimmt:{kerzen:2,altartuch:1,kraeuterstrauss:1},fund:'Es duftet nach Salbei und Rosmarin.'}]},
  frage:{aufgabe:'Zeig Pfarrer Jodok die Kirche',hinweis:'Alles ist gerichtet',nach:'fertig',ziele:[
   {person:8,rede:[{wenn:{ohne:['talg']},zeile:'besuch-wachs'},{wenn:{schalter:['talg']},zeile:'besuch-talg'},'besuch-frage'],gibt:{rosenkranz:1},laeutet:3,wahl:[
    {text:'Lene hat den Riemen vertauscht.',rede:['besuch-lene','besuch-lohn'],setzt:['jodok-lene']},
    {text:'Konrad hat ihn liegen lassen.',rede:['besuch-konrad','besuch-lohn'],setzt:['jodok-konrad']},
    {text:'Eine Krähe hat ihn geholt.',rede:['besuch-kraehe','besuch-lohn'],setzt:['jodok-kraehe']}]}]}
 }},
 burg:{titel:'Unterm Burghügel',lohn:'Ein Kreisel aus Eichenholz',wenn:{fertig:['riemen']},stufen:{
  angebot:{aufgabe:'Sprich mit Veit Zimmermann',nach:'suche',ziele:[{person:4,rede:['burg-1','burg-2']}]},
  suche:{aufgabe:'Finde auf der Burg zwei gesunde Balken',hinweis:'Klopf an das alte Holz und hör hin',brauche:2,nach:'zeichen',ziele:[
   {person:3,rede:['burg-elsbeth'],frei:true},
   {ort:'Auf der Burg',aktion:'An den Balken klopfen',handlung:'klopfen',x:21,z:30,hoehe:1.1,ding:'balkenMorsch',dreh:.5,klang:'Balken',fassung:2,fund:'Dumpf. Da sitzt der Wurm drin.',frei:true},
   {ort:'Auf der Burg',aktion:'An den Balken klopfen',handlung:'klopfen',x:24.5,z:29.5,hoehe:1.1,klang:'Balken',fassung:0,fund:'Hell und klar. Der ist gesund.'},
   {ort:'Auf der Burg',aktion:'An den Balken klopfen',handlung:'klopfen',x:23,z:26.5,hoehe:1.1,klang:'Balken',fassung:1,fund:'Hell! Unter dem Moos ist ein Beil mit drei Kerben eingeschnitten.'}]},
  zeichen:{aufgabe:'Erzähl Veit Zimmermann von dem Zeichen',hinweis:'Zwei Balken klingen gesund',nach:'holen',ziele:[{person:4,rede:['burg-zeichen','burg-zeichen-2']}]},
  holen:{aufgabe:'Hol einen Balken von der Burg',hinweis:'Den glatten oder den mit dem Zeichen',brauche:1,nach:'ablegen',ziele:[
   {ort:'Auf der Burg',aktion:'Glatten Balken nehmen',handlung:'aufnehmen',x:24.5,z:29.5,dreh:-.35,hoehe:1.1,ding:'balkenGlatt',danach:'weg',bleibt:true,klang:'Aufheben',gibt:{balken:1}},
   {ort:'Auf der Burg',aktion:'Balken mit dem Zeichen nehmen',handlung:'aufnehmen',x:23,z:26.5,dreh:.15,hoehe:1.1,ding:'balkenZeichen',danach:'weg',bleibt:true,klang:'Aufheben',gibt:{balken:1},setzt:['balken-ahn']}]},
  ablegen:{aufgabe:'Leg den Balken am Turm von St. Ulrich ab',hinweis:'Auf der Schulter · Ein Eichenbalken',brauche:1,nach:'melden',ziele:[
   {ort:'Turm von St. Ulrich',aktion:'Balken ablegen',handlung:'geben',x:-1.7,z:-3.1,richtung:.54,hoehe:1.1,ding:'balkenGlatt',danach:'da',bleibt:true,klang:'Ablegen',wenn:{ohne:['balken-ahn']},nimmt:{balken:1}},
   {ort:'Turm von St. Ulrich',aktion:'Balken ablegen',handlung:'geben',x:-1.7,z:-3.1,richtung:.54,hoehe:1.1,ding:'balkenZeichen',danach:'da',bleibt:true,klang:'Ablegen',wenn:{schalter:['balken-ahn']},nimmt:{balken:1}}]},
  melden:{aufgabe:'Sag Veit Zimmermann, dass der Balken da ist',hinweis:'Der Balken liegt am Turm',nach:'fertig',ziele:[
   {person:4,rede:[{wenn:{schalter:['balken-ahn']},zeile:'burg-ahn'},{wenn:{ohne:['balken-ahn']},zeile:'burg-glatt'},'burg-lohn'],gibt:{kreisel:1}}]}
 }},
 lamm:{titel:'Das verlorene Lamm',lohn:'Eine geschnitzte Flöte',wenn:{fertig:['riemen']},stufen:{
  angebot:{aufgabe:'Sprich mit dem Schäfer am Hollbach',nach:'suche',ziele:[{person:9,rede:['lamm-1','lamm-2']}]},
  suche:{aufgabe:'Finde zwei Spuren von dem Lamm',hinweis:'Frag im Dorf und sieh dir die Zäune an',brauche:2,nach:'fangen',ziele:[
   {person:0,rede:['lamm-agnes']},{person:3,rede:['lamm-elsbeth']},
   {ort:'Zaun an der Gasse',aktion:'Wolle am Zaun ansehen',handlung:'aufnehmen',greift:'wollflocke',x:23.4,z:33.5,dreh:.2,hoehe:1.3,ding:'wollfang',klang:'Aufheben',fund:'Weiße Wolle, frisch und noch fettig. Die Spur führt zur Brunnenstraße.'}]},
  fangen:{aufgabe:'Such das Lamm an der Brunnenstraße',hinweis:'Hör auf das Glöckchen',nach:'heim',ziele:[
   {ort:'Brunnenstraße',aktion:'Lamm auf den Arm nehmen',handlung:'nehmen',x:77,z:25.5,hoehe:1.2,ding:'lamm',danach:'weg',klang:'Lammglocke',gibt:{lamm:1},fund:'Das Glöckchen hängt an einem breiten Riemen. Hirschleder!'}]},
  heim:{aufgabe:'Bring das Lamm zum Schäfer am Hollbach',hinweis:'Auf dem Arm · Ein müdes Lamm',nach:'fertig',ziele:[
   {person:9,rede:['lamm-dank'],nimmt:{lamm:1},gibt:{floete:1},wahl:[
    {text:'Der Riemen gehört in den Kirchturm.',rede:['lamm-riemen','lamm-lohn'],gibt:{hirschriemen:1},nach:'riemen'},
    {text:'Ein schöner Riemen ist das.',rede:['lamm-schoen','lamm-lohn'],setzt:['riemen-verschwiegen']}]}]},
  riemen:{aufgabe:'Bring Konrad Sauter seinen alten Riemen',hinweis:'Erhalten · Der Riemen aus dem Turm',nach:'fertig',ziele:[
   {person:2,rede:['lamm-konrad'],nimmt:{hirschriemen:1}}]}
 }},
 klauen:{titel:'Kranke Klauen',lohn:'Ein Säckchen feine Wolle',wenn:{fertig:['lamm']},stufen:{
  angebot:{aufgabe:'Sprich mit dem Schäfer am Hollbach',nach:'rat',ziele:[{person:9,rede:[{wenn:{ohne:['schuld-utz']},zeile:'klauen-1'},{wenn:{schalter:['schuld-utz']},zeile:'klauen-bitter'},'klauen-2']}]},
  rat:{aufgabe:'Frag Elsbeth Krämer nach einem Kraut',hinweis:'Drei Schafe hinken',nach:'rinde',ziele:[{person:3,rede:['klauen-elsbeth','klauen-elsbeth-2']}]},
  rinde:{aufgabe:'Schäl Rinde vom Eichenstamm am Bach',hinweis:'Für den Sud: Eichenrinde und Schafgarbe',nach:'sammeln',ziele:[
   {ort:'Wiese am Hollbach',aktion:'Rinde vom Eichenstamm schälen',handlung:'pfluecken',greift:'eichenrinde',x:-99,z:82.2,hoehe:1.1,ding:'eichenrinde',danach:'weg',klang:'Rute',gibt:{kraut:1}}]},
  sammeln:{aufgabe:'Pflück zwei Büschel Schafgarbe am Bach',hinweis:'Weiße Blüten, keine gelben',brauche:2,nach:'sud',ziele:[
   ...[[-104.5,84.5],[-96.5,88.6]].map(([x,z])=>({ort:'Wiese am Hollbach',aktion:'Weiße Blüten pflücken',handlung:'pfluecken',greift:'schafgarbe',x,z,hoehe:1,ding:'schafgarbe',danach:'weg',bleibt:true,klang:'Rute',gibt:{kraut:1}})),
   ...[[-101,86.6],[-107.4,88]].map(([x,z])=>({ort:'Wiese am Hollbach',aktion:'Gelbe Blüten pflücken',handlung:'pfluecken',greift:'hahnenfuss',x,z,hoehe:1,ding:'hahnenfuss',danach:'weg',bleibt:true,klang:'Rute',gibt:{kraut:1},setzt:['hahnenfuss'],fund:'Der Saft brennt an den Fingern.'}))]},
  sud:{aufgabe:'Bring Elsbeth Krämer die Kräuter',hinweis:'Gesammelt · Drei Hände voll',brauche:1,nach:'waschen',ziele:[
   {person:3,wenn:{ohne:['hahnenfuss']},rede:['klauen-gut'],nimmt:{kraut:3},gibt:{sud:1}},
   {person:3,wenn:{schalter:['hahnenfuss']},rede:['klauen-gelb'],nimmt:{kraut:3},wahl:[
    {text:'Dann such ich noch einmal.',rede:['klauen-nochmal'],nach:'nachlese'},
    {text:'Koch es trotzdem. Es eilt.',rede:['klauen-trotzdem'],setzt:['sud-scharf'],gibt:{sud:1}}]}]},
  nachlese:{aufgabe:'Pflück noch einmal weiße Schafgarbe am Bach',hinweis:'Weiß, nicht gelb',nach:'sud2',ziele:[
   {ort:'Wiese am Hollbach',aktion:'Weiße Blüten pflücken',handlung:'pfluecken',greift:'schafgarbe',x:-90,z:87.4,hoehe:1,ding:'schafgarbe',danach:'weg',klang:'Rute',gibt:{kraut:1}}]},
  sud2:{aufgabe:'Bring Elsbeth Krämer die Schafgarbe',hinweis:'Lauter weiße Blüten',nach:'waschen',ziele:[{person:3,rede:['klauen-nachher'],nimmt:{kraut:1},gibt:{sud:1}}]},
  waschen:{aufgabe:'Wasch den drei Schafen die Klauen',hinweis:'Erhalten · Ein Topf warmer Sud',nach:'zurueck',ziele:
   [[-88,71.4],[-84.6,74],[-89.4,80]].map(([x,z])=>({ort:'Herde am Hollbach',aktion:'Klauen waschen',handlung:'schoepfen',greift:'sud',x,z,hoehe:1.35,klang:'Steinwasser'}))},
  zurueck:{aufgabe:'Sprich mit dem Schäfer am Hollbach',hinweis:'Alle drei sind versorgt',nach:'fertig',ziele:[
   {person:9,rede:[{wenn:{ohne:['sud-scharf']},zeile:'klauen-ende-gut'},{wenn:{schalter:['sud-scharf']},zeile:'klauen-ende-scharf'},{wenn:{ohne:['schuld-utz']},zeile:'klauen-lohn'},{wenn:{schalter:['schuld-utz']},zeile:'klauen-lohn-bitter'}],nimmt:{sud:1},gibt:{wolle:1}}]}
 }},
 stein:{titel:'Der versetzte Stein',lohn:'Fünf Heller',wenn:{fertig:['lamm']},stufen:{
  angebot:{aufgabe:'Sprich mit Schultheiß Caspar am Rathaus',nach:'zeugen',ziele:[{person:10,rede:['stein-1','stein-2','stein-3']}]},
  zeugen:{aufgabe:'Finde drei Hinweise zum Grenzstein',hinweis:'Sieh dir den Stein am Hollbach an und hör dich um',brauche:3,nach:'aussage',ziele:[
   {person:9,rede:['stein-utz']},{person:4,rede:['stein-veit','stein-veit-2'],setzt:['veit-gestanden']},{person:1,rede:['stein-jakob']},
   {ort:'Grenze am Hollbach',aktion:'Grenzstein ansehen',handlung:'abstuetzen',x:-80,z:85.5,hoehe:1.3,klang:'Stein',fund:'Er steht schief, die Erde ringsum ist aufgeworfen. Unten klebt alte Wagenschmiere.'},
   {ort:'Grenze am Hollbach',aktion:'Loch im Gras ansehen',handlung:'abstuetzen',x:-83.4,z:83.6,hoehe:1,ding:'scherben',klang:'Rute',fund:'Drei Ziegelscherben liegen darin. Hier stand er früher.'}]},
  aussage:{aufgabe:'Sag Schultheiß Caspar, wer es war',hinweis:'Dein Wort entscheidet',nach:'graben',ziele:[
   {person:10,rede:['stein-aussage'],wahl:[
    {text:'Veits Wagen. Gewollt hat er es nicht.',rede:['stein-urteil-veit'],setzt:['schuld-veit'],wenn:{schalter:['veit-gestanden']}},
    {text:'Der Schäfer war es.',rede:['stein-urteil-utz'],setzt:['schuld-utz']},
    {text:'Das weiß keiner. Setzt ihn zurück.',rede:['stein-urteil-keiner'],setzt:['schuld-keiner']}]}]},
  graben:{aufgabe:'Grab den Grenzstein am Hollbach aus',hinweis:'Er steht drei Schritt zu weit',nach:'setzen',ziele:[
   {ort:'Grenze am Hollbach',aktion:'Stein ausgraben',handlung:'aufnehmen',x:-80,z:85.5,hoehe:1.3,ding:'grenzsteinSchief',danach:'weg',klang:'Graben',gibt:{grenzstein:1}}]},
  setzen:{aufgabe:'Setz den Grenzstein zurück',hinweis:'Er gehört auf die drei Scherben',nach:'melden',ziele:[
   {ort:'Grenze am Hollbach',aktion:'Stein auf die Scherben setzen',handlung:'abstuetzen',x:-83.4,z:83.6,hoehe:1.3,ding:'grenzstein',danach:'da',klang:'Graben',nimmt:{grenzstein:1}}]},
  melden:{aufgabe:'Geh zu Schultheiß Caspar am Rathaus',hinweis:'Der Stein steht wieder richtig',nach:'fertig',ziele:[{person:10,rede:['stein-ende','stein-lohn'],gibt:{heller:5}}]}
 }},
 gansbild:{titel:'Wie groß ist ein Dorf?',lohn:'Ein Rest blaues Leinen',wenn:{fertig:['probe']},stufen:{
  angebot:{aufgabe:'Sprich mit Lene Weber',nach:'umriss',ziele:[{person:5,rede:['gans-bild-1','gans-bild-2','gans-bild-3']}]},
  umriss:{aufgabe:'Präg dir Brunnen und Rathaus ein',hinweis:'Woran kennt man sie im Dunkeln?',brauche:2,nach:'naht',ziele:[
   {ort:'Dorfbrunnen',aktion:'Umriss nachzeichnen',x:-41,z:-19.05,hoehe:1.9,klang:'Scharren',handlung:'zeichnen',greift:'kohle',fund:'Ein spitzes Dach über der Winde. Das kennt jeder.'},
   {ort:'Rathaus',aktion:'Umriss nachzeichnen',x:-13.35,z:-22.72,hoehe:1.9,klang:'Scharren',handlung:'zeichnen',greift:'kohle',fund:'Ein runder Bogen, so weit wie ein Gänseschnabel.'}]},
  naht:{aufgabe:'Beschreib Lene Weber die Umrisse',hinweis:'Ein spitzes Dach, ein runder Bogen',nach:'fertig',ziele:[
   {person:5,rede:['gans-naht-1','gans-naht-2','gans-naht-3'],gibt:{leinen:1},wahl:[
    {text:'Das Backhaus. Sie hat Hunger.',rede:['gans-backhaus','gans-bild-lohn'],setzt:['gans-backhaus']},
    {text:'Den Ochsen. Sie hat Durst.',rede:['gans-ochsen','gans-bild-lohn'],setzt:['gans-ochsen']}]}]}
 }},
 gansmaul:{titel:'Der zweite Biss',lohn:'Zwei Äpfel',wenn:{fertig:['probe']},stufen:{
  angebot:{aufgabe:'Sprich mit Veit Zimmermann',nach:'zug',ziele:[{person:4,rede:['gans-maul-1','gans-maul-2','gans-maul-3']}]},
  zug:{aufgabe:'Zieh am Tuchstand an einer Schnur',hinweis:'Die rote oder die helle, nur eine',brauche:1,nach:'hebel',ziele:[
   {ort:'Tuchstand',aktion:'An der roten Schnur ziehen',x:-19.24,z:-32.36,hoehe:1.5,klang:'Fass',handlung:'klopfen',setzt:['gans-rot'],spielt:'rot',fund:'Der Schnabel schnappt zu. Hinten sinkt ein Holzklotz, und er geht wieder auf.'},
   {ort:'Tuchstand',aktion:'An der hellen Schnur ziehen',x:-19.24,z:-30.88,hoehe:1.5,klang:'Fass',handlung:'klopfen',spielt:'hell',fund:'Der Schnabel geht auf. Hinten wackelt ein Holzklotz.'}]},
  hebel:{aufgabe:'Sag Veit Zimmermann, was sich rührt',hinweis:'Am Schnabel hängt ein Holzklotz',nach:'fertig',ziele:[
   {person:4,rede:[{wenn:{schalter:['gans-rot']},zeile:'gans-hebel-rot'},{wenn:{ohne:['gans-rot']},zeile:'gans-hebel-flachs'},'gans-hebel'],gibt:{apfel:2},wahl:[
    {text:'Lass es dran. Es zieht den Schnabel auf.',rede:['gans-klotz-dran','gans-maul-lohn']},
    {text:'Säg es weg. Es stört nur.',rede:['gans-klotz-ab','gans-maul-lohn'],setzt:['gans-klemmt']}]}]}
 }},
 gansspiel:{titel:'Wem gehört der Hut?',lohn:'Eine weiße Gänsefeder',wenn:{fertig:['gansbild','gansmaul']},stufen:{
  angebot:{aufgabe:'Sprich mit Elsbeth Krämer',nach:'buehne',ziele:[
   {person:3,rede:['gans-hut-1',{wenn:{ohne:['veltin-still']},zeile:'gans-hut-laut'},{wenn:{schalter:['veltin-still']},zeile:'gans-hut-still'},'gans-hut-2'],wahl:[
    {text:'Der Hut bleibt. Man soll ihn erkennen.',rede:['gans-wahl-hut'],setzt:['gans-hut']},
    {text:'Dann bekommt jedes Haus so einen Hut.',rede:['gans-wahl-alle'],setzt:['gans-alle']}]}]},
  buehne:{aufgabe:'Spiel die Gans am Tuchstand',hinweis:'Zieh am roten Ring',nach:'beifall',ziele:[
   {ort:'Tuchstand',aktion:'Die Gans spielen',x:-19.24,z:-31.6,hoehe:1.5,klang:'Fass',handlung:'klopfen',setzt:['gans-gezeigt'],spielt:'spiel',fund:'Haps! Und weg ist Jettenburg.'}]},
  beifall:{aufgabe:'Frag Lene Weber, wie es gefallen hat',hinweis:'Alle haben zugeschaut',nach:'fertig',ziele:[
   {person:5,rede:[{wenn:{ohne:['gans-klemmt']},zeile:'gans-glatt'},{wenn:{schalter:['gans-klemmt']},zeile:'gans-klemmt'},{wenn:{schalter:['gans-hut']},zeile:'gans-ende-hut'},{wenn:{schalter:['gans-alle']},zeile:'gans-ende-alle'},'gans-lohn'],gibt:{gaensefeder:1}}]}
 }}
};
// Was jemand sagt, wenn er gerade nichts will. Der erste passende Eintrag gilt, bei mehreren Zeilen im Wechsel. Personen 0 bis 5 ohne Treffer plaudern wie bisher.
const GEPLAUDER=[
 {person:5,wenn:{schalter:['gans-hut','jodok-lene'],fertig:['gansspiel','besuch']},zeilen:['plausch-lene-hut','plausch-lene-tuch']},
 {person:5,wenn:{schalter:['gans-alle','jodok-lene'],fertig:['gansspiel','besuch']},zeilen:['plausch-lene-alle','plausch-lene-tuch']},
 {person:5,wenn:{schalter:['gans-hut'],fertig:['gansspiel']},zeilen:['plausch-lene-hut']},
 {person:5,wenn:{schalter:['gans-alle'],fertig:['gansspiel']},zeilen:['plausch-lene-alle']},
 {person:7,wenn:{schalter:['gans-hut','veltin-still'],fertig:['gansspiel']},zeilen:['plausch-veltin-gans-still','plausch-veltin-still']},
 {person:7,wenn:{schalter:['gans-hut','veltin-laut'],fertig:['gansspiel']},zeilen:['plausch-veltin-gans-laut','plausch-veltin-laut']},
 {person:7,wenn:{schalter:['gans-alle','veltin-still'],fertig:['gansspiel']},zeilen:['plausch-veltin-gans-alle','plausch-veltin-still']},
 {person:7,wenn:{schalter:['gans-alle'],fertig:['gansspiel']},zeilen:['plausch-veltin-gans-alle']},
 {person:4,wenn:{schalter:['schuld-utz','veit-gestanden'],fertig:['stein']},zeilen:['plausch-veit-schuld']},
 {person:4,wenn:{schalter:['schuld-veit'],fertig:['stein']},zeilen:['plausch-veit-umtrunk']},
 {person:9,wenn:{schalter:['schuld-utz']},zeilen:['plausch-utz-schuld']},
 {person:9,wenn:{fertig:['klauen'],schalter:['riemen-verschwiegen'],ohne:['sud-scharf']},zeilen:['plausch-utz-gut','plausch-utz-riemen']},
 {person:9,wenn:{fertig:['klauen'],ohne:['sud-scharf']},zeilen:['plausch-utz-gut']},
 {person:9,wenn:{schalter:['riemen-verschwiegen']},zeilen:['plausch-utz-riemen','plausch-utz']},
 {person:9,zeilen:['plausch-utz']},
 {person:10,wenn:{schalter:['schuld-keiner'],fertig:['stein']},zeilen:['plausch-caspar-keiner']},
 {person:10,zeilen:['plausch-caspar']},
 {person:0,wenn:{schalter:['veltin-still'],fertig:['probe']},zeilen:['plausch-agnes-still']},
 {person:0,wenn:{schalter:['veltin-laut'],fertig:['probe']},zeilen:['plausch-agnes-laut']},
 {person:1,wenn:{fertig:['reifen']},zeilen:['plausch-jakob']},
 {person:6,wenn:{fertig:['reifen'],ohne:['ruten-sproede']},zeilen:['plausch-fass-gut','plausch-wirtin']},
 {person:6,wenn:{fertig:['reifen'],schalter:['ruten-sproede']},zeilen:['plausch-fass-schlecht','plausch-wirtin']},
 {person:6,zeilen:['plausch-wirtin']},
 {person:7,wenn:{schalter:['veltin-still']},zeilen:['plausch-veltin-still']},
 {person:7,wenn:{schalter:['veltin-laut']},zeilen:['plausch-veltin-laut']},
 {person:7,zeilen:['plausch-veltin']},
 {person:8,wenn:{fertig:['riemen']},zeilen:['plausch-jodok']},
 {person:8,zeilen:['plausch-jodok-stumm']},
 {person:5,wenn:{schalter:['jodok-lene'],fertig:['besuch']},zeilen:['plausch-lene-tuch']},
 {person:2,wenn:{schalter:['jodok-konrad'],fertig:['besuch']},zeilen:['plausch-konrad-pfarrer']},
 {person:2,wenn:{schalter:['jodok-kraehe'],fertig:['besuch']},zeilen:['plausch-konrad-kraehe']},
 {person:4,wenn:{schalter:['balken-ahn'],fertig:['burg']},zeilen:['plausch-veit-ahn']},
 {person:4,wenn:{ohne:['balken-ahn'],fertig:['burg']},zeilen:['plausch-veit-glatt']}
];
// Im Spiel hängen sich die Zeilen an D.lines an, bevor leben.js daraus die Gesten rechnet. REDE_NR führt vom Schlüssel zur Nummer.
const REDE_NR={};
if(typeof D==='object')for(const [schluessel,[person,text,dauer]] of Object.entries(REDE)){
 REDE_NR[schluessel]=D.lines.length;D.lines.push([person,text]);D.durations.push(dauer)
}
export {GAESTE,GEPLAUDER,NEBEN,REDE,REDE_NR,REIHEN};
