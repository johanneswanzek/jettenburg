'use strict';
// Hunde, Katzen, Gänse, Schweine und der Zugochse: Zeichnen in je einem Aufruf und eigenes Verhalten. Wichtige Namen: baueTiere, belebeTiere, treibe, tiere.
import {T,H,V,clamp,cos,dist,onRoad,scene,sin,small,tau} from './welt.js';
import {qualityLevel} from './licht.js';
import {klangAn,klangzufall} from './klang.js';
import {still} from './regie.js';
import {TIERE,tierform} from './tierform.js';
const tiere=[],netze={};
// Eigene Zufallsfolge, damit das Dorf stehen bleibt, wie es steht.
let saat=4711;const zufall=()=>((saat=Math.imul(saat,1664525)+1013904223>>>0)/4294967296);
// tempo: Gang und Lauf in m/s. schritt: Bogenmaß je Meter. r: Platzbedarf. scheu: Abstand, ab dem es ausweicht.
const ART={
 hund:{tempo:[1.1,4.2],schritt:9.5,r:.3,scheu:0,sicht:62},
 katze:{tempo:[.7,4.6],schritt:17,r:.16,scheu:2.6,sicht:42},
 gans:{tempo:[.5,1.7],schritt:16,r:.2,scheu:1.9,sicht:58},
 schwein:{tempo:[.55,2.9],schritt:9,r:.36,scheu:1.3,sicht:62},
 ochse:{tempo:[.75,.75],schritt:3.6,r:.6,scheu:0,sicht:74}
};
// Rudel und Einzelgänger: [Art, x, z, Zahl]. Den freien Platz sucht baueTiere.
const STELLEN=[['hund',-44,-26,1],['hund',62,30,1],['hund',150,62,1],['hund',-92,12,1],['hund',30,168,1],['hund',98,-96,1],
 ['katze',-24,20,1],['katze',-70,-34,1],['katze',74,88,1],['katze',138,-52,1],['katze',-22,82,1],['katze',50,128,1],['katze',172,96,1],['katze',-56,206,1],
 ['gans',-112,20,5],['gans',34,142,5],['gans',112,-6,4],['schwein',-60,-84,2],['schwein',92,98,2],['schwein',64,250,2],['schwein',176,150,2],['ochse',0,0,1]];
const GELENKE=`
attribute vec3 gelenk;attribute vec2 knie;attribute vec4 regung;attribute vec2 haltung;varying vec3 fellort;varying float vFleck;
void neige(inout vec3 p,inout vec3 n,vec2 um,float w){float c=cos(w),s=sin(w);p.yz-=um;p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c)+um;n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c);}
void drehe(inout vec3 p,inout vec3 n,vec2 um,float w){float c=cos(w),s=sin(w);p.z-=um.y;p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c);p.z+=um.y;n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c);}
// regung: Schrittphase, Gang (0 bis 1, Lauf bis 2), Kopfneigung, Schwanz. haltung: Kopfdrehung, Sitzen.
void bewege(inout vec3 p,inout vec3 n){
 float glied=gelenk.x,gang=regung.y,sitz=haltung.y;
 if(glied>.5&&glied<4.5){
  float hinten=step(2.5,glied),links=mod(glied,2.);
  float phase=regung.x+3.14159*(ZWEIBEIN>0.?links:abs(links-hinten)+.25*hinten);
  float schwung=sin(phase),hebt=max(0.,cos(phase));
  if(p.y<knie.x)neige(p,n,knie,gang*hebt*(hinten>.5?.75:.95)*BEUGE+sitz*hinten*1.75);
  neige(p,n,gelenk.yz,-schwung*gang*SCHWUNG-sitz*(hinten>.5?1.05:0.));
 }else if(glied>5.5){drehe(p,n,gelenk.yz,regung.w);neige(p,n,gelenk.yz,sitz*.35);}
 else if(glied>4.5){drehe(p,n,gelenk.yz,haltung.x);neige(p,n,gelenk.yz,regung.z);}
 // Im Sitzen richtet sich der Rumpf um die Hüfte auf, die Vorderbeine bleiben senkrecht.
 vec2 huefte=vec2(HUEFTE);
 if(glied<.5||glied>4.5)neige(p,n,huefte,-sitz*.62);
 else if(glied<2.5&&ZWEIBEIN<.5){vec2 o=gelenk.yz-huefte;float w=-sitz*.62,c=cos(w),s=sin(w);p.yz+=sitz>0.?vec2(o.x*c-o.y*s,o.x*s+o.y*c)-o:vec2(0.);}
 p.y-=sitz*SITZTIEF;
 p.y+=gang*WIPPE*abs(sin(regung.x));
 if(glied<.5||glied>4.5)p.x+=ZWEIBEIN*gang*.022*sin(regung.x);
}`;
// SCHWUNG und BEUGE: Weite der Beine. HUEFTE: Drehpunkt beim Sitzen. SITZTIEF: So weit sinkt der Leib dabei.
const MASSE={hund:[.52,.9,'.47,-.22',.235,.018],katze:[.6,1.,'.22,-.13',.115,.008],gans:[.5,.8,'.25,0.',0,.006],schwein:[.42,.8,'.44,-.36',0,.01],ochse:[.36,.7,'.92,-.62',0,.012]};
function tierStoff(art,Bau,extra){
 const m=new Bau(extra),[schwung,beuge,huefte,tief,wippe]=MASSE[art];
 const kopf=`#define SCHWUNG ${schwung.toFixed(3)}\n#define BEUGE ${beuge.toFixed(3)}\n#define HUEFTE ${huefte}\n#define SITZTIEF ${tief.toFixed(3)}\n#define WIPPE ${wippe.toFixed(4)}\n#define ZWEIBEIN ${art==='gans'?'1.':'0.'}\n`+GELENKE;
 m.onBeforeCompile=s=>{
  s.vertexShader=kopf+'\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n{vec3 leer=vec3(0.,1.,0.);bewege(transformed,leer);}fellort=position;vFleck=instanceMatrix[1].y*97.;')
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n{vec3 leer=position;bewege(leer,objectNormal);}');
  if(Bau!==T.MeshStandardMaterial)return;
  // Fell und Federn: Strähnen entlang des Körpers, fein nur aus der Nähe.
  const feder=art==='gans';
  s.fragmentShader=`varying vec3 fellort;varying float vFleck;
  float tierkorn(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z*7.);}
  float tierrausch(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(mix(tierkorn(i),tierkorn(i+vec3(1,0,0)),f.x),mix(tierkorn(i+vec3(0,1,0)),tierkorn(i+vec3(1,1,0)),f.x),f.y),mix(mix(tierkorn(i+vec3(0,0,1)),tierkorn(i+vec3(1,0,1)),f.x),mix(tierkorn(i+vec3(0,1,1)),tierkorn(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fell(vec3 p){return ${feder?'.6*tierrausch(p*vec3(60.,60.,26.))+.4*tierrausch(p*vec3(140.,140.,50.))':'.55*tierrausch(p*vec3(110.,70.,34.))+.45*tierrausch(p*vec3(240.,150.,60.))'};}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float fellnah=1.-smoothstep(.3,1.2,length(fwidth(fellort))*110.),fellwert=mix(.5,fell(fellort),fellnah);
  diffuseColor.rgb*=(.5+fellwert)*(.72+.56*tierrausch(fellort*vec3(23.,23.,11.)));
  ${feder?'':'diffuseColor.rgb*=mix(1.,.52,smoothstep(.56,.7,tierrausch(fellort*vec3(5.,7.,6.)+vFleck)));'}
  // Der Bauch liegt im eigenen Schatten.
  diffuseColor.rgb*=mix(.72,1.,smoothstep(-.7,.2,normalize(vNormal).y));`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {vec3 px=dFdx(-vViewPosition),pz=dFdy(-vViewPosition),r1=cross(pz,normal),r2=cross(normal,px);float det=dot(px,r1),tiefe=.0035*fellnah;
   vec2 stufe=vec2(fell(fellort+dFdx(fellort)),fell(fellort+dFdy(fellort)))-fellwert;stufe*=tiefe;
   if(fellnah>.01)normal=normalize(abs(det)*normal-sign(det)*(stufe.x*r1+stufe.y*r2));}`)
 };
 m.customProgramCacheKey=()=>'tier-'+art+Bau.name;return m
}
// `frei(x,z,r)`: keine Wand, kein Mensch.
let tierFrei=()=>true;
function baueTiere({frei}){
 tierFrei=frei;
 for(const [art,x,z,zahl] of STELLEN){
  let ort={x,z};
  for(let n=0;n<500;n++){const a=n*2.4,r=Math.sqrt(n)*.6,p={x:x+r*sin(a),z:z+r*cos(a)};if(tierFrei(p.x,p.z,1.1)&&(art==='hund'||!onRoad(p.x,p.z,.3))){ort=p;break}}
  const rudel=[];
  for(let k=0;k<zahl;k++){
   const {gross:[g0,g1],toene}=TIERE[art],a=k*2.4;
   const o={art,x:ort.x+.55*Math.sqrt(k)*sin(a),z:ort.z+.55*Math.sqrt(k)*cos(a),heim:ort,rudel,k,gross:g0+(g1-g0)*zufall(),ton:new T.Color(toene[(tiere.length*5+k)%toene.length]),
    blick:zufall()*tau,phase:zufall()*tau,gang:0,kopf:0,dreh:0,schwanz:0,sitz:0,warte:zufall()*6,ziel:null,tempo:0,uhr:zufall()*50,laut:zufall()*20,zug:null,da:art!=='ochse'};
   rudel.push(o);tiere.push(o)
  }
 }
 for(const art in ART){
  const n=tiere.filter(o=>o.art===art).length,f=tierform(art,small),g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(f.lage,3));g.setAttribute('color',new T.BufferAttribute(f.farbe.map(v=>Math.pow(v,2.2)),3));
  g.setAttribute('gelenk',new T.BufferAttribute(f.gelenk,3));g.setAttribute('knie',new T.BufferAttribute(f.knie,2));g.setIndex(new T.BufferAttribute(f.index,1));g.computeVertexNormals();
  g.setAttribute('regung',new T.InstancedBufferAttribute(new Float32Array(n*4),4));g.setAttribute('haltung',new T.InstancedBufferAttribute(new Float32Array(n*2),2));
  const m=netze[art]=new T.InstancedMesh(g,tierStoff(art,T.MeshStandardMaterial,{vertexColors:true,roughness:.88}),n);
  m.customDepthMaterial=tierStoff(art,T.MeshDepthMaterial,{depthPacking:T.RGBADepthPacking});m.name='tier-'+art;
  m.frustumCulled=false;m.castShadow=m.receiveShadow=true;m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.visible=false;
  // Ein Eintrag vorab, sonst fehlt der Farbwert je Tier im ersten Programm und es wird später neu übersetzt.
  m.setColorAt(0,tiere.find(o=>o.art===art).ton);m.count=0;scene.add(m)
 }
}
const naehere=(o,k,ziel,dt,rate)=>{o[k]+=(ziel-o[k])*(1-Math.exp(-dt*rate))};
// Ein Schritt auf ein Ziel zu. Wahr, sobald es da ist. Vor einer Wand sucht das Tier ein neues Ziel.
function gehe(o,ziel,tempo,dt){
 const dx=ziel.x-o.x,dz=ziel.z-o.z,d=dist(dx,dz);if(d<.12)return true;
 const w=Math.atan2(dx,dz)-o.blick,rest=Math.atan2(sin(w),cos(w));
 o.blick+=clamp(rest,-dt*(3+tempo),dt*(3+tempo));
 const s=Math.min(d,tempo*dt)*clamp(cos(rest)*1.4,.1,1),x=o.x+s*sin(o.blick),z=o.z+s*cos(o.blick),r=ART[o.art].r;
 if(!o.zug&&!tierFrei(x,z,r,o)&&tierFrei(o.x,o.z,r,o)){o.ziel=null;o.warte=.4+zufall();return false}
 o.x=x;o.z=z;o.tempo=s/dt;o.phase+=s*ART[o.art].schritt/o.gross;return d<.25&&!o.zug
}
function platzBei(mitte,weit,r){
 for(let n=0;n<10;n++){const a=zufall()*tau,q=weit*Math.sqrt(zufall()),p={x:mitte.x+q*sin(a),z:mitte.z+q*cos(a)};if(tierFrei(p.x,p.z,r))return p}
 return null
}
function fliehe(o,vor,weit){
 const w=Math.atan2(o.x-vor.x,o.z-vor.z);
 for(const k of [0,.6,-.6,1.2,-1.2]){const p={x:o.x+weit*sin(w+k),z:o.z+weit*cos(w+k)};if(tierFrei(p.x,p.z,ART[o.art].r)&&tierFrei((p.x+o.x)/2,(p.z+o.z)/2,ART[o.art].r))return p}
 return null
}
function tierlaut(o,name,t,pause,staerke=.6,fassung){if(t<o.laut)return;o.laut=t+pause*(1+klangzufall());klangAn(name,{x:o.x,z:o.z,umgebung:true,staerke,fassung})}
function verhalte(o,t,dt,spieler,schnell){
 const a=ART[o.art],d=dist(o.x-spieler.x,o.z-spieler.z),[gang,lauf]=a.tempo;
 o.tempo=0;let kopf=0,sitz=0,schwanz=0,dreh=.35*sin(o.uhr*.37)*sin(o.uhr*.13);
 if(o.zug){
  const z=o.zug,ziel=z.punkte[z.i];
  if(gehe(o,ziel,z.tempo,dt)||dist(ziel.x-o.x,ziel.z-o.z)<Math.max(.5,z.tempo*.3)){if(++z.i>=z.punkte.length){o.zug=null;o.warte=2;o.ziel=null;z.fertig?.(o)}}
  dreh*=.3
 }else if(a.scheu&&d<a.scheu*(schnell?1.8:1)&&!(o.flucht>0)){
  // Gänse zischen erst mit langem Hals, dann weichen sie.
  o.flucht=o.art==='gans'?1.5:1.8;o.ziel=fliehe(o,spieler,o.art==='gans'?2.2:4.5)
 }else if(o.flucht>0){
  o.flucht-=dt;if(o.ziel)gehe(o,o.ziel,o.art==='gans'?gang*2:lauf*.8,dt);
  if(o.art==='gans'){kopf=.75;tierlaut(o,'Gans',t,6,.6,2)}
  if(o.flucht<=0){o.ziel=null;o.warte=1+zufall()*2;if(dist(o.x-o.heim.x,o.z-o.heim.z)>9)o.ziel=o.heim}
 }else if(o.art==='hund'&&d<9&&t>(o.muede||0)&&!o.ziel){
  // Ein Hund kommt gucken, setzt sich hin, begleitet ein Stück und verliert dann die Lust.
  o.seit??=t;if(t-o.seit>16){o.muede=t+45;o.seit=undefined;o.ziel=o.heim}
  else if(d>1.9)gehe(o,spieler,d>4?lauf*.6:gang*1.3,dt);
  else sitz=1;
  const w=Math.atan2(spieler.x-o.x,spieler.z-o.z)-o.blick;dreh=clamp(Math.atan2(sin(w),cos(w)),-.9,.9);kopf=-.3*sitz;schwanz=.7*sin(t*13);
  if(o.seit===t)tierlaut(o,'Hund',t,20)
 }else if(o.warte>0){
  o.warte-=dt;
  if(o.art==='gans'||o.art==='schwein'){const auf=sin(o.uhr*.5+o.k)>.55?1:0;kopf=(o.art==='gans'?1.95:.62)*(1-auf)+.06*sin(o.uhr*6)}
  else sitz=o.ruht?1:0;
  if(o.art==='katze')schwanz=.5*sin(o.uhr*1.3);else if(o.art==='schwein')schwanz=.6*sin(o.uhr*5)
 }else{
  o.seit=undefined;
  if(!o.ziel){
   const mitte=o.k?o.rudel[0]:o.heim;
   o.ziel=platzBei(mitte,o.k?1.7:{hund:16,katze:7,gans:6,schwein:5}[o.art]||3,a.r);if(!o.ziel)o.warte=2
  }else if(gehe(o,o.ziel,o.k&&dist(o.rudel[0].x-o.x,o.rudel[0].z-o.z)>3?gang*1.8:gang,dt)){
   o.ziel=null;o.ruht=zufall()<.6;o.warte=(o.art==='katze'?10:o.art==='hund'?7:4)*(.6+zufall())
  }
  if(o.art==='schwein')tierlaut(o,'Schwein',t,14,.5);else if(o.art==='gans'&&!o.k)tierlaut(o,'Gans',t,24,.45,Math.floor(klangzufall()*2))
 }
 // Mit reduzierter Bewegung bleiben Kopf und Schwanz ruhig, gegangen wird weiter.
 const ruhig=still.matches;
 naehere(o,'gang',o.tempo>.02?clamp(o.tempo/(gang*1.2),.55,1.5):0,dt,10);naehere(o,'kopf',kopf,dt,5);naehere(o,'dreh',ruhig?0:dreh,dt,4);naehere(o,'schwanz',ruhig?0:schwanz,dt,14);naehere(o,'sitz',o.art==='hund'||o.art==='katze'?sitz*Number(o.tempo<.02):0,dt,5)
}
const tierLage=new T.Matrix4(),dreh=new T.Quaternion(),hoch=V(0,1,0),tierOrt=V(),mass=V(),kipp=new T.Quaternion(),quer=V();
function belebeTiere(t,dt,spieler,schnell){
 const weit=qualityLevel?.7:1;
 for(const art in netze)netze[art].count=0;
 for(const o of tiere){
  if(!o.da)continue;
  o.uhr+=dt;const d=dist(o.x-spieler.x,o.z-spieler.z);
  // Weit weg genügt Stillstand: Niemand sieht die Tiere, und jedes kennt seinen Hof.
  if(d<100||o.zug)verhalte(o,t,dt,spieler,schnell);
  if(d>ART[o.art].sicht*weit)continue;
  const m=netze[o.art],i=m.count++,{regung,haltung}=m.geometry.attributes,l=.4*o.gross,s=sin(o.blick),c=cos(o.blick);
  tierOrt.set(o.x,H(o.x,o.z),o.z);mass.setScalar(o.gross);
  dreh.setFromAxisAngle(hoch,o.blick);kipp.setFromAxisAngle(quer.set(1,0,0),Math.atan2(H(o.x-l*s,o.z-l*c)-H(o.x+l*s,o.z+l*c),2*l));dreh.multiply(kipp);
  m.setMatrixAt(i,tierLage.compose(tierOrt,dreh,mass));m.setColorAt(i,o.ton);
  regung.setXYZW(i,o.phase%tau,o.gang,o.kopf,o.schwanz);haltung.setXY(i,o.dreh,o.sitz)
 }
 for(const art in netze){
  const m=netze[art];m.visible=m.count>0;if(!m.visible)continue;
  m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=m.geometry.attributes.regung.needsUpdate=m.geometry.attributes.haltung.needsUpdate=true
 }
}
// Schickt Tiere auf einen Weg, für Ereignisse. `punkte` ist eine Liste {x,z}, `fertig(o)` ruft das Tier am Ende.
function treibe(o,punkte,tempo,fertig){o.zug={punkte,i:0,tempo,fertig};o.flucht=0}
export {baueTiere,belebeTiere,tiere,treibe};
