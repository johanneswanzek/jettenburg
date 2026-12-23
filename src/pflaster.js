'use strict';
// Pflaster des Marktplatzes als GLSL: Steine mit echter Tiefe, Schlagschatten in den Fugen, Rinne vom Brunnen. Wichtige Namen: PFLASTER, MARKTRINNE.
// ground() in welt.js setzt es in den Boden ein. ph_dorfpflaster_arm trägt Verdeckung (rot), Rauheit (grün) und Höhe (blau).
// Die Höhe verschiebt nur das Bild, die Lauffläche bleibt H(x,z). small lässt Tiefe und Schlagschatten weg.
const PFLASTER_MASS=3.7,PFLASTER_TIEFE=.06;
// Die Rinne läuft vom Brunnenfuß mit dem Gefälle nach Osten und versickert am Rand des Platzes. Punkte [x,z].
const MARKTRINNE=[[-39.35,-21.35],[-37.3,-20.95],[-35.2,-20.1],[-31.2,-19.2]];
const PFLASTER=(()=>{
 const v2=p=>'vec2('+p.map(v=>v.toFixed(2)).join(',')+')';
 const abstand=MARKTRINNE.slice(1).map((p,i)=>`strecke(p,${v2(MARKTRINNE[i])},${v2(p)})`).reduce((a,b)=>`min(${a},${b})`);
 return (small?'#define SPARSAM\n':'')+`
 uniform sampler2D pflasterKarte;uniform vec3 pflasterSonne;varying vec3 bodenOrt;
 float strecke(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
 float rinne(vec2 p){return ${abstand}+.035*sin(p.x*4.1+p.y*2.3)+.02*sin(p.x*11.3-p.y*7.);}
 // Höhe von 0 (Grund der Rinne) bis 1 (höchster Stein). gx und gy sind die Ableitungen des unverschobenen Orts, sonst zeigt die Karte Nähte.
 // nah=false spart die Rinne, wo sie nicht in der Nähe liegt.
 float pflasterHoehe(vec2 p,vec2 gx,vec2 gy,bool nah){
  return textureGrad(pflasterKarte,p/${PFLASTER_MASS.toFixed(2)},gx,gy).b*.72+.28-(nah?.62*(1.-smoothstep(.07,.2,rinne(p))):0.);
 }
 // Sucht, wo der Blick das Relief trifft. Liefert den verschobenen Ort und das Licht, das die Nachbarsteine durchlassen.
 vec3 pflasterBlick(vec2 p,float staerke){
  #ifdef SPARSAM
  return vec3(p,1.);
  #else
  vec2 gx=dFdx(p)/${PFLASTER_MASS.toFixed(2)},gy=dFdy(p)/${PFLASTER_MASS.toFixed(2)};
  if(staerke<.01)return vec3(p,1.);
  float tief=${PFLASTER_TIEFE.toFixed(3)}*staerke;
  vec3 v=normalize(cameraPosition-bodenOrt);
  vec2 weg=-v.xz/max(v.y,.16)*tief;
  // Blick und Schlagschatten verschieben zusammen um weniger als 80 cm.
  bool nah=rinne(p)<1.1;
  float t=0.,h=pflasterHoehe(p,gx,gy,nah),vorT=0.,vorH=h;
  for(int i=0;i<16;i++){
   if(1.-t<=h)break;
   vorT=t;vorH=h;t+=1./16.;h=pflasterHoehe(p+weg*t,gx,gy,nah);
  }
  float a=(1.-vorT)-vorH,b=h-(1.-t);
  t=mix(vorT,t,clamp(a/max(a+b,1e-4),0.,1.));
  vec2 q=p+weg*t;
  float hier=1.-t,licht=1.;
  vec2 zur=pflasterSonne.xz/max(pflasterSonne.y,.2)*tief;
  for(int i=1;i<=6;i++){
   float s=float(i)/6.*(1.-hier);
   licht=min(licht,1.-smoothstep(.0,.16,pflasterHoehe(q+zur*s,gx,gy,nah)-hier-s-.03));
  }
  return vec3(q,mix(1.,licht,staerke));
  #endif
 }
`})();
