'use strict';
// Werkzeuge und Werkstücke, Wegfindung der Bewohner, Konrads Laib in der Armbeuge des Spielers (nur Stufe 1). Wichtige Namen: bereiteWege, weg, beiseite, trageLaib.
// A work shift starts at a bench, includes an errand with another worker and returns home.
// The three pairs keep independent clocks so that a conversation pauses only its own pair.
import './wegweiser.js';
import {$,C,T,V,cam,clamp,cos,dist,intersects,mobile,orb,pi,scene,sin,small,tau,wood} from './welt.js';
import {group,linen,piece,villagers,wool} from './leben.js';
import {cleanView,direct,player,sanft,stage,stepClock,vel} from './spiel.js';
import {FASSADE} from './fassade.js';
import {film,still} from './regie.js';
import {hautlicht} from './figurstoff.js';
import {fingers} from './griffe.js';
const wartezeit=[0,0,0],besuche=[
 [[-42.08,-19.35],[-39.5,-11.6],[-46,-19.65],[-29.2,-11.4]],
 [[-17.825,2],[-17.18,-10.51],[-10.46,8.36],[-23.94,-4.47]],
 [[-28.17,-8],[-29.7,-16.24],[-20.67,-25.1],[-29.56,.33]]
];
// Collect the patches of one material in a single draw call.
function werkform(){
 const root=new T.Group();
 let positions=[],colors=[],uv=[],indices=[];
 function surface(nx,ny,sample){
  const start=positions.length/3;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx,v=j/ny,[x,y,z,c]=sample(u,v);
   positions.push(x,y,z);colors.push(c.r,c.g,c.b);uv.push(u,v);
   if(i&&j){
    const b=start+j*(nx+1)+i,a=b-nx-1;
    indices.push(a-1,a,b,b,b-1,a-1)
   }
  }
 }
 function finish(options={}){
  const geo=new T.BufferGeometry();
  for(const [key,data,size] of [['position',positions,3],['color',colors,3],['uv',uv,2]])
   geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
  geo.setIndex(indices);geo.computeVertexNormals();
  piece(root,geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84,...options}),0,0,0);
  positions=[];colors=[];uv=[];indices=[]
 }
 return {root,surface,finish}
}
function arbeitsgeraet(i){
 const {root,surface,finish}=werkform();
 const timber={map:wood.map,normalMap:wood.normalMap,normalScale:new T.Vector2(.29,.29),roughness:.72};
 // Turn a profile around the grip, or across the shaft for a hammer head.
 // The exponent changes a round section into a chamfered square.
 function turn(profile,color,cross=false,power=1,n=24){
  const shape=x=>Math.sign(x)*Math.abs(x)**power;
  surface(n,profile.length-1,(u,v)=>{
   const [z,r,d=r,shade=1]=profile[Math.round(v*(profile.length-1))],a=tau*u;
   const x=r*shape(cos(a)),y=d*shape(sin(a)),c=C(color).multiplyScalar(shade);
   return cross?[x,z,.235-y,c]:[x,y,z,c]
  })
 }
 if(i===1||i===4){
  const cooper=i===1,end=cooper?.286:.264;
  turn([[-.103,0],[-.103,.015],[-.099,.02],[-.09,.021],[-.068,.017],[-.02,.016,.018],
   [.052,.015,.017],[.12,.013,.016],[.18,.016,.019],[end-.003,.014],[end,.012],[end,0]],0xffd294);
  if(cooper){
   turn([[-.098,0],[-.098,.041],[-.093,.048],[-.061,.05],[0,.052],[.061,.05],[.093,.048],[.098,.041],[.098,0]],0xe9aa6b,true,.83,16);
   finish(timber);
   for(let s of [-1,1]){
    const b=s*.069;
    turn([[b-.009,.048],[b-.008,.051],[b-.006,.052],[b+.006,.052],[b+.008,.051],[b+.009,.048]],0x625448,true,.83,16)
   }
  }else{
   finish(timber);
   turn([[-.089,0],[-.089,.018],[-.086,.022],[-.074,.022],[-.065,.017],[-.053,.017],
    [-.032,.023,.025],[.026,.023,.025],[.05,.021,.017],[.085,.024,.004],[.087,.022,.002],[.087,0]],0x696566,true,.31);
   turn([[-.09,0],[-.09,.018],[-.087,.0225],[-.083,.0225],[-.082,.021]],0xc3b9a7,true,.31);
   turn([[.164,.015],[.167,.018,.02],[.175,.018,.02],[.176,.015]],0x775541)
  }
  finish({metalness:.48,roughness:.43})
 }else if(i===2){
  turn([[-.495,0],[-.49,.018],[-.32,.017],[.04,.014],[.28,.016],[.392,.014],[.397,.011],[.397,0]],0xedba82);
  finish(timber);
  // Packed stems splay beyond two lashings. Vary their tips independently
  // without consuming any random numbers from the village generator.
  for(let k=0;k<104;k++){
   const a=k*2.39996,r=Math.sqrt((k+1)/104),L=.298+.034*sin(48*k)+.017*cos(17*k);
   const twig=C(0x71432b).lerp(C(0xe4ad62),.48+.38*sin(8*k));
   surface(5,8,(u,v)=>{
    const d=.016+.019*r+v*v*(.013+.059*r),w=.006-.0046*v*v;
    const bend=.007*v*sin(k+6*v),c=twig.clone().multiplyScalar(.64+.46*v+.09*cos(tau*u));
    return [d*cos(a)+bend+w*cos(tau*u),d*sin(a)*(.99-.24*v)+w*sin(tau*u),-.329-L*v,c]
   })
  }
  finish();
  for(let z of [-.357,-.416])for(let n=-2;n<=2;n++){
   const h=z+.004*n,r=z<-.4?.047:.041;
   turn([[h-.0022,r-.004],[h-.001,r],[h+.001,r],[h+.0022,r-.004]],n===0?0xc99a58:0x805337)
  }
  finish()
 }else if(i===5){
  turn([[-.124,0],[-.124,.01],[-.121,.014],[-.085,.014],[-.085,.046],[-.082,.052],[-.075,.052],[-.072,.048],
   [-.072,.019],[.072,.019],[.072,.048],[.075,.052],[.082,.052],[.085,.046],[.085,.014],[.121,.014],[.124,.01],[.124,0]],0xf8bd80);
  finish(timber);
  surface(32,152,(u,v)=>{
   const a=tau*u,z=.143*(v-.5),twist=cos(tau*(v*37-u));
   const r=.041+.004*sin(pi*v)+.0012*twist+.0008*sin(29*v+2*a);
   const c=C(0xe4c799).multiplyScalar(.78+.18*twist+.08*cos(65*v));
   return [r*cos(a),r*sin(a),z,c]
  });
  finish({normalMap:linen,normalScale:new T.Vector2(.54,.54)})
 }
 return root
}
// Build each object once. Both hands use the same geometry and materials.
// In the hand's local frame +Z is the palm normal, -Y points along the fingers.
// tragetuch und tragekruste rechnen mit Gitter, Maßen und Schnitten des Brots (kind 0).
function handstueck(kind){
 const {root,surface,finish}=werkform();
 const bell=x=>Math.exp(-x*x);
 if(kind===0){
  // Flatten the oven floor and cut three tapered scores through the crust.
  const crumb=C(0xffcd81),flour=C(0xffe6bc);
  surface(112,72,(u,v)=>{
   const a=(u-.5)*pi,t=(v-.5)*tau,r=Math.pow(Math.max(0,cos(a)),.79);
   const x=.146*sin(a),y=.094*r*sin(t),h=r*cos(t);
   const grain=sin(858*x+574*y+4*h)*cos(587*y-322*x+39*h);
   const blister=.42*sin(109*x+90*y)+.24*sin(196*x-225*y)+.34*grain;
   const d=Math.min(...[-1,0,1].map(k=>Math.hypot((x-.055*k-.31*y-.002*blister)/.012,t/1.26)));
   const split=bell(d*d*1.52),lip=bell((d-.93)*5);
   const z=.032+.078*(h<0?Math.tanh(h*2)*.74:h)-.009*split+.003*lip+.0016*blister;
   const c=C(0xa34b1b).lerp(C(0xe79843),clamp(.65-.48*h+.38*blister,0,1));
   c.lerp(flour,Math.max(0,.35*blister+.12*sin(69*x+6*h)+.07*h));
   c.multiplyScalar(1-.48*lip).lerp(crumb,split).multiplyScalar(.91+.17*grain+.22*Math.min(0,h));
   return [.01+x,y*(1+.022*blister),z,c]
  });
  finish()
 }else if(kind===1){
  // Opposite pairs on five cut sprigs, each blade cupped around its midrib.
  for(let k=0;k<5;k++){
   const angle=k*2.4,length=.204+.016*sin(k*4);
   function stem(f){
    const r=k===0?0:.009+.037*f*f;
    return [r*cos(angle),.081-length*f,.01+r*sin(angle)]
   }
   surface(8,12,(u,v)=>{
    const [x,y,z]=stem(v);
    return [x+.003*cos(tau*u),y,z+.003*sin(tau*u),C(0x849044)]
   });
   for(let j=0;j<3;j++)for(let side of [-1,1]){
    const a=angle+j*pi/2,L=.075-j*.012,b=stem(.55+j*.2);
    surface(12,28,(u,v)=>{
     const q=u*2-1,w=Math.abs(q),arch=sin(pi*v);
     const tooth=cos(14*pi*v);
     const width=L*.35*Math.pow(Math.max(0,arch),.72)*(1.23-.45*v)*(1+.065*tooth*w);
     const out=side*L*v*(.9-.17*j),across=q*width;
     const vein=bell(8*sin(pi*(v-.18*w)*6))*(1-w);
     const fold=.009*arch*w+.003*tooth*w*w*arch-.005*v*v+.001*vein;
     const c=C(0x31582c).lerp(C(0x91ac49),.17+.18*j+.12*sin(k+j)+.13*v);
     c.lerp(C(0xc0c97a),q===0?.68:.36*vein).multiplyScalar(.64+.36*v+.12*tooth*w);
     return [b[0]+out*cos(a)-across*sin(a),b[1]-L*(.8*v+.15*arch)+fold,b[2]+out*sin(a)+across*cos(a),c]
    })
   }
  }
  finish({roughness:.63});
  for(let j=-1;j<=1;j++)surface(28,8,(u,v)=>{
   const a=tau*u,r=.013+.0027*cos(tau*v);
   return [r*cos(a),.018+.005*j+.0027*sin(tau*v)+.002*cos(a),.01+r*sin(a),C(0xc58b49).multiplyScalar(.82+.16*cos(16*a+tau*v))]
  });
  finish()
 }else{
  // Rolled linen with two woven border stripes. The cut ends follow
  // the same spiral as the outside, with dark contact between layers.
  const flax=C(0xedd4a1),red=C(0x9c3827);
  function fabric(u,v,edge){
   const a=tau*(v*6-.17),r=.012+.051*v-.0085*edge+.0014*sin(3*a);
   const x=(u-.5)*.251+.0018*sin(2*a+u*5)+.003*sin(24*v);
   const d=Math.abs(x),trim=Math.abs(d-.109);
   const c=(trim<.003||Math.abs(trim-.007)<.0014?red:flax).clone();
   c.multiplyScalar((.58+.42*v)*(.96-.63*edge**4-.36*bell((d-.071)/.011)));
   return [.017+x,r*cos(a),.032+r*sin(a),c]
  }
  surface(96,72,(u,v)=>fabric(u,(4.5+1.5*v)/6,0));
  for(let end of [0,1])surface(216,5,(u,v)=>fabric(end,u,v));
  surface(96,4,(u,v)=>fabric(u,1,v));
  surface(8,36,(u,v)=>fabric(u,v/6,1));
  finish({normalMap:linen,normalScale:new T.Vector2(.47,.47)});
  for(let s of [-1,1]){
   surface(12,48,(u,v)=>{
    const a=tau*(v-.17),r=.056+.0085*v+.0085*bell(v/.05)+.0014*sin(3*a)+.001*sin(pi*u);
    const c=C(0x803e29).lerp(C(0xe0af61),(u===1/12||u===11/12)?.61:0);
    return [.017+s*.071+.018*(u-.5),r*cos(a),.032+r*sin(a),c]
   })
  }
  finish();
  const brass=new T.MeshStandardMaterial({color:0xc79548,roughness:.39,metalness:.38});
  for(let s of [-1,1])piece(root,orb,brass,.017+s*.071,0,.091,.005,.005,.0028)
 }
 return root
}
// Konrads Laib in der Armbeuge des Spielers. Kamerameter: X nach rechts, Y nach oben, Z zum Auge.
const laibNeigung=-.83,laibStufe=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
// Je Schnitt: Ort längs, halbe Breite, Schräge, Mitte und halbe Länge quer (Winkel um den Laib).
const laibSchnitte=[[-.058,.0090,.50,-.14,.68],[.002,.0152,.30,.05,.88],[.058,.0106,.14,-.04,.64]];
let tragelaib=null;
// Bis wohin das Leinen auf der Kruste liegt, als Anteil des Wegs von der Mitte zum Umriss. Links und rechts schlägt je ein Zipfel um,
// hinten rutscht es unter den Rand der Kruste (laibTief).
function laibSaum(a){
 const zipfel=(mitte,breite)=>Math.max(0,1-Math.abs(Math.atan2(sin(a-mitte),cos(a-mitte)))/breite);
 return .9+.018*sin(3*a+.7)+.012*sin(5*a+2.2)-.36*zipfel(2.72,.5)**1.15-.27*zipfel(.1,.5)
}
const laibTief=a=>laibStufe(.62,1,a)*(1-laibStufe(1.75,2.15,a));
// Relief aus einer Höhe je Bildpunkt, in Metern des Laibs. `teig` ist der Ort am ungeschrumpften Laib.
const laibRelief=`
 vec3 relief(vec3 n,vec3 ort,vec3 h,float seite){
  vec3 sx=dFdx(ort),sy=dFdy(ort),r1=cross(sy,n),r2=cross(n,sx);
  float det=dot(sx,r1)*seite,mass=length(sx)/max(length(dFdx(teig)),1e-7);
  return normalize(abs(det)*n-sign(det)*mass*((h.y-h.x)*r1+(h.z-h.x)*r2));
 }
`,laibOrt=s=>s.vertexShader='varying vec3 teig;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n teig=position;');
// Eigene Oberfläche auf dem Gitter von Agnes' Brot: ungleiche Schnitte, spitz auslaufend, links ein aufgestellter Grat.
function tragebrot(vorlage){
 const geo=vorlage.clone(),{position:ort,color:farbe}=geo.attributes;
 for(let n=0;n<ort.count;n++){
  const a=(n%113/112-.5)*pi,t=(Math.floor(n/113)/72-.5)*tau,r=Math.max(0,cos(a))**.79,h=r*cos(t);
  const x=.146*sin(a),y=.094*r*sin(t);
  let z=.032+.078*(h<0?Math.tanh(h*2)*.74:h)+.0012*(sin(61*x+48*y)+.7*sin(97*x-113*y));
  for(const [mitte,breite,schraeg,quer,lang] of laibSchnitte){
   const s=(t-quer)/lang,weit=Math.max(0,1-s*s)**.7;
   if(weit<.02)continue;
   const e=(x-mitte-schraeg*y)/(breite*weit);
   z+=weit*(.0036*Math.exp(-(((e+1.25)/.42)**2))-.0095*laibStufe(-1.05,-.5,e)*(1-laibStufe(-.5,1.1,e)))
  }
  ort.setXYZ(n,.01+x,y,z);
  // Verdeckung unter dem Leinen.
  const w=Math.atan2(Math.sign(y)*Math.abs(y/.094)**(1/.79),x/.146),f=Math.hypot(x/.146,Math.abs(y/.094)**(1/.79));
  const frei=.35+.65*laibStufe(-.02,.13,laibSaum(w)+.3*laibTief(w)-f);
  farbe.setXYZ(n,frei,frei,frei)
 }
 geo.computeVertexNormals();
 return geo
}
// Leinen um den Laib: Es liegt an dessen Unterseite an, legt sich um den Rand der Kruste, wendet am Saum
// und fällt außen gerafft unter den Bildrand.
function tragetuch(brot){
 const {root,surface,finish}=werkform();
 const spalten=small?36:68,reihen=small?12:14,{position:ort,normal:normale}=brot.geometry.attributes;
 const S=laibStufe,mix=T.MathUtils.lerp;
 const kippen=new T.Quaternion().setFromEuler(new T.Euler(laibNeigung)),zurueck=kippen.clone().invert(),mitte=V(.01,0,.102);
 // Punkt auf der Kruste, f ist der Anteil des Wegs von der Mitte zum Umriss, ab ist der Abstand nach außen.
 function kruste(a,f,ab){
  const x=.146*f*cos(a),y=.094*f*Math.sign(sin(a))*Math.abs(sin(a))**.79,r=(1-(x/.146)**2)**.395;
  const h=Math.sqrt(Math.max(0,r*r-(y/.094)**2));
  const tief=laibTief(Math.atan2(sin(a),cos(a)));
  return V(.01+x*(1-.05*tief),y*(1-.05*tief),.032+.078*h).add(V(x/.146**2,y/.094**2,h/.078).setLength(ab*(1-tief))).add(V(0,0,-.05*tief))
 }
 // Quetschfalten: Winkel, halbe Breite, Höhe. Drei kräftige links vorn, je zwei oben und rechts.
 const kniffe=[[3.28,.24,1],[3.72,.2,1.25],[4.16,.24,1.05],[1.18,.26,.7],[1.86,.2,.95],[-.22,.34,.6],[-.75,.3,1],[-1.3,.3,.9]];
 const falte=a=>kniffe.reduce((hoch,[w,b,h])=>Math.max(hoch,h*Math.max(0,1-Math.abs(Math.atan2(sin(a-w),cos(a-w)))/b)**1.3),0);
 const bahnen=[];
 for(let i=0;i<spalten;i++){
  // Von vorn über rechts nach hinten.
  const a=tau*i/spalten-pi/2,rechts=cos(a),vorn=-sin(a),bahn=[];
  // Unterseite: Das Gitter des Brots läuft längs von Spitze zu Spitze, quer vom Boden (0 und 72) zur breitesten Stelle (18 und 54).
  const k=Math.round(112*(Math.asin(clamp(rechts,-1,1))/pi+.5));
  for(const q of [0,18]){
   const n=(vorn>0?q:72-q)*113+k;
   bahn.push(V(0,0,0).fromBufferAttribute(ort,n).addScaledVector(V(0,0,0).fromBufferAttribute(normale,n),-.0015))
  }
  const saum=laibSaum(a),hoch=falte(a)*(1-laibTief(Math.atan2(sin(a),cos(a)))),hinten=S(.2,.9,-vorn)*(1-laibTief(Math.atan2(sin(a),cos(a))));
  const lose=(1-S(.6,.8,saum))*.003;
  bahn.push(kruste(a,saum+.02,-.002),kruste(a,saum,-.001+lose),kruste(a,saum+.012,.0034+lose+.002*hoch));
  bahn.push(kruste(a,mix(saum,.95,.5),.005+.009*hoch),kruste(a,.95,.0065+.014*hoch),kruste(a,1,.007+.006*hinten+.02*hoch));
  const seite=V(rechts*.8,-vorn,0).normalize(),rand=bahn[1];
  bahn.push(V(rand.x,rand.y,.014).addScaledVector(seite,.009+.008*hinten+.024*hoch));
  bahn.push(V(rand.x,rand.y,-.012-.01*S(.2,.8,vorn)).addScaledVector(seite,.010+.027*hoch+.05*S(.3,.9,vorn)));
  // Ab hier hängt der Stoff in Kamerametern nach unten und läuft auf den Griff unter dem Bildrand zu. Hinten endet er hinter dem Brot.
  const fall=reihen-bahn.length,start=bahn[bahn.length-1].clone().sub(mitte).applyQuaternion(kippen),zug=S(-.5,.1,vorn);
  for(let j=1;j<=fall;j++){
   const w=j/fall,quetsch=.02*hoch*zug;
   bahn.push(V(mix(start.x,.13,.6*w**1.4*zug)+rechts*quetsch,mix(start.y,mix(start.y-.03,-.3,zug),w),start.z+quetsch+zug*.05*w).applyQuaternion(zurueck).add(mitte))
  }
  bahn.tal=.5*(1-S(0,.6,hoch));bahnen.push(bahn)
 }
 surface(spalten,reihen-1,(u,v)=>{
  const j=Math.round(v*(reihen-1)),bahn=bahnen[Math.round(u*spalten)%spalten],{x,y,z}=bahn[j];
  // Dunkel in der Naht zum Brot und in den Tälern der Falten.
  const c=C(0xd6c295).multiplyScalar(4.62*([.4,.4,.4,.6,.95][j]??1-bahn.tal*(j===5?.5:1)));
  return [x,y,z,c]
 });
 finish({map:wool,normalMap:linen,normalScale:new T.Vector2(1.1,1.1)});
 const tuch=root.children[0],{uv,normal}=tuch.geometry.attributes,breite=spalten+1;
 // Gewebe zu 24 cm je Kachel, 2100 Pixel je Meter, dreimal um den Laib. Längs zählt der Weg auf dem Stoff ab dem Saum.
 for(let i=0;i<=spalten;i++){
  const bahn=bahnen[i%spalten];
  for(let j=0,weg=0;j<reihen;j++){
   if(j>3)weg+=bahn[j].distanceTo(bahn[j-1]);
   uv.setXY(j*breite+i,3*i/spalten,weg/.24)
  }
 }
 // Erste und letzte Spalte sind dieselbe Stelle des Stoffs.
 for(let n=0;n<uv.count;n+=breite){
  const m=V(0,0,0).fromBufferAttribute(normal,n).add(V(0,0,0).fromBufferAttribute(normal,n+spalten)).normalize();
  for(const k of [n,n+spalten])normal.setXYZ(k,m.x,m.y,m.z)
 }
 // Leinwandbindung mit ungleich dicken Fäden, Knitter, Webstreifen neben dem Saum und ein Abdruck von Mehl links vorn, wo der Laib
 // aufdrückt. Alles aus dem Gewebe gerechnet, ohne weitere Karte.
 tuch.material.customProgramCacheKey=()=>'tragetuch';
 tuch.material.onBeforeCompile=s=>{
  laibOrt(s);
  s.fragmentShader='varying vec3 teig;\n'+FASSADE+laibRelief+`
 float knitter(vec2 p){
  float a=1.-abs(2.*fn(p*vec2(5.,4.)+4.)-1.),b=1.-abs(2.*fn(p*vec2(15.,8.)+vec2(p.y*5.,9.))-1.);
  return .006*a*a*a+.003*b*b*b;
 }
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 stoff=vMapUv*.24,faden=stoff/.0026;
  float nah=1.-smoothstep(.35,.8,max(fwidth(faden.x),fwidth(faden.y)));
  float kette=fn(vec2(floor(faden.x)*3.7,stoff.y*38.)),schuss=fn(vec2(stoff.x*38.,floor(faden.y)*3.7+50.));
  vec2 rund=abs(fract(faden)-.5)*2.;
  float oben=mod(floor(faden.x)+floor(faden.y),2.),luecke=mix(rund.x,rund.y,oben);
  diffuseColor.rgb*=mix(1.,(.62+.38*kette+.34*schuss)*(1.16-.55*luecke*luecke),nah)*(.86+.28*fn(vMapUv*5.));
  diffuseColor.rgb*=.74+.42*smoothstep(.0008,.008,knitter(vMapUv));
  float mehl=1.-smoothstep(.3,1.,length((vMapUv-vec2(2.2,.21))/vec2(.32,.17)));
  mehl*=smoothstep(.30,.72,.55*fn(vMapUv*19.)+.45*fn(vMapUv*110.));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.84,.64)*vColor.r/2.9,.5*mehl);
  float kruemel=smoothstep(.80,.86,fn(vMapUv*52.+3.))*smoothstep(.45,.7,fn(vMapUv*4.+1.));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.19,.07)*vColor.r/3.,.8*kruemel);
  float streifen=abs(stoff.y-.0175),weich=fwidth(streifen)+.0003;
  diffuseColor.rgb*=mix(vec3(1.),vec3(.50,.17,.11)*(.8+.5*kette),1.-smoothstep(.0016-weich,.0016+weich,streifen));`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  normal=relief(normal,-vViewPosition,vec3(knitter(vMapUv),knitter(vMapUv+dFdx(vMapUv)),knitter(vMapUv+dFdy(vMapUv))),faceDirection);`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.99,.88,smoothstep(.12,.25,sampledDiffuseColor.g));')
 };
 return tuch
}
// Aus einer Armlänge zeigt das Farbgitter des Brots Schlieren. Die Kruste wird deshalb je Bildpunkt gerechnet, in Metern des
// Brots und mit denselben Schnitten wie in tragebrot(). Agnes' Brot behält seinen Stoff.
function tragekruste(vorlage){
 const m=vorlage.clone(),z=x=>x.toFixed(4);
 m.bumpMap=null;
 m.customProgramCacheKey=()=>'tragekruste';
 m.onBeforeCompile=s=>{
  laibOrt(s);
  s.fragmentShader='varying vec3 teig;\n'+FASSADE+laibRelief+`
 // x ist die Lage im Schnitt (-1 am Grat, 1 am Auslauf), y die Öffnung.
 vec2 schnittlage(vec2 o,float winkel){
  vec2 nah=vec2(9.,0.);
  o.x+=.005*(fn(o*vec2(30.,60.))-.5)+.0024*(fn(o*210.)-.5);
${laibSchnitte.map(([x,b,q,t,l])=>`  {float s=(winkel-(${z(t)}))/${z(l)},w=pow(max(0.,1.-s*s),.7),e=(o.x-(${z(x)})-${z(q)}*o.y)/(${z(b)}*max(w,.02));if(w>.02&&abs(e)<abs(nah.x))nah=vec2(e,w);}`).join('\n')}
  return nah;
 }
 float poren(vec2 o){float a=fn(o*vec2(230.,150.)),b=fn(o*vec2(520.,410.)+7.);return smoothstep(.60,.86,a)+.6*smoothstep(.62,.9,b);}
 float hoehe(vec2 o,float krume){return mix(.0011*fn(o*95.)+.0007*fn(o*260.),-.0007*poren(o)+.0004*fn(o*vec2(330.,90.)),krume);}
`+s.fragmentShader.replace('#include <color_fragment>',`
  vec2 o=teig.xy-vec2(.01,0.);
  float r=pow(max(.0001,1.-o.x*o.x/.021316),.395),winkel=asin(clamp(o.y/(.094*r),-1.,1.));
  vec2 lage=schnittlage(o,winkel);
  float offen=smoothstep(.05,.3,lage.y),schnitt=offen*smoothstep(-1.06,-.92,lage.x)*(1.-smoothstep(.45,1.12,lage.x+.5*(fn(o*140.)-.5)));
  float grat=offen*smoothstep(-1.75,-1.12,lage.x)*(1.-smoothstep(-1.02,-.9,lage.x));
  float wolke=fn(o*34.+7.),fein=fn(o*170.),korn=fn(o*620.);
  float hoch=clamp((teig.z-.032)/.078,0.,1.);
  vec3 kruste=mix(vec3(.17,.045,.012),vec3(.60,.27,.066),clamp(.12+.6*wolke+.4*fein-.22*hoch,0.,1.));
  float mehl=smoothstep(.45,.95,fn(o*vec2(46.,30.)+3.)*.75+korn*.2+.08*hoch)*.6;
  kruste=mix(kruste,vec3(.80,.66,.45),mehl*(1.-grat))*(.82+.3*korn);
  kruste*=mix(vec3(1.),vec3(.34,.20,.14),grat*(.55+.5*fein));
  vec2 b=o-vec2(.082,.046);b+=.007*vec2(fn(o*120.)-.5,fn(o*120.+9.)-.5);
  float blase=(1.-smoothstep(.15,1.,length(b*vec2(1.,1.5))/.0105))*(.7+.5*fein);
  kruste=mix(kruste,vec3(.085,.026,.010),clamp(.85*blase,0.,1.));
  vec3 krume=mix(vec3(.93,.63,.29),vec3(.66,.31,.085),smoothstep(-.1,.95,lage.x+.7*(fn(o*85.)-.5)));
  krume*=(1.-.42*min(1.,poren(o)))*(.84+.3*fn(o*vec2(300.,70.)))*mix(.36,1.,smoothstep(-1.,-.45,lage.x));
  diffuseColor.rgb=mix(kruste,krume,schnitt)*vColor.r;`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  normal=relief(normal,-vViewPosition,vec3(hoehe(o,schnitt),hoehe(o+dFdx(o),schnitt),hoehe(o+dFdy(o),schnitt)),faceDirection);`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.52+.22*fein,.95,mehl*2.),.92,max(schnitt,blase));')
 };
 return m
}
// Die linke Hand greift von der Seite unter das Bündel, der Daumen liegt oben auf dem Leinen.
function tragehand(){
 const root=new T.Group(),haut=new T.MeshStandardMaterial({color:0xc48f70,vertexColors:true,roughness:.62});haut.onBeforeCompile=hautlicht;
 const hand=new T.Mesh(fingers(),haut);hand.morphTargetInfluences[0]=.95;
 const greif=V(.42,-.30,-.8).normalize(),innen=V(.62,.72,.3),x=innen.addScaledVector(greif,-innen.dot(greif)).normalize().negate(),y=greif.clone().negate();
 hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)));
 const stoff=new T.MeshStandardMaterial({map:wool,normalMap:linen,normalScale:new T.Vector2(1.2,1.2),roughness:.98,side:T.DoubleSide,color:C(0xcabfa4).multiplyScalar(1.7)});
 const profil=[[.034,0],[.047,-.004],[.050,.006],[.049,.030],[.046,.034],[.050,.09],[.056,.18],[.062,.30]].map(([r,y])=>new T.Vector2(r,y));
 const form=new T.LatheGeometry(profil,26),p=form.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=Math.atan2(z,x),f=1+(y>.035?.05:.012)*sin(3*w+y*46)+.02*sin(5*w-y*31);p.setXYZ(i,x*f,y,z*f)}
 form.computeVertexNormals();form.attributes.uv.array.forEach((v,i,a)=>{a[i]=v*(i%2?5:4)});
 const arm=new T.Mesh(form,stoff);arm.quaternion.setFromUnitVectors(V(0,1,0),V(-.42,-.72,.55).normalize());arm.position.copy(y).multiplyScalar(-.012);
 root.add(hand,arm);root.position.set(-.174,-.063,.082);
 return root
}
function bereiteTragelaib(vorlage){
 if(!vorlage)return;
 const root=group(scene),lage=group(root),brot=vorlage.children[0].clone();
 brot.geometry=tragebrot(brot.geometry);brot.material=tragekruste(brot.material);
 const tuch=tragetuch(brot);
 const buendel=group(lage);buendel.rotation.x=laibNeigung;lage.add(tragehand());
 for(const m of [brot,tuch]){m.castShadow=false;m.position.set(-.01,0,-.102);buendel.add(m)}
 root.traverse(o=>{o.frustumCulled=false;if(o.isMesh)o.receiveShadow=true});
 root.visible=false;tragelaib={root,lage,brot,tuch,q:1.16,von:1.16,ziel:null,zeit:0}
}
// Läuft nach der Kamera und den Anzeigen. q ist die Höhe des Laibs im Bild, 0 oben, 1 am unteren Rand.
function trageLaib(dt){
 const l=tragelaib;if(!l)return;
 l.root.visible=stage===1&&!direct&&!film&&!cleanView;
 if(!l.root.visible){l.q=1.16;l.ziel=null;return}
 const ziel=!$('words').hidden||$('tip').textContent?1.16:!$('use').hidden||$('questScroll')?.95:.9;
 if(ziel!==l.ziel){l.dauer=l.ziel===null?.38:.18;l.von=l.q;l.ziel=ziel;l.zeit=0}
 l.zeit+=dt;l.q=still.matches?ziel:T.MathUtils.lerp(l.von,ziel,sanft(l.zeit/l.dauer));
 // Auf breiten Tastbildschirmen reicht die Aktionstaste bis an die Kruste.
 if(mobile&&!$('use').hidden)l.q=Math.max(l.q,.95);
 // Alles wird zum Auge hin verkleinert. Das Bild bleibt gleich, aber keine Wand kommt so nah.
 const W=innerWidth,Hb=innerHeight,f=Hb/(2*Math.tan(cam.fov*pi/360)),d=.292*f/Math.min(.39*Hb,.36*W),k=.102/d;
 const hub=still.matches?0:-.005*sin(stepClock*tau-.45)*Math.min(vel.length()/2,1);
 l.lage.position.set(Math.min(.22*W,.52*Hb)*d/f,(.5-l.q)*Hb*d/f+hub,-d);
 l.root.position.copy(cam.position);l.root.quaternion.copy(cam.quaternion);l.root.scale.setScalar(k);
}
function bereiteWege(){
 const freiCache=new Map(),h=.52;
 function frei(x,z){
  const key=x*1024+z;
  if(!freiCache.has(key))freiCache.set(key,!intersects(h*x,h*z,.334));
  return freiCache.get(key)
 }
 function directPath(a,b,r=.25){
  const n=Math.ceil(dist(b[0]-a[0],b[1]-a[1])/.169);
  for(let i=0;i<=n;i++)if(intersects(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,r))return false;
  return true
 }
 function plan(a,b){
  if(directPath(a,b))return [a,b];
  let open=[],cost=new Map();
  function add(x,z,q,g){
   if(!frei(x,z))return;
   const key=x*1024+z;if(cost.has(key)&&cost.get(key)<=g)return;
   cost.set(key,g);
   const p=[x*h,z*h],d=dist(p[0]-b[0],p[1]-b[1]);
   open.push({x,z,p,g,q,d,score:g+d})
  }
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   let x=Math.round(a[0]/h)+i,z=Math.round(a[1]/h)+j,p=[x*h,z*h];
   if(directPath(a,p))add(x,z,null,dist(p[0]-a[0],p[1]-a[1]))
  }
  for(let n=0;open.length&&n<2300;n++){
   let at=0;
   for(let i=1;i<open.length;i++)if(open[i].score<open[at].score)at=i;
   const c=open[at];open[at]=open[open.length-1];open.pop();
   if(c.d<.82&&directPath(c.p,b)){
    const nodes=[b];
    for(let v=c;v;v=v.q)nodes.unshift(v.p);
    let list=[a];
    while(nodes.length){
     let next=nodes.length-1;
     while(next>0&&!directPath(list[list.length-1],nodes[next]))next--;
     list.push(nodes[next]);nodes.splice(0,next+1)
    }
    return list
   }
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    if(!i&&!j||i&&j&&(!frei(c.x+i,c.z)||!frei(c.x,c.z+j)))continue;
    add(c.x+i,c.z+j,c,c.g+(i&&j?1.414:1)*h)
   }
  }
  return null
 }
 for(let pair=0;pair<3;pair++){
  let first=villagers[pair*2],second=villagers[pair*2+1];
  for(let v of [first,second]){
   const path=v.path;
   const safe=path.slice(1).every((p,k)=>directPath(path[k],p));
   v.touren=[safe?path:plan(path[0],path[path.length-1])||path]
  }
  for(let i=1;i<4;i++){
   let [x,z]=besuche[pair][i],ok=false;
   for(let [a,b] of [[0,0],[.6,0],[-.6,0],[0,.7],[0,-.8],[1,1],[-1,-1]]){
    const shift=pair===0?-1:1;
    let u=[x+a+shift*.725,z+b],v=[x+a-shift*.725,z+b];
    if(!directPath(u,v,.39))continue;
    let A=plan(first.person[3],u),B=plan(second.person[3],v);
    if(!A||!B)continue;
    first.touren.push(A);second.touren.push(B);ok=true;break
   }
   if(!ok){first.touren.push(first.path);second.touren.push(second.path)}
  }
 }
 const goods=[0,1,2].map(handstueck);
 bereiteTragelaib(goods[0]);
 for(const v of villagers){
  v.touren=v.touren.map(p=>{
   const lengths=p.slice(1).map(([x,z],k)=>dist(x-p[k][0],z-p[k][1]));
   return {p,lengths,total:lengths.reduce((a,b)=>a+b,0)}
  });
  const gift=group(v.arms[0].elbow,0,-.282,.051);
  gift.add(goods[v.i<2?0:v.i<4?1:2].clone());
  gift.visible=false;v.gift=gift
 }
}
function weg(o,phase,round){
 const route=o.touren[round%o.touren.length],{p,lengths,total}=route;
 const rev=phase>=59,meet=phase>=32&&!rev;
 const duration=Math.min(31,total/(1.19+.078*sin(o.i*1.35+round))+.81);
 const at=rev?phase-59:phase-32+duration,walking=at>=0&&at<duration;
 let [x,z]=meet?p[p.length-1]:p[0],a=o.person[meet?6:4]*pi/180;
 let travel=0,pace=0;
 if(walking){
  let v=clamp((at-.36)/(duration-.81),0,1);
  const s=Math.min(.126,.19/(duration-.81));
  let u=(v<s?v*v/(2*s):v>1-s?1-s-(1-v)**2/(2*s):v-s/2)/(1-s);
  travel=clamp(u,0,1)*total;
  pace=clamp(Math.min(travel,total-travel)/.31,0,1);pace*=pace*(3-2*pace);
  let d=rev?total-travel:travel,j=0;
  while(j<lengths.length-1&&d>lengths[j])d-=lengths[j++];
  const [u0,v0]=p[j],[u1,v1]=p[j+1],f=clamp(d/(lengths[j]||1),0,1);
  x=u0+f*(u1-u0);z=v0+f*(v1-v0);
  let sign=rev?-1:1;
  a=v>=1?o.person[rev?4:6]*pi/180:Math.atan2(sign*(u1-u0),sign*(v1-v0))
 }
 return {x,z,a,walking,travel,pace}
}
function beiseite(o,x,z,dt){
 // Do not move an actor's scripted route. Blend a sideways step around the player's space.
 o.shift??=new T.Vector2();
 let dx=x-player.x,dz=z-player.z,d=dist(dx,dz),u=0,v=0;
 if(d<1.04&&!direct){
  let sign=Math.sign(dx*cos(o.angle)-dz*sin(o.angle))||1;
  if(d>.88||!o.avoid)o.avoid=sign;
  for(let j of [o.avoid,-o.avoid]){
   let f=j*.68*clamp((1.04-d)/.63,0,1);
   if(!intersects(x+f*cos(o.angle),z-f*sin(o.angle),.27)){u=f*cos(o.angle);v=-f*sin(o.angle);break}
  }
 }else o.avoid=0;
 o.shift.lerp(new T.Vector2(u,v),1-Math.exp(-dt*12));
 if(intersects(x+o.shift.x,z+o.shift.y,.232))o.shift.set(0,0);
 return [x+o.shift.x,z+o.shift.y]
}
export {arbeitsgeraet,beiseite,bereiteWege,trageLaib,tragelaib,wartezeit,weg};
