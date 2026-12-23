'use strict';
// Ziegeldächer mit echten Reihen: jede Reihe liegt als schräge Stufe auf der nächsten, der First hängt durch. Wichtige Namen: ziegelflaeche, ziegelnetz, dachStoff, firstziegel.
// Die Reihen sind 16 cm hoch wie in werkstatt/texturen/dachziegel.py, eine Kachel misst 2,56 m.
// Handys und schwache Rechner (small) bekommen dieselben Flächen ohne Stufen.
import {C,T,cyl,draw,frame,pi,scene,small} from './welt.js';
import {FASSADE} from './fassade.js';
const REIHE=.16,KACHEL=2.56,STUFE=.021;
// Schneidet ein konvexes Vieleck an einer Geraden: übrig bleibt der Teil mit vorz*(p[k]-grenze)>=0. Ein Punkt ist [x,y,z,längs,abwärts].
function dachSchnitt(poly,k,grenze,vorz){
 const aus=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],s=vorz*(a[k]-grenze),t=vorz*(b[k]-grenze);
  if(s>=0)aus.push(a);
  if(s>0&&t<0||s<0&&t>0){const f=s/(s-t);aus.push(a.map((v,j)=>v+f*(b[j]-v)))}
 }
 return aus
}
// Zerlegt eine Dachfläche in Reihen und gibt Dreiecke an gib(a,b,c), Ecken als [x,y,z,u,v].
// n: Normale der Fläche, nach oben. senke(längs,abwärts): wie weit das Dach dort durchhängt, in Metern. stufen=false: nur die ebene Fläche.
function ziegelflaeche(poly,n,gib,senke=()=>0,stufen=true){
 const ecke=(p,hub)=>{const y=hub-senke(p[3],p[4]);return [p[0]+n[0]*hub,p[1]+n[1]*hub+(y-hub),p[2]+n[2]*hub,p[3]/KACHEL,-p[4]/KACHEL]};
 // Der Umlaufsinn folgt der Normale, damit computeVertexNormals nach außen zeigt.
 const [A,B,D]=poly,u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],w=[D[0]-A[0],D[1]-A[1],D[2]-A[2]];
 if((u[1]*w[2]-u[2]*w[1])*n[0]+(u[2]*w[0]-u[0]*w[2])*n[1]+(u[0]*w[1]-u[1]*w[0])*n[2]<0)poly=[...poly].reverse();
 const faecher=(q,hub)=>{for(let j=2;j<q.length;j++)gib(ecke(q[0],hub(q[0])),ecke(q[j-1],hub(q[j-1])),ecke(q[j],hub(q[j])))};
 if(!stufen)return faecher(poly,()=>0);
 const spanne=k=>[Math.min(...poly.map(p=>p[k])),Math.max(...poly.map(p=>p[k]))],[a0,a1]=spanne(3),[s0,s1]=spanne(4);
 const felder=Math.max(1,Math.round((a1-a0)/1.7));
 for(let i=0;i<felder;i++){
  let bahn=dachSchnitt(poly,3,a0+(a1-a0)*i/felder,1);bahn=dachSchnitt(bahn,3,a0+(a1-a0)*(i+1)/felder,-1);
  if(bahn.length<3)continue;
  for(let r=Math.floor(s0/REIHE+1e-6);r*REIHE<s1-1e-6;r++){
   const oben=r*REIHE,unten=oben+REIHE,q=dachSchnitt(dachSchnitt(bahn,4,oben,1),4,unten,-1);
   if(q.length<3)continue;
   const hub=p=>STUFE*(p[4]-oben)/REIHE;
   faecher(q,hub);
   // Stirn der Reihe: die Kante, unter der die nächste hervorkommt.
   const tief=Math.min(unten,s1);
   for(let j=0;j<q.length;j++){
    const a=q[j],b=q[(j+1)%q.length];
    if(Math.abs(a[4]-tief)>1e-5||Math.abs(b[4]-tief)>1e-5||Math.abs(a[3]-b[3])<1e-5)continue;
    const a1=ecke(a,hub(a)),b1=ecke(b,hub(b)),a2=ecke(a,-.004),b2=ecke(b,-.004);
    gib(a1,a2,b1);gib(b1,a2,b2)
   }
  }
 }
}
// Die Stirnen der Reihen tragen die Normale ihrer Reihe. Mit eigener Normale bleiben sie auf fernen Dächern als schwebendes Streifenmuster stehen.
// Aus der Nähe dunkelt der Shader sie ab. Stirnen erkennt man an gleicher v-Koordinate, ihre Reihe kommt im Netz direkt davor.
function stirnNormalen(uv,normalen){
 let reihe=-1;
 for(let i=0;i*9<normalen.length;i++){
  const v=k=>uv[i*6+k*2+1];
  if(Math.abs(v(0)-v(1))>1e-6||Math.abs(v(0)-v(2))>1e-6){reihe=i;continue}
  if(reihe>=0)for(let k=0;k<9;k++)normalen[i*9+k]=normalen[reihe*9+k%3]
 }
}
const dachStoffe=new Map();
// Ziegel mit eigenen UV und Eckenfarben statt der Instanz-Rechnung aus scan(). Moos wächst in Flecken und zieht in die Fugen.
function dachStoff(mat){
 if(dachStoffe.has(mat))return dachStoffe.get(mat);
 const m=mat.clone();m.vertexColors=true;m.side=T.DoubleSide;
 m.customProgramCacheKey=()=>'dach';
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 dachOrt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n dachOrt=position;');
  s.fragmentShader='varying vec3 dachOrt;\n'+FASSADE+s.fragmentShader.replace('#include <map_fragment>',`
   // Sobald eine Reihe nur noch gut drei Bildpunkte hoch ist, verschwimmen Karte und Relief zur Fläche, sonst schwebt ein Streifenmuster über fernen Dächern.
   vec2 dachWeite=fwidth(vMapUv)*${(KACHEL/REIHE).toFixed(1)};
   float dachFern=smoothstep(.10,.30,max(dachWeite.x,dachWeite.y));
   diffuseColor*=texture2D(map,vMapUv,dachFern*3.);`)
  .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,dachFern));')
  // Raue Ziegel verschatten einander. Ohne Abzug legt der flach gespiegelte Himmel einen violetten Schleier über das Dach,
  // und im Gegenlicht bleicht die flach gespiegelte Sonne die roten Ziegel strohfarben aus.
  .replace('#include <aomap_fragment>','#include <aomap_fragment>\n reflectedLight.indirectSpecular*=.3;reflectedLight.directSpecular*=.1;')
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float dachTiefe=texture2D(roughnessMap,vMapUv,dachFern*3.).r;
   diffuseColor.rgb*=mix(mix(.32,1.,dachTiefe),.70,dachFern);
   vec2 dachLauf=vec2(dFdx(vMapUv.y),dFdy(vMapUv.y));
   diffuseColor.rgb*=1.-.62*(1.-dachFern)*step(dot(dachLauf,dachLauf),1e-12);
   #ifndef SPARSAM
   vec2 dachP=vec2(dachOrt.x+dachOrt.z*.7,dachOrt.z-dachOrt.x*.4+dachOrt.y);
   float dachWolke=fn(dachP*.42)*.65+fn(dachP*1.9+7.)*.35;
   diffuseColor.rgb*=mix(.74,1.16,fn(dachP*.23+31.)*.6+fn(dachP*.9+3.)*.4);
   float dachMoos=smoothstep(.50,.74,dachWolke+(1.-dachTiefe)*.22)*(.55+.45*fn(dachP*23.));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.080,.088,.030)*(.7+.6*fn(dachP*41.)),dachMoos*.45);
   #endif`)
 };
 dachStoffe.set(mat,m);return m
}
// Sammelt Dreiecke einer Dachfläche der Einzelbauten und stellt sie als ein Netz in die Szene. Die Punkte liegen im laufenden Rahmen (frame).
function ziegelnetz(mat,farbe,flaechen,senke){
 const pos=[],uv=[],rgb=[],c=C(farbe),p=new T.Vector3();
 for(const {poly,n} of flaechen)ziegelflaeche(poly,n,(...ecken)=>{for(const e of ecken){
  p.set(e[0],e[1],e[2]).applyMatrix4(frame);pos.push(p.x,p.y,p.z);uv.push(e[3],e[4]);rgb.push(c.r,c.g,c.b)
 }},senke,!small);
 const g=new T.BufferGeometry();
 for(const [k,d,l] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])g.setAttribute(k,new T.Float32BufferAttribute(d,l));
 g.computeVertexNormals();stirnNormalen(uv,g.attributes.normal.array);
 const netz=new T.Mesh(g,dachStoff(mat));netz.castShadow=netz.receiveShadow=true;scene.add(netz);return netz
}
// Hohlziegel längs der z-Achse des laufenden Rahmens, je 36 cm, jeder etwas anders gelegt. hoch(z): Firsthöhe an der Stelle, null lässt sie frei.
const firste={gelegt:0,frei:0};
function firstziegel(mat,farbe,laenge,hoch){
 const n=Math.max(1,Math.round(laenge/.36));
 for(let i=0;i<n;i++){
  const z=laenge*((i+.5)/n-.5),y=hoch(z);
  if(y===null){firste.frei++;continue}
  firste.gelegt++;
  const w=Math.sin(i*12.9898+laenge*7.1)*43758.5453,h=w-Math.floor(w);
  draw(cyl,mat,C(farbe).multiplyScalar(.82+.34*h),(h-.5)*.016,y+.006*(i%2),z,.118+.008*(i%2),.39,.105,pi/2+.028,0,0)
 }
}
export {dachStoff,firste,firstziegel,stirnNormalen,ziegelflaeche,ziegelnetz};
