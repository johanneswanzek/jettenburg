'use strict';
// Dorfbrunnen am Markt: dunkler Wasserspiegel und das Seil auf der Winde. Wichtige Namen: marktspiegel, windenseil, EIMER.
// Das Wasser spiegelt Himmel, Dach, Pfosten, Welle, Eimer und den Steinrand. Die Bauteile sind im Shader einfache Körper,
// ihre Maße stehen in market() (welt.js) und in werkstatt/blender/modelle/{dorfbrunnen,brunnendach}.py. small spiegelt nur Himmel, Dach und Rand.
import './pflaster.js';
import {C,T,V,cos,draw,frame,himmelKarte,himmelVersatz,pi,plain,pole,scene,sin,small,sonneRichtung,spiegelToenung,tau,tickUniform} from './welt.js';
const EIMER=[.46,.15],WASSERSPIEGEL=.723;
function marktspiegel(){
 const m=new T.MeshStandardMaterial({color:0x14180f,roughness:.5});
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{himmel:himmelKarte,himmelVersatz,seconds:tickUniform,spiegelToenung,sonneRichtung});
  s.vertexShader='varying vec3 wOrt,wWelt;varying mat3 wAchsen;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   wOrt=vec3(transformed.x,0.,transformed.z);wWelt=(modelMatrix*vec4(transformed,1.)).xyz;wAchsen=mat3(modelMatrix);`);
  s.fragmentShader=(small?'#define SPARSAM\n':'')+`varying vec3 wOrt,wWelt;varying mat3 wAchsen;uniform float seconds,himmelVersatz;uniform sampler2D himmel;uniform vec3 spiegelToenung,sonneRichtung;
  float wHash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.71);}
  float wRausch(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wHash(i),wHash(i+vec2(1,0)),f.x),mix(wHash(i+vec2(0,1)),wHash(i+vec2(1,1)),f.x),f.y);}
  // Höhe der Wasserhaut: Ringe um den Eimer, dazu ein unruhiger, langsamer Wellengang.
  float wHaut(vec2 p){
   float r=length(p-vec2(${EIMER.join(',')}));
   float h=.0022*sin(r*34.-seconds*2.6)*exp(-r*1.9);
   h+=.0030*wRausch(p*4.2+vec2(seconds*.11,-seconds*.07));
   #ifndef SPARSAM
   h+=.0011*wRausch(p*11.-vec2(seconds*.17,seconds*.13));
   #endif
   return h;
  }
  // Farbe, die der Strahl r vom Ort p der Wasserfläche aus trifft. Alles im Rahmen des Brunnens, Höhen über dem Wasser.
  vec4 wBauteil(vec2 p,vec3 r){
   float a=dot(r.xz,r.xz)+1e-5,b=dot(p,r.xz),t=(sqrt(max(b*b+a*(1.332-dot(p,p)),0.))-b)/a,hoch=r.y*t;
   if(hoch<.20)return vec4(mix(vec3(.050,.052,.030),vec3(.20,.165,.11),smoothstep(.02,.15,hoch))*(.7+.6*wRausch(vec2(atan(p.y+r.z*t,p.x+r.x*t)*9.,hoch*14.))),1.);
   #ifndef SPARSAM
   vec2 e=p-vec2(${EIMER.join(',')});b=dot(e,r.xz);float c=dot(e,e)-.040,d=b*b-a*c;
   if(d>0.&&c>0.&&b<0.){t=(-b-sqrt(d))/a;hoch=r.y*t;if(hoch<.50)return vec4(vec3(.13,.070,.034)*(.6+.5*step(.5,fract(atan(e.y+r.z*t,e.x+r.x*t)*2.6)))*(hoch>.10&&hoch<.14?.35:1.),1.);}
   for(int i=-1;i<=1;i+=2){
    vec2 q=vec2(float(i)*1.44,0.)-p,u=(q-sign(r.xz)*vec2(.09,.11))/(r.xz+1e-5),v=(q+sign(r.xz)*vec2(.09,.11))/(r.xz+1e-5);
    float ein=max(u.x,u.y);if(ein>0.&&ein<min(v.x,v.y)&&r.y*ein<2.6)return vec4(vec3(.085,.058,.036)*(.7+.6*wRausch(vec2((p.x+r.x*ein)*30.,r.y*ein*2.))),1.);
   }
   // Welle: liegt längs x, 1,30 m über dem Wasser.
   float n=length(r.yz)+1e-5;if(abs(p.y*r.y+1.297*r.z)/n<.139)return vec4(.075,.052,.033,1.);
   if(abs(p.y*r.y+2.417*r.z)/n<.11)return vec4(.050,.034,.022,1.);
   #endif
   // Dach: Unterseite der beiden Dachhälften, First 3,43 m über dem Wasser.
   float fern=9.;
   for(int i=-1;i<=1;i+=2){float f=float(i),k=(3.43-1.08*f*p.y)/(r.y+1.08*f*r.z+1e-5);if(k>0.&&f*(p.y+r.z*k)>=0.)fern=min(fern,k);}
   vec2 o=p+r.xz*fern;
   if(fern<9.&&abs(o.x)<2.2&&abs(o.y)<1.34)return vec4(vec3(.105,.074,.045)*(.55+.45*step(.07,fract(o.y*6.1)))*(.8+.4*wRausch(o*vec2(3.,40.))),1.);
   return vec4(0.);
  }
`+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 p=wOrt.xz;const float e=.012;
   vec2 hang=vec2(wHaut(p+vec2(e,0.))-wHaut(p-vec2(e,0.)),wHaut(p+vec2(0.,e))-wHaut(p-vec2(0.,e)))/(2.*e);
   vec3 n=normalize(vec3(-hang.x,1.,-hang.y)),v=normalize((wWelt-cameraPosition)*wAchsen),r=reflect(v,n);r.y=abs(r.y);
   vec3 rw=wAchsen*r;
   float w=atan(rw.z,rw.x)*.159155+himmelVersatz,w2=fract(w);
   vec3 bild=texture2D(himmel,vec2(fwidth(w)<fwidth(w2)?w:w2,.49+max(0.,rw.y)*.39)).rgb*spiegelToenung;
   vec4 teil=wBauteil(p,r);
   // Der Dachschatten liegt auf allem, was sich spiegelt. spiegelToenung macht es am Abend mit dunkler.
   bild=mix(bild,teil.rgb*dot(spiegelToenung,vec3(.33)),teil.a);
   float f=.035+.9*pow(1.-clamp(-dot(v,n),0.,1.),3.6),rand=smoothstep(1.06,1.16,length(p));
   outgoingLight=mix(totalDiffuse*(1.+.8*rand),bild,f)+vec3(.9,.8,.6)*wetterwerte.w*(1.-teil.a)*pow(max(0.,dot(rw,sonneRichtung)),400.);
   #include <opaque_fragment>`)
 };
 m.customProgramCacheKey=()=>'marktspiegel';
 const wasser=new T.Mesh(new T.CircleGeometry(1.208,48).rotateX(-pi/2),m);
 wasser.applyMatrix4(frame.clone().multiply(new T.Matrix4().makeTranslation(0,WASSERSPIEGEL,0)));wasser.receiveShadow=true;scene.add(wasser)
}
// Hanfseil aus drei Litzen: vier Windungen auf der Welle, dann frei hinab zum Bügel des Eimers.
function windenseil(hoehe,halb){
 const [x,z]=EIMER,ton=0x9c8358,dick=.017,lagen=small?3:5,ende=1.24;
 const ring=new T.TorusGeometry(halb+dick*.8,dick,small?4:6,small?14:28);
 for(let i=0;i<lagen;i++)draw(ring,plain,C(ton).multiplyScalar(.84+.08*(i%3)),x-(lagen-1-i)*dick*1.9,hoehe,0,1,1,1,0,pi/2+.03*(i%2?1:-1),0);
 const lang=hoehe-ende;
 if(small){pole(plain,ton,x,ende+lang/2,z,dick,lang);return}
 class Litze extends T.Curve{constructor(k){super();this.k=k}getPoint(t,p=V(0,0,0)){const w=t*lang*52+this.k*tau/3;return p.set(x+.0088*cos(w),ende+t*lang,z+.0088*sin(w))}}
 for(let k=0;k<3;k++)draw(new T.TubeGeometry(new Litze(k),64,.0098,5),plain,ton,0,0,0,1,1,1)
}
export {EIMER,marktspiegel,windenseil};
