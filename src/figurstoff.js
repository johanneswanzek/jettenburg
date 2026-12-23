'use strict';
// Haut, Gewebe, Leder und Kopfbedeckungen der Figuren, dazu der Schatten unter ihren Füßen. Ohne eigene Karten. Wichtige Namen: hautlicht, gewebe, kopfputz, kopftuch, standflecken.
// Licht dringt in die Haut ein: Rot läuft an der Schattengrenze am weitesten herum, Blau am wenigsten.
import './details.js';
import {H,T,V,clamp,cos,pi,scene,sin,small} from './welt.js';
import {smoothHat} from './mimik.js';
import {hide,wool} from './leben.js';
const STREULICHT=(teil=>{
 const alt='reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
 if(!teil.includes(alt))throw new Error('three.js: Zeile für das Streulicht der Haut fehlt');
 return teil.replace(alt,`const vec3 weit=vec3(.27,.10,.06);
 reflectedLight.directDiffuse+=directLight.color*max(vec3(0.),(dot(geometryNormal,directLight.direction)+weit)/((1.+weit)*(1.+weit)))*BRDF_Lambert(material.diffuseColor);`)
})(T.ShaderChunk.lights_physical_pars_fragment);
function hautlicht(s){s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>',STREULICHT)}
// Gewebe und Leder der eingelesenen Kleidung: zwei vorhandene Kacheln über die feste Schnittform gelegt.
// Was in der Karte glatt und dunkel ist, gilt als Leder. Unten sammelt sich der Staub der Straße.
function gewebe(s){
 Object.assign(s.uniforms,{wollkarte:{value:wool},lederkarte:{value:hide}});
 s.vertexShader='varying vec3 wuchs;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwuchs=normal;');
 s.fragmentShader='varying vec3 wuchs;uniform sampler2D wollkarte,lederkarte;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  float hell=dot(diffuseColor.rgb,vec3(.3,.55,.15));
  float leder=(1.-smoothstep(.70,.90,roughnessFactor))*(1.-smoothstep(.16,.34,hell));
  float haut=(1.-smoothstep(.70,.90,roughnessFactor))*smoothstep(.2,.36,hell);
  float quer=smoothstep(.3,.7,wuchs.x*wuchs.x/(dot(wuchs.xz,wuchs.xz)+.001));
  vec3 faden=mix(texture2D(wollkarte,cut.xy*4.6).rgb,texture2D(wollkarte,cut.zy*4.6).rgb,quer);
  vec3 narbe=mix(texture2D(lederkarte,cut.xy*5.3).rgb,texture2D(lederkarte,cut.zy*5.3).rgb,quer);
  // Mittelwerte der beiden Karten in linearen Werten, damit die Helligkeit der Kleidung bleibt.
  float korn=mix(clamp(faden.g/.178,.4,1.7),clamp(narbe.g/.027,.4,1.8),leder);
  diffuseColor.rgb*=1.+1.15*(korn-1.)*(1.-haut);
  float staub=(1.-smoothstep(.01,.21,cut.y))*clamp(.55+1.3*(korn-1.)+.3*sin(cut.x*31.+4.*sin(cut.z*23.)),0.,1.);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.158,.130,.092)*(.8+.2*korn),.5*staub);
  roughnessFactor=mix(clamp(roughnessFactor-.12*leder*korn,.45,1.),1.,max(staub,.6*(1.-leder)*(1.-haut)));`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
  // Feine Fasern fangen am Umriss Himmelslicht.
  reflectedLight.indirectDiffuse*=1.+1.1*(1.-leder)*(1.-haut)*pow(1.-saturate(dot(normal,geometryViewDir)),3.);`)
}
// Cloth caps use a rolled lower edge and an asymmetric, creased crown.
function kopfputz(profile,kind=1){
 const g=new T.LatheGeometry(new T.SplineCurve(profile.map(([r,y])=>new T.Vector2(r,y))).getPoints(profile.length*2),small?36:48);
 const a=g.attributes.position;
 for(let i=0;i<a.count;i++){
  const x=a.getX(i),y=a.getY(i),z=a.getZ(i),w=Math.atan2(x,z);
  const v=clamp((y-.062)/.071,0,1),k=1+(.011+.031*v)*sin(w*12+v);
  // Zur Mitte hin läuft die Welle aus, sonst klafft dort eine Kerbe.
  const welle=clamp(Math.hypot(x,z)/.07,0,1)**2;
  a.setXYZ(i,x*k-.026*v*v,y+welle*(.005*sin(4*w+.5)+.003*cos(9*w+v)),z*k*1.08-.014)
 }
 g.computeVertexNormals();g.userData.fabric=kind;
 return g
}
const BARETT=[[.092,.047],[.105,.046],[.108,.063],[.102,.067],[.12,.08],[.116,.098],[.097,.12],[.063,.139],[.011,.142],[0,.14]];
const KREMPE=[[.092,.053],[.178,.046],[.185,.047],[.185,.054],[.11,.062],[.102,.11],[.081,.131],[.032,.137],[0,.133]];
// Kopftuch aus einem Stück: über der Stirn knapp, an den Schläfen herab und hinten bis auf die Schultern.
function kopftuch(){
 const spalten=48,kuppe=8,fall=9,pos=[],uv=[],idx=[],reihe=spalten+1;
 for(let j=0;j<=kuppe+fall;j++)for(let k=0;k<=spalten;k++){
  const a=(k/spalten*2-1)*pi,vorn=smoothHat(cos(a)),t=Math.max(0,j-kuppe)/fall;
  const oben=.036+.022*vorn,saum=oben-(1-T.MathUtils.smoothstep(cos(a),.10,.52))*(.205+.012*sin(3*a+1));
  const w=Math.min(1,j/kuppe)*pi/2,falte=sin(9*a+2*t)+.5*sin(17*a-t);
  const r=sin(w)*(.104+.004*vorn)+.0016*falte*sin(w)+t*(.011+.004*falte)-.012*sin(t*pi);
  const y=j<=kuppe?oben+(.139-oben)*cos(w):oben+(saum-oben)*t;
  // Hinten liegt der Haarknoten unter dem Tuch.
  const knoten=.024*Math.max(0,-cos(a))**3*Math.exp(-(((y+.012)/.05)**2));
  pos.push(r*sin(a),y,(r*1.14+knoten)*cos(a)-.014);uv.push(k/spalten*3,y*4);
  if(j&&k){const l=j*reihe+k;idx.push(l-reihe-1,l-1,l,l-reihe-1,l,l-reihe)}
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();
 const n=g.attributes.normal;
 for(let j=0;j<=kuppe+fall;j++){
  const l=j*reihe,r=l+spalten,m=V().fromBufferAttribute(n,l).add(V().fromBufferAttribute(n,r)).normalize();
  for(const i of [l,r])n.setXYZ(i,m.x,m.y,m.z)
 }
 g.userData.fabric=1;return g
}
// Weicher dunkler Fleck unter jeder Figur. Er bindet sie auch dort an den Boden, wo der Sonnenschatten fehlt oder grob ist.
const standflecken=(()=>{
 let mesh=null;const lage=new T.Matrix4(),nx=V(),ny=V(),nz=V();
 return {
  beginne(){
   if(!mesh){
    const g=new T.PlaneGeometry(1,1).rotateX(-pi/2);
    const mat=new T.MeshBasicMaterial({color:0,transparent:true,depthWrite:false,fog:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-6});
    mat.onBeforeCompile=s=>{
     s.vertexShader='varying vec2 fleck;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfleck=position.xz*2.;');
     s.fragmentShader='varying vec2 fleck;\n'+s.fragmentShader.replace('#include <map_fragment>','float rund=max(0.,1.-dot(fleck,fleck));diffuseColor.a*=.62*rund*rund;')
    };
    mesh=new T.InstancedMesh(g,mat,64);mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.renderOrder=1;mesh.name='standflecken';scene.add(mesh)
   }
   mesh.count=0
  },
  setze(x,z,groesse,winkel){
   if(mesh.count>=64)return;
   // Der Fleck folgt der Neigung des Bodens.
   const y=H(x,z),s=sin(winkel)*.2,c=cos(winkel)*.2;
   nz.set(s,H(x+s,z+c)-y,c).normalize();nx.set(c,H(x+c,z-s)-y,-s).normalize();ny.crossVectors(nz,nx);
   lage.makeBasis(nx.multiplyScalar(groesse),ny,nz.multiplyScalar(groesse)).setPosition(x,y+.012,z);
   mesh.setMatrixAt(mesh.count++,lage)
  },
  fertig(){mesh.instanceMatrix.needsUpdate=true},
  anzahl:()=>mesh?mesh.count:0
 }
})();
export {BARETT,KREMPE,gewebe,hautlicht,kopfputz,kopftuch,standflecken};
