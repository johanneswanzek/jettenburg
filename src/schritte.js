'use strict';
// Kleidung am Skelett, Gangarten. Wichtige Namen: anziehen, belebt.
import {feineHaende,mitHaenden} from './griffe.js';
import {T,V,cam,clamp,pi,scene,sin,small} from './welt.js';
import {group} from './leben.js';
import {FERN,FEIN,WEIT,HAENGT,holeFeineNetze,saumziele,teilnetz,trachtFuer,trachtnetz,trachtstoff,vergroebert} from './gewand.js';
import {BAHNEN,bahnRichtung,rockfall} from './rockfall.js';
import {SAUM_GRENZE,saumSchritt} from './saum.js';
import {still} from './regie.js';
import {spaeter} from './nachladen.js';
import {haltung,schliesseSpur} from './bewegung.js';
import {trocken} from './luft.js';
// Wuchs und Lage des Kopfes: Augenhöhe der Figuren wie bei Hüten, Kamera und Stationen erwartet.
const AUGENHOEHE={mann:1.622,frau:1.607},KOPF_VOR=.026,AUGE_IM_KOPF=.0665,KREUZ_VOR=.185;
const HAUTTON=[0xdba385,0xba795a,0xc1896c,0xd39872,0xc98d68,0xe5b29a];
// Passanten zeigen ihre Hände im groben Netz, dort wirkt dieselbe Haut heller.
const HANDTON=[0xc08a68,0xae7352,0xb5825f,0xc08a64,0xb98460,0xc89775];
// Alle Angezogenen und die Arten Körper, deren feine Netze schon da sind.
const puppen=[],fein=new Set();
// Die feinen Netze folgen nach dem Startknopf. Bis dahin ist auch von nahem das grobe zu sehen. Jede Person wird einzeln umgezogen, die nächste zuerst, damit nichts ruckelt.
for(const art of ['frau','mann'])spaeter(()=>3,async()=>{
 await holeFeineNetze(art);
 return()=>{fein.add(art);for(const p of puppen)if(p.art===art)zieheFeinAn(p)}
});
function zieheFeinAn(p){spaeter(()=>p.puppet.parent.position.distanceTo(cam.position),async()=>()=>{
 p.nah=trachtnetz(p.art,p.teile,FEIN,p.faust);p.fein=true;
 if(p.rock)p.rock.geometry=saumziele(trachtnetz(p.art,p.rockteile,FEIN));
 p.weit=trachtnetz(p.art,[...p.teile,...p.rockteile,...p.extra?[]:['haende']],WEIT,p.faust);
 // Auch die groben Handstücke entstehen hier und nicht erst beim Weggehen im laufenden Bild.
 if(!p.extra)for(const ding of [p.wer.tool,p.wer.gift])ding.traverse(m=>{if(m.isMesh){tausche(m,true);tausche(m,false)}})
})}
function anziehen(o,id,man,extra){
 const art=man?'mann':'frau',data=GEWAND[art],{teile,farben}=trachtFuer(o,id,man,extra);o.gewand=art;
 const rockteile=extra||man?[]:teile.filter(t=>t==='rock'||t==='schuerze'),rest0=teile.filter(t=>!rockteile.includes(t));
 const faust=o.faust,nah=trachtnetz(art,rest0,FERN,faust),fern=trachtnetz(art,extra?rest0:[...rest0,'haende'],FERN,faust);
 const mat=trachtstoff(art,teile,farben,(extra?HANDTON:HAUTTON)[id%6]);
 const puppet=new T.Group(),joints=data.pos.map(()=>new T.Bone()),by={};
 data.parents.forEach((p,j)=>{
  const b=joints[j];b.name=data.names[j];by[b.name]=b;b.position.fromArray(data.pos[j]);
  if(p>=0)b.position.sub(V(...data.pos[p]));
  (p<0?puppet:joints[p]).add(b)
 });
 puppet.updateMatrixWorld(true);
 // Ein zusätzliches Gelenk trägt die eigene Drehung des Kopfes, damit das Kopftuch dem Blick folgt.
 const haupt=new T.Bone();haupt.position.set(0,data.auge[1]-data.pos[17][1],data.auge[2]-AUGE_IM_KOPF-data.pos[17][2]);by.Head.add(haupt);puppet.updateMatrixWorld(true);
 const bahnen=teile.some(t=>HAENGT.includes(t))?haengeBahnen(data,joints[0]):[];puppet.updateMatrixWorld(true);
 const skelett=new T.Skeleton([...joints,haupt,...bahnen]),naehe=geo=>{
  const m=new T.SkinnedMesh(geo,mat);puppet.add(m);m.bind(skelett,new T.Matrix4());
  m.boundingSphere=new T.Sphere(V(0,.88,0),1.2);m.castShadow=m.receiveShadow=true;return m
 };
 const mesh=naehe(nah),rock=rockteile.length?naehe(saumziele(trachtnetz(art,rockteile,FERN))):null;
 const build=extra?o.child?-.045:.093*sin(id*2.37):[.043,.075,-.03,-.02,.037,-.016][id];
 const y=AUGENHOEHE[art]/data.auge[1],x=(1+y)/2*(1+build),z=(1+y)/2*(1+build*.93);
 puppet.scale.set(x,y,z);
 const rest=joints[0].position.clone();puppet.position.z=KOPF_VOR-(data.auge[2]-AUGE_IM_KOPF)*z;
 const anchor=new T.Group();by.Head.add(anchor);anchor.scale.set(1/x,1/y,1/z);
 anchor.position.set(0,data.auge[1]-data.pos[17][1],data.auge[2]-AUGE_IM_KOPF/z-data.pos[17][2]);
 const head=o.head;
 if(extra){
  o.parts=o.parts.filter(({part})=>{for(let p=part;p;p=p.parent)if(p===head)return true;return false});
  scene.add(o.root);o.body.remove(head);o.root.remove(o.body);
  for(const l of o.limbs)o.root.remove(l.leg)
 }else{
  o.root.remove(o.body);
  const palm=feineHaende(o,by,HAUTTON[id],man);
  const pivot=group(palm,.044,-.075,.008);pivot.scale.set(1/x,1/y,1/z);
  pivot.add(o.gift);o.gift.position.set(0,0,.025);
  const t=group(palm,.034,-.077,.011);t.add(o.tool);o.tool.position.set(0,0,0);
  if(id===0||id===3){
   const workpiece=o.gift.children[0].clone();workpiece.position.x=.027;
   o.tool.add(workpiece)
  }
 }
 if(o.talar)kreuz(by.Spine,data);
 anchor.add(head);head.position.set(0,0,0);
 if(extra&&o.child)head.scale.set(1.19,1.14,1.2);
 o.root.add(puppet);
 o.puppe={wer:o,art,faust,teile:rest0,rockteile,weit:null,fein:false,haupt,mesh,rock,nah,fern,joints,by,rest,puppet,data,extra,man,id,bahnen,age:0,schritt:[[0,0,0,0],[0,0,0,0]],fussziel:[V(),V()]};
 puppen.push(o.puppe);if(fein.has(art))zieheFeinAn(o.puppe)
}
// Holzkreuz am Lederband auf der Brust eines Geistlichen und die beiden Enden des Stricks an der Hüfte.
function kreuz(brust,data){
 const [,y0,z0]=data.pos[data.names.indexOf('Spine')],teil=(form,farbe,x,y,z)=>{const m=new T.Mesh(form,trocken(new T.MeshStandardMaterial({color:farbe,roughness:.85})));m.position.set(x,y-y0,z-z0);m.castShadow=true;brust.add(m);return m};
 teil(new T.BoxGeometry(.013,.092,.010),0x7a5632,0,1.225,KREUZ_VOR);teil(new T.BoxGeometry(.058,.013,.011),0x7a5632,0,1.245,KREUZ_VOR);
 for(const s of [-1,1])teil(new T.CylinderGeometry(.002,.002,.2,5),0x4a3826,s*.04,1.36,KREUZ_VOR-.022).rotation.set(-.2,0,-s*.38);
 for(const x of [.05,.075])teil(new T.CylinderGeometry(.006,.007,.32+x,8),0x9a8258,x,data.taille-.17,.2).rotation.x=-.12
}
// Höhe der tiefsten Stelle beider Schuhe über dem Boden, je Bild der Gangspur. Die Spuren stammen von anderen Körpern und trügen die Sohlen mal zu hoch, mal zu tief.
// Beim Laufen hebt sich der Körper zwischen den Schritten, dort gilt für alle Bilder der tiefste Wert.
for(const {gang} of Object.values(GEWAND))for(const art of Object.keys(gang))gang[art]=schliesseSpur(gang[art]);
const STAND_TIEF=.013,sohlen=new Map();
function sohlentiefe(data,art,run){
 const stufe=fein.has(art)?FEIN:FERN,wort=art+run+stufe;if(sohlen.has(wort))return sohlen.get(wort);
 const {p,j}=teilnetz(art,'schuhe',stufe),spur=data.gang[run?'run':'walk'],welt=data.pos.map(()=>new T.Matrix4()),lage=new T.Matrix4(),eins=V(1,1,1),q=new T.Quaternion(),v=V();
 const punkte=[];for(let i=0;i<p.length;i+=3)if(p[i+1]<360)punkte.push([j[i/3*4],V(p[i],p[i+1],p[i+2]).divideScalar(12000).sub(V(...data.pos[j[i/3*4]]))]);
 let tief=spur.r.map((r,n)=>{
  data.parents.forEach((eltern,k)=>{
   v.fromArray(data.pos[k]);if(eltern>=0)v.sub(V(...data.pos[eltern]));else v.add(V(...spur.off[n]));
   lage.compose(v,q.fromArray(r[k]),eins);if(eltern>=0)welt[k].multiplyMatrices(welt[eltern],lage);else welt[k].copy(lage)
  });
  return Math.min(...punkte.map(([k,o])=>v.copy(o).applyMatrix4(welt[k]).y))
 });
 if(run)tief=tief.fill(Math.min(...tief));
 sohlen.set(wort,tief);return tief
}
const poseA=new T.Quaternion(),poseB=new T.Quaternion(),poseV=new T.Vector3(),poseE=new T.Euler();
// Ein Kräuterbund aus einzelnen Blättern wiegt mehr als die ganze Person. Weit weg trägt sie eine grobe Fassung davon.
const SCHWER=1500,leichtes=new Map();
function tausche(m,weit){
 const nah=m.userData.nahform??=m.geometry;
 if(nah.attributes.position.count<SCHWER||nah.groups.length>1)return;
 if(weit&&!leichtes.has(nah)){if(!nah.boundingSphere)nah.computeBoundingSphere();leichtes.set(nah,vergroebert(nah,nah.boundingSphere.radius/4.5))}
 m.geometry=weit?leichtes.get(nah):nah
}
function belebt(o,t,dt,d,walk,phase,run=false){
 const {mesh,nah,fern,joints:b,by,rest,puppet,data,extra,man,id}=o.puppe;
 mesh.castShadow=d<(small?10:21);
 // Weit weg genügt ein grobes Netz, das auch Rock, Schürze und Hände trägt. Das spart je Hauptfigur einen Aufruf, Augen und Brauen sind dort kleiner als ein Bildpunkt.
 const p=o.puppe,weit=!!p.weit&&d>(small?15:26);
 mesh.geometry=weit?p.weit:d<(small?5.7:9.5)?nah:fern;
 if(p.rock){p.rock.visible=!weit;p.rock.castShadow=mesh.castShadow}
 if(!extra){
  if(p.stufe!==weit+2*mesh.castShadow){
   p.stufe=weit+2*mesh.castShadow;o.face.userData.stufe(weit,mesh.castShadow);
   for(const ding of [o.tool,o.gift])ding.traverse(m=>{if(m.isMesh){m.castShadow=mesh.castShadow;tausche(m,weit)}})
  }
 }
 if(!extra)mitHaenden(o,t,d);
 const a=data.gang[run?'run':'walk'],n=a.r.length-1,at=((phase%1)+1)%1*n,i=Math.floor(at),f=at-i;
 const h=b[0],s=sin(t*1.95+id),q=o.settle??Math.tanh(1.8*sin(t*.47+id*2.7+.5*sin(t*.31+id)));
 const set=(bone,x,y,z)=>bone.quaternion.setFromEuler(poseE.set(x,y,z,'XYZ'));
 for(let k=0;k<b.length;k++)b[k].quaternion.identity();
 h.position.copy(rest);h.position.x+=.034*q*(1-walk);h.position.y-=.005*(1-walk);
 const advance=o.advance||0;
 h.position.y-=.022*advance;
 // Das Gewicht liegt mal auf dem einen, mal auf dem anderen Bein: Die Hüfte schiebt und hebt sich dorthin, der Rücken gleicht aus.
 set(h,.015,.045*q,.042*q);
 set(by.Spine02,.035*o.body.rotation.x,-.02*q,-.055*q);
 set(by.Spine01,.31*o.body.rotation.x,.42*o.body.rotation.y,.36*o.body.rotation.z);
 set(by.Spine,.56*o.body.rotation.x+.012*s,.46*o.body.rotation.y,.52*o.body.rotation.z);
 for(let k=0;k<2;k++){
  const side=k?'Left':'Right',j=k?1:-1,arm=by[side+'Arm'],fore=by[side+'ForeArm'],hand=by[side+'Hand'];
  const action=extra?o.limbs[k]:o.arms[k];
  const r=action.arm.rotation,e=action.elbow.rotation;

  // Calibrate the relaxed arm against each imported bind pose.
  const upper=Math.atan2(Math.abs(fore.position.x),-fore.position.y)-.088;
  const lower=Math.atan2(Math.abs(hand.position.x),-hand.position.y)-upper-.06;
  const lift=extra?0:clamp((-r.x-.08)*.13,0,.105);
  set(by[side+'Shoulder'],0,-j*lift*.72,j*lift*.53);
  set(arm,r.x*.86,r.y,r.z-j*upper);
  set(fore,e.x*.85,e.y,e.z-j*lower);
  set(hand,-.045+.023*s,j*.09,-.073*j);
  if(!extra)hand.quaternion.multiply(action.wrist.quaternion);
  if(!extra&&!k){
   hand.rotation.y+=.51*(o.grip||0);
   hand.rotation.x-=.33*(o.grip||0)*(1-advance)
  }
  if(!extra&&!k&&o.offer>0){
   hand.rotation.x-=.52*o.offer;
   hand.rotation.z+=.25*o.offer
  }
  const thigh=by[side+'UpLeg'],knee=by[side+'Leg'];
  const shift=.018*q,soft=.032*(1-j*q);
  const step=clamp(advance*1.65-(k?.65:0),0,1);
  const swing=sin(pi*step)**2*.52;
  const reach=((o.reach||0)*(advance-(k?.49:1.51)*step))/.82;
  set(thigh,-.066-soft*.52+reach-.52*swing,.064*j,-.036*j-shift);set(knee,.09+soft+swing,0,0);
  set(by[side+'Foot'],-.03-.48*soft-reach-.48*swing,.024*j,shift)
 }
 const amt=clamp(walk,0,1);
 if(amt>.001){
  for(let k=0;k<b.length;k++){
   let amount=amt;
   if(k===17||k===16)amount*=.53;
   if(extra&&o.winkt&&k>=20)amount*=.1;
   poseA.fromArray(a.r[i][k]);poseB.fromArray(a.r[i+1][k]);poseA.slerp(poseB,f);
   b[k].quaternion.slerp(poseA,amount)
  }
  poseV.fromArray(a.off[i]);poseV.lerp(poseCVec.fromArray(a.off[i+1]),f);
  h.position.addScaledVector(poseV,amt);
  const tief=sohlentiefe(data,man?'mann':'frau',run);
  h.position.y-=amt*(tief[i]+(tief[i+1]-tief[i])*f)
 }
 h.position.y+=STAND_TIEF*(1-amt);
 haltungHoch=0;for(const f of o.puppe.schritt)f.fill(0);
 if(o.last&&!o.arbeit)setzeHaltung(o,o.last,t,walk);
 // Eine Arbeit erkennt man von weitem, eine Geste nur von nahem.
 if(o.tut&&d<(o.arbeit?46:small?14:26))setzeHaltung(o,o.tut,t,walk);
 // Im Stand bleiben die Füße, wo sie sind, was immer die Hüfte tut. Ein Schritt bei der Übergabe geht vor.
 const fest=(1-amt)*(1-clamp(advance*8,0,1))*(1-Number(!!o.kick));
 if(fest>.01&&d<(small?18:30))stelleFuesse(o.puppe,fest,o.tut||o.last?haltungHoch:0);
 if(o.kick){
  const k=sin(pi*o.kick/.48);
  by.LeftUpLeg.rotation.x-=.95*k;by.LeftLeg.rotation.x+=.38*k*k;by.LeftFoot.rotation.x-=.09*k
 }
 o.puppe.haupt.quaternion.copy(o.head.quaternion);
 // Von fern sieht niemand die Falten, der Stoff hängt dann einfach herab.
 if(o.puppe.bahnen.length){if(d<50){legeRock(o.puppe);o.puppe.haengt=false}else if(!o.puppe.haengt){for(const b of o.puppe.bahnen){b.quaternion.identity();b.scale.y=1}o.puppe.haengt=true}}
 if(o.puppe.rock)saumFolgt(o,dt,d)
}
// Gelenke der Rockbahnen, je Bahn eines auf Hüfthöhe und eines am Knie. Sie sitzen im Stoff, nicht in der Achse, sonst höbe sich der Saum beim Ausgreifen.
const BUNDWEITE=.15,KNIEWEITE=.18;
function haengeBahnen(data,huefte){
 const [,hueftY]=data.pos[1],[,knieY]=data.pos[2],[hx,hy,hz]=data.pos[0];
 return Array.from({length:BAHNEN},(_,k)=>{
  const [rx,rz]=bahnRichtung(k),oben=new T.Bone(),unten=new T.Bone();
  oben.position.set(rx*BUNDWEITE-hx,hueftY-hy,rz*BUNDWEITE+.02-hz);unten.position.set(rx*(KNIEWEITE-BUNDWEITE),knieY-hueftY,rz*(KNIEWEITE-BUNDWEITE));
  huefte.add(oben);oben.add(unten);return [oben,unten]
 }).flat()
}
// Legt die Bahnen um beide Beine, sobald deren Haltung für dieses Bild feststeht.
const beinWege=Array.from({length:4},()=>[0,0,0]),bahnVon=new T.Vector3(),bahnNach=new T.Vector3(),bahnLage=new T.Quaternion();
function legeRock({by,bahnen}){
 ['Left','Right'].forEach((seite,k)=>{
  const oben=by[seite+'UpLeg'],knie=by[seite+'Leg'],fuss=by[seite+'Foot'];
  bahnVon.copy(knie.position).applyQuaternion(oben.quaternion);bahnNach.copy(bahnVon).sub(knie.position).toArray(beinWege[k]);
  bahnVon.add(bahnNach.copy(fuss.position).applyQuaternion(bahnLage.multiplyQuaternions(oben.quaternion,knie.quaternion)));
  bahnVon.sub(knie.position).sub(fuss.position).toArray(beinWege[k+2])
 });
 for(let k=0;k<BAHNEN;k++){
  const oben=bahnen[k*2],unten=bahnen[k*2+1],{knie,saum}=rockfall(k,...beinWege);
  const ab=unten.position,lang=by.LeftFoot.position.y;
  bahnVon.copy(ab).normalize();bahnNach.fromArray(knie).add(ab).normalize();oben.quaternion.setFromUnitVectors(bahnVon,bahnNach);
  bahnVon.set(0,-1,0);bahnNach.fromArray(saum);bahnNach.x-=knie[0];bahnNach.y+=lang-knie[1];bahnNach.z-=knie[2];
  // Wo ein Bein den Stoff hinausdrückt, gibt er aus den Falten etwas Länge her.
  unten.scale.y=clamp(bahnNach.length()/-lang,1,1.2);
  unten.quaternion.setFromUnitVectors(bahnVon,bahnNach.normalize()).premultiply(bahnLage.copy(oben.quaternion).invert())
 }
}
// Lage eines Gelenks im Raum der Puppe, aus den Gelenken darüber. Schreibt Ort und Drehung.
const kette=[];
function lageVon(knochen,ort,drehung,puppet){
 kette.length=0;for(let b=knochen;b!==puppet;b=b.parent)kette.push(b);
 ort.set(0,0,0);drehung.identity();
 for(let k=kette.length;k--;){ort.add(lagePunkt.copy(kette[k].position).applyQuaternion(drehung));drehung.multiply(kette[k].quaternion)}
}
const lagePunkt=V(),schulterOrt=V(),schulterDreh=new T.Quaternion(),ankerOrt=V(),ankerDreh=new T.Quaternion(),zielOrt=V(),richtung=V(),seitlich=V(),knick=V(),gelenkRuhe=V(),teilDreh=new T.Quaternion(),vorher=new T.Quaternion(),
 handRuhe=new T.Matrix4(),handZiel=new T.Matrix4(),achseA=V(),achseB=V(),achseC=V(),vonOben=new T.Quaternion();
// Beugt zwei Glieder so, dass das Ende des zweiten am Ziel liegt. `zur` ist die Richtung, in die das mittlere Gelenk zeigt. Mischt mit `staerke` zur bisherigen Drehung.
function beuge(oben,unten,ende,ziel,zur,staerke,puppet){
 lageVon(oben,schulterOrt,schulterDreh,puppet);
 teilDreh.copy(oben.quaternion).invert();const eltern=vonOben.copy(schulterDreh).multiply(teilDreh);
 const a=unten.position.length(),b=ende.position.length();
 richtung.copy(ziel).sub(schulterOrt);const weit=clamp(richtung.length(),Math.abs(a-b)+.01,(a+b)*.995);richtung.normalize();
 const vor=(a*a-b*b+weit*weit)/(2*weit),hoch=Math.sqrt(Math.max(0,a*a-vor*vor));
 seitlich.copy(zur).addScaledVector(richtung,-zur.dot(richtung)).normalize();
 // Mittleres Gelenk und Ende, von der Schulter aus gesehen.
 knick.copy(richtung).multiplyScalar(vor).addScaledVector(seitlich,hoch);
 const spitze=richtung.multiplyScalar(weit).sub(knick);
 vorher.copy(oben.quaternion);
 oben.quaternion.setFromUnitVectors(gelenkRuhe.copy(unten.position).normalize(),knick.applyQuaternion(teilDreh.copy(eltern).invert()).normalize());
 eltern.multiply(oben.quaternion);oben.quaternion.slerp(vorher,1-staerke);
 vorher.copy(unten.quaternion);
 unten.quaternion.setFromUnitVectors(gelenkRuhe.copy(ende.position).normalize(),spitze.applyQuaternion(teilDreh.copy(eltern).invert()).normalize());
 eltern.multiply(unten.quaternion);unten.quaternion.slerp(vorher,1-staerke);
 return eltern
}
// Beugt beide Beine so, dass die Füße flach auf ihrem Platz stehen, `hoch` Meter über dem Boden.
let haltungHoch=0;
// Wie jemand gewöhnlich steht: je Fuß nach außen, nach vorn, Drehung nach außen. Links zuerst.
const STANDARTEN=[[[0,.045,.12],[.01,-.05,.42]],[[.02,-.04,.38],[-.01,.06,.05]],[[-.02,.015,.2],[-.02,-.01,.25]],[[.035,.02,.3],[.03,-.02,.32]],[[.01,-.075,.5],[-.01,.05,.02]]];
function stelleFuesse({by,puppet,data,joints,id,schritt,fussziel},staerke,hoch){
 const stand=STANDARTEN[id%STANDARTEN.length];
 // Ganz durchgestreckt reichten die Beine nicht bis zum Boden, sobald die Hüfte zur Seite rückt.
 joints[0].position.y-=.021*staerke;
 for(const [seite,i] of [['Left',3],['Right',7]]){
  const k=i===3?0:1,[x,z,dreh]=stand[k],[px,pz,pd,hub]=schritt[k],aussen=k?-1:1;
  // Für eine Haltung setzt der Fuß um, er rutscht nicht: Auf halbem Weg hebt er sich.
  zielOrt.fromArray(data.pos[i]);zielOrt.x+=aussen*(x+px);zielOrt.z+=z+pz;zielOrt.y+=hoch+hub;
  fussziel[k].copy(zielOrt);
  const unten=beuge(by[seite+'UpLeg'],by[seite+'Leg'],by[seite+'Foot'],zielOrt,achseA.set(aussen*(.25+dreh+pd),0,1),staerke,puppet);
  by[seite+'Foot'].quaternion.slerp(unten.invert().multiply(teilDreh.setFromEuler(poseE.set(0,aussen*(dreh+pd),0))),staerke)
 }
}
// Legt eine Haltung aus bewegung.js über Stand und Gang: erst Rumpf und Hüfte, dann die Beine mit festen Füßen, zuletzt die Hände an ihre Ziele.
function setzeHaltung(o,tut,t,walk){
 const {by,puppet,data,joints}=o.puppe,h=haltung(tut.art,t-tut.seit,{geh:sin(2*o.step||0)*walk}),stark=h.staerke*(tut.anteil??1),w=stark,gross=data.auge[1]/1.595;
 if(w<.002)return;
 const [rx=0,ry=0,rz=0]=h.rumpf||[],[kx=0,ky=0,kz=0]=h.kopf||[],j=tut.links?-1:1;
 const beugeUm=(b,x,y,z)=>b.quaternion.multiply(teilDreh.setFromEuler(poseE.set(x*w,y*w*j,z*w*j)));
 beugeUm(by.Spine02,rx*.35,ry*.3,rz*.4);beugeUm(by.Spine01,rx*.35,ry*.35,rz*.3);beugeUm(by.Spine,rx*.3,ry*.35,rz*.3);
 // Der Kopf hängt an der Figur und nicht am Skelett. Beim Bücken schaut er nicht so weit nach unten, wie der Rücken es vorgibt.
 o.head.rotation.x+=(kx-Math.max(0,rx-.3)*.35)*w;o.head.rotation.y+=ky*w*j;o.head.rotation.z+=kz*w*j;
 // Von der Fußstellung der Last geht es weich in die der Geste.
 if(h.fuesse)o.puppe.schritt.forEach((f,k)=>{const ziel=h.fuesse[tut.links?1-k:k];if(ziel[0]!==f[0]||ziel[1]!==f[1])f[3]+=.16*w*(1-w);ziel.forEach((z,n)=>f[n]+=(z-f[n])*w)});
 // Die Hüfte schiebt sich über das Standbein, der Rücken richtet sich darüber wieder auf.
 if(h.huefte&&walk<1){const lehnt=h.huefte*(1-walk),x=lehnt*w*j;joints[0].position.x+=x*gross;joints[0].quaternion.multiply(teilDreh.setFromEuler(poseE.set(0,.8*x,1.7*x)));beugeUm(by.Spine02,0,0,-1.3*lehnt);beugeUm(by.Spine01,0,0,-1.1*lehnt)}
 const tief=(h.tief||0)*gross*w;
 if(tief||h.hoch){haltungHoch=(h.hoch||0)*w;joints[0].position.y+=haltungHoch-tief;joints[0].position.z-=tief*.42}
 for(const [name,s] of [['rechts',-1],['links',1]]){
  // Die winkende Hand lässt die Last los.
  const z=h[name];if(!z)continue;const w=name==='rechts'?stark*(1-(o.winkt||0)):stark;
  const seite=s*j>0?'Left':'Right',aussen=s*j,schulter=by[seite+'Shoulder'],oberarm=by[seite+'Arm'],unterarm=by[seite+'ForeArm'],hand=by[seite+'Hand'];
  const kopfhoch=z.an==='kopf'?.13+.5*Math.max(0,z.ort[1]):0;
  schulter.quaternion.multiply(teilDreh.setFromEuler(poseE.set(0,0,aussen*((h.schulter||0)+kopfhoch)*w)));
  if(z.an==='fuss'){ankerOrt.fromArray(data.pos[seite==='Left'?3:7]);ankerOrt.y=0;ankerDreh.identity()}
  else if(z.an==='kopf'){lageVon(by.Head,ankerOrt,ankerDreh,puppet);lagePunkt.copy(o.puppe.haupt.position).applyQuaternion(ankerDreh);ankerOrt.add(lagePunkt);ankerDreh.multiply(o.head.quaternion)}
  else lageVon(z.an==='brust'?by.Spine:joints[0],ankerOrt,ankerDreh,puppet);
  zielOrt.set(z.ort[0]*aussen,z.ort[1],z.ort[2]).multiplyScalar(gross);
  if(z.an!=='fuss')zielOrt.applyQuaternion(ankerDreh);zielOrt.add(ankerOrt);
  const pol=achseA.set(z.ellbogen[0]*aussen,z.ellbogen[1],z.ellbogen[2]).applyQuaternion(ankerDreh);
  const unten=beuge(oberarm,unterarm,hand,zielOrt,pol,w,puppet);
  // Handfläche und Finger: In der Ruhelage laufen die Finger in der Verlängerung des Unterarms, die Fläche schaut zum Körper.
  achseA.copy(hand.position).normalize();achseB.set(achseA.y*aussen,-achseA.x*aussen,0).normalize();achseC.crossVectors(achseA,achseB).normalize();achseB.crossVectors(achseC,achseA);
  handRuhe.makeBasis(achseA,achseB,achseC).transpose();
  achseA.set(z.finger[0]*aussen,z.finger[1],z.finger[2]).normalize();achseB.set(z.flaeche[0]*aussen,z.flaeche[1],z.flaeche[2]);
  achseC.crossVectors(achseA,achseB).normalize();achseB.crossVectors(achseC,achseA);
  teilDreh.setFromRotationMatrix(handZiel.makeBasis(achseA,achseB,achseC).multiply(handRuhe));
  hand.quaternion.slerp(unten.invert().multiply(ankerDreh).multiply(teilDreh),w)
 }
}
// Ort eines Gelenks im Raum der Person, für Dinge, die daran hängen und dabei senkrecht bleiben.
function gelenkOrt(o,name,ort){
 const {puppet,by}=o.puppe;lageVon(by[name],ort,ankerDreh,puppet);return ort.multiply(puppet.scale).add(puppet.position)
}
// Der Griffpunkt in der Faust, ein Stück vor dem Handgelenk.
function griffOrt(o,name,ort){
 const {puppet,by}=o.puppe,hand=by[name];lageVon(hand,ort,ankerDreh,puppet);
 return ort.add(lagePunkt.copy(hand.position).normalize().multiplyScalar(.085).applyQuaternion(ankerDreh)).multiply(puppet.scale).add(puppet.position)
}
// Schließt oder öffnet die Hände. Beide Fassungen bleiben im Speicher, der Wechsel kostet nur beim ersten Mal.
function macheFaust(o,zu){
 const p=o.puppe;if(!!p.faust===zu)return;p.faust=zu;
 p.nah=trachtnetz(p.art,p.teile,p.fein?FEIN:FERN,zu);p.fern=trachtnetz(p.art,p.teile,FERN,zu)
}
function saumFolgt(o,dt,d){
 const p=o.puppe,ort=o.root.position,[voll,aus]=small?[3.5,5.5]:[5,8];
 // Außer Sicht, bei reduzierter Bewegung und nach einem Sprung beginnt der Verlauf neu, ohne Impuls.
 if(d>=aus||still.matches||p.ort?.distanceTo(ort)>1)p.saum=null;
 p.ort=ort.clone();
 p.saum=saumSchritt(p.saum,o.root.rotation.y,dt);
 const stark=p.saum.lage/SAUM_GRENZE*(1-T.MathUtils.smoothstep(d,voll,aus)),w=p.rock.morphTargetInfluences;
 w[0]=Math.max(0,-stark);w[1]=Math.max(0,stark)
}
const poseCVec=new T.Vector3();


export {anziehen,belebt,gelenkOrt,griffOrt,macheFaust,puppen};
