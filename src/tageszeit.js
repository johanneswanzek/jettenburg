'use strict';
// Die Uhr des Dorfs, Mischung der Lichtstimmungen und Licht in den Fenstern als reine Rechnung, ohne DOM und three.js (auch im Unit-Test geladen). Wichtige Namen: UHR, rueckeUhr, lichtZur, tageszeitName, mischeWerte, fensterlicht, fensterwert.
import {LUFTWERTE,STIMMUNGEN} from './lichtstimmung.js';
// Eine Spielstunde dauert minutenJeStunde echte Minuten. Zwischen 22 und 5 Uhr läuft die Uhr nachtTempo-mal so schnell.
const UHR={start:10,minutenJeStunde:2,nachtTempo:4,nachtAb:22,nachtBis:5};
// Rückt {tag,stunde} um dt echte Sekunden vor, stückweise bis zur nächsten Grenze des Tempos.
function rueckeUhr({tag,stunde},dt){
 while(dt>0){
  const nacht=stunde<UHR.nachtBis||stunde>=UHR.nachtAb,grenze=stunde<UHR.nachtBis?UHR.nachtBis:stunde<UHR.nachtAb?UHR.nachtAb:24;
  const jeStunde=UHR.minutenJeStunde*60/(nacht?UHR.nachtTempo:1),bis=(grenze-stunde)*jeStunde;
  if(dt<bis){stunde+=dt/jeStunde;break}
  dt-=bis;stunde=grenze;
  if(stunde===24){stunde=0;tag++}
 }
 return {tag,stunde}
}
const uhrWeich=q=>q*q*(3-2*q);
// Übergänge [ab, bis, von, nach]. Dazwischen gilt eine Stimmung ganz.
const UEBERGAENGE=[[5,6.5,'nacht','morgen'],[6.5,9.5,'morgen','nachmittag'],[16.5,19,'nachmittag','abend'],[19,21.5,'abend','nacht']];
function lichtZur(stunde){
 for(const [ab,bis,von,nach] of UEBERGAENGE)if(stunde>ab&&stunde<bis)return {von,nach,anteil:uhrWeich((stunde-ab)/(bis-ab))};
 const fest=stunde<=5||stunde>=21.5?'nacht':stunde<=6.5?'morgen':stunde<=16.5?'nachmittag':'abend';
 return {von:fest,nach:fest,anteil:0}
}
const nameAus=({von,nach,anteil})=>anteil<.5?von:nach;
const tageszeitName=stunde=>nameAus(lichtZur(stunde));
const linear=(a,b,q)=>a+(b-a)*q;
const kanaele=n=>[n>>16&255,n>>8&255,n&255].map(v=>v/255);
const mischeListe=(a,b,q)=>a.map((v,i)=>linear(v,b[i],q));
// Lage eines Gestirns: Winkel um die Hochachse, Höhe über dem Horizont, Länge.
const lage=([x,y,z])=>({um:Math.atan2(z,x),hoch:Math.atan2(y,Math.hypot(x,z)),lang:Math.hypot(x,y,z)});
const gestirnPunkt=({um,hoch,lang})=>[lang*Math.cos(hoch)*Math.cos(um),lang*Math.sin(hoch),lang*Math.cos(hoch)*Math.sin(um)];
const TIEF=4*Math.PI/180;
// Winkel des Stunden- und des Minutenzeigers, im Uhrzeigersinn ab der Zwölf.
const zeigerwinkel=stunde=>[stunde%12/12*2*Math.PI,stunde%1*2*Math.PI];
// Mischt zwei Stimmungen: {licht, luft} mit den Feldern aus STIMMUNGEN und LUFTWERTE. Farben sind Listen [r, g, b] von 0 bis 1.
// Bild, Drehung, Streckung und Abstufung des Himmels bleiben draußen: Jede Himmelskugel zeigt genau eine Stimmung.
// Beginnt oder endet die Nacht, wechselt das Gestirn. Das alte sinkt auf 4 Grad und verlischt, dann steigt das neue auf.
function mischeWerte(von,nach,anteil){
 const a=STIMMUNGEN[von],b=STIMMUNGEN[nach],la=LUFTWERTE[von],lb=LUFTWERTE[nach],licht={},luft={};
 for(const k in a)if(k!=='sonneVersatz')licht[k]=/Farbe$|Toenung$|^himmel(Oben|Unten)$/.test(k)?mischeListe(kanaele(a[k]),kanaele(b[k]),anteil):linear(a[k],b[k],anteil);
 for(const k of ['kuehl','warm','glut'])luft[k]=mischeListe(la[k],lb[k],anteil);
 for(const k of ['glutStaerke','dunst','strahlen','umgebungHelle','nachtsicht'])luft[k]=linear(la[k],lb[k],anteil);
 if(von===nach||anteil===0){licht.sonneVersatz=a.sonneVersatz.slice();return {licht,luft}}
 const p=lage(a.sonneVersatz),q=lage(b.sonneVersatz);
 if((von==='nacht')===(nach==='nacht')){
  let um=q.um-p.um;um-=2*Math.PI*Math.round(um/(2*Math.PI));
  licht.sonneVersatz=gestirnPunkt({um:p.um+um*anteil,hoch:linear(p.hoch,q.hoch,anteil),lang:linear(p.lang,q.lang,anteil)});
  return {licht,luft}
 }
 const zuerst=anteil<.5,name=zuerst?von:nach,kraft=Math.abs(1-2*anteil),g=zuerst?p:q;
 licht.sonneVersatz=gestirnPunkt({...g,hoch:linear(TIEF,g.hoch,kraft)});
 licht.sonneFarbe=kanaele(STIMMUNGEN[name].sonneFarbe);
 for(const k of ['sonneStaerke','aufhellerStaerke'])licht[k]=STIMMUNGEN[name][k]*kraft;
 for(const k of ['glutStaerke','strahlen'])luft[k]=LUFTWERTE[name][k]*kraft;
 // Ohne Gestirn hat auch der Dunst keine helle Seite. Sonst spränge seine Farbe mit der Richtung.
 const mitte=mischeListe(luft.kuehl,luft.warm,.35);
 luft.kuehl=mischeListe(mitte,luft.kuehl,kraft);luft.warm=mischeListe(mitte,luft.warm,kraft);
 return {licht,luft}
}
// Wie hell die Stuben leuchten, 0 bis 1. Stützstellen [Stunde, Wert], dazwischen linear.
const FENSTERZEITEN=[[0,.15],[5.5,.15],[6,.4],[6.5,.4],[7.5,0],[18.5,0],[20.5,1],[21.5,1],[23,.15],[24,.15]];
function fensterlicht(stunde){
 const i=FENSTERZEITEN.findIndex(([h])=>h>stunde),[a,u]=FENSTERZEITEN[i-1],[b,v]=FENSTERZEITEN[i];
 return linear(u,v,(stunde-a)/(b-a))
}
// Uhrzeit, für die das Fensterlicht einer fest gewählten Stimmung gilt.
const FESTE_STUNDE={morgen:6.25,nachmittag:13,abend:19.5,nacht:22};
// Zufallswert eines Fensters aus seiner Mitte, 0 bis 1. FENSTERWERT_GLSL rechnet dasselbe auf der Grafikkarte. Leuchtet, wenn fensterlicht*.6 darüber liegt.
function fensterwert(x,y,z){
 let n=Math.imul(Math.floor(x*4),374761393)+Math.imul(Math.floor(y*4),2246822519)+Math.imul(Math.floor(z*4),668265263)>>>0;
 n=Math.imul(n^n>>>13,1274126177)>>>0;
 return ((n^n>>>16)>>>0)/4294967296
}
const FENSTERWERT_GLSL=`float fensterwert(vec3 p){
 uint n=uint(int(floor(p.x*4.)))*374761393u+uint(int(floor(p.y*4.)))*2246822519u+uint(int(floor(p.z*4.)))*668265263u;
 n=(n^(n>>13))*1274126177u;return float(n^(n>>16))/4294967296.;
}
`;
export {FENSTERWERT_GLSL,FESTE_STUNDE,UHR,fensterlicht,fensterwert,lichtZur,mischeWerte,nameAus,rueckeUhr,tageszeitName,zeigerwinkel};
