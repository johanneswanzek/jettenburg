'use strict';
// Die Questreihen als Daten: Personen, gesprochene Zeilen, Aufträge mit Stufen, Zielen, Antworten und Folgen. Wichtige Namen: GAESTE, REDE, REIHEN, NEBEN, GEPLAUDER, REDE_NR.
// Kein DOM. Den Ablauf rechnet src/reihenlauf.js, ins Spiel bringt ihn src/reihenspiel.js. Bauanleitung: docs/questreihen.md.
//
// Personen: 0 bis 5 wie in D.people. Ab 6 stehen sie hier, an festem Ort, mit blick in Grad (0 nach Süden) und figur (Aussehen in bewohner.js: gerade Zahlen Frauen, ungerade Männer).
const GAESTE=[
 {name:'Apollonia Renz',trade:'Ochsenwirtin',x:149.6,z:53.6,blick:20,figur:8},
 {name:'Veltin Kremer',trade:'Händler',x:-36.65,z:66.5,blick:90,figur:15}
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
 'plausch-jakob':[1,'Wenn ich bei der Agnes anklopf, dann ruf ich gleich noch nach einem Wecken!',3.71]
};
// Eine Reihe fasst Aufträge zusammen, die eine Geschichte erzählen.
const REIHEN=[{id:'pfund',titel:'Das leichte Pfund',auftraege:['reifen','sack','probe']}];
// Bedingungen (wenn): fertig [Aufträge], schalter [gesetzt], ohne [nicht gesetzt]. Alles muss gelten.
//
// Ein Auftrag: titel, lohn, wenn, stufen. Die Stufe 'angebot' ist das erste Gespräch, vorher steht nichts im Buch.
// Eine Stufe: aufgabe (Buchtext), hinweis (Zeile auf der Rolle), ziele, brauche (Zahl der nötigen Ziele, sonst alle ohne frei), nach (nächste Stufe).
// Ein Ziel ist ein Gespräch {person, rede, wahl} oder ein Ort {ort, aktion, x, z, hoehe, ding, danach, bleibt, fund, klang, handlung, greift}. handlung nennt die Bewegung der eigenen Hand aus handlung.js, greift das Ding darin, wenn es nicht das aus gibt ist. bleibt: Was der Spieler nicht genommen hat, steht auch nach der Stufe noch da. klang nennt einen Klang für klangAn(), ohne dieses Modul bleibt die Aktion stumm. Beide kennen:
//  wenn (sonst gibt es das Ziel nicht), frei (hilft, ist aber nicht nötig), setzt [Schalter], gibt/nimmt {Gegenstand: Anzahl}, nach (springt sofort weiter).
// rede: Schlüssel aus REDE oder {wenn, zeile}. wahl: [{text, rede, setzt, gibt, nimmt, nach}]. fund: Text, der nach der Aktion erscheint.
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
 }}
};
// Was jemand sagt, wenn er gerade nichts will. Der erste passende Eintrag gilt, bei mehreren Zeilen im Wechsel. Personen 0 bis 5 ohne Treffer plaudern wie bisher.
const GEPLAUDER=[
 {person:0,wenn:{schalter:['veltin-still'],fertig:['probe']},zeilen:['plausch-agnes-still']},
 {person:0,wenn:{schalter:['veltin-laut'],fertig:['probe']},zeilen:['plausch-agnes-laut']},
 {person:1,wenn:{fertig:['reifen']},zeilen:['plausch-jakob']},
 {person:6,wenn:{fertig:['reifen'],ohne:['ruten-sproede']},zeilen:['plausch-fass-gut','plausch-wirtin']},
 {person:6,wenn:{fertig:['reifen'],schalter:['ruten-sproede']},zeilen:['plausch-fass-schlecht','plausch-wirtin']},
 {person:6,zeilen:['plausch-wirtin']},
 {person:7,wenn:{schalter:['veltin-still']},zeilen:['plausch-veltin-still']},
 {person:7,wenn:{schalter:['veltin-laut']},zeilen:['plausch-veltin-laut']},
 {person:7,zeilen:['plausch-veltin']}
];
// Im Spiel hängen sich die Zeilen an D.lines an, bevor leben.js daraus die Gesten rechnet. REDE_NR führt vom Schlüssel zur Nummer.
const REDE_NR={};
if(typeof D==='object')for(const [schluessel,[person,text,dauer]] of Object.entries(REDE)){
 REDE_NR[schluessel]=D.lines.length;D.lines.push([person,text]);D.durations.push(dauer)
}
if(typeof module==='object')module.exports={GAESTE,REDE,REIHEN,NEBEN,GEPLAUDER};
