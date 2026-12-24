'use strict';
// Tuch über dem Brotstand: ein bewegtes Netz mit Böe, Nähten und Durchlicht. Die Form ist eine reine Funktion (auch im Unit-Test geladen). Wichtige Namen: spanneMarkttuch, tuchPunkt, tuchRaster.
// Die Bespannung des Brotstands: ein zusammenhängendes Tuch aus elf Leinenbahnen, das über zwei Stangen liegt und vorn überhängt.
// Beim Einlesen entsteht nichts. tuchPunkt() und tuchRaster() kommen ohne DOM und three.js aus, tests/unit/markttuch.test.js lädt dieselbe Datei.
// Alle Maße in Metern des Standes: x quer, y über dem Boden, z nach vorn. Das Holz dazu steht in stall() in welt.js.
// Umschlag im Schnitt: über die vordere Stange, vor die Laternen (bis z=1,293), dann hängend bis zum Saum.
import {linen,wool} from './leben.js';
import {T,V,animated,cam,scene,small,sonneRichtung,sun,tau} from './welt.js';
import {still} from './regie.js';
const TUCH_UMSCHLAG_Z=[1.17,1.232,1.325,1.35,1.353,1.352,1.35],TUCH_UMSCHLAG_Y=[2.442,2.441,2.385,2.30,2.215,2.13,2.045];
// Länge entlang des Tuchs: Dach, dann der Umschlag Stück für Stück. Danach richten sich Gewebe, Nähte und Flicken.
const TUCH_DACH=Math.hypot(2.34,.66);
function tuchLaenge(v){
 let s=Math.min(v,1)*TUCH_DACH;
 for(let i=0;i<6&&v>1+i/6;i++)s+=Math.min(1,(v-1)*6-i)*Math.hypot(TUCH_UMSCHLAG_Z[i+1]-TUCH_UMSCHLAG_Z[i],TUCH_UMSCHLAG_Y[i+1]-TUCH_UMSCHLAG_Y[i]);
 return s
}
const tuchWeich=(a,b,x)=>{x=x<=a?0:x>=b?1:(x-a)/(b-a);return x*x*(3-2*x)};
// Lage eines Punktes im Tuch. u läuft von 0 bis 1 über die Breite, v von 0 bis 1 über das Dach und von 1 bis 2 über den Umschlag.
// ruhig: false oder 0 ist die volle Böe, true oder 1 die ruhende Form, dazwischen der Übergang in der Entfernung.
function tuchPunkt(u,v,zeit,ruhig,ziel){
 const x=(u-.5)*3.74,q=Math.abs(Math.abs(x)-1.66);
 let boee=0,rueck=0;
 const kraft=Number.isFinite(zeit)?1-Math.min(1,Math.max(0,Number(ruhig)||0)):0;
 if(kraft>0){
  let s=(zeit-.48*u)%7;if(s<0)s+=7;
  if(s<1.3)boee=kraft*Math.sin(Math.PI*s/1.3)**2;
  // Der Saum schwingt gedämpft nach. 1,6171 bringt den ersten Ausschlag nach innen auf eins.
  else{const n=s-1.3;rueck=-kraft*1.6171*Math.sin(n*5.712)*Math.exp(-1.9*n)*tuchWeich(0,.25,n)}
 }
 // Die vorderen Pfosten ragen 13 mm über die Auflagerlinie, dort liegt das Tuch auf dem Pfostenkopf.
 const kopf=.018*(1-tuchWeich(.13,.24,q));
 let y,z;
 if(v<=1){
  const strebe=1-tuchWeich(.12,.42,q),bogen=4*v*(1-v),k=(2*v-1)**2;
  z=(2*v-1)*1.17;
  y=2.772-.33*(2*v-1)
   -(1-strebe)*.07*bogen*(.94+.06*Math.sin(x*2.7+.6))
   // Über den seitlichen Streben liegt das Tuch auf dem Holz, 8 mm über dessen Mitte.
   -strebe*.025*(1-k*k*k)
   // Hinten läuft es erst waagerecht über die Stange, bevor es abfällt.
   +.0185*tuchWeich(0,.024,v)*(1-tuchWeich(.024,.11,v))
   +kopf*tuchWeich(.93,.975,v)
   +.018*boee*bogen*(1-strebe)
 }else{
  const w=Math.min(1,v-1),i=Math.min(5,Math.floor(w*6)),l=w*6-i,Y=TUCH_UMSCHLAG_Y,Z=TUCH_UMSCHLAG_Z;
  const p=x/.34+5.5,f=2*(p-Math.floor(p))-1,frei=w*w*tuchWeich(0,.1,q);
  // Jede Bahn endet in einem flachen Bogen und wölbt sich zwischen den Nähten leicht nach vorn.
  z=Z[i]+(Z[i+1]-Z[i])*l+w*(.011*(1-f*f)+.006*Math.sin(x*2.3+1))+frei*(.085*boee+.012*rueck);
  y=Y[i]+(Y[i+1]-Y[i])*l+.04*w*w*f*f+kopf*(1-tuchWeich(.18,.42,w))+frei*.032*boee
 }
 ziel[0]=x;ziel[1]=y;ziel[2]=z;return ziel
}
// Knotenlinien des Netzes. Je eine Spalte liegt genau auf den Bindungen, sonst zöge die Nachbarspalte sie mit.
// Die Zeilen neben den Stangen sitzen an deren Innenkante, damit das Holz nicht durch die geraden Stücke sticht.
function tuchRaster(sparsam){
 const spalten=sparsam?33:66,innen=sparsam?8:14,us=[],vs=[0];
 for(let i=0;i<=spalten;i++)us.push(i/spalten);
 const b=(1.66+1.87)/3.74,k=Math.round(b*spalten);us[k]=b;us[spalten-k]=1-b;
 for(let i=0;i<=innen;i++)vs.push(.024+.954*i/innen);
 vs.push(1,...(sparsam?[1,2,4,6]:[1,2,3,4,5,6]).map(i=>1+i/6));
 return {us,vs}
}
// Verdeckung (rot) und Rauheit (grün) für 0,34 × 0,34 m, also eine Bahn breit. Die Naht liegt am Rand der Kachel.
// Fäden ungleicher Dicke in Kette und Schuss, mit fester Formel statt rand(): Die gemeinsame Zufallsfolge bleibt unberührt.
function tuchDaten(){
 const n=256,px=new Uint8Array(n*n*4),wurf=(i,k)=>{const h=Math.sin(i*127.1+k*311.7)*43758.5453;return h-Math.floor(h)};
 const kette=Array.from({length:n},(_,i)=>wurf(i,1)),schuss=Array.from({length:n},(_,i)=>wurf(i,2));
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  // Wolkige Ungleichheit aus ganzzahligen Wellen, damit die Kachel nahtlos bleibt.
  const a=i/n*tau,b=j/n*tau,wolke=.25*(Math.sin(a*2+1.7*Math.sin(b))+Math.sin(b*3+1.3*Math.sin(a*2)+2));
  const faden=.5*kette[i]+.5*schuss[j],rand1=Math.min(i+.5,n-i-.5)/n*.34,naht=1-tuchWeich(.003,.008,rand1),k=(j*n+i)*4;
  px[k]=255*(1-.16*faden-.34*naht);
  px[k+1]=255*Math.min(.94,.70+.12*wolke+.08*faden+.12*naht);
  px[k+2]=0;px[k+3]=255
 }
 const t=new T.DataTexture(px,n,n);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=small?2:6;
 // Die UV zählen in Rapporten des Gewebes (0,36 m), diese Karte in Bahnen.
 t.repeat.setScalar(.36/.34);t.needsUpdate=true;return t
}
// Alles Aufgenähte wird in Metern des Tuchs gerechnet und mit seiner Breite im Bild gefiltert. tuchOrt.x zählt ab der linken Kante, .y ab der hinteren.
const TUCH_SHADER=`
 varying vec2 tuchOrt;uniform vec3 sonneRichtung,sonnenfarbe,tuchTon;
 // Anteil eines Bildpunkts der Breite f, den ein Streifen der halben Breite h im Abstand d bedeckt.
 float tuchStreif(float d,float h,float f){f=max(f,1e-5);return clamp((min(d+f*.5,h)-max(d-f*.5,-h))/f,0.,1.);}
 float tuchRausch(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(0.,1.,57.,58.)+i.x+i.y*57.)*43.7585);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
 float tuchNaht,tuchFlicken,tuchHolz;vec3 tuchGrund;
 // Falten im gespannten Leinen, sie laufen von Stange zu Stange. Höhe in Metern.
 float tuchFalte(vec2 p){return .0042*tuchRausch(vec2(p.x*7.+.6*sin(p.y*1.9),p.y*.9))+.0016*tuchRausch(vec2(p.x*19.+p.y*3.,p.y*2.6+4.));}
 // Nähte und Flicken: x = dunkle Umschlagkante, y = Fläche des Flickens, z = heller Faden.
 vec3 tuchArbeit(vec2 p,vec2 f){
  float d=abs(fract(p.x/.34+.5)-.5)*.34,saum=${tuchLaenge(2).toFixed(4)}-p.y;
  float naht=max(tuchStreif(d,.004,f.x),max(tuchStreif(abs(saum-.012),.004,f.y),tuchStreif(abs(p.y-.012),.004,f.y)));
  float nah=1.-smoothstep(.0008,.0035,max(f.x,f.y));
  float faden=nah*smoothstep(.0011,.0004,abs(d-.0022))*smoothstep(.62,.5,abs(fract(p.y/.008)-.5)*2.);
  // Der Flicken: 11 × 7 cm, schräg aufgesetzt, mit Überwendlingsstichen am Rand und dem gestopften Winkelriss darunter.
  vec2 q=p-vec2(2.543,${(TUCH_DACH*.87).toFixed(4)});q=mat2(.921,-.389,.389,.921)*q;
  q+=.0011*vec2(sin(q.y*95.),sin(q.x*70.+1.));
  float g=max(f.x,f.y);vec2 e=vec2(.055,.035)-abs(q);float innen=min(e.x,e.y);
  float flicken=clamp(innen/max(g,1e-5)+.5,0.,1.);
  float rand1=tuchStreif(innen-.0025,.0025,g);
  float lauf=e.x<e.y?q.y:q.x;
  float stich=nah*step(abs(innen-.002),.005)*smoothstep(.5,.3,abs(fract((lauf+innen*.6)/.009)-.5)*2.);
  float riss=max(tuchStreif(q.x+.022,.0012,g)*step(-.018,q.y)*step(q.y,.02),tuchStreif(q.y+.018,.0012,g)*step(-.022,q.x)*step(q.x,.034));
  return vec3(max(naht,max(rand1*.9,riss*.8)),flicken,max(faden,stich));
 }
`;
function tuchStoff(ton){
 const m=new T.MeshStandardMaterial({side:T.DoubleSide,map:wool,normalMap:linen,normalScale:new T.Vector2(1.1,1.1),roughness:1,metalness:0});
 m.aoMap=m.roughnessMap=tuchDaten();
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{sonneRichtung,sonnenfarbe:{value:sun.color},tuchTon:{value:ton}});
  s.vertexShader='varying vec2 tuchOrt;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n tuchOrt=uv*.36;');
  s.fragmentShader=TUCH_SHADER+s.fragmentShader.replace('#include <map_fragment>',`
  vec2 breit=fwidth(tuchOrt);
  vec3 arbeit=tuchArbeit(tuchOrt,breit);tuchNaht=arbeit.x;tuchFlicken=arbeit.y;
  // Ungefärbtes Leinen, jede Bahn aus einem anderen Ballen. Die Grenze liegt unter der Naht und wird wie sie gefiltert.
  float reihe=tuchOrt.x/.34,links=fract(reihe)*.34/max(breit.x,1e-5);
  vec2 ballen=fract(sin(vec2(floor(reihe),floor(reihe)-1.)*12.9898+4.1)*43758.5453);
  tuchGrund=tuchTon*mix(vec3(.84,.80,.72),vec3(1.05),mix(ballen.y,ballen.x,clamp(.5+links,0.,1.)));
  // Wetter: ungleich gebleicht, zum Saum hin grau von Händen und Regen.
  float wolke=tuchRausch(tuchOrt*vec2(3.1,2.3))*.6+tuchRausch(tuchOrt*vec2(9.,5.)+7.)*.4;
  tuchGrund*=.86+.28*wolke;
  tuchGrund=mix(tuchGrund,tuchGrund*vec3(.70,.66,.60),smoothstep(.16,0.,${tuchLaenge(2).toFixed(4)}-tuchOrt.y)*(.35+.65*wolke));
  tuchGrund=mix(tuchGrund,vec3(.235,.165,.09)*(.8+.4*wolke),tuchFlicken);
  // Fehlt die Webkarte, liefert sie Schwarz. Dann bleiben Bahnen und Nähte ohne Faser stehen.
  vec3 faser=texture2D(map,vMapUv).rgb;
  tuchGrund*=faser.r+faser.g+faser.b<.01?vec3(1.):faser/vec3(.193,.179,.169);
  // Nähe zu Streben und Stangen. Unten nimmt das Holz dem Tuch das Himmelslicht und den Widerschein vom Boden.
  tuchHolz=tuchOrt.y>${(TUCH_DACH+.05).toFixed(3)}?0.:1.-smoothstep(.05,.17,abs(abs(tuchOrt.x-1.87)-1.66));
  tuchHolz=max(tuchHolz,1.-smoothstep(.045,.15,min(tuchOrt.y,abs(tuchOrt.y-${TUCH_DACH.toFixed(4)}))));
  if(!gl_FrontFacing)tuchGrund*=1.-.45*tuchHolz;
  diffuseColor.rgb=mix(tuchGrund*(1.-.55*tuchNaht),vec3(.36,.29,.19),arbeit.z*.7);
  `).replace('#include <normal_fragment_maps>',`
  vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz;
  mapN=mapN.z>.01?mapN*2.-1.:vec3(0.,0.,1.);
  float falte=tuchFalte(tuchOrt);
  mapN.xy=mapN.xy*normalScale-vec2(tuchFalte(tuchOrt+vec2(.01,0.))-falte,tuchFalte(tuchOrt+vec2(0.,.01))-falte)/.01;
  normal=normalize(tbn*mapN);
  `).replace('#include <emissivemap_fragment>',`
  // Sonne durch das dünne Gewebe: nur auf der abgewandten Seite, gewichtet mit der Neigung der Oberseite zur Sonne.
  // Darunterliegendes Holz, der Flicken und die doppelte Lage der Naht lassen weniger durch.
  if(!gl_FrontFacing){
   float sonne=max(dot(-normal,normalize((viewMatrix*vec4(sonneRichtung,0.)).xyz)),0.);
   vec3 durch=tuchGrund*sonnenfarbe*vec3(1.,.80,.56)*sonne*.75;
   durch*=.16/max(.16,max(durch.r,max(durch.g,durch.b)));
   totalEmissiveRadiance+=durch*mix(1.,.15,tuchHolz)*mix(1.,.35,tuchFlicken)*mix(1.,.25,tuchNaht);
  }
  `)};
 m.customProgramCacheKey=()=>'markttuch';return m
}
// Baut das Tuch über einem Stand mit der Weltmatrix `matrix`. ton: Farbe des Leinens, linear. Ein einziges Netz: Licht und Schatten sehen dieselben bewegten Punkte.
function spanneMarkttuch(matrix,ton=[.47,.40,.28]){
 const {us,vs}=tuchRaster(small),n=us.length,m=vs.length,ort=new Float32Array(n*m*3),uv=new Float32Array(n*m*2),index=[],p=[0,0,0];
 const setze=(j,zeit,ruhig)=>{for(let i=0,k=j*n*3;i<n;i++,k+=3){tuchPunkt(us[i],vs[j],zeit,ruhig,p);ort[k]=p[0];ort[k+1]=p[1];ort[k+2]=p[2]}};
 for(let j=0;j<m;j++){
  setze(j,NaN,true);
  for(let i=0;i<n;i++){
   uv[(j*n+i)*2]=us[i]*3.74/.36;uv[(j*n+i)*2+1]=tuchLaenge(vs[j])/.36;
   // Vorn ist oben: Die Vorderseite der Dreiecke ist die Oberseite des Tuchs.
   if(j&&i){const d=j*n+i,a=d-n-1;index.push(a,d-1,d-n,d-n,d-1,d)}
  }
 }
 const geo=new T.BufferGeometry(),position=new T.BufferAttribute(ort,3);
 position.setUsage(T.DynamicDrawUsage);
 geo.setAttribute('position',position);geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();
 // Reserve für jede Auslenkung. three.js rechnet die Kugel nicht nach.
 geo.boundingSphere=new T.Sphere(V(0,2.55,.1),2.65);geo.userData.markttuch={spalten:n,zeilen:m};
 const tuch=new T.Mesh(geo,tuchStoff(new T.Vector3(...ton)));
 tuch.matrixAutoUpdate=false;tuch.matrix.copy(matrix);tuch.matrixWorldNeedsUpdate=true;tuch.castShadow=tuch.receiveShadow=true;scene.add(tuch);
 const mitte=V(0,2.4,.4).applyMatrix4(matrix);
 let ruht=true,zuletzt=-1;
 animated.push(zeit=>{
  // Unter 14 m volle Böe, bis 20 m auslaufend. Weiter weg und bei reduzierter Bewegung einmal zur Ruhe, dann keine Arbeit mehr.
  const ruhig=still.matches?1:tuchWeich(14,20,cam.position.distanceTo(mitte));
  if(ruhig===1){if(ruht)return}
  else if(small&&Math.abs(zeit-zuletzt)<.05)return;
  ruht=ruhig===1;zuletzt=zeit;
  // Die hintere Zeile und die auf der vorderen Stange liegen fest.
  for(let j=1;j<m;j++)if(vs[j]!==1)setze(j,zeit,ruhig);
  position.needsUpdate=true;geo.computeVertexNormals()
 })
}
export {spanneMarkttuch,tuchPunkt,tuchRaster};
