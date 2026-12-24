'use strict';
// Grasfläche um die Kamera in einem Zeichenaufruf, gemeinsame Wiesenfarbe für Halme und Boden. Wichtige Namen: wiese, wiesenton.
// Gerechnet auf der Grafikkarte: ein Ausschnitt um die Kamera, jeder Halm steht fest in der Welt. Kein Neuaufbau beim Gehen.
import './handlung.js';
import {T,animated,cam,canvas,cos,mask,obstacles,range,scene,seed,setzeWelt,sin,small,tau,tex,tickUniform} from './welt.js';
import {waterAt} from './alltag.js';
const wiesenton=`
 float wh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.71);}
 float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y);}
 vec3 wiesenton(vec2 p){
  float a=wn(p*.11)*.6+wn(p*.37+7.)*.4,b=wn(p*1.3+3.);
  // Blau bleibt niedrig: Im Schatten kommt nur Himmelslicht an, sonst kippt die Wiese dort ins Blaugrüne.
  vec3 c=mix(vec3(.080,.104,.024),vec3(.150,.146,.050),smoothstep(.42,.88,a));
  c=mix(c,vec3(.062,.090,.020),.6*smoothstep(.55,.85,wn(p*.047+11.)));
  return c*(.74+.52*b);
 }
 // Der Rand der Wege franst aus. Boden, Halme und Büschel lesen dieselbe Kante.
 float wegrand(vec2 p,float w){return w+3.2*w*(1.-w)*((wn(p*.8+5.)-.5)*.75+(wn(p*3.1)-.5)*.45);}
 // Abstand zum Vorplatz der Dorfstraße 4: unter .8 fester Boden, ab 2.45 Wiese. Boden und Halme lesen dieselbe Form.
 float vorplatz(vec2 p){vec2 s=p-vec2(-20.5,26.6);return max(abs(dot(s,vec2(.858,-.514))-8.48),abs(dot(s,vec2(.514,.858)))*.21);}`;
// H(x,z) aus welt.js. Beide Stellen zusammen ändern. Ohne den Anstieg am Rand versänke dort das Gras im Boden.
const BODENHOEHE=`
 float boden(vec2 p){return -.016*(p.x+35.)-.016*p.y+.55*sin(.037*p.x)*sin(.04*p.y)+pow(max(0.,length(vec2(p.x,p.y-75.))-335.),1.18)*(.023+.021*sin(p.x*.034)*cos(p.y*.028));}
`;
let wiesenmaske,wiesenhalme=null,wiesenkarten=null;
// Hält ein Hindernis frei von Halmen, auch noch nach wiese() (dinge.js).
let wiesensperre;
// Grasbüschel als Karten, die untere Reihe von bewuchs.webp. Farbe und Höhe folgen der Wiese am Standort.
// Ohne `feld` steht jede Karte dort, wo flora() sie hinsetzt. Mit `feld` ({anzahl,schritt,mitte}) zieht ein Raster niedriger Büschel mit der Kamera mit.
function bueschelstoff(feld){
 const m=new T.MeshLambertMaterial({side:T.DoubleSide,map:tex('bewuchs'),alphaTest:.4});
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{seconds:tickUniform,weg:{value:mask},sperre:{value:wiesenmaske}},feld&&{mitte:feld.mitte});
  s.vertexShader='uniform float seconds;uniform sampler2D weg,sperre;varying vec3 wiesenfarbe;\n'+(feld?'attribute vec2 zelle;uniform vec2 mitte;\n'+BODENHOEHE:'')+wiesenton+'\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
  ${feld?`float N=${feld.anzahl.toFixed(1)},S=${feld.schritt.toFixed(3)};vec2 kante=floor(mitte/S)-N*.5,c=kante+mod(zelle-kante,N),stelle=(c+vec2(wh(c+.5),wh(c.yx+17.3)))*S;`:'vec2 stelle=instanceMatrix[3].xz;'}
  float wahl=floor(wh(stelle*3.1)*8.),wuchs=wn(stelle*.21);
  // Hohe Büschel mit Rispen stehen nur, wo die Wiese lang ist.
  wahl=wuchs>.55?wahl:mod(wahl,2.)*3.+floor(wahl*.5)*4.;
  vMapUv=vec2((mod(wahl,4.)+.004+.992*(wahl<4.?uv.x:1.-uv.x))*.25,.002+uv.y*.36);
  wiesenfarbe=wiesenton(stelle)*(.75+.5*wh(stelle.yx));`).replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n objectNormal=normalize(vec3(0.,1.,0.)+objectNormal*.2);').replace('#include <begin_vertex>',`#include <begin_vertex>
  // Nah stehen die Halme von wiese(), von oben gesehen lägen die Karten als Streifen darin.
  float weite=distance(stelle,cameraPosition.xz);vec2 karte=vec2(.5,.36666667)+stelle/600.;
  float steht=smoothstep(2.5,7.,weite)*(1.-smoothstep(.0,.25,wegrand(stelle,texture2D(weg,karte).r)-.45*wh(stelle.yx*2.3)))*step(texture2D(sperre,karte).r,.45)*smoothstep(1.3,2.1,vorplatz(stelle));
  transformed.y=(transformed.y+.5)*steht*(.42+1.05*wuchs)-.5;
  transformed.x+=sin(seconds*1.44+stelle.x*1.3+stelle.y*.6)*uv.y*.05;
  ${feld?`// Zum Rand des Rasters hin bleibt Büschel um Büschel weg.
  float wurf=wh(c*1.7+5.1),rand=N*S*.5,gross=mix(.17,.34,wurf),phi=wh(c+9.7)*6.283;
  gross*=clamp((1.15*(1.-smoothstep(rand*.55,rand*.98,weite))-fract(wurf*7.31))*4.,0.,1.);
  transformed=vec3(transformed.x*2.6*cos(phi),(transformed.y+.5)*1.2-.12,transformed.x*2.6*sin(phi))*gross+vec3(stelle.x,boden(stelle),stelle.y);
  if(steht*gross<.02)transformed.y-=40.;`:''}`);
  s.fragmentShader='varying vec3 wiesenfarbe;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  // Die Karte gibt Licht und Zeichnung, geteilt durch ihren Mittelwert, die Farbe kommt von der Wiese.
  diffuseColor.rgb*=wiesenfarbe*mix(vec3(9.),vec3(1.05/.064,1.05/.074,1.05/.019),.75);
  {vec2 px=vMapUv*vec2(2048.,1024.),du=dFdx(px),dv=dFdy(px);diffuseColor.a*=1.+.25*.5*log2(max(1.,max(dot(du,du),dot(dv,dv))));}`)
   .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal*=faceDirection;\n#endif')
 };
 m.customProgramCacheKey=()=>feld?'bueschelfeld':'bueschel';return m
}
function sperreWiese(o){const g=wiesensperre;g.save();g.fillStyle='#fff';g.translate(o.x,o.z);g.rotate(-o.a);g.fillRect(-o.r,-o.t,2*o.r,2*o.t);g.restore()}
// Zellen eines quadratischen Rasters in gemischter Reihenfolge: Wer weniger Büschel zeichnet, dünnt gleichmäßig aus statt Streifen zu reißen.
function raster(anzahl){
 const z=new Float32Array(anzahl*anzahl*2);for(let i=0;i<anzahl*anzahl;i++){z[i*2]=i%anzahl;z[i*2+1]=Math.floor(i/anzahl)}
 for(let i=anzahl*anzahl-1,q=77;i>0;i--){q=(Math.imul(q,1664525)+1013904223)>>>0;const k=q%(i+1);for(const o of [0,1]){const h=z[i*2+o];z[i*2+o]=z[k*2+o];z[k*2+o]=h}}
 return new T.InstancedBufferAttribute(z,2)
}
function wiese(){
 const R=2048,u=R/600;
 wiesenmaske=canvas(R,R,g=>{
  g.fillStyle='#000';g.fillRect(0,0,R,R);
  g.translate(R*.5,R*.5-80*u);g.scale(u,u);g.fillStyle='#fff';
  for(const [,,,p] of KAT.buildings){g.beginPath();for(const [x,z] of p)g.lineTo(x,z);g.closePath();g.fill()}
  wiesensperre=g;obstacles.forEach(sperreWiese);
  for(let x=-203;x<-86;x+=.3)for(let z=75;z<132;z+=.3)if(waterAt(x,z)[2]<1.05)g.fillRect(x,z,.32,.32)
 });wiesenmaske.flipY=false;
 const anzahl=small?110:236,schritt=small?.2:.15;
 // Ein Büschel aus sieben gebogenen Halmen.
 const pos=[],nor=[],uv=[],idx=[];const alt=seed;setzeWelt.seed(9917);
 for(let b=0;b<7;b++){
  const a=b*2.4+range(-.4,.4),r=range(.01,.10),h=range(.55,1.15),x=r*cos(a),z=r*sin(a),w=range(.0045,.0075),q=range(0,tau),neig=range(.05,.2)*h,dx=cos(a)*neig,dz=sin(a)*neig,n=pos.length/3;
  for(const [f,k] of [[0,1],[.55,.8],[1,0]]){
   const bx=x+dx*f*f,bz=z+dz*f*f;
   for(const e of k?[-1,1]:[0]){pos.push(bx+cos(q)*w*k*e,h*f,bz+sin(q)*w*k*e);nor.push(cos(a)*.35,1,sin(a)*.35);uv.push(e*.5+.5,f)}
  }
  idx.push(n,n+1,n+2,n+1,n+3,n+2,n+2,n+3,n+4)
 }
 setzeWelt.seed(alt);
 const geo=new T.InstancedBufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
 geo.setAttribute('zelle',raster(anzahl));geo.instanceCount=anzahl*anzahl;
 const mat=new T.MeshLambertMaterial({side:T.DoubleSide}),mitte={value:new T.Vector2()};
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{mitte,seconds:tickUniform,weg:{value:mask},sperre:{value:wiesenmaske}});
  s.vertexShader=`attribute vec2 zelle;uniform vec2 mitte;uniform float seconds;uniform sampler2D weg,sperre;varying vec3 halm;${wiesenton}
`+BODENHOEHE+s.vertexShader.replace('#include <begin_vertex>',`
   float N=${anzahl.toFixed(1)},S=${schritt.toFixed(3)};
   vec2 kante=floor(mitte/S)-N*.5;
   vec2 c=kante+mod(zelle-kante,N);
   float z1=wh(c+.5),z2=wh(c.yx+17.3),z3=wh(c*1.7+5.1);
   vec2 ort=(c+vec2(z1,z2))*S;
   float d=length(ort-mitte),rand=N*S*.5;
   vec2 m=vec2(.5,.36666667)+ort/600.;
   float w=texture2D(weg,m).r,frei=(1.-smoothstep(.12,.72,wegrand(ort,w)+(z3-.5)*.6))*step(texture2D(sperre,m).r,.45)*smoothstep(1.3,2.1,vorplatz(ort)+(z3-.5)*.5);
   float feld=wn(ort*.45);
   // Neben dem Weg mäht niemand: Dort steht das Gras höher, dazu überall einzelne lange Halme.
   float saum=smoothstep(.01,.05,w)*(1.-smoothstep(.10,.32,w));
   float hoch=(.09+.20*feld*feld+.10*z3*feld+saum*(.05+.15*z1)+.16*step(.965,z3))*frei*(1.-smoothstep(rand*.45,rand,d+rand*.35*(z2-.5)*(1.-smoothstep(rand*.8,rand,d))));
   ${small?'':`// Im flachen Blick decken auch kurze Halme voll. Zum Rand hin verschwindet deshalb Büschel um Büschel, jedes bei seinem eigenen Abstand.
   // Die sparsame Fassung ist von sich aus licht genug.
   hoch*=clamp((1.25*(1.-smoothstep(rand*.15,rand*.92,d))-fract(z1*7.31+z3*3.17))*4.,0.,1.);`}
   float phi=z2*6.283;mat2 dreh=mat2(cos(phi),sin(phi),-sin(phi),cos(phi));
   vec3 transformed=position;
   transformed.xz=dreh*transformed.xz*vec2(1.+d*.06);
   transformed.xz*=.8+hoch*1.2;
   transformed.y*=hoch;
   float wind=sin(seconds*1.5+ort.x*.7+ort.y*.45)+.5*sin(seconds*3.1+ort.x*2.1);
   transformed.xz+=vec2(.022,.012)*wind*uv.y*uv.y*(.4+hoch*4.);
   transformed+=vec3(ort.x,boden(ort)-.012,ort.y);
   if(hoch<.02)transformed.y-=40.;
   vec3 ton=wiesenton(ort);
   // Der Fuß ist wärmer als der Boden, sonst kippt Gras im Schatten ins Blaugrüne.
   halm=mix(ton*vec3(.74,.64,.46),ton*mix(vec3(1.35,1.35,1.1),vec3(2.0,1.75,1.3),z1*z1*z1*z1),uv.y)*(.82+.36*z3);
   // Zum Rand hin nimmt das Gras den Ton des Bodens an. Sonst endet das Feld als sichtbarer Bogen.
   halm=mix(halm,ton*1.12,.9*smoothstep(rand*.3,rand*.9,d));
  `);
  s.fragmentShader='varying vec3 halm;\n'+s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=halm;').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal*=faceDirection;\n#endif')
 };
 mat.customProgramCacheKey=()=>'wiese';
 const m=new T.Mesh(geo,mat);m.frustumCulled=false;m.receiveShadow=true;scene.add(m);wiesenhalme=geo;
 // Weiter draußen, bis rund 45 m, tragen Karten die Wiese.
 const feld={anzahl:small?108:184,schritt:small?.85:.5,mitte},karte=new T.PlaneGeometry(),weit=new T.InstancedBufferGeometry();
 weit.index=karte.index;Object.assign(weit.attributes,karte.attributes);weit.setAttribute('zelle',raster(feld.anzahl));weit.instanceCount=feld.anzahl**2;
 const w=new T.Mesh(weit,bueschelstoff(feld));w.name='bueschelfeld';w.frustumCulled=false;w.receiveShadow=true;scene.add(w);wiesenkarten=weit;
 animated.push(()=>mitte.value.set(cam.position.x,cam.position.z))
}
export {bueschelstoff,sperreWiese,wiese,wiesenhalme,wiesenkarten,wiesenton};
