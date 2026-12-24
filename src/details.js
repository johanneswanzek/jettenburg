'use strict';
// Gegenstände aus MODELS (Fass, Korb, Leiter), Werkstücke aus WERKSTUECKE in eigenen Metern, Atmosphäre, Feinschliff. Wichtige Namen: obj, werkstueck, objects, details, atmosphere.
import {baueStrahlen} from './strahlen.js';
import {C,H,T,V,bark,batches,beam,block,boards,box,cam,canvas,clamp,cos,cube,cyl,dist,draw,frame,here,houses,laubstoff,leaf,mobile,obstacles,onRoad,orb,pi,pick,plain,plane,pole,rand,range,region,round,scene,seed,setzeWelt,sin,small,smoke,sonneRichtung,tau,tex,tickUniform,tile,up,winds,wood} from './welt.js';
import {baueRauch} from './rauch.js';
import {linen,wool} from './leben.js';
import {FASSADE} from './fassade.js';
import {oak} from './ort.js';
const assets={};
function decode(s,type){const a=atob(s),b=new Uint8Array(a.length);for(let i=0;i<a.length;i++)b[i]=a.charCodeAt(i);return new type(b.buffer)}
// Holt eine Datei als Bytes. In der Einzeldatei ist die Adresse der Inhalt selbst.
async function holeDaten(src,signal){
 if(src.startsWith('data:'))return decode(src.split(',')[1],Uint8Array).buffer;
 const antwort=await fetch(src,{signal});if(!antwort.ok)throw new Error(src+': '+antwort.status);return antwort.arrayBuffer()
}
function koerper(v,f){
 let geom=new T.BufferGeometry(),a=decode(v,Int16Array),p=[],n=[],uv=[];
 for(let i=0;i<a.length;i+=8){
  p.push(a[i]/1e4,a[i+1]/1e4,a[i+2]/1e4);n.push(a[i+3]/1e4,a[i+4]/1e4,a[i+5]/1e4);uv.push(a[i+6]/4096,1-a[i+7]/4096)
 }
 for(let [k,d,size] of [['position',p,3],['normal',n,3],['uv',uv,2]])geom.setAttribute(k,new T.Float32BufferAttribute(d,size));
 geom.setIndex(new T.BufferAttribute(decode(f,Uint16Array),1));return geom
}
// Die Karte der Gräser hat keinen Alphakanal, ihr Grund ist schwarz. Ohne diesen Schnitt stehen die Rispen als schwarze Dreiecke im Bild.
// In der Ferne mischt sich der Grund in die feinen Rispen. Was dunkler als .1 ist, wird deshalb auf .1 aufgehellt.
function rispenfrei(m){
 m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  {vec3 halm=texture2D(map,vMapUv).rgb;float hell=max(halm.r,max(halm.g,halm.b));
   if(hell<.022)discard;
   diffuseColor.rgb*=max(1.,.1/hell);}`)};
 m.customProgramCacheKey=()=>'rispenfrei'
}
function objects(){
 for(let [key,parts] of Object.entries(MODELS)){
  if(key==='laub')continue;
  assets[key]=parts.map(([name,v,f],part)=>{
   let geom=koerper(v,f);
   if(key==='baum')geom.computeVertexNormals();
   let mat=new T.MeshStandardMaterial({map:key==='baum'?bark.map:tex(name),side:T.DoubleSide,roughness:.86});
   if(key==='licht'&&part===1){mat.emissive=C(0xff9a38);mat.emissiveIntensity=2}
   geom.userData.range=({fass:40,strauch:28,licht:28,korb:18,krug:19,eimer:19,topf:19,kiste:24,leiter:34,gras:22})[key];
   if(small&&key==='baum')geom.userData.range=84;
   if(key==='gras')rispenfrei(mat);
   if(key==='krug')mat.color=C(0x875a3f);
   return [geom,mat]
  })
 }
 // Pflanzen von Poly Haven als echte Blätter statt gemalter Karten. Je Art mehrere Wuchsformen, Höhe 1. Die letzte ist die leichte für die sparsame Fassung.
 for(const [key,formen] of Object.entries(PFLANZEN)){
  const mat=new T.MeshLambertMaterial({map:tex('pfl_'+key),side:T.DoubleSide,alphaTest:.45});winds(mat,'0.03');
  assets['pfl_'+key]=(small?formen.slice(-1):formen.slice(0,-1)).map(([hoehe,v,f])=>{const g=koerper(v,f);g.userData.range=small?28:30;return [g,mat,hoehe]})
 }
 // Werkstücke aus Blender bringen eigene Karten mit. In _orm liegt die Verdeckung im roten und die Rauheit im grünen Kanal.
 for(let [key,{teile}] of Object.entries(WERKSTUECKE))assets[key]=teile.map(([name,v,f])=>{
  const orm=tex(name+'_orm',true);
  const mat=new T.MeshStandardMaterial({map:tex(name+'_farbe'),normalMap:tex(name+'_normal',true),aoMap:orm,roughnessMap:orm,roughness:1,metalness:0});
  // Am Marktbrunnen steht immer Wasser: Der Fuß ist dunkel und bemoost, vom Rand laufen feuchte Bahnen.
  if(key==='dorfbrunnen'&&!small)mat.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 steinOrt,steinNormale;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n steinOrt=(instanceMatrix*vec4(position,1.)).xyz;steinNormale=mat3(instanceMatrix)*normal;');
   s.fragmentShader='varying vec3 steinOrt,steinNormale;\n'+FASSADE+`
   // Rauschen von zwei Seiten und von oben, nach der Richtung der Fläche überblendet. So verzieht es sich am Rund nirgends.
   float steinRauschen(vec3 p,vec3 n,float f){
    vec3 g=n*n;g*=g;g/=g.x+g.y+g.z;
    return g.x*fn(p.zy*f)+g.y*fn(p.xz*f+17.)+g.z*fn(p.xy*f+5.);
   }
`+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    // Aus der Lage im Kreis statt aus dem Winkel: Der spränge im Westen und gäbe eine harte Mooskante.
    float steinHoehe=wandhoehe(steinOrt);
    vec3 steinN=normalize(steinNormale),steinQ=steinOrt+vec3(41.,0.,21.);vec2 steinRund=steinQ.xz;
    float steinWolke=steinRauschen(steinQ,steinN,2.6)*.55+steinRauschen(steinQ,steinN,8.)*.3+steinRauschen(steinQ,steinN,27.)*.15;
    float steinNass=1.-smoothstep(.12,.62,steinHoehe-.35*steinWolke+.12);
    steinNass=max(steinNass,.7*smoothstep(.62,.85,fn(normalize(steinRund)*6.4+steinOrt.y*.35)));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.54,.46),steinNass);
    float steinMoos=smoothstep(.56,.70,steinWolke+.20*steinNass-.16*smoothstep(.2,.8,steinHoehe));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.072,.074,.022)*(.6+.8*steinRauschen(steinQ,steinN,61.)),steinMoos*.7);`)
  };
  return [koerper(v,f),mat]
 })
}
// Mitte der Flamme jeder Laterne in Weltkoordinaten.
const laternen=[],laternenLichter=[];
function obj(id,x,y,z,h,a=0,tint=0xffffff,rx=0,rz=0){
 if(id==='licht')laternen.push(V(x,y+h*.45,z).applyMatrix4(frame));
 for(let [g,m] of assets[id])draw(g,m,tint,x,y,z,h,h,h,rx,a,rz)
}
// Setzt eine Pflanze. mal vergrößert ihre natürliche Höhe.
function pflanze(art,x,y,z,mal,a=0,tint=0xffffff,neig=0){
 const l=assets['pfl_'+art],[g,m,hoehe]=l[Math.abs(Math.floor(x*37+z*91))%l.length],h=hoehe*mal;
 draw(g,m,tint,x,y-.01,z,h,h,h,neig,a,neig*.6)
}
// Zeichnet ein Werkstück in seinen eigenen Metern. y ist die Höhe des Bodens, auf dem es steht.
function werkstueck(id,x,y,z,a=0,tint=0xffffff){obj(id,x,y,z,WERKSTUECKE[id].hoehe,a,tint)}
// Mitte jeder vollen Baumkrone in Weltkoordinaten. Die Testschnittstelle liest sie (jettenburg.baeume).
const kronen=[],KARTEN_JE_KRONE=270;
function greenery(x,z,h){
 let save=region;setzeWelt.region('tree');let a=range(0,tau),tint=pick([0xb2cc96,0xdac796,0xaeb27c,0xa0c096]);
 here(x,H(x,z)-.06,z,a,()=>{
  block(0,0,h*.043,h*.043);
  // Am Ochsen spielt der vierte Auftrag: Bäume dort bekommen Stamm und volle Krone wie im Dorfkern.
  const nahOchsen=dist(x-160.4,z-57.5)<42;
  if(dist(x+24,z)<62||dist(x+112,z-95)<28||nahOchsen)obj('baum',0,0,0,h,0,0x9e8a7a);
  else beam([0,0,0],[.24,h*.69,h*.09],h*.024,bark,0xa58966,h*.024,cyl);
  const farAlt=dist(x+25,z)>68&&dist(x+112,z-95)>32,far=farAlt&&!nahOchsen;
  setzeWelt.region(far?'far':'leaf');
  // Die gemeinsame Zufallsfolge läuft genau so weit wie vor dem Umbau, sonst verschiebt sich das ganze Dorf.
  for(let i=0;i<MODELS.laub.length;i+=farAlt?8:1)for(let k=0;k<5;k++)rand();
  // Das Laub würfelt mit einer eigenen Folge je Baum.
  const alt=seed;setzeWelt.seed((Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663))>>>0);
  let inc=far?(mobile?8:4):1;
  // Mitte jeder vollen Krone in Weltkoordinaten, für die Testschnittstelle.
  if(!far)kronen.push(V(.13,2.45,.73).multiplyScalar(h/4.364).applyMatrix4(frame));
  // Eine volle Krone besteht aus Büscheln mit Lücken dazwischen: Eine Welle mit eigener Lage je Baum lichtet den Rest aus, innen zuerst.
  const lage=[range(0,tau),range(0,tau),range(0,tau)],karten=[];
  for(let i=0;i<MODELS.laub.length;i+=inc){
   const [u,b,v]=MODELS.laub[i];
   karten.push([i,sin(u*3.7+lage[0])*sin(b*3.9+lage[1])+sin(v*3.7+lage[2])*sin(b*2.9+lage[0])+.9*Math.min(1,Math.hypot(u-.13,b-2.45,v-.73)/1.2)])
  }
  if(!far)karten.sort((p,q)=>q[1]-p[1]).length=KARTEN_JE_KRONE;
  const zweige=(karten,far)=>{for(const [i] of karten){
   let [u,b,v]=MODELS.laub[i],f=h/4.364,r=f*range(.5,.86)*(far?(mobile?2.5:1.85):1);
   // Jede Karte ist ein Zweig: Der Stiel zeigt zur Mitte der Krone, das Laub nach außen. Innen ist es dunkler.
   const aus=V(u-.13,b-2.45,v-.73),tief=clamp(aus.length()/1.75,0,1);
   const p=C(tint).multiplyScalar((.3+.16*(b-1.52)+.5*tief)*range(.82,1.22));
   if(aus.lengthSq()<.01)aus.set(0,1,0);
   aus.normalize();aus.x+=range(-.4,.4);aus.z+=range(-.4,.4);aus.normalize();
   const q=new T.Quaternion().setFromUnitVectors(up,aus).multiply(new T.Quaternion().setFromAxisAngle(up,range(0,tau)));
   draw(plane,leaf,p,f*u,f*b,f*v,r*1.12,r,r,q)
  }};
  zweige(karten,far);
  // Endet die volle Krone, übernimmt eine sparsame bis zur Sichtweite des Stamms. Sonst stünde der Stamm dort kahl.
  // In der sparsamen Fassung endet der Stamm schon mit der vollen Krone.
  if(!far&&!small){setzeWelt.region('fernkrone');zweige(karten.filter((_,k)=>k%4===0),true)}
  setzeWelt.seed(alt);
 });
 setzeWelt.region(save)
}
function details(){
 for(let [x,z,a,w,d] of houses){
  if(dist(x+23,z+9)>57)continue;
  here(x,H(x,z),z,a,()=>{
   let e=d/2;
   obj('licht',1.14,1.76,e+.24,.52,0);
   if(rand()<.4)obj('leiter',-w*.36,-.16,e+1.24,3.8,pi/2,0xffffff,-.29);
   let i=rand()<.5?1:-1;
   obj('kiste',i*1.94,.04,e+.52,.44,range(-.16,.16));block(i*1.94,e+.5,1.04,.59);
   obj('topf',i*1.84,.475,e+.52,.23);obj('krug',i*2.15,.47,e+.41,.29);
   for(let j=0;j<4;j++)obj('strauch',-w/2+.24+range(-.35,.35),-.094,range(-e,e),range(.49,1.45),rand()*6,0xbeb069)
  })
 }
 for(let [x,z,a] of [[-48.24,-17,pi/2],[-27.26,-2.5,pi/2],[-18.75,-31.6,-pi/2]]){
  here(x,H(x,z),z,a,()=>{
   for(let i of [-1,1]){
    obj('licht',i*1.52,1.8,1.16,.55,.3);obj('kiste',i*1.44,.012,1.06,.36,range(-.3,.3));block(i*1.44,1.06,.81,.41)
   }
   obj('krug',1.49,.38,1.05,.34);obj('korb',-1.41,.38,1.14,.186,.32);
   for(let k=0;k<12*4;k++)rand()   // früher lagen Früchte aus Kugeln im Korb
   obj('eimer',.89,.01,-.96,.41)
  })
 }
 for(let [x,z] of [[-32,-18],[-13,-11],[-48,-6.7],[-48,-26],[-5,9],[-39,9],[-34,-31],[-62,-5],[-45,-28],[7,-6],[22,13],[25,8],[6,42],[-14,-32]]){
  for(let i=0;i<4;i++){let u=x+range(-1.85,1.85),v=z+range(-.89,.89);if(!onRoad(u,v,.4))obj('strauch',u,H(u,v)-.085,v,range(.59,1.66),rand()*tau,pick([0xc3bb99,0xd6c691,0xcfdb93]))}
 }
 for(let i=0;i<440;i++){
  let a=range(-56,0),b=range(-30,20);if(onRoad(a,b,.12))continue;
  obj('gras',a,H(a,b)-.018,b,range(.19,.62),range(0,6),0xfdf6be)
 }
}
function contactMap(){
 let t=canvas(2048,2048,g=>{
  g.fillStyle='#fff';g.fillRect(0,0,2048,2048);g.translate(1024,1024-80*2048/600);g.scale(2048/600,2048/600);
  g.lineJoin='round';
  for(let [,,,p] of KAT.buildings){
   g.beginPath();for(let [x,z] of p)g.lineTo(x,z);g.closePath();g.fillStyle='#665e53';g.fill();
   for(let i=8;i>0;i--){g.lineWidth=i*.42;g.strokeStyle='rgba(0,0,0,'+(.025+.139*(1-i/8)**2)+')';g.stroke()}
  }
  bodenschatten=g;obstacles.forEach(dunkleBoden)
 });t.flipY=false;return t
}
// Zeichnet den Kontaktschatten eines Hindernisses in die Bodenkarte, auch noch nach contactMap() (dinge.js).
let bodenschatten;
function dunkleBoden(o){
 const g=bodenschatten;g.save();g.translate(o.x,o.z);g.rotate(-o.a);
 for(let i=11;i>0;i--){
  let b=i*.16;g.fillStyle='rgba(0,0,0,'+(.016+.16*(1-i/11)**3)+')';
  g.beginPath();g.roundRect(-o.r-b,-o.t-b,2*(o.r+b),2*(o.t+b),b);g.fill()
 }g.restore()
}
// Fast derselbe Schatten für Tausende Dinge: Je Größe einmal gemalt, dann nur noch gestempelt.
const stempel=new Map();
function stempleBoden(o){
 const k=o.r.toFixed(2)+' '+o.t.toFixed(2),b=2,w=2*(o.r+b),h=2*(o.t+b);
 if(!stempel.has(k)){
  const c=document.createElement('canvas'),g=c.getContext('2d'),karte=bodenschatten;
  c.width=Math.ceil(w*8);c.height=Math.ceil(h*8);g.scale(c.width/w,c.height/h);
  bodenschatten=g;dunkleBoden({x:w/2,z:h/2,a:0,r:o.r,t:o.t});bodenschatten=karte;stempel.set(k,c)
 }
 const g=bodenschatten;g.save();g.translate(o.x,o.z);g.rotate(-o.a);g.drawImage(stempel.get(k),-w/2,-h/2,w,h);g.restore()
}
// Wagenspuren: zwei dunkle Rinnen längs eines Wegs, mal tief, mal kaum zu sehen.
function spurBoden(a,b,u,v,kraft){
 const g=bodenschatten,l=Math.hypot(u-a,v-b),nx=-(v-b)/l*.68,nz=(u-a)/l*.68,s=a*.13+b*.17;
 for(let d=0;d<l;d+=.6){
  const t=d/l,q=Math.sin(d*.21+s)*.32,x=a+(u-a)*t+nx*q,z=b+(v-b)*t+nz*q,k=kraft*(.55+.45*Math.sin(d*.37+s*3));
  for(const e of [-1,1]){g.fillStyle=`rgba(0,0,0,${k})`;g.beginPath();g.arc(x+nx*e,z+nz*e,.24,0,7);g.fill();g.fillStyle=`rgba(0,0,0,${k*.35})`;g.beginPath();g.arc(x+nx*e,z+nz*e,.5,0,7);g.fill()}
 }
}
function atmosphere(){
 let png=canvas(128,128,g=>{let grad=g.createRadialGradient(64,64,0,64,64,63);grad.addColorStop(0,'#fff');grad.addColorStop(.4,'#ffffff90');grad.addColorStop(1,'#ffffff00');g.fillStyle=grad;g.fillRect(0,0,128,128)});
 baueRauch(smoke.sort((a,b)=>a.ort.lengthSq()-b.ort.lengthSq()).slice(0,9).map(({id,auslass:{x,y,z}})=>({id,x,y,z})));
 let pts=[],buf=new T.BufferGeometry();
 for(let i=0;i<460;i++)pts.push(range(-64,16),range(.3,8),range(-33,21));
 buf.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 // Schwebeteilchen: Ein Würfel von 22 m wandert mit der Kamera, jedes Teilchen kommt am anderen Rand wieder herein. Gegen die Sonne leuchten sie.
 const staub=new T.PointsMaterial({color:0xffe6b2,map:png,opacity:1,transparent:true,size:.05,depthWrite:false});
 staub.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{seconds:tickUniform,sonneRichtung});
  s.vertexShader='uniform float seconds;uniform vec3 sonneRichtung;varying float glimmen;\n'+s.vertexShader.replace('#include <begin_vertex>',`
  vec3 zug=vec3(.23*seconds+.5*sin(seconds*.4+position.y*3.),.3*sin(seconds*.31+position.x),.4*cos(seconds*.27+position.z));
  vec3 transformed=mod(position*vec3(1.,2.7,1.)+zug-cameraPosition+11.,22.)-11.;
  float nah=length(transformed);
  glimmen=(.16+.84*pow(max(dot(transformed/max(nah,.01),sonneRichtung),0.),3.))*smoothstep(.7,2.,nah)*(1.-smoothstep(7.,11.,nah))*wetterwerte.w;
  transformed+=cameraPosition;`);
  s.fragmentShader='varying float glimmen;\n'+s.fragmentShader.replace('#include <map_particle_fragment>','#include <map_particle_fragment>\n diffuseColor.a*=glimmen;')
 };
 const dust=new T.Points(buf,staub);dust.frustumCulled=false;scene.add(dust);
 baueStrahlen(kronen);
 // Die Lichter bleiben immer in der Szene. Käme eines dazu, übersetzte three.js jeden Shader neu.
 if(!small)for(let i=0;i<4;i++){const l=new T.PointLight(0xffb469,0,14);laternenLichter.push(l);scene.add(l)}
}
// Hellt die Flammen auf und stellt die Lichter an die vier nächsten Laternen. hell: Licht in den Fenstern, 0 bis 1.
function leuchteLaternen(hell){
 if(!assets.licht)return;
 assets.licht[1][1].emissiveIntensity=2+2*hell;
 if(!laternenLichter.length)return;
 const nah=laternen.map(o=>({o,d:o.distanceTo(cam.position)})).sort((a,b)=>a.d-b.d);
 // Je näher die fünfte Laterne kommt, desto schwächer die vierte. So springt beim Wechsel kein Licht.
 laternenLichter.forEach((l,i)=>{l.position.copy(nah[i].o);l.intensity=17*hell*clamp((nah[4].d-nah[i].d)/3,0,1)})
}

function finishing(){
 const saved=seed;
 let canvasMat=new T.MeshStandardMaterial({map:wool,normalMap:linen,normalScale:new T.Vector2(.29,.29),roughness:.98});
 const wheat=canvas(512,512,g=>{
  g.fillStyle='#b57336';g.fillRect(0,0,512,512);
  for(let i=0;i<18500;i++){
   let x=rand()*512,y=rand()*512,r=rand()**3*3+.4;
   g.fillStyle=pick(['#47200e60','#72340a8a','#f7db8799','#eed3aa88']);
   g.beginPath();g.ellipse(x,y,r*1.6,r,0,0,tau);g.fill()
  }
 });wheat.colorSpace=T.SRGBColorSpace;
 const crust=new T.MeshStandardMaterial({map:wheat,roughness:.87});
 for(let b of batches.values()){
  if(b.geo===orb&&b.mat===plain)b.mat=crust;
  if(b.geo===cube&&b.mat===plain){
   for(let [mat,tint] of b.data)if(tint.getHex()!==0x322622)tint.multiplyScalar(1.6);
   b.mat=canvasMat
  }
 }
 const sprig=laubstoff('0.0');
 let cap=new T.CylinderGeometry(.076,.097,1,7,1,true,0,pi);
 for(let [x,z,a,w,d] of houses){
  if(dist(x+25,z+9)>64)continue;
  const front=d/2;
  here(x,H(x,z),z,a,()=>{
   for(let j of [-1,1]){
    let k=j*w*.385;
    if(rand()<.49){
     for(let q=0;q<7;q++){
      let m=q%3,n=Math.floor(q/3);
      pole(bark,0x936639,k+m*.21-.18,.13+n*.19,front+.38,.107,.63,pi/2,range(-.08,.08));
      pole(plain,0xc39561,k+m*.21-.18,.13+n*.19,front+.706,.086,.01,pi/2)
     }block(k,front+.36,.68,.67)
    }else{
     obj('topf',k,0,front+.35,.41,rand()*pi,0xaf794a);
     for(let f=0;f<7;f++){
      let an=f*2.39,b=.24*cos(an),u=.24*sin(an);
      draw(plane,sprig,0x8cbe99,k+b*.6,.525,front+.35+u*.6,.44,.49,1,.48,an,.68);
      for(let m=0;m<3;m++)draw(round,plain,pick([0x95422b,0xde8f4b,0xd66c71,0xffeed9]),k+b+range(-.05,.05),.64+range(-.07,.08),front+.35+u+range(-.05,.05),.037,.044,.039)
     }
    }
   }
   if((x+z)%2===0){
    for(let i of [-1,1]){
     beam([i*.88,2.01,front+.1],[i*.88,2.42,front+.88],.083,wood,0x875843);
     box(wood,0x935f41,i*.88,2.58,front+.46,.095,.089,1.12,.28)
    }
    box(boards,0xc79a69,0,2.62,front+.5,2.2,.091,1.14,.28);
    for(let i=-6;i<=6;i++)draw(cap,tile,0xb78064,i*.17,2.66,front+.53,1,1.14,1,pi/2+.28,0,0)
   }
  })
 }
 for(let [x,z,a] of [[-48.24,-17,pi/2],[-27.26,-2.5,pi/2],[-18.75,-31.6,-pi/2]])here(x,H(x,z),z,a,()=>{
  for(let j of [-1,1]){
   beam([j*1.66,1.84,1.17],[j*.94,2.37,1.17],.068,oak,0x8c7052);
   beam([j*1.66,1.96,-1.17],[j*1.66,2.62,-.48],.067,oak,0x8c7052)
  }
 });
 setzeWelt.seed(saved)
}
export {assets,atmosphere,contactMap,decode,details,dunkleBoden,finishing,greenery,holeDaten,koerper,kronen,leuchteLaternen,obj,objects,pflanze,spurBoden,stempleBoden,werkstueck};
