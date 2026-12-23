'use strict';
// Haut und Kopfbedeckungen der Figuren, dazu der Schatten unter ihren Füßen. Ohne eigene Karten. Wichtige Namen: hautlicht, kopfputz, standflecken.
// Licht dringt in die Haut ein: Rot läuft an der Schattengrenze am weitesten herum, Blau am wenigsten.
import './details.js';
import {H,T,V,clamp,cos,pi,scene,sin,small} from './welt.js';
const STREULICHT=(teil=>{
 const alt='reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
 if(!teil.includes(alt))throw new Error('three.js: Zeile für das Streulicht der Haut fehlt');
 return teil.replace(alt,`vec3 weit=vec3(.27,.10,.06)*HAUTTEIL;
 reflectedLight.directDiffuse+=directLight.color*max(vec3(0.),(dot(geometryNormal,directLight.direction)+weit)/((1.+weit)*(1.+weit)))*BRDF_Lambert(material.diffuseColor);`)
})(T.ShaderChunk.lights_physical_pars_fragment);
// `anteil` ist ein Ausdruck im Shader: wie viel Haut an dieser Stelle liegt.
// `anteil`: GLSL-Ausdruck, wie viel eines Bildpunkts Haut ist.
function hautlichtTeil(s,anteil){s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>',STREULICHT.replace('HAUTTEIL',anteil))}
// Eigene Funktion, weil three.js an `onBeforeCompile` als zweites Argument den Renderer übergibt.
function hautlicht(s){hautlichtTeil(s,'1.')}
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
export {BARETT,KREMPE,hautlicht,hautlichtTeil,kopfputz,standflecken};
