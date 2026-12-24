'use strict';
// Lässt das Dorf ohne Zutun des Spielers leben: stellt Tiere und Arbeitsplätze auf, beginnt den Tag der Bewohner und schickt kleine Ereignisse am Spieler vorbei. Wichtige Namen: baueDorfregie, belebeRegie, regieStand.
import {dist,intersects,obstacles,onRoad,roads,stimmungName} from './welt.js';
import {baueWegenetz,naechsterKnoten,sucheWeg} from './wegenetz.js';
import {stellePlaetze} from './tagesplan.js';
import {EREIGNISSE,durchzug,waehleEreignis} from './umfeld.js';
import {baueTiere,belebeTiere,tiere,treibe} from './tiere.js';
import {blockiert,dorfleute,passantImWeg} from './bewohner.js';
import {beginneTag,freieLeute,gehtVorbei,holeHerbei,loeseHaenger,naechsterGang,schicke,staune,unbeobachtet,weise,werkelt} from './tageslauf.js';
import {PLATZDING,baueGeraete,fertigGeraete,zeigeKarren,zeigePlatz} from './geraete.js';
import {villagers} from './leben.js';
import {film} from './regie.js';
import {gruesse} from './zuruf.js';
import {direct,player,playing,sceneTime,t,vel} from './spiel.js';
let wegenetz=null,arbeitsorte=null,bewohner=[],naechstes=25,laeuftGerade=null,saatRegie=815,nachschub=0,wagen=null;
const zuletzt={},gezaehlt={};
const regieZufall=()=>((saatRegie=Math.imul(saatRegie,1664525)+1013904223>>>0)/4294967296);
const abstandZu=(a,b=player)=>dist(a.x-b.x,a.z-b.z);
const tierPlatz=(x,z,r)=>!intersects(x,z,r)&&!passantImWeg(x,z)&&!villagers.some(({root:{position:p}})=>Math.hypot(p.x-x,p.z-z)<r+.4);
function baueDorfregie(){
 const alle=dorfleute();bewohner=alle.filter(o=>!o.child&&!o.gast);
 // Niemand läuft durch das Ballspiel der Kinder oder durch einen Auftraggeber.
 const bahnen=alle.filter(o=>o.child).map(o=>o.path),steher=alle.filter(o=>o.gast);
 const imSpiel=(x,z)=>bahnen.some(({start:a,end:b})=>{const dx=b.x-a.x,dz=b.z-a.z,k=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));return dist(x-a.x-k*dx,z-a.z-k*dz)<.85});
 const begehbar=(x,z)=>!intersects(x,z,.42)&&!imSpiel(x,z)&&!steher.some(o=>dist(o.x-x,o.z-z)<.85);
 wegenetz=baueWegenetz(roads,begehbar);
 baueTiere({frei:tierPlatz});baueGeraete();
 const knotenBei=(x,z)=>wegenetz.knoten[naechsterKnoten(wegenetz,x,z)],frei=(x,z,r)=>!intersects(x,z,r)&&!imSpiel(x,z)&&!steher.some(o=>dist(o.x-x,o.z-z)<r+.8);
 arbeitsorte=stellePlaetze({frei,aufWeg:(x,z)=>onRoad(x,z,.2),erreichbar:(x,z)=>!!knotenBei(x,z),zumWeg:knotenBei});
 for(const p of arbeitsorte.values())richteEin(p);
 beginneTag({leute:bewohner,netz:wegenetz,orte:arbeitsorte,sperre:(x,z,r,o)=>blockiert(x,z,r,o)})
}
// Stellt das Ding des Platzes auf. Die Person dreht sich dafür so wenig wie möglich vom Weg weg. Ohne freien Boden bleibt es bei der Arbeit ohne Ding.
function richteEin(p){
 const d=PLATZDING[p.art];if(!d)return;
 if(!d.weit){p.gebaut=true;return}
 const [,u,v]=d.teile[0];
 // Passt es hier nicht, ein paar Schritte weiter.
 for(let n=0;n<90;n++){
  const r=.7*Math.sqrt(n),px=p.x+r*Math.sin(n*2.4),pz=p.z+r*Math.cos(n*2.4);
  if(n&&(intersects(px,pz,.6)||naechsterKnoten(wegenetz,px,pz)<0))continue;
  for(const w of [0,.4,-.4,.8,-.8,1.2,-1.2,1.7,-1.7,2.3,-2.3,3.1]){
   const a=p.blick+w,s=Math.sin(a),c=Math.cos(a),x=px+u*c+v*s,z=pz-u*s+v*c;let offen=true;
   for(const q of [-1,0,1]){const X=x+q*d.weit*c,Z=z-q*d.weit*s;offen&&=!intersects(X,Z,.3)&&!onRoad(X,Z,.35)&&![...arbeitsorte.values()].some(o=>o!==p&&dist(o.x-X,o.z-Z)<1.2)}
   if(!offen)continue;
   // Wer davorsteht, braucht .4 m Platz, so weit rückt das Hindernis ab. Danach muss man hier und nebenan noch wegkommen.
   obstacles.push({x,z,r:d.weit,t:Math.min(.3,v-.46),s,c,a});
   if([{x:px,z:pz},...[...arbeitsorte.values()].filter(o=>o!==p&&dist(o.x-x,o.z-z)<6)].some(o=>naechsterKnoten(wegenetz,o.x,o.z)<0)){obstacles.pop();continue}
   Object.assign(p,{x:px,z:pz,blick:a,gebaut:true});return
  }
 }
}
// Ochse und Wagen stehen hinter dem ersten Punkt: Auch dort darf niemand hinsehen und nichts im Weg sein.
function platzHinten([a,b],d){const l=dist(b.x-a.x,b.z-a.z)||1,p={x:a.x-d*(b.x-a.x)/l,z:a.z-d*(b.z-a.z)/l};return unbeobachtet(p)&&!intersects(p.x,p.z,.6)}
function fuehreVorbei(breit=0){
 for(let n=0;n<5;n++){
  const z=durchzug({spieler:player,knoten:wegenetz.knoten,imNetz:wegenetz.imNetz,verdeckt:unbeobachtet,zufall:regieZufall});if(!z)return null;
  const hin=sucheWeg(wegenetz,z.start,z.mitte),weiter=sucheWeg(wegenetz,z.mitte,z.ende),weg=hin&&weiter&&[...hin.slice(1),...weiter.slice(2)];
  // Am Anfang darf niemand stehen, sonst stecken beide ineinander fest. Ein Gespann braucht Platz für Ochse und Wagen.
  if(weg&&dorfleute().some(o=>dist(o.x-weg[0].x,o.z-weg[0].z)<(breit?4.5:1.3)))continue;
  if(weg&&breit&&![1.9,1.9+DEICHSEL].every(d=>platzHinten(weg,d)))continue;
  if(weg&&(!breit||weg.every((p,i)=>!intersects(p.x,p.z,breit)&&(!i||!intersects((p.x+weg[i-1].x)/2,(p.z+weg[i-1].z)/2,breit)))))return weg
 }
 return null
}
// Holt Tiere einer Art an den Anfang des Wegs. Nur solche, die gerade niemand sieht, und nach dem Zug kehren sie ungesehen heim.
function schickeRudel(art,punkte,tempo){
 const rudel=tiere.filter(o=>o.art===art&&!o.k&&o.rudel.every(q=>!q.zug&&unbeobachtet(q))).map(o=>o.rudel).sort((a,b)=>abstandZu(b[0])-abstandZu(a[0]))[0];
 if(!rudel)return null;
 rudel.forEach((o,k)=>{
  // Hintereinander und leicht versetzt, damit sie nicht in einer Reihe laufen.
  const seite=k?(k%2?.3:-.3):0;o.x=punkte[0].x;o.z=punkte[0].z;o.heimweg=true;
  treibe(o,punkte.map(p=>({x:p.x+seite,z:p.z+seite})),0);o.zug.halt=k*.75;o.zug.voll=tempo*(1-.02*k)
 });
 return rudel
}
const mitNummer=n=>bewohner.find(o=>o.nummer===n);
const imZug=rudel=>rudel&&{dauert:()=>rudel.some(o=>o.zug)};
// Wen es braucht, damit das Ereignis stattfinden kann.
const kannSein={ochsenkarren:()=>gehtVorbei(mitNummer(39)),bote:()=>gehtVorbei(mitNummer(35)),plausch:()=>freieLeute(player,45).length>2,kirchgang:()=>freieLeute(arbeitsorte.get('kirche'),80).length>4,
 wettlauf:()=>{const k=laeufer();return k.length>1&&k.every(o=>!o.wave&&!o.dienst&&abstandZu(o)>5&&abstandZu(o)<45)}};
const laeufer=()=>dorfleute().filter(o=>o.child&&o.game.chase);
// Jedes Kind wartet an seinem Ende der Spielbahn, bis das andere auch da ist. Wer nicht heimfindet, ist wieder dort, sobald es keiner sieht.
function kindHeim(o,zuSpaet){
 const platz=o===o.game.kids[0]?o.path.start:o.path.end;
 if(zuSpaet){if(!unbeobachtet(platz)){o.dienst=kindHeim;return true}o.x=platz.x;o.z=platz.z}
 o.goal=platz;o.strecke=null;
 // Sind beide da, geht das Fangen weiter: Beide wollen ans selbe Ende.
 if(!o.game.kids.some(q=>q.dienst))for(const q of o.game.kids)q.goal=q.path.end;
 return true
}
// Jeder Ablauf liefert {dauert()} oder null, wenn er doch nicht geht.
const ABLAUF={
 gaensezug(p){
  const zug=imZug(schickeRudel('gans',p,1.05)),magd=mitNummer(24);
  // Hinter den Gänsen geht die Magd, wenn sie gerade niemand vermisst.
  if(zug&&gehtVorbei(magd)){schicke(magd,p,{ab:true,tempo:1.02});magd.wait=4.6;magd.ruft='gaensezug'}
  return zug
 },
 schwein:p=>imZug(schickeRudel('schwein',p,2.1)),
 hundkatze(p){const k=schickeRudel('katze',p,4.1),h=k&&schickeRudel('hund',p,4);if(h)h[0].zug.halt=.9;return imZug(h?[...k,...h]:k)},
 bote(p){const o=mitNummer(35);schicke(o,p,{ab:true,tempo:2.7,rennt:true});o.ruft='bote';return {dauert:()=>!!o.dienst}},
 wettlauf(){
  const kinder=laeufer(),platz=kinder.map(o=>o===o.game.kids[0]?o.path.start:o.path.end),[a]=kinder;
  // Ihr Spielplatz ist für alle anderen gesperrt, für sie selbst nicht.
  const offen={...wegenetz,begehbar:(x,z)=>!intersects(x,z,.3)},ziele=wegenetz.knoten.filter((k,i)=>wegenetz.imNetz(i)&&abstandZu(k)<26&&abstandZu(k)>3&&dist(k.x-a.x,k.z-a.z)>12&&dist(k.x-a.x,k.z-a.z)<40);
  // Hin und auf demselben Weg zurück, höchstens 65 m weit, sonst ist es kein Wettlauf mehr.
  let weg=null;
  for(let n=0;n<5&&ziele.length&&!weg;n++){const w=sucheWeg(offen,a,ziele[Math.floor(regieZufall()*ziele.length)]);if(w&&w.reduce((s,p,i)=>i?s+dist(p.x-w[i-1].x,p.z-w[i-1].z):0,0)<65)weg=w}
  if(!weg)return null;
  const heim=[...weg].reverse();
  kinder.forEach((o,k)=>{o.lauf=null;schicke(o,[...weg.slice(1).map(p=>({...p})),...heim.slice(1,-1).map(p=>({...p})),{...platz[k]}],{tempo:2.5-.12*k,fertig:kindHeim});o.wait=.9*k;o.ruft='wettlauf'});
  return {dauert:()=>kinder.some(o=>o.dienst)}
 },
 ochsenkarren(p){
  const ochse=tiere.find(o=>o.art==='ochse'),mann=mitNummer(39);if(!ochse)return null;
  const a=p[0],b=p[1],l=dist(b.x-a.x,b.z-a.z)||1,ux=(b.x-a.x)/l,uz=(b.z-a.z)/l;
  schicke(mann,p,{ab:true,tempo:.92,fertig:abschied});mann.ruft='ochsenkarren';
  Object.assign(ochse,{da:true,x:a.x-1.9*ux,z:a.z-1.9*uz,blick:Math.atan2(ux,uz)});treibe(ochse,[...p],0);
  wagen={ochse,mann,x:ochse.x-DEICHSEL*ux,z:ochse.z-DEICHSEL*uz,blick:ochse.blick,weg:0};
  return {dauert:()=>!!wagen}
 },
 plausch(){
  const nahe=freieLeute(player,45).filter(o=>o.arbeit?.art!=='beten').slice(0,8),mitte=ortFuerRunde(),gruppe=[];
  if(mitte)for(const o of nahe)if(gruppe.length<3&&weise(o,mitte,o,4,65))gruppe.push(o);
  // Allein redet keiner: Dann geht der Tag weiter.
  if(gruppe.length===1)naechsterGang(gruppe[0]);
  for(const o of gruppe)o.arbeit=null;
  if(gruppe.length<2)return null;
  for(const o of gruppe)o.ruft='plausch';
  return beisammen(gruppe,mitte)
 },
 kirchgang(){
  const platz=arbeitsorte.get('kirche'),alle=freieLeute(platz,80).filter(o=>o.zweck?.platz!==platz).slice(0,12).filter(o=>{const kam=weise(o,platz,o,9,120);if(kam)o.arbeit=null;return kam});
  // Wer schon auf dem Weg zur Kirche ist oder dort betet, gehört dazu.
  alle.push(...freieLeute(platz,80).filter(o=>o.zweck?.platz===platz&&!alle.includes(o)));
  if(alle.length<3)return null;
  alle[0].ruft='kirchgang';for(const o of alle)o.tempo=1.25;
  return beisammen(alle,platz)
 }
};
// Wer schon da ist, bleibt, bis alle beisammen sind, höchstens knapp zwei Minuten.
function beisammen(alle,platz,bis=t+110){
 return {dauert(){const da=alle.filter(o=>o.zweck?.platz===platz);if(t<bis&&da.some(o=>!o.arbeit))for(const o of da)if(o.arbeit)o.arbeit.rest=Math.max(o.arbeit.rest,16);return da.length>0}}
}
// Freier Fleck am Weg, 6 bis 14 m vom Spieler, für ein Schwätzchen zu dritt.
function ortFuerRunde(){
 const nah=wegenetz.knoten.filter((k,i)=>wegenetz.imNetz(i)&&abstandZu(k)>6&&abstandZu(k)<14&&!intersects(k.x,k.z,1.2)&&!blockiert(k.x,k.z,.6));
 const k=nah[Math.floor(regieZufall()*nah.length)];return k&&{id:'plausch-'+Math.floor(t),art:'handeln',x:k.x,z:k.z,blick:Math.atan2(player.x-k.x,player.z-k.z)}
}
// Abstand von der Mitte des Ochsen bis zur Achse.
const DEICHSEL=2.05;
// Am Ende des Wegs verschwindet das Gespann nur, wenn es keiner sieht. Sonst fährt es weiter.
function abschied(mann){
 if(!wagen)return false;
 if(unbeobachtet(mann)&&unbeobachtet(wagen)&&unbeobachtet(wagen.ochse)){wagen.ochse.da=false;wagen.ochse.zug=null;wagen=null;return false}
 const fort=wegenetz.knoten.filter((k,i)=>wegenetz.imNetz(i)&&abstandZu(k)>78&&abstandZu(k)<140),k=fort[Math.floor(regieZufall()*fort.length)],weg=k&&sucheWeg(wegenetz,mann,k);
 if(!weg){schicke(mann,[{x:mann.x,z:mann.z}],{fertig:abschied});mann.wait=2;return true}
 schicke(mann,weg.slice(1),{tempo:.92,fertig:abschied});
 return true
}
// Der Ochse folgt der Spur des Fuhrmanns, der Wagen seinem Ochsen. Steht jemand im Weg, halten alle.
function fahre(dt){
 const {ochse,mann}=wagen,z=ochse.zug,letzter=z?.punkte.at(-1);
 if(z){
  if(!letzter||dist(letzter.x-mann.x,letzter.z-mann.z)>.7)z.punkte.push({x:mann.x,z:mann.z});
  if(wagen.neu===undefined){z.punkte=[{x:mann.x,z:mann.z}];z.i=0;wagen.neu=false}
  const d=dist(mann.x-ochse.x,mann.z-ochse.z),vorn={x:ochse.x+1.5*Math.sin(ochse.blick),z:ochse.z+1.5*Math.cos(ochse.blick)};
  z.tempo=abstandZu(vorn)<1.1||abstandZu(wagen)<1.4?0:Math.max(0,Math.min(1.15,(d-1.75)*1.4))
 }else treibe(ochse,[{x:mann.x,z:mann.z}],0);
 // Läuft der Mann davon, wartet er.
 if(dist(mann.x-ochse.x,mann.z-ochse.z)>3.2)mann.wait=Math.max(mann.wait,.3);
 const dx=ochse.x-wagen.x,dz=ochse.z-wagen.z,l=dist(dx,dz)||1,x=ochse.x-dx/l*DEICHSEL,Z=ochse.z-dz/l*DEICHSEL;
 wagen.weg+=((x-wagen.x)*dx+(Z-wagen.z)*dz)/l;wagen.x=x;wagen.z=Z;wagen.blick=Math.atan2(dx,dz);
 if(abstandZu(wagen)<74)zeigeKarren(wagen)
}
// Der Spieler läuft nicht durch Ochse und Wagen.
const gespannImWeg=(x,z)=>!!wagen&&(dist(x-wagen.x,z-wagen.z)<1||[-.55,0,.55].some(d=>dist(x-wagen.ochse.x-d*Math.sin(wagen.ochse.blick),z-wagen.ochse.z-d*Math.cos(wagen.ochse.blick))<.62));
function belebeRegie(dt){
 for(const o of tiere)if(o.zug?.voll){o.zug.halt-=dt;o.zug.tempo=o.zug.halt>0?0:o.zug.voll}
 if(wagen)fahre(dt);
 belebeTiere(sceneTime,dt,player,vel.length()>2.2);
 for(const p of arbeitsorte.values())if(abstandZu(p)<58)zeigePlatz(p,bewohner.some(o=>o.arbeit&&o.zweck?.platz===p&&!o.zweck.fleck));
 fertigGeraete();
 // Wer nach einem Zug weit weg von daheim und ungesehen ist, ist wieder zu Hause.
 // Eben erst hinter der Ecke verschwunden? Dann noch zwei Sekunden warten.
 for(const o of tiere)if(o.zug)o.heimAb=t+2;else if(o.heimweg&&t>o.heimAb&&unbeobachtet(o)&&abstandZu(o.heim)>30){
  const r=.55*Math.sqrt(o.k),p={x:o.heim.x+r*Math.sin(o.k*2.4),z:o.heim.z+r*Math.cos(o.k*2.4)};
  if(unbeobachtet(p)){Object.assign(o,p);o.heimweg=false;o.ziel=null}
 }
 loeseHaenger(dorfleute());
 // Zieht sich ein Ereignis hin, dürfen trotzdem andere beginnen.
 if(laeuftGerade&&(!laeuftGerade.dauert()||t>laeuftGerade.bis))laeuftGerade=null;
 if(!playing||direct||film)return;
 // Wer an jemandem vorbeirennt, dem schaut man nach.
 if(vel.length()>3.4)staune(['achseln','hueften','ausschau'],3.2);
 // Zieht etwas nah vorbei, sagt auch ein Zuschauer etwas dazu, jeder höchstens einmal.
 const fuer=unterwegs().find(o=>o.fuer&&abstandZu(o)<11)?.fuer;
 for(const o of [...villagers,...dorfleute()]){
  const p=o.root.position;if(abstandZu(p)>6||unbeobachtet(p))continue;
  if(fuer&&o.zuschauer!==fuer+zuletzt[fuer]){o.zuschauer=fuer+zuletzt[fuer];o.ruft=fuer}
  if(o.ruft){gruesse(o,'ereignis',o.ruft);o.ruft=null}else if(o.arbeit&&werkelt(o))gruesse(o,'arbeit',o.arbeit.art)
 }
 if((nachschub-=dt)<0)nachschub=holeHerbei()?1.6:1.2;
 if(laeuftGerade||t<naechstes)return;
 naechstes=t+5;
 const e=waehleEreignis({t,zeit:stimmungName==='abend'?'abend':'nachmittag',spieler:player,zuletzt,zufall:regieZufall,moeglich:id=>kannSein[id]?.()??true});if(e)beginne(e)
}
const unterwegs=()=>[...tiere.filter(o=>o.zug),...dorfleute().filter(o=>o.dienst)];
function beginne(e){
 const punkte=e.weg&&e.id!=='wettlauf'?fuehreVorbei(e.id==='ochsenkarren'?.95:0):[];
 const schon=new Set(unterwegs()),ablauf=punkte&&ABLAUF[e.id](punkte);
 for(const o of unterwegs())if(!schon.has(o))o.fuer=e.id;
 // Was gerade nicht geht, kommt erst nach den anderen wieder an die Reihe.
 if(!ablauf){zuletzt[e.id]=t-e.pause+30;return false}
 laeuftGerade=Object.assign(ablauf,{id:e.id,bis:t+200});zuletzt[e.id]=t;gezaehlt[e.id]=(gezaehlt[e.id]||0)+1;naechstes=t+30+regieZufall()*30;return true
}
// Für die Browser-Tests und Bilder: beginnt dieses Ereignis sofort.
const starteEreignis=id=>beginne(EREIGNISSE.find(e=>e.id===id));
// fest: steckt in einem Hindernis. sichtbar: Der Spieler könnte es sehen, wenn er sich dorthin dreht.
const regieStand=()=>({laeuft:laeuftGerade?.id??null,plaetze:[...arbeitsorte.values()],ereignisse:{...gezaehlt},arten:EREIGNISSE.map(e=>e.id),wagen:wagen&&{x:wagen.x,z:wagen.z,weg:wagen.weg,sichtbar:!unbeobachtet(wagen)},
 leute:bewohner.map(o=>({name:o.name,x:o.x,z:o.z,platz:o.zweck?.platz.id??null,arbeit:o.arbeit?.art??null,fleck:o.zweck?.fleck??0,dienst:!!o.dienst,redet:!!o.partner,geht:o.walk>.3,fest:intersects(o.x,o.z,.2),sichtbar:!unbeobachtet(o)})),
 tiere:tiere.filter(o=>o.da).map(o=>({nr:tiere.indexOf(o),...o})).map(({nr,art,x,z,zug,k})=>({nr,art,x,z,unterwegs:!!zug,k,fest:intersects(x,z,.12),sichtbar:!unbeobachtet({x,z})}))});
export {baueDorfregie,belebeRegie,gespannImWeg,regieStand,starteEreignis};
