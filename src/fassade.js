'use strict';
// Alterung der Wände und Bleiglas als GLSL-Bausteine, ohne eigene Karten und Geometrie. Wichtige Namen: FASSADE, BLEIGLAS.
// Wetter an den Wänden und Bleiglas in den Fenstern, gerechnet statt gemalt. Alles in Metern der Welt, ohne neue Karten.
// wandhoehe() wiederholt den nahen Teil von H(x,z) aus welt.js. Beide Stellen zusammen ändern.
// Beide Bausteine enden mit einem Zeilenumbruch: three.js setzt #define-Zeilen direkt dahinter.
// Handys und schwache Rechner (small) lassen das feinste Rauschen weg.
import './licht.js';
import {small} from './welt.js';
// PUTZBRUCH: Schwelle für abgeplatzten Putz, höher heißt seltener, über 1 ist es Stein ohne Putz und Risse. ort.js setzt sie für Rathaus und St. Ulrich herauf.
const FASSADE=(small?'#define SPARSAM\n':'')+`#ifndef PUTZBRUCH
 #define PUTZBRUCH .60
 #endif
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
  // Unter dem Dachüberstand kommt wenig Himmel an.
  farbe*=mix(.58,1.,smoothstep(-.02,.75,tief));
  // Spritzwasser und Moos am Fuß.
  float rand=.62+.75*fn(vec2(s*1.6,3.))+.16*fein;
  float nass=1.-smoothstep(rand*.25,rand,h);
  farbe*=mix(vec3(1.),mix(vec3(.60,.53,.42),vec3(.50,.52,.34),moos),nass*.9);
  #ifndef SPARSAM
  // Abgeplatzter Putz: unten häufiger, darunter Lehm und Bruchstein. Der Rand wirft oben einen schmalen Schatten.
  // In der Mitte der Wand hält der Putz. Er fällt, wo Wasser steht: am Sockel und unter der Traufe.
  float bruch=PUTZBRUCH-.03+.21*smoothstep(.3,1.3,h)*smoothstep(.1,.8,tief);
  float lose=fn(w*1.25+40.)*.62+fn(w*5.3+3.)*.27+fn(w*17.)*.11,oben=fn((w+vec2(0.,.018))*1.25+40.)*.62+fn((w+vec2(0.,.018))*5.3+3.)*.27+fn((w+vec2(0.,.018))*17.)*.11;
  float loch=smoothstep(bruch,bruch+.012,lose),schatten=loch*(1.-smoothstep(bruch,bruch+.012,oben));
  // Der Lehm behält das Korn der Putzkarte. Hohe Frequenzen aus fh() zeigten hier Kästchen.
  vec2 lp=mat2(.8,-.6,.6,.8)*w;
  vec3 lehm=vec3(dot(farbe,vec3(.3,.6,.1)))*vec3(.74,.53,.33)*(.70+.35*fn(lp*3.1)+.30*fn(lp*vec2(6.,13.)));
  farbe=mix(farbe*(1.+.10*smoothstep(bruch-.03,bruch,lose)),lehm*(1.-.55*schatten),loch);
  // Haarrisse: Höhenlinien eines ruhigen Rauschens, nur stellenweise und nur aus der Nähe.
  float netz=abs(fn(w*vec2(2.6,1.3)+60.)+.30*fn(w*6.)+.10*fn(w*23.)-.70),breit=.006+fwidth(w.x+w.y)*.9;
  farbe*=1.-.34*(1.-smoothstep(breit*.4,breit,netz))*smoothstep(.54,.70,fn(w*.7+80.))*(1.-smoothstep(.03,.09,breit))*(1.-loch)*step(PUTZBRUCH,1.);
  #endif
  return farbe;
 }
 // Scheunenwand: senkrechte Bretter von 16 bis 22 cm, grau verwittert, jedes in eigenem Ton.
 vec3 verbrettert(vec3 farbe,vec3 p,vec3 n){
  vec3 g=normalize(n);
  if(abs(g.y)>.6)return farbe;
  vec2 q=normalize(vec2(-g.z,g.x)+1e-5);
  float s=dot(p.xz,q),h=wandhoehe(p),z=s/.19+.35*sin(s*2.1),nr=floor(z),f=fract(z),b=fwidth(z);
  float fuge=(1.-smoothstep(.045,.075+b,min(f,1.-f)))*(1.-smoothstep(.3,.9,b));
  float ton=fh(vec2(nr,3.)),faser=fn(vec2(s*62.,p.y*1.7+ton*40.)),ast=fn(vec2(s*9.+ton*7.,p.y*.8));
  float grau=.55+.35*fn(vec2(nr*.7,p.y*.35))+.1*faser;
  farbe=mix(farbe,vec3(dot(farbe,vec3(.35,.5,.15)))*vec3(1.34,1.03,.74)*2.9,clamp(grau,0.,.9));
  farbe*=(.78+.5*ton)*(.80+.34*faser)*(.88+.2*ast);
  farbe*=1.-.82*fuge;
  farbe=mix(farbe,farbe*vec3(.62,.66,.46),(1.-smoothstep(.1,.75,h+.3*ast))*.8);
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
