'use strict';
// Fundament: Kurzformen, Zufall, Szene, Licht, Texturen, Instanz-Zeichnen, Kollision, Gelände, Boden, Markt, Bewuchs. Wichtige Namen: T, $, V, C, rand, tex, file, draw, box, here, flush, block, intersects, H, onRoad.
import {LUFTFARBE,setzeLuft} from './luft.js';
import {trifft} from './kollision.js';
import {LUFTWERTE,STIMMUNGEN,stimmungAus} from './lichtstimmung.js';
import {contactMap,greenery,obj,pflanze,werkstueck} from './details.js';
import {spanneMarkttuch} from './markttuch.js';
import {rangeObjects} from './licht.js';
import {oak,ortskern} from './ort.js';
import {hausTest} from './siedlung.js';
import {bueschelstoff,wiese,wiesenton} from './wiese.js';
import {wiesenblume} from './blumen.js';
import {brotAuslage} from './brotstand.js';
import {PFLASTER_GLSL,PFLASTER_MASS} from './pflaster.js';
import {EIMER,marktspiegel,windenseil} from './brunnen.js';
import {spaeter} from './nachladen.js';
import {feinAlsAstc,ktxFormat,ladeKtx,setzeKtxEin} from './ktx.js';
const T=THREE, $=id=>document.getElementById(id), pi=Math.PI, tau=2*pi, V=(x,y,z)=>new T.Vector3(x,y,z), C=x=>new T.Color(x),clamp=T.MathUtils.clamp;
const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1, small=mobile||navigator.hardwareConcurrency<=4;
let seed=72127;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(a,b)=>a+(b-a)*rand(),pick=l=>l[Math.floor(rand()*l.length)],sin=Math.sin,cos=Math.cos,dist=Math.hypot;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(65,1,.045,620);
// Geräte mit Touch glätten die Kanten: Handy-Chips tun das günstig im Kachelspeicher. Schwache Rechner ohne Touch sparen es ein.
const renderer=new T.WebGLRenderer({canvas:$('game'),powerPreference:'high-performance',antialias:mobile||!small,alpha:false});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
renderer.toneMapping=T.CustomToneMapping;
// Alle Lichtwerte stehen in src/lichtstimmung.js. setzeStimmung() überträgt eine Stimmung auf Belichtung, Nebel und Lichter.
const stimmung0=STIMMUNGEN[stimmungAus(location.search)];
scene.fog=new T.FogExp2(stimmung0.nebelFarbe,stimmung0.nebelDichte);
const sun=new T.DirectionalLight(stimmung0.sonneFarbe,stimmung0.sonneStaerke), hemi=new T.HemisphereLight(stimmung0.himmelOben,stimmung0.himmelUnten,stimmung0.himmelStaerke);
sun.castShadow=true;sun.shadow.mapSize.setScalar(small?1536:Math.min(4096,renderer.capabilities.maxTextureSize));
Object.assign(sun.shadow.camera,{left:-stimmung0.schattenWeite,right:stimmung0.schattenWeite,top:stimmung0.schattenWeite,bottom:-stimmung0.schattenWeite,near:1,far:170});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.026;sun.shadow.bias=-.00015;sun.shadow.radius=2;
const bounce=new T.DirectionalLight(stimmung0.aufhellerFarbe,stimmung0.aufhellerStaerke);bounce.position.set(1,1.4,.48);
scene.add(hemi,sun,sun.target,bounce);
const loader=new T.TextureLoader(),jobs=[];
let loaded=0;
function progress(){document.getElementById('load').style.width=(Math.min(loaded/Math.max(1,jobs.length),1)*100)+'%'}

// Assets liegen nach Typ sortiert unter assets/. Das Einzeldatei-Paket (window.bundle) schlägt weiter über den bloßen Dateinamen nach.
const ordner={webp:'assets/textures/',mp3:'assets/audio/',bin:'assets/modelle/',ktx2:'assets/ktx/',json:'data/'},file=f=>window.bundle?.[f]||(ordner[f.slice(f.lastIndexOf('.')+1)]||'')+f;
// Jede Karte wird nur einmal geladen, auch wenn mehrere Stoffe sie benutzen.
const karten=new Map();
// Vor dem Startknopf lädt nur die kleine Fassung aus assets/klein/ (höchstens 256 Punkte, von tools/kleine-karten.js). Die volle folgt danach (src/nachladen.js).
// Der Himmel kommt gleich ganz, er füllt das erste Bild und beleuchtet die Szene. Die Einzeldatei kennt keine kleinen Fassungen.
let kartenNaehe=new Map();
// Kennt die Grafikkarte ein komprimiertes Format, kommt die volle Karte aus assets/ktx/, sonst als WebP. Sparsame Geräte bekommen höchstens 1024 Punkte.
const kartenFormat=ktxFormat(name=>renderer.extensions.has(name),mobile),kartenAstc=feinAlsAstc(name=>renderer.extensions.has(name),kartenFormat);
function kartenBild(im){
 const k=1024/Math.max(im.width,im.height);if(!small||k>=1)return im;
 const proxy=document.createElement('canvas');proxy.width=Math.round(im.width*k);proxy.height=Math.round(im.height*k);
 proxy.getContext('2d').drawImage(im,0,0,proxy.width,proxy.height);return proxy
}
function tex(n,normal=false){
 const schluessel=n+normal;if(karten.has(schluessel))return karten.get(schluessel);
 const zweistufig=!window.bundle&&!n.startsWith('himmel');
 const t=loader.load(zweistufig?'assets/klein/'+n+'.webp':file(n+'.webp'),()=>{if(!zweistufig&&!n.startsWith('himmel'))t.image=kartenBild(t.image);loaded++;progress()},undefined,()=>{loaded++;progress()});
 if(zweistufig)spaeter(()=>kartenNaehe.get(t)??0,async()=>{
  if(kartenFormat)try{const karte=await ladeKtx(file(n+'.ktx2'),kartenFormat,{kante:small?1024:Infinity,astc:kartenAstc});return()=>setzeKtxEin(t,karte)}
  catch(f){if(!f.umwandler)throw f}
  const im=new Image();im.src=file(n+'.webp');await im.decode();
  // Eine andere Größe braucht auf der Grafikkarte neuen Speicher, deshalb zuerst freigeben.
  return()=>{t.dispose();t.image=kartenBild(im);t.needsUpdate=true}
 });
 if(!normal)t.colorSpace=T.SRGBColorSpace;
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=small?2:6;jobs.push(t);karten.set(schluessel,t);return t
}
// Himmelsbild je Stimmung. Wasser, Glas und Himmelskugel lesen himmelKarte.
const himmelBilder={[stimmungAus(location.search)]:tex(LUFTWERTE[stimmungAus(location.search)].himmelBild)},himmelKarte={value:Object.values(himmelBilder)[0]};
// Drehung des Himmelsbilds als Anteil am Vollkreis für Spiegelungen.
const himmelVersatz={value:0};
const sky=new T.Mesh(new T.SphereGeometry(505,48,30),new T.MeshBasicMaterial({map:himmelKarte.value,side:T.BackSide,fog:false,color:stimmung0.himmelToenung}));
sky.material.onBeforeCompile=s=>{
 s.vertexShader='varying vec3 blick;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n blick=mat3(modelMatrix)*position;');
 s.fragmentShader='varying vec3 blick;\n'+LUFTFARBE+`
 float kamm(float a,float k){return sin(a*3.+k)*.5+sin(a*7.+k*2.1)*.27+sin(a*17.+k*3.7)*.12+sin(a*41.+k)*.05;}
 `+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec3 r=normalize(blick);float az=atan(r.x,-r.z),h=r.y/max(length(r.xz),.001);
  vec3 luft=luftfarbe(r);
  diffuseColor.rgb=pow(diffuseColor.rgb,vec3(luftStufen.y))*luftStufen.z;
  float schein=max(dot(r,luftSonne),0.);
  diffuseColor.rgb+=luftGlut*(.5*pow(schein,40.)+.9*pow(schein,420.));
  diffuseColor.rgb=mix(diffuseColor.rgb,luft,1.-smoothstep(-.02,.26,h));
  float sued=smoothstep(-.35,.75,-cos(az));
  for(int i=0;i<3;i++){float f=float(i);
   float hoehe=mix(.018,.078-.021*f,sued)+(.012-.002*f)*kamm(az,f*4.3+1.);
   float in1=1.-smoothstep(hoehe-.0012,hoehe+.0012,h);
   vec3 wald=vec3(.07,.11,.085)*(.8+.4*sin(az*260.+f*9.)*sin(az*91.));
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(wald,luft,.80-.13*f),in1);}
 `)};
sky.scale.x=-1;sky.material.side=T.BackSide;scene.add(sky);
// Farbfaktor der Himmelsspiegelung in Wasser und Fensterglas (Shader lesen ihn) und Stoffe des Rauchs (details.js trägt sie ein).
const spiegelToenung={value:new T.Color(stimmung0.spiegelToenung)},rauchStoffe=[];
// Richtung zur Sonne für den Glanz im Wasser. setzeStimmung hält sie auf dem Versatz der Stimmung.
const sonneRichtung={value:V(...stimmung0.sonneVersatz).normalize()};
let stimmungName=stimmungAus(location.search),sonneVersatz=stimmung0.sonneVersatz.slice();
// Deckkraft der Lichtstrahlen (strahlen.js).
const strahlenKraft={value:0};
let umgebung=null,umgebungMitHimmel=false;
// spiel.js hängt hier das Neumalen des stehenden Bildes ein.
let himmelGeladen=()=>{};
// Dreht die Himmelskugel so, dass die Sonne des Bildes dort steht, woher das Licht kommt. Das Bild einer anderen Stimmung lädt erst
// beim Wechsel. Bis es da ist, bleibt das alte stehen.
function stelleHimmel(name){
 const w=LUFTWERTE[name],bild=himmelBilder[name];
 if(!bild){
  loader.load(file(w.himmelBild+'.webp'),t=>{
   t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=small?2:6;himmelBilder[name]=t;
   if(stimmungName===name){stelleHimmel(name);himmelslicht();himmelGeladen()}
  });return
 }
 bild.offset.y=w.himmelNeigung;sky.material.map=himmelKarte.value=bild;
 himmelVersatz.value=w.himmelDrehung/tau;
 sky.rotation.y=w.himmelDrehung;sky.scale.y=w.himmelHoehe
}
// Umgebungskarte aus der Himmelskugel für alle PBR-Stoffe. spiel.js ruft sie zweimal: vor dem ersten Bild als Platzhalter ohne
// Himmelsbild und noch einmal nach dem Laden. Ohne den Platzhalter übersetzt der Browser jeden Shader doppelt (ohne und mit Umgebung).
function himmelslicht(){
 const pm=new T.PMREMGenerator(renderer),s=new T.Scene();
 const k=sky.clone();k.material=new T.MeshBasicMaterial({map:sky.material.map,side:T.BackSide,fog:false,toneMapped:false,color:STIMMUNGEN[stimmungName].himmelToenung});k.position.set(0,0,0);k.scale.multiplyScalar(.1);k.updateMatrixWorld();
 const b=new T.Mesh(new T.SphereGeometry(20,24,12,0,tau,pi*.5,pi*.5),new T.MeshBasicMaterial({color:0x8d8468,side:T.BackSide,toneMapped:false}));
 s.add(k,b);umgebung?.dispose();umgebung=pm.fromScene(s,.03,.1,120);scene.environment=umgebung.texture;umgebungMitHimmel=!!sky.material.map.image;pm.dispose();k.material.dispose();b.material.dispose();b.geometry.dispose()
}
// Handys verlieren im Hintergrund gelegentlich den WebGL-Kontext und damit den Inhalt der Umgebungskarte.
renderer.domElement.addEventListener('webglcontextrestored',himmelslicht);
// Die Sonne steht um den Versatz der Stimmung neben dem Zielpunkt. Den Zielpunkt setzt lightAt in spiel.js.
function stelleSonne(){
 const t=sun.target.position;sun.position.set(t.x+sonneVersatz[0],sonneVersatz[1],t.z+sonneVersatz[2])
}
function setzeStimmung(name){
 if(typeof name!=='string'||!Object.prototype.hasOwnProperty.call(STIMMUNGEN,name))return false;
 const st=STIMMUNGEN[name];
 stimmungName=name;setzeLuft(name);strahlenKraft.value=LUFTWERTE[name].strahlen;stelleHimmel(name);if(umgebung)himmelslicht();sonneVersatz=st.sonneVersatz.slice();stelleSonne();
 sonneRichtung.value.set(...st.sonneVersatz).normalize();
 renderer.toneMappingExposure=st.belichtung;
 scene.fog.color.setHex(st.nebelFarbe);scene.fog.density=st.nebelDichte;
 sun.color.setHex(st.sonneFarbe);sun.intensity=st.sonneStaerke;
 hemi.color.setHex(st.himmelOben);hemi.groundColor.setHex(st.himmelUnten);hemi.intensity=st.himmelStaerke;
 bounce.color.setHex(st.aufhellerFarbe);bounce.intensity=st.aufhellerStaerke;
 sky.material.color.setHex(st.himmelToenung);spiegelToenung.value.setHex(st.spiegelToenung);
 for(const m of rauchStoffe)m.color.setHex(st.rauchFarbe);
 const w=st.schattenWeite;Object.assign(sun.shadow.camera,{left:-w,right:w,top:w,bottom:-w});sun.shadow.camera.updateProjectionMatrix();
 return true
}
setzeStimmung(stimmungName);
const up=V(0,1,0), right=V(1,0,0), Z=V(0,0,1);
const cube=new T.BoxGeometry(),cyl=new T.CylinderGeometry(1,1,1,12),orb=new T.SphereGeometry(1,12,9),round=new T.SphereGeometry(1,small?6:7,small?4:5),plane=new T.PlaneGeometry(),rock=new T.IcosahedronGeometry(1,0);
const plain=new T.MeshStandardMaterial({roughness:.9}),metal=new T.MeshStandardMaterial({roughness:.47,metalness:.43});
function surface(name,span,ns=.55){
 let m=new T.MeshStandardMaterial({map:tex(name),normalMap:tex(name+'_n',true),normalScale:new T.Vector2(ns,ns),roughness:.92});
 m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
 #ifdef USE_INSTANCING
 vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 vec2 tiling=abs(normal.x)>.9?sc.zy:(abs(normal.y)>.9?sc.xz:sc.xy);
 vMapUv=uv*tiling/${span.toFixed(2)}+instanceMatrix[3].xz*.27;
 if (tiling.x>tiling.y*3.)vMapUv=vMapUv.yx;
 vNormalMapUv=vMapUv;
 #endif`)};
 m.customProgramCacheKey=()=>name;return m
}
const wood=surface('medieval_wood',1.25),walls=surface('white_plaster_rough_01',2.2,.36),stone=surface('old_stone_wall_02',3.3),tile=surface('clay_roof_tiles_02',3.25,.78),reed=surface('reed_roof_04',2.7),boards=surface('weathered_brown_planks',2,.9),bark=surface('bark_brown_02',2.6);
let batches=new Map(),frame=new T.Matrix4(),obstacles=[],houses=[],smoke=[],trees=[],leaves=[],animated=[],shadows=[],region='core';
function frameAt(x,y,z,a=0){return new T.Matrix4().makeRotationY(a).setPosition(x,y,z)}
function here(x,y,z,a,fn){let saved=frame;frame=saved.clone().multiply(frameAt(x,y,z,a));fn();frame=saved}
const scratch=new T.Object3D();
function draw(geo,mat,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
 let key=region+'_'+geo.id+'_'+mat.id;
 if(!batches.has(key))batches.set(key,{geo,mat,region,data:[]});
 scratch.position.set(x,y,z);scratch.scale.set(w,h,d);
 if(rx.isQuaternion)scratch.quaternion.copy(rx);else scratch.rotation.set(rx,ry,rz,'YXZ');
 scratch.updateMatrix();batches.get(key).data.push([new T.Matrix4().multiplyMatrices(frame,scratch.matrix),C(color)]);
}
const box=(m,c,...a)=>draw(cube,m,c,...a),beamCol=0x9b6949,iron=0x443831;
function pole(m,c,x,y,z,r,h,rx=0,ry=0,rz=0){draw(cyl,m,c,x,y,z,r,h,r,rx,ry,rz)}
function beam(a,b,w,m=wood,c=beamCol,d=w,g=cube){
 let p=V(...a),q=V(...b),dir=q.clone().sub(p),v=p.lerp(q,.5);
 draw(g,m,c,v.x,v.y,v.z,w,dir.length()+.01,d,new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
}
function block(x,z,w,d,a=0){
 const p=V(x,0,z).applyMatrix4(frame),rot=a+Math.atan2(frame.elements[8],frame.elements[10]);
 obstacles.push({x:p.x,z:p.z,r:w/2,t:d/2,s:sin(rot),c:cos(rot),a:rot});
}
function intersects(x,z,rad){return trifft(x,z,rad,hausTest,obstacles)}
function flush(){
 for(let {geo,mat,data,region} of batches.values()){
  let m=new T.InstancedMesh(geo,mat,data.length);
  for(let i=0;i<data.length;i++){m.setMatrixAt(i,data[i][0]);m.setColorAt(i,data[i][1])}
  m.castShadow=region!=='far'&&region!=='fernkrone'&&region!=='meadow'&&region!=='horizon';m.receiveShadow=true;m.computeBoundingSphere();scene.add(m);
  if(mat.userData.laub)m.customDepthMaterial=laubSchatten;
  let cutoff=geo.userData.range||({far:205,tree:185,fernkrone:185,trim:70,stud:112,detail:45}[region])||(region==='meadow'?56:(region==='leaf'?89:0));
  if(cutoff){
   const blocks=new Map();
   for(let entry of data){
    const e=entry[0].elements,u=Math.floor(e[12]/28),v=Math.floor(e[14]/28),k=u*1000+v;
    if(!blocks.has(k))blocks.set(k,{x:u*28+14,z:v*28+14,items:[]});
    blocks.get(k).items.push(entry)
   }
   rangeObjects.push(m);m.userData.blocks=Array.from(blocks.values());m.userData.r=cutoff;m.userData.ab=region==='fernkrone'?89:0
  }
  if(region==='leaf')leaves.push(m);
 }
 batches.clear()
}
// wandhoehe() in fassade.js (nur den nahen Teil) und boden() in wiese.js wiederholen diese Formel als GLSL. Alle Stellen zusammen ändern.
function H(x,z){return -.016*(x+35)-.016*z+.55*sin(.037*x)*sin(.04*z)+Math.pow(Math.max(0,dist(x,z-75)-335),1.18)*(.023+.021*sin(x*.034)*cos(z*.028))}
const roads=KAT.roads;
let mask,maskCtx;
function canvas(w,h,paint){
 const e=document.createElement('canvas');e.width=w;e.height=h;paint(e.getContext('2d'));let t=new T.CanvasTexture(e);return t
}
function ground(){
 const contact=contactMap();
 const resolution=2048,unit=resolution/600;
 mask=canvas(resolution,resolution,g=>{
  maskCtx=g;g.fillStyle='black';g.fillRect(0,0,resolution,resolution);g.translate(resolution*.5,resolution*.5-80*unit);g.scale(unit,unit);g.lineCap='round';g.lineJoin='round';
  for(let k=4;k>=0;k--){
   g.strokeStyle=g.fillStyle=['#fff','#eaeaea','#adadad','#585858','#161616'][k];
   for(let [name,w,pts] of roads){g.beginPath();for(let [x,z] of pts)g.lineTo(x,z);g.lineWidth=w+k*.56;g.stroke()}
   for(let [x,z,w,d] of [[-41,-21,9,6],[148.94,50.31,7.23,4.24],[-26,-6,4,5],[-13,4,4,2],[56,31,3,2]]){
    g.beginPath();g.ellipse(x,z,w+k*.3,d+k*.3,0,0,tau);g.fill()
   }
  }
 });mask.flipY=false;
 let earth=tex('brown_mud_dry'),en=tex('brown_mud_dry_n',true);
 let dirt=tex('ph_trampelpfad'),grass=tex('grass_ground'),dn=tex('ph_trampelpfad_n',true),gn=tex('grass_ground_n',true),cob=tex('ph_dorfpflaster'),cn=tex('ph_dorfpflaster_n',true),pflasterKarte=tex('ph_dorfpflaster_arm',true);
 // Flach über den Platz gesehen verschmieren die Steine sonst schon nach zehn Metern zu Streifen.
 if(!small)for(const t of [cob,cn,pflasterKarte])t.anisotropy=16;
 const mat=new T.MeshStandardMaterial({map:grass,normalMap:gn,roughness:.95,normalScale:new T.Vector2(1.,1.)});
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{earth:{value:earth},en:{value:en},contact:{value:contact},dirt:{value:dirt},mask:{value:mask},dn:{value:dn},cob:{value:cob},cn:{value:cn},pflasterKarte:{value:pflasterKarte},pflasterSonne:sonneRichtung});
  s.vertexShader='varying vec3 bodenOrt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bodenOrt=position;');
  s.fragmentShader=wiesenton+'uniform sampler2D dirt,mask,dn,cob,cn,contact,earth,en;\n'+PFLASTER_GLSL+s.fragmentShader.replace('#include <map_fragment>',`
  vec2 p=vMapUv;
  vec3 meadow=texture2D(map,p/4.).rgb;
  float noise=texture2D(map,p/21.).r;
  vec2 jitter=texture2D(map,p/13.).rg*.55;
  vec3 rock=mix(texture2D(dirt,p/1.9+jitter*.06).rgb,texture2D(dirt,p.yx/5.3+jitter*.1).rgb,.38);
  rock=mix(rock,texture2D(earth,p/4.5+.05*jitter).rgb,clamp(.05+noise*1.1-.09*meadow.g,.05,.4));
  rock=pow(rock/.24,vec3(1.55))*.24;
  rock=mix(rock,vec3(dot(rock,vec3(.3,.55,.15))),.22);
  
  float path=smoothstep(.15,.83,wegrand(p,texture2D(mask,vec2(.5,.36666667)+p/600.+(meadow.rg-.13)*.002).r)+.55*(rock.r-.28));
  float brunnen=length(p-vec2(-41.,-21.)),plaza=1.-smoothstep(7.,12.5,brunnen+meadow.g*3.+noise*3.);
  float nearDoor=vorplatz(p);
  float apron=1.-smoothstep(.8,2.45,nearDoor+meadow.g*.38);
  path=max(path,apron);plaza=max(plaza,apron*.93);
  float edge=min(length(p-vec2(-15.,-4.)),length(p-vec2(-15.,-20.)));
  plaza=max(plaza,1.-smoothstep(4.5,10.,edge+meadow.g*4.));
  // Am Rand sinken die Steine in die Erde: zuerst verschwinden die Fugen, zuletzt die höchsten Köpfe.
  float fern=length(cameraPosition-bodenOrt);
  vec3 blick=pflasterBlick(p,smoothstep(.02,.3,plaza)*(1.-smoothstep(11.,19.,fern)));
  vec2 pq=blick.xy/${PFLASTER_MASS.toFixed(2)};
  // Ableitungen des unverschobenen Orts: An den Steinkanten springt der verschobene, dort entstünden helle Punkte.
  vec2 pgx=dFdx(p)/${PFLASTER_MASS.toFixed(2)},pgy=dFdy(p)/${PFLASTER_MASS.toFixed(2)};
  vec3 parm=textureGrad(pflasterKarte,pq,pgx,pgy).rgb,stein=textureGrad(cob,pq,pgx,pgy).rgb;
  vec2 lage=rinne(blick.xy),bord=lage.x<1.?randstein(lage):vec2(0.);
  float lauf=lage.x,rille=(1.-smoothstep(.16,.42,lauf))*plaza,rinnenHoehe=1.;
  if(lauf<.2)rinnenHoehe=pflasterHoehe(blick.xy,pgx,pgy,true);
  float wasser=(1.-smoothstep(.12,.15,lauf))*(1.-smoothstep(.15,.20,rinnenHoehe))*plaza,einfassung=bord.x*step(.05,plaza)*smoothstep(0.,.35,lage.y);
  float pflaster=clamp((parm.b-(1.-plaza)*1.2+.22)*4.5,0.,1.);
  stein=mix(vec3(dot(stein,vec3(.3,.55,.15))),stein,.82)*mix(.42,1.12,parm.r)*mix(.42,1.,blick.z)*(.72+.75*smoothstep(.1,.8,parm.b));
  if(einfassung>.01)stein=mix(stein,textureLod(cob,pq,5.).rgb*(.75+.85*pfRausch(p*19.)+.45*pfRausch(p*71.))*(.8+.45*pfHash(floor(vec2(lage.y*2.8,3.))))*mix(.25,1.05,bord.y)*mix(.5,1.,blick.z),einfassung);
  // Feucht und bemoost um den Brunnenfuß und in der Rinne.
  float feucht=max(rille,(1.-smoothstep(1.7,2.9,brunnen+meadow.g*1.6))*.75);
  feucht*=1.-.65*einfassung*smoothstep(.3,.9,bord.y);
  stein=mix(stein,stein*vec3(.50,.52,.40),feucht);
  stein=mix(stein,vec3(.055,.066,.022),(1.-smoothstep(.15,.5,parm.b))*feucht*.7);
  vec3 soil=mix(rock*vec3(.80,.78,.80),stein,pflaster);
  soil=mix(soil,soil*vec3(.34,.36,.30)+vec3(.006,.008,.005),wasser);
  #ifndef SPARSAM
  // Am Rand des Platzes liegt Stroh, das Wagen und Vieh vertragen haben.
  float saum=smoothstep(.02,.22,plaza)*(1.-smoothstep(.45,.95,plaza))*(1.-apron)*smoothstep(.30,.62,pfRausch(p*.55)+.25*pfRausch(p*2.3));
  float strohFern=smoothstep(.02,.06,fwidth(p.x)+fwidth(p.y)),halme=0.;
  if(saum>.01)halme=mix(stroh(p),.34,strohFern)*saum;
  soil=mix(soil,vec3(.34,.25,.115)*(.7+.6*pfRausch(p*13.)),halme*.9);
  #endif
  vec2 texel=vec2(1./600.,0.);
  vec2 mp=vec2(.5,.36666667)+p/600.;
  vec2 side=vec2(texture2D(mask,mp+texel).r-texture2D(mask,mp-texel).r,texture2D(mask,mp+texel.yx).r-texture2D(mask,mp-texel.yx).r);
  float verge=smoothstep(.04,.44,length(side));
  soil*=vec3(1.)-.21*verge;
  meadow*=.8+texture2D(map,p.yx/13.).g*.94;
  float debris=smoothstep(.05,.46,noise+meadow.r*.23);
  meadow=mix(meadow,meadow*vec3(1.36,1.03,.82),debris);
  soil*=.94+.28*texture2D(earth,p/1.76).r;
  float korn=.6+1.6*texture2D(map,p/1.7).g;
  // Unter den Halmen liegt dunkler, warmer Grund. In der Ferne steht der Boden für die Halme selbst, mit Büscheln als Flecken.
  float weite=smoothstep(9.,30.,fern),flecken=wn(p*2.1)*.6+wn(p*5.3)*.4;
  float krume=clamp(dot(rock,vec3(.3,.55,.15))/.17,.15,2.2);
  vec3 ton=wiesenton(p),grund=mix(ton*vec3(.72,.70,.50),rock*vec3(.36,.35,.24),smoothstep(.35,.75,flecken)*.6+.15)*krume;
  #ifndef SPARSAM
  if(weite<.6)grund=mix(grund,ton*vec3(1.9,1.55,1.5),.28*stroh(p*1.7)*(1.-smoothstep(.004,.02,fwidth(p.x)+fwidth(p.y))));
  #endif
  vec3 gras=mix(grund,ton*1.12*(.62+.40*korn)*(.70+.60*flecken),weite);

  diffuseColor.rgb*=mix(gras,soil*(.675+noise*1.72)*.92,path)*texture2D(contact,vec2(.5,.36666667)+p/600.).r;
  `).replace('#include <normal_fragment_maps>',`
  vec3 rinnenN=vec3(.5,.5,1.);
  if(einfassung>.01){
   vec2 h=vec2(randstein(rinne(blick.xy+vec2(.012,0.))).y,randstein(rinne(blick.xy+vec2(0.,.012))).y)-bord.y;
   rinnenN=normalize(vec3(-h*2.2+.5*(vec2(pfRausch(p*23.),pfRausch(p*23.+9.))-.5),1.))*.5+.5;
  }
  vec3 mapN=mix(texture2D(normalMap,p/4.).xyz,mix(mix(texture2D(dn,p/1.9+jitter*.06).xyz,texture2D(en,p/4.5).xyz,.25),mix(mix(textureGrad(cn,pq,pgx,pgy).xyz,rinnenN,einfassung),vec3(.5,.5,1.),wasser*.9),pflaster),path)*2.-1.;
  mapN.xy*=normalScale*(1.+.5*pflaster);normal=normalize(tbn*mapN);
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(roughnessFactor,mix(mix(.62,.95,parm.g),.42,feucht),pflaster*path);
  roughnessFactor=mix(roughnessFactor,.12,wasser*path);
  `)
  // Halme und Erde verschatten einander, nur nasser Stein und Wasser spiegeln den Himmel. Sonst liegt Blau auf der Wiese.
  .replace('#include <aomap_fragment>','#include <aomap_fragment>\n reflectedLight.indirectSpecular*=mix(.2,1.,max(pflaster*path*.6,wasser*path));')
 };
 // Tiles outside the camera can be discarded before sending terrain to the GPU.
 for(let a=-4;a<4;a++)for(let b=-4;b<4;b++){
  let g=new T.PlaneGeometry(130,138.75,small?21:32,small?23:34);g.rotateX(-pi/2);
  let pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i)+(a+.5)*130,z=pos.getZ(i)+65+(b+.5)*138.75;
   pos.setXYZ(i,x,H(x,z),z);g.attributes.uv.setXY(i,x,z)
  }
  g.computeVertexNormals();let m=new T.Mesh(g,mat);m.receiveShadow=true;scene.add(m)
 }
}
function onRoad(x,z,r){
 for(let [,w,pts] of roads){
  for(let i=1;i<pts.length;i++){
   let [a,b]=pts[i-1],[u,v]=pts[i],dx=u-a,dz=v-b;
   let t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
   if((x-a-t*dx)**2+(z-b-t*dz)**2<(w*.5+r)**2)return true
  }
 }return ((x+41)/(10+r))**2+((z+21)/(7+r))**2<1
}

const gableGeo=(()=>{let shape=new T.Shape();shape.moveTo(-.5,0);shape.lineTo(.5,0);shape.lineTo(0,1);shape.closePath();return new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false})})();
// Sagt dem Wandstoff in ort.js, dass die Oberkante schräg läuft. Andere Formen haben das Attribut nicht und lesen 0.
gableGeo.setAttribute('giebelform',new T.Float32BufferAttribute(new Float32Array(gableGeo.attributes.position.count).fill(1),1));

function village(){ortskern()}
function barrel(x,z,h=.98){here(x,0,z,0,()=>{obj('fass',0,-.018,0,h,.71);block(0,0,.72*h,.72*h)})}
function bench(){
 block(0,0,2.52,.92);werkstueck('markttisch',0,0,0)
}
function stall(x,z,a,type){
 here(x,H(x,z),z,a,()=>{
  bench();
  for(let i of [-1,1]){
   for(let j of [-1,1])box(oak,0x8c7052,i*1.66,1.22,j*1.17,.115,2.82-j*.35,.115);
   beam([-1.76,2.72-.33*i,1.17*i],[1.76,2.72-.33*i,1.17*i],.09,oak,0x8c7052);
   beam([i*1.66,2.34,1.21],[i*1.66,3.04,-1.23],.1,oak,0x8c7052);
  }
  spanneMarkttuch(frame.clone(),[[.47,.40,.28],[.40,.35,.25],[.44,.36,.23]][type]);
  if(type===0){
   const farben=[];
   for(let j=-2;j<=2;j++)for(let k=-1;k<=1;k++)farben.push(pick([0xcc7432,0xe29d4b,0xb76931]));
   brotAuslage(frame.clone(),farben)
  }else if(type===1){
   for(let j=-1;j<=1;j++){
    // Die Ware kommt aus STAENDE in dinge.js. Die gemeinsame Zufallsfolge läuft weiter wie mit den früheren Früchten.
    for(let k=0;k<34*4;k++)rand()
   }
  }else{
   for(let k of [-1,1])box(plain,k==1?0x8c4a44:0xcebc92,k*.6,2,-1,.86,1.95,.05)
  }
  barrel(-2.2,-.22,.95)
 })
}
function market(){
 stall(-48.24,-17,pi/2,0);stall(-27.26,-2.5,pi/2,1);stall(-18.75,-31.6,-pi/2,2);
 for(let [x,z,a] of [[-34.75,-25,-pi/2],[-33,5.02,pi],[-12,6.53,pi]])here(x,H(x,z),z,a,()=>{
  bench();for(let j of [-1,0,1])box(wood,0xd19c60,-.15,.948,j*.2,1.94,.09,.16);
  barrel(1.99,0);barrel(2.62,.49,.79)
 });
 here(-41,H(-41,-21),-21,0,()=>{
  block(0,0,2.65,2.65);werkstueck('dorfbrunnen',0,0,0);
  marktspiegel();
  const alt=0x9a7a58;
  for(let i of [-1,1]){box(oak,alt,i*1.44,1.68,0,.18,3.42,.22);
   beam([i*1.44,2.23,0],[i*.65,3.09,0],.115,oak,alt)}
  box(oak,alt,0,3.14,0,3.74,.22,.21);
  pole(oak,0x9a8468,0,2.02,0,.139,3.47,0,0,pi/2);
  windenseil(2.02,.139);
  obj('eimer',EIMER[0],.826,EIMER[1],.435,.8);
  for(let a of [0,pi])werkstueck('brunnendach',0,0,0,a,0xd2dee2);
  // Kraut in den Fugen um den Brunnenfuß. Goldener Winkel statt rand(), die gemeinsame Folge bleibt gleich.
  for(let i=0;i<26;i++){
   const w=i*2.39996,r=i<14?1.63+.05*(i%3):2+.19*((i*7)%13),px=r*cos(w),pz=r*sin(w);
   pflanze(['klee','loewenzahn','ampfer'][i%3],px,H(px-41,pz-21)-H(-41,-21),pz,(i<14?1:.7)*(1+.25*(i%4)),w*3)
  }
 });
 // Drei Wagen. Ihre Form kommt aus dinge.js, der Platz bleibt hier, damit Bäume und Beete ihn weiter meiden.
 for(let [x,z,a] of [[-37,-5,1.1],[-50,-24,0],[2,11,1.7]]){
  here(x,H(x,z),z,a,()=>block(0,0,1.84,2.76));wagenplaetze.push(obstacles.at(-1));
  for(let k=0;k<7;k++)rand()   // so viele Zahlen zog die frühere Ladung aus Stämmen
 }
 for(let [x,z,a,len] of [[-52,-5.7,.1,9],[-46,-40,.39,10],[-76,-22,1.16,12],[-47,25,.23,8],[-34.8,38,1.42,8]]){
  here(x,H(x,z),z,a,()=>{
   block(0,0,len,.16);
   for(let i=0;i<=len;i++)box(wood,0x987344,i-len/2,.48,0,.128,range(1.15,1.46),.13,0,0,range(-.07,.07));
   for(let i of [.37,.86])box(wood,0xb18a61,0,i,.061,len+.34,.127,.097)
  })
 }
}
// Die frühere, gemalte Laubkarte verbrauchte 14691 Zufallszahlen. Die Folge läuft gleich weit, sonst verschiebt sich das ganze Dorf.
for(let i=0;i<14691;i++)rand();
const tickUniform={value:0};
function winds(m,amount){
 m.onBeforeCompile=s=>{s.uniforms.seconds=tickUniform;
 s.vertexShader='uniform float seconds;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 transformed.x+=sin(seconds*1.44+instanceMatrix[3].x*1.3+instanceMatrix[3].z*.6)*uv.y*${amount};`)};
 m.customProgramCacheKey=()=>String(amount)
}
// Die Laubkarte zeigt vier Zweige (werkstatt/modelle/zweige.py). Welchen eine Karte trägt und ob er gespiegelt ist, folgt aus ihrem Ort.
const LAUBWAHL='#include <uv_vertex>\n{float w=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*437.585)*8.;vBlatt=uv;vec2 k=w<4.?uv:vec2(1.-uv.x,uv.y);w=floor(mod(w,4.));vMapUv=(k+vec2(mod(w,2.),floor(w*.5)))*.5;}';
// Ausschnitt der Laubkarte, für Bild und Schatten derselbe. In der Ferne mitteln die kleineren Stufen die Deckung weg, die Zahl gleicht das aus.
const LAUBSCHNITT='{vec2 px=vMapUv*1024.,du=dFdx(px),dv=dFdy(px);diffuseColor.a*=1.+.15*.5*log2(max(1.,max(dot(du,du),dot(dv,dv))));diffuseColor.rgb*=mix(.62,1.15,smoothstep(.1,.9,vBlatt.y));}\n#include <alphatest_fragment>';
function laubkarte(s){
 s.vertexShader='varying vec2 vBlatt;\n'+s.vertexShader.replace('#include <uv_vertex>',LAUBWAHL);
 s.fragmentShader='varying vec2 vBlatt;\n'+s.fragmentShader.replace('#include <alphatest_fragment>',LAUBSCHNITT)
}
// Laub wird nach der Richtung seines Zweigs beleuchtet (lokale Hochachse der Karte), nicht nach der Kartenfläche.
// So hat die Krone eine Licht- und eine Schattenseite. Karten, die man von der Kante sieht, lösen sich auf, sonst stehen sie als Spieße im Bild.
const LAUBKANTE='{vec3 kante=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));diffuseColor.a*=smoothstep(.08,.38,abs(dot(kante,normalize(vViewPosition))));}\n';
const laubzweige=tex('laub_zweige');laubzweige.wrapS=laubzweige.wrapT=T.ClampToEdgeWrapping;
// Kronen, Sträucher und Ranken teilen sich die Zweigkarte. wind: Ausschlag in Metern.
function laubstoff(wind){
 const m=new T.MeshLambertMaterial({map:laubzweige,side:T.DoubleSide,alphaTest:.4});m.color.setRGB(1.55,1.62,1.75);m.userData.laub=true;
 winds(m,wind);const weht=m.onBeforeCompile;
 m.onBeforeCompile=s=>{weht(s);
  s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n objectNormal=normalize(vec3(0.,1.,0.)+objectNormal*.3);');
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal*=faceDirection;\n#endif');
  laubkarte(s);s.fragmentShader=s.fragmentShader.replace(LAUBSCHNITT,LAUBKANTE+LAUBSCHNITT)};
 m.customProgramCacheKey=()=>'laub'+wind;return m
}
const leaf=laubstoff('0.04');
// Der Schatten braucht denselben Wind und denselben Ausschnitt, sonst wirft die ganze Karte Schatten.
const laubSchatten=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
winds(laubSchatten,'0.04');
{const wind=laubSchatten.onBeforeCompile;
laubSchatten.onBeforeCompile=s=>{wind(s);laubkarte(s)};
laubSchatten.customProgramCacheKey=()=>'laubSchatten'}
function flora(){
 for(let [x,z,h] of [[-51,-6.8,11],[-49,-31,10],[-34,-17,8],[-36.9,19,10.6],[-31,36,9.4],[-20,52,10.3],[-.64,47.87,8.2],[1.68,22.26,9.4],[-1.4,8.86,7.89],[-24.99,-39.62,9.3],[-61,-20,9],[-36,24,12],[11,8,7],[30,22,10],[-29,-45,10],[4,-33,12]])if(!intersects(x,z,.33)&&!onRoad(x,z,-.75))greenery(x,z,h);
 for(let [x,z] of KAT.trees)if(!intersects(x,z,.45)&&!onRoad(x,z,-.38))greenery(x,z,range(5.5,10));
 for(let i=0;i<530;i++){
  let a=rand()*tau,d=range(42,i<167?166:360),x=d*cos(a),z=d*sin(a)+(i<167?0:85);
  if(dist(x+36,z+14)<27||intersects(x,z,2)||onRoad(x,z,2.2))continue;greenery(x,z,range(5,14))
 }
 region='horizon';
 for(let i=0;i<530;i++){
  let a=i*2.4,r=range(345,473),x=r*cos(a)*.887,z=r*sin(a)+78;
  draw(rock,plain,pick([0x4a5426,0x576534,0x394524,0x797132]),x,H(x,z)+3,z,range(6,16),range(3,10),range(6,16))
 }
 region='meadow';
 // Die Büschel malte früher eine Zeichenfläche. Ihre Würfe bleiben, sonst verschöbe sich alles Folgende.
 for(let i=0;i<112*5;i++)rand();
 const grass=bueschelstoff();
 const pixels=maskCtx.getImageData(0,0,2048,2048).data;wiese();
 for(let i=0;i<(small?22500:42500);i++){
  let x=i%3?range(-96,85):range(-237,242),z=i%3?range(-80,84):range(-192,350);
  const road=pixels[4*(Math.floor((z+220)*2048/600)*2048+Math.floor((x+300)*2048/600))];
  if(road>125||hausTest(x,z,.02)||dist(x+18,z)<64&&intersects(x,z,.026))continue;
  const h=range(.19,.62)*(.93+sin(x*.48)*cos(z*.36)*.48),y=H(x,z);
  draw(plane,grass,pick([0xffffff,0xfff0cf,0xf1f6da,0xe6f2d8]),x,y+h*.34,z,h*2.1,h*.91,1,0,range(0,pi));
  if(i%3===0)draw(plane,grass,0xf2eed2,x+.061,y+h*.367,z+.042,h*1.73,h*.96,1,.08,range(0,pi));
  if(i%11===0&&dist(x+27,z)<56)for(let j=0;j<5;j++)wiesenblume(pick([0,1,2]),x+range(-.42,.42),h*.76+range(-.06,.086),z+range(-.38,.38))
 }
 // Im Dorf stehen niedrige Büschel dichter. Eigene Zufallsfolge, damit sich nichts anderes verschiebt.
 const folge=seed;seed=4711;
 for(let i=0;i<(small?17000:44000);i++){
  const x=range(-75,62),z=range(-62,72),h=range(.16,.34),a=range(0,pi),ton=.85+.3*rand();
  if(pixels[4*(Math.floor((z+220)*2048/600)*2048+Math.floor((x+300)*2048/600))]<125&&!hausTest(x,z,.02))draw(plane,grass,C(0xffffff).multiplyScalar(ton),x,H(x,z)+h*.42,z,h*2.6,h*1.1,1,0,a)
 }
 seed=folge;
 for(let i=0;i<4200;i++){
  let x=range(-68,40),z=range(-54,50);
  let n=pixels[4*(Math.floor((z+220)*2048/600)*2048+Math.floor((x+300)*2048/600))];if(n<32||n>250&&rand()>.21)continue;
  let r=range(.022,.115);draw(rock,plain,pick([0x978370,0x8c7c70,0x6a5946]),x,H(x,z),z,r,r*.49,r*.84,range(-.35,.35),range(0,pi))
 }
 region='core';
}
// Stellen vor den Haustüren [x, z, Radius], simpleDoor() und arch() tragen sie ein. Dazu die Hindernisse der drei Marktwagen. dinge.js liest beides.
const tuerPlaetze=[],wagenplaetze=[];
function merkeTuer(x,w){const p=V(x,0,.9).applyMatrix4(frame);tuerPlaetze.push([p.x,p.z,w/2+.3])}
// Andere Module ändern diese Werte nur hierüber, eine importierte Bindung lässt sich nicht beschreiben.
const setzeWelt={frame:w=>frame=w,himmelGeladen:w=>himmelGeladen=w,region:w=>region=w,seed:w=>seed=w};
const setzeKartenNaehe=weit=>{kartenNaehe=weit};
export {$,C,H,T,V,animated,bark,barrel,batches,beam,beamCol,block,boards,box,cam,canvas,clamp,cos,cube,cyl,dist,draw,file,flora,flush,frame,frameAt,gableGeo,ground,hemi,here,himmelBilder,himmelKarte,himmelVersatz,himmelslicht,houses,intersects,iron,jobs,karten,kartenFormat,laubSchatten,laubstoff,leaf,leaves,loaded,loader,market,mask,maskCtx,merkeTuer,metal,mobile,obstacles,onRoad,orb,pi,pick,plain,plane,pole,rand,range,rauchStoffe,region,renderer,roads,rock,round,scene,seed,setzeKartenNaehe,setzeStimmung,setzeWelt,sin,sky,small,smoke,sonneRichtung,sonneVersatz,spiegelToenung,stelleHimmel,stelleSonne,stimmungName,stone,strahlenKraft,sun,tau,tex,tickUniform,tile,tuerPlaetze,umgebungMitHimmel,up,village,wagenplaetze,winds,wood};
