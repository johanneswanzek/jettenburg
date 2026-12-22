'use strict';
// Fenster mit Tiefe: Laibung, Rahmen und Bleiglas liegen hinter der Wand, gerechnet im Shader statt gebaut.
// Je Fenster genügt so eine Fläche (Größe in Metern in der Skalierung, Zahl der Flügel in z) samt Einfassung und Bank.
const fensterStoff=new Map();
function laibung(einfassung){
 if(fensterStoff.has(einfassung))return fensterStoff.get(einfassung);
 const stein=einfassung===quarry,mat=new T.MeshStandardMaterial({map:einfassung.map,roughness:.8});
 mat.color.copy(einfassung.color);
 mat.customProgramCacheKey=()=>'fenster'+stein;
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{reflection:{value:sky.material.map},spiegelToenung,sonneRichtung});
  s.vertexShader='uniform vec3 sonneRichtung;varying vec3 fLage,fStrahl,fSonne,fMass;varying vec2 fOrt;varying mat3 fAchsen;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   #ifdef USE_INSTANCING
   fMass=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   mat3 wand=mat3(instanceMatrix[0].xyz/fMass.x,instanceMatrix[1].xyz/fMass.y,instanceMatrix[2].xyz/fMass.z);
   fLage=position*vec3(fMass.xy,0.);
   fStrahl=((instanceMatrix*vec4(position,1.)).xyz-cameraPosition)*wand;
   fSonne=sonneRichtung*wand;fAchsen=normalMatrix*wand;
   // Lage entlang der eigenen Wand, sonst trügen alle Fenster dieselben Rauten.
   fOrt=vec2(dot(instanceMatrix[3].xyz,wand[0]),instanceMatrix[3].y);
   #endif`);
  s.fragmentShader='uniform sampler2D reflection;uniform vec3 spiegelToenung;varying vec3 fLage,fStrahl,fSonne,fMass;varying vec2 fOrt;varying mat3 fAchsen;\n'+(stein?'#define STEIN\n':'')+FASSADE+BLEIGLAS+s.fragmentShader
   .replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+LAIBUNG)
   .replace('#include <map_fragment>','laibungLesen();diffuseColor.rgb*=fFarbe;')
   .replace('#include <normal_fragment_maps>','normal=normalize(fAchsen*fNormale);')
   .replace('#include <aomap_fragment>',`
   reflectedLight.directDiffuse*=fLicht;reflectedLight.directSpecular*=fLicht;
   reflectedLight.indirectDiffuse*=fEcke;reflectedLight.indirectSpecular*=fEcke;`)
   .replace('#include <opaque_fragment>',`
   if(fGlas>.003){
    // Jede Raute sitzt etwas schief im Blei und spiegelt deshalb einen anderen Fleck Himmel.
    vec4 g=bleiglas(fScheibe+fOrt);
    vec3 krumm=normalize(fAchsen[2]+fAchsen*vec3(g.y-.5,g.z-.5,0.)*.30);
    vec3 refl=inverseTransformDirection(reflect(-normalize(vViewPosition),krumm),viewMatrix);
    vec2 uvSky=vec2(atan(refl.z,refl.x)*.159155+.12,clamp(.507+refl.y*.42,.462,.98));
    float fres=pow(1.-abs(dot(fAchsen[2],normalize(vViewPosition))),3.);
    vec3 himmel=textureLod(reflection,uvSky,4.).rgb*spiegelToenung;
    vec3 glas=fRaum*mix(vec3(.72,.86,.66),vec3(.95,1.,.80),g.w)+himmel*vec3(.80,.88,.78)*(.025+.16*g.y*g.y*smoothstep(-.1,.4,refl.y)+.30*fres);
    outgoingLight=mix(outgoingLight,mix(glas*(.35+.65*fEcke),vec3(.040,.040,.038),g.x),fGlas);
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
  float vorn=smoothstep(b,-b,sprossen(q)),flanke=smoothstep(b,-b,sprossen(r));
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
  fEcke=mix(1.,mix(.34,.80,ecke),tief)*mix(1.,.62,smoothstep(0.,.16,o.y+.0-(h.y-.16))*tief);
  if(!wand&&vorn<.5)fEcke*=.6;
  // Hinter dem Glas: dunkle Stube, in manchen Fenstern ein Leinenvorhang.
  fScheibe=r;
  vec2 s=p+d.xy*(GLAS+.12)/-d.z;
  fRaum=vec3(.020,.019,.014);
  #ifndef STEIN
  float art=fh(floor(fOrt*3.1));
  if(art<.45){
   float saum=h.x*(.30+.5*fh(floor(fOrt*5.3)))+.02*sin(s.y*6.);
   float tuch=smoothstep(-.012,.012,abs(s.x)-saum)*step(abs(s.x),h.x+.12);
   float falte=.62+.38*sin(s.x*88.+2.*sin(s.y*2.3+art*40.));
   fRaum=mix(fRaum,vec3(.24,.21,.155)*falte*mix(.45,1.,smoothstep(-h.y,h.y,s.y)*.5+.3),tuch);
  }
  #endif
 }
`;
// Reine Geometrie ohne rand(). x, y ist die Fenstermitte, w und h die lichte Öffnung. mode 2: Einfassung aus Stein.
function fenster(x,y,w,h,mode,farbe,fluegel){
 // Die Fenster der Siedlung liegen im Bereich trim, der auf dem Handy schon nach 45 m endet. Sie sollen so weit reichen wie das Fachwerk.
 const alt=region;if(region==='trim')region='stud';
 const stoff=mode===2?quarry:oak,ton=mode===2?ashlar:farbe,r=mode===2?.115:.085;
 draw(plane,laibung(stoff),ton,x,y,.14,w,h,fluegel);
 for(const j of [-1,1]){
  box(stoff,ton,x+j*(w+r)/2,y,.06,r,h+.004,.2);
 }
 box(stoff,ton,x,y+(h+r)/2,.063,w+2*r+.03,r,.206);
 box(stoff,ton,x,y-h/2-.04,.088,w+2*r+.07,.08,.27);
 region=alt
}
