'use strict';
// Zweite Lage der Dorfdinge: Höfe, Zäune am Weg, Gerümpel in Lücken, Pflaster und Kraut am Fuß der Häuser, Trampelpfade. Wichtige Namen: haustuerWege, verdichte.
// haustuerWege() hält zuerst den Weg jeder Haustür frei. verdichte() läuft am Ende von stelleDinge() (dinge.js) und nimmt nur, was dort noch frei ist. Eigener Zufall, die gemeinsame Folge bleibt unberührt.
import {clamp,cos,dist,mask,maskCtx,onRoad,pi,roads,sin,tuerPlaetze} from './welt.js';
import {spurBoden} from './details.js';
import {landmarks} from './ort.js';
import {HOEFE,HUEHNERHOEFE,LUECKEN,VOR_ORT,VOR_ZAUN} from './dinge.js';
import {inDerWelt} from './kollision.js';
import {einzelbau,inHauswand} from './siedlung.js';
import {waterAt} from './alltag.js';
const ZAUN={staketenzaun:2.44,staketenzaun_alt:2.44,flechtzaun_bewachsen:1.95,flechtzaun:1.95,trockenmauer:2.16,stangenzaun:2.7};
const SAUM=['saum_nessel','saum_gras','saum_klette','saum_gras','saum_malve','saum_nessel'];
// Gehört nicht vor die Haustür: Das steht abseits der Wege.
const HINTERHOF=['abort','koben','heutrocknen'];
// Der Markt gehört seinen Ständen und dem Gedränge davor. Nur an den Hauswänden ringsum darf etwas stehen.
const imMarkt=(x,z)=>((x+36)/21)**2+((z+17)/15)**2<1;
const wuerfel=saat=>{const zufall=()=>{saat=(Math.imul(saat,1664525)+1013904223)>>>0;return saat/4294967296};return {zufall,von:(a,b)=>a+(b-a)*zufall()}};
// Beide in Feldern von 10 m. Gefragt wird nach Wänden bis 20 m und Wegen bis 30 m, weiter weg gilt als unendlich weit.
const nachbarn=(liste,weit,kasten)=>{
 const felder=new Map();
 for(const o of liste){const [x0,x1,z0,z1]=kasten(o);for(let i=Math.floor((x0-weit)/10);i<=(x1+weit)/10;i++)for(let j=Math.floor((z0-weit)/10);j<=(z1+weit)/10;j++){const k=i*4096+j;if(!felder.has(k))felder.set(k,[]);felder.get(k).push(o)}}
 return (x,z)=>felder.get(Math.floor(x/10)*4096+Math.floor(z/10))||[]
};
// Ein begangener Fleck: Die Wiese weicht festem Boden. Die Karte kennt ground() und wiese().
const tritt=(x,z,r,kraft)=>{const g=maskCtx.createRadialGradient(x,z,0,x,z,r);g.addColorStop(0,`rgba(255,255,255,${kraft})`);g.addColorStop(.55,`rgba(255,255,255,${kraft*.7})`);g.addColorStop(1,'rgba(255,255,255,0)');maskCtx.fillStyle=g;maskCtx.beginPath();maskCtx.arc(x,z,r,0,7);maskCtx.fill()};
// Antwortet mit [Abstand vom Rand, x, z, Breite] des nächsten Wegs.
function wegSuche(){
 const wege=[];for(const [,breit,pts] of roads)for(let i=1;i<pts.length;i++)wege.push([...pts[i-1],...pts[i],breit]);
 const wegeBei=nachbarn(wege,30,([a,b,u,v,w])=>[Math.min(a,u)-w/2,Math.max(a,u)+w/2,Math.min(b,v)-w/2,Math.max(b,v)+w/2]);
 return (x,z)=>{let best=[Infinity,0,0,3];for(const [a,b,u,v,w] of wegeBei(x,z)){const dx=u-a,dz=v-b,q=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1),X=a+q*dx,Z=b+q*dz,d=dist(x-X,z-Z)-w/2;if(d<best[0])best=[d,X,Z,w]}return best};
}
// Merkt sich Stellen und sagt, ob schon eine näher als r liegt. r höchstens 10 m.
function abstand(){
 const felder=new Map(),k=(i,j)=>i*4096+j,f=v=>Math.floor(v/10);
 return {
  merke(x,z){const n=k(f(x),f(z));if(!felder.has(n))felder.set(n,[]);felder.get(n).push([x,z])},
  nah(x,z,r){for(let i=f(x)-1;i<=f(x)+1;i++)for(let j=f(z)-1;j<=f(z)+1;j++)for(const [a,b] of felder.get(k(i,j))||[])if((a-x)**2+(b-z)**2<r*r)return true;return false}
 }
}
// Kürzester freier Weg von einer Tür zur Straße als Liste von Punkten: gerade, wenn nichts steht, sonst über ein Gitter mit Feldern von h Metern.
function wegVonDerTuer(x,z,zumWeg,belegt,rad=.42,h=.5){
 const [d,u,v]=zumWeg(x,z);if(d<.3||d>30)return [];
 const zu=(a,b)=>!inDerWelt(a,b)||belegt(a,b,rad),n=Math.ceil(dist(u-x,v-z)/.3);
 let gerade=true;for(let i=2;i<n&&gerade;i++)gerade=!zu(x+(u-x)*i/n,z+(v-z)*i/n);
 if(gerade)return [[x,z],[u,v]];
 const B=141,her=new Int32Array(B*B).fill(-1),mitte=70*B+70,offen=[mitte];her[mitte]=mitte;
 for(let q=0;q<offen.length;q++){
  const k=offen[q],i=k%B,j=(k-i)/B,a=x+(i-70)*h,b=z+(j-70)*h;
  if(zumWeg(a,b)[0]<0){
   const weg=[[a,b]];for(let m=k;m!==mitte;){m=her[m];weg.push([x+(m%B-70)*h,z+(Math.floor(m/B)-70)*h])}
   // Jeden zweiten Knick auslassen macht aus Treppen Schrägen.
   return weg.reverse().filter((_,m)=>m%2===0||m===weg.length-1)
  }
  for(const [p,r] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const I=i+p,J=j+r,m=J*B+I;if(I<0||J<0||I>=B||J>=B||her[m]>=0)continue;
   if(dist(I-70,J-70)>2&&zu(x+(I-70)*h,z+(J-70)*h)){her[m]=k;continue}
   her[m]=k;offen.push(m)
  }
 }
 // Führt nur ein enger Durchgang hinaus, zählt auch der.
 return h>.4?wegVonDerTuer(x,z,zumWeg,belegt,.29,.35):[]
}
// Läuft vor allem anderen, was gestellt wird.
function haustuerWege({ziele,zumWeg,belegt,sperreStreifen}){
 const {von}=wuerfel(977);
 // Von jeder Haustür und jedem der `ziele` führt ein ausgetretener Pfad zum Weg, wo nötig um Häuser und Dinge herum. Auf ihm bleibt es frei.
 for(const [x,z] of [...tuerPlaetze,...ziele]){
  const punkte=wegVonDerTuer(x,z,zumWeg,belegt);
  for(let i=1;i<punkte.length;i++){
   const [a,b]=punkte[i-1],[u,v]=punkte[i],n=Math.ceil(dist(u-a,v-b)/.45);
   sperreStreifen(a,b,u,v,.6);
   for(let k=0;k<=n;k++)tritt(a+(u-a)*k/n+von(-.12,.12),b+(v-b)*k/n+von(-.12,.12),.75*von(.8,1.2),.5)
  }
 }
}
function verdichte({szene,setze,frei,belegt,zumWeg,dingFlaeche,footprints,freiKreise}){
 // Um die Höfe der Hühner bleibt es weiter frei: Sie suchen sich ihren Platz selbst (hofraum() in bewohner.js).
 freiKreise.push(...HUEHNERHOEFE.map(([x,z,r])=>[x,z,r+3.5]));
 const {zufall,von}=wuerfel(15200),nimm=l=>l[Math.floor(zufall()*l.length)];
 // Alle Hauswände [x, z, Richtung nach außen, Länge].
 const waende=[];
 for(const [x,z,a,w,d] of footprints)for(let k=0;k<4;k++){const b=a+k*pi/2,tief=(k%2?w:d)/2+.09;waende.push({x:x+tief*sin(b),z:z+tief*cos(b),a:b,l:k%2?d:w,kern:true})}
 for(const [id,,,p] of KAT.buildings){
  if(einzelbau.has(id))continue;
  let flaeche=0;for(let i=0;i<p.length;i++){const [a,b]=p[i],[c,d]=p[(i+1)%p.length];flaeche+=a*d-b*c}
  const sinn=flaeche>0?1:-1;
  for(let i=0;i<p.length;i++){const [a,b]=p[i],[c,d]=p[(i+1)%p.length],l=dist(c-a,d-b);if(l>1.3)waende.push({x:(a+c)/2,z:(b+d)/2,a:Math.atan2((d-b)/l*sinn,-(c-a)/l*sinn),l})}
 }
 for(const w of waende){w.c=cos(w.a);w.s=sin(w.a)}

 const waendeBei=nachbarn(waende,20,w=>{const u=Math.abs(w.c)*w.l/2,v=Math.abs(w.s)*w.l/2;return [w.x-u,w.x+u,w.z-v,w.z+v]});

 const zurWand=(x,z)=>{let nah=Infinity,a=0;for(const w of waendeBei(x,z)){const dx=x-w.x,dz=z-w.z,u=clamp(dx*w.c-dz*w.s,-w.l/2,w.l/2),p=dx-u*w.c,q=dz+u*w.s,d=p*p+q*q;if(d<nah){nah=d;a=w.a}}return [Math.sqrt(nah),a]};
 // Raster über das Dorf in gemischter Reihenfolge, jede Stelle leicht verrückt.
 function stellen(schritt){
  const l=[];for(let x=-250;x<250;x+=schritt)for(let z=-170;z<290;z+=schritt)l.push([x+von(0,schritt),z+von(0,schritt)]);
  for(let i=l.length-1;i>0;i--){const k=Math.floor(zufall()*(i+1));[l[i],l[k]]=[l[k],l[i]]}
  return l.filter(([x,z])=>inDerWelt(x,z)&&(!imMarkt(x,z)||zurWand(x,z)[0]<5))
 }
 const zahl={},seltenste=(liste,n)=>[...new Set(liste)].map(k=>[k,(zahl[k]||0)+zufall()*3]).sort((a,b)=>a[1]-b[1]).slice(0,n).map(e=>e[0]);
 // Höfe: Rückseite zum Haus, Öffnung zum Weg.
 const hoefe=abstand();
 for(const [x,z] of stellen(4)){
  const vorOrt=landmarks.some(l=>dist(l[3]-x,l[4]-z)<24);
  if(hoefe.nah(x,z,vorOrt?5.5:9))continue;
  const [weg,wx,wz]=zumWeg(x,z);if(weg<1.6||weg>26)continue;
  const [wand,a]=zurWand(x,z);if(wand<1.2||wand>17)continue;
  const zumW=Math.atan2(wx-x,wz-z),drehung=a+Math.round((zumW-a)/(pi/2))*pi/2;
  for(const k of seltenste(vorOrt?VOR_ORT:HOEFE.filter(k=>weg>5.5||!HINTERHOF.includes(k)),4))if(szene(k,x,z,drehung,zufall()<.5?1:-1,k.endsWith('garten'),.3)){hoefe.merke(x,z);zahl[k]=(zahl[k]||0)+1;tritt(x+1.6*sin(drehung),z+1.6*cos(drehung),3.4,.5);break}
 }
 // Zäune und Mauern begleiten die Wege, mit Lücken zum Hindurchgehen. Davor lehnt Gerät, am Fuß wächst Kraut.
 for(const [,breit,pts] of roads)for(const seite of [-1,1]){
  let art=nimm(Object.keys(ZAUN)),rest=von(0,3);
  for(let i=1;i<pts.length;i++){
   const [a,b]=pts[i-1],[u,v]=pts[i],l=dist(u-a,v-b),dx=(u-a)/l,dz=(v-b)/l,nx=-dz*seite,nz=dx*seite,dreh=Math.atan2(-nx,-nz);
   let s=rest;
   while(s<l){
    const abstand=Math.max(breit*.5-.1,breit*.235+.82)+von(.35,1.25)+.2,ort=t=>[a+dx*t+nx*abstand,b+dz*t+nz*abstand],[mx,mz]=ort(s);
    if(!inDerWelt(mx,mz)||imMarkt(mx,mz)||landmarks.some(l=>dist(l[3]-mx,l[4]-mz)<14)){s+=4;continue}
    if(zufall()<.35)art=nimm(Object.keys(ZAUN));
    const lang=ZAUN[art],n=3+Math.floor(zufall()*3),zug=[];let stand=0;
    for(let k=0;k<n&&s+lang<l+1;k++,s+=lang){const [x,z]=ort(s+lang/2),f=dingFlaeche(art,x,z,dreh);if(frei(f,.06))zug.push([x,z,f]);else if(zug.length)break}
    // Ein einzelnes Feld wäre kein Zaun.
    if(zug.length>1)for(const [x,z,f] of zug){
     setze(art,x,z,dreh,null,f,'wegzaun');stand++;
     for(const e of [-.3,.3])if(zufall()<.6)kraut(nimm(SAUM),x+cos(dreh)*lang*e-nx*.28,z-sin(dreh)*lang*e-nz*.28,dreh);
     if(zufall()<.5){const [k]=seltenste(VOR_ZAUN,1),q=von(-.5,.5);if(szene(k,x-nx*.2+cos(dreh)*q,z-nz*.2-sin(dreh)*q,dreh,zufall()<.5?1:-1))zahl[k]=(zahl[k]||0)+1}
    }
    if(!stand&&zufall()<.6){const [x,z]=ort(s);kraut(nimm(SAUM),x,z,dreh)}
    s+=stand?von(1.7,3.6):von(.6,1.6)
   }
   rest=Math.max(0,s-l)
  }
 }
 for(const [,breit,pts] of roads)if(breit>2.6)for(let i=1;i<pts.length;i++)spurBoden(...pts[i-1],...pts[i],.2);
 // Rossäpfel, Halme und Steinchen auf den Wegen, zu flach zum Stolpern.
 for(const [,breit,pts] of roads)for(let i=1;i<pts.length;i++){
  const [a,b]=pts[i-1],[u,v]=pts[i],l=dist(u-a,v-b);
  for(let s=von(0,4);s<l;s+=von(4,10)){const q=von(-.45,.45)*breit,x=a+(u-a)*s/l-(v-b)/l*q,z=b+(v-b)*s/l+(u-a)/l*q;if(inDerWelt(x,z)&&!inHauswand(x,z)&&!imMarkt(x,z)){const w=von(0,7);setze('wegkram',x,z,w,null,dingFlaeche('wegkram',x,z,w),'wegkram')}}
 }
 // Lücken: Kleineres, wo zwischen Haus und Weg noch Leere ist.
 const klein=abstand();
 for(const [x,z] of stellen(2)){
  if(klein.nah(x,z,3.4))continue;
  const [weg]=zumWeg(x,z);if(weg<.9||weg>30||belegt(x,z,.3))continue;
  const [wand,a]=zurWand(x,z);if(wand<.8||wand>15&&weg>9)continue;
  const karg=landmarks.some(l=>dist(l[3]-x,l[4]-z)<24)?['heuklein','reisighaufen','erbsenreihe','kohlreihe']:[];
  for(const k of seltenste(LUECKEN.filter(k=>!karg.includes(k)),3))if(szene(k,x,z,a+nimm([0,0,pi/2,-pi/2,pi])+von(-.15,.15),zufall()<.5?1:-1,false,.22)){klein.merke(x,z);zahl[k]=(zahl[k]||0)+1;tritt(x+.5*sin(a),z+.5*cos(a),2,.4);break}
 }
 // Fuß der Häuser: Traufpflaster in Stücken, darüber Kraut, wo nichts steht.
 function kraut(ding,x,z,a){
  const f=dingFlaeche(ding,x,z,a);if(onRoad(x,z,.3)||!frei(f,-.13))return false;
  setze(ding,x,z,a,null,f,'saum');return true
 }
 for(const w of waende){
  const c=cos(w.a),s=sin(w.a),n=Math.floor((w.l+.1)/1.22),gepflegt=zufall();
  for(let i=0;i<n;i++){
   const u=(i-(n-1)/2)*w.l/n,x=w.x+u*c+.4*s,z=w.z-u*s+.4*c,vorn=[w.x+u*c+.85*s,w.z-u*s+.85*c];
   if(!inDerWelt(x,z)||onRoad(x,z,.2)||inHauswand(x,z)||inHauswand(...vorn)||x<-90&&z>70&&waterAt(x,z)[2]<1.5)continue;
   tritt(x+.25*s,z+.25*c,.95,.6);
   if(gepflegt>.22&&zufall()<.86){const k=gepflegt>.6?'traufpflaster':'traufpflaster_lose',a=w.a+(zufall()-.5)*.06;setze(k,x,z,a,null,dingFlaeche(k,x,z,a),'traufe')}
   if(zufall()<.62)kraut(nimm(SAUM),x-.17*s+von(-.2,.2)*c,z-.17*c-von(-.2,.2)*s,w.a)
  }
 }
 // Einzelne Stauden auf den Wiesenstücken dazwischen.
 for(const [x,z] of stellen(2.4))if(zufall()<.34&&(zurWand(x,z)[0]<13||zumWeg(x,z)[0]<8))kraut(nimm(SAUM),x,z,von(0,7));
 mask.needsUpdate=true
}
export {haustuerWege,verdichte,wegSuche};
