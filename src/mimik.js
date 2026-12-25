'use strict';
// Köpfe, Augen und Mimik der Figuren. Wichtige Namen: koepfe, MIM, besetzeKopf.
// Alle Köpfe teilen Netz, Hautschnitt und Mimik (werkstatt/figuren). Das Netz endet mit Gebiss und Zunge, sie bewegen sich mit.
import {FRISUREN,frisur,gesichtshaar,haarstoff,haarzufall,stirnband} from './haare.js';
import {hautlicht} from './figurstoff.js';
import {C,H,T,V,clamp,cos,hemi,sin,small,sonneVersatz,tau,tex} from './welt.js';
import {decode} from './details.js';
import {augenReflex,himmelImAuge} from './augenlicht.js';
import {piece,stitched} from './leben.js';
import {film} from './regie.js';
import {player,t} from './spiel.js';
import {trocken} from './luft.js';
const MIM=Object.fromEntries(Object.keys(MH.mimik).map((name,k)=>[name,k]));
// Kopf der sechs Bewohner nach ihrer Nummer, danach die Gäste der Aufträge. Kinder stehen am Ende.
const KOPFFOLGE=['agnes','jakob','konrad','elsbeth','veit','lene','apollonia','veltin','jodok','utz','caspar','maedchen','bub'];
// Ruhiges Gesicht je Kopf als Anteile der Mimikwege. Ein entspanntes Auge ist nie ganz offen, sonst starrt es. `schief`: um so viel schwächer ist die rechte Hälfte.
const AUSDRUCK={
 agnes:{lid:.17,laecheln:.30,brauen:.10,schief:.25},jakob:{lid:.20,zorn:.22,schief:-.3},konrad:{lid:.23,zorn:.45,presse:.25,schief:.3},elsbeth:{lid:.24,laecheln:.22,schief:-.35},
 veit:{lid:.15,laecheln:.14,brauen:.16,schief:.45},lene:{lid:.17,laecheln:.16,brauen:.08,schief:-.2},apollonia:{lid:.19,laecheln:.35,schief:.2},veltin:{lid:.22,presse:.2,brauen:.12,schief:-.4},
 jodok:{lid:.21,laecheln:.3,schief:.2},utz:{lid:.27,zorn:.35,schief:.35},caspar:{lid:.20,zorn:.3,schief:-.25},maedchen:{lid:.10,laecheln:.35,schief:.15},bub:{lid:.12,laecheln:.25,brauen:.15,schief:-.3}
};
const koepfe=(()=>{
 const punkt=decode(MH.punkt,Uint16Array),dreieck=decode(MH.dreieck,Uint16Array),uv=new T.BufferAttribute(Float32Array.from(decode(MH.uv,Uint16Array),w=>w/65535),2);
 const index=new T.BufferAttribute(new Uint16Array(dreieck),1),haut=dreieck.slice(0,MH.hautdreiecke*3).map(e=>punkt[e]),anzahl=Math.max(...punkt)+1;
 const orte=Object.fromEntries(MH.koepfe.map(k=>[k.name,{...k,ort:Float32Array.from(decode(k.ort,Int16Array),w=>w*1e-5)}]));
 // Der Halsansatz verschwindet unter jedem Kragen.
 for(const {ort} of Object.values(orte))for(let i=0;i<ort.length;i+=3){
  const eng=1-.36*clamp((-.120-ort[i+1])/.03,0,1);ort[i]*=eng;ort[i+2]=(ort[i+2]+.03)*eng-.03
 }
 const erwachsen=MH.koepfe.filter(k=>k.mass===1).map(k=>orte[k.name].ort),grund=new Float32Array(anzahl*3);
 for(const ort of erwachsen)for(let i=0;i<grund.length;i++)grund[i]+=ort[i]*1000/erwachsen.length;
 // Normalen je Punkt, nicht je Ecke: So bleibt die Naht des Hautschnitts unsichtbar.
 function normalen(ort){
  const n=new Float32Array(ort.length),a=V(),b=V(),c=V();
  for(let j=0;j<dreieck.length;j+=3){
   const [A,B,D]=[punkt[dreieck[j]]*3,punkt[dreieck[j+1]]*3,punkt[dreieck[j+2]]*3];
   a.fromArray(ort,A);b.fromArray(ort,B).sub(a);c.fromArray(ort,D).sub(a);b.cross(c);
   for(const e of [A,B,D]){n[e]+=b.x;n[e+1]+=b.y;n[e+2]+=b.z}
  }
  for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l}
  return n
 }
 const ecken=werte=>{
  const aus=new Float32Array(punkt.length*3);
  for(let i=0;i<punkt.length;i++)for(let q=0;q<3;q++)aus[i*3+q]=werte[punkt[i]*3+q];
  return new T.BufferAttribute(aus,3)
 };
 const wege=Object.values(MH.mimik).map(([wo,was])=>{
  const weg=new Float32Array(anzahl*3),d=decode(was,Int16Array);
  decode(wo,Uint16Array).forEach((e,i)=>{for(let q=0;q<3;q++)weg[e*3+q]=d[i*3+q]*1e-5});return weg
 });
 const fertig=new Map();
 // Eine Gesichtsform, auch gemischt aus zweien: So gleicht kein Passant einem der Bewohner.
 function form(name,zweiter=name,teil=0){
  const schluessel=name+zweiter+teil;if(fertig.has(schluessel))return fertig.get(schluessel);
  const a=orte[name],b=orte[zweiter],misch=(p,q)=>p+(q-p)*teil;
  const ort=a.ort.map((w,i)=>misch(w,b.ort[i])),ruhig=AUSDRUCK[name],mass=misch(a.mass,b.mass);
  for(const [weg,stark] of Object.entries(ruhig))if(weg in MIM){
   const d=wege[MIM[weg]];
   for(let i=0;i<ort.length;i+=3){
    const seite=clamp(.5-grund[i]/24,0,1),k=mass*stark*(1-Math.abs(ruhig.schief)*(ruhig.schief>0?seite:1-seite));
    for(let q=0;q<3;q++)ort[i+q]+=d[i+q]*k
   }
  }
  // Der Halsansatz verschwindet im Kragen. Er läuft dort schmaler zu, sonst sticht er bei geneigtem Kopf durch den Stoff.
  let tief=9;for(let i=1;i<ort.length;i+=3)tief=Math.min(tief,ort[i]);
  let mx=0,mz=0,n=0;for(let i=0;i<ort.length;i+=3)if(ort[i+1]<tief+.03){mx+=ort[i];mz+=ort[i+2];n++}
  for(let i=0;i<ort.length;i+=3){const eng=.24*(1-T.MathUtils.smoothstep(ort[i+1],tief,tief+.085));ort[i]-=(ort[i]-mx/n)*eng;ort[i+2]-=(ort[i+2]-mz/n)*eng}
  const f={name,ort,mass,normale:normalen(ort),grund,haut,lidrand:MH.lidrand,auge:a.auge.map((w,i)=>misch(w,b.auge[i])),
   mimik:Object.keys(MH.mimik).map((name,k)=>({name,weg:name==='lid'?wege[k].map((w,i)=>{
    // Der Weg des Lids ist um das kürzer, was es schon geschlossen ist.
    const seite=clamp(.5-grund[i-i%3]/24,0,1);return w*mass*(1-ruhig.lid*(1-Math.abs(ruhig.schief)*(ruhig.schief>0?seite:1-seite)))
   }):mass===1?wege[k]:wege[k].map(w=>w*mass)}))};
  fertig.set(schluessel,f);return f
 }
 function netz(f){
  const g=new T.BufferGeometry();
  g.setAttribute('position',ecken(f.ort));g.setAttribute('normal',ecken(f.normale));g.setAttribute('uv',uv);g.setIndex(index);return g
 }
 // Volle Mimik für die Hauptfiguren.
 function gesicht(f){
  const g=netz(f);g.morphTargetsRelative=true;
  g.morphAttributes.position=f.mimik.map(({weg})=>ecken(weg));
  g.morphAttributes.normal=f.mimik.map(({weg})=>ecken(normalen(f.ort.map((w,i)=>w+weg[i])).map((w,i)=>w-f.normale[i])));
  return g
 }
 // Passanten sprechen und blinzeln mit zwei festen Wegen im Shader.
 function statist(f){
  const g=netz(f);
  g.setAttribute('mundweg',ecken(f.mimik[MIM.auf].weg));g.setAttribute('lidweg',ecken(f.mimik[MIM.lid].weg));return g
 }
 // Grober Kopf für die Ferne: Ecken je Würfel von 18 mm fallen zusammen, die gemalte Haut bleibt.
 function fern(nah){
  const a=nah.attributes.position,wuerfel=new Map(),idx=[];
  const vertreter=i=>{
   const k=[a.getX(i),a.getY(i),a.getZ(i)].map(w=>Math.round(w/.018)).join();
   if(!wuerfel.has(k))wuerfel.set(k,i);return wuerfel.get(k)
  };
  for(let j=0;j<MH.hautdreiecke*3;j+=3){
   const e=[0,1,2].map(q=>vertreter(dreieck[j+q]));
   if(e[0]!==e[1]&&e[1]!==e[2]&&e[2]!==e[0])idx.push(...e)
  }
  // Nur die benutzten Ecken, der Rest der Liste kostete Speicher und Rechenzeit.
  const alt=[...new Set(idx)],neu=new Map(alt.map((e,i)=>[e,i])),g=new T.BufferGeometry();
  for(const key of ['position','normal','uv']){
   const q=nah.attributes[key],k=q.itemSize,aus=new Float32Array(alt.length*k);
   alt.forEach((e,i)=>{for(let m=0;m<k;m++)aus[i*k+m]=q.array[e*k+m]});g.setAttribute(key,new T.BufferAttribute(aus,k))
  }
  g.setIndex(idx.map(e=>neu.get(e)));return g
 }
 // Vordere Hälfte beider Augäpfel. Die Normale der Kugel ist zugleich die Richtung ab der Augenmitte.
 function augen(f){
  const [x,y,z,r]=f.auge,pos=[],nor=[],idx=[],rund=small?20:32,ringe=small?8:14;
  for(const s of [1,-1]){
   const von=pos.length/3;
   for(let j=0;j<=ringe;j++)for(let k=0;k<=rund;k++){
    const w=j/ringe*1.6,a=k/rund*tau,n=[sin(w)*cos(a),sin(w)*sin(a),cos(w)];
    // Die Hornhaut wölbt sich um gut einen Millimeter vor.
    const wölbung=r*(.985+.075*Math.max(0,1-(w/.52)**2)**1.5);
    pos.push(s*x+n[0]*wölbung,y+n[1]*wölbung,z+n[2]*wölbung);nor.push(...n);
    if(j&&k){const l=von+j*(rund+1)+k;idx.push(l-rund-2,l-1,l,l-rund-2,l,l-rund-1)}
   }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx);return g
 }
 return {form,gesicht,statist,fern,augen}
})();
// Haut mit gemalter Farbe, Falten, Rauheit und Verdeckung. Die Poren liegen als kleine Kachel darüber.
const poren=(()=>{
 const n=128,wurf=haarzufall(41),h=new Float32Array(n*n),d=new Uint8Array(n*n*4);
 for(let k=0;k<420;k++){
  const x=wurf()*n,y=wurf()*n,r=1.6+2.6*wurf(),tief=.5+.5*wurf();
  for(let v=-6;v<=6;v++)for(let u=-6;u<=6;u++){const X=Math.floor(x)+u,Y=Math.floor(y)+v,q=((X-x)**2+(Y-y)**2)/(r*r);h[((Y+n)%n)*n+(X+n)%n]-=tief*Math.exp(-q*1.6)}
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=(y*n+x)*4,w=(a,b)=>h[((b+n)%n)*n+(a+n)%n];
  d[i]=clamp(127.5+150*(w(x-1,y)-w(x+1,y)),0,255);d[i+1]=clamp(127.5+150*(w(x,y-1)-w(x,y+1)),0,255);d[i+2]=clamp(255+110*w(x,y),0,255);d[i+3]=255
 }
 const t=new T.DataTexture(d,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t
})();
// `krempe`: Unterkante von Hut oder Tuch über den Augen in Metern, Stärke ihres Schattens, Stärke des Schattens an den Schläfen.
function hautstoff(name,krempe=new T.Vector3(.05,0,0)){
 const karte=(art,daten)=>{const t=tex('kopf_'+name+'_'+art,daten);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t};
 const orm=karte('orm',true);
 const m=trocken(new T.MeshStandardMaterial({map:karte('farbe'),normalMap:karte('normal',true),roughnessMap:orm,aoMap:orm,roughness:1}));
 m.customProgramCacheKey=()=>'kopfhaut';
 m.onBeforeCompile=s=>hautkorn(s,krempe);return m
}
function hautkorn(s,krempe){
 hautlicht(s);s.uniforms.poren={value:poren};s.uniforms.krempe={value:krempe};
 s.vertexShader='varying vec3 kopfort;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n kopfort=position;');
 s.fragmentShader='uniform sampler2D poren;uniform vec3 krempe;varying vec3 kopfort;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;',`mapN.xy*=normalScale;
  vec3 pore=texture2D(poren,vNormalMapUv*26.).xyz;mapN.xy+=(pore.xy*2.-1.)*.85;`)).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  {float fleck=texture2D(poren,vMapUv*5.).z*.6+texture2D(poren,vMapUv*13.+.3).z*.4;diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.70,.66)+vec3(.24,.44,.50)*fleck,.75)*(.80+.21*texture2D(poren,vMapUv*26.).z);}
  roughnessFactor=clamp(roughnessFactor+.35*(1.-texture2D(poren,vMapUv*26.).z),.3,1.);`).replace('#include <aomap_fragment>',`#include <aomap_fragment>
  // Hut und Kopftuch beschatten Stirn und Schläfen. Die Schattenkarte ist dafür zu grob.
  float unter=mix(1.,mix(.34,1.,smoothstep(0.,.034,krempe.x-kopfort.y)),krempe.y);
  unter*=mix(1.,mix(.4,1.,smoothstep(.074,.052,abs(kopfort.x))),krempe.z*smoothstep(-.10,-.02,kopfort.y));
  reflectedLight.directDiffuse*=unter;reflectedLight.indirectDiffuse*=mix(unter,1.,.25);reflectedLight.directSpecular*=unter;reflectedLight.indirectSpecular*=unter*unter;
  // Im Schatten leuchtet das Blut durch, sonst wirkt Haut unter blauem Himmel grau.
  reflectedLight.indirectDiffuse*=vec3(1.09,.98,.92);`)
}
// Augapfel: Iris mit Strahlen, dunklem Rand und Tiefe, feuchtes Weiß mit Adern, Schatten des Oberlids. `farbe` ist die Iris.
const IRIS={agnes:0x6b5a36,jakob:0x5c6260,konrad:0x7a5133,elsbeth:0x6f4a30,veit:0x7d8c5b,lene:0x56798a,apollonia:0x6d5a3a,veltin:0x5a6b62,jodok:0x6b7f8c,utz:0x7fa0ad,caspar:0x4e3220,maedchen:0x6a8799,bub:0x6e5230};
function augenstoff(uniforms){
 const m=trocken(new T.MeshStandardMaterial({roughness:.3}));
 m.customProgramCacheKey=()=>'augapfel'+!!uniforms.gaze;
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{himmelFarbe:{value:hemi.color},radius:{value:11.9}},uniforms);
  const fest=!uniforms.gaze;
  s.vertexShader='varying vec3 augdir;varying float augseite;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n augdir=normal;augseite=sign(position.x);');
  s.fragmentShader=`varying vec3 augdir;varying float augseite;uniform float radius;uniform vec3 himmelFarbe;
  ${fest?'const vec2 gaze=vec2(0.);const vec3 reflex=vec3(0.);':'uniform vec2 gaze;uniform vec3 iris,reflex;'}
  float korn(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5);}
  float glatt(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(korn(i),korn(i+vec2(1.,0.)),f.x),mix(korn(i+vec2(0.,1.)),korn(i+1.),f.x),f.y);}
  `+s.fragmentShader.replace('#include <color_fragment>',`
   ${fest?'\n#ifdef USE_COLOR\nvec3 iris=vColor.rgb;\n#else\nvec3 iris=vec3(.2);\n#endif\n':''}
   vec3 dir=normalize(augdir);vec2 q=dir.xy*radius,p=q-gaze;
   float r=length(p),winkel=atan(p.y,p.x+.0001),aa=clamp(fwidth(r)*.8,.18,1.6);
   float strahl=glatt(vec2(winkel*17.,r*.55))*.6+glatt(vec2(winkel*41.+3.,r*.9))*.4;
   vec3 hue=iris*(.42+.86*strahl)*(1.18-.055*p.y);
   hue=mix(hue,iris*vec3(1.55,1.15,.62)*(.5+.7*strahl),.55*(1.-smoothstep(2.4,3.9,r)));
   hue=mix(hue,vec3(dot(hue,vec3(.3,.6,.1))),.35)*.5;hue*=1.-.78*smoothstep(4.6,5.9,r);
   hue=mix(vec3(.004),hue,smoothstep(2.1-aa,2.1+aa,r));
   float aussen=q.x*augseite,winkelrot=max(smoothstep(6.,10.5,-aussen),.6*smoothstep(7.5,11.,aussen));
   float ader=smoothstep(.80,.97,1.-abs(glatt(vec2(q.x*.55,q.y*2.1)+7.)-.5)*2.)*smoothstep(5.8,9.,r);
   vec3 weiss=mix(vec3(.47,.42,.38),vec3(.40,.21,.17),.75*winkelrot)*mix(vec3(1.),vec3(1.,.72,.68),.5*ader);
   diffuseColor.rgb=mix(hue,weiss,smoothstep(5.75-aa,5.95+aa,r));
   // Oberlid und Wimpern werfen Schatten, zu den Winkeln hin liegt das Auge tiefer.
   diffuseColor.rgb*=(1.-.78*smoothstep(-1.2,4.4,q.y+.012*q.x*q.x))*(1.-.45*smoothstep(7.,11.5,abs(q.x)))*(1.-.22*smoothstep(-3.6,-6.,q.y));
   roughnessFactor_=mix(.12,.34,smoothstep(5.2,6.4,r));
   float saum=length((q-reflex.xy)/vec2(1.05,.62)),weich=max(fwidth(saum),.25);
   totalEmissiveRadiance+=himmelFarbe*.95*reflex.z*(1.-smoothstep(1.-weich,1.+weich,saum))*(1.-smoothstep(3.1,4.6,q.y))*smoothstep(2.,4.,11.6/max(fwidth(q.x),.001));
   `).replace('vec3 totalEmissiveRadiance = emissive;','vec3 totalEmissiveRadiance = emissive;float roughnessFactor_;').replace('#include <roughnessmap_fragment>','float roughnessFactor=roughnessFactor_;')
 };
 return m
}
const fernhaar=new T.SphereGeometry(1,10,7);
// Setzt Gesicht, Augen und Haare auf den Kopfknoten. Das Gesicht trägt die Mimik in der Reihenfolge von MIM.
function besetzeKopf(head,i,eyes){
 const name=KOPFFOLGE[i],form=koepfe.form(name),stil=FRISUREN[name];
 const face=piece(head,koepfe.gesicht(form),hautstoff(name,V(stil.art==='zurück'?.055:.05,+(stil.hut||stil.art==='zurück'?1:0),stil.art==='zurück'?1:0)),0,0,0);
 face.userData.animated=true;
 const [,augeY,mitteZ,radius]=form.auge,augeZ=mitteZ+radius;
 const gaze={value:new T.Vector2()},reflex={value:new T.Vector3()};
 const eyeballs=piece(head,koepfe.augen(form),augenstoff({gaze,reflex,iris:{value:C(IRIS[name])}}),0,0,0);eyes.push(eyeballs);
 eyeballs.userData.animated=true;eyeballs.castShadow=false;
 const look=V(),blick=V(),auge=V(),drehung=new T.Quaternion();
 const messung=eyeballs.userData.augenlicht={reflex:reflex.value,gaze:gaze.value,abstand:0};
 // Aus der aktuellen Pose, ohne Gedächtnis.
 const spiegle=camera=>{
  auge.set(0,augeY,augeZ).applyMatrix4(head.matrixWorld);
  const abstand=messung.abstand=blick.setFromMatrixPosition(camera.matrixWorld).distanceTo(auge);
  if(!(abstand<3)){reflex.value.set(0,0,0);return}
  head.getWorldQuaternion(drehung);
  head.worldToLocal(blick);blick.y-=augeY;blick.z-=augeZ;blick.normalize();
  const himmel=himmelImAuge(auge.copy(blick).applyQuaternion(drehung).toArray(),sonneVersatz);
  const r=augenReflex(blick.toArray(),himmel&&auge.fromArray(himmel).applyQuaternion(drehung.invert()).toArray(),1-face.morphTargetInfluences[MIM.lid],abstand);
  reflex.value.set(r.x,r.y,r.gewicht)
 };
 eyeballs.onBeforeRender=(_renderer,_scene,camera)=>{
  spiegle(camera);
  const focus=film?.v?.face===face;
  const partner=head.userData.partner;
  if(partner)partner.getWorldPosition(look);
  else look.set(player.x,1.65+H(player.x,player.z),player.z);
  head.worldToLocal(look);look.y-=augeY;
  const weight=focus||partner?1:clamp(3.9-look.length(),0,1)*clamp(look.z*2,0,1);
  gaze.value.set(weight*clamp(look.x/Math.max(.4,look.z)*11,-3.3,3.3)+.42*Math.tanh(6*(sin(1.93*t+i)+.7*sin(4.31*t+2.3*i)))+2.6*(head.userData.seitenblick||0),
    weight*clamp(look.y/Math.max(.4,look.z)*10,-2.25,2.25)+.3*Math.tanh(5*(sin(1.37*t+i)+.6*sin(3.17*t+i))-2)-.5*Math.abs(head.userData.seitenblick||0))
 };
 const hair=piece(head,frisur(form,stil),haarstoff(),0,0,0);hair.userData.animated=true;hair.castShadow=!small;
 const fein=piece(head,gesichtshaar(form,stil,form.mimik),haarstoff(),0,0,0);
 fein.userData.animated=true;fein.castShadow=false;fein.morphTargetInfluences=face.morphTargetInfluences;face.userData.haar=fein;
 if(i===5){
  piece(head,stirnband(form,.056,.071,.012),stitched(i),0,0,0)
 }
 // Weit weg ersetzen zwei leichte Netze Gesicht, Augen, Haar und Brauen, wie bei den Passanten. Schon vorher wirft der Kopf keinen eigenen Schatten mehr.
 const nah=[face,eyeballs,hair,fein],weit=[
  piece(head,koepfe.fern(face.geometry),trocken(new T.MeshStandardMaterial({map:tex('kopf_'+name+'_farbe'),roughness:.7})),0,0,0),
  piece(head,fernhaar,trocken(new T.MeshStandardMaterial({color:C().setRGB(...stil.farbe),roughness:.9})),0,.030,-.022,.097,.108,.100)];
 for(const m of weit){m.visible=m.castShadow=false;m.userData.animated=true}
 face.userData.stufe=(fern,schatten)=>{
  for(const m of nah)m.visible=!fern;for(const m of weit)m.visible=fern;
  head.traverse(m=>{if(m.isMesh&&!weit.includes(m)&&!nah.includes(m))m.castShadow=schatten});
  face.castShadow=schatten;hair.castShadow=schatten&&!small
 };
 return face
}
export {IRIS,MIM,augenstoff,besetzeKopf,hautstoff,koepfe};
