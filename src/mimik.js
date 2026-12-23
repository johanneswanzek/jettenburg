'use strict';
// Köpfe, Augen und Mimik der Figuren, für Agnes eine eigene Haube. Wichtige Namen: koepfe, MIM, besetzeKopf.
// Alle Köpfe teilen Netz, Hautschnitt und Mimik (werkstatt/figuren). Das Netz endet mit Gebiss und Zunge, sie bewegen sich mit.
import {FRISUREN,frisur,gesichtshaar,haarstoff,haarzufall,stirnband} from './haare.js';
import {hautlicht,kopftuch} from './figurstoff.js';
import {C,H,T,V,canvas,clamp,cos,hemi,pi,sin,small,sonneVersatz,tau,tex} from './welt.js';
import {decode} from './details.js';
import {augenReflex,himmelImAuge} from './augenlicht.js';
import {cloth,linen,piece,stitched} from './leben.js';
import {film} from './regie.js';
import {player,t} from './spiel.js';
const MIM=Object.fromEntries(Object.keys(MH.mimik).map((name,k)=>[name,k]));
// Kopf der sechs Bewohner nach ihrer Nummer, danach die Gäste der Aufträge. Kinder stehen am Ende.
const KOPFFOLGE=['agnes','jakob','konrad','elsbeth','veit','lene','apollonia','veltin','jodok','utz','caspar','maedchen','bub'];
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
  const ort=a.ort.map((w,i)=>misch(w,b.ort[i])),mass=misch(a.mass,b.mass);
  const f={name,ort,mass,normale:normalen(ort),grund,haut,lidrand:MH.lidrand,auge:a.auge.map((w,i)=>misch(w,b.auge[i])),
   mimik:Object.keys(MH.mimik).map((name,k)=>({name,weg:mass===1?wege[k]:wege[k].map(w=>w*mass)}))};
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
function hautstoff(name){
 const karte=(art,daten)=>{const t=tex('kopf_'+name+'_'+art,daten);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t};
 const orm=karte('orm',true);
 const m=new T.MeshStandardMaterial({map:karte('farbe'),normalMap:karte('normal',true),roughnessMap:orm,aoMap:orm,roughness:1});
 m.customProgramCacheKey=()=>'kopfhaut';
 m.onBeforeCompile=hautkorn;return m
}
function hautkorn(s){
 hautlicht(s);s.uniforms.poren={value:poren};
 s.fragmentShader='uniform sampler2D poren;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;',`mapN.xy*=normalScale;
  vec3 pore=texture2D(poren,vNormalMapUv*26.).xyz;mapN.xy+=(pore.xy*2.-1.)*.30;`)).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=clamp(roughnessFactor+.35*(1.-texture2D(poren,vMapUv*26.).z),.3,1.);`).replace('#include <aomap_fragment>',`#include <aomap_fragment>
  // Im Schatten leuchtet das Blut durch, sonst wirkt Haut unter blauem Himmel grau.
  reflectedLight.indirectDiffuse*=vec3(1.2,.97,.86);`)
}
// Augapfel: Iris mit Strahlen, dunklem Rand und Tiefe, feuchtes Weiß mit Adern, Schatten des Oberlids. `farbe` ist die Iris.
const IRIS={agnes:0x7d8a5e,jakob:0x54707f,konrad:0x7a5133,elsbeth:0x6f4a30,veit:0x7d8c5b,lene:0x56798a,apollonia:0x6d5a3a,veltin:0x5a6b62,jodok:0x6b7f8c,utz:0x7fa0ad,caspar:0x4e3220,maedchen:0x6a8799,bub:0x6e5230};
function augenstoff(uniforms){
 const m=new T.MeshStandardMaterial({roughness:.3});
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
   hue=mix(hue,vec3(dot(hue,vec3(.3,.6,.1))),.35)*.62;hue*=1.-.78*smoothstep(4.6,5.9,r);
   hue=mix(vec3(.004),hue,smoothstep(2.1-aa,2.1+aa,r));
   float aussen=q.x*augseite,winkelrot=max(smoothstep(6.,10.5,-aussen),.6*smoothstep(7.5,11.,aussen));
   float ader=smoothstep(.80,.97,1.-abs(glatt(vec2(q.x*.55,q.y*2.1)+7.)-.5)*2.)*smoothstep(5.8,9.,r);
   vec3 weiss=mix(vec3(.60,.545,.50),vec3(.50,.27,.225),.75*winkelrot)*mix(vec3(1.),vec3(1.,.72,.68),.5*ader);
   diffuseColor.rgb=mix(hue,weiss,smoothstep(5.75-aa,5.95+aa,r));
   // Oberlid und Wimpern werfen Schatten, zu den Winkeln hin liegt das Auge tiefer.
   diffuseColor.rgb*=(1.-.78*smoothstep(-1.2,4.4,q.y+.012*q.x*q.x))*(1.-.45*smoothstep(7.,11.5,abs(q.x)))*(1.-.22*smoothstep(-3.6,-6.,q.y));
   roughnessFactor_=mix(.12,.34,smoothstep(5.2,6.4,r));
   float saum=length((q-reflex.xy)/vec2(1.05,.62)),weich=max(fwidth(saum),.25);
   totalEmissiveRadiance+=himmelFarbe*.55*reflex.z*(1.-smoothstep(1.-weich,1.+weich,saum))*(1.-smoothstep(3.1,4.6,q.y))*smoothstep(2.,4.,11.6/max(fwidth(q.x),.001));
   `).replace('vec3 totalEmissiveRadiance = emissive;','vec3 totalEmissiveRadiance = emissive;float roughnessFactor_;').replace('#include <roughnessmap_fragment>','float roughnessFactor=roughnessFactor_;')
 };
 return m
}
function smoothHat(r){let x=clamp((r-.21)/.52,0,1);return x*x*(3-2*x)}
// Agnes trägt ein eigenes Kopftuch: vorn einmal umgeschlagen, an der Schläfe in eine Falte gelegt, das Volumen zur linken Seite.
// Maße in Millimetern im Raum des Kopfes, `width` steckt schon darin. Winkel a läuft von der Stirn (0) Richtung +x.
function baeckerhaube(head){
 const per=small?2:3,rows=2+9*per,step=T.MathUtils.smoothstep;
 // Monotone Kubik durch Stützwerte im Abstand 1. `flat` legt den Stoff am Scheitel waagrecht auf.
 function curve(v,flat){
  const d=v.slice(1).map((y,k)=>y-v[k]),n=d.length;
  const m=v.map((y,k)=>!k?d[0]:k===n?(flat?0:d[n-1]):d[k-1]*d[k]>0?2*d[k-1]*d[k]/(d[k-1]+d[k]):0);
  return p=>{
   const k=Math.min(n-1,Math.floor(p)),u=p-k;
   return v[k]+u*(m[k]+u*(3*d[k]-2*m[k]-m[k+1]+u*(m[k]+m[k+1]-2*d[k])))
  }
 }
 const frontY=curve([56,62,74,84,91,99,118,145,162,170],true),frontR=curve([126,133,133,127,124,126,114,87,52,0]);
 const sideY=curve([-41,-30,-12,14,24,34,78,119,152,170],true),sideR=curve([119,122,124,123,124,127,121,102,67,0]);
 const napeR=curve([119,120,121,123,123,123,115,89,47,0]),shift=curve([0,0,0,0,0,0,5,15,10,0]);
 // Spalten je Viertel von hinten links bis hinten rechts, auf der Faltenseite dichter. [Winkel ohne Falte, mit Falte, Abstand, Helligkeit]
 // Die Quetschfalte bekommt acht eigene: vor, unter sich zurück und wieder vor. Je Zeile Weg, Abstand und Helligkeit.
 const cols=[],pleat=-pi/4,lap=[[4,3.8,1],[9,4,1],[10.5,3.2,.9],[9.5,2.2,.35],[4,1.8,.3],[-1.5,1.3,.3],[-2.4,.5,.3],[0,0,.3]];
 (small?[9,14,9,8]:[18,34,20,16]).forEach((n,q)=>{
  for(let k=0;k<n;k++){
   const a=(q-2+k/n)*pi/2,b=a-pleat;
   cols.push([a,a,b>0?0:3.6*Math.exp(b*8),b>0?1-.8*Math.exp(-((b/.17)**2)):1]);
   if(b===0)lap.forEach(([way,lift,tone],m)=>cols.push([a+(m+1)/9*pi/2/n,a+way*.008,lift,tone]))
  }
 });
 cols.push([pi,pi,0,1]);
 const pos=[],shades=[],uv=[],hem=[],around=[],idx=[],line=cols.length;
 for(let j=0;j<=rows;j++){
  const p=Math.max(0,j-2)/per,hold=1-step(p,4,7),apart=1-step(p,5.5,7),loose=1-step(p,3,6);
  for(const [flat,laid,lift,tone] of cols){
   const a=flat+(laid-flat)*hold,c=cos(a),front=smoothHat(c);
   // Fünf flache Mulden vom Umschlag zum Scheitel.
   let dent=0;
   const t=clamp((p-4)/4,0,1);
   [4,6.6,8,5.3,2.6].forEach((deep,k)=>{
    const from=-1.25+.1*k,way=(a-from-(-1.5+.675*k-from)*t)*sideR(p);
    dent+=deep*sin(pi*t)*Math.exp(-((way/9.6)**2))
   });
   // Von Hand gelegt: Der Rand liegt nicht überall gleich hoch und vorn nicht überall gleich dicht an. Seitlich und hinten
   // bleibt er außen am Nackentuch.
   const r=lift*apart-dent+front*loose*2.4*sin(4*a-.6)-(j<2?laid===flat?1+2*front:1:0);
   const y=sideY(p)+(frontY(p)-sideY(p))*front+loose*(1.5+4*cos(3*a-.5)+2.5*cos(5*a-.4))+3*sin(4*a+.5)*Math.exp(-(((p-4)/1.3)**2))-.7*lift*apart+(j?0:8);
   pos.push(((sideR(p)+r)*sin(a)+shift(p)*Math.max(0,sin(a)))*.001,y*.001,(((c<0?napeR:frontR)(p)+r)*c-15)*.001);
   const s=(1+(tone-1)*hold)*(1-.06*dent)*(1-.3*Math.exp(-(((p-4)*1.7)**2)))*(j<2?.55:1);
   shades.push(s,s*(.94+.06*s),s*(.86+.14*s))
  }
 }
 // Stoffwege in Metern: `saum` ab der Unterkante nach oben, `laenge` um den Kopf, dort mit ganzer Zahl von Strichen.
 const last=line-1,way=(a,b)=>V().fromArray(pos,a*3).distanceTo(V().fromArray(pos,b*3)),length=[0];
 for(let k=1;k<line;k++)length.push(length[k-1]+way((2+per)*line+k,(2+per)*line+k-1));
 const whole=Math.round(length[last]/.014)*.014;
 for(let j=0;j<=rows;j++)for(let k=0;k<line;k++){
  const at=j*line+k;
  hem.push(j<2?[-.011,-.003][j]:j===2?0:hem[at-line]+way(at,at-line));
  around.push(length[k]/length[last]*whole);
  // Rundum genau drei Wiederholungen, sonst springt das Gewebe an der hinteren Naht.
  uv.push(length[k]/length[last]*3,hem[at]*4);
  if(j&&k)idx.push(at-line-1,at-line,at,at-line-1,at,at-1)
 }
 const geo=new T.BufferGeometry();
 for(const [key,data,size] of [['position',pos,3],['uv',uv,2],['color',shades,3],['saum',hem,1],['laenge',around,1]])geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
 geo.setIndex(idx);geo.computeVertexNormals();
 const normal=geo.attributes.normal;
 for(let j=0;j<=rows;j++){
  const a=j*line,b=a+last,m=V().fromBufferAttribute(normal,a).add(V().fromBufferAttribute(normal,b)).normalize();
  if(j===rows)for(let k=0;k<line;k++)normal.setXYZ(a+k,0,1,0);
  else for(const k of [a,b])normal.setXYZ(k,m.x,m.y,m.z)
 }
 // Leinwandbindung mit ungleich dicken Fäden, dicke Fäden sind heller und glatter.
 let seed=262;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const warp=Array.from({length:256},random),weft=Array.from({length:256},random),rough=new Uint8ClampedArray(512*512*4);
 const paint=(g,fill)=>{const image=g.createImageData(512,512);fill(image.data);g.putImageData(image,0,0)};
 const map=canvas(512,512,g=>paint(g,data=>{
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const u=x>>1,v=y>>1,over=(u+v)%2,at=(y*512+x)*4;
   const thread=clamp(.5+.62*((over?warp[u]:weft[v])-.5)+(over?.09:-.09)+.12*(random()-.5)+.05*sin(x/512*tau*2+2*sin(y/512*tau)),0,1);
   data.set([188+50*thread,177+50*thread,151+50*thread,255],at);
   rough.fill(255*(.94-.2*thread),at,at+4);rough[at+3]=255
  }
 }));
 const roughnessMap=canvas(512,512,g=>paint(g,data=>data.set(rough)));
 map.colorSpace=T.SRGBColorSpace;
 for(const m of [map,roughnessMap]){m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=small?2:6}
 const mat=new T.MeshStandardMaterial({map,roughnessMap,normalMap:linen,normalScale:new T.Vector2(.41,.41),color:new T.Color(1,.95,.84),vertexColors:true,side:T.DoubleSide});
 // Webstreifen 9 bis 16 mm über dem Saum, darüber eine Linie mit 8 mm Strich und 6 mm Lücke. In der Karte käme er am Scheitel wieder.
 mat.customProgramCacheKey=()=>'baeckerhaube';
 mat.onBeforeCompile=s=>{
  s.uniforms.webfarbe={value:C(0x7a3b26)};
  s.vertexShader='attribute float saum,laenge;varying vec2 stoffweg;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n stoffweg=vec2(laenge,saum)*1000.;');
  s.fragmentShader='uniform vec3 webfarbe;varying vec2 stoffweg;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 weich=max(fwidth(stoffweg),.01)*.5;
  vec3 mitte=vec3(abs(stoffweg.y-12.5),abs(stoffweg.y-20.),abs(mod(stoffweg.x,14.)-7.)),halb=vec3(3.5,1.,4.),rand=weich.yyx;
  vec3 web=1.-smoothstep(halb-rand,halb+rand,mitte);
  float strich=web.y*web.z*(1.-smoothstep(1.,1.5,weich.y));
  // Der Fadenwechsel der Karte bleibt sichtbar, 1.7 gleicht ihre mittlere Helligkeit aus.
  diffuseColor.rgb=mix(diffuseColor.rgb,webfarbe*vColor.rgb*sampledDiffuseColor.g*1.7,max(web.x,strich));`)
 };
 piece(head,geo,mat,0,0,0).name='baeckerhaube'
}
// Setzt Gesicht, Augen und Haare auf den Kopfknoten. Das Gesicht trägt die Mimik in der Reihenfolge von MIM.
function besetzeKopf(head,i,eyes){
 const name=KOPFFOLGE[i],form=koepfe.form(name),stil=FRISUREN[name];
 const face=piece(head,koepfe.gesicht(form),hautstoff(name),0,0,0);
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
  gaze.value.set(weight*clamp(look.x/Math.max(.4,look.z)*11,-3.3,3.3)+.42*Math.tanh(6*sin(2.79*t+i)),
    weight*clamp(look.y/Math.max(.4,look.z)*10,-2.25,2.25)+.24*sin(2*t+i))
 };
 const hair=piece(head,frisur(form,stil),haarstoff(),0,0,0);hair.userData.animated=true;hair.castShadow=!small;
 const fein=piece(head,gesichtshaar(form,stil,form.mimik),haarstoff(),0,0,0);
 fein.userData.animated=true;fein.castShadow=false;fein.morphTargetInfluences=face.morphTargetInfluences;face.userData.haar=fein;
 if(i===5){
  piece(head,stirnband(form,.056,.071,.012),stitched(i),0,0,0)
 }
 if(i===0)baeckerhaube(head);
 else if(i===3){
  const tuch=cloth.clone();tuch.color=C(0xffe6c0).multiplyScalar(3.4);tuch.side=T.DoubleSide;tuch.normalMap=linen;tuch.normalScale.set(.4,.4);
  piece(head,kopftuch(),tuch,0,0,0,1.04,1,1.03)
 }
 return face
}
export {IRIS,MIM,augenstoff,besetzeKopf,hautstoff,koepfe,smoothHat};
