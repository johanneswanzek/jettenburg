'use strict';
// Kleidung um 1520 aus Einzelteilen: stellt je Person eine Tracht zusammen, dazu Stoffe und Farben. Wichtige Namen: trachtFuer, trachtnetz, trachtstoff.
// Die Teile kommen aus der Werkstatt (werkstatt/gewand): in Blender als Stoff gefallen, auf einem gemeinsamen Skelett je Mann und Frau.
// data/gewand.js enthält die groben Netze für die Ferne. Die feinen folgen nach dem Startknopf aus assets/modelle/gewand_*.bin.
import {T,clamp,cos,file,sin,small} from './welt.js';
import {decode,holeDaten} from './details.js';
import {hide,wool} from './leben.js';
import {hautlichtTeil} from './figurstoff.js';
import {bahnGewichte} from './rockfall.js';
import {SAUM_GRENZE} from './saum.js';
import {trocken} from './luft.js';
// Reihenfolge der Farbfächer im Shader. `art`: 0 Wolle, 1 Leinen, 2 Leder, 3 Haut, 4 Metall.
const FAECHER={hemd:1,aermel:0,mieder:0,rock:0,schuerze:1,guertel:2,beine:0,schuhe:2,wams:0,knoepfe:4,kittel:0,schaube:0,gugel:0,brusttuch:1,haende:3,kopftuch:1,talar:0};
const FACH=Object.keys(FAECHER);
// Farben, die Pflanzen und Schafe hergeben: Krapp, Waid, Wau, Walnuss, Erle und ungefärbte Wolle.
const KRAPP=0x7a3226,WAID=0x3d5268,WAU=0x9a8248,GRUEN=0x4b5038,NUSS=0x5e4430,ERLE=0x3b342e,GRAU=0x837b6e,SCHAF=0xa39678,LEINEN=0xb5a98f,WEISS=0xc9bfa9,ROST=0x8f4f2c,LEDER=0x4b3020,RIEMEN=0x2f221a;
const FRAU=['mieder','rock','schuerze','beine','schuhe','brusttuch'];
// Die sechs Sprechenden: Agnes, Jakob, Konrad, Elsbeth, Veit, Lene.
const TRACHTEN=[
 {teile:['hemd',...FRAU,'kopftuch'],farben:{kopftuch:WEISS,hemd:WEISS,mieder:KRAPP,rock:NUSS,schuerze:LEINEN,brusttuch:WEISS,beine:SCHAF}},
 {teile:['kittel','guertel','beine','schuhe','gugel'],farben:{kittel:GRUEN,beine:GRAU,gugel:ROST}},
 {teile:['wams','knoepfe','schaube','beine','schuhe'],farben:{wams:ERLE,schaube:0x51302a,beine:ERLE}},
 {teile:['aermel',...FRAU,'kopftuch'],farben:{kopftuch:SCHAF,aermel:GRUEN,mieder:GRUEN,rock:ERLE,schuerze:LEINEN,brusttuch:LEINEN,beine:GRAU}},
 {teile:['wams','knoepfe','guertel','beine','schuhe','gugel'],farben:{wams:WAU,beine:0x474d54,gugel:NUSS}},
 {teile:['aermel',...FRAU],farben:{aermel:WAID,mieder:WAID,rock:0x33465b,schuerze:WEISS,brusttuch:WEISS,beine:SCHAF}}
];
// Passanten und Kinder ziehen nach ihrer Nummer an: gleiche Schnitte, eigene Farben.
function trachtFuer(o,id,man,extra){
 if(!extra)return TRACHTEN[id];
 // Personen der Questreihen: `talar` kleidet einen Geistlichen mit Strick, `stoff` färbt das Obergewand.
 if(o.talar)return {teile:['talar','guertel','schuhe','haende'],farben:{talar:o.stoff,guertel:0x9a8258,haende:0xffffff}};
 if(o.stoff!==undefined){const {stoff,...rest}=o,t=trachtFuer(rest,id,man,extra);for(const teil of ['mieder','aermel','rock','wams','kittel'])t.farben[teil]=stoff;return t}
 const waehle=(liste,k)=>liste[k%liste.length],a=id>>1;
 // Hosen bleiben gedeckt, bunte Beine trugen die Landsknechte.
 const hose=[GRAU,NUSS,ERLE,SCHAF,0x4a4f55],grob=[NUSS,GRAU,GRUEN,ROST,SCHAF,WAID,KRAPP,ERLE],hell=[LEINEN,WEISS,SCHAF];
 const haende=0xffffff,rock=waehle(grob,a*5+2);
 // Heller Rock unter heller Schürze wäre ein einziger Fetzen, deshalb bleibt der Rock immer dunkler.
 if(!man)return {teile:[a%3?'hemd':'aermel',...FRAU.map(t=>t==='schuerze'&&!o.child&&a%4===3?'guertel':t),...o.tuch?['kopftuch']:[],'haende'],
  farben:{kopftuch:waehle(hell,a+2),hemd:waehle(hell,a),aermel:waehle(grob,a*3+1),mieder:waehle(grob,a*3+1),rock:rock===SCHAF?ERLE:rock,schuerze:waehle(hell,a+1),brusttuch:waehle(hell,a),beine:SCHAF,haende}};
 if(o.child)return {teile:['kittel','guertel','beine','schuhe','haende'],farben:{kittel:waehle(grob,a+4),beine:waehle(hose,a),haende}};
 if(id===13||id===29)return {teile:['wams','knoepfe','schaube','beine','schuhe','haende'],farben:{wams:ERLE,schaube:id===13?KRAPP:0x2f3b4c,beine:ERLE,haende}};
 const wams=a%3===1,gugel=a%4!==2;
 return {teile:[wams?'wams':'kittel',...wams?['knoepfe']:[],'guertel','beine','schuhe',...gugel?['gugel']:[],'haende'],
  farben:{wams:waehle(grob,a*3),kittel:waehle(grob,a*3+2),beine:waehle(hose,a*2+1),gugel:waehle(grob,a*7+1),haende}}
}
const KOPF=17,HAUPT=24,OBERARM=[13,21],KRAGEN=.165;
// Ein Teil besteht aus Punkten, Normalen, Knochen, Gewichten, Verdeckung und Dreiecken.
const NETZARTEN=[Int16Array,Int8Array,Uint8Array,Uint8Array,Uint8Array,Uint16Array],FEIN=0,FERN=1,WEIT=2;
const teilnetze=new Map(),trachtnetze=new Map();
function teilnetz(art,teil,stufe){
 const wort=art+teil+stufe;
 if(!teilnetze.has(wort)){
  const [p,n,j,w,ao,f]=GEWAND[art].teile[teil].map((s,k)=>decode(s,NETZARTEN[k]));
  teilnetze.set(wort,{p,n,j,w,ao,f})
 }
 return teilnetze.get(wort)
}
// Holt die feinen Netze, am Handy eine leichtere Fassung. Aufbau der Datei: je Teil sechs Längen in Byte, dann alle Netze, jede Liste auf vier Byte aufgefüllt.
async function holeFeineNetze(art){
 const roh=await holeDaten(file('gewand_'+art+(small?'_handy':'_nah')+'.bin')),teile=Object.keys(GEWAND[art].teile),laengen=new Uint32Array(roh,0,teile.length*6);
 let ab=laengen.byteLength;
 teile.forEach((teil,t)=>{
  const [p,n,j,w,ao,f]=NETZARTEN.map((Art,k)=>{const laenge=laengen[t*6+k],liste=new Art(roh,ab,laenge/Art.BYTES_PER_ELEMENT);ab+=laenge+3&~3;return liste});
  teilnetze.set(art+teil+FEIN,{p,n,j,w,ao,f})
 })
}
// Unter der Schaube liegen Hose und Wams enger an, sonst stechen sie beim Stehen und Gehen durch die Wolle.
function unterSchaube(pos,von,bis,teil,{names,pos:gelenke,taille}){
 const glatt=T.MathUtils.smoothstep,[ex,ey,ez]=gelenke[names.indexOf('LeftForeArm')],[hx,hy,hz]=gelenke[names.indexOf('LeftHand')],arm=[hx-ex,hy-ey,hz-ez],lang=arm[0]**2+arm[1]**2+arm[2]**2;
 for(let q=von*3;q<bis*3;q+=3){
  const x=pos[q],y=pos[q+1],z=pos[q+2],seite=Math.sign(x)||1,t=((Math.abs(x)-ex)*arm[0]+(y-ey)*arm[1]+(z-ez)*arm[2])/lang;
  if(teil==='wams'&&t>-.2&&Math.abs(x)>.25){
   // Der Ärmel des Wamses steckt am Ellenbogen in dem der Schaube und wird erst zum Bündchen hin weit.
   const eng=.62+.38*glatt(t,.35,.8),a=[ex+arm[0]*t,ey+arm[1]*t,ez+arm[2]*t];
   pos[q]=seite*(a[0]+(Math.abs(x)-a[0])*eng);pos[q+1]=a[1]+(y-a[1])*eng;pos[q+2]=a[2]+(z-a[2])*eng
  }else if(y<taille){
   const stark=.58*glatt(y,.26,.44)*(1-glatt(y,taille-.06,taille)),innen=.07;
   pos[q]=seite*(Math.min(Math.abs(x),innen)+Math.max(0,Math.abs(x)-innen)*(1-stark));
   pos[q+2]=.02+(z-.02)*(1-stark)
  }
 }
}
// Der offene Ärmel der Schaube endet am Ellenbogen. Was weiter reicht, steht am gebeugten Arm als Spitze nach hinten.
function kuerzeAermel(pos,von,knochen,{names,pos:gelenke}){
 const [ex,ey,ez]=gelenke[names.indexOf('LeftForeArm')],[ox,oy,oz]=gelenke[names.indexOf('LeftArm')],l=Math.hypot(ex-ox,ey-oy,ez-oz),a=[(ex-ox)/l,(ey-oy)/l,(ez-oz)/l];
 for(let i=0;i<knochen.length/4;i++){
  if(!/Arm|Hand/.test(names[knochen[i*4]]))continue;
  const q=(von+i)*3,seite=Math.sign(pos[q])||1,x=Math.abs(pos[q]);
  const ueber=(x-ex)*a[0]+(pos[q+1]-ey)*a[1]+(pos[q+2]-ez)*a[2]-.012;if(ueber<=0)continue;
  const weg=ueber-ueber/(1+ueber*9);pos[q]-=seite*a[0]*weg;pos[q+1]-=a[1]*weg;pos[q+2]-=a[2]*weg
 }
}
// Statisten haben ein Netz ohne Fingergelenke. Damit die Hände nicht gespreizt stehen, liegen die Finger schon im Netz leicht gekrümmt und beieinander.
const FINGERGELENKE=[[.086,.24],[.116,.42],[.142,.34]];
// Mit `faust` schließt sich die linke Hand um einen Henkel.
function lockereHaende(pos,nor,von,bis,{names,pos:gelenke},faust){
 const hand=gelenke[names.indexOf('LeftHand')],arm=gelenke[names.indexOf('LeftForeArm')];
 const lang=new T.Vector3(hand[0]-arm[0],hand[1]-arm[1],hand[2]-arm[2]).normalize(),innen=new T.Vector3(lang.y,-lang.x,0).normalize(),quer=lang.clone().cross(innen),v=new T.Vector3(),n=new T.Vector3();
 for(let q=von*3;q<bis*3;q+=3){
  const seite=Math.sign(pos[q])||1,griff=faust&&seite>0?3.1:1;
  v.set(Math.abs(pos[q])-hand[0],pos[q+1]-hand[1],pos[q+2]-hand[2]);n.set(nor[q]*seite,nor[q+1],nor[q+2]);
  let s=v.dot(lang),i=v.dot(innen),c=v.dot(quer),ns=n.dot(lang),ni=n.dot(innen);const nc=n.dot(quer);
  if(c<-.045&&s<.105||s<.07)continue;
  c=-.012+(c+.012)*(1-.3*T.MathUtils.smoothstep(s,.085,.17));
  let ds=0,di=0,winkel=0;
  // Jedes Gelenk dreht, was dahinter liegt. Zum kleinen Finger hin krümmt sich die Hand stärker.
  let rest=s,ab=0;
  for(const [ort,beuge] of FINGERGELENKE){
   if(s<=ort)break;
   ds+=(ort-ab)*cos(winkel);di+=(ort-ab)*sin(winkel);rest=s-ort;ab=ort;winkel+=griff*beuge*(1+clamp(c/.04,-1,1)*.3)*clamp((s-ort)/.012,0,1)
  }
  const mitte=.014*T.MathUtils.smoothstep(s,.06,.12)+.02*T.MathUtils.smoothstep(s,.1,.17),h=i-mitte;
  s=ds+rest*cos(winkel)-h*sin(winkel);i=mitte*.4+di+rest*sin(winkel)+h*cos(winkel);
  [ns,ni]=[ns*cos(winkel)-ni*sin(winkel),ns*sin(winkel)+ni*cos(winkel)];
  v.set(...hand).addScaledVector(lang,s).addScaledVector(innen,i).addScaledVector(quer,c);n.set(0,0,0).addScaledVector(lang,ns).addScaledVector(innen,ni).addScaledVector(quer,nc);
  pos[q]=v.x*seite;pos[q+1]=v.y;pos[q+2]=v.z;nor[q]=n.x*seite;nor[q+1]=n.y;nor[q+2]=n.z
 }
}
// Was als Glocke um beide Beine hängt, folgt nicht den Beinen, sondern den Bahnen aus rockfall.js: je Bahn ein Gelenk für oben und eines ab dem Knie, sie folgen auf HAUPT.
const HAENGT=['rock','schuerze','talar'],BEIN=[0,1,2,5,6];
function anBahnen(gelenk,last,pos,von,bis,taille){
 for(let i=von;i<bis;i++){
  if([0,1,2,3].some(k=>last[i*4+k]&&!BEIN.includes(gelenk[i*4+k])))continue;
  const {a,b,teil,frei,unten}=bahnGewichte(pos[i*3],pos[i*3+1],pos[i*3+2]-.02,taille);
  // Hüfte und Unterteil kommen nie am selben Punkt vor, deshalb genügen vier Gewichte.
  const an=[[0,1-frei],[HAUPT+1+a*2,frei*(1-unten)*(1-teil)],[HAUPT+1+b*2,frei*(1-unten)*teil],[HAUPT+2+a*2,unten*(1-teil)],[HAUPT+2+b*2,unten*teil]].sort((p,q)=>q[1]-p[1]);
  let rest=255;for(let k=3;k>0;k--){gelenk[i*4+k]=an[k][0];rest-=last[i*4+k]=Math.round(an[k][1]*255)}
  gelenk[i*4]=an[0][0];last[i*4]=rest
 }
}
// Grobe Fassung für die Ferne: Ecken, die im selben Würfel liegen, in dieselbe Richtung zeigen und zum selben Teil gehören, fallen auf ihre Mitte zusammen.
const RASTER=.045;
function vergroebert(nah,raster=RASTER){
 const {position:p,normal:n,stoff}=nah.attributes,gruppen=new Map(),zu=new Uint16Array(p.count);
 for(let i=0;i<p.count;i++){
  const wort=[stoff?.getX(i),...[p.getX(i),p.getY(i),p.getZ(i)].map(q=>Math.round(q/raster)),n.getX(i)>0,n.getZ(i)>0].join();
  if(!gruppen.has(wort))gruppen.set(wort,[]);gruppen.get(wort).push(i)
 }
 const alle=[...gruppen.values()],g=new T.BufferGeometry(),idx=[];
 alle.forEach((liste,k)=>{for(const i of liste)zu[i]=k});
 for(const [name,a] of Object.entries(nah.attributes)){
  const Art=a.array.constructor,aus=new Art(alle.length*a.itemSize);
  // Gelenke und die Nummer des Teils lassen sich nicht mitteln, dafür steht die erste Ecke.
  const fest=k=>name.startsWith('skin')||name==='stoff'&&!k;
  alle.forEach((liste,i)=>{for(let k=0;k<a.itemSize;k++)aus[i*a.itemSize+k]=fest(k)?a.array[liste[0]*a.itemSize+k]:liste.reduce((s,q)=>s+a.array[q*a.itemSize+k],0)/liste.length});
  g.setAttribute(name,new T.BufferAttribute(aus,a.itemSize,a.normalized))
 }
 const alt=nah.index?.array??Array.from({length:p.count},(_,i)=>i),schon=new Set();
 for(let q=0;q<alt.length;q+=3){
  const [a,b,c]=[zu[alt[q]],zu[alt[q+1]],zu[alt[q+2]]],erste=Math.min(a,b,c);
  // Deckungsgleiche nur einmal, gleich an welcher Ecke sie beginnen.
  const wort=(erste===a?[a,b,c]:erste===b?[b,c,a]:[c,a,b]).join();
  if(a!==b&&b!==c&&c!==a&&!schon.has(wort)){schon.add(wort);idx.push(a,b,c)}
 }
 g.setIndex(idx);return g
}
// Ein Netz für alle genannten Teile. Gleiche Trachten teilen es sich, die Farben stehen im Material.
function trachtnetz(art,teile,stufe,faust=false){
 const wort=art+teile+stufe+faust;
 if(trachtnetze.has(wort))return trachtnetze.get(wort);
 if(stufe===WEIT){const g=vergroebert(trachtnetz(art,teile,FERN,faust));trachtnetze.set(wort,g);return g}
 const netze=teile.map(t=>teilnetz(art,t,stufe)),zahl=netze.reduce((s,k)=>s+k.ao.length,0),g=new T.BufferGeometry();
 const pos=new Float32Array(zahl*3),nor=new Int8Array(zahl*3),gelenk=new Uint8Array(zahl*4),last=new Uint8Array(zahl*4),stoff=new Uint8Array(zahl*2),idx=[];
 let von=0;
 netze.forEach((k,i)=>{
  const fach=FACH.indexOf(teile[i]),n=k.ao.length;
  for(let q=0;q<n*3;q++)pos[von*3+q]=k.p[q]/12000;
  // Unter der Schürze liegt der Rock enger an, sonst stechen seine Falten durch das Leinen.
  if(teile[i]==='rock'&&teile.includes('schuerze'))for(let q=von*3;q<(von+n)*3;q+=3)if(pos[q+2]>.05)pos[q+2]-=.02*(1-T.MathUtils.smoothstep(Math.abs(pos[q]),.12,.2));
  if(teile.includes('schaube')&&(teile[i]==='beine'||teile[i]==='wams'))unterSchaube(pos,von,von+n,teile[i],GEWAND[art]);
  if(teile[i]==='schaube')kuerzeAermel(pos,von,k.j,GEWAND[art]);
  nor.set(k.n,von*3);if(teile[i]==='haende')lockereHaende(pos,nor,von,von+n,GEWAND[art],faust);gelenk.set(teile[i]==='kopftuch'?k.j.map(j=>j===KOPF?HAUPT:j):k.j,von*4);last.set(k.w,von*4);
  if(HAENGT.includes(teile[i]))anBahnen(gelenk,last,pos,von,von+n,GEWAND[art].taille);
  // Durch Leinen scheint Licht, und auch in den Falten des Rocks ist es nie ganz schwarz. Sonst sehen tiefe Falten aus wie Risse.
  const licht=teile[i]==='schuerze'?120:teile[i]==='rock'?70:0;
  for(let q=0;q<n;q++){stoff[(von+q)*2]=fach;stoff[(von+q)*2+1]=licht+k.ao[q]*(1-licht/255)}
  // Unter Kittel, Schoß und Rock bleibt die Hose weg, sonst sticht sie im Gang durch. Unter der Schaube nur in der Ferne, von nahem sieht man sie durch den Spalt.
  const bis=teile[i]==='beine'?teile.includes('kittel')?.62:teile.includes('schaube')&&stufe===FERN?.36:teile.includes('wams')?.93:teile.includes('mieder')?.24:9:9;
  // Der weite Ärmel der Schaube liegt über dem Wams, dessen Oberarm sieht niemand.
  const oberarm=teile[i]==='wams'&&teile.includes('schaube')?OBERARM:[];
  for(let q=0;q<k.f.length;q+=3)if(k.p[k.f[q]*3+1]/12000<bis&&!oberarm.includes(k.j[k.f[q]*4]))idx.push(von+k.f[q],von+k.f[q+1],von+k.f[q+2]);
  von+=n
 });
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3,true));
 g.setAttribute('skinIndex',new T.BufferAttribute(gelenk,4));g.setAttribute('skinWeight',new T.BufferAttribute(last,4,true));
 g.setAttribute('stoff',new T.BufferAttribute(stoff,2));g.setIndex(idx);
 trachtnetze.set(wort,g);return g
}
// Zwei relative Formziele für den Nachlauf des Rocks: 0 bei negativer, 1 bei positiver `lage` (saum.js).
function saumziele(geo){
 if(geo.morphAttributes.position)return geo;
 const ruhe=geo.attributes.position,achse=.02,orte=[],richtungen=[],richtung=geo.attributes.normal;
 for(const seite of [-1,1]){
  const o=new Float32Array(ruhe.count*3),n=new Float32Array(ruhe.count*3);
  for(let i=0;i<ruhe.count;i++){
   const x=ruhe.getX(i),y=ruhe.getY(i),z=ruhe.getZ(i)-achse,r=Math.hypot(x,z),stark=1-T.MathUtils.smoothstep(y,.20,.82),w=seite*SAUM_GRENZE*stark;
   // Auf der nachziehenden Seite wirft der Stoff eine einzelne Falte.
   const falte=stark*Math.max(0,seite*x/r)**24,weit=1+.011*falte/r,c=cos(w),s=sin(w),nx=richtung.getX(i),nz=richtung.getZ(i);
   o.set([weit*(x*c+z*s)-x,.006*falte,weit*(z*c-x*s)-z],i*3);n.set([nx*c+nz*s-nx,0,nz*c-nx*s-nz],i*3)
  }
  orte.push(new T.BufferAttribute(o,3));richtungen.push(new T.BufferAttribute(n,3))
 }
 geo.morphAttributes={position:orte,normal:richtungen};geo.morphTargetsRelative=true;return geo
}
// Ein Material je Person. Das Gewebe liegt über der Ruhelage, dadurch wandert es beim Gehen nicht und braucht keine UV-Karte.
function trachtstoff(art,teile,farben,haut){
 const m=trocken(new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide}));
 const topf=FACH.map(t=>{const c=new T.Color(t==='haende'?haut:farben[t]??(t==='guertel'?RIEMEN:t==='schuhe'?LEDER:t==='hemd'?LEINEN:t==='knoepfe'?0x9b7f4c:GRAU));return new T.Vector4(c.r,c.g,c.b,FAECHER[t])});
 m.customProgramCacheKey=()=>'tracht';
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{topf:{value:topf},
   // Über dem Halsloch von Kittel, Wams und Talar schaut der Kragen des Hemdes heraus, unter der Gugel ihr eigenes Futter.
   hals:{value:GEWAND[art].auge[1]-KRAGEN},kragen:{value:topf[FACH.indexOf(teile.includes('gugel')?'gugel':'hemd')]},wollkarte:{value:wool},lederkarte:{value:hide}});
  // Die Verdeckung ist mit hängenden Armen gerechnet. Hebt sich ein Arm, kommt Licht unter die Achsel.
  const {names,pos}=GEWAND[art],wo=name=>names.indexOf(name),punkt=name=>'vec4('+pos[wo(name)].map(z=>z.toFixed(4))+',1.)';
  const achsel=`
  float offen=0.;
  if(position.y>${GEWAND[art].taille.toFixed(3)}){
   bool links=position.x>0.;vec4 ellbogen=bindMatrix*(links?${punkt('LeftForeArm')}:${punkt('RightForeArm')});vec3 gelenk=(links?${punkt('LeftArm')}:${punkt('RightArm')}).xyz;
   float hebung=length(((getBoneMatrix(links?${wo('LeftArm')}.:${wo('RightArm')}.)-getBoneMatrix(${wo('Spine')}.))*ellbogen).xyz);
   offen=smoothstep(.1,.36,hebung)*(1.-smoothstep(.16,.34,distance(position,gelenk)));
  }`;
  s.vertexShader='attribute vec2 stoff;varying vec3 ruhe,wuchs;varying float dunkel;flat varying vec4 farbfach;flat varying float obergewand;uniform vec4 topf['+FACH.length+'];\n'+s.vertexShader.replace('#include <begin_vertex>',achsel+'\n#include <begin_vertex>\nruhe=position;wuchs=normal;dunkel=mix(stoff.y/255.,1.,offen);int nr=int(stoff.x+.5);farbfach=topf[nr];obergewand=float('+['wams','kittel','talar'].map(t=>'nr=='+FACH.indexOf(t)).join('||')+');');
  s.fragmentShader=`varying vec3 ruhe,wuchs;varying float dunkel;flat varying vec4 farbfach;flat varying float obergewand;uniform vec4 kragen;uniform float hals;uniform sampler2D wollkarte,lederkarte;
  float stoffrauheit,stoffhoehe;
  float stoffwurf(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5);}
  float wolke(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(stoffwurf(i),stoffwurf(i+vec2(1.,0.)),f.x),mix(stoffwurf(i+vec2(0.,1.)),stoffwurf(i+1.),f.x),f.y);}
  // Fäden über und unter Fäden, mit ungleich dickem Garn.
  float leinwand(vec2 q){
   vec2 f=fract(q)-.5,z=floor(q);float quer=mod(z.x+z.y,2.);
   float garn=.8+.2*stoffwurf(vec2(quer>.5?z.x:z.y,quer));
   return garn*mix(1.-1.7*f.y*f.y-.5*f.x*f.x,1.-1.7*f.x*f.x-.5*f.y*f.y,quer);
  }
  `+s.fragmentShader.replace('#include <map_fragment>',`
  vec4 fach=farbfach;if(obergewand>.5&&ruhe.y>hals&&abs(ruhe.x)<.092)fach=kragen;
  float art=fach.w,quer=smoothstep(.35,.65,wuchs.x*wuchs.x/(dot(wuchs.xz,wuchs.xz)+.001));
  vec2 bahn=mix(ruhe.xy,ruhe.zy,step(.5,quer));
  float nah=1.-smoothstep(.25,.9,length(fwidth(bahn))*760.);
  float alt=wolke(bahn*9.)*.6+wolke(bahn*31.)*.4;
  vec3 ton=fach.rgb;float korn=1.;
  if(art<.5){
   vec3 w=texture2D(wollkarte,bahn*5.2).rgb,mittel=textureLod(wollkarte,vec2(.5),9.).rgb;
   korn=clamp(dot(w,vec3(1.))/dot(mittel,vec3(1.)),.45,1.7);
   // Pflanzenfarben ziehen ungleich auf, einzelne Fasern bleiben heller.
   ton*=mix(1.,korn,.5)*(.84+.32*alt);ton=mix(ton,vec3(dot(ton,vec3(.3,.6,.1))),.12+.2*(1.-alt));stoffrauheit=.96;
  }else if(art<1.5){
   korn=mix(.82,leinwand(bahn*760.),nah);
   ton*=(.74+.32*korn)*(.90+.16*alt);ton*=mix(vec3(1.),vec3(.93,.88,.78),smoothstep(.55,.9,alt)*.6);stoffrauheit=.93;
  }else if(art<2.5){
   vec3 w=texture2D(lederkarte,bahn*5.3).rgb,mittel=textureLod(lederkarte,vec2(.5),9.).rgb;
   korn=clamp(w.g/mittel.g,.4,1.8);ton*=.5+.5*korn;stoffrauheit=.62+.12*korn;
  }else if(art<3.5){ton*=.96+.08*alt;stoffrauheit=.6;}
  else stoffrauheit=.42;
  stoffhoehe=korn;
  // Falten sind innen dunkler und satter. Unten sammelt sich der Staub der Straße.
  float tief=mix(art>.5&&art<1.5?.8:.32,1.,smoothstep(.15,.97,dunkel));ton*=mix(vec3(tief*tief,tief*tief,tief*tief),vec3(tief),clamp(ton*2.,0.,1.));
  float staub=(1.-smoothstep(.02,.30,ruhe.y))*clamp(.25+.9*alt,0.,1.)*step(art,2.5);
  diffuseColor.rgb=mix(ton,vec3(.158,.130,.092),(art>1.5?.22:.5)*staub);
`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(stoffrauheit,1.,staub);')
  .replace('#include <normal_fragment_maps>',`
  {float h=stoffhoehe*(art<.5?.0006:art<1.5?.00022*nah:.0007)*step(art,2.5);
   vec3 qx=dFdx(-vViewPosition),qy=dFdy(-vViewPosition),r1=cross(qy,normal),r2=cross(normal,qx);float det=dot(qx,r1);
   normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));}`)
  .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
  // Feine Fasern fangen am Umriss Himmelslicht, in tiefen Falten kommt weniger davon an.
  reflectedLight.indirectSpecular*=dunkel*dunkel;
  // Auf der Innenseite liegt kaum Sonne, dort wäre der Schatten nur körnig.
  if(!gl_FrontFacing){reflectedLight.directDiffuse*=.22;reflectedLight.indirectDiffuse*=.62;}
  reflectedLight.indirectDiffuse*=mix(art>.5&&art<1.5?.72:.45,1.,dunkel)*(1.+.8*step(art,1.5)*pow(1.-saturate(dot(normal,geometryViewDir)),3.));`);
  hautlichtTeil(s,'(step(2.5,farbfach.w)*step(farbfach.w,3.5))')
 };
 return m
}
export {FACH,FERN,FEIN,WEIT,HAENGT,holeFeineNetze,saumziele,teilnetz,trachtFuer,trachtnetz,trachtstoff,vergroebert};
