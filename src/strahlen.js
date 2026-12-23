'use strict';
// Lichtstrahlen unter den Baumkronen: schmale Bahnen, die vom Laub aus dem Sonnenlicht folgen. Wichtige Namen: baueStrahlen.
// atmosphere() baut sie einmal als einen Zeichenaufruf, ohne Nachbearbeitung, damit auch das Handy sie zeigt. Der Shader richtet sie zur Kamera aus.
import './rauch.js';
import {LUFTWERT} from './luft.js';
import {H,T,cos,scene,sin,strahlenKraft,tau,tickUniform} from './welt.js';
const STRAHLEN_JE_KRONE=7;
// kronen: Mitten der vollen Baumkronen in Weltmetern. Würfelt mit eigener Folge, die gemeinsame bleibt unberührt.
function baueStrahlen(kronen){
 if(!kronen.length)return;
 let s=41903;const wurf=()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
 const n=kronen.length*STRAHLEN_JE_KRONE,ort=new Float32Array(n*3),mass=new Float32Array(n*4);
 kronen.forEach((k,i)=>{
  for(let j=0;j<STRAHLEN_JE_KRONE;j++){
   const e=i*STRAHLEN_JE_KRONE+j,a=wurf()*tau,r=.4+2.3*Math.sqrt(wurf()),x=k.x+r*cos(a),z=k.z+r*sin(a),y=k.y+wurf()*1.4-.8;
   ort.set([x,y,z],e*3);
   // Höhe über dem Boden, Breite, Phase, Kraft
   mass.set([y-H(x,z)+.3,.5+wurf()*1.1,wurf()*tau,.45+wurf()*.55],e*4)
  }
 });
 const form=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1,1,6));
 form.instanceCount=n;
 form.setAttribute('ort',new T.InstancedBufferAttribute(ort,3));form.setAttribute('mass',new T.InstancedBufferAttribute(mass,4));
 const stoff=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{...LUFTWERT,seconds:tickUniform,kraft:strahlenKraft},
  vertexShader:`
  attribute vec3 ort;attribute vec4 mass;uniform vec3 luftSonne;uniform float seconds,kraft;
  varying vec2 bahn;varying float deckung;
  void main(){
   float lauf=.5-position.y;
   vec3 p=ort-luftSonne*min(mass.x/luftSonne.y,13.)*lauf,blick=p-cameraPosition;
   float weit=length(blick);blick/=max(weit,.01);
   vec3 seite=cross(luftSonne,blick);float quer=length(seite);
   // Gegen die Sonne streut die Luft am stärksten. Genau in der Achse wäre die Bahn nur ein Strich.
   float streuung=pow(max(dot(blick,luftSonne)*1.1-.1,0.),2.);
   deckung=kraft*mass.w*streuung*(.72+.28*sin(seconds*.35+mass.z))*smoothstep(2.,8.,weit)*(1.-smoothstep(48.,70.,weit))*smoothstep(.08,.3,quer);
   bahn=vec2(position.x*2.,lauf);
   p+=seite/max(quer,.01)*position.x*mass.y*(1.+lauf*.7);
   gl_Position=weit>72.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`
  uniform vec3 luftWarm;varying vec2 bahn;varying float deckung;
  void main(){
   float rand=1.-bahn.x*bahn.x;
   gl_FragColor=vec4(luftWarm*1.25,deckung*rand*rand*smoothstep(0.,.22,bahn.y)*(1.-smoothstep(.55,1.,bahn.y)));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});
 const netz=new T.Mesh(form,stoff);netz.frustumCulled=false;netz.renderOrder=2;netz.name='strahlen';scene.add(netz)
}
export {baueStrahlen};
