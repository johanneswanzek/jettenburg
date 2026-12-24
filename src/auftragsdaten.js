'use strict';
// Die Aufträge als Tabelle (Stufen, Stationen, Hinweise, Abschlusstexte), ihre Ableitungen und die Gesprächsregel als reine Funktion ohne DOM. Wichtige Namen: AUFTRAEGE, STUFEN, KAPITEL, PERSONEN, PLAUDERN, gespraechsSchritt, folgeErreicht.
// Die Aufträge als Daten. Der Index in STUFEN ist der Wert von stage. Kein DOM und keine anderen Globalen: läuft auch in Node.
// Stationen: ort heißt die Station im Wegweiser, hoehe ist die Höhe der Markierung über dem Boden, orte sind [x,z].
// danach sagt, was mit dem gegenstand an einer erledigten Station geschieht: 'weg' (geerntet) oder 'da' (abgestellt).
// klang heißt der Klang aus KLAENGE (klangplan.js), der beim Erledigen einer Station zu hören ist.
// hinweis steht an der Stufe, die beginnt. glocke: Zahl der Schläge, wenn ein Gespräch zu dieser Stufe führt.
// handlung ist die Bewegung der Hand aus HANDLUNGEN in handpose.js, ohne Angabe 'aufnehmen'.
// nimmt und gibt je {Gegenstand: Anzahl} aus gegenstaende.js. Beides geschieht, wenn die Stufe abgeschlossen ist. jeStation: Das gibt es stattdessen an jeder Station einzeln.
// person ist der Index in D.people (0 Agnes, 2 Konrad, 3 Elsbeth, 4 Veit, 5 Lene), zeile der Index in D.lines.
const AUFTRAEGE=[
 {titel:'Der erste Laib',lohn:'Ein Stück Zwetschgenfladen',stufen:[
  {aufgabe:'Sprich mit Agnes Beck am Brunnen',art:'gespraech',person:0,zeile:0,gibt:{brotlaib:1}},
  {aufgabe:'Bring Konrad Sauter das Brot zur Kirche',art:'gespraech',person:2,zeile:1,nimmt:{brotlaib:1},hinweis:'Erhalten · Ein warmer Brotlaib'},
  {aufgabe:'Kehre zu Agnes Beck zurück',art:'gespraech',person:0,zeile:2,gibt:{fladen:1},hinweis:'Überbracht · Ein warmer Brotlaib',glocke:3}
 ]},
 {titel:'Minze am Hollbach',lohn:'Drei Zweige Bachminze',stufen:[
  {aufgabe:'Frag Elsbeth nach der Minze',art:'gespraech',person:3,zeile:6},
  {aufgabe:'Pflücke drei Zweige am Hollbach',art:'stationen',jeStation:{bachminze:1},hinweis:'Karte · Hollbach',
   ort:'Hollbach',aktion:'Minze pflücken',handlung:'pfluecken',klang:'Rute',hoehe:.98,gegenstand:'minze',danach:'weg',orte:[[-119,96.2],[-112,94.6],[-105,98.5]]}
 ]},
 {titel:'Der lose Keil',lohn:'Ein Stück blaues Leinen',stufen:[
  {aufgabe:'Frag Lene, was am Webstuhl klappert',art:'gespraech',person:5,zeile:28},
  {aufgabe:'Bitte Veit um einen Keil aus Eiche',art:'gespraech',person:4,zeile:29,gibt:{eichenkeil:1}},
  {aufgabe:'Bring Lene den Eichenkeil',art:'gespraech',person:5,zeile:8,folge:'webstuhl-fest',nimmt:{eichenkeil:1},gibt:{leinen:1},hinweis:'Erhalten · Ein Keil aus Eiche'}
 ]},
 {titel:'Durst im Ochsen',lohn:'Ein Platz am Wirtstisch',stufen:[
  {aufgabe:'Fülle den Krug am Brunnen in der Brunnenstraße',art:'stationen',nimmt:{bachminze:3},gibt:{minzkrug:1},
   ort:'Brunnenstraße',aktion:'Krug füllen',handlung:'schoepfen',klang:'Eimer',hoehe:1.96,orte:[[56.58,31.14]]},
  {aufgabe:'Schenke an drei Tischen beim Ochsen Minzwasser aus',art:'stationen',folge:'wirtstisch',nimmt:{minzkrug:1},hinweis:'Gefüllt · Ein Krug mit frischer Minze',
   ort:'Zum Ochsen',aktion:'Minzwasser ausschenken',handlung:'ausschenken',klang:'Ablegen',hoehe:1.63,gegenstand:'becher',danach:'da',orte:[[146.09,53.01],[151.64,49.12],[141.95,54.32]]}
 ]}
];
// Was Agnes und Konrad sagen, wenn sie gerade nicht dran sind. Der erste passende Eintrag gilt.
const PLAUDERN=[{person:0,abStufe:3,zeile:30},{person:2,abStufe:2,zeile:31}];
const STUFEN=AUFTRAEGE.flatMap(a=>a.stufen);
// Abgeleitet für den Rest des Spiels. Ein Kapitel ist [erste Stufe, Titel, Lohn].
const KAPITEL=AUFTRAEGE.map((a,k)=>[AUFTRAEGE.slice(0,k).reduce((n,b)=>n+b.stufen.length,0),a.titel,a.lohn]);
const PERSONEN=STUFEN.map(s=>s.art==='gespraech'?s.person:null);
function abschluss(n){return (['null','ein','zwei','drei','vier','fünf','sechs','sieben','acht','neun','zehn','elf','zwölf'][n]||n)+' Aufträge erfüllt'}
const ABSCHLUSS='Alle '+abschluss(AUFTRAEGE.length);
const ABSCHLUSS_KURZ=abschluss(AUFTRAEGE.length).replace(/^./,c=>c.toUpperCase());
const AUFGABEN=[...STUFEN.map(s=>s.aufgabe),ABSCHLUSS];
// Eine Stufe mit folge verändert die Welt, sobald sie abgeschlossen ist.
function folgeErreicht(stufe,folge){
 const i=STUFEN.findIndex(s=>s.folge&&s.folge===folge);
 return i>=0&&stufe>i
}
// Welche Zeile spricht person in dieser Stufe, und welche Stufe folgt danach (null: keine).
function gespraechsSchritt(stufe,person){
 const s=STUFEN[stufe];
 if(s&&s.art==='gespraech'&&s.person===person)return {zeile:s.zeile,naechste:stufe+1};
 const p=PLAUDERN.find(e=>e.person===person&&stufe>=e.abStufe);
 return {zeile:p?p.zeile:person+3,naechste:null}
}
export {ABSCHLUSS,ABSCHLUSS_KURZ,AUFGABEN,AUFTRAEGE,KAPITEL,PERSONEN,PLAUDERN,STUFEN,abschluss,folgeErreicht,gespraechsSchritt};
