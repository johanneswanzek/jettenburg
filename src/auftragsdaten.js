'use strict';
// Die Aufträge als Daten. Der Index in STUFEN ist der Wert von stage. Kein DOM und keine anderen Globalen: läuft auch in Node.
// person ist der Index in D.people (0 Agnes, 2 Konrad, 3 Elsbeth, 4 Veit, 5 Lene), zeile der Index in D.lines.
const AUFTRAEGE=[
 {titel:'Der erste Laib',lohn:'Ein Stück Zwetschgenfladen',stufen:[
  {aufgabe:'Sprich mit Agnes Beck am Brunnen',art:'gespraech',person:0,zeile:0},
  {aufgabe:'Bring Konrad Sauter das Brot zur Kirche',art:'gespraech',person:2,zeile:1},
  {aufgabe:'Kehre zu Agnes Beck zurück',art:'gespraech',person:0,zeile:2}
 ]},
 {titel:'Minze am Hollbach',lohn:'Drei Zweige Bachminze',stufen:[
  {aufgabe:'Frag Elsbeth nach der Minze',art:'gespraech',person:3,zeile:6},
  {aufgabe:'Pflücke drei Zweige am Hollbach',art:'stationen'}
 ]},
 {titel:'Der lose Keil',lohn:'Ein Stück blaues Leinen',stufen:[
  {aufgabe:'Frag Lene, was am Webstuhl klappert',art:'gespraech',person:5,zeile:28},
  {aufgabe:'Bitte Veit um einen Keil aus Eiche',art:'gespraech',person:4,zeile:29},
  {aufgabe:'Bring Lene den Eichenkeil',art:'gespraech',person:5,zeile:8,folge:'webstuhl-fest'}
 ]},
 {titel:'Durst im Ochsen',lohn:'Ein Platz am Wirtstisch',stufen:[
  {aufgabe:'Fülle den Krug am Brunnen in der Brunnenstraße',art:'stationen'},
  {aufgabe:'Schenke an drei Tischen beim Ochsen Minzwasser aus',art:'stationen',folge:'wirtstisch'}
 ]}
];
const ABSCHLUSS='Alle vier Aufträge erfüllt';
// Was Agnes und Konrad sagen, wenn sie gerade nicht dran sind. Der erste passende Eintrag gilt.
const PLAUDERN=[{person:0,abStufe:3,zeile:30},{person:2,abStufe:2,zeile:31}];
const STUFEN=AUFTRAEGE.flatMap(a=>a.stufen);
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
if(typeof module==='object')module.exports={AUFTRAEGE,ABSCHLUSS,PLAUDERN,STUFEN,folgeErreicht,gespraechsSchritt};
