'use strict';
// Agnes' Brotstand: fünfzehn eigene Laibe mit Gittern und Karten. Der vorn in der Mitte geht an Konrad und lässt seinen Abdruck im Mehl. Wichtige Namen: laibGitter, laibLiegt, brotAuslage, zeigeLaib.
// laibGitter() und laibLiegt() rechnen ohne DOM und three.js, tests/unit/brotstand.test.js lädt dieselbe Datei wie der Browser.
// Vorbild ist ein länglicher Laib vom Ofenboden wie handstueck(0) in tagwerk.js. Alle Maße in Metern, y=0 ist die Tischplatte.
import './tagwerk.js';
import {C,T,V,canvas,clamp,cos,pi,scene,sin,small} from './welt.js';
const BROT_PLATTE=.895,BROT_KACHEL=.4,BROT_MEHL=[.414,.264];
// Eigene Folge je Platz. Die gemeinsame Zufallsfolge des Dorfes bleibt unberührt.
function brotZufall(a,b=0){
 let s=(Math.imul(a+11,73856093)^Math.imul(b+7,19349663))>>>0;
 const wurf=()=>{s=(Math.imul(s^s>>>15,2246822519)+3266489917)>>>0;return ((s^s>>>13)>>>0)/4294967296};
 wurf();wurf();
 return (von=0,bis=1)=>von+(bis-von)*wurf()
}
const brotMisch=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f),brotStufe=(a,b,x)=>{const f=Math.min(1,Math.max(0,(x-a)/(b-a)));return f*f*(3-2*f)};
// Maße, Drehung und die drei Einschnitte eines Laibs. Der besondere liegt auf Platz (0,1).
function laibForm(j,k){
 const w=brotZufall(j,k),besonders=j===0&&k===1,flach=(j+2+2*(k+1))%3;
 const form={j,k,besonders,x:.44*j,z:.28*k,dreh:w(-.055,.055),laenge:w(.326,.35),breite:w(.193,.213),hoehe:w(.117,.136),
  bauch:w(.038,.046),bogen:w(-.007,.007),keil:w(-.06,.06),neigung:w(-.005,.005),phase:w(0,6.28),ton:w(.86,1.14)};
 if(besonders)Object.assign(form,{dreh:.03,laenge:.349,breite:.21,hoehe:.131,bogen:-.004,keil:.04});
 const schraeg=w(.5,.62);
 form.schnitte=[-1,0,1].map(i=>{
  // Überall sonst ist eine Kerbe flacher oder fast wieder zugebacken.
  const offen=besonders?1:i+1===flach?w(.2,.5):w(.8,1);
  return {x:.082*i+w(-.004,.004),z:w(-.005,.005)-.004*i,halb:(besonders?.068:w(.06,.07))*(besonders&&i===0?1.25:1),
   weite:besonders?.0155:w(.0125,.0145),offen,schraeg:schraeg+w(-.05,.05)}
 });
 return form
}
// Gitterlinien quer zum Laib von Ende zu Ende. An jedem Einschnitt liegen Rand, Bruchkante und Grund auf eigenen Linien:
// n ist der Abstand zur Kerbe in halben Öffnungen, tief und rand sind Anteile von 7 mm Tiefe und 3 mm Aufwurf.
function laibLinien(nx,form){
 const wulst=n=>({n,tief:0,rand:.35}),rand=n=>({n,tief:0,rand:1}),innen=n=>({n,tief:.62,rand:0,krume:1}),grund={n:0,tief:1,rand:0,krume:1};
 const [kerbe,ende,zwischen]={
  44:[[wulst(-1.36),wulst(-1.15),rand(-1),innen(-.8),grund,innen(.8),rand(1),wulst(1.15),wulst(1.36)],[.06,.2,.4,.62,.82,.95],2],
  28:[[rand(-1),innen(-.76),grund,innen(.76),rand(1)],[.1,.32,.62,.88],2],
  20:[[rand(-1),innen(-.72),innen(.72),rand(1)],[.12,.42,.8],1],
  14:[[rand(-1),grund,rand(1)],[.24,.7],0]
 }[nx];
 const halb=form.laenge/2,erste=form.schnitte[0],letzte=form.schnitte[2],linien=[];
 // Weiter reicht keine Kerbe zur Seite. Die übrigen Linien verteilen sich auf den Rest, damit sich keine zwei kreuzen.
 const platz=s=>1.4*(.0042+1.17*s.weite);
 // Die Enden sind rund: Die Linien folgen einem Viertelkreis, damit der Umriss nicht spitz zuläuft.
 const kappe=(von,seite,s)=>ende.map(f=>{const c=Math.cos(f*Math.PI/2);return {x:seite*(von+(halb-von)*c),schraeg:s.schraeg*(1-c)}});
 linien.push({x:-halb,pol:true},...kappe(-erste.x+platz(erste),-1,erste));
 form.schnitte.forEach((s,i)=>{
  if(i)for(let m=1;m<=zwischen;m++){const v=form.schnitte[i-1],a=v.x+platz(v),b=s.x-platz(s);linien.push({x:a+(b-a)*m/(zwischen+1),schraeg:(v.schraeg+s.schraeg)/2})}
  linien.push(...kerbe.map(o=>({...o,x:s.x,schraeg:s.schraeg,schnitt:s})))
 });
 linien.push(...kappe(letzte.x+platz(letzte),1,letzte).reverse(),{x:halb,pol:true});
 // Das grobe Gitter hat 21 Linien und verzichtet an einem Ende auf eine.
 while(linien.length>nx+1)linien.splice(linien.length-2,1);
 return linien
}
// Punkte rund um den Laib, beginnend und endend in der Mitte der Unterseite. f läuft auf der Sohle, h auf den letzten 12 mm,
// a ist der Winkel auf der Kuppel darüber.
function laibQuerschnitt(ny){
 const sohle={14:[0,1],28:[0,.55,1],10:[0,1],18:[0,1]}[ny],zug={14:[.5],28:[.3,.7],10:[],18:[.5]}[ny],n=ny/2+1-sohle.length-zug.length;
 const halb=[...sohle.map(f=>({f})),...zug.map(h=>({h})),...Array.from({length:n},(_,i)=>({a:(i/(n-1))**.92*Math.PI/2}))];
 return [...halb.map(o=>({...o,s:1})),...halb.slice(0,-1).reverse().map(o=>({...o,s:-1}))]
}
const KRUSTE_DUNKEL=[.155,.054,.018],KRUSTE_GOLD=[.50,.225,.062],KRUSTE_BLASS=[.62,.40,.185],KRUME=[1.12,.83,.45],KRUME_FLANKE=[.98,.63,.28],KRUME_TIEF=[.46,.245,.09];
// Ein Laib als Gitter um seinen eigenen Mittelpunkt, Unterseite auf y=0. fein gilt dem Brot, das man aus der Nähe ansieht,
// sparsam der Fassung für schwache Rechner. Farbwerte sind linear und werden mit der Krustenkarte malgenommen.
function laibGitter(j,k,fein=false,sparsam=false){
 const [nx,ny]=fein?(sparsam?[28,18]:[44,28]):(sparsam?[14,10]:[20,14]);
 const form=laibForm(j,k),linien=laibLinien(nx,form),quer=laibQuerschnitt(ny),{hoehe,bauch,phase}=form,halb=form.laenge/2,wurf=brotZufall(j+31,k+17);
 const positionen=[],uv=[],farben=[],indizes=[],versatz=[wurf(),wurf()],{sin,cos,abs,min,max,sqrt}=Math;
 const breiteBei=x=>form.breite/2*max(0,1-abs(x/halb)**2.7)**.52*(1+form.keil*x/halb);
 const beule=(x,z)=>sin(31*x+phase)*cos(27*z+2*phase)+.6*sin(57*x-41*z+3*phase);
 for(const linie of linien){
  const reihe=[];
  for(const p of quer){
   let x=linie.x,y=0,z=0,b=0,taper=0,weite=0;
   // Der Laib ist dort schmaler, wo ihn die schräge Linie trifft. Vier Durchgänge genügen, bis x und z zueinander passen.
   for(let i=0;i<4;i++){
    b=linie.pol?0:breiteBei(x);
    const hub=bauch*(1-sqrt(1-(1-min(1,b/.05))**2)),sohle=b*b/(b+.011);
    if(p.f!==undefined){z=p.f*sohle;y=hub}
    else if(p.h!==undefined){z=sohle+(b-sohle)*sqrt(1-(1-p.h)**2);y=hub+min(.012,bauch-hub)*p.h}
    else{
     const oben=bauch+(hoehe-bauch)*max(0,1-abs(x/halb)**2.9)**.6;
     z=b*cos(p.a)**.9;y=bauch+(oben-bauch)*sin(p.a)**.88
    }
    z*=p.s;
    if(linie.pol){y=bauch;break}
    x=linie.x+linie.schraeg*.075*Math.tanh(z/.075);
    if(linie.schnitt){
     const s=linie.schnitt,t=(z-s.z)/s.halb;
     taper=p.a===undefined?0:max(0,1-t*t)**.7*brotStufe(0,.35,p.a);
     // Aufgerissen, nicht geschnitten: Die Kanten laufen unruhig.
     weite=.0042+s.weite*sqrt(s.offen)*taper*(1+.17*sin(150*z+phase+2*Math.sign(linie.n)));x+=linie.n*weite
    }
   }
   const auf=brotStufe(0,.03,y),kuppel=p.a===undefined?0:sin(p.a),offen=taper*(linie.schnitt?.offen??0);
   if(!linie.pol){
    // Handarbeit: Beulen, ein leichter Bogen, eine Seite höher gegangen. Die Sohle bleibt eben.
    const g=.016*beule(x,z)*auf;y*=1+g;z*=1+g;
    if(linie.schnitt){
     // Die Kruste reißt auf: Der Rand zur einen Seite steht höher und neigt sich am feinen Laib über den Spalt.
     const ohr=linie.n>0?1:.6,d=.003*linie.rand*ohr*offen-.007*linie.tief*offen,m=sqrt((z/(b||1))**2+kuppel**2)||1;
     y+=d*kuppel/m;z+=d*z/(b||1)/m;
     if(fein&&linie.rand===1&&linie.n>0)x-=min(.0034*offen,.17*weite)
    }
    z+=form.bogen*(1-3*(x/halb)**2)*.7+form.neigung*y/hoehe*auf
   }
   // Oben dunkel gebacken, an den Flanken golden, am Boden blass und bemehlt.
   const hell=.5+.25*beule(1.7*x+.3,1.4*z),rel=y/hoehe;
   let farbe=brotMisch(KRUSTE_GOLD,KRUSTE_DUNKEL,min(1,max(0,brotStufe(.35,1,rel)*(.62+.5*hell))));
   farbe=brotMisch(farbe,KRUSTE_BLASS,(1-brotStufe(.04,.34,rel))*(.35+.4*hell));
   if(p.f!==undefined)farbe=brotMisch(KRUSTE_BLASS,KRUSTE_DUNKEL,.35);
   if(form.besonders)farbe=farbe.map(v=>v*.56);
   if(linie.rand)farbe=farbe.map(v=>v*(1-.68*min(1,1.3*offen)*linie.rand));
   // Im Spalt liegt helle Krume. Unter dem überstehenden Rand ist sie tief verschattet gebacken, gegenüber goldbraun.
   if(linie.krume)farbe=brotMisch(farbe,brotMisch(linie.n>0?KRUME_TIEF:linie.n<0?KRUME_FLANKE:KRUME,KRUSTE_GOLD,.35*max(0,sin(210*z+90*x+phase))),brotStufe(.03,.4,offen));
   reihe.push({x,y:max(0,y),z,farbe:farbe.map(v=>v*form.ton)})
  }
  // Abwicklung vom Scheitel nach beiden Seiten, die Naht liegt unten.
  const mitte=ny/2,lauf=Array(ny+1).fill(0);
  for(const r of [1,-1])for(let m=mitte+r;m>=0&&m<=ny;m+=r)lauf[m]=lauf[m-r]+r*Math.hypot(reihe[m].y-reihe[m-r].y,reihe[m].z-reihe[m-r].z);
  reihe.forEach((o,m)=>{positionen.push(o.x,o.y,o.z);uv.push(o.x/BROT_KACHEL+versatz[0],lauf[m]/BROT_KACHEL+versatz[1]);farben.push(...o.farbe)})
 }
 const zeile=ny+1;
 // Auch längs zählt der Weg auf der Kruste, von der Mitte zu den Enden. Mit x allein zöge sich die Karte dort in Streifen.
 for(const r of [1,-1])for(let i=nx/2+r;i>=0&&i<=nx;i+=r)for(let m=0;m<=ny;m++){
  const a=3*(i*zeile+m),b=a-3*r*zeile;
  uv[2*a/3]=uv[2*b/3]+r*Math.hypot(...[0,1,2].map(q=>positionen[a+q]-positionen[b+q]))/BROT_KACHEL
 }
 for(let i=0;i<nx;i++)for(let m=0;m<ny;m++){
  const a=i*zeile+m,b=a+zeile;
  if(i<nx-1)indizes.push(a,b,b+1);
  if(i>0)indizes.push(a,b+1,a+1)
 }
 return {positionen,normalen:laibNormalen(positionen,indizes,nx,ny),uv,farben,indizes}
}
// Geglättete Normalen. Naht und Endpunkte teilen sich ihre Richtung, sonst sähe man dort eine Kante.
function laibNormalen(p,indizes,nx,ny){
 const n=new Array(p.length).fill(0),zeile=ny+1;
 for(let i=0;i<indizes.length;i+=3){
  const [a,b,c]=[3*indizes[i],3*indizes[i+1],3*indizes[i+2]],u=[0,1,2].map(q=>p[b+q]-p[a+q]),v=[0,1,2].map(q=>p[c+q]-p[a+q]);
  const f=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  for(const e of [a,b,c])for(let q=0;q<3;q++)n[e+q]+=f[q]
 }
 const verbinde=liste=>{
  const s=[0,0,0];for(const e of liste)for(let q=0;q<3;q++)s[q]+=n[3*e+q];
  for(const e of liste)for(let q=0;q<3;q++)n[3*e+q]=s[q]
 };
 for(let i=1;i<nx;i++)verbinde([i*zeile,i*zeile+ny]);
 for(const i of [0,nx])verbinde(Array.from({length:zeile},(_,m)=>i*zeile+m));
 for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;for(let q=0;q<3;q++)n[i+q]/=l}
 return n
}
// Liegt der besondere Laib in dieser Stufe noch am Stand? Agnes gibt ihn im Gespräch mit Zeile 0 her.
// Fehlt dieser Schritt in den Aufträgen, bleibt die Auslage voll.
function laibLiegt(stufe,stufen){
 const uebergabe=stufen.findIndex(s=>s.art==='gespraech'&&s.person===0&&s.zeile===0);
 return uebergabe<0||stufe<=uebergabe
}
// Ab hier die gebaute Auslage. Nichts davon läuft vor dem Aufruf aus stall() in welt.js.
let brotstandGebaut=null;
// Rechnet eine Karte Pixel für Pixel. wert(o,x,y) füllt drei Zahlen von 0 bis 255 in die mitgegebene Liste, o ist die laufende Nummer.
function brotKarte(wert){
 return canvas(256,256,g=>{
  const bild=g.createImageData(256,256),{data}=bild,c=[0,0,0];
  for(let o=0;o<65536;o++){wert(o,o&255,o>>8,c);const i=4*o;data[i]=c[0];data[i+1]=c[1];data[i+2]=c[2];data[i+3]=255}
  g.putImageData(bild,0,0)
 })
}
// Kachelbares Rauschen als Tafel von 256² Werten: n Zellen je Kante, dazwischen weich.
function brotRauschen(saat,n){
 const w=brotZufall(saat,n),werte=Float32Array.from({length:n*n},()=>w()),tafel=new Float32Array(65536);
 const zelle=new Uint8Array(256),teil=new Float32Array(256);
 for(let i=0;i<256;i++){const x=i*n/256,f=x%1;zelle[i]=x;teil[i]=f*f*(3-2*f)}
 for(let o=0;o<65536;o++){
  const i=zelle[o&255],k=n*zelle[o>>8],f=teil[o&255],h=teil[o>>8],i1=(i+1)%n,k1=(k+n)%(n*n);
  tafel[o]=(werte[k+i]*(1-f)+werte[k+i1]*f)*(1-h)+(werte[k1+i]*(1-f)+werte[k1+i1]*f)*h
 }
 return tafel
}
// Kruste auf 0,40 m: Farbe, Normalen und in einer dritten Karte Verdeckung (rot) und Rauheit (grün).
function krustenKarten(){
 const w=brotZufall(249),hoehe=new Float32Array(65536),blase=new Float32Array(65536),grob=brotRauschen(1,6),mittel=brotRauschen(2,21),fein=brotRauschen(3,90);
 const fleck=brotRauschen(4,11),korn=brotRauschen(5,128),mehlig=o=>brotStufe(.46,.74,.62*fleck[o]+.38*mittel[o])*brotStufe(.42,.75,korn[o]);
 for(let o=0;o<65536;o++)hoehe[o]=.9*mittel[o]+.45*fein[o]+.22*korn[o];
 // Backbläschen von 2 bis 6 mm Durchmesser. Ein Pixel misst 1,56 mm.
 for(let i=0;i<620;i++){
  const cx=w(0,256),cy=w(0,256),r=w(.65,1.92),stark=w(.5,1);
  for(let y=Math.floor(cy-r);y<=cy+r+1;y++)for(let x=Math.floor(cx-r);x<=cx+r+1;x++){
   const f=1-((x-cx)**2+(y-cy)**2)/(r*r);if(f<=0)continue;
   const o=(y&255)*256+(x&255);hoehe[o]+=1.1*stark*Math.sqrt(f);blase[o]=Math.max(blase[o],stark*f)
  }
 }
 const HELL=[232,214,190],DUNKEL=[168,132,98],BLASE=[96,62,44],MEHL=[238,228,208];
 const h=(x,y)=>hoehe[(y&255)*256+(x&255)];
 const farbe=brotKarte((o,x,y,c)=>{
  const t=.55*grob[o]+.45*mittel[o],b=.72*blase[o],m=.85*mehlig(o),k=.86+.28*(fein[o]-.5)+.16*(korn[o]-.5);
  for(let q=0;q<3;q++){
   let v=(HELL[q]+(DUNKEL[q]-HELL[q])*t)*k;
   v+=(BLASE[q]-v)*b;v+=(MEHL[q]-v)*m;c[q]=clamp(v,32,238)
  }
 });
 farbe.colorSpace=T.SRGBColorSpace;
 const normal=brotKarte((o,x,y,c)=>{
  // Die Leinwand wird beim Hochladen gespiegelt, deshalb steigt die Grünachse gegen die Bildzeilen.
  const a=.62*(h(x-1,y)-h(x+1,y)),b=.62*(h(x,y+1)-h(x,y-1)),l=127.5/Math.sqrt(a*a+b*b+1);
  c[0]=127.5+a*l;c[1]=127.5+b*l;c[2]=127.5+l
 });
 const orm=brotKarte((o,x,y,c)=>{
  const mulde=(h(x-2,y)+h(x+2,y)+h(x,y-2)+h(x,y+2))/4-hoehe[o],b=blase[o],rau=.8+.1*(mittel[o]-.5);
  c[0]=255*clamp(1-.55*Math.max(0,mulde),.5,1);c[1]=255*(rau+(.58-rau)*Math.min(1,1.3*b)+(.93-rau)*mehlig(o)*(1-b));c[2]=0
 });
 for(const t of [farbe,normal,orm]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=small?2:6}
 return {map:farbe,normalMap:normal,aoMap:orm,roughnessMap:orm}
}
// Mehl um den vorderen Platz. Rot: Mehl nach dem Herausheben, grün: Krümel, blau: Mehl, solange der Laib liegt.
function mehlKarte(form){
 const [b,t]=BROT_MEHL,grob=brotRauschen(6,9),fein=brotRauschen(7,48),korn=brotRauschen(8,128),lappen=brotRauschen(12,5),c=cos(form.dreh),s=sin(form.dreh);
 // Zwei Finger, 9 mm breit und verschieden lang, gehen von vorn unter den Laib: [Mitte, Neigung, Anfang, Ende].
 const finger=[[-.024,.12,.030,.121],[.006,-.06,.049,.129]],kruemel=[[.071,.040,.0052,1],[-.066,.058,.0042,1.3],[.036,.081,.0036,1.6]];
 return brotKarte((o,px,py,farbe)=>{
  const x=((px+.5)/256-.5)*b,z=((py+.5)/256-.5)*t,lx=x*c-z*s,lz=x*s+z*c;
  // Abstand zum Umriss der Sohle in Metern, innen negativ.
  const q=(Math.abs(lx/(form.laenge/2-.013))**2.5+Math.abs(lz/(form.breite/2-.012))**2)**(1/2.2),d=(q-1)*.095+.005*(grob[o]-.5);
  farbe[0]=farbe[1]=farbe[2]=0;if(d>.05)return;
  const rand=brotStufe(.002,.014,Math.min(b/2-Math.abs(x),t/2-Math.abs(z)));
  // Dicht an der Sohle ein Wulst, nach außen nur noch einzelne Körner.
  const streu=brotStufe(.36,.74,.42*grob[o]+.34*fein[o]+.5*korn[o]-8*Math.max(0,d-.002));
  const dicht=.12+1.05*brotStufe(.3,.72,lappen[o])+(z>0?.6*Math.exp(-(((x+.01)/.05)**2)):0);
  const ring=brotStufe(-.003,.003,d+.004*(korn[o]-.5))*(.34*Math.exp(-Math.max(0,d)/.005)*(.3+fein[o])+.8*streu)*rand*dicht;
  let mehl=ring;
  for(const [mx,neigung,von,bis] of finger){
   const lauf=clamp((z-von)/(bis-von),0,1),quer=Math.abs(x-mx-neigung*(z-von))+.0045*Math.max(0,1-lauf*6)**2;
   const spur=(z>von&&z<bis)*(1-brotStufe(.0036,.0052,quer));
   // Draußen ist das Mehl weggewischt und staut sich am Rand der Spur. Unter den Laib haben die Finger einen Schleier gezogen.
   mehl*=1-.96*spur;
   if(d>0)mehl+=.55*rand*(z>von&&z<bis)*Math.exp(-(((quer-.0068)/.0016)**2));
   else mehl+=.62*spur*brotStufe(0,.6,lauf)*brotStufe(0,.014,-d)*(.45+.85*korn[o]*fein[o])
  }
  let k=0;
  for(const [kx,kz,r,flach] of kruemel)k=Math.max(k,1-brotStufe(r*.7,r*1.15,Math.sqrt((x-kx)**2+((z-kz)*flach)**2)*(.8+.4*fein[o])));
  farbe[0]=255*clamp(mehl,0,1);farbe[1]=255*k;farbe[2]=255*clamp(ring,0,1)
 })
}
function mehlStoff(form){
 const m=new T.MeshStandardMaterial({map:mehlKarte(form),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,roughness:.93});
 m.map.anisotropy=small?2:6;m.userData.laibLiegt={value:1};
 // Zwischen 4 und 6 m blendet das Mehl aus. Sonst flimmert es, wenn seine Körner kleiner werden als ein Bildpunkt.
 m.onBeforeCompile=s=>{
  s.uniforms.laibLiegt=m.userData.laibLiegt;
  s.fragmentShader='uniform float laibLiegt;\n'+s.fragmentShader.replace('#include <map_fragment>',`
  vec3 spur=texture2D(map,vMapUv).rgb;float kruemel=spur.g*(1.-laibLiegt);
  diffuseColor.rgb=mix(vec3(.66,.565,.41),vec3(.42,.17,.045),smoothstep(0.,.25,kruemel));
  diffuseColor.a=max(.78*mix(spur.r,spur.b,laibLiegt),kruemel)*(1.-smoothstep(4.,6.,length(vViewPosition)));
  `)};
 m.customProgramCacheKey=()=>'brotmehl';return m
}
// Baut die Auslage im Rahmen des Stands. toene sind die fünfzehn gewürfelten Farben in der Reihenfolge j=-2 bis 2, k=-1 bis 1.
function brotAuslage(rahmen,toene){
 const stoff=new T.MeshStandardMaterial({...krustenKarten(),roughness:1,metalness:0,vertexColors:true}),wurzel=new T.Group();
 const buendel={positionen:[],normalen:[],uv:[],farben:[],indizes:[]},gruppen=[];
 const netz=(g,x=0,z=0,dreh=0)=>{
  const geo=new T.BufferGeometry();
  for(const [name,daten,n] of [['position',g.positionen,3],['normal',g.normalen,3],['uv',g.uv,2],['color',g.farben,3]])geo.setAttribute(name,new T.Float32BufferAttribute(daten,n));
  geo.setIndex(g.indizes);
  const m=new T.Mesh(geo,stoff);m.position.set(x,BROT_PLATTE,z);m.rotation.y=dreh;m.castShadow=m.receiveShadow=true;wurzel.add(m);return m
 };
 let besonderer;
 for(let j=-2;j<=2;j++)for(let k=-1;k<=1;k++){
  const form=laibForm(j,k),g=laibGitter(j,k,form.besonders,small),ton=C(toene[(j+2)*3+k+1]).lerp(C(0xc98a4a),.45),{x,z,dreh}=form;
  // Der gewürfelte Farbton färbt die Kruste nur leicht, bezogen auf die Mitte der drei Töne.
  const faktor=[ton.r/.555,ton.g/.255,ton.b/.071].map(v=>v**.55);
  g.farben=g.farben.map((v,i)=>v*faktor[i%3]);
  if(form.besonders){besonderer=netz(g,x,z,dreh);continue}
  const start=buendel.positionen.length/3,c=cos(dreh),s=sin(dreh);
  for(const [ziel,quelle,dx,dy] of [[buendel.positionen,g.positionen,x,z],[buendel.normalen,g.normalen,0,0]])
   for(let i=0;i<quelle.length;i+=3)ziel.push(quelle[i]*c+quelle[i+2]*s+dx,quelle[i+1],quelle[i+2]*c-quelle[i]*s+dy);
  for(const v of g.uv)buendel.uv.push(v);for(const v of g.farben)buendel.farben.push(v);
  gruppen.push([buendel.indizes.length,g.indizes.length]);
  for(const i of g.indizes)buendel.indizes.push(start+i)
 }
 const andere=netz(buendel);
 // Je Laib eine Gruppe. Mit einem einzigen Material zeichnet three.js weiter in einem Aufruf, brotLage() zählt daran die Plätze.
 for(const [von,zahl] of gruppen)andere.geometry.addGroup(von,zahl);
 const form=laibForm(0,1),mehl=new T.Mesh(new T.PlaneGeometry(...BROT_MEHL).rotateX(-pi/2),mehlStoff(form));
 mehl.position.set(form.x,BROT_PLATTE+.0006,form.z);mehl.receiveShadow=true;wurzel.add(mehl);
 wurzel.matrixAutoUpdate=false;wurzel.matrix.copy(rahmen);scene.add(wurzel);
 brotstandGebaut={andere,besonderer,mehl}
}
// Folgt allein der Auftragsstufe. Aufgerufen nach jedem Stufenwechsel im Gespräch und nach dem Laden eines Spielstands.
function zeigeLaib(stufe,stufen){
 if(!brotstandGebaut)return;
 const da=laibLiegt(stufe,stufen);
 brotstandGebaut.besonderer.visible=da;brotstandGebaut.mehl.material.userData.laibLiegt.value=+da
}
// Liest aus den gebauten Netzen, was am Stand liegt. Nur für die Testschnittstelle.
function brotLage(){
 const {andere,besonderer,mehl}=brotstandGebaut,plaetze=[],ecke=V(0,0,0),sichtbar=[andere,besonderer].filter(m=>m.visible);
 let tiefste=Infinity;
 for(const m of sichtbar){
  m.updateMatrix();const {index,attributes:{position},groups}=m.geometry;
  for(const {start,count} of groups.length?groups:[{start:0,count:index.count}]){
   const b=new T.Box3();
   for(let i=start;i<start+count;i++)b.expandByPoint(ecke.fromBufferAttribute(position,index.getX(i)).applyMatrix4(m.matrix));
   tiefste=Math.min(tiefste,b.min.y-BROT_PLATTE);b.getCenter(ecke);plaetze.push([Math.round(ecke.x/.44),Math.round(ecke.z/.28)])
  }
 }
 return {besonderer:besonderer.visible,abdruck:!mehl.material.userData.laibLiegt.value,plaetze,tiefste,dreiecke:[...sichtbar,mehl].reduce((n,m)=>n+m.geometry.index.count/3,0)}
}
export {BROT_PLATTE,brotAuslage,brotLage,laibForm,laibGitter,laibLiegt,zeigeLaib};
