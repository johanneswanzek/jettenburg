'use strict';
// Das Blatt des Dorfplans: Druckbild, Marken und Liste aller offenen Aufträge, Holzschnitt zum Ort. Wichtige Namen: plot, planStand.
// Was zu zeigen ist, rechnet planziele.js. Gezeichnet wird in CSS-Punkten, die Fläche selbst hat bis zu zwei Bildpunkte je Punkt.
import './alltag.js';
import {$,clamp,dist,file,roads,tau} from './welt.js';
import {einzelbau} from './siedlung.js';
import {villagers} from './leben.js';
import {landmarks} from './ort.js';
import {gaeste} from './bewohner.js';
import {ABSCHLUSS} from './auftragsdaten.js';
import {errands} from './auftrag.js';
import {amZiel,direction,player,stage,target} from './spiel.js';
import {angebotOrte,folgeAuftrag,offeneAuftraege,reihenOrte,reihenlauf} from './reihenspiel.js';
import {SIEGEL,chronikZeile,himmelsrichtung,planMarken} from './planziele.js';
const PAPIER='#ead9ac',TINTE='#372c20',OCKER='#cfae72',OCKER_TIEF='#a8743a',WEG='#f6ebc8',ZINNOBER='#a32812',SPIELER='#254c64',BLUETE='#2f6a4a';
// Der Plan ist für 740 x 570 Einheiten entworfen und wird auf die Breite des Blatts verkleinert.
const PLANBREITE=740,PLANHOEHE=570;
// Reihenfolge wie landmarks in ort.js.
const ORTSBILD=['kirche','rathaus','dorfstrasse-2','dorfstrasse-4','dorfstrasse-6','friedrichsplatz','dorfbrunnen-nah','brunnenstrasse-nah','ochsen','hollbach'];
const NAMEN_GANZ=[[-79,-46,'Hirschstraße'],[6,-14,'St. Ulrich'],[16,61,'Friedrichsplatz'],[139,37,'Zum Ochsen'],[60,222,'Mähringer Straße'],[-135,104,'Hollbach'],[52,-122,'Auchtertstraße']],
 NAMEN_NAH=[[-42,-26,'Brunnen'],[-7,-23,'Rathaus'],[-9,-3,'St. Ulrich'],[-24,9,'2'],[-21,27,'4'],[-10,40,'6'],[19,23,'Auf der Burg'],[-33,3,'Dorfstraße'],[-16,-42,'Auchtertstraße'],[54,35,'Brunnenstraße'],[-78,-3,'Hirschstraße'],[-22,58,'Friedrichsplatz'],[145,43,'Zum Ochsen'],[-132,93,'Hollbach'],[109,90,'Dorfstraße'],[4,114,'Mähringer Straße'],[54,222,'Mähringer Straße'],[66,312,'Mähringer Straße'],[181,64,'Reutlinger Straße'],[-78,-83,'Kusterdinger Straße'],[95,-54,'Im Bainken']];
let ganzeKarte=false;
// Was zuletzt gezeichnet wurde: für den Tipp auf eine Marke und für die Testschnittstelle.
const planStand={auftraege:[],marken:[],breite:0,hoehe:0,bild:null,satz:''};
$('zoomPlan').onclick=()=>{ganzeKarte=!ganzeKarte;plot()};
addEventListener('resize',()=>{if($('atlas').open)plot()});

function zug(g,punkte,zu=false){g.beginPath();for(const [x,z] of punkte)g.lineTo(x,z);if(zu)g.closePath()}
// Papier mit leichter Körnung. Das Korn folgt aus der Lage, nicht aus rand().
let korn=null;
function papier(g){
 if(!korn){
  korn=document.createElement('canvas');korn.width=korn.height=128;
  const k=korn.getContext('2d'),bild=k.createImageData(128,128);
  for(let i=0;i<16384;i++){const w=Math.sin(i%128*12.9898+(i>>7)*78.233)*43758.5453;bild.data.set([70,48,20,(w-Math.floor(w))*22],i*4)}
  k.putImageData(bild,0,0)
 }
 g.fillStyle=PAPIER;g.fillRect(0,0,g.canvas.width,g.canvas.height);
 g.fillStyle=g.createPattern(korn,'repeat');g.fillRect(0,0,g.canvas.width,g.canvas.height)
}
// Schraffur in 28° auf der Südostseite, auf den Umriss beschnitten. p: CSS-Punkt in Metern.
function schraffiere(g,umriss,p){
 const xs=umriss.map(q=>q[0]),zs=umriss.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
 const mx=(x0+x1)/2,mz=(z0+z1)/2,r=dist(x1-x0,z1-z0)/2,c=Math.cos(28*Math.PI/180),s=-Math.sin(28*Math.PI/180);
 g.save();zug(g,umriss,true);g.clip();
 zug(g,[[mx+r,mz-r],[mx+2*r,mz+2*r],[mx-r,mz+r]],true);g.clip();
 g.beginPath();
 for(let q=-r;q<r;q+=4*p){g.moveTo(mx-s*q-c*r,mz+c*q-s*r);g.lineTo(mx-s*q+c*r,mz+c*q+s*r)}
 g.lineWidth=.8*p;g.strokeStyle=TINTE;g.stroke();g.restore()
}
// Der gedruckte Grund (Papier, Bäume, Bach, Wege, Häuser, Rahmen), je Maßstab einmal gemalt, solange Mitte und Größe gleich bleiben.
const boegen=new Map();
function druckbogen({k,cx,cz},breite,hoehe,dicht){
 const art=[cx,cz,breite,dicht].join(),alt=boegen.get(ganzeKarte);
 if(alt?.art===art)return alt.bogen;
 const bogen=document.createElement('canvas'),g=bogen.getContext('2d'),p=1/k;
 bogen.width=Math.round(breite*dicht);bogen.height=Math.round(hoehe*dicht);papier(g);
 g.setTransform(dicht*k,0,0,dicht*k,dicht*(breite/2-cx*k),dicht*(hoehe/2-cz*k));g.lineCap=g.lineJoin='round';
 g.strokeStyle=TINTE;
 for(const [x,z] of KAT.trees){
  const r=Math.max(2.38,2.6*p);
  g.lineWidth=.8*p;g.beginPath();
  // Kringel aus sieben Bögen, darin zwei Striche.
  for(let i=0;i<=28;i++){const a=i*tau/28,q=r*(1+.13*Math.cos(7*a));g.lineTo(x+q*Math.cos(a),z+q*Math.sin(a))}
  for(const q of [.1,.5]){g.moveTo(x+r*(q-.35),z+r*(q+.2));g.lineTo(x+r*(q+.2),z+r*(q-.25))}
  g.stroke()
 }
 for(const punkte of KAT.streams)for(const seite of [-1,0,1]){
  const weit=seite*Math.max(.9,2.2*p);
  zug(g,punkte.map(([x,z],i)=>{const [a,b]=punkte[Math.max(0,i-1)],[u,v]=punkte[Math.min(punkte.length-1,i+1)],l=dist(u-a,v-b);return [x-(v-b)/l*weit,z+(u-a)/l*weit]}));
  g.setLineDash(seite?[]:[7*p,5*p]);g.lineWidth=(seite?1:.8)*p;g.stroke()
 }
 g.setLineDash([]);
 for(const rand of [1.6*p,0])for(const [,w,punkte] of roads){zug(g,punkte);g.lineWidth=Math.max(w,2*p)+rand;g.strokeStyle=rand?TINTE:WEG;g.stroke()}
 for(const [id,,,umriss] of KAT.buildings){
  const eigen=einzelbau.has(id);
  zug(g,umriss,true);
  if(ganzeKarte){g.globalAlpha=eigen?.95:.55;g.fillStyle=TINTE;g.fill();g.globalAlpha=1}
  else{g.fillStyle=eigen?OCKER_TIEF:OCKER;g.fill();schraffiere(g,umriss,p);zug(g,umriss,true)}
  g.lineWidth=(ganzeKarte?.6:1.2)*p;g.strokeStyle=TINTE;g.stroke()
 }
 // Doppelter Rahmen, dazwischen und darum blankes Papier.
 g.setTransform(dicht,0,0,dicht,0,0);g.lineJoin='miter';
 g.strokeStyle=PAPIER;g.lineWidth=16;g.strokeRect(0,0,breite,hoehe);
 g.strokeStyle=TINTE;g.lineWidth=1.8;g.strokeRect(3.5,3.5,breite-7,hoehe-7);g.lineWidth=.7;g.strokeRect(7,7,breite-14,hoehe-14);
 boegen.set(ganzeKarte,{art,bogen});return bogen
}
// Ein Siegel mit einem Feld je Nummer. Rot ist nur das Feld des verfolgten Auftrags.
function maleSiegel(g,{x,y,nummern,rand,winkel},rot){
 const breit=nummern.length*SIEGEL,links=x-breit/2,oben=y-SIEGEL/2;
 if(rand){
  g.save();g.translate(x,y);
  // Die Spitze sitzt dort, wo der Strahl nach außen das Siegel verlässt.
  const c=Math.sin(winkel),s=-Math.cos(winkel),weg=Math.min(breit/2/Math.max(Math.abs(c),.001),SIEGEL/2/Math.max(Math.abs(s),.001));
  g.translate(c*weg,s*weg);g.rotate(winkel);g.beginPath();g.moveTo(0,-5.5);g.lineTo(7,2);g.lineTo(-7,2);g.closePath();g.fillStyle=nummern.includes(rot)?ZINNOBER:TINTE;g.fill();g.restore()
 }
 g.save();g.beginPath();g.roundRect(links,oben,breit,SIEGEL,SIEGEL/2);
 g.fillStyle=PAPIER;g.fill();g.lineWidth=2.4;g.strokeStyle=TINTE;g.stroke();g.clip();
 g.font='600 14px Alegreya, serif';g.textAlign='center';g.textBaseline='middle';
 nummern.forEach((nr,i)=>{
  if(nr===rot){g.fillStyle=ZINNOBER;g.fillRect(links+i*SIEGEL,oben,SIEGEL,SIEGEL)}
  g.fillStyle=nr===rot?'#fff3d4':TINTE;g.fillText(nr,links+(i+.5)*SIEGEL,y+1)
 });
 g.restore()
}
const punkt=(g,x,y,r,farbe,rand)=>{g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=farbe;g.fill();if(rand){g.lineWidth=1.2;g.strokeStyle=rand;g.stroke()}};
// Deckt ein Siegel den Pfeil des Spielers zu, rückt es an die nächste freie Seite. Die Stelle selbst zeigt weiter ihr Punkt.
function gibPfeilFrei(marken,px,py,breite,hoehe){
 for(const m of marken){
  const w=m.nummern.length*SIEGEL/2,h=SIEGEL/2;
  if(Math.abs(m.x-px)>=w+11||Math.abs(m.y-py)>=h+13)continue;
  const frei=([x,y])=>x>=w+6&&x<=breite-w-6&&y>=h+6&&y<=hoehe-h-6&&!marken.some(o=>o!==m&&Math.abs(o.x-x)<w+o.nummern.length*SIEGEL/2+3&&Math.abs(o.y-y)<SIEGEL+3);
  const weit=([x,y])=>dist(x-m.x,y-m.y),platz=[[m.x,py-h-13],[m.x,py+h+13],[px-w-11,m.y],[px+w+11,m.y]].filter(frei).sort((a,b)=>weit(a)-weit(b))[0];
  if(platz)[m.x,m.y]=platz
 }
}
function plot(){
 const auftraege=offeneAuftraege(),rot=auftraege.find(a=>a.verfolgt)?.nr;
 fuelleListe(auftraege);
 // Erst mit gefüllter Liste steht fest, ob der Dialog rollt und wie breit das Blatt ist.
 const a=$('plan'),g=a.getContext('2d'),breite=a.clientWidth||PLANBREITE,hoehe=breite*PLANHOEHE/PLANBREITE,dicht=Math.min(devicePixelRatio,2),e=breite/PLANBREITE;
 const ansicht={k:(ganzeKarte?.99:3.64)*e,cx:ganzeKarte?0:clamp(player.x,-185,185),cz:ganzeKarte?80:clamp(player.z,-135,282)},{k,cx,cz}=ansicht;
 const lage=o=>[breite/2+(o.x-cx)*k,hoehe/2+(o.z-cz)*k];
 a.width=Math.round(breite*dicht);a.height=Math.round(hoehe*dicht);
 g.drawImage(druckbogen(ansicht,breite,hoehe,dicht),0,0);
 g.setTransform(dicht,0,0,dicht,0,0);g.save();g.beginPath();g.rect(7,7,breite-14,hoehe-14);g.clip();g.lineCap=g.lineJoin='round';
 const marken=planMarken(auftraege,ansicht,breite,hoehe),[px,py]=lage(player);
 gibPfeilFrei(marken,px,py,breite,hoehe);
 // Belegte Rechtecke [x, y, halbe Breite, halbe Höhe]: Marken, Spielerpfeil, Nordpfeil und Maßstab. Kein Name liegt darüber.
 const strich=k*(ganzeKarte?100:25),schrift=Math.max(20*e,12),belegt=[...marken.map(m=>[m.x,m.y,m.nummern.length*SIEGEL/2+2,SIEGEL/2+2]),[px,py,11,14],[breite-24,32,12,24],[16+strich/2,hoehe-22,strich/2+4,16]];
 g.font='600 '+schrift+'px Alegreya, serif';g.textAlign='center';g.textBaseline='middle';
 for(const [x,z,name] of ganzeKarte?NAMEN_GANZ:NAMEN_NAH){
  const [u,v]=lage({x,z}),halb=g.measureText(name).width/2,hoch=schrift*.5;
  if(Math.abs(u-breite/2)+halb>breite/2-11||Math.abs(v-hoehe/2)+hoch>hoehe/2-11||belegt.some(([bx,by,w,h])=>Math.abs(bx-u)<w+halb&&Math.abs(by-v)<h+hoch))continue;
  belegt.push([u,v,halb,hoch]);
  g.strokeStyle=PAPIER;g.lineWidth=4;g.strokeText(name,u,v);g.fillStyle=TINTE;g.fillText(name,u,v)
 }
 if(!ganzeKarte)for(const v of [...villagers,...gaeste])punkt(g,...lage(v.root.position),2.6,'#665931');
 const angebote=angebotOrte();
 for(const o of angebote)punkt(g,...lage(o),5,BLUETE,'#ffecac');
 $('planNeu').hidden=!angebote.length;
 // Jede einzelne Stelle bleibt als Punkt erkennbar, auch wenn ihr Siegel mehrere zusammenfasst.
 for(const o of [...auftraege.flatMap(a=>a.ziele),...[...(errands[stage]||[]),...reihenOrte()].filter(o=>!o.done).map(o=>o.root.position)])punkt(g,...lage(o),2.5,TINTE,PAPIER);
 g.save();g.translate(px,py);g.rotate(player.yaw);
 g.beginPath();g.moveTo(0,-12);g.lineTo(-8,8.5);g.lineTo(0,5);g.lineTo(8,8.5);g.closePath();g.strokeStyle='#fff9e4';g.lineWidth=3;g.stroke();g.fillStyle=SPIELER;g.fill();g.restore();
 g.fillStyle=TINTE;g.strokeStyle=PAPIER;g.lineWidth=4;g.font='600 14px Cinzel, serif';g.strokeText('N',breite-24,21);g.fillText('N',breite-24,21);
 g.beginPath();g.moveTo(breite-24,29);g.lineTo(breite-18,52);g.lineTo(breite-24,47);g.lineTo(breite-30,52);g.closePath();g.stroke();g.fill();
 g.fillRect(16,hoehe-17,strich,2);g.fillRect(16,hoehe-21,2,7);g.fillRect(14+strich,hoehe-21,2,7);
 g.font='600 12px Alegreya, serif';g.strokeStyle=PAPIER;g.lineWidth=3;g.textAlign='left';const mass=ganzeKarte?'100 m':'25 m';g.strokeText(mass,18,hoehe-29);g.fillText(mass,18,hoehe-29);
 g.restore();
 for(const m of marken)maleSiegel(g,m,rot);
 $('zoomPlan').textContent=ganzeKarte?'Umgebung zeigen':'Ganzes Dorf';
 for(const button of $('visits').children)button.classList.toggle('goalVisit',button.textContent===target().name);
 $('route').textContent=amZiel()?ABSCHLUSS+'. Erkunde das Dorf.':'Du bist der blaue Pfeil. Dein Ziel ist '+target().name+' · '+Math.round(direction().d)+' m.';
 Object.assign(planStand,{auftraege,marken,breite,hoehe});zeigeOrt(auftraege.find(a=>a.verfolgt)?.ziele[0]||player)
}
function zielText({name,x,z,anzahl,frei}){
 const dx=x-player.x,dz=z-player.z,d=dist(dx,dz);
 return name+(anzahl>1?' · '+anzahl+' Stellen':'')+' · '+(d<5?'gleich hier':Math.round(d)+' m '+himmelsrichtung(dx,dz))+(frei?' · freiwillig':'')
}
function fuelleListe(auftraege){
 const zeile=(art,text)=>{const s=document.createElement('span');s.className=art;s.textContent=text;return s};
 $('planAuftraege').hidden=!auftraege.length;
 $('planAuftraege').replaceChildren(...auftraege.map(({id,nr,titel,aufgabe,verfolgt,ziele})=>{
  const li=document.createElement('li'),b=document.createElement('button'),mehr=ziele.length-3;
  b.setAttribute('aria-pressed',verfolgt);
  b.append(zeile('siegel',nr),zeile('titel',titel),zeile('aufgabe',aufgabe.replace(/ · (?=\d)/,'\u00a0·\u00a0')),...ziele.slice(0,3).map(z=>zeile('ziel',zielText(z))),...mehr>0?[zeile('ziel','und '+mehr+' weitere')]:[]);
  b.onclick=()=>waehlePlan(id,nr);
  li.append(b);return li
 }))
}
// Folgt dem Auftrag und lässt den Fokus auf seiner Zeile, ohne zu rollen.
function waehlePlan(id,nr){
 folgeAuftrag(id);plot();
 $('planAuftraege').children[nr-1].firstChild.focus({preventScroll:true})
}
$('plan').onclick=e=>{
 const {auftraege,marken,breite}=planStand,f=breite/$('plan').clientWidth,x=e.offsetX*f,y=e.offsetY*f,weit=m=>dist(m.x-x,m.y-y);
 const m=marken.filter(m=>Math.abs(m.x-x)<=m.nummern.length*SIEGEL/2+11&&Math.abs(m.y-y)<=SIEGEL/2+11).sort((a,b)=>weit(a)-weit(b))[0];
 if(!m)return;
 const dabei=m.nummern.map(nr=>auftraege[nr-1]),{id,nr}=dabei.find(a=>!a.verfolgt)||dabei[0];
 waehlePlan(id,nr)
};
// Der Holzschnitt der Sehenswürdigkeit, die der Stelle am nächsten liegt, darunter ein Satz, der die Taten des Spielers kennt.
function zeigeOrt(stelle){
 const weit=([,x,z])=>dist(x-stelle.x,z-stelle.z),ort=landmarks.reduce((b,l,i)=>weit(l)<weit(landmarks[b])?i:b,0);
 const bild='plan_'+ORTSBILD[ort]+'.webp',img=$('ortsbild').querySelector('img');
 if(bild!==planStand.bild){img.hidden=false;img.onerror=()=>{img.hidden=true};img.src=file(bild)}
 Object.assign(planStand,{bild,satz:chronikZeile(reihenlauf,stage,ort)});
 $('ortsbild').querySelector('b').textContent=landmarks[ort][0];$('ortsbild').querySelector('span').textContent=planStand.satz
}
export {planStand,plot};
