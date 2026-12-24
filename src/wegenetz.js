'use strict';
// Wegenetz des Dorfs für die Bewohner als reine Rechnung ohne DOM und three.js (auch im Unit-Test geladen): Knoten auf den Wegen, kürzester Weg. Wichtige Namen: baueWegenetz, naechsterKnoten, sucheWeg.
import {inDerWelt} from './kollision.js';
// Jeder Weg bekommt alle 4 m eine Reihe aus drei Knoten: links, Mitte, rechts. So führt der Weg an einem Brunnen oder Wagen vorbei.
const SCHRITT=4,SPUR=.27;
const punktSchluessel=(x,z)=>Math.round(x*50)+','+Math.round(z*50);
// `begehbar(x,z)` antwortet für einen Punkt. Alle .4 m wird gefragt, dünnere Hindernisse stehen nicht auf Wegen.
function streckeOffen(a,b,begehbar){
 const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.4));
 for(let i=0;i<=n;i++)if(!begehbar(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
 return true
}
function baueWegenetz(wege,begehbar){
 const knoten=[],nach=new Map();
 function setze(x,z){
  const k=punktSchluessel(x,z);
  if(!nach.has(k)){const drin=inDerWelt(x,z)&&begehbar(x,z);nach.set(k,drin?knoten.length:-1);if(drin)knoten.push({x,z,nachbarn:[]})}
  return nach.get(k)
 }
 // `falsch`: Aufschlag, wenn der Schritt auf der linken Spur läuft. So gehen Leute rechts und laufen nicht ineinander.
 function verbinde(a,b,hin,zurueck){
  if(a<0||b<0||a===b)return;
  const p=knoten[a],q=knoten[b];if(!streckeOffen(p,q,begehbar))return;
  const d=Math.hypot(p.x-q.x,p.z-q.z);
  p.nachbarn.push([b,d*hin]);q.nachbarn.push([a,d*zurueck])
 }
 for(const [,breite,punkte] of wege){
  let vorher=null;
  for(let i=1;i<punkte.length;i++){
   const [x,z]=punkte[i-1],[u,v]=punkte[i],l=Math.hypot(u-x,v-z);if(!l)continue;
   const n=Math.ceil(l/SCHRITT),q=breite*SPUR;
   for(let k=i>1?1:0;k<=n;k++){
    const a=x+(u-x)*k/n,b=z+(v-z)*k/n;
    // Rechts von der Richtung (dx, dz) liegt (-dz, dx): x zeigt nach Osten, z nach Süden.
    const reihe=[-1,0,1].map(s=>setze(a-s*q*(v-z)/l,b+s*q*(u-x)/l));
    verbinde(reihe[0],reihe[1],1,1);verbinde(reihe[1],reihe[2],1,1);
    if(vorher)for(let s=0;s<3;s++)for(let w=0;w<3;w++)if(Math.abs(s-w)<2){
     const spur=(s+w)/2-1;verbinde(vorher[s],reihe[w],1.15-.15*spur,1.15+.15*spur)
    }
    vorher=reihe
   }
  }
 }
 // Nur der größte zusammenhängende Teil zählt, sonst stünde jemand auf einem Wegstück ohne Anschluss.
 const teil=new Int32Array(knoten.length).fill(-1);let groesster=-1,meiste=0;
 for(let i=0,nr=0;i<knoten.length;i++)if(teil[i]<0){
  const offen=[i];teil[i]=nr;let zahl=0;
  while(offen.length){const k=offen.pop();zahl++;for(const [n] of knoten[k].nachbarn)if(teil[n]<0){teil[n]=nr;offen.push(n)}}
  if(zahl>meiste){meiste=zahl;groesster=nr}
  nr++
 }
 return {knoten,begehbar,imNetz:i=>teil[i]===groesster,groesse:meiste}
}
// Nächster Knoten, den man von (x, z) geradeaus erreicht, oder -1.
function naechsterKnoten(netz,x,z,weit=16){
 const nah=[];
 netz.knoten.forEach((k,i)=>{const d=Math.hypot(k.x-x,k.z-z);if(d<weit&&netz.imNetz(i))nah.push([d,i])});
 nah.sort((a,b)=>a[0]-b[0]);
 for(const [,i] of nah)if(streckeOffen({x,z},netz.knoten[i],netz.begehbar))return i;
 return -1
}
// Wer von keiner Stelle geradeaus zu einem Knoten kommt, tastet sich um die Hindernisse herum: Punkte bis zum ersten Knoten in Reichweite, null, wenn man ringsum eingesperrt ist.
function tasteZumNetz(netz,x,z,begehbar,weit=14,feld=.4){
 const woher=new Map([['0,0',null]]),offen=[[0,0]];
 for(let n=0;n<offen.length;n++){
  const [i,j]=offen[n],p={x:x+i*feld,z:z+j*feld};
  if(n%4===0&&naechsterKnoten(netz,p.x,p.z,6)>=0){
   const weg=[];for(let k=i+','+j;k;k=woher.get(k)){const [a,b]=k.split(',');weg.unshift({x:x+a*feld,z:z+b*feld})}
   return weg.slice(1)
  }
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const u=i+a,v=j+b,k=u+','+v;
   if(woher.has(k)||Math.hypot(u,v)*feld>weit||!begehbar(x+u*feld,z+v*feld))continue;
   woher.set(k,i+','+j);offen.push([u,v])
  }
 }
 return null
}
// Kürzester Weg als Liste von Punkten samt beiden Enden, null ohne Verbindung. Dijkstra mit Halde und Luftlinie als Schätzung.
function sucheWeg(netz,von,nach){
 const a=naechsterKnoten(netz,von.x,von.z),b=naechsterKnoten(netz,nach.x,nach.z),{knoten}=netz;
 if(a<0||b<0)return null;
 const kosten=new Float64Array(knoten.length).fill(Infinity),woher=new Int32Array(knoten.length).fill(-1),halde=[];
 const rest=i=>Math.hypot(knoten[i].x-knoten[b].x,knoten[i].z-knoten[b].z);
 function rein(i,s){let k=halde.push([s,i])-1;while(k){const o=k-1>>1;if(halde[o][0]<=halde[k][0])break;[halde[o],halde[k]]=[halde[k],halde[o]];k=o}}
 function raus(){
  const kopf=halde[0],letzte=halde.pop();if(halde.length){halde[0]=letzte;let k=0;for(;;){let c=2*k+1;if(c>=halde.length)break;if(c+1<halde.length&&halde[c+1][0]<halde[c][0])c++;if(halde[k][0]<=halde[c][0])break;[halde[c],halde[k]]=[halde[k],halde[c]];k=c}}
  return kopf
 }
 kosten[a]=0;rein(a,rest(a));
 while(halde.length){
  const [s,i]=raus();if(i===b)break;
  if(s>kosten[i]+rest(i)+1e-9)continue;
  for(const [n,d] of knoten[i].nachbarn)if(kosten[i]+d<kosten[n]-1e-9){kosten[n]=kosten[i]+d;woher[n]=i;rein(n,kosten[n]+rest(n))}
 }
 if(kosten[b]===Infinity)return null;
 const weg=[{x:nach.x,z:nach.z}];
 for(let i=b;i>=0;i=woher[i])weg.unshift({x:knoten[i].x,z:knoten[i].z});
 weg.unshift({x:von.x,z:von.z});
 return weg
}
export {baueWegenetz,naechsterKnoten,sucheWeg,tasteZumNetz};
