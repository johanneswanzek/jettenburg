'use strict';
// Rauchfahnen über den Dächern: Bahn eines Partikels als reine Funktion (auch im Unit-Test geladen), Darstellung aller Quellen in einem Stapel. atmosphere() baut sie, paint() richtet sie nach cull() aus. Die sparsame Fassung zeigt höchstens sechs Fahnen. Wichtige Namen: rauchProbe, baueRauch, richteRauch.
// Rauchfahnen über den Dächern. rauchProbe() ist reine Rechnung ohne DOM und three.js: tests/unit/rauch.test.js lädt dieselbe Datei in Node.
// Ein Partikel lebt 8 s. Aus Quelle, Alter und Zeit folgt alles, nichts wird über Bilder hinweg aufsummiert.
import './brunnen.js';
import {$,T,V,cam,canvas,rauchStoffe,scene,small,sonneRichtung,stimmungName,up} from './welt.js';
import {STIMMUNGEN} from './lichtstimmung.js';
import {still} from './regie.js';
import {sceneTime} from './spiel.js';
const RAUCH_DAUER=8,RAUCH_JE_QUELLE=16,RAUCH_TAKT=RAUCH_DAUER/RAUCH_JE_QUELLE;
// Windrichtung in X und Z. Alle Häuser teilen dieselbe Böe: Die Front läuft mit 6 m/s, alle 13 s kommt die nächste.
const RAUCH_WIND=[1/Math.hypot(1,.24),-.24/Math.hypot(1,.24)];
function rauchStufe(a,b,x){x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)}
function rauchUmlauf(x,n){return (x%n+n)%n}
// Eigene Phase je Haus zwischen 0 und 1, damit die Häuser weder im Gleichtakt ausstoßen noch gleich wirbeln.
function rauchPhase(id){return rauchUmlauf(id*.6180339887,1)}
// quelle {x,y,z,id} ist die Mündung, Zeiten in Sekunden. Schreibt x, y, z, radius und alpha nach `ziel`.
function rauchProbe(quelle,alter,zeit,ziel){
 const {x,y,z,id}=quelle;
 if(!Number.isFinite(x+y+z+id+alter+zeit)||alter<0||alter>RAUCH_DAUER){
  ziel.x=Number.isFinite(x)?x:0;ziel.y=Number.isFinite(y)?y:0;ziel.z=Number.isFinite(z)?z:0;ziel.radius=ziel.alpha=0;return ziel
 }
 const [wx,wz]=RAUCH_WIND,a=alter;
 // Weiter oben ist der Rauch älter und zeigt den Wind von vorhin.
 const p=rauchUmlauf(zeit-.55*a-(x*wx+z*wz)/6,13);
 const boe=p<=3?1.25*Math.sin(Math.PI*p/3)**2*rauchStufe(0,4,a):0;
 // Kleine Wirbel quer zum Wind. Sie hängen an der Geburtszeit, ein Partikel behält also seine Seite.
 const geburt=zeit-a,haus=rauchPhase(id)*2*Math.PI;
 const wirbel=.035*a*(.62*Math.sin(geburt*1.31+haus)+.38*Math.sin(geburt*2.87+haus*3));
 ziel.x=x+.079*a*a+boe*wx-wirbel*wz;
 ziel.y=y+.94*a-.023*a*a;
 ziel.z=z-.15*a+boe*wz+wirbel*wx;
 ziel.radius=.16+.19*a;
 ziel.alpha=.17*rauchStufe(0,.2,a)*(1-rauchStufe(1.3,RAUCH_DAUER,a));
 return ziel
}

// Ab hier Darstellung: ein InstancedMesh für alle Quellen. atmosphere() baut es, paint() richtet es vor jedem Bild aus.
let rauch=null;
// Nahtloses Rauschfeld in zwei Körnungen (rot grob, grün fein). Es würfelt mit eigener Folge, die gemeinsame bleibt unberührt.
function rauchKarte(){
 let s=90533;const wurf=()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
 const feld=(gitter,oktaven)=>{
  const summe=new Float32Array(128*128);
  for(let o=0,n=gitter,kraft=.5;o<oktaven;o++,n*=2,kraft*=.5){
   const knoten=Float32Array.from({length:n*n},wurf);
   for(let j=0;j<128;j++)for(let i=0;i<128;i++){
    const u=i*n/128,v=j*n/128,k=Math.floor(u),l=Math.floor(v),f=rauchStufe(0,1,u-k),g=rauchStufe(0,1,v-l);
    const wert=(q,r)=>knoten[r%n*n+q%n];
    summe[j*128+i]+=kraft*((wert(k,l)*(1-f)+wert(k+1,l)*f)*(1-g)+(wert(k,l+1)*(1-f)+wert(k+1,l+1)*f)*g)
   }
  }
  return summe
 };
 const grob=feld(4,4),fein=feld(8,3);
 const karte=canvas(128,128,g=>{
  const bild=g.createImageData(128,128);
  for(let i=0;i<grob.length;i++)bild.data.set([grob[i]*255,fein[i]*255,0,255],i*4);
  g.putImageData(bild,0,0)
 });
 karte.wrapS=karte.wrapT=T.RepeatWrapping;return karte
}
function rauchStoff(){
 let karte=null;
 // Ohne Karte bleibt die weiche Radialmaske allein.
 try{karte=rauchKarte()}catch{}
 const stoff=new T.MeshBasicMaterial({color:STIMMUNGEN[stimmungName].rauchFarbe,transparent:true,depthWrite:false});
 if(karte)stoff.defines={RAUCHKARTE:''};
 stoff.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{rauchKarte:{value:karte},sonneRichtung});
  s.vertexShader='attribute vec4 rauchWert;uniform vec3 sonneRichtung;varying vec2 fleck,zurSonne;varying vec3 rauchTeil;varying float ueberRohr;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  fleck=position.xy*2.;rauchTeil=rauchWert.xyz;
  zurSonne=vec2(dot(sonneRichtung,normalize(instanceMatrix[0].xyz)),dot(sonneRichtung,normalize(instanceMatrix[1].xyz)));
  ueberRohr=(instanceMatrix*vec4(position,1.)).y-rauchWert.w;`);
  // rauchTeil: Deckkraft, Versatz im Rauschfeld, Alter. Die Maske ist am Rand des Kreises null, das Viereck zeichnet sich nie ab.
  s.fragmentShader='uniform sampler2D rauchKarte;varying vec2 fleck,zurSonne;varying vec3 rauchTeil;varying float ueberRohr;\n'+s.fragmentShader.replace('#include <map_fragment>',`
  float maske=1.-smoothstep(.3,1.,length(fleck));
  #ifdef RAUCHKARTE
   vec2 ort=fleck*.17+vec2(rauchTeil.y,rauchTeil.y*7.3);
   float schwaden=texture2D(rauchKarte,ort-vec2(0.,rauchTeil.z*.021)).r*.62+texture2D(rauchKarte,ort*1.9+vec2(rauchTeil.z*.017,-rauchTeil.z*.043)).g*.38;
   maske*=mix(.4,1.,smoothstep(.32,.52,schwaden));
  #endif
  // Der Kern ist dunkler und rückt von der Sonne weg, dadurch wird der helle Rand auf ihrer Seite breiter.
  // Unten reicht er von Partikel zu Partikel durch, sonst zerfiele der Faden in Perlen.
  float kern=1.-smoothstep(.1,1.,length((fleck+.08*zurSonne)*vec2(1.,mix(.15,.8,smoothstep(1.,5.,rauchTeil.z)))));
  diffuseColor.rgb*=mix(1.08,.5,kern);
  diffuseColor.a*=1.5*maske*rauchTeil.x*smoothstep(-.02,.1,ueberRohr);`)
 };
 stoff.customProgramCacheKey=()=>'rauch';
 return stoff
}
// quellen: [{id,x,y,z}] mit der Mündung in Weltkoordinaten.
function baueRauch(quellen){
 rauch={quellen,netz:null,anzahl:0};
 if(!quellen.length)return;
 const n=quellen.length*RAUCH_JE_QUELLE,form=new T.PlaneGeometry();
 const wert=new T.InstancedBufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage);
 form.setAttribute('rauchWert',wert);
 const stoff=rauchStoff(),netz=new T.InstancedMesh(form,stoff,n);
 rauchStoffe.push(stoff);
 netz.instanceMatrix.setUsage(T.DynamicDrawUsage);netz.count=0;netz.visible=false;netz.boundingSphere=new T.Sphere();
 scene.add(netz);
 Object.assign(rauch,{netz,wert,teile:Array.from({length:n},()=>({x:0,y:0,z:0,radius:0,alpha:0})),reihe:[],
  huelle:new T.Box3(),lage:new T.Matrix4(),weiter:V(0,0,0),blick:V(0,0,0),hoch:V(0,0,0),quer:V(0,0,0)})
}
// Läuft in paint() nach cull(): Dann steht die Kamera dieses Bildes fest. In `animated` wäre es noch die des vorigen.
function richteRauch(){
 if(!rauch?.netz)return;
 const {quellen,netz,wert,teile,reihe,huelle,lage,weiter,blick,hoch,quer}=rauch,zeit=still.matches?0:sceneTime;
 reihe.length=0;huelle.makeEmpty();
 // Handys rechnen nur die sechs nächsten Fahnen. Bei Qualität „niedrig“ bleibt der Himmel frei.
 if($('quality').value!=='low'){
  const grenze=small&&quellen.length>6?quellen.map(q=>cam.position.distanceTo(q)).sort((a,b)=>a-b)[6]:1e9;
  quellen.forEach((q,i)=>{
   const weg=cam.position.distanceTo(q),sicht=(1-rauchStufe(70,95,weg))*(1-rauchStufe(grenze-6,grenze,weg));
   if(!sicht)return;
   const uhr=zeit+rauchPhase(q.id)*RAUCH_DAUER;
   for(let k=0;k<RAUCH_JE_QUELLE;k++){
    const o=teile[i*RAUCH_JE_QUELLE+k],lauf=uhr+k*RAUCH_TAKT;
    o.quelle=q;o.alter=rauchUmlauf(lauf,RAUCH_DAUER);rauchProbe(q,o.alter,zeit,o);o.alpha*=sicht;
    // Jeder neue Ausstoß bekommt einen anderen Ausschnitt des Rauschfelds. Gewechselt wird bei Deckkraft null.
    o.wirbel=rauchPhase(q.id%9973+Math.floor(lauf/RAUCH_DAUER)*RAUCH_JE_QUELLE-k);
    o.abstand=cam.position.distanceTo(o);reihe.push(o)
   }
  });
  reihe.sort((a,b)=>b.abstand-a.abstand)
 }
 rauch.anzahl=netz.count=reihe.length;netz.visible=reihe.length>0;
 if(!reihe.length)return;
 reihe.forEach((o,i)=>{
  // Jedes Viereck schaut zur Kamera, seine Hochachse folgt der Fahne zum nächstälteren Stück hin. So dreht der Rauch nicht mit dem Kopf.
  blick.copy(cam.position).sub(o).normalize();
  rauchProbe(o.quelle,Math.min(o.alter+RAUCH_TAKT,RAUCH_DAUER),zeit,weiter);
  hoch.subVectors(weiter,o).normalize();if(!hoch.lengthSq())hoch.copy(up);
  hoch.addScaledVector(blick,-hoch.dot(blick));
  const steil=hoch.length();
  if(steil<.02)hoch.set(0,0,-1).addScaledVector(blick,blick.z);
  hoch.normalize();quer.crossVectors(hoch,blick);
  // Am Rohr schmal und hochkant. Von unten gesehen verkürzt sich die Streckung.
  const jung=1-rauchStufe(0,3.5,o.alter);
  quer.multiplyScalar(2*o.radius*(1-.45*jung));hoch.multiplyScalar(2*o.radius*(1+1.7*jung*steil));
  netz.setMatrixAt(i,lage.makeBasis(quer,hoch,blick).setPosition(o.x,o.y,o.z));
  wert.setXYZW(i,o.alpha,o.wirbel,o.alter,o.quelle.y);
  huelle.expandByPoint(o)
 });
 huelle.expandByScalar(2.5).getBoundingSphere(netz.boundingSphere);
 netz.instanceMatrix.needsUpdate=wert.needsUpdate=true
}
export {baueRauch,rauch,rauchProbe,richteRauch};
