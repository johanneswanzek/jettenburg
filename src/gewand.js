'use strict';
// Kleidung um 1520 aus Einzelteilen: stellt je Person eine Tracht zusammen, dazu Stoffe und Farben. Wichtige Namen: trachtFuer, trachtnetz, trachtstoff.
// Die Teile kommen aus der Werkstatt (werkstatt/gewand): in Blender als Stoff gefallen, auf einem gemeinsamen Skelett je Mann und Frau.
// data/gewand.js enthält die groben Netze für die Ferne. Die feinen folgen nach dem Startknopf aus assets/modelle/gewand_*.bin.
import {T,cos,file,sin,small} from './welt.js';
import {decode,holeDaten} from './details.js';
import {hide,wool} from './leben.js';
import {hautlichtTeil} from './figurstoff.js';
import {bahnGewichte} from './rockfall.js';
import {SAUM_GRENZE} from './saum.js';
// Reihenfolge der Farbfächer im Shader. `art`: 0 Wolle, 1 Leinen, 2 Leder, 3 Haut, 4 Metall.
const FAECHER={hemd:1,aermel:0,mieder:0,rock:0,schuerze:1,guertel:2,beine:0,schuhe:2,wams:0,knoepfe:4,kittel:0,schaube:0,gugel:0,brusttuch:1,haende:3,kopftuch:1,talar:0,kragen:1,schnur:1,schnalle:4,beutel:2,knopf:4};
const FACH=Object.keys(FAECHER);
// Farben, die Pflanzen und Schafe hergeben: Krapp, Waid, Wau, Walnuss, Erle und ungefärbte Wolle.
const KRAPP=0x7a3226,WAID=0x3d5268,WAU=0x9a8248,GRUEN=0x4b5038,NUSS=0x5e4430,ERLE=0x3b342e,GRAU=0x837b6e,SCHAF=0xa39678,LEINEN=0xb5a98f,WEISS=0xc9bfa9,ROST=0x8f4f2c,LEDER=0x4b3020,RIEMEN=0x2f221a;
const FRAU=['mieder','schnur','kragen','rock','schuerze','beine','schuhe','brusttuch'],GURT=['guertel','schnalle'],TASCHE=['beutel','knopf'];
// Die sechs Sprechenden: Agnes, Jakob, Konrad, Elsbeth, Veit, Lene.
// `besatz`: Farbe der aufgenähten Borte. `spur`: was der Beruf auf dem Stoff hinterlässt, siehe SPUREN.
const TRACHTEN=[
 {teile:['hemd',...FRAU,'kopftuch'],farben:{kopftuch:WEISS,hemd:WEISS,mieder:KRAPP,rock:NUSS,schuerze:LEINEN,brusttuch:WEISS,beine:SCHAF,besatz:0x3a1c18,spur:1}},
 {teile:['kittel',...GURT,...TASCHE,'beine','schuhe','kragen','gugel'],farben:{kittel:GRUEN,beine:GRAU,gugel:0x6b4527,spur:2}},
 {teile:['wams','knoepfe','schaube','beine','schuhe','kragen'],farben:{wams:ERLE,schaube:0x51302a,beine:ERLE,besatz:0x2a1d15,spur:3}},
 {teile:['aermel',...FRAU,'kopftuch'],farben:{kopftuch:SCHAF,aermel:GRUEN,mieder:NUSS,rock:ERLE,schuerze:LEINEN,brusttuch:0x7f8664,beine:GRAU,besatz:0x2c2f22,spur:4}},
 {teile:['wams','knoepfe',...GURT,...TASCHE,'beine','schuhe','kragen','gugel'],farben:{wams:WAU,beine:0x474d54,gugel:NUSS,besatz:0xb09a6c,spur:5}},
 {teile:['aermel',...FRAU],farben:{aermel:WAID,mieder:0x2b394c,rock:0x33465b,schuerze:WEISS,brusttuch:WEISS,beine:SCHAF,besatz:0x8d9aa3,spur:6}}
];
// Passanten und Kinder ziehen nach ihrer Nummer an: gleiche Schnitte, eigene Farben.
function trachtFuer(o,id,man,extra){
 if(!extra)return TRACHTEN[id];
 // Personen der Questreihen: `talar` kleidet einen Geistlichen mit Strick, `stoff` färbt das Obergewand.
 if(o.talar)return {teile:['talar','guertel','schuhe','kragen','haende'],farben:{talar:o.stoff,guertel:0x9a8258,haende:0xffffff}};
 if(o.stoff!==undefined){const {stoff,...rest}=o,t=trachtFuer(rest,id,man,extra);for(const teil of ['mieder','aermel','rock','wams','kittel'])t.farben[teil]=stoff;return t}
 const waehle=(liste,k)=>liste[k%liste.length],a=id>>1;
 // Hosen bleiben gedeckt, bunte Beine trugen die Landsknechte.
 const hose=[GRAU,NUSS,ERLE,SCHAF,0x4a4f55],grob=[NUSS,GRAU,GRUEN,ROST,SCHAF,WAID,KRAPP,ERLE],hell=[LEINEN,WEISS,SCHAF];
 const haende=0xffffff,rock=waehle(grob,a*5+2);
 // Heller Rock unter heller Schürze wäre ein einziger Fetzen, deshalb bleibt der Rock immer dunkler.
 if(!man)return {teile:[a%3?'hemd':'aermel',...FRAU.flatMap(t=>t==='schuerze'&&!o.child&&a%4===3?GURT:t),...o.tuch?['kopftuch']:[],'haende'],
  farben:{kopftuch:waehle(hell,a+2),hemd:waehle(hell,a),aermel:waehle(grob,a*3+1),mieder:waehle(grob,a*3+3),besatz:waehle([ERLE,NUSS,0x2b2622],a),rock:rock===SCHAF?ERLE:rock,schuerze:waehle(hell,a+1),brusttuch:waehle(hell,a),beine:SCHAF,haende}};
 if(o.child)return {teile:['kittel',...GURT,'beine','schuhe','kragen','haende'],farben:{kittel:waehle(grob,a+4),beine:waehle(hose,a),haende}};
 if(id===13||id===29)return {teile:['wams','knoepfe','schaube','beine','schuhe','kragen','haende'],farben:{besatz:0x2a1d15,wams:ERLE,schaube:id===13?KRAPP:0x2f3b4c,beine:ERLE,haende}};
 const wams=a%3===1,gugel=a%4!==2;
 return {teile:[wams?'wams':'kittel',...wams?['knoepfe']:[],...GURT,...a%3===0?TASCHE:[],'beine','schuhe','kragen',...gugel?['gugel']:[],'haende'],
  farben:{wams:waehle(grob,a*3),kittel:waehle(grob,a*3+2),beine:waehle(hose,a*2+1),gugel:waehle(grob,a*7+1),haende}}
}
const KOPF=17,HAUPT=24,OBERARM=[13,21],KRAGEN=.165;
// Ein Teil besteht aus Punkten, Normalen, Knochen, Gewichten, Verdeckung, Nähe zum Saum (255 am Rand, 0 ab fünf Zentimetern) und Dreiecken.
const NETZARTEN=[Int16Array,Int8Array,Uint8Array,Uint8Array,Uint8Array,Uint8Array,Uint16Array],FEIN=0,FERN=1,GROB=2;
const teilnetze=new Map(),trachtnetze=new Map();
function teilnetz(art,teil,stufe){
 const wort=art+teil+stufe;
 if(!teilnetze.has(wort)){
  const [p,n,j,w,ao,rand,f]=GEWAND[art].teile[teil].map((s,k)=>decode(s,NETZARTEN[k]));
  teilnetze.set(wort,{p,n,j,w,ao,rand,f})
 }
 return teilnetze.get(wort)
}
// Holt die feinen Netze, am Handy eine leichtere Fassung. Aufbau der Datei: je Teil eine Länge je Liste in Byte, dann alle Netze, jede Liste auf vier Byte aufgefüllt.
async function holeFeineNetze(art){
 const roh=await holeDaten(file('gewand_'+art+(small?'_handy':'_nah')+'.bin')),teile=Object.keys(GEWAND[art].teile),laengen=new Uint32Array(roh,0,teile.length*NETZARTEN.length);
 let ab=laengen.byteLength;
 teile.forEach((teil,t)=>{
  const [p,n,j,w,ao,rand,f]=NETZARTEN.map((Art,k)=>{const laenge=laengen[t*NETZARTEN.length+k],liste=new Art(roh,ab,laenge/Art.BYTES_PER_ELEMENT);ab+=laenge+3&~3;return liste});
  teilnetze.set(art+teil+FEIN,{p,n,j,w,ao,rand,f})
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
   const stark=(.44+.18*glatt(z,.03,.07))*glatt(y,.26,.44)*(1-glatt(y,taille-.06,taille)),innen=.07;
   pos[q]=seite*(Math.min(Math.abs(x),innen)+Math.max(0,Math.abs(x)-innen)*(1-stark));
   pos[q+2]=.034+(z-.034)*(1-stark)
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
// Unter dem Mieder bleibt der Ärmel eher am Rumpf, wenn der Arm sich hebt, sonst klappt die Achsel als Lappen nach vorn. Im Bund der Schürze folgt alles der Hüfte, wie der Bund selbst.
function haltAmRumpf(gelenk,last,pos,von,bis,names){
 const rumpf=names.indexOf('Spine'),glatt=T.MathUtils.smoothstep;
 for(let i=von;i<bis;i++){
  const y=pos[i*3+1],achsel=.5*(1-glatt(Math.abs(pos[i*3]),.14,.185))*(1-glatt(y,1.24,1.34))*glatt(y,1.10,1.18),bund=(1-glatt(y,1.01,1.09))*(1-glatt(Math.abs(pos[i*3]),.165,.18));
  if(!achsel&&!bund)continue;
  const an=new Map(),dazu=(j,w)=>an.set(j,(an.get(j)??0)+w);
  for(let k=0;k<4;k++){
   const j=gelenk[i*4+k],w=last[i*4+k]*(1-bund),arm=/Arm|Hand|Shoulder/.test(names[j])?achsel:0;
   dazu(j,w*(1-arm));dazu(rumpf,w*arm);dazu(0,last[i*4+k]*bund)
  }
  const liste=[...an].sort((p,q)=>q[1]-p[1]);let rest=255;
  for(let k=3;k>=0;k--){const [j,w]=liste[k]??[0,0];gelenk[i*4+k]=j;last[i*4+k]=k?Math.round(w):rest;rest-=last[i*4+k]}
 }
}
// Grobe Fassung für die Ferne: Ecken, die im selben Würfel liegen, in dieselbe Richtung zeigen und zum selben Teil gehören, fallen auf ihre Mitte zusammen.
const RASTER=.045,KLEINKRAM=['schnur','schnalle','knopf','knoepfe'];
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
// Ein Netz für alle genannten Teile. Gleiche Trachten teilen es sich, die Farben stehen im Material. Mit `faust` schließt sich die linke Hand um einen Henkel.
function trachtnetz(art,teile,stufe,faust=false){
 const wort=art+teile+stufe+faust;
 if(trachtnetze.has(wort))return trachtnetze.get(wort);
 if(stufe===GROB){const g=vergroebert(trachtnetz(art,teile.filter(t=>!KLEINKRAM.includes(t)),FERN,faust));trachtnetze.set(wort,g);return g}
 const netze=teile.map(t=>teilnetz(art,faust&&t==='haende'?'griff':t,stufe)),zahl=netze.reduce((s,k)=>s+k.ao.length,0),g=new T.BufferGeometry();
 const pos=new Float32Array(zahl*3),nor=new Int8Array(zahl*3),gelenk=new Uint8Array(zahl*4),last=new Uint8Array(zahl*4),stoff=new Uint8Array(zahl*4),idx=[];
 let von=0;
 netze.forEach((k,i)=>{
  const fach=FACH.indexOf(teile[i]),n=k.ao.length;
  for(let q=0;q<n*3;q++)pos[von*3+q]=k.p[q]/12000;
  // Unter der Schürze liegt der Rock enger an, sonst stechen seine Falten durch das Leinen.
  if(teile[i]==='rock'&&teile.includes('schuerze'))for(let q=von*3;q<(von+n)*3;q+=3)if(pos[q+2]>.05)pos[q+2]-=(.02+.02*T.MathUtils.smoothstep(pos[q+1],.95,.7))*(1-T.MathUtils.smoothstep(Math.abs(pos[q]),.13,.21));
  // Die Innenseite der Schürze rückt nach hinten, sonst schneidet sie sich in den Falten mit der Außenseite.
  if(teile[i]==='schuerze')for(let q=0;q<n*3;q+=3)if(k.n[q+2]<0&&k.p[q+1]/12000<.93)pos[von*3+q+2]+=.026*k.n[q+2]/127;
  // Mieder und Hemd stecken unten im Bund der Schürze.
  if(['mieder','hemd','aermel'].includes(teile[i])&&teile.includes('schuerze'))for(let q=von*3;q<(von+n)*3;q+=3){const eng=1-.13*(1-T.MathUtils.smoothstep(pos[q+1],1.005,1.04));pos[q]*=eng;pos[q+2]=.02+(pos[q+2]-.02)*eng}
  if(teile.includes('schaube')&&(teile[i]==='beine'||teile[i]==='wams'))unterSchaube(pos,von,von+n,teile[i],GEWAND[art]);
  if(teile[i]==='schaube')kuerzeAermel(pos,von,k.j,GEWAND[art]);
  nor.set(k.n,von*3);gelenk.set(teile[i]==='kopftuch'?k.j.map(j=>j===KOPF?HAUPT:j):k.j,von*4);last.set(k.w,von*4);
  if(teile.includes('mieder')&&['mieder','hemd','aermel','schnur'].includes(teile[i]))haltAmRumpf(gelenk,last,pos,von,von+n,GEWAND[art].names);
  if(HAENGT.includes(teile[i]))anBahnen(gelenk,last,pos,von,von+n,GEWAND[art].taille);
  // Durch Leinen scheint Licht, und auch in den Falten des Rocks ist es nie ganz schwarz. Sonst sehen tiefe Falten aus wie Risse.
  const licht=teile[i]==='schuerze'?120:teile[i]==='rock'?70:0;
  for(let q=0;q<n;q++){const s=(von+q)*4;stoff[s]=fach;stoff[s+1]=licht+k.ao[q]*(1-licht/255);stoff[s+2]=k.rand[q]}
  // Unter Kittel, Schoß und Rock bleibt die Hose weg, sonst sticht sie im Gang durch. Unter der Schaube nur in der Ferne, von nahem sieht man sie durch den Spalt.
  const bis=teile[i]==='beine'?teile.includes('kittel')?.62:teile.includes('schaube')&&stufe===FERN?.36:teile.includes('wams')?.93:teile.includes('mieder')?.24:9:9;
  // Der weite Ärmel der Schaube liegt über dem Wams, dessen Oberarm sieht niemand.
  const oberarm=teile[i]==='wams'&&teile.includes('schaube')?OBERARM:[];
  for(let q=0;q<k.f.length;q+=3)if(k.p[k.f[q]*3+1]/12000<bis&&!oberarm.includes(k.j[k.f[q]*4]))idx.push(von+k.f[q],von+k.f[q+1],von+k.f[q+2]);
  von+=n
 });
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3,true));
 g.setAttribute('skinIndex',new T.BufferAttribute(gelenk,4));g.setAttribute('skinWeight',new T.BufferAttribute(last,4,true));
 g.setAttribute('stoff',new T.BufferAttribute(stoff,4));g.setIndex(idx);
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
// Farbe ohne eigene Angabe in der Tracht.
const NATUR={guertel:RIEMEN,schuhe:LEDER,beutel:0x5a3a22,hemd:LEINEN,kragen:WEISS,schnur:0xa8926a,knoepfe:0x9b7f4c,schnalle:0x9b7f4c,knopf:0x9b7f4c};
// Was der Beruf auf der Kleidung hinterlässt (#395). Nur von nahem zu sehen. `ort` ist die Ruhelage in Metern, y ab Boden.
const SPUREN=[
 // Agnes: Mehl von den Fingern an der Schürze, ein mit Ocker geflickter Riss im Rock.
 ['spur<1.5',`
   if(IST(schuerze)){
    vec2 q=vec2(abs(ruhe.x)-.105,ruhe.y-.80);float finger=smoothstep(.35,.9,wolke(vec2(q.x*95.+q.y*9.,q.y*7.)));
    float mehl=smoothstep(.09,.03,abs(q.x))*smoothstep(.13,.04,abs(q.y))*(.35+.65*finger)+.35*smoothstep(.55,.8,alt)*smoothstep(.5,.85,ruhe.y);
    ton=mix(ton,vec3(.80,.77,.70),.75*clamp(mehl*(.5+.7*korn),0.,1.));
   }
   if(IST(rock)){
    vec2 q=vec2(ruhe.x+.235,ruhe.y-.47);float naht=q.x+.012*sin(q.y*40.),lang=smoothstep(.062,.055,abs(q.y));
    float stich=smoothstep(.0030,.0018,abs(fract(q.y/.011+naht*32.)-.5)*.011)*smoothstep(.013,.011,abs(naht))*lang*step(.05,ruhe.z);
    ton=mix(ton,vec3(.46,.25,.055),stich);korn+=stich;ton*=1.-.5*smoothstep(.003,.001,abs(naht))*lang*step(.05,ruhe.z)*(1.-stich);
   }`],
 // Jakob: Lederkragen vom Zimmerplatz, Späne auf Schultern und Kittel.
 ['spur<2.5',`
   if(IST(gugel)||IST(kittel)||IST(aermel)){
    vec2 z=floor(bahn*vec2(120.,78.)),q=fract(bahn*vec2(120.,78.))-.5;float w=stoffwurf(z+3.)*6.3;q=vec2(q.x*cos(w)-q.y*sin(w),q.x*sin(w)+q.y*cos(w));
    float span=step(.985-.045*smoothstep(1.2,1.42,ruhe.y)-.02*alt,stoffwurf(z))*smoothstep(.40,.34,abs(q.x))*smoothstep(.13,.09,abs(q.y+.25*q.x*q.x))*smoothstep(-.1,.3,wuchs.y+.25)*nahspur;
    ton=mix(ton,vec3(.42,.28,.14)*(.6+.5*stoffwurf(z+9.)),span);korn+=span*1.2;
   }`],
 // Konrad: Wachstropfen vom Siegeln auf Wams und Pelzbesatz.
 ['spur<3.5',`
   if(IST(schaube)||IST(wams)){
    vec2 z=floor(bahn*31.),q=fract(bahn*31.)-.5-.5*(vec2(stoffwurf(z+1.),stoffwurf(z+2.))-.5);
    float wachs=step(.985,stoffwurf(z+5.))*smoothstep(.12,.08,length(q*vec2(1.,.75)))*step(abs(ruhe.x),.16)*step(.75,ruhe.y);
    ton=mix(ton,vec3(.20,.022,.016),wachs);korn+=wachs;stoffrauheit=mix(stoffrauheit,.32,wachs);
   }`],
 // Elsbeth: Blätter, die sich beim Auspressen auf die Schürze gedrückt haben, grüner Saft an den Kanten.
 ['spur<4.5',`
   if(IST(schuerze)||IST(brusttuch)){
    vec2 feld=bahn*(IST(schuerze)?7.5:9.),z=floor(feld),q=fract(feld)-.5;float w=stoffwurf(z+4.)*6.3;q=vec2(q.x*cos(w)-q.y*sin(w),q.x*sin(w)+q.y*cos(w));
    float laenge=clamp(q.y/.36*.5+.5,0.,1.),breit=.15*sin(3.14*pow(laenge,.8))*(1.+.18*sin(q.y*85.)),blatt=smoothstep(breit,breit-.03,abs(q.x))*step(abs(q.y),.36);
    float ader=smoothstep(.012,.004,abs(q.x))+smoothstep(.10,.02,abs(fract((q.y-abs(q.x)*.9)*11.)-.5))*.6;
    ton=mix(ton,vec3(.17,.21,.075),step(.62,stoffwurf(z))*blatt*(.30+.45*ader)*(.5+.6*alt));
    ton=mix(ton,vec3(.20,.24,.10),.4*smoothstep(.5,.85,alt)*step(.5,ruhe.y));
   }`],
 // Veit: Kohlestrich vom Anreißen auf dem flachsfarbenen Wams, Ruß an der Hose, wo er die Finger abwischt.
 ['spur<5.5',`
   if(IST(wams)){
    float strich=ruhe.y-1.175-.30*(ruhe.x-.02)-.004*sin(ruhe.x*70.),zwei=ruhe.y-1.150-.33*(ruhe.x-.02);
    float kohle=(smoothstep(.0045,.0015,abs(strich))*step(abs(ruhe.x-.075),.055)+.8*smoothstep(.004,.001,abs(zwei))*step(abs(ruhe.x-.085),.035))*step(.05,ruhe.z);
    ton=mix(ton,vec3(.02),.6*kohle*smoothstep(.3,.8,korn+.2*alt));
   }
   if(IST(beine)||IST(wams)){float wisch=smoothstep(.10,.03,abs(ruhe.y-.84))*smoothstep(.35,.8,wolke(vec2(bahn.x*85.+bahn.y*12.,bahn.y*8.)))*step(.09,abs(ruhe.x));ton=mix(ton,vec3(.03),.55*wisch);}`],
 // Lene: gewebte blaue Streifen in Schürze und Tuch, Waidflecken von der Küpe.
 ['spur<6.5',`
   if(IST(schuerze)){float h=ruhe.y-.415;float s=smoothstep(.0012,-.0012,abs(h)-.011)+smoothstep(.0012,-.0012,abs(h-.022)-.003)+smoothstep(.0012,-.0012,abs(h+.022)-.003);ton=mix(ton,vec3(.055,.10,.19)*(.7+.5*korn),.9*s);}
   if(IST(brusttuch)){float s=smoothstep(.0012,-.0012,abs(saum-.017)-.0032)+smoothstep(.0012,-.0012,abs(saum-.025)-.0012);ton=mix(ton,vec3(.055,.10,.19)*(.7+.5*korn),.88*s);}
   if(IST(schuerze)||IST(aermel)){float f=smoothstep(.55,.9,wolke(bahn*11.+4.)*.65+wolke(bahn*47.)*.35)*step(ruhe.y,.8);ton=mix(ton,vec3(.06,.11,.22),.55*f);}`]
];
const nummern=glsl=>glsl.replace(/IST\((\w+)\)/g,(_,t)=>'(abs(fachnr-'+FACH.indexOf(t)+'.)<.5)');
// Ein Material je Person. Das Gewebe liegt über der Ruhelage, dadurch wandert es beim Gehen nicht und braucht keine UV-Karte.
function trachtstoff(art,teile,farben,haut){
 const m=new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide}),ton=(w,fach)=>{const c=new T.Color(w);return new T.Vector4(c.r,c.g,c.b,fach)};
 // Jakobs Kragen ist aus Leder.
 const topf=FACH.map(t=>ton(t==='haende'?haut:farben[t]??NATUR[t]??GRAU,farben.spur===2&&t==='gugel'?2:FAECHER[t]));
 m.customProgramCacheKey=()=>'tracht';
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{topf:{value:topf},spur:{value:farben.spur??0},borte:{value:ton(farben.besatz??0,farben.besatz===undefined?0:1)},
   // Über dem Halsloch von Kittel, Wams und Talar und unter der Schnürung schaut das Hemd heraus.
   hals:{value:GEWAND[art].auge[1]-KRAGEN},taille:{value:GEWAND[art].taille},hemdton:{value:ton(farben.hemd??farben.brusttuch??LEINEN,1)},wollkarte:{value:wool},lederkarte:{value:hide}});
  // Die Verdeckung ist mit hängenden Armen gerechnet. Hebt sich ein Arm, kommt Licht unter die Achsel.
  const {names,pos}=GEWAND[art],wo=name=>names.indexOf(name),punkt=name=>'vec4('+pos[wo(name)].map(z=>z.toFixed(4))+',1.)';
  const achsel=`
  float offen=0.;
  if(position.y>${GEWAND[art].taille.toFixed(3)}){
   bool links=position.x>0.;vec4 ellbogen=bindMatrix*(links?${punkt('LeftForeArm')}:${punkt('RightForeArm')});vec3 gelenk=(links?${punkt('LeftArm')}:${punkt('RightArm')}).xyz;
   float hebung=length(((getBoneMatrix(links?${wo('LeftArm')}.:${wo('RightArm')}.)-getBoneMatrix(${wo('Spine')}.))*ellbogen).xyz);
   offen=smoothstep(.1,.36,hebung)*(1.-smoothstep(.16,.34,distance(position,gelenk)));
  }`;
  s.vertexShader='attribute vec4 stoff;varying vec3 ruhe,wuchs;varying float dunkel,saum;flat varying vec4 farbfach;flat varying float fachnr;uniform vec4 topf['+FACH.length+'];\n'+s.vertexShader.replace('#include <begin_vertex>',achsel+'\n#include <begin_vertex>\nruhe=position;wuchs=normal;dunkel=mix(stoff.y/255.,1.,offen);int nr=int(stoff.x+.5);farbfach=topf[nr];fachnr=stoff.x;saum=.05*(1.-stoff.z/255.);')
  // Die Schürze liegt auf dem Rock. Sie gilt der Tiefenprüfung als drei Zentimeter näher, sonst stechen im Gang einzelne Falten durch das Leinen.
  .replace('#include <project_vertex>',`#include <project_vertex>
  if(nr==${FACH.indexOf('schuerze')}){float nah=mvPosition.z+min(.03,-mvPosition.z*.1);gl_Position.z=(projectionMatrix[2][2]*nah+projectionMatrix[3][2])/-nah*gl_Position.w;}`);
  s.fragmentShader=nummern(`varying vec3 ruhe,wuchs;varying float dunkel,saum;flat varying vec4 farbfach;flat varying float fachnr;uniform vec4 hemdton,borte;uniform float hals,taille,spur;uniform sampler2D wollkarte,lederkarte;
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
  vec4 fach=farbfach;
  if(IST(aermel)&&abs(ruhe.x)<.118+.05*smoothstep(1.28,1.34,ruhe.y))fach=hemdton;
  float art=fach.w,quer=smoothstep(.35,.65,wuchs.x*wuchs.x/(dot(wuchs.xz,wuchs.xz)+.001));
  vec2 bahn=mix(ruhe.xy,ruhe.zy,step(.5,quer));
  float fein=length(fwidth(bahn)),nah=1.-smoothstep(.25,.9,fein*620.),nahspur=1.-smoothstep(.0015,.005,fein);
  float alt=wolke(bahn*9.)*.6+wolke(bahn*31.)*.4;
  vec3 ton=fach.rgb;float korn=1.,relief=0.;
  // Handgesponnenes Garn ist ungleich dick: lange, schmale Streifen in Kette und Schuss, weiter zu sehen als der einzelne Faden.
  float streif=1.-smoothstep(.0004,.0014,fein),kette=wolke(vec2(bahn.x*760.,bahn.y*13.)),schuss=wolke(vec2(bahn.x*11.+5.,bahn.y*760.));
  float garn=(kette+schuss-1.)*streif;
  if(art<.5){
   vec3 w=texture2D(wollkarte,bahn*5.2).rgb,mittel=textureLod(wollkarte,vec2(.5),9.).rgb;
   korn=clamp(dot(w,vec3(1.))/dot(mittel,vec3(1.)),.45,1.7);
   // Köper: schräge Grate, vom Walken halb verfilzt.
   float koeper=(.5+.5*sin((bahn.x+bahn.y)*2300.))*(1.-smoothstep(.25,.9,fein*520.));
   korn*=1.+.22*garn+.30*(koeper-.5);
   // Pflanzenfarben ziehen ungleich auf, einzelne Fasern bleiben heller.
   ton*=mix(1.,korn,.62)*(.80+.40*alt);ton=mix(ton,vec3(dot(ton,vec3(.3,.6,.1))),.10+.2*(1.-alt));stoffrauheit=.96;
  }else if(art<1.5){
   korn=mix(.82,leinwand(bahn*620.),nah)*(1.+.26*garn);
   ton*=(.66+.40*korn)*(.88+.18*alt);ton*=mix(vec3(1.),vec3(.92,.86,.75),smoothstep(.5,.9,alt)*.7);stoffrauheit=.93;
   // Knicke vom Zusammenlegen.
   relief+=.0009*smoothstep(.010,.0,abs(fract(bahn.y*3.7+.12*alt)-.5)*.27)*step(.5,float(IST(schuerze)||IST(kopftuch)));
  }else if(art<2.5){
   vec3 w=texture2D(lederkarte,bahn*5.3).rgb,mittel=textureLod(lederkarte,vec2(.5),9.).rgb;
   korn=clamp(w.g/mittel.g,.4,1.8);
   // Abgegriffene Stellen sind heller und glatter.
   float speck=smoothstep(.45,.8,alt)*dunkel;ton*=(.5+.5*korn)*(1.+.5*speck);stoffrauheit=.66+.14*korn-.16*speck;
   if(IST(schuhe)){float sohle=smoothstep(.013,.009,ruhe.y);ton=mix(ton,vec3(.045,.032,.022),sohle);float rahmen=abs(ruhe.y-.0145);ton*=1.-.55*smoothstep(.0016,.0006,rahmen);relief-=.0008*smoothstep(.0022,.0,rahmen);
    float knick=wolke(vec2(ruhe.x*25.,ruhe.z*95.))*smoothstep(.06,.09,ruhe.z)*smoothstep(.17,.13,ruhe.z);relief+=.0012*knick;ton*=1.-.25*knick;}
  }else if(art<3.5){
   ton*=.94+.10*alt;stoffrauheit=.6;
  }else{ton*=.7+.5*alt;stoffrauheit=.34+.2*alt;}
  // Säume: umgeschlagen und mit der Hand genäht. Einzelne Stiche sieht man nur von nahem.
  float rand=step(saum,.049)*step(art,2.5);
  bool breitsaum=IST(rock)||IST(schuerze)||IST(kittel)||IST(talar)||IST(schaube);
  float tiefe=breitsaum?.019:.0075,naht=abs(saum-tiefe);
  float stiche=step(.42,fract((abs(dFdx(saum))>abs(dFdy(saum))?ruhe.y:ruhe.x+ruhe.z)*330.));
  relief+=rand*.0010*smoothstep(tiefe,tiefe-.0016,saum);
  ton*=1.-rand*(.26*smoothstep(.0020,.0,naht)+.20*nahspur*stiche*smoothstep(.0008,.0003,naht));
  // Abgewetzte Kante.
  ton*=1.+rand*.35*smoothstep(.0035,.0,saum)*alt;
  // Aufgenähte Borte am Mieder, Pelz an der Schaube.
  if(borte.a>.5){
   if(IST(mieder)&&abs(ruhe.x)<.105||IST(aermel)&&fach.w<.5&&abs(ruhe.x)>.32){float b=smoothstep(.0205,.0195,saum);
    ton=mix(ton,borte.rgb*(.72+.4*korn),b);relief+=.0014*b;ton*=1.-.45*smoothstep(.0014,.0,abs(saum-.0205))-.35*nahspur*b*stiche*smoothstep(.001,.0003,abs(saum-.0175));}
   if(IST(wams)){float b=smoothstep(.0135,.0125,saum);ton=mix(ton,borte.rgb*(.72+.4*korn),b);relief+=.0008*b;}
   if(IST(schaube)&&ruhe.z>-.02){float haar=wolke(vec2(bahn.x*260.,bahn.y*70.))*.6+wolke(vec2(bahn.x*620.+9.,bahn.y*150.))*.4,b=smoothstep(.044,.036,saum+.010*(haar-.5))*smoothstep(-.02,.035,ruhe.z+.03*(haar-.5));
    ton=mix(ton,borte.rgb*(.35+1.5*haar*haar),b);relief+=b*(.004*haar+.004);korn=mix(korn,haar*1.6,b);}
  }
  // Wams und Mieder sind aus Bahnen gesteppt: senkrechte Nähte, dazwischen gibt das Futter nach.
  if((IST(wams)&&ruhe.y<hals||IST(mieder))&&art<.5&&abs(ruhe.x)<.20){
   float weite=IST(wams)?.030:.052,q=(quer>.5?ruhe.z:ruhe.x)/weite,g=abs(fract(q)-.5)*2.;
   float steppung=smoothstep(.84,1.,g);relief+=(IST(wams)?.0026:.0012)*(1.-g*g*g);ton*=1.-.42*smoothstep(.93,1.,g);
   ton*=1.-.25*steppung*nahspur*step(.5,fract(ruhe.y*170.));
  }
  // Knopfleiste: Die rechte Seite liegt über der linken.
  if((IST(wams)||IST(kittel)&&ruhe.y>taille+.16)&&ruhe.z>.03&&fach.w<.5){float l=ruhe.x+.015;ton*=1.-.55*smoothstep(.0022,.0004,abs(l));relief+=.0016*smoothstep(-.001,.001,l)*smoothstep(.034,.03,l);ton*=1.-.3*nahspur*stiche*smoothstep(.0012,.0004,abs(l-.004));}
${SPUREN.map(([grenze,teil],i)=>(i?'else ':'if(spur>.5)')+'if('+grenze+'){'+teil+'}').join('\n')}
  stoffhoehe=korn*(art<.5?.0007:art<1.5?.00026:.0007)*step(art,2.5)*(1.-smoothstep(.0005,.0018,fein))+relief;
  // Falten sind innen dunkler und satter. Unten sammelt sich der Staub der Straße.
  float tief=mix(art>.5&&art<1.5?.8:.32,1.,smoothstep(.15,.97,dunkel));ton*=mix(vec3(tief*tief,tief*tief,tief*tief),vec3(tief),clamp(ton*2.,0.,1.));
  float staub=(1.-smoothstep(.02,.30,ruhe.y))*clamp(.25+.9*alt,0.,1.)*step(art,2.5);
  diffuseColor.rgb=mix(ton,vec3(.158,.130,.092),(art>1.5?.22:.5)*staub);
`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(stoffrauheit,1.,staub);')
  .replace('#include <normal_fragment_maps>',`
  // Was von der Schürze trotzdem von hinten zu sehen ist, bekommt Licht wie die Vorderseite.
  if(IST(schuerze)&&dot(normal,vViewPosition)<0.)normal=-normal;
  {float h=stoffhoehe;
   vec3 qx=dFdx(-vViewPosition),qy=dFdy(-vViewPosition),r1=cross(qy,normal),r2=cross(normal,qx);float det=dot(qx,r1);
   normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));}`)
  .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
  // Feine Fasern fangen am Umriss Himmelslicht, in tiefen Falten kommt weniger davon an.
  reflectedLight.indirectSpecular*=dunkel*dunkel;
  // Auf der Innenseite liegt kaum Sonne, dort wäre der Schatten nur körnig.
  if(!gl_FrontFacing){reflectedLight.directDiffuse*=.16;reflectedLight.indirectDiffuse*=.30;}
  reflectedLight.indirectDiffuse*=mix(art>.5&&art<1.5?.72:.45,1.,dunkel)*(1.+.8*step(art,1.5)*pow(1.-saturate(dot(normal,geometryViewDir)),3.));`));
  hautlichtTeil(s,'(step(2.5,farbfach.w)*step(farbfach.w,3.5))')
 };
 return m
}
export {FACH,FERN,FEIN,GROB,HAENGT,holeFeineNetze,saumziele,teilnetz,trachtFuer,trachtnetz,trachtstoff,vergroebert};
