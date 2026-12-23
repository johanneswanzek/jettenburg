'use strict';
// Alterung der Wände und Bleiglas als GLSL-Bausteine, ohne eigene Karten und Geometrie. Wichtige Namen: FASSADE, BLEIGLAS.
// Wetter an den Wänden und Bleiglas in den Fenstern, gerechnet statt gemalt. Alles in Metern der Welt, ohne neue Karten.
// wandhoehe() wiederholt den nahen Teil von H(x,z) aus welt.js. Beide Stellen zusammen ändern.
// Beide Bausteine enden mit einem Zeilenumbruch: three.js setzt #define-Zeilen direkt dahinter.
// Handys und schwache Rechner (small) lassen das feinste Rauschen weg.
import './licht.js';
import {small} from './welt.js';
const FASSADE=(small?'#define SPARSAM\n':'')+`
 float fh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.71);}
 float fn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x),f.y);}
 float wandhoehe(vec3 p){return p.y-(-.016*(p.x+35.)-.016*p.z+.55*sin(.037*p.x)*sin(.04*p.z));}
 // n = Wandnormale aus der Geometrie. Aus dFdx(p) abgeleitet, rauschte s weit weg vom Ursprung um Zentimeter.
 // tief = Meter unter der Oberkante der Wand (Traufe, Ortgang, Rähm).
 vec3 verwittert(vec3 farbe,vec3 p,vec3 n,float tief){
  vec3 g=normalize(n);
  if(abs(g.y)>.6)return farbe;
  vec2 q=normalize(vec2(-g.z,g.x)+1e-5);
  float s=dot(p.xz,q),h=wandhoehe(p);
  vec2 w=vec2(s,p.y);
  #ifdef SPARSAM
  float wolke=fn(w*.55),fein=.5,moos=.5;
  #else
  float wolke=fn(w*.55)*.6+fn(w*1.7+9.)*.4,fein=fn(w*7.),moos=smoothstep(.45,.7,fn(w*2.3+5.));
  #endif
  // Ausbesserungen: hellere und dunklere Felder mit weichem, unruhigem Rand.
  float flick=smoothstep(.56,.64,fn(w*vec2(.62,.8)+21.)+.10*(fein-.5));
  farbe*=mix(.74,1.10,wolke)*mix(1.,1.09,flick);
  farbe*=mix(vec3(1.),vec3(.95,.93,.86),flick*.7);
  // Laufspuren: Sie beginnen an der Oberkante der Wand, jede läuft verschieden weit und wird nach unten blasser und schmaler.
  float weit=mix(.35,2.6,fn(vec2(s*2.1,7.))),aus=clamp(tief/weit,0.,1.);
  float lauf=smoothstep(.36+.3*aus,.8,fn(vec2(s*6.5+.35*fn(vec2(p.y*1.3,s)),3.)))*smoothstep(.2,.55,fn(vec2(s*.8+4.,1.)))*(1.-aus)*(1.-aus*.4);
  farbe*=mix(vec3(1.),vec3(.70,.67,.60),lauf*.9);
  // Spritzwasser und Moos am Fuß.
  float rand=.62+.75*fn(vec2(s*1.6,3.))+.16*fein;
  float nass=1.-smoothstep(rand*.25,rand,h);
  farbe*=mix(vec3(1.),mix(vec3(.60,.53,.42),vec3(.50,.52,.34),moos),nass*.9);
  return farbe;
 }
`;
// Rautenscheiben in Blei. m = Lage in der Scheibe in Metern. Liefert (Blei, Zufall je Scheibe).
const BLEIGLAS=`
 vec4 bleiglas(vec2 m){
  vec2 r=vec2(m.x/.092+m.y/.128,m.x/.092-m.y/.128),z=floor(r),f=abs(fract(r)-.5);
  float k=max(f.x,f.y),b=max(fwidth(r.x),fwidth(r.y));
  float blei=smoothstep(.435-b,.455+b*.3,k)*(1.-smoothstep(.35,.9,b));
  return vec4(blei,fh(z),fh(z+7.7),fh(z*1.3+3.1));
 }
`;
export {BLEIGLAS,FASSADE};
