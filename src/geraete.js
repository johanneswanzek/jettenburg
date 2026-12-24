'use strict';
// Was die Bewohner bei der Arbeit in den Händen halten und was an ihrem Platz steht, dazu der Ochsenkarren. Wichtige Namen: baueGeraete, nimmFormen, beginneGeraete, haltGeraet, zeigePlatz, zeigeKarren, fertigGeraete, PLATZDING.
import {H,T,V,scene,small} from './welt.js';
import {zeitIm} from './arbeitshaltung.js';
import {griffOrt} from './schritte.js';
// Je Gerät ein InstancedMesh, das jedes Bild neu gefüllt wird. Ohne Eintrag kostet es keinen Aufruf.
const geraeteNetze={},PLAETZE_JE_GERAET=10;
// Werkzeug aus einfachen Körpern, die Farben sitzen in den Ecken. Der Stiel läuft entlang y, sein unteres Ende liegt im Ursprung.
const HOLZ=0x8a6a45,HOLZHELL=0xc6a878,EISEN=0x55565a,TUCHWEISS=0xe6dcc4,WOLLE=0xd9cfb8,RINDE=0x5a4330;
const rund=(r,l,farbe,x=0,y=0,z=0,rx=0,rz=0,r2=r)=>[new T.CylinderGeometry(r2,r,l,r>.04?small?10:20:small?6:9),farbe,x,y,z,rx,rz];
const quader=(b,h,t,farbe,x=0,y=0,z=0,rx=0,rz=0)=>[new T.BoxGeometry(b,h,t),farbe,x,y,z,rx,rz];
const kugel=(r,farbe,x,y,z,s=1)=>[new T.SphereGeometry(r,small?7:10,small?5:8).scale(1,s,1),farbe,x,y,z,0,0];
const BAU={
 axt:()=>[rund(.016,.78,HOLZ,0,.39,0),quader(.028,.075,.10,EISEN,0,.72,.03),quader(.014,.12,.07,EISEN,0,.72,.11)],
 harke:()=>[rund(.013,1.62,HOLZ,0,.81,0),quader(.56,.03,.035,HOLZ,0,.01,0),...Array.from({length:8},(_,k)=>rund(.006,.10,HOLZHELL,-.245+k*.07,0,-.055,Math.PI/2,0,.003))],
 hammer:()=>[rund(.013,.33,HOLZ,0,.10,0),quader(.045,.055,.15,HOLZHELL,0,.27,0)],
 spindel:()=>[rund(.002,.34,WOLLE,0,.33,0),rund(.005,.26,HOLZ,0,.10,0),kugel(.032,WOLLE,0,.12,0,1.5),rund(.034,.012,HOLZHELL,0,.03,0)],
 rocken:()=>[rund(.010,.95,HOLZ,0,.10,0),kugel(.075,WOLLE,0,.52,0,1.9)],
 klotz:()=>[rund(.25,.44,RINDE,0,.22,0,0,0,.235),rund(.225,.012,HOLZHELL,0,.444,0),rund(.055,.30,RINDE,0,.60,0),rund(.05,.006,HOLZHELL,0,.752,0)],
 leinen:()=>{const g=new T.PlaneGeometry(.62,.54,10,8),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i)-.27;p.setXYZ(i,x*(1+.05*y),y-.05*Math.sin(Math.PI*(x/.62+.5)),.035*Math.sin(x*19+y*3)*(-y+.12))}return [[g,TUCHWEISS,0,0,0,0,0]]}
};
function verschweisse(teile){
 const ort=[],nor=[],ton=[],index=[],f=new T.Color(),m=new T.Matrix4();
 for(const [g,farbe,x,y,z,rx,rz] of teile){
  g.applyMatrix4(m.makeRotationFromEuler(new T.Euler(rx,0,rz)).setPosition(x,y,z));g.computeVertexNormals();
  const ab=ort.length/3,p=g.attributes.position;f.set(farbe);
  for(let i=0;i<p.count;i++){const korn=.88+.24*Math.abs(Math.sin(i*12.9898+x*78.2)*43758.5%1);ton.push(f.r*korn,f.g*korn,f.b*korn)}
  ort.push(...p.array);nor.push(...g.attributes.normal.array);for(const i of g.index.array)index.push(i+ab)
 }
 const g=new T.BufferGeometry();
 for(const [name,werte] of [['position',ort],['normal',nor],['color',ton]])g.setAttribute(name,new T.Float32BufferAttribute(werte,3));
 g.setIndex(index);return g
}
function meldeNetz(name,form,stoff){
 const m=geraeteNetze[name]=new T.InstancedMesh(form,stoff,PLAETZE_JE_GERAET);
 m.name='geraet-'+name;m.count=0;m.visible=false;m.frustumCulled=false;m.castShadow=m.receiveShadow=true;m.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(m)
}
function baueGeraete(){
 const stoff=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide});
 for(const name in BAU)meldeNetz(name,verschweisse(BAU[name]()),stoff)
}
// Diese Dinge gibt es schon aus Blender (dinge.js), ihre Formen kommen erst nach dem Startknopf. Bis dahin fehlen sie.
const AUS_BLENDER=['besen','holzeimer','zuber','schale','bierkrug','getreidesack','sack_liegend','trockengestell','waeschekorb','flechtzaun','wollkorb','weinfass','scheite'];
function nimmFormen(formen,stoff){
 if(geraeteNetze.besen)return;
 for(const name of AUS_BLENDER)meldeNetz(name,formen[name],stoff);
 // Die Räder des Karrens drehen sich: Alles neben der Ladefläche und nah an der Achse gehört zum Rad.
 const g=formen.karren,p=g.attributes.position,rad=i=>Math.abs(p.getZ(i))>.555&&Math.hypot(p.getX(i),p.getY(i)-ACHSE)<.58,teil={rad:[],karren:[]},{array}=g.index;
 for(let i=0;i<array.length;i+=3)teil[rad(array[i])?'rad':'karren'].push(array[i],array[i+1],array[i+2]);
 for(const name in teil){const f=g.clone();f.setIndex(teil[name]);meldeNetz(name,f,stoff)}
}
const ACHSE=.55;
// Was am Arbeitsplatz steht: [Ding, seitlich, nach vorn, Drehung, Höhe]. Das erste ist ein Hindernis mit Radius `weit`.
const PLATZDING={
 holz:{weit:.3,teile:[['klotz',0,.80,0],['scheite',-.95,1.0,.4]]},
 wasser:{weit:.42,teile:[['zuber',0,.86,0]]},
 waesche:{weit:.95,teile:[['trockengestell',0,1.02,0],['waeschekorb',.05,.36,1.5]]},
 flicken:{weit:.8,teile:[['flechtzaun',0,.72,0]]},
 laden:{weit:.35,teile:[['getreidesack',.82,.42,.3],['getreidesack',-.80,.45,1.6],['getreidesack',-1.12,.02,2.4]]},
 spinnen:{weit:0,teile:[['wollkorb',.55,.2,0]]},
 trinken:{weit:0,teile:[]}
};
// Womit jede Arbeit getan wird, und wie das Gerät liegt, solange niemand da ist: [seitlich, nach vorn, Höhe].
const WERKZEUG={holz:['axt'],wasser:['holzeimer'],fegen:['besen'],harken:['harke'],waesche:['leinen'],spinnen:['rocken','spindel'],fuettern:['schale'],flicken:['hammer'],laden:['sack_liegend'],trinken:['bierkrug']};
const LIEGT=new Set(['axt','besen','harke','hammer']),STEHT=new Set(['holzeimer','schale']);
const lageG=new T.Matrix4(),ortG=V(),drehG=new T.Quaternion(),neigG=new T.Quaternion(),massG=V(),xG=V(),yG=V(),zG=V(),links=V(),rechts=V(),eulerG=new T.Euler();
function setzeGeraet(name,m){const n=geraeteNetze[name];if(n&&n.count<PLAETZE_JE_GERAET)n.setMatrixAt(n.count++,m)}
function beginneGeraete(){for(const k in geraeteNetze)geraeteNetze[k].count=0}
function fertigGeraete(){for(const k in geraeteNetze){const n=geraeteNetze[k];n.visible=n.count>0;if(n.visible)n.instanceMatrix.needsUpdate=true}}
function amBoden(name,x,z,blick,mal=1,hoch=0,kipp=0){
 setzeGeraet(name,lageG.compose(ortG.set(x,H(x,z)+hoch,z),drehG.setFromEuler(eulerG.set(kipp,blick,0,'YXZ')),massG.setScalar(mal)))
}
// Alles, was am Platz steht. `inHand`: Jemand arbeitet hier, sein Gerät liegt dann nicht am Boden.
function zeigePlatz(platz,inHand){
 const s=Math.sin(platz.blick),c=Math.cos(platz.blick),bei=(u,v)=>[platz.x+u*c+v*s,platz.z-u*s+v*c];
 if(platz.gebaut)for(const [name,u,v,dreh=0] of PLATZDING[platz.art].teile){const [x,z]=bei(u,v);amBoden(name,x,z,platz.blick+dreh)}
 if(inHand)return;
 for(const name of WERKZEUG[platz.art]||[]){
  const [x,z]=bei(-.62,.1);
  if(LIEGT.has(name))amBoden(name,x,z,platz.blick+.5,1,.03,-Math.PI/2);else if(STEHT.has(name))amBoden(name,x,z,platz.blick,name==='schale'?1.5:1)
 }
}
// Legt das Gerät in die Hände, die belebt() für dieses Bild schon gesetzt hat. `t` ist die Zeit seit Beginn der Haltung.
function haltGeraet(o,art,t){
 griffOrt(o,'RightHand',rechts);griffOrt(o,'LeftHand',links);
 const basis=()=>{xG.set(1,0,0).addScaledVector(yG,-yG.x).normalize();zG.crossVectors(xG,yG);lageG.makeBasis(xG,yG,zG)};
 const setze=(name,von,ab,mal=1)=>{lageG.scale(massG.setScalar(mal));lageG.setPosition(ortG.copy(von).addScaledVector(yG,-ab*mal));lageG.premultiply(o.root.matrixWorld);setzeGeraet(name,lageG)};
 const stiel=(name,ab)=>{yG.subVectors(rechts,links).normalize();basis();setze(name,rechts,ab)};
 const aufrecht=(kipp=0)=>{yG.set(0,Math.cos(kipp),Math.sin(kipp));basis()};
 const mitte=ortG.clone().addVectors(links,rechts).multiplyScalar(.5);
 if(art==='holz')stiel('axt',.40);
 else if(art==='fegen'){yG.subVectors(links,rechts).normalize();basis();setze('besen',rechts,.30)} // Im Modell stehen die Reiser oben.
 else if(art==='harken')stiel('harke',1.40);
 else if(art==='flicken'){aufrecht(-.25-.9*Math.max(0,rechts.y-links.y));setze('hammer',rechts,.02)}
 else if(art==='wasser'){aufrecht(.5*Math.max(0,.75-mitte.y));setze('holzeimer',mitte,.30)}
 else if(art==='fuettern'){aufrecht();setze('schale',links.lerp(mitte,.35),-.01,1.5)}
 else if(art==='trinken'){aufrecht(-1.0*Math.max(0,Math.min(1,(rechts.y-1.12)/.30)));setze('bierkrug',rechts,.08)}
 else if(art==='waesche'){aufrecht();setze('leinen',mitte,0)}
 else if(art==='laden'){const s=zeitIm('heben',t);if(s>.7&&s<4.2){aufrecht();setze('sack_liegend',mitte,.16,.92)}}
 else if(art==='spinnen'){
  aufrecht(.12);setze('rocken',links,.02);
  const w=t*9;yG.set(0,1,0);xG.set(Math.cos(w),0,Math.sin(w));zG.crossVectors(xG,yG);lageG.makeBasis(xG,yG,zG);setze('spindel',rechts,.50)
 }
}
// Ochsenkarren: `k` nennt die Achse {x,z}, die Fahrtrichtung `blick` und den gefahrenen Weg. Vorn liegt bei -x.
function zeigeKarren(k){
 const vorn=1.2,hx=Math.sin(k.blick),hz=Math.cos(k.blick),neigung=Math.atan2(H(k.x+hx*vorn,k.z+hz*vorn)-H(k.x-hx*.6,k.z-hz*.6),vorn+.6);
 lageG.compose(ortG.set(k.x,H(k.x,k.z),k.z),drehG.setFromAxisAngle(yG.set(0,1,0),k.blick+Math.PI/2).multiply(neigG.setFromAxisAngle(zG.set(0,0,1),-neigung)),massG.setScalar(1));
 setzeGeraet('karren',lageG);const wagen=lageG.clone();
 for(const [name,x,z,a] of [['getreidesack',.35,-.25,.2],['getreidesack',.3,.3,1.3],['getreidesack',-.35,.05,2.5]])setzeGeraet(name,lageG.copy(wagen).multiply(new T.Matrix4().makeRotationY(a).setPosition(x,.68,z)));
 const rad=new T.Matrix4().makeTranslation(0,ACHSE,0).multiply(new T.Matrix4().makeRotationZ(k.weg/.55)).multiply(new T.Matrix4().makeTranslation(0,-ACHSE,0));
 setzeGeraet('rad',lageG.copy(wagen).multiply(rad))
}
export {PLATZDING,WERKZEUG,baueGeraete,beginneGeraete,fertigGeraete,haltGeraet,nimmFormen,zeigeKarren,zeigePlatz};
