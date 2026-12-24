'use strict';
// Haare, Brauen, Wimpern und Bärte aus einzelnen Strähnen, beim Laden gerechnet. Wichtige Namen: FRISUREN, frisur, gesichtshaar, haarstoff.
// Maße in Metern im Raum des Kopfes. `grund` ist die Stelle auf dem Durchschnittskopf in Millimetern: Grenzen gelten so für jedes Gesicht.
// Farbe linear. `art`: kolbe (bis zum Kinn geschnitten), kranz (Haarkranz um die Glatze), zurück (unter Haube und Tuch), krone (gescheitelt, Zopf ums Haupt), zoepfe (zwei hängende), knoten.
import './figurstoff.js';
import {T,V,clamp,cos,pi,sin,small,tau} from './welt.js';
import {trocken} from './luft.js';
const FRISUREN={
 agnes:{ansatz:52,art:'zurück',farbe:[.15,.08,.04],braue:[.13,.075,.04],dichte:.55},
 jakob:{art:'kolbe',farbe:[.115,.062,.032],lang:-52,hut:1,welle:.45,braue:[.10,.055,.03],dichte:1.25,bart:'voll',bartfarbe:[.105,.055,.028],grau:.08},
 konrad:{art:'kolbe',farbe:[.30,.28,.25],lang:-40,hut:1,braue:[.27,.25,.22],dichte:1.2,grau:.7,ansatz:70},
 elsbeth:{ansatz:52,art:'zurück',farbe:[.2,.17,.14],braue:[.17,.14,.11],grau:.5},
 veit:{art:'kolbe',farbe:[.15,.085,.04],lang:-66,hut:1,braue:[.12,.07,.033],dichte:1.1,welle:1},
 lene:{ansatz:52,art:'krone',farbe:[.155,.068,.03],braue:[.12,.06,.03]},
 maedchen:{ansatz:52,art:'zoepfe',farbe:[.36,.22,.105],braue:[.2,.12,.06],dichte:.7},
 bub:{art:'kolbe',farbe:[.2,.115,.055],lang:-34,braue:[.16,.09,.045],dichte:.75,welle:.8},
 apollonia:{ansatz:52,art:'zurück',farbe:[.17,.15,.13],braue:[.14,.10,.07],grau:.4},
 veltin:{art:'kolbe',farbe:[.055,.032,.02],lang:-62,hut:1,braue:[.055,.033,.02],bart:'spitz',bartfarbe:[.055,.032,.02],welle:.5},
 jodok:{art:'kranz',farbe:[.48,.46,.43],lang:-34,braue:[.33,.31,.28],grau:.9,ansatz:100},
 utz:{art:'kolbe',farbe:[.33,.31,.28],lang:-76,hut:1,braue:[.30,.28,.25],dichte:1.35,bart:'lang',bartfarbe:[.34,.32,.29],grau:.75,ansatz:72,welle:.7},
 caspar:{art:'kolbe',farbe:[.055,.034,.022],lang:-46,hut:1,braue:[.05,.03,.02],dichte:1.7,bart:'voll',bartfarbe:[.055,.033,.02]}
};
const haarzufall=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const weichstufe=(a,b,x)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q)};
// Vier Spalten: drei Strähnen, die zur Spitze hin ausdünnen, und eine geschlossene für Zöpfe und Einzelhaare. v läuft von der Wurzel zur Spitze.
const haarkarte=(()=>{
 const n=256,wurf=haarzufall(1520),c=document.createElement('canvas');c.width=c.height=n;
 const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#000';g.fillRect(0,0,n,n);
 // Je Spalte wenige Büschel mit Lücken dazwischen: Sie bleiben auch verkleinert als einzelne Strähnen erkennbar.
 const helle=new Float32Array(n);
 for(let k=0;k<3;k++)for(let b=0;b<6;b++){
  const von=k*64+3+b*10+3*wurf(),lang=n*(.62+.38*wurf()),zug=(wurf()-.5)*12,ton=.45+.55*wurf();
  for(let x=0;x<11;x++)helle[Math.min(n-1,Math.floor(von)+x-1)]=ton;
  for(let j=0;j<6;j++){
   const x=von+8*wurf(),ende=lang*(.72+.28*wurf());
   g.strokeStyle='#fff';g.lineWidth=1+1.3*wurf();
   g.beginPath();g.moveTo(x,-2);g.quadraticCurveTo(x+zug*.2,ende*.5,clamp(von+4+(x-von-4)*.35+zug,k*64+2,k*64+62),ende);g.stroke()
  }
 }
 const deckung=g.getImageData(0,0,n,n).data,ton=new Float32Array(n),daten=new Uint8Array(n*n*4);
 for(let x=0;x<n;x++)ton[x]=.62+.38*wurf();
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=(y*n+x)*4,w=ton[(x+Math.round(3*sin(y*.05)))&255]*(x<192?.55+.45*helle[x]:.9);
  daten[i]=daten[i+1]=daten[i+2]=255*clamp(w*1.05,0,1);daten[i+3]=x>=192?255:deckung[i]
 }
 const t=new T.DataTexture(daten,n,n);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
 t.wrapT=T.RepeatWrapping;t.anisotropy=small?2:6;t.needsUpdate=true;return t
})();
// Glanzstreifen quer zum Haar: Der Halbvektor steht senkrecht auf der Strähne, wo sie leuchtet. Je Licht gerechnet, damit Schatten gelten.
const HAARGLANZ=(teil=>{
 const alt='reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
 if(!teil.includes(alt))throw new Error('three.js: Zeile für den Glanz der Haare fehlt');
 return 'vec3 faser;\n'+teil.replace(alt,alt+`
 float quer=dot(faser,normalize(directLight.direction+geometryViewDir));
 reflectedLight.directSpecular+=directLight.color*pow(max(0.,1.-quer*quer),42.)*saturate(dot(geometryNormal,directLight.direction)*1.3+.25)*(material.diffuseColor*.22+.004);`)
})(T.ShaderChunk.lights_physical_pars_fragment);
function haarstoff(){
 const m=trocken(new T.MeshStandardMaterial({map:haarkarte,vertexColors:true,side:T.DoubleSide,roughness:.62,alphaTest:.05,alphaToCoverage:true}));
 m.customProgramCacheKey=()=>'haarstoff';
 m.onBeforeCompile=s=>{
  s.vertexShader='attribute vec3 strich;varying vec3 vStrich;\n'+s.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
  vec3 strichWelt=strich;
  #ifdef USE_INSTANCING
   strichWelt=mat3(instanceMatrix)*strichWelt;
  #endif
  vStrich=normalMatrix*strichWelt;`);
  // Haar ist von beiden Seiten gleich hell, deshalb zählt die Seite der Karte nicht.
  s.fragmentShader='varying vec3 vStrich;\n'+s.fragmentShader.replace('#include <lights_physical_pars_fragment>',HAARGLANZ).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
  normal=normalize(vNormal);faser=normalize(vStrich+normal*(sampledDiffuseColor.g-.4)*.5);`).replace('#include <alphatest_fragment>',`
  diffuseColor.a=clamp((diffuseColor.a-.42)/max(fwidth(diffuseColor.a),.02)+.5,0.,1.);
  #include <alphatest_fragment>`)
   // three.js setzt die Deckung undurchsichtiger Stoffe sonst auf 1, und die Kante bliebe hart.
   .replace('#include <opaque_fragment>',T.ShaderChunk.opaque_fragment.replace('diffuseColor.a = 1.0;',''))
 };
 return m
}
// Sammelt Bänder. Jeder Punkt merkt sich seine Haftstelle, damit Bart und Brauen der Mimik folgen.
class Haarnetz{
 constructor(){this.pos=[];this.nor=[];this.str=[];this.uv=[];this.rgb=[];this.idx=[];this.haft=[]}
 // weg: Punkte, aus: Normalen je Punkt, breite(t), ton(t) als Farbe, spalte 0 bis 3
 band(weg,aus,breite,farbe,spalte,haft,dach=.55){
  const n=weg.length-1,lauf=V(),quer=V(),nor=V(),von=this.pos.length/3;
  for(let j=0;j<=n;j++){
   lauf.subVectors(weg[Math.min(n,j+1)],weg[Math.max(0,j-1)]).normalize();
   quer.crossVectors(lauf,aus[j]).normalize();
   const t=j/n,w=breite(t)/2,f=farbe(t);
   for(const s of [-1,1]){
    this.pos.push(weg[j].x+quer.x*w*s,weg[j].y+quer.y*w*s,weg[j].z+quer.z*w*s);
    nor.copy(aus[j]).addScaledVector(quer,dach*s).normalize();
    this.nor.push(nor.x,nor.y,nor.z);this.str.push(lauf.x,lauf.y,lauf.z);
    this.uv.push((spalte+.5+.46*s)/4,t);this.rgb.push(f[0],f[1],f[2]);
    if(haft)this.haft.push(haft)
   }
   if(j){const k=von+j*2;this.idx.push(k-2,k-1,k,k,k-1,k+1)}
  }
 }
 geometrie(){
  const g=new T.BufferGeometry();
  for(const [key,data,k] of [['position',this.pos,3],['normal',this.nor,3],['strich',this.str,3],['uv',this.uv,2],['color',this.rgb,3]])g.setAttribute(key,new T.Float32BufferAttribute(data,k));
  g.setIndex(this.idx);return g
 }
}
// Zieht Wurzeln nach Fläche und Dichte. `dichte(x,y,z)` gilt auf dem Durchschnittskopf in Millimetern.
function wurzeln(kopf,anzahl,dichte,wurf){
 const {ort,normale,grund,haut}=kopf,summe=[0],drei=[],a=V(),b=V(),c=V();
 for(let j=0;j<haut.length;j+=3){
  const [A,B,D]=[haut[j]*3,haut[j+1]*3,haut[j+2]*3];
  const w=dichte((grund[A]+grund[B]+grund[D])/3,(grund[A+1]+grund[B+1]+grund[D+1])/3,(grund[A+2]+grund[B+2]+grund[D+2])/3);
  if(!(w>.01))continue;
  a.fromArray(ort,A);b.fromArray(ort,B).sub(a);c.fromArray(ort,D).sub(a);
  summe.push(summe.at(-1)+b.cross(c).length()*w);drei.push(haut[j],haut[j+1],haut[j+2])
 }
 const aus=[];
 for(let k=0;k<anzahl&&drei.length;k++){
  // Gleichmäßig verteilt statt gewürfelt, sonst klaffen Lücken.
  const ziel=(k+wurf())/anzahl*summe.at(-1);
  let lo=0,hi=summe.length-1;while(hi-lo>1){const m=lo+hi>>1;summe[m]<=ziel?lo=m:hi=m}
  const r=Math.sqrt(wurf()),s=wurf()*r,ecken=[drei[lo*3],drei[lo*3+1],drei[lo*3+2]],anteil=[1-r,r-s,s];
  const p=V(),n=V(),q=V();
  ecken.forEach((e,m)=>{p.addScaledVector(a.fromArray(ort,e*3),anteil[m]);n.addScaledVector(a.fromArray(normale,e*3),anteil[m]);q.addScaledVector(a.fromArray(grund,e*3),anteil[m])});
  aus.push({p,n:n.normalize(),q,ecken,anteil})
 }
 return aus
}
// Abstand der Kopfoberfläche von einem Punkt im Schädel je Richtung. Hält Strähnen außerhalb von Haut und Ohren.
function schaedelform(kopf){
 const breit=72,hoch=40,mitte=V(0,.012,-.012),r=new Float32Array(breit*hoch),q=V();
 const fach=v=>[(Math.atan2(v.x,v.z)/tau+.5)*breit,Math.acos(clamp(v.y/v.length(),-1,1))/pi*(hoch-1)];
 for(let i=0;i<kopf.ort.length;i+=3){
  if(kopf.ort[i+1]<-.135)continue;
  q.fromArray(kopf.ort,i).sub(mitte);const [x,y]=fach(q),k=Math.round(y)*breit+Math.round(x)%breit;r[k]=Math.max(r[k],q.length())
 }
 for(let lauf=0;lauf<8;lauf++){
  const alt=r.slice();
  for(let y=0;y<hoch;y++)for(let x=0;x<breit;x++)if(!alt[y*breit+x]){
   let s=0,n=0;
   for(let v=-1;v<2;v++)for(let u=-1;u<2;u++){const w=alt[clamp(y+v,0,hoch-1)*breit+(x+u+breit)%breit];if(w){s+=w;n++}}
   if(n)r[y*breit+x]=s/n
  }
 }
 return {mitte,schiebe(p,luft){
  q.subVectors(p,mitte);const [x,y]=fach(q),x0=Math.floor(x),y0=Math.min(hoch-2,Math.floor(y)),u=x-x0,v=y-y0;
  const w=(a,b)=>r[b*breit+(a+breit)%breit];
  const soll=(w(x0,y0)*(1-u)+w(x0+1,y0)*u)*(1-v)+(w(x0,y0+1)*(1-u)+w(x0+1,y0+1)*u)*v+luft,l=q.length();
  if(l<soll)p.copy(q.multiplyScalar(soll/l).add(mitte));
  return p
 }}
}
// Band, das rundum knapp über dem Haar anliegt.
function stirnband(kopf,unten,oben,neigung){
 const form=schaedelform(kopf),g=new T.CylinderGeometry(.09,.09,1,72,3,true),a=g.attributes.position,p=V();
 for(let i=0;i<a.count;i++){
  const t=a.getY(i)+.5;p.set(a.getX(i),0,a.getZ(i)*1.1).setLength(.05);p.y=unten+(oben-unten)*t-neigung*p.z/.05;
  form.schiebe(p,.006+.0012*sin(t*pi));a.setXYZ(i,p.x,p.y,p.z)
 }
 g.computeVertexNormals();return g
}
// Haaransatz in Millimetern, innen im Haar positiv. Gleiche Grenze wie in der gemalten Haut (werkstatt/figuren/haut.py).
function haaransatz(x,y,z,ansatz=58){
 const u=Math.abs(x),stirn=(y-(ansatz-.006*u*u))/5,seite=Math.min((u-(60-.6*clamp(58-ansatz,-10,10)+.1*clamp(y-5,-30,40)))*.9,(y+14)*.8)/5;
 const vorn=5*Math.log(Math.exp(clamp(stirn,-9,9))+Math.exp(clamp(seite,-9,9))),h=weichstufe(12,-6,z);
 return vorn*(1-h)+Math.min(y+78,20)*h
}
const amOhr=(x,y,z)=>Math.abs(x)>70&&y>-42&&y<28&&z>-24&&z<34;
// Ein Zopf aus drei verschlungenen Strängen entlang einer Kurve.
function zopf(netz,kurve,dicke,farbe,aussen,enden=false){
 const lang=kurve.getLength(),n=Math.round(lang/(small?.007:.0045)),rund=small?5:7;
 const rahmen=[];
 for(let j=0;j<=n;j++){
  const t=j/n,p=kurve.getPointAt(t),lauf=kurve.getTangentAt(t),hoch=aussen(p,t),quer=V().crossVectors(lauf,hoch).normalize();
  rahmen.push({p,lauf,quer,hoch:V().crossVectors(quer,lauf).normalize(),d:dicke*(enden?1-.45*t:1)*(enden&&t>.93?.6:1)})
 }
 for(let k=0;k<3;k++){
  const von=netz.pos.length/3,mitten=rahmen.map(({p,quer,hoch,d},j)=>{const w=j/n*lang/dicke*1.15+k*tau/3;return p.clone().addScaledVector(quer,.62*d*sin(w)).addScaledVector(hoch,.34*d*sin(2*w))});
  for(let j=0;j<=n;j++){
   const {quer,hoch,d}=rahmen[j],lauf=V().subVectors(mitten[Math.min(n,j+1)],mitten[Math.max(0,j-1)]).normalize();
   for(let r=0;r<=rund;r++){
    const a=r/rund*tau,nor=quer.clone().multiplyScalar(sin(a)).addScaledVector(hoch,cos(a)*.8).normalize(),p=mitten[j].clone().addScaledVector(nor,.5*d);
    netz.pos.push(p.x,p.y,p.z);netz.nor.push(nor.x,nor.y,nor.z);netz.str.push(lauf.x,lauf.y,lauf.z);netz.uv.push(.77+.21*r/rund,j/n*lang*12);
    const hell=.62+.5*clamp(nor.dot(hoch),0,1);netz.rgb.push(farbe[0]*hell,farbe[1]*hell,farbe[2]*hell);
    if(j&&r){const l=von+j*(rund+1)+r;netz.idx.push(l-rund-2,l-1,l,l-rund-2,l,l-rund-1)}
   }
  }
 }
}
// Geschlossene Lage dicht über der Kopfhaut. Sie füllt die Lücken zwischen den Strähnen, die Fasern laufen in deren Richtung.
function haarboden(netz,kopf,stil,mitteU,ton){
 const {ort,normale,grund,haut}=kopf,neu=new Map(),k=kopf.mass,quer=V(),lauf=V(),n=V();
 const innen=e=>!amOhr(grund[e*3],grund[e*3+1],grund[e*3+2])&&haaransatz(grund[e*3],grund[e*3+1],grund[e*3+2],stil.ansatz)>8&&!(stil.art==='kranz'&&grund[e*3+1]>40-.1*grund[e*3+2]);
 const ecke=e=>{
  if(neu.has(e))return neu.get(e);
  const i=e*3,nr=netz.pos.length/3;n.fromArray(normale,i);
  for(let q=0;q<3;q++)netz.pos.push(ort[i+q]+n.getComponent(q)*.0008*k);
  netz.nor.push(n.x,n.y,n.z);
  quer.fromArray(ort,i).sub(mitteU);lauf.copy(quer).addScaledVector(n,-quer.dot(n)).normalize();netz.str.push(lauf.x,lauf.y,lauf.z);
  // Ein Winkel um die Achse durch Wirbel oder Nacken. Gespiegelt, damit an der Naht nichts springt.
  const w=stil.scheitel?Math.atan2(Math.abs(quer.x),quer.y):Math.abs(Math.atan2(quer.x,quer.z));
  netz.uv.push(.77+.21*(w/pi),quer.length()/k*5);netz.rgb.push(...ton);
  neu.set(e,nr);return nr
 };
 for(let j=0;j<haut.length;j+=3)if(innen(haut[j])&&innen(haut[j+1])&&innen(haut[j+2]))netz.idx.push(ecke(haut[j]),ecke(haut[j+1]),ecke(haut[j+2]))
}
function frisur(kopf,stil){
 const netz=new Haarnetz(),wurf=haarzufall(77+stil.farbe[0]*1e5|0),form=schaedelform(kopf),k=kopf.mass,{art}=stil;
 const grau=[.42,.40,.37],mm=k*.001,wirbel=V(.006,.118,-.034).multiplyScalar(k),verdeckt=art==='zurück',nacken=V(0,verdeckt?.014:-.034,-.108).multiplyScalar(k);
 const offen=art==='kolbe'||art==='kranz',gescheitelt=art==='krone'||art==='zoepfe'||art==='knoten'||verdeckt;
 haarboden(netz,kopf,{...stil,scheitel:gescheitelt},gescheitelt?nacken:wirbel,stil.farbe.map(w=>w*(gescheitelt?1.05:.8)));
 const dichte=(x,y,z)=>{
  if(amOhr(x,y,z)||haaransatz(x,y,z,stil.ansatz)<1.5)return 0;
  if(art==='kranz'&&y>46-.1*z)return 0;
  if(stil.hut&&y>66)return 0;
  // Unter Haube und Tuch ist nur das Haar am Gesicht zu sehen. Es liegt eng an und zieht vom Scheitel über das Ohr nach hinten.
  if(verdeckt&&(z<-20||y<2))return 0;
  // Am Ansatz dichter, dort sieht man zwischen die Strähnen.
  return 1+(stil.hut?2.5*weichstufe(20,34,y)*weichstufe(54,66,Math.abs(x)):0)+3*weichstufe(16,3,haaransatz(x,y,z,stil.ansatz))+(gescheitelt?2.5*weichstufe(38,8,Math.abs(x))*weichstufe(70,95,y):0)
 };
 const zahl=Math.round({kolbe:stil.hut?600:820,kranz:400,zurück:560,krone:980,zoepfe:980,knoten:980}[art]*(small?.55:1)),weit=small?1.45:1;
 for(const {p,n,q} of wurzeln(kopf,zahl,dichte,wurf)){
  const lage=wurf(),fein=(gescheitelt?1:.6*weichstufe(0,20,q.z))*weichstufe(20,5,haaransatz(q.x,q.y,q.z,stil.ansatz)),luft=(verdeckt?.7+1.3*lage:gescheitelt?1+3*lage:(stil.hut&&q.y>34?1.2:2)+(stil.hut?4:6.5)*lage)*mm;
  const weg=[],aus=[],d=V(),fluss=V(),aussen=V(),a=p.clone(),phase=wurf()*tau,eigen=.86+.28*wurf(),seite=Math.sign(p.x+(wurf()-.5)*.002)||1;
  const schritt=(small?11:8)*mm,laenge=gescheitelt?.22*k:.26*k;
  form.schiebe(a,-.0008);
  let gelaufen=0;
  const fliesse=()=>{
   if(offen){
    // Vom Wirbel aus über die Rundung des Kopfes, unterhalb der Schläfen fällt es senkrecht.
    aussen.subVectors(a,form.mitte).normalize();fluss.subVectors(a,wirbel);fluss.addScaledVector(aussen,-fluss.dot(aussen)).normalize();
    const fall=weichstufe(.085,.035,a.y/k);fluss.x*=1-.8*fall;fluss.z*=1-.8*fall;fluss.y-=1.6*fall;
    const vorn=weichstufe(.02,.07,a.z/k)*weichstufe(.05,.03,Math.abs(a.x)/k);
    // An der Schläfe nach hinten gekämmt, sonst hängt das Haar wie ein Vorhang vor der Wange.
    if(stil.hut)fluss.z-=.9*weichstufe(.015,.04,a.z/k)*weichstufe(.045,.06,Math.abs(a.x)/k);
    fluss.y-=.2;fluss.x+=.4*(1-vorn)*seite*weichstufe(.02,.05,a.z/k);
    if(stil.welle)fluss.x+=stil.welle*.35*sin(gelaufen/k*95+phase*.4),fluss.z+=stil.welle*.4*cos(gelaufen/k*95+phase*.4)
   }
   else{fluss.subVectors(nacken,a);const nah=fluss.length();fluss.normalize();fluss.x+=seite*.9*weichstufe(.05,.14,nah/k)*weichstufe(.02,.10,a.y/k);fluss.y+=.05}
   return fluss.normalize()
  };
  d.copy(fliesse()).addScaledVector(n,offen?.25:.05).normalize();
  for(let j=0;j<40;j++){
   weg.push(a.clone());aus.push(V().subVectors(a,form.mitte).normalize());
   d.multiplyScalar(.45).addScaledVector(fliesse(),.55).normalize();
   a.addScaledVector(d,schritt);gelaufen+=schritt;form.schiebe(a,luft*weichstufe(0,(offen?.025:gescheitelt?.012:.05)*k,gelaufen));
   const x=a.x/mm,y=a.y/mm,z=a.z/mm;
   if(gelaufen>laenge*eigen||stil.hut&&y<12&&z<14&&amOhr(x,y,z))break;
   if(offen){
    const vorn=weichstufe(...(stil.hut?[76,64]:[52,30]),Math.abs(x))*weichstufe(...(stil.hut?[22,40]:[40,62]),z),grenze=(stil.hut?54:44)*vorn+(stil.lang+18*weichstufe(-30,-90,z)*-.6)*(1-vorn);
    if(y<grenze+(wurf()-.5)*9)break
   }else if(gescheitelt&&a.distanceTo(nacken)<.02*k)break
  }
  if(weg.length<3)continue;
  const g=(stil.grau||0)*wurf(),h=.72+.56*wurf(),f=stil.farbe.map((w,m)=>(w+(grau[m]-w)*g)*h),dunkel=(gescheitelt?.7:.5)+(gescheitelt?.35:.55)*lage;
  const w=(offen?5.4:4.6)*(1-.55*fein)*mm*weit*(.75+.5*wurf());
  netz.band(weg,aus,t=>w*T.MathUtils.lerp(gescheitelt?.75-.67*fein:.22-.14*fein,1,weichstufe(0,.35,t))*(1-.7*weichstufe(.5,1,t)),t=>f.map(c=>1.22*c*dunkel*((gescheitelt?.9:.6)+(gescheitelt?.1:.4)*weichstufe(0,.3,t))*(1+.18*weichstufe(.5,1,t))),Math.floor(wurf()*3))
 }
 const nachAussen=p=>V().subVectors(p,form.mitte).normalize(),heller=stil.farbe.map(w=>w*1.12);
 if(art==='krone'){
  const punkte=[];
  for(let j=0;j<16;j++){const w=j/16*tau;punkte.push(form.schiebe(V(.05*sin(w),.082+.022*cos(w),-.012+.06*cos(w)).multiplyScalar(k),.0035))}
  zopf(netz,new T.CatmullRomCurve3(punkte,true),.0135*k,heller,nachAussen)
 }
 if(art==='zoepfe'){
  for(const s of [-1,1]){
   const kurve=new T.CatmullRomCurve3([[.05,-.03,-.075],[.072,-.062,-.05],[.082,-.105,-.012],[.083,-.155,.03],[.078,-.205,.05]].map(([x,y,z])=>V(x*s,y,z).multiplyScalar(k)));
   zopf(netz,kurve,.0125*k,heller,(p,t)=>V(s,.1,.6).normalize(),true)
  }
 }
 if(art==='knoten'||art==='krone'){
  const punkte=[];
  for(let j=0;j<=22;j++){const w=j/22*tau*2,r=(art==='krone'?.015:.021)*(1-.5*j/22);punkte.push(V(r*sin(w),-.026+r*cos(w)*1.05,-.112-.017*j/22).multiplyScalar(k))}
  zopf(netz,new T.CatmullRomCurve3(punkte),.013*k,heller,()=>V(0,.1,-1).normalize())
 }
 return netz.geometrie()
}
// Dichte des Barts auf dem Durchschnittskopf, wie gemalt.
function bartfeld(art){
 const zug=(u,a,b)=>{let j=1;while(j<a.length-1&&u>a[j])j++;return b[j-1]+(b[j]-b[j-1])*clamp((u-a[j-1])/(a[j]-a[j-1]),0,1)};
 return (x,y,z)=>{
  const u=Math.abs(x);if(z<-10||y<-124)return 0;
  const schnurr=weichstufe(-65,-61,y+.3*u)*weichstufe(-46,-50.5,y+.24*u)*weichstufe(35,29,u)*(1-.6*Math.exp(-((u/2.2)**2)))*weichstufe(20,50,z);
  const fleck=Math.exp(-((x/6)**2)-((y+82)/5.5)**2);
  const voll=art==='spitz'?clamp(Math.exp(-((x/18)**2)-((y+98)/20)**2)*1.5,0,1):weichstufe(10,-9,y+zug(u,[0,22,36,58,72],[80,78,57,28,6]))*weichstufe(80,72,u)*weichstufe(-12,6,z);
  return clamp(voll+schnurr*1.3+fleck,0,1)
 }
}
// Brauen, Wimpern und Bart in einem Netz. `mimik` verschiebt jeden Punkt mit seiner Haftstelle.
function gesichtshaar(kopf,stil,mimik){
 const netz=new Haarnetz(),wurf=haarzufall(909+stil.braue[0]*1e5|0),k=kopf.mass,mm=.001*k,grau=[.42,.40,.37];
 const faerbe=(ton,anteil=stil.grau||0)=>{const g=anteil*wurf(),h=.7+.6*wurf();return ton.map((w,m)=>(w+(grau[m]-w)*g)*h)};
 const braue=(x,y,z)=>{
  const u=Math.abs(x);if(z<30||u<10||u>56)return 0;
  const mitte=15.2+5.2*sin(clamp((u-12)/40,0,1)*pi*.82)-2.6*weichstufe(38,54,u),weite=u<16?3+.9*(u-11)/5:u<34?3.9-.8*(u-16)/18:3.1-2*(u-34)/20;
  return Math.exp(-(Math.abs((y-mitte)/weite)**3))*weichstufe(10,15,u)*weichstufe(56,47,u)
 };
 const haar=(p,richtung,n,lang,dick,ton,haft,bogen,teile=3)=>{
  const weg=[],aus=[];
  for(let j=0;j<=teile;j++){const t=j/teile;weg.push(p.clone().addScaledVector(richtung,lang*t).addScaledVector(bogen,lang*t*t));aus.push(n)}
  netz.band(weg,aus,t=>dick*(1-.85*t*t),()=>ton,3,haft,.2)
 };
 for(const w of wurzeln(kopf,Math.round(560*(stil.dichte||1)*(small?.6:1)),braue,wurf)){
  const u=Math.abs(w.q.x),s=Math.sign(w.q.x),hoch=clamp(.95-(u-11)/32,-.35,.95)-.12*(w.q.y-18);
  const r=V(s*(.4+.55*weichstufe(11,22,u))+.24*(wurf()-.5),hoch+.3*(wurf()-.5),0);r.addScaledVector(w.n,-r.dot(w.n)).normalize().addScaledVector(w.n,.16).normalize();
  haar(w.p,r,w.n,(5+3.6*wurf())*mm,(.34+.2*wurf())*mm*(small?1.3:1),faerbe(stil.braue).map((c,m)=>c*1.25+[.03,.016,.01][m]),w,w.n.clone().multiplyScalar(-.13))
 }
 // Wimpern sitzen auf der Lidkante, oben lang und geschwungen. Beim Lidschlag kippen sie mit nach unten.
 const dunkel=stil.braue.map(w=>w*.35+.004);
 kopf.lidrand.forEach((rand,seite)=>{
  const s=seite?-1:1,mitte=V(kopf.auge[0]*s,kopf.auge[1],kopf.auge[2]),punkte=rand.map(e=>V().fromArray(kopf.ort,e*3)),n=rand.length;
  for(let j=0,m=small?64:104;j<m;j++){
   const f=(j+.6*wurf())/m*n,a=Math.floor(f)%n,b=(a+1)%n,t=f%1,p=punkte[a].clone().lerp(punkte[b],t),aus=p.clone().sub(mitte).normalize();
   const quer=(p.x-mitte.x)*s/(.0145*k),oben=aus.y>.12-.1*quer;
   if(Math.abs(quer)>.93||!oben&&j%2)continue;
   const r=aus.clone();r.x+=s*.55*quer;r.y+=oben?.18:-.5;r.normalize();
   haar(p,r,V(0,oben?1:-1,.6).normalize(),(oben?6.4+2.2*quer+1.4*wurf():3.6+wurf())*mm,(oben?.3:.19)*mm*(small?1.4:1),dunkel,
    {ecken:[rand[a],rand[b],rand[b]],anteil:[1-t,t,0],kippe:oben?-1.15:0},V(0,oben?.55:.12,0),4)
  }
 });
 if(stil.bart){
  const lang=stil.bart==='lang',spitz=stil.bart==='spitz',n=Math.round((lang?900:spitz?700:2300)*(small?.55:1.6));
  const feld=bartfeld(stil.bart);
  for(const w of wurzeln(kopf,n,feld,wurf)){
   // Zum Rand hin kürzer, dazu Büschel, die gemeinsam wachsen und in eine Richtung fallen.
   const dicht=clamp(feld(w.q.x,w.q.y,w.q.z),0,1),busch=sin(w.q.x*.31+w.q.y*.17)*cos(w.q.y*.23-w.q.x*.11)+.6*sin(w.q.x*.13-w.q.y*.37);
   if(dicht<.13)continue;
   const kurz=(.3+.7*dicht*dicht)*(1+.22*busch);
   const u=Math.abs(w.q.x),s=Math.sign(w.q.x),lippe=u<36&&w.q.z>40&&w.q.y>-68-.35*u,wange=weichstufe(34,66,u);
   const l=(lippe?(lang?26:11)*(.75+.5*wurf()):lang?(54+58*wurf())*(1-.62*wange):spitz?17+27*wurf()*weichstufe(20,2,u):(10+21*wurf()**1.6)*(1-.35*wange)*kurz)*mm;
   const weg=[],aus=[],a=w.p.clone().addScaledVector(w.n,-.6*mm),d=w.n.clone().multiplyScalar(lippe?.12:.5).add(V(s*(lippe?.95:.06)+(lippe?0:.3*busch+.25*(wurf()-.5)),lippe?-.3-.2*wurf():-.85,.1)).normalize(),teile=lang?7:4,phase=wurf()*tau;
   for(let j=0;j<=teile;j++){
    weg.push(a.clone());aus.push(V(w.n.x,w.n.y*.4+.1,Math.max(.25,w.n.z)).normalize());
    d.y-=lippe?.22:.2;if(!lippe)d.x-=a.x/k*(lang?3.2:spitz?6:1.4);d.x+=(lang?.16:.13)*sin(j*1.5+phase);if(lang)d.z-=.05;
    d.normalize();a.addScaledVector(d,l/teile);
    // Der Schnurrbart endet an der Oberlippe.
    if(lippe&&!lang&&u<27)a.y=Math.max(a.y,w.p.y-Math.max(.4,w.q.y+63.5-.12*u)*mm)
   }
   const ton=faerbe(stil.bartfarbe,(stil.grau||0)*.6),tief=.5+.75*wurf()**1.5,breit=(lippe?2:lang?3.6:1.45)*mm*(small?1.6:1)*(.75+.5*wurf())*(.3+.7*dicht);
   netz.band(weg,aus,t=>breit*(.3+.7*weichstufe(0,.4,t))*(1-.85*weichstufe(.25,1,t)),t=>ton.map(c=>1.5*c*tief*(.92+.12*t)),Math.floor(wurf()*3),w,.4)
  }
 }
 const g=netz.geometrie();
 if(mimik){
  g.morphTargetsRelative=true;
  g.morphAttributes.position=mimik.map(({name,weg})=>{
   const aus=new Float32Array(netz.pos.length);
   netz.haft.forEach(({ecken,anteil,kippe},i)=>{
    for(let q=0;q<3;q++)for(let m=0;m<3;m++)aus[i*3+q]+=weg[ecken[m]*3+q]*anteil[m];
    if(kippe&&name==='lid'){const t=netz.uv[i*2+1];aus[i*3+1]+=kippe*t*.0085*k;aus[i*3+2]+=.001*t*k}
   });
   return new T.BufferAttribute(aus,3)
  })
 }
 return g
}
export {FRISUREN,frisur,gesichtshaar,haarstoff,haarzufall,stirnband};
