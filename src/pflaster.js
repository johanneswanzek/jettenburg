'use strict';
// Pflaster des Marktplatzes als GLSL: Steine mit echter Tiefe, Schlagschatten in den Fugen, Rinne vom Brunnen. Wichtige Namen: PFLASTER_GLSL, MARKTRINNE.
// ground() in welt.js setzt es in den Boden ein. ph_dorfpflaster_arm trägt Verdeckung (rot), Rauheit (grün) und Höhe (blau).
// Die Höhe verschiebt nur das Bild, die Lauffläche bleibt H(x,z). small lässt Tiefe und Schlagschatten weg.
import {small} from './welt.js';
const PFLASTER_MASS=3.7,PFLASTER_TIEFE=.06;
// Die Rinne läuft vom Brunnenfuß mit dem Gefälle nach Osten und versickert am Rand des Platzes. Punkte [x,z].
const MARKTRINNE=[[-39.35,-21.35],[-37.3,-20.95],[-35.2,-20.1],[-31.2,-19.2]];
const PFLASTER_GLSL=(()=>{
 const v2=p=>'vec2('+p.map(v=>v.toFixed(2)).join(',')+')';
 let bisher=0;
 const lage=MARKTRINNE.slice(1).map((p,i)=>{
  const a=MARKTRINNE[i],zeile=`k=strecke(p,${v2(a)},${v2(p)});k.y+=${bisher.toFixed(2)};if(k.x<l.x)l=k;`;
  bisher+=Math.hypot(p[0]-a[0],p[1]-a[1]);return zeile
 }).join('');
 return (small?'#define SPARSAM\n':'')+`
 uniform sampler2D pflasterKarte;uniform vec3 pflasterSonne;varying vec3 bodenOrt;
 float pfHash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.71);}
 float pfRausch(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(pfHash(i),pfHash(i+vec2(1,0)),f.x),mix(pfHash(i+vec2(0,1)),pfHash(i+vec2(1,1)),f.x),f.y);}
 // Abstand zur Strecke und Weg auf ihr, beides in Metern.
 vec2 strecke(vec2 p,vec2 a,vec2 b){vec2 d=b-a,q=p-a;float t=clamp(dot(q,d)/dot(d,d),0.,1.);return vec2(length(q-d*t),t*length(d));}
 // Abstand zur Mitte der Rinne und Weg vom Brunnen her.
 vec2 rinne(vec2 p){vec2 l=vec2(99.,0.),k;${lage}l.x+=.03*sin(p.x*4.1+p.y*2.3)+.012*sin(p.x*11.3-p.y*7.);return l;}
 // Einfassung der Rinne: gesetzte Steine von rund 36 cm. x = Anteil Randstein, y = seine Höhe, 0 in den Fugen.
 vec2 randstein(vec2 l){
  float z=l.y/.36+.23*sin(l.y*1.7),f=min(fract(z),1.-fract(z))*.36,q=min(l.x-.15,.33-l.x-.05*pfHash(vec2(floor(z),3.)));
  return vec2(smoothstep(-.005,.015,q),smoothstep(.0,.045,min(f,q))*(.80+.2*pfHash(vec2(floor(z),7.))));
 }
 // Verstreutes Stroh: kurze Halme in drei Richtungen, 0 bis 1.
 float stroh(vec2 p){
  float h=0.;
  for(int i=0;i<3;i++){float a=float(i)*1.13+.4;vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p+float(i)*7.;h=max(h,smoothstep(.70,.84,pfRausch(q*vec2(7.,120.)))*smoothstep(.35,.6,pfRausch(q*vec2(5.,9.)+3.)));}
  return h;
 }
 // Höhe von 0 (Grund der Rinne) bis 1 (höchster Stein). gx und gy sind die Ableitungen des unverschobenen Orts, sonst zeigt die Karte Nähte.
 // nah=false spart die Rinne, wo sie nicht in der Nähe liegt.
 float pflasterHoehe(vec2 p,vec2 gx,vec2 gy,bool nah){
  float h=textureGrad(pflasterKarte,p/${PFLASTER_MASS.toFixed(2)},gx,gy).b;
  if(!nah)return h*.72+.28;
  vec2 l=rinne(p),r=randstein(l);
  // Sohle aus kleinen Steinen, aus dem Wasser ragen nur die höchsten.
  h=mix(h*.34+.02,h*.72+.28,smoothstep(.13,.18,l.x));
  return mix(h,.30+.62*r.y,r.x);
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
  bool nah=rinne(p).x<1.1;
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
export {PFLASTER_GLSL,PFLASTER_MASS};
