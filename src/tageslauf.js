'use strict';
// Schickt die Bewohner nach ihrem Tagesplan durchs Dorf: Wege, Arbeit am Platz, Gesellschaft, Ausweichen, Heimgehen zur Nacht, Aufträge der Dorfregie. Wichtige Namen: beginneTag, gangSchritt, werkelt, gesellt, schicke, holeHerbei, staune.
import {intersects,stimmungName} from './welt.js';
import {verdeckt} from './kollision.js';
import {player,t} from './spiel.js';
import {ARBEITEN,BEWOHNER,vorhaben} from './tagesplan.js';
import {ARBEITSHALTUNGEN} from './arbeitshaltung.js';
import {naechsterKnoten,sucheWeg,tasteZumNetz} from './wegenetz.js';
import {UMFELD,versetze,wenigLos} from './umfeld.js';
import {inHauswand} from './siedlung.js';
let leute=[],dorfnetz=null,orte=new Map(),sperre=()=>false,saatTag=2611;
const tagZufall=()=>((saatTag=Math.imul(saatTag,1664525)+1013904223>>>0)/4294967296);
const weitVon=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const tageszeit=()=>stimmungName;
const JE_PLATZ=4;
// So lange darf ein Dienst höchstens dauern, in Sekunden.
const DIENST=240;
// Niemand kann den Punkt sehen, auch nicht, wenn sich der Spieler umdreht. Weiter als UMFELD.weit wird keiner gezeichnet. Nur Hauswände verdecken, über Zäune und Fässer sieht man hinweg.
const unbeobachtet=p=>weitVon(p,player)>UMFELD.weit||verdeckt(player,p,inHauswand);
// Wer beim Ausweichen in eine Ecke geriet, von der kein Knoten geradeaus zu erreichen ist, tastet sich erst hinaus.
function wegZu(von,nach){
 if(naechsterKnoten(dorfnetz,von.x,von.z)>=0)return sucheWeg(dorfnetz,von,nach);
 const hinaus=tasteZumNetz(dorfnetz,von.x,von.z,(x,z)=>!intersects(x,z,.31)),weiter=hinaus?.length&&sucheWeg(dorfnetz,hinaus.at(-1),nach);
 return weiter?[{x:von.x,z:von.z},...hinaus,...weiter.slice(1)]:null
}
const anPlatz=(id,ohne)=>leute.filter(o=>o!==ohne&&o.zweck?.platz.id===id);
// Wer dazukommt, stellt sich im Bogen um den ersten. Null, wenn dort kein Fleck frei ist.
function fleck(platz,belegt,mehr=JE_PLATZ){
 if(!belegt.some(o=>o.zweck.fleck===0))return {x:platz.x,z:platz.z,fleck:0};
 for(let k=1;k<mehr;k++){
  if(belegt.some(o=>o.zweck.fleck===k))continue;
  // Neben dem Arbeitenden, nicht dort, wo Hackklotz oder Zuber stehen.
  const w=platz.blick+[0,1.75,-1.75,2.7,-2.7,3.5,1.1,-1.1,4.2][k],r=k>5?2.1:1.45,x=platz.x+r*Math.sin(w),z=platz.z+r*Math.cos(w);
  if(!intersects(x,z,.42)&&!verdeckt(platz,{x,z},(a,b)=>intersects(a,b,.3))&&naechsterKnoten(dorfnetz,x,z)>=0)return {x,z,fleck:k}
 }
 return null
}
// `hoechstens`: So lang darf der Weg sein, sonst bleibt die Person bei dem, was sie tut.
function weise(o,platz,von=o,mehr,hoechstens=Infinity){
 const ziel=fleck(platz,anPlatz(platz.id,o),mehr);if(!ziel)return false;
 const weg=wegZu(von,ziel);if(!weg||hoechstens<Infinity&&weg.reduce((s,p,i)=>i?s+weitVon(p,weg[i-1]):0,0)>hoechstens)return false;
 o.zweck={platz,...ziel};o.strecke=weg.slice(1);o.goal=o.strecke[0];o.irrt=0;return true
}
// Der nächste Gang nach Plan. Ist ein Platz voll, kommt der übernächste an die Reihe.
function naechsterGang(o){
 o.zweck=o.arbeit=o.ruft=null;o.tempo=0;o.rennt=false;
 for(let n=0;n<3;n++){
  const platz=orte.get(vorhaben(BEWOHNER[o.nummer],tageszeit(),o.gang++));
  if(platz&&weitVon(platz,o)>6&&weise(o,platz))return true
 }
 // Der Plan gibt nichts her, abends nennt er oft nur einen Platz: Dann schaut man bei jemand anderem vorbei. Zur Not geht es am eigenen weiter.
 for(let n=0;n<4;n++){
  const wen=n<3?BEWOHNER[Math.floor(tagZufall()*BEWOHNER.length)]:BEWOHNER[o.nummer],platz=orte.get(vorhaben(wen,tageszeit(),n));
  if(platz&&(n===3||weitVon(platz,o)>6)&&weise(o,platz))return true
 }
 o.strecke=[];o.goal={x:o.x,z:o.z};o.wait=4+4*tagZufall();return false
}
function beginneArbeit(o){
 const {platz,fleck:k}=o.zweck,[kurz,lang]=ARBEITEN[platz.art].dauer;
 o.arbeit={art:platz.art,rest:k&&platz.art!=='beten'?18+22*tagZufall():kurz+(lang-kurz)*tagZufall(),seit:t}
}
// Arbeitet jemand mit den Händen? Dazugestellte reden nur, am Stand und beim Krug wird ohnehin geredet.
const werkelt=o=>!!o.arbeit&&(!o.zweck?.fleck||o.arbeit.art==='beten')&&ARBEITEN[o.arbeit.art].haltung in ARBEITSHALTUNGEN;
// Alle, die gerade an diesem Platz beisammen stehen.
const runde=o=>o.arbeit&&o.arbeit.art!=='beten'?leute.filter(q=>q.arbeit&&q.zweck?.platz.id===o.zweck.platz.id):[];
// Wer in der Runde spricht. Alle paar Sekunden ist der Nächste dran.
function gesellt(o){
 const r=runde(o);if(r.length<2)return null;
 return {spricht:r[Math.floor(t/4.7+o.zweck.platz.x)%r.length],r}
}
function blickziel(o){
 const {platz}=o.zweck;
 if(!werkelt(o)||o.arbeit.art==='trinken'){
  const g=gesellt(o);
  if(g){const q=g.spricht!==o?g.spricht:g.r.find(p=>p!==o);return q}
  if(o.zweck.fleck&&o.arbeit.art!=='beten')return platz
 }
 return {x:o.x+Math.sin(platz.blick),z:o.z+Math.cos(platz.blick)}
}
// Die nächste Stelle auf den Wegen, die der Spieler nicht sieht. Jeder sechste Knoten und 90 Proben genügen.
const versteck=p=>dorfnetz.knoten.filter((q,i)=>i%6===0&&dorfnetz.imNetz(i)).sort((a,b)=>weitVon(a,p)-weitVon(b,p)).slice(0,90).find(unbeobachtet);
// Nachts gehört keiner der 40 auf die Straße. Wer ungesehen ist, ist schon daheim, die anderen gehen heim. Am Morgen treten alle ungesehen wieder vor ihr Haus.
// Liefert wahr, solange die Person im Haus ist. Geprüft wird jede einmal je Sekunde, die Sicht kostet Zeit.
function nachtruhe(o){
 if(t<(o.ruheAb||0))return !!o.daheim;
 // Jeder hat seinen eigenen Zeitpunkt in der Sekunde, sonst rechnen alle 40 im selben Bild.
 const takt=o.nummer/40;o.ruheAb=Math.floor(t-takt)+1+takt;
 const nacht=tageszeit()==='nacht';
 if(nacht&&o.daheim)return true;
 if(!nacht&&!o.daheim){o.heimwaerts=false;return false}
 const {heim}=BEWOHNER[o.nummer],tuer=dorfnetz.knoten[naechsterKnoten(dorfnetz,heim.x,heim.z)]||heim;
 if(!nacht){
  const ab=unbeobachtet(tuer)?tuer:versteck(tuer);
  if(!ab||sperre(ab.x,ab.z,o.r,o))return true;
  o.daheim=o.heimwaerts=false;o.x=ab.x;o.z=ab.z;naechsterGang(o);return false
 }
 if(o.dienst)return false;
 // Zweimal nacheinander ungesehen, sonst verschwindet jemand genau an der Hausecke.
 const vorher=o.versteckt;o.versteckt=unbeobachtet(o);
 if(o.versteckt&&vorher){o.daheim=true;o.versteckt=false;o.zweck=o.arbeit=o.ruft=null;o.x=o.z=1e4;o.strecke=[];o.goal={x:o.x,z:o.z};return true}
 // Liegt die Haustür im Blick des Spielers, geht es danach weiter bis hinter die nächste Hausecke.
 if(!o.heimwaerts||!o.strecke.length){
  const ziel=o.heimwaerts?versteck(o):tuer,weg=ziel&&sucheWeg(dorfnetz,o,ziel);o.heimwaerts=true;
  if(weg){o.zweck=o.arbeit=o.ruft=null;o.wait=0;o.strecke=weg.slice(1);o.goal=o.strecke[0]||{x:o.x,z:o.z}}
 }
 return false
}
// Ein Schritt im Tageslauf, solange niemand grüßt oder schwatzt. Liefert, wohin die Person schauen soll, während sie steht, sonst null.
function gangSchritt(o,dt){
 if(nachtruhe(o))return null;
 if(o.arbeit){
  o.arbeit.rest-=dt;
  if(o.arbeit.rest>0)return blickziel(o);
  naechsterGang(o)
 }
 if(!o.strecke.length)return o.wait>0?null:(naechsterGang(o),null);
 // Unterwegs reicht es, einem Wegpunkt nahe zu kommen. Der letzte wird genau erreicht.
 if(weitVon(o,o.goal)<(o.strecke.length>1?.4:.1)){
  o.strecke.shift();o.irrt=0;o.wich=false;
  if(o.strecke.length)o.goal=o.strecke[0];
  else if(o.dienst)entlasse(o)
  else if(o.zweck)beginneArbeit(o);
  else naechsterGang(o)
 }
 return null
}
// Der Dienst ist vorbei. `zuSpaet`: Die Person kam nicht an.
function entlasse(o,zuSpaet=false){const fertig=o.dienst;o.dienst=o.ruft=null;o.tempo=0;o.rennt=false;if(!fertig(o,zuSpaet))naechsterGang(o)}
// Wer für ein Ereignis viel zu lange braucht, steckt irgendwo fest. Er kommt frei, sobald es niemand sieht.
function loeseHaenger(alle){for(const o of alle)if(o.dienst&&t>o.dienstBis&&unbeobachtet(o))entlasse(o,true)}
// Der Weg ist versperrt: erst seitlich vorbei, dann neu suchen.
function weicheAus(o){
 o.irrt=(o.irrt||0)+1;o.wich=true;if(o.irrt>1)o.draengt=t+6;
 // Steht der Spieler auf dem nächsten Wegpunkt, zählt der übernächste.
 if(o.strecke.length>1&&weitVon(o.goal,player)<.95){o.strecke.shift();o.goal=o.strecke[0]}
 // Fast da, und jemand steht im Weg: Dann eben hier.
 if(o.dienst&&o.strecke.length<8&&weitVon(o,o.strecke.at(-1)||o)<1.7){o.strecke=[];entlasse(o);return}
 if(o.zweck?.fleck&&weitVon(o,o.zweck)<1.7){o.strecke=[];o.goal={x:o.x,z:o.z};beginneArbeit(o);return}
 const w=Math.atan2(o.goal.x-o.x,o.goal.z-o.z);
 if(o.irrt%5!==4)for(const [k,r] of [[-.8,1.2],[.8,1.2],[-1.4,1.1],[1.4,1.1],[-2.3,1.2],[2.3,1.2]]){
  const x=o.x+r*Math.sin(w+k),z=o.z+r*Math.cos(w+k);let offen=true;
  for(let s=.25;s<=1&&offen;s+=.25)offen=!intersects(o.x+(x-o.x)*s,o.z+(z-o.z)*s,o.r)&&!sperre(o.x+(x-o.x)*s,o.z+(z-o.z)*s,o.r,o);
  if(offen){o.strecke.unshift({x,z});o.goal=o.strecke[0];return}
 }
 o.wait=.5+tagZufall();
 if(o.irrt>5){
  const ziel=o.strecke.at(-1),weg=ziel&&wegZu(o,ziel);o.irrt=0;
  if(weg){o.strecke=weg.slice(1);o.goal=o.strecke[0]}
  else if(unbeobachtet(o)&&naechsterKnoten(dorfnetz,o.x,o.z)<0){const k=dorfnetz.knoten.findIndex((q,i)=>dorfnetz.imNetz(i)&&unbeobachtet(q)&&weitVon(q,o)<30&&!sperre(q.x,q.z,o.r,o));if(k>=0){o.x=dorfnetz.knoten[k].x;o.z=dorfnetz.knoten[k].z}naechsterGang(o)}
 }
}
// Stellt alle an den Anfang ihres Tages: Zwei von fünf arbeiten schon, die anderen sind unterwegs.
function beginneTag(o_){
 ({leute,netz:dorfnetz,orte,sperre}=o_);
 for(const o of leute){
  Object.assign(o,{x:1e4,z:1e4,strecke:[],goal:{x:0,z:0},gang:o.nummer,zweck:null,arbeit:null,dienst:null})
 }
 for(const o of leute){
  const liste=BEWOHNER[o.nummer][tageszeit()==='abend'?'abend':'tag'].map(id=>orte.get(id)).filter(Boolean),von=liste[o.nummer%liste.length];
  if(!von)continue;
  o.x=von.x;o.z=von.z;
  if(o.nummer%5<2&&fleck(von,anPlatz(von.id,o))?.fleck===0){o.zweck={platz:von,x:von.x,z:von.z,fleck:0};beginneArbeit(o);o.arbeit.rest*=tagZufall();o.root.rotation.y=von.blick;o.gang++;continue}
  if(naechsterGang(o)){
   // Irgendwo auf dem Weg, aber nicht auf den Füßen eines anderen.
   for(let n=0;n<12;n++){
    const k=Math.floor((.05+.85*tagZufall())*o.strecke.length),p=o.strecke[k];
    if(sperre(p.x,p.z,o.r+.4,o)||k===o.strecke.length-1&&n<11)continue;
    o.x=p.x;o.z=p.z;o.strecke=o.strecke.slice(k+1);if(!o.strecke.length)o.strecke=[{x:o.zweck.x,z:o.zweck.z}];break
   }
   o.goal=o.strecke[0];o.root.rotation.y=Math.atan2(o.goal.x-o.x,o.goal.z-o.z)
  }
 }
}
const hatZeit=o=>!o.dienst&&!o.daheim&&!o.partner&&!o.wave&&!o.staunt;
// Ist es um den Spieler leer, kommt einer der Entferntesten ungesehen in die Nähe und geht dort einer Arbeit nach oder vorbei.
function holeHerbei(){
 if(tageszeit()==='nacht'||!wenigLos(player,leute.map(o=>({x:o.x,z:o.z,ziel:o.zweck||o.strecke.at(-1)})),unbeobachtet))return false;
 const v=versetze({spieler:player,leute:leute.map(o=>({x:o.x,z:o.z,frei:hatZeit(o),o})),knoten:dorfnetz.knoten,imNetz:dorfnetz.imNetz,verdeckt:unbeobachtet,zufall:tagZufall});
 if(!v)return false;
 const {o}=v.wer,nahe=[...orte.values()].filter(p=>weitVon(p,player)<34&&weitVon(p,player)>3&&!anPlatz(p.id,o).length);
 const platz=tagZufall()<.65&&nahe[Math.floor(tagZufall()*nahe.length)];
 // Wer von weit her kommt, geht zügig.
 o.arbeit=o.zweck=null;o.tempo=weitVon(v.start,player)>45?1.5:0;o.rennt=false;
 if(!platz||!weise(o,platz,v.start)){
  const weg=wegZu(v.start,v.ziel);if(!weg)return false;
  o.strecke=weg.slice(1);o.zweck=null
 }
 o.x=v.start.x;o.z=v.start.z;o.goal=o.strecke[0];o.irrt=0;o.root.rotation.y=Math.atan2(o.goal.x-o.x,o.goal.z-o.z);return true
}
// Schickt jemanden für ein Ereignis auf einen Weg. `ab`: Er beginnt dort, das darf nur, wer ungesehen ist. `fertig(o,zuSpaet)` liefert wahr, wenn danach nicht der Tagesplan weitergeht.
function schicke(o,punkte,{tempo=0,rennt=false,ab=false,fertig=()=>false}={}){
 o.arbeit=o.zweck=null;o.partner=null;o.wait=0;o.irrt=0;
 if(ab){o.x=punkte[0].x;o.z=punkte[0].z;o.root.rotation.y=Math.atan2(punkte[1].x-o.x,punkte[1].z-o.z)}
 o.strecke=punkte.slice(ab?1:0);o.goal=o.strecke[0];o.tempo=tempo;o.rennt=rennt;o.dienst=fertig;o.dienstBis=t+DIENST
}
// Leute, die Zeit haben, die nächsten zuerst.
const freieLeute=(ort,weit)=>leute.filter(o=>hatZeit(o)&&weitVon(o,ort)<weit).sort((a,b)=>weitVon(a,ort)-weitVon(b,ort));
const gehtVorbei=o=>hatZeit(o)&&unbeobachtet(o);
// Wer in der Nähe steht oder geht, hält inne und wendet sich dem Spieler zu. `art` ist die Haltung dabei, je Person eine andere aus der Liste.
function staune(arten,weit,dauer=3.4){
 let n=0;
 for(const o of freieLeute(player,weit).filter(q=>!werkelt(q))){
  if(n>=4)break;
  if(t<(o.staunteBis||0)+20||verdeckt(player,o,inHauswand))continue;
  o.staunt={bis:t+dauer+.5*n,art:arten[(o.nummer+n)%arten.length]};o.staunteBis=o.staunt.bis;n++
 }
 return n
}
export {beginneTag,freieLeute,gangSchritt,gehtVorbei,gesellt,holeHerbei,loeseHaenger,naechsterGang,schicke,staune,unbeobachtet,weicheAus,weise,werkelt};
