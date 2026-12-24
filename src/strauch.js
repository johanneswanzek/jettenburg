'use strict';
// Sträucher aus gebogenen Ästen, die aus dem Boden wachsen. Zwei Arten, je Strauch eine Instanz. Wichtige Namen: strauch.
import {C,H,T,V,cos,draw,sin,small,tau,tex,tickUniform,up} from './welt.js';
// Die obere Reihe von bewuchs.webp trägt je Art zwei Äste (werkstatt/blender/bewuchs.py).
// Grundform mit Radius und Höhe 1, der Fuß liegt im Ursprung. Eigene Zufallsfolge, damit sich im Dorf nichts verschiebt.
function strauchform(art,karten,glieder,falten){
 let folge=7919*(art+1);
 const zw=(a,b)=>a+(b-a)*((folge=Math.imul(folge,1664525)+1013904223>>>0)/4294967296);
 const ort=[],nor=[],uv=[],ton=[],index=[],n=V(0,0,0);
 for(let i=0;i<karten;i++){
  // Jede vierte Karte ist ein Trieb aus dem Boden. Die übrigen liegen als Zweige außen auf der runden Hülle und zeigen ihre Fläche,
  // sonst sähe man die meisten schräg und ihre Blätter als Striche.
  const trieb=i%4===0,f=(i+.5)/karten,a=i*2.39996+zw(-.35,.35),aus=V(cos(a),0,sin(a)),seite=V(-sin(a),0,cos(a)),steil=zw(0,1)*1.4;
  const zelle=(art*2+i%2)/4,start=ort.length/3,spiegel=i%8>3,von=trieb?0:.08;
  const haut=aus.clone().multiplyScalar(cos(steil)).addScaledVector(up,sin(steil)),fuss=trieb?aus.clone().multiplyScalar(zw(.02,.12)):haut.clone().multiplyScalar(zw(.42,.62)).setY(.02+.5*sin(steil)*zw(.8,1.1));
  // Wuchsrichtung: Triebe steigen auf, Zweige laufen über die Hülle nach oben und zur Seite und heben sich zur Spitze hin ab.
  const steigt=up.clone().multiplyScalar(cos(steil)).addScaledVector(aus,-sin(steil)),roll=zw(-1.15,1.15);
  const lauf=trieb?aus.clone().multiplyScalar(.1+.45*f).addScaledVector(up,(1-.45*f*f)*zw(.85,1.03)):steigt.multiplyScalar(cos(roll)).addScaledVector(seite,sin(roll)).addScaledVector(haut,.45).normalize().multiplyScalar(zw(.4,.62));
  const quer=(trieb?seite.clone().multiplyScalar(cos(i*1.7)).addScaledVector(aus,sin(i*1.7)):lauf.clone().cross(haut)).normalize(),breit=(trieb?.3:.27)*zw(.85,1.2),senk=lauf.length()*(trieb?.08:.16);
  for(let j=0;j<=glieder;j++)for(let k=0;k<=falten;k++){
   const g=j/glieder,s=k/falten*2-1,p=fuss.clone().addScaledVector(lauf,g).addScaledVector(trieb?aus:up,trieb?.12*g*g:-senk*g*g).addScaledVector(quer,s*breit);
   if(falten>1)p.addScaledVector(trieb?aus:haut,-Math.abs(s)*.3*breit);
   ort.push(p.x,p.y,p.z);
   // Das Licht folgt der Form des ganzen Strauchs, sonst funkelt jede Karte für sich.
   n.set(p.x*1.1,p.y*.8-.05,p.z*1.1).normalize().addScaledVector(up,.7).normalize();nor.push(n.x,n.y,n.z);
   uv.push(zelle+(.004+.992*(spiegel?1-k/falten:k/falten))/4,.502+.496*(von+(1-von)*g));
   const licht=Math.min(1,.06+.62*Math.pow(Math.hypot(p.x,p.y*.85,p.z),1.5)+.38*Math.max(0,p.y));ton.push(licht,licht,licht)
  }
  for(let j=0;j<glieder;j++)for(let k=0;k<falten;k++){const e=start+j*(falten+1)+k,o=e+falten+1;index.push(e,e+1,o,e+1,o+1,o)}
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(ort,3));geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(ton,3));geo.setIndex(index);
 geo.name='strauch';Object.assign(geo.userData,{glieder,falten});return geo
}
let straeucher=null;
function strauchteile(){
 if(straeucher)return straeucher;
 const stoff=new T.MeshLambertMaterial({map:tex('bewuchs'),vertexColors:true,side:T.DoubleSide,alphaTest:.42});
 if(!small){stoff.normalMap=tex('bewuchs_n',true);stoff.normalScale.set(.7,.7)}
 stoff.onBeforeCompile=s=>{
  s.uniforms.seconds=tickUniform;
  s.vertexShader='uniform float seconds;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  transformed.x+=sin(seconds*1.44+instanceMatrix[3].x*1.3+instanceMatrix[3].z*.6+position.z*2.)*position.y*position.y*.022;`);
  // In der Ferne mitteln die kleineren Stufen der Karte die Deckung weg. Karten von der Kante lösen sich auf, sonst stehen sie als Spieße im Bild.
  s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`{vec2 px=vMapUv*vec2(2048.,1024.),du=dFdx(px),dv=dFdy(px);diffuseColor.a*=1.+.16*.5*log2(max(1.,max(dot(du,du),dot(dv,dv))));
  vec3 kante=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));diffuseColor.a*=smoothstep(.12,.45,abs(dot(kante,normalize(vViewPosition))));}
  #include <alphatest_fragment>`).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal*=faceDirection;\n#endif')
 };
 stoff.customProgramCacheKey=()=>'strauch';
 const formen=(karten,glieder,falten,weit)=>[0,1].map(art=>{const g=strauchform(art,karten,glieder,falten);g.userData.range=weit;return g});
 return straeucher={stoff,gross:small?formen(20,2,1,36):formen(40,3,2,48),klein:small?formen(10,1,1,42):formen(16,2,1,49)}
}
// Setzt einen Strauch in das laufende Bezugssystem (here(), facade()). Der Fuß folgt H(). `tiefe` drückt ihn an eine Wand, `leicht` nimmt die Form mit wenigen Karten.
function strauch(x,z,r,h,{dreh=0,ton=0xffffff,tiefe=1,y=H(x,z),leicht=false}={}){
 const {stoff,gross,klein}=strauchteile(),wurf=Math.abs(sin(x*12.9898+z*78.233)*437.585)%1;
 draw((leicht?klein:gross)[wurf<.55?0:1],stoff,C(ton).multiply(C(wurf<.55?0xd2eebc:0xb8dc9c)).multiplyScalar(.85+.35*wurf),x,y,z,r,h,r*tiefe,0,tiefe<1?(dreh%tau>tau/2?tau/2:0):dreh)
}
export {strauch};
