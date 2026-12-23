'use strict';
// Gangart und Kamera der Spielfigur als reine Funktionen ohne DOM und three.js (auch im Unit-Test geladen): Tempo aus der Eingabe, Anlaufen und Abbremsen, Schrittlänge, Wippen, Federn. Wichtige Namen: GANG, stickKurve, zieltempo, beschleunige, schrittlaenge, wippen, neueFeder, federn.
// Tempo in Metern je Sekunde. anlauf, spurt und halt sagen, wie rasch das Tempo dem Wunsch folgt (je Sekunde, größer ist rascher).
// Der erste Schritt kommt sofort, der Lauf baut sich auf: Das gibt der Figur Gewicht, ohne die Taste träge zu machen.
const GANG={gehen:2.38,laufen:4.65,rueckwaerts:.68,anlauf:11,spurt:4.2,halt:8.5};
const zwischen01=x=>Math.max(0,Math.min(1,x)),weich01=x=>{x=zwischen01(x);return x*x*(3-2*x)};
// Ausschlag eines Steuerkreises oder Sticks: Unter tot geschieht nichts, darüber beginnt es bei null. Die Richtung bleibt.
function stickKurve(x,y,tot=.12){
 const l=Math.hypot(x,y);
 if(!(l>tot))return {x:0,y:0};
 const k=Math.min(1,(l-tot)/(1-tot))/l;
 return {x:x*k,y:y*k}
}
// Wunschtempo in Blickrichtung (vor) und quer dazu. quer und vor kommen von Tasten oder Stick, lauf ist 0 bis 1.
// Gelaufen wird nur vorwärts, rückwärts geht es langsamer.
function zieltempo(quer,vor,lauf){
 const l=Math.hypot(quer,vor);
 if(l<1e-6)return {quer:0,vor:0,tempo:0};
 const nase=vor/l,anteil=zwischen01(lauf)*weich01((nase+.05)/.5);
 const tempo=Math.min(1,l)*(GANG.gehen+(GANG.laufen-GANG.gehen)*anteil)*(1-(1-GANG.rueckwaerts)*weich01(-nase*1.4));
 return {quer:quer/l*tempo,vor:vor/l*tempo,tempo}
}
// Am Steuerkreis geht der Weg über das Gehen hinaus stufenlos in den Lauf über.
const stickLauf=l=>weich01((l-.84)/.14),stickGang=l=>zwischen01(l/.72);
// v und ziel sind {x,y} in Metern je Sekunde. Liefert das Tempo nach dt, unabhängig von der Bildrate.
function beschleunige(v,ziel,dt){
 const jetzt=Math.hypot(v.x,v.y),soll=Math.hypot(ziel.x,ziel.y);
 const k=soll<jetzt-.05?GANG.halt:soll>GANG.gehen+.1&&jetzt>GANG.gehen*.8?GANG.spurt:GANG.anlauf,f=1-Math.exp(-dt*k);
 return {x:v.x+(ziel.x-v.x)*f,y:v.y+(ziel.y-v.y)*f}
}
// Wer rascher geht, macht längere Schritte.
const schrittlaenge=v=>v<GANG.gehen?.5+.1622*v:.886+.1648*(Math.min(v,GANG.laufen)-GANG.gehen);
// Lage des Kopfs im Gang. phase zählt Schritte: Bei jeder ganzen Zahl setzt ein Fuß auf, dort steht der Kopf am tiefsten.
// hoch und quer in Metern, rollen und nicken in Bogenmaß.
function wippen(phase,v){
 const geht=Math.min(1,v/GANG.gehen),rennt=weich01((v-GANG.gehen)/(GANG.laufen-GANG.gehen)),p=phase*2*Math.PI;
 const auf=-Math.cos(p-.5)+.22*Math.cos(2*p),seite=Math.sin(p/2);
 return {hoch:auf*geht*(.016+.022*rennt),quer:seite*geht*(.011+.012*rennt),rollen:-seite*geht*(.0022+.0045*rennt),nicken:-.0035*rennt*auf}
}
// Gedämpfte Feder um null: x ist die Auslenkung, v ihr Tempo. Ein Stoß erhöht v.
const neueFeder=()=>({x:0,v:0});
function federn(f,dt,kreis=15,daempfung=.55,ziel=0){
 // Kleine Schritte halten die Feder auch bei langen Bildern ruhig.
 const n=Math.max(1,Math.ceil(dt/.008)),h=dt/n;
 for(let i=0;i<n;i++){f.v+=(-kreis*kreis*(f.x-ziel)-2*daempfung*kreis*f.v)*h;f.x+=f.v*h}
 return f.x
}
if(typeof module==='object')module.exports={GANG,stickKurve,zieltempo,stickLauf,stickGang,beschleunige,schrittlaenge,wippen,neueFeder,federn};
