'use strict';
// Lässt das Dorf ohne Zutun des Spielers leben: stellt die Tiere auf, kennt die Wege und schickt kleine Ereignisse am Spieler vorbei. Wichtige Namen: baueDorfregie, belebeRegie, regieStand.
import {intersects,onRoad,roads} from './welt.js';
import {verdeckt} from './kollision.js';
import {baueWegenetz,naechsterKnoten,sucheWeg} from './wegenetz.js';
import {stellePlaetze} from './tagesplan.js';
import {EREIGNISSE,durchzug,waehleEreignis} from './umfeld.js';
import {baueTiere,belebeTiere,tiere,treibe} from './tiere.js';
import {passantImWeg} from './bewohner.js';
import {villagers} from './leben.js';
import {film} from './regie.js';
import {direct,player,playing,sceneTime,t,vel} from './spiel.js';
let wegenetz=null,arbeitsorte=null,naechstes=25,ereignisTiere=null,saatRegie=815;
const zuletzt={},gezaehlt={};
const regieZufall=()=>((saatRegie=Math.imul(saatRegie,1664525)+1013904223>>>0)/4294967296);
const siehtNicht=p=>verdeckt(player,p,(x,z)=>intersects(x,z,.02));
const tierPlatz=(x,z,r)=>!intersects(x,z,r)&&!passantImWeg(x,z)&&!villagers.some(({root:{position:p}})=>Math.hypot(p.x-x,p.z-z)<r+.4);
function baueDorfregie(){
 wegenetz=baueWegenetz(roads,(x,z)=>!intersects(x,z,.42));
 baueTiere({frei:tierPlatz});
 const knotenBei=(x,z)=>wegenetz.knoten[naechsterKnoten(wegenetz,x,z)];
 arbeitsorte=stellePlaetze({frei:(x,z,r)=>!intersects(x,z,r),aufWeg:(x,z)=>onRoad(x,z,.2),erreichbar:(x,z)=>!!knotenBei(x,z),zumWeg:knotenBei})
}
function fuehreVorbei(){
 const z=durchzug({spieler:player,knoten:wegenetz.knoten,imNetz:wegenetz.imNetz,verdeckt:siehtNicht,zufall:regieZufall});if(!z)return null;
 const hin=sucheWeg(wegenetz,z.start,z.mitte),weiter=sucheWeg(wegenetz,z.mitte,z.ende);
 return hin&&weiter?[...hin,...weiter.slice(2)]:null
}
// Holt Tiere einer Art an den Anfang des Wegs. Nur solche, die gerade niemand sieht, und nach dem Zug kehren sie ungesehen heim.
const ungesehen=o=>Math.hypot(o.x-player.x,o.z-player.z)>76||siehtNicht(o);
function schickeRudel(art,punkte,tempo){
 const rudel=tiere.filter(o=>o.art===art&&!o.k&&o.rudel.every(q=>!q.zug&&ungesehen(q))).map(o=>o.rudel).sort((a,b)=>Math.hypot(b[0].x-player.x,b[0].z-player.z)-Math.hypot(a[0].x-player.x,a[0].z-player.z))[0];
 if(!rudel)return null;
 rudel.forEach((o,k)=>{
  // Hintereinander und leicht versetzt, damit sie nicht in einer Reihe laufen.
  const seite=k?(k%2?.3:-.3):0;o.x=punkte[0].x+seite;o.z=punkte[0].z+seite;o.heimweg=true;
  treibe(o,punkte.map(p=>({x:p.x+seite,z:p.z+seite})),0);o.zug.halt=k*.75;o.zug.voll=tempo*(1-.02*k)
 });
 return rudel
}
const ABLAUF={
 gaensezug:p=>schickeRudel('gans',p,1.05),
 schwein:p=>schickeRudel('schwein',p,2.1),
 hundkatze(p){const k=schickeRudel('katze',p,4.1),h=k&&schickeRudel('hund',p,4);if(h)h[0].zug.halt=.9;return h?[...k,...h]:k}
};
function belebeRegie(dt){
 for(const o of tiere)if(o.zug?.voll){o.zug.halt-=dt;o.zug.tempo=o.zug.halt>0?0:o.zug.voll}
 belebeTiere(sceneTime,dt,player,vel.length()>2.2);
 // Wer nach einem Zug weit weg von daheim und ungesehen ist, ist wieder zu Hause.
 for(const o of tiere)if(o.heimweg&&!o.zug&&ungesehen(o)&&Math.hypot(o.heim.x-player.x,o.heim.z-player.z)>30){o.heimweg=false;o.x=o.heim.x+.55*Math.sqrt(o.k)*Math.sin(o.k*2.4);o.z=o.heim.z+.55*Math.sqrt(o.k)*Math.cos(o.k*2.4);o.ziel=null}
 if(ereignisTiere&&ereignisTiere.every(o=>!o.zug))ereignisTiere=null;
 if(!playing||direct||film||ereignisTiere||t<naechstes)return;
 naechstes=t+5;
 const e=waehleEreignis({t,zeit:'nachmittag',spieler:player,zuletzt,zufall:regieZufall,moeglich:id=>id in ABLAUF});if(!e)return;
 const punkte=e.weg?fuehreVorbei():[];if(!punkte)return;
 ereignisTiere=ABLAUF[e.id](punkte);if(!ereignisTiere)return;
 zuletzt[e.id]=t;gezaehlt[e.id]=(gezaehlt[e.id]||0)+1;naechstes=t+35+regieZufall()*30
}
// fest: steckt in einem Hindernis. sichtbar: Der Spieler könnte es sehen, wenn er sich dorthin dreht.
const regieStand=()=>({plaetze:[...arbeitsorte.values()],ereignisse:{...gezaehlt},arten:EREIGNISSE.map(e=>e.id),tiere:tiere.filter(o=>o.da).map(({art,x,z,zug,k})=>({art,x,z,unterwegs:!!zug,k,fest:intersects(x,z,.12),sichtbar:!ungesehen({x,z})}))});
export {baueDorfregie,belebeRegie,regieStand};
