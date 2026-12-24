'use strict';
// Kollision als reine Funktionen ohne DOM und three.js (auch im Unit-Test geladen): Weltgrenzen, Häuser, gedrehte Rechtecke, Schritt der Spielfigur. Wichtige Namen: GRENZEN, inDerWelt, baueHausTest, trifftRechteck, trifft, verdeckt, schritt.
// Kollision als reine Rechnung über Daten, ohne DOM und three.js. tests/unit/kollision.test.js lädt dieselbe Datei in Node.
// Begehbar ist die Welt zwischen diesen Grenzen: West, Ost, Nord, Süd.
const GRENZEN=[-224,228,-184,347];
function inDerWelt(x,z){return x>GRENZEN[0]&&x<GRENZEN[1]&&z>GRENZEN[2]&&z<GRENZEN[3]}
// `gebaeude` sind Einträge [id,,,p] aus dem Kataster, `p` ist der Umriss als Liste von Punkten [x,z]. `auslassen` nennt Kennungen ohne Kollision.
// Die Antwort prüft einen Kreis um x, z gegen Fläche und Rand der Umrisse. `ignore` übergeht einen Umriss.
function baueHausTest(gebaeude,auslassen){
 const grundrisse=new Map();
 function raster(x,z){return Math.floor(x/16)*1024+Math.floor(z/16)}
 for(const [id,,,p] of gebaeude){
  if(auslassen.has(id))continue;
  const xs=p.map(a=>a[0]),zs=p.map(a=>a[1]),haus={p,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  for(let x=Math.min(...xs)-4;x<=Math.max(...xs)+20;x+=16)
   for(let z=Math.min(...zs)-4;z<=Math.max(...zs)+20;z+=16){
    let key=raster(x,z);if(!grundrisse.has(key))grundrisse.set(key,[]);
    grundrisse.get(key).push(haus)
   }
 }
 return (x,z,r=.3,ignore=null)=>{
  let list=grundrisse.get(raster(x,z));if(!list)return false;
  for(const {p,x0,x1,z0,z1} of list){
   if(p===ignore||x<x0-r||x>x1+r||z<z0-r||z>z1+r)continue;
   let inside=false;
   for(let i=0,j=p.length-1;i<p.length;j=i++){
    let a=p[j][0],b=p[j][1],u=p[i][0],v=p[i][1],dx=u-a,dz=v-b;
    if((b>z)!=(v>z)&&x<a+(z-b)*dx/dz)inside=!inside;
    const f=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    if((x-a-dx*f)**2+(z-b-dz*f)**2<r*r)return true
   }
   if(inside)return true
  }
  return false
 }
}
// `o` ist ein gedrehtes Rechteck aus block(): Mitte x, z, halbe Breite r, halbe Tiefe t, Sinus und Kosinus der Drehung.
function trifftRechteck(o,x,z,rad){
 let dx=x-o.x,dz=z-o.z;
 if(Math.abs(dx)>o.r+o.t+rad||Math.abs(dz)>o.r+o.t+rad)return false;
 return Math.abs(dx*o.c-dz*o.s)<o.r+rad&&Math.abs(dx*o.s+dz*o.c)<o.t+rad
}
function trifft(x,z,rad,hausTest,hindernisse){
 if(hausTest(x,z,rad))return true;
 for(let o of hindernisse)if(trifftRechteck(o,x,z,rad))return true;
 return false
}
// Hindernisse in Feldern von 8 m: Bei über zehntausend Stück fragt jede Probe nur ihre Nachbarn. Die Liste darf wachsen und schrumpfen, Einträge bleiben an ihrem Ort.
// Antwortet mit einer Funktion (x, z, rad), die alle nennt, die einen Kreis dort berühren können.
function hindernisRaster(liste){
 let felder=new Map(),stand=0,letzt;
 return (x,z,rad)=>{
  if(liste.length!==stand||liste[stand-1]!==letzt){
   // Kamen nur neue dazu, bleibt das Alte stehen.
   if(liste.length<stand||stand&&liste[stand-1]!==letzt){felder=new Map();stand=0}
   for(;stand<liste.length;stand++){
    const o=liste[stand],w=Math.hypot(o.r,o.t)+1;
    for(let i=Math.floor((o.x-w)/8);i<=(o.x+w)/8;i++)for(let j=Math.floor((o.z-w)/8);j<=(o.z+w)/8;j++){const k=i*4096+j;if(!felder.has(k))felder.set(k,[]);felder.get(k).push(o)}
   }
   letzt=liste[stand-1]
  }
  return rad>1?liste:felder.get(Math.floor(x/8)*4096+Math.floor(z/8))||[]
 }
}
// Steht zwischen zwei Punkten {x,z} eine Wand? `belegt(x,z)` fragt eine Stelle ab, geprüft wird alle 0,25 m. Die Endpunkte zählen nicht.
function verdeckt(a,b,belegt){
 const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25);
 for(let i=1;i < n;i++)if(belegt(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return true;
 return false
}
// Ein Schritt um dx, dz. `open` fragt nach festen Hindernissen, `free` zusätzlich nach Personen. Antwortet mit der neuen Stelle [x,z].
function schritt(x,z,dx,dz,open,free){
 if(!dx&&!dz)return [x,z];
 let tx=x+dx,tz=z+dz;
 if(!open(tx,tz)){
  // Gesucht ist der Weg an der Wand entlang, der am weitesten in die gewünschte Richtung führt: eine der beiden Weltachsen
  // oder die kleinste Drehung, die frei ist. Die Achsen allein reichen nur an Wänden, die genau nach ihnen stehen.
  const quadrat=dx*dx+dz*dz;let gewinn=0,frei=null;
  if(open(tx,z)){gewinn=dx*dx/quadrat;frei=[tx,z]}
  if(dz*dz/quadrat>gewinn&&open(x,tz)){gewinn=dz*dz/quadrat;frei=[x,tz]}
  for(let w=.1;w<1.15;w+=.1){
   const c=Math.cos(w),q=Math.sin(w);
   // Eine Achse führt genau an ihrer Wand entlang, eine Drehung nur ungefähr. Bei ähnlichem Gewinn gilt deshalb die Achse.
   if(c*c<=gewinn*2.5)break;
   const seite=[1,-1].map(a=>[x+c*(dx*c-dz*q*a),z+c*(dx*q*a+dz*c)]).find(([u,v])=>open(u,v));
   if(seite){frei=seite;break}
  }
  if(!frei)return [x,z];
  [tx,tz]=frei
 }
 if(free(tx,tz))return [tx,tz];
 // Prefer a tangential step. At a wall, in a crowd, or if already overlapping, allow escape.
 for(let sign of [1,-1]){
  let u=x+.79*(tx-x)-.57*sign*(tz-z),v=z+.79*(tz-z)+.57*sign*(tx-x);
  if(free(u,v))return [u,v]
 }
 return [tx,tz]
}
// Ist die Stelle ringsum zugebaut? `frei(x,z)` fragt eine Stelle ab. Wer von dort 6000 Felder zu 20 cm erreicht, kommt heraus.
function eingeschlossen(x,z,frei){
 const gesehen=new Set(['0,0']),offen=[[0,0]];
 while(offen.length){
  if(gesehen.size>6000)return false;
  const [i,j]=offen.pop();
  for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=(i+p)+','+(j+q);if(!gesehen.has(k)&&frei(x+(i+p)*.2,z+(j+q)*.2)){gesehen.add(k);offen.push([i+p,j+q])}}
 }
 return true
}
export {GRENZEN,baueHausTest,eingeschlossen,hindernisRaster,inDerWelt,schritt,trifft,trifftRechteck,verdeckt};
