'use strict';
// Fenster mit Tiefe und ihr Blumenschmuck. Wichtige Namen: fenster, laibung, LAIBUNG, bluete, blumenbueschel.
// Laibung, Rahmen und Bleiglas liegen hinter der Wand, gerechnet im Shader statt gebaut.
// Je Fenster genügt so eine Fläche (Größe in Metern in der Skalierung, Zahl der Flügel in z) samt Einfassung und Bank.
import {BLEIGLAS,FASSADE} from './fassade.js';
import {FENSTERWERT_GLSL} from './tageszeit.js';
import {T,V,box,clamp,cos,draw,himmelKarte,himmelVersatz,plane,range,region,seed,setzeWelt,sin,small,sonneRichtung,spiegelToenung,tau,tex,winds} from './welt.js';
import {assets} from './details.js';
import {ashlar,oak,quarry} from './ort.js';
const fensterStoff=new Map();
function laibung(einfassung){
 if(fensterStoff.has(einfassung))return fensterStoff.get(einfassung);
 const stein=einfassung===quarry,mat=new T.MeshStandardMaterial({map:einfassung.map,roughness:.8});
 mat.color.copy(einfassung.color);
 mat.customProgramCacheKey=()=>'fenster'+stein;
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{reflection:himmelKarte,himmelVersatz,spiegelToenung,sonneRichtung});
  s.vertexShader='uniform vec3 sonneRichtung;flat varying float fWert;'+FENSTERWERT_GLSL+'varying vec3 fLage,fStrahl,fSonne,fMass;varying vec2 fOrt;varying mat3 fAchsen;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   #ifdef USE_INSTANCING
   fMass=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   mat3 wand=mat3(instanceMatrix[0].xyz/fMass.x,instanceMatrix[1].xyz/fMass.y,instanceMatrix[2].xyz/fMass.z);
   fLage=position*vec3(fMass.xy,0.);
   fStrahl=((instanceMatrix*vec4(position,1.)).xyz-cameraPosition)*wand;
   fSonne=sonneRichtung*wand;fAchsen=normalMatrix*wand;
   // Lage entlang der eigenen Wand, sonst trügen alle Fenster dieselben Rauten.
   fOrt=vec2(dot(instanceMatrix[3].xyz,wand[0]),instanceMatrix[3].y);
   fWert=fensterwert(instanceMatrix[3].xyz);
   #endif`);
  s.fragmentShader='uniform sampler2D reflection;uniform float himmelVersatz;uniform vec3 spiegelToenung;flat varying float fWert;varying vec3 fLage,fStrahl,fSonne,fMass;varying vec2 fOrt;varying mat3 fAchsen;\n'+(stein?'#define STEIN\n':'')+FASSADE+BLEIGLAS+s.fragmentShader
   .replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+LAIBUNG)
   .replace('#include <map_fragment>','laibungLesen();diffuseColor.rgb*=fFarbe;')
   .replace('#include <normal_fragment_maps>','normal=normalize(fAchsen*fNormale);')
   .replace('#include <aomap_fragment>',`
   reflectedLight.directDiffuse*=fLicht;reflectedLight.directSpecular*=fLicht;
   reflectedLight.indirectDiffuse*=fEcke;reflectedLight.indirectSpecular*=fEcke;`)
   .replace('#include <opaque_fragment>',`
   // Vor der Verzweigung, weil bleiglas() Ableitungen braucht.
   vec4 g=bleiglas(fScheibe+fOrt);
   if(fGlas>.003){
    // Jede Raute sitzt etwas schief im Blei und spiegelt deshalb einen anderen Fleck Himmel.
    vec3 krumm=normalize(fAchsen[2]+fAchsen*vec3(g.y-.5,g.z-.5,0.)*.30);
    vec3 refl=inverseTransformDirection(reflect(-normalize(vViewPosition),krumm),viewMatrix);
    vec2 uvSky=vec2(atan(refl.z,refl.x)*.159155+himmelVersatz,clamp(.507+refl.y*.42,.462,.98));
    float fres=pow(max(0.,1.-abs(dot(fAchsen[2],normalize(vViewPosition)))),3.);
    vec3 himmel=textureLod(reflection,uvSky,4.).rgb*spiegelToenung;
    // Stube, Vorhang und Blei leuchten nicht selbst: Nachts bleiben Scheiben ohne Licht dunkel.
    float nachts=mix(1.,.18,luftStufen.y);
    #ifdef STEIN
    float stubenlicht=0.;
    #else
    float stubenlicht=step(fWert,wetterwerte.y*.6)*step(.001,wetterwerte.y);
    #endif
    vec3 glas=fRaum*mix(nachts,1.,stubenlicht)*mix(vec3(.72,.86,.66),vec3(.95,1.,.80),g.w)+himmel*vec3(.80,.88,.78)*(.025+.16*g.y*g.y*smoothstep(-.1,.4,refl.y)+.30*fres);
    outgoingLight=mix(outgoingLight,mix(glas*(.35+.65*fEcke),vec3(.040,.040,.038)*nachts,g.x),fGlas);
   }
   #include <opaque_fragment>`)
 };
 fensterStoff.set(einfassung,mat);return mat
}
// Verfolgt den Blick in die Nische: Seitenwand, Rahmen oder Glas. x und y in Metern ab Fenstermitte, z in die Wand hinein negativ.
const LAIBUNG=`
 #ifdef STEIN
 const float RAHMEN=.15,GLAS=.20;
 #else
 const float RAHMEN=.105,GLAS=.145;
 #endif
 vec3 fFarbe,fNormale,fRaum;float fLicht,fEcke,fGlas;vec2 fScheibe;
 // Abstand zum Holz oder Maßwerk in Metern, innen negativ.
 float sprossen(vec2 p){
  vec2 h=fMass.xy*.5;float fach=fMass.x/fMass.z,reihe=fMass.y/max(2.,floor(fMass.y/.415+.5));
  float x=mod(p.x+h.x,fach),y=mod(p.y+h.y,reihe);
  float pfosten=min(x,fach-x);
  #ifdef STEIN
  if(fMass.y>2.){
   // Kirchenfenster: schmale Bahnen mit Spitzbogen, darüber geschlossener Stein.
   float b=fach*.5-.035,fuss=h.y-fach*1.05,u=abs(x-fach*.5),v=p.y-fuss;
   float bogen=v>0.?b*2.-length(vec2(u+b,v*.92)):b-u;
   return min(bogen,p.y+h.y-.03);
  }
  #endif
  float rand=min(h.x-abs(p.x),h.y-abs(p.y))-.046,quer=min(y,reihe-y)-.011;
  return min(min(rand,pfosten-.027),quer);
 }
 float offen(vec2 p,float weich){vec2 k=fMass.xy*.5-abs(p);return smoothstep(-weich,weich,min(k.x,k.y));}
 void laibungLesen(){
  vec3 d=normalize(fStrahl);vec2 p=fLage.xy,h=fMass.xy*.5;d.z=min(d.z,-.02);
  vec2 px=fwidth(p);float b=max(px.x,px.y)*.7+.0008;
  vec2 bisWand=(mix(vec2(-1.),vec2(1.),step(0.,d.xy))*h-p)/(abs(d.xy)+1e-4)*sign(d.xy+1e-6);
  bisWand=abs(bisWand);
  float seite=min(bisWand.x,bisWand.y),tr=RAHMEN/-d.z,tg=GLAS/-d.z;
  vec2 q=p+d.xy*tr,r=p+d.xy*tg;
  // Vorderseite des Rahmens und, durch die Dicke des Holzes, seine Flanke.
  float vorn=1.-smoothstep(-b,b,sprossen(q)),flanke=1.-smoothstep(-b,b,sprossen(r));
  float t=tr,holz=max(vorn,flanke);
  bool wand=seite<tr||seite<tg&&vorn<.5;
  vec2 tx;fNormale=vec3(0.,0.,1.);
  if(wand){
   t=seite;holz=1.;
   fNormale=bisWand.x<bisWand.y?vec3(-sign(d.x),0.,0.):vec3(0.,-sign(d.y),0.);
  }
  vec3 o=vec3(p,0.)+d*t;
  if(wand)tx=bisWand.x<bisWand.y?vec2(o.z,o.y):vec2(o.z,o.x);
  else tx=abs(fract(q.x/(fMass.x/fMass.z)+.5*fMass.z)-.5)>.42?q:q.yx;
  vec3 k=textureGrad(map,(tx+fOrt)/1.2,dFdx(p)/1.2,dFdy(p)/1.2).rgb;
  fFarbe=k*(wand?1.:.92);
  fGlas=1.-holz;
  // Sonne: Von hier aus zurück durch die Öffnung. Einfassung und Rahmen werfen den Schatten nach innen.
  vec3 l=fSonne;fLicht=0.;
  if(l.z>.02){
   fLicht=offen(o.xy+l.xy*(-o.z/l.z),.006+.10*-o.z);
   if(!wand&&vorn<.5)fLicht*=.35;
  }
  // In der Tiefe und in den Ecken kommt weniger Himmel an.
  vec2 e=h-abs(o.xy);float tief=clamp(-o.z/GLAS,0.,1.);
  float ecke=wand?1.:smoothstep(0.,.14,min(e.x,e.y));
  fEcke=mix(1.,mix(.34,.80,ecke),tief)*mix(1.,.62,smoothstep(h.y-.16,h.y,o.y)*tief);
  if(!wand&&vorn<.5)fEcke*=.6;
  // Hinter dem Glas: dunkle Stube, in manchen Fenstern ein Leinenvorhang.
  fScheibe=r;
  vec2 s=p+d.xy*(GLAS+.12)/-d.z;
  fRaum=vec3(.020,.019,.014);
  #ifndef STEIN
  // Abends brennt in vielen Stuben Licht, der Vorhang lässt einen Teil durch.
  float brennt=step(fWert,wetterwerte.y*.6)*step(.001,wetterwerte.y);vec3 stube=vec3(.95,.48,.15);
  fRaum=mix(fRaum,stube,brennt);
  float art=fh(floor(fOrt*3.1));
  if(art<.45){
   float saum=h.x*(.30+.5*fh(floor(fOrt*5.3)))+.02*sin(s.y*6.);
   float tuch=smoothstep(-.012,.012,abs(s.x)-saum)*step(abs(s.x),h.x+.12);
   float falte=.62+.38*sin(s.x*88.+2.*sin(s.y*2.3+art*40.));
   fRaum=mix(fRaum,vec3(.24,.21,.155)*falte*mix(.45,1.,smoothstep(-h.y,h.y,s.y)*.5+.3)+stube*.4*falte*brennt,tuch);
  }
  #endif
 }
`;
// Reine Geometrie ohne rand(). x, y ist die Fenstermitte, w und h die lichte Öffnung. mode 2: Einfassung aus Stein.
function fenster(x,y,w,h,mode,farbe,fluegel){
 // Die Fenster der Siedlung liegen im Bereich trim, der auf dem Handy schon nach 45 m endet. Sie sollen so weit reichen wie das Fachwerk.
 const alt=region;if(region==='trim')setzeWelt.region('stud');
 const stoff=mode===2?quarry:oak,ton=mode===2?ashlar:farbe,r=mode===2?.115:.085;
 draw(plane,laibung(stoff),ton,x,y,.15,w,h,fluegel);
 for(const j of [-1,1]){
  box(stoff,ton,x+j*(w+r)/2,y,.06,r,h+.004,.2);
 }
 box(stoff,ton,x,y+(h+r)/2,.063,w+2*r+.03,r,.206);
 box(stoff,ton,x,y-h/2-.04,.088,w+2*r+.07,.08,.27);
 setzeWelt.region(alt)
}
// Wetterspuren unter der Fensterbank: Laufstreifen, an den Ecken abgefallener Putz. Eine durchsichtige Fläche knapp vor der Wand.
// ebene ist die Lage des Putzes. Der Tiefenversatz wächst nicht mit dem Blickwinkel (Factor 0), sonst schlägt die Spur aus der Ferne durch Balken.
// Handys lassen sie weg. Die Fläche ist so breit wie die Bank und gibt ihre Maße in Metern an den Shader.
let spurStoff=null;
function sohlspur(x,y,w,h,ebene){
 if(small)return;
 if(!spurStoff){
  spurStoff=new T.MeshStandardMaterial({transparent:true,depthWrite:false,roughness:.97,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-2});
  spurStoff.customProgramCacheKey=()=>'sohlspur';
  spurStoff.onBeforeCompile=s=>{
   s.vertexShader='varying vec2 spurOrt,spurMass;varying float spurArt;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    spurMass=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));spurOrt=vec2(position.x,.5-position.y)*spurMass;
    spurArt=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9898,78.233,37.719)))*4375.85);`);
   s.fragmentShader='varying vec2 spurOrt,spurMass;varying float spurArt;\n'+FASSADE+s.fragmentShader.replace('#include <map_fragment>',`
    float s=spurOrt.x+spurArt*31.,t=spurOrt.y,aussen=spurMass.x*.5-abs(spurOrt.x);
    float reichweite=mix(.18,.95,fn(vec2(s*5.,3.)))*spurMass.y,aus=1.-smoothstep(.1,1.,t/reichweite);
    // An den Enden der Bank läuft am meisten Wasser.
    float strich=smoothstep(.30,.74,fn(vec2(s*17.+.5*fn(vec2(t*3.,s)),2.))+.30*(1.-smoothstep(.02,.16,aussen)))*aus*smoothstep(0.,.05,aussen);
    float saum=(1.-smoothstep(.0,.10,t))*smoothstep(0.,.06,aussen);
    vec2 q=vec2(s,t);
    float lose=fn(q*4.1+9.)*.6+fn(q*13.)*.28+fn(q*31.)*.12,naehe=(1.-smoothstep(.04,.30,t))*(1.-smoothstep(.02,.26,aussen));
    float loch=smoothstep(.76,.79,lose+naehe*.46*step(.35,spurArt))*smoothstep(.0,.012,aussen);
    vec3 lehm=vec3(.33,.225,.135)*(.62+.45*fn(q*7.)+.35*fn(mat2(.8,-.6,.6,.8)*q*29.));
    diffuseColor=vec4(mix(vec3(.105,.092,.070),lehm,loch),max(loch*.96,max(strich*.66,saum*.58)));`)
  }
 }
 const breit=w+.24,hoch=Math.min(.85,h*.7);
 draw(plane,spurStoff,0xffffff,x,y-h/2-.075-hoch/2,ebene+.004,breit,hoch,1)
}
// Ein Büschel für Fensterkästen und Kübel, rund 50 cm breit und in Metern: gebogene Blätter, obenauf und vorn die Blüten.
// Karte: oben zwei Blätter mit dem Stiel unten, unten Ringelblume und rote Nelke. Alles in einem Zeichenaufruf je Blütenart.
let kastenblumen=null;
function blumenbueschel(){
 if(kastenblumen)return kastenblumen;
 const mat=new T.MeshLambertMaterial({map:tex('kastenblumen'),side:T.DoubleSide,alphaTest:.42,vertexColors:true}),alt=seed;winds(mat,'0.008');
 // Blätter und Blüten leuchten auch von unten und hinten: Die Rückseite behält das Licht der Vorderseite.
 const wind=mat.onBeforeCompile;mat.onBeforeCompile=s=>{wind(s);s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal*=faceDirection;\n#endif')};
 mat.customProgramCacheKey=()=>'kastenblumen';
 kastenblumen=[0,1].map(art=>{
  setzeWelt.seed(4711+art*97);
  const p=[],n=[],uv=[],rgb=[],idx=[],ecke=(v,m,a,b,h)=>{p.push(v.x,v.y,v.z);n.push(m.x,m.y,m.z);uv.push(a,b);rgb.push(h,h,h)};
  for(let i=0;i<(small?38:56);i++){
   // Richtung aus der Mitte des Büschels, vorn und oben dichter. Tiefe Blätter liegen im Schatten der oberen.
   const w=range(0,tau),hoch=range(-.75,1.15),aus=V(cos(w)*1.5,hoch,sin(w)).normalize(),l=range(.12,.18),f=i%2;
   const fuss=V(range(-.17,.17)+aus.x*.06,.02+Math.max(0,hoch)*.10,aus.z*.09),quer=V(-aus.z,range(-.35,.35),aus.x).normalize().multiplyScalar(l*.31);
   const mitte=fuss.clone().addScaledVector(aus,l*.55),spitze=fuss.clone().addScaledVector(aus,l);mitte.y+=l*.14;spitze.y-=l*.12;
   const norm=aus.clone().add(V(0,.7,0)).normalize(),hell=.8+.9*clamp((mitte.y+.09)/.26,0,1),k=p.length/3;
   for(const [m,t,h] of [[fuss,0,.45],[mitte,.55,1],[spitze,1,1.12]])for(const e of [-1,1])
    ecke(m.clone().addScaledVector(quer,e),norm,(f+.5+e*.32)*.5,.5+.5*(.02+.96*t),hell*h);
   idx.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4,k+3,k+5,k+4)
  }
  for(let i=0;i<19;i++){
   const x=-.23+.46*(i+range(.1,.9))/19,w=range(-.35,1.25),aus=V(range(-.35,.35),sin(w),cos(w)*(i%5===4?-1:1)).normalize();
   const m=V(x,.05+aus.y*range(.11,.165),aus.z*range(.15,.19)),r=range(.033,.047),u=V(0,1,0).cross(aus).normalize(),v=aus.clone().cross(u),k=p.length/3,dreh=range(0,tau);
   // Die Mitte liegt tiefer als der Rand, sonst wirkt die Blüte wie ein Aufkleber.
   ecke(m,aus,(art+.5)*.5,.25,1.2);
   for(let e=0;e<6;e++){const a=dreh+e*tau/6,c=cos(a),s=sin(a);ecke(m.clone().addScaledVector(u,c*r).addScaledVector(v,s*r).addScaledVector(aus,r*.3),aus,(art+.5+c*.49)*.5,.25+s*.245,1.45);idx.push(k,k+1+e,k+1+(e+1)%6)}
  }
  const g=new T.BufferGeometry();
  for(const [name,a,s] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',rgb,3]])g.setAttribute(name,new T.Float32BufferAttribute(a,s));
  g.setIndex(idx);return [g,mat]
 });
 // Kübel verschwinden mit ihrem Topf, sonst schwebten die Blumen in der Ferne.
 for(const [g,m] of kastenblumen.slice()){const k=g.clone();k.userData={range:assets.topf[0][0].userData.range};kastenblumen.push([k,m])}
 setzeWelt.seed(alt);return kastenblumen
}
// Setzt ein Büschel. art: 0 Ringelblume, 1 rote Nelke, 2 und 3 dieselben für Kübel.
function bluete(art,x,y,z,gr,a,ton=0xffffff){const [g,m]=blumenbueschel()[art];draw(g,m,ton,x,y,z,gr,gr,gr,0,a,0)}
export {bluete,fenster,sohlspur};
