'use strict';
// Ausrüstung in der Welt: Netze aus AUSRUESTUNG, die eigenen Hände mit Waffe, Stab und Laterne, die Hutkrempe im Blick, Fundstücke im Dorf. Wichtige Namen: ausruestungsNetz, zeigeAusruestung, haende, fundstellen, fundAnbieten.
// Netze und Bildliste aus data/ausruestung.json. Sie laden mit ihren Karten erst nach dem Betreten, damit der Startknopf nicht auf sie wartet.
import './bewohner.js';
import {$,C,H,T,V,animated,bark,block,cam,clamp,cos,cyl,dist,draw,file,loader,pi,renderer,scene,sin,small,sun,up,wood} from './welt.js';
import {framebuffer,nachbearbeitet} from './licht.js';
import {hebeAuf,maleTasche,tasche} from './inventar.js';
import {koerper,obj} from './details.js';
import {hautlicht} from './figurstoff.js';
import {fingers} from './griffe.js';
import {wool,woolN} from './leben.js';
import {cleanView,direct,player,sanft,sitz,stage,stepClock,t,vel} from './spiel.js';
import {DINGE,FUNDORTE,dingName,wirkung} from './gegenstaende.js';
import {film,still} from './regie.js';
import {handlung} from './handlung.js';
import {trocken} from './luft.js';
let AUSRUESTUNG=null,ausruestungLaedt=null;
// Übersetzt die Shader für das Ziel, in das paint() zeichnet. Mit Nachbearbeitung ist das framebuffer, und dafür braucht es andere Fassungen.
function uebersetze(ding){
 const ziel=renderer.getRenderTarget();
 if(nachbearbeitet)renderer.setRenderTarget(framebuffer);
 const fertig=renderer.compileAsync(ding,cam,scene);
 renderer.setRenderTarget(ziel);return fertig
}
function ladeAusruestung(){return ausruestungLaedt||=holeAusruestung().catch(fehler=>{ausruestungLaedt=null;console.warn('Ausrüstung fehlt noch',fehler)})}
async function holeAusruestung(){
 const karte=async(n,farbe)=>{const t=await loader.loadAsync(file('ausruestung_'+n+'.webp'));if(farbe)t.colorSpace=T.SRGBColorSpace;t.anisotropy=small?2:6;return t};
 const [daten,map,normalMap,orm]=await Promise.all([fetch(file('ausruestung.json')).then(a=>{if(!a.ok)throw new Error('HTTP '+a.status);return a.json()}),karte('farbe',true),karte('normal'),karte('orm'),loader.loadAsync(file('ausruestung_tafel.webp'))]);
 for(const m of [ausruestungStoff,hornStoff])Object.assign(m,{map,normalMap,aoMap:orm,roughnessMap:orm,metalnessMap:orm}).needsUpdate=true;
 AUSRUESTUNG=daten;
 const funde=legeFundeAus();
 // Erst übersetzen, dann zeigen: So stockt das Bild nicht.
 await uebersetze(funde);scene.add(funde);
 zeigeFunde();zeigeAusruestung();if($('tasche').open)maleTasche()
}
const ausruestungStoff=new T.MeshStandardMaterial({roughness:1,metalness:1});
// Das Horn der Laterne glimmt, sobald sie in der Hand brennt.
const hornStoff=new T.MeshStandardMaterial({roughness:1,metalness:1,emissive:C(0xff9a3c),emissiveIntensity:0});
const ausruestungFormen=new Map();
// Netz eines Gegenstands in Metern. Der Ursprung liegt dort, wo die Faust greift.
function ausruestungsNetz(id,horn=hornStoff){
 const form=n=>{if(!ausruestungFormen.has(n))ausruestungFormen.set(n,koerper(...AUSRUESTUNG.netze[n]));return ausruestungFormen.get(n)};
 const m=new T.Mesh(form(id),ausruestungStoff);
 if(id==='laterne')m.add(new T.Mesh(form('laternenhorn'),horn));
 m.traverse(o=>{o.receiveShadow=true});return m
}

// --- Die eigenen Hände ---------------------------------------------------------------------
// Alles hängt an einer Gruppe, die der Kamera folgt. Eine Faust greift um die z-Achse ihrer Hand, der Daumen zeigt nach +z.
const FAUST=V(-.018,-.062,.004),ARMLAENGE=.42;
// Alles ist um das Auge auf diesen Teil verkleinert. Das Bild bleibt gleich, aber die Hände stecken vor einer Wand nicht mehr in ihr: Die Figur hält .29 m Abstand.
const NAH=.4;
// neigung: Drehung von Faust und Gegenstand (x, y, z). ort: Lage der Faust vor dem Auge.
const HALTUNG={
 wanderstab:{ort:[.27,-.25,-.50],neigung:[-.12,0,-.05]},
 hirtenstab:{ort:[.27,-.25,-.50],neigung:[-.12,0,-.05]},
 spiess:{ort:[.27,-.24,-.50],neigung:[-.16,0,-.06]},
 bauernwehr:{ort:[.25,-.24,-.46],neigung:[-.62,.10,.16]},
 wirtsmesser:{ort:[.25,-.23,-.44],neigung:[-.66,.10,.16]},
 beil:{ort:[.26,-.27,-.48],neigung:[-.42,.12,.10]},
 laterne:{ort:[-.33,-.13,-.66],neigung:[0,0,0]}
};
let haende=null;
function baueHand(seite){
 // seite: 1 rechte, -1 linke Hand. Die Handform ist eine linke, die rechte entsteht gespiegelt.
 const haut=trocken(new T.MeshStandardMaterial({color:0xc48f70,vertexColors:true,roughness:.62}));haut.onBeforeCompile=hautlicht;
 const wurzel=new T.Group(),griff=new T.Group(),hand=new T.Mesh(fingers(),haut);
 hand.morphTargetInfluences[1]=1;hand.scale.set(-seite,1,1);
 hand.position.set(seite*FAUST.x,-FAUST.y,-FAUST.z);
 const halter=new T.Group();halter.add(hand);griff.add(halter);
 // Rechts steht der Schaft aufrecht in der Faust, links hängt der Ring der Laterne quer darin.
 const achsen=seite>0?[V(-1,0,0),V(0,0,1),V(0,1,0)]:[V(0,1,0),V(0,0,1),V(1,0,0)];
 halter.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(...achsen));
 const gelenk=new T.Object3D();gelenk.position.set(seite*FAUST.x*.6,-FAUST.y-.014,-FAUST.z);halter.add(gelenk);
 const stoff=trocken(new T.MeshStandardMaterial({map:wool,normalMap:woolN,normalScale:new T.Vector2(1.2,1.2),roughness:.98}));
 // Weiter Ärmel mit Umschlag. Die Falten laufen schräg um den Arm.
 const profil=[[.034,0],[.047,-.004],[.050,.006],[.049,.030],[.046,.034],[.050,.09],[.056,.18],[.062,.30],[.066,ARMLAENGE]].map(([r,y])=>new T.Vector2(r,y));
 const form=new T.LatheGeometry(profil,26),p=form.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=Math.atan2(z,x),f=1+(y>.035?.05:.012)*sin(3*w+y*46)+.02*sin(5*w-y*31);
  p.setXYZ(i,x*f,y,z*f)
 }
 form.computeVertexNormals();form.attributes.uv.array.forEach((v,i,a)=>{a[i]=v*(i%2?5:4)});
 const arm=new T.Mesh(form,stoff);stoff.side=T.DoubleSide;
 wurzel.add(griff,arm);wurzel.visible=false;
 wurzel.traverse(o=>{o.frustumCulled=false;if(o.isMesh)o.receiveShadow=true});
 return {seite,wurzel,griff,hand,gelenk,arm,stoff,ding:null,netz:null,hoch:0}
}
// Der Ärmel zeigt das Gewand, das man anhat.
function faerbeAermel(stoff){stoff.color.set(DINGE[tasche.an.leib]?.aermel??0xcabfa4).multiplyScalar(1.7)}
// Konrads Laib braucht beide Hände, bis er übergeben ist.
const haendeVoll=()=>!!sitz||stage===1;
function baueHaende(){
 const gruppe=new T.Group(),rechts=baueHand(1),links=baueHand(-1),hut=ausruestungsNetz('strohhut');
 gruppe.name='haende';gruppe.scale.setScalar(NAH);hut.position.set(0,.135,.02);hut.rotation.x=.10;hut.visible=false;
 // Von unten liegt die Krempe im eigenen Schatten.
 hut.material=ausruestungStoff.clone();hut.material.color.setScalar(.42);hut.frustumCulled=false;
 gruppe.add(rechts.wurzel,links.wurzel,hut);scene.add(gruppe);
 return {gruppe,rechts,links,hut,schwung:0,blick:player.yaw,gesenkt:+haendeVoll(),dunkel:+(stage===1)}
}
// Kerzenlicht. Es kommt erst in die Szene, wenn die Stoffe dafür übersetzt sind, sonst stockt das Bild beim Anlegen.
let kerze=null;
function stelleKerze(an){
 hornStoff.emissiveIntensity=an?1.5:0;
 if(kerze){if(kerze.bereit)kerze.licht.visible=an;kerze.an=an;return}
 if(!an)return;
 const licht=new T.PointLight(0xffa552,2.6,9,1.7);
 kerze={licht,an,bereit:false};scene.add(licht);
 const fertig=()=>{kerze.bereit=true;licht.visible=kerze.an};
 const warten=uebersetze(scene);licht.visible=false;warten.then(fertig,fertig)
}
// Überträgt die angelegten Dinge auf Hände, Ärmel, Hut und Licht.
function zeigeAusruestung(){
 const {rechts,links,kopf}=tasche.an;
 if(!AUSRUESTUNG||!haende&&!rechts&&!links&&kopf!=='strohhut')return;
 haende||=baueHaende();
 for(const [h,id] of [[haende.rechts,rechts],[haende.links,links]]){
  faerbeAermel(h.stoff);
  if(h.ding===(id||null))continue;
  if(h.netz)h.griff.remove(h.netz);
  h.ding=id||null;h.netz=null;h.hoch=0;
  if(!id)continue;
  h.netz=ausruestungsNetz(id);h.netz.frustumCulled=false;
  // Die Schneide zeigt vom Spieler weg.
  if(h.seite>0)h.netz.rotation.y=pi;
  h.griff.add(h.netz);h.griff.rotation.set(...HALTUNG[id].neigung)
 }
 haende.hut.visible=kopf==='strohhut';
 stelleKerze(wirkung(tasche).licht)
}
// Für das Bild der Pause: ohne Übergang dorthin, wo die Hände hingehören.
function ruheHaende(){if(haende){haende.gesenkt=+haendeVoll();haende.dunkel=+(stage===1);bewegeHaende(0)}}
// Je Bild nach der Kamera: Hände folgen dem Blick, wippen im Schritt und sinken weg, wenn beide zu etwas anderem gebraucht werden.
function bewegeHaende(dt){
 if(!haende)return;
 const h=haende,ruhig=still.matches,weit=Math.tan(cam.fov*pi/360)*cam.aspect;
 h.gruppe.visible=!film&&!cleanView;
 h.gruppe.position.copy(cam.position);h.gruppe.quaternion.copy(cam.quaternion);
 // Nur für den Laib geht die Laterne aus. Im Sitzen und beim Grüßen leuchtet sie weiter.
 const dunkel=+(stage===1),weg=+!!(haendeVoll()||handlung);
 h.dunkel=ruhig?dunkel:h.dunkel+(dunkel-h.dunkel)*(1-Math.exp(-dt*7));
 h.gesenkt=ruhig?weg:h.gesenkt+(weg-h.gesenkt)*(1-Math.exp(-dt*(handlung?16:7)));
 const gedreht=clamp((player.yaw-h.blick)/Math.max(dt,.001),-3,3);h.blick=player.yaw;
 h.schwung+=((ruhig?0:gedreht*.012)-h.schwung)*(1-Math.exp(-dt*9));
 const gang=ruhig?0:Math.min(vel.length()/2.4,1.5);
 for(const s of [h.rechts,h.links]){
  s.wurzel.visible=!!s.ding&&h.gesenkt<.98;
  if(!s.ding)continue;
  s.hoch=ruhig?1:Math.min(1,s.hoch+dt*3.2);
  const [x,y,z]=HALTUNG[s.ding].ort,takt=stepClock*pi+(s.seite>0?0:pi),tief=(1-sanft(s.hoch))*.42+h.gesenkt*.5;
  // Im Hochformat rückt die Faust nach innen, sonst bliebe sie außerhalb des Bilds.
  const quer=s.seite*Math.min(Math.abs(x),weit*-z*.66);
  s.wurzel.position.set(quer-h.schwung,y+.011*gang*cos(takt*2)-tief,z+.018*gang*sin(takt));
  if(s.seite<0)s.netz.rotation.set(.05*gang*sin(takt),0,.04*gang*sin(takt+.8)+h.schwung*4);
  s.griff.updateMatrixWorld(true);
  const w=s.wurzel.worldToLocal(s.gelenk.getWorldPosition(V()));
  s.arm.position.copy(w);
  s.arm.quaternion.setFromUnitVectors(up,(s.seite>0?V(.34,-.62,.72):V(-.68,-.66,.34)).normalize())
 }
 if(kerze?.an){
  kerze.licht.position.set(-.33,-.46,-.66).applyQuaternion(cam.quaternion).add(cam.position);
  const flackern=ruhig?1:.93+.05*sin(t*11.3)+.04*sin(t*17.9+1);
  kerze.licht.intensity=2.6*flackern*(1-h.dunkel);hornStoff.emissiveIntensity=1.5*flackern
 }
}

// --- Fundstücke ------------------------------------------------------------------------------
// Lage je Gegenstand auf seiner Unterlage: Höhe über deren Oberkante und Drehung (x, z).
const fundNetze={};
const UNTERLAGE={fass:.93,kiste:.50,klotz:.46,boden:0};
function stelleFass(x,z,dreh){obj('fass',x,H(x,z)-.02,z,.95,dreh);block(x,z,.62,.62)}
// Baut die Unterlagen der Fundstücke. Zieht keine Zahl aus rand(), damit das Dorf bleibt, wie es ist.
function fundstellen(){
 for(const [k,{ding,x,z,auf='boden',neben=0,dreh=0}] of Object.entries(FUNDORTE)){
  const y=H(x,z);
  if(auf==='fass')stelleFass(x,z,dreh);
  if(neben)stelleFass(x+neben*sin(dreh),z+neben*cos(dreh),dreh);
  if(auf==='kiste'){obj('kiste',x,y-.02,z,.52,dreh);block(x,z,1.2,.60,dreh)}
  if(auf==='klotz'){
   draw(cyl,bark,0xa08a70,x,y+.21,z,.25,.5,.25,0,dreh);draw(cyl,wood,0xe0c594,x,y+.455,z,.232,.012,.232,0,dreh);block(x,z,.46,.46)
  }
 }
}
// Legt die Fundstücke auf ihre Unterlagen, sobald ihre Netze da sind.
function legeFundeAus(){
 const gruppe=new T.Group();
 for(const [k,{ding,x,z,auf='boden',menge=1,hoehe=0,dreh=0,kipp=0,roll=0}] of Object.entries(FUNDORTE)){
  const m=fundNetze[k]=ausruestungsNetz(ding,ausruestungStoff);
  for(let i=1;i<menge;i++){const n=ausruestungsNetz(ding);n.position.set(.083*cos(i*2.4),0,.083*sin(i*2.4));n.rotation.y=i*2;m.add(n)}
  m.position.set(x,H(x,z)+UNTERLAGE[auf]+hoehe,z);m.rotation.set(kipp,dreh,roll,'YXZ');
  m.traverse(o=>{o.castShadow=true});m.name='fund';
  // Jedes Stück kostet Aufrufe für Bild und Schatten. In der Ferne fällt es weg, kleine zuerst: am Handy ein Beil ab 20 m, ein Spieß ab etwa 60 m.
  const platz=new T.Group(),weite=Math.max(small?20:60,new T.Box3().setFromObject(m).getBoundingSphere(new T.Sphere()).radius*(small?60:220));
  platz.add(m);gruppe.add(platz);
  animated.push(()=>{platz.visible=dist(x-cam.position.x,z-cam.position.z)<weite})
 }
 return gruppe
}
function zeigeFunde(){
 for(const k in fundNetze)fundNetze[k].visible=!tasche.funde.includes(k);
 sun.shadow.needsUpdate=true
}
function fundAnbieten(){
 if(!AUSRUESTUNG||direct||film||cleanView||sitz)return null;
 let beste=null,naechste=1.9;
 for(const [k,{ding,x,z,menge=1}] of Object.entries(FUNDORTE)){
  const d=dist(x-player.x,z-player.z);
  if(d>=naechste||tasche.funde.includes(k)||Math.cos(Math.atan2(x-player.x,player.z-z)-player.yaw)<.6)continue;
  naechste=d;beste={action:dingName(ding,menge)+' nehmen',tue:()=>hebeAuf(k)}
 }
 return beste
}
export {ARMLAENGE,AUSRUESTUNG,UNTERLAGE,ausruestungsNetz,baueHand,bewegeHaende,faerbeAermel,fundAnbieten,fundNetze,fundstellen,haende,kerze,ladeAusruestung,ruheHaende,zeigeAusruestung,zeigeFunde};
