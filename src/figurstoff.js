'use strict';
// Haut, Gewebe, Leder und Kopfbedeckungen der Figuren, dazu der Schatten unter ihren Füßen. Ohne eigene Karten. Wichtige Namen: gesichtshaut, hautlicht, gewebe, kopfputz, kopftuch, standflecken.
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
// Gesichtshaut in Ruhekoordinaten: Poren, Flecken, Röte, Glanz und ein gemalter Bart.
// `bart` ist ein GLSL-Ausdruck für seine Stärke, leer heißt ohne Bart. `farbe` und `deckung` gelten nur mit Bart.
function gesichtshaut(s,bart='',farbe='vec3(.043,.024,.016)',deckung='.86+.13*comb+.09*mottle'){
 hautlicht(s);
 s.vertexShader='varying vec3 skinPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n skinPoint=position;');
 s.fragmentShader=`
  varying vec3 skinPoint;
  float skinHash(vec2 q){
    vec3 v=fract(q.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float skinNoise(vec2 q){
    vec2 p=floor(q),f=fract(q);
    f=f*f*(3.-2.*f);
    return mix(mix(skinHash(p),skinHash(p+vec2(1.,0.)),f.x),
               mix(skinHash(p+vec2(0.,1.)),skinHash(p+1.),f.x),f.y);
  }
  `+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  // Rest coordinates keep freckles and whiskers anchored during speech.
  vec3 xy=skinPoint*1000.;
  float u=abs(xy.x),down=-xy.y;
  vec2 skinUV=vec2(xy.x*(1.46-.005*xy.z),down-.16*xy.z);
  float footprint=length(fwidth(skinUV));
  float detail=1.-smoothstep(.65,2.4,footprint);
  float pore=(skinNoise(skinUV*1.14)-.5)*detail;
  float cloud=skinNoise(skinUV*.115)-.5;
  float mottle=skinNoise(skinUV*.43)-.5;
  float cheek=1.-smoothstep(3.,31.,length(vec2(u-39.,down-29.)));
  float nose=1.-smoothstep(4.,20.,length(vec2(xy.x,down-37.)));
  float flush=(.72*cheek+nose)*smoothstep(38.,80.,xy.z);
  float underEye=1.-smoothstep(1.,14.,length(vec2(.73*(u-34.),down-12.)));
  float freckle=smoothstep(.316,.478,mottle+.16*cloud)*flush;
  diffuseColor.rgb*=vec3(1.+.069*flush+.064*cloud,1.-.085*flush,1.-.075*flush-.029*cloud)
     *(1.+.12*pore+.075*mottle+.06*cloud-.115*freckle)
     *(1.-.079*underEye*smoothstep(42.,71.,xy.z));
  float socketLight=1.-smoothstep(3.,16.,length(vec2(.67*(u-32.),down+1.)));
  totalEmissiveRadiance+=vec3(.012,.006,.004)*socketLight*smoothstep(56.,74.,xy.z);
  // Stirn, Nase und Lippen glänzen, Wangen und Bart sind matt.
  float lippe=(1.-smoothstep(14.,25.,u))*(1.-smoothstep(5.,9.,abs(down-65.)))*smoothstep(66.,76.,xy.z);
  float glanz=max(max(nose,.8*lippe),.75*(1.-smoothstep(12.,44.,length(vec2(u*.7,down+42.)))));
  float beard=0.;
  ${bart?`
   float line=84.-.74*u+5.*sin(.149*u)+2.*sin(.215*xy.x)+cloud*6.;
   float chin=smoothstep(line-4.,line+21.,down)*smoothstep(5.,40.,xy.z)
       *max(smoothstep(68.,88.,down),smoothstep(16.,33.,u));
   float lip=down-.31*u;
   float whisker=smoothstep(46.,53.,lip)*(1.-smoothstep(55.,61.,lip))
      *(1.-smoothstep(20.,32.,u))*smoothstep(59.,78.,xy.z)*(.71+.29*smoothstep(0.,4.,u));
   beard=max(chin,whisker)*(${bart});
   float comb=skinNoise(vec2((u+down*(.18-whisker))*.78,down*.19))-.5;
   vec3 tint=${farbe}*(1.+.56*comb+.29*cloud);
   diffuseColor.rgb=mix(diffuseColor.rgb,tint,beard*(${deckung}));
  `:''}
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(clamp(.70-.24*glanz-.3*pore+.12*mottle,.36,.9),.9,beard);`)
}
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
  a.setXYZ(i,x*k-.026*v*v,y+.005*sin(4*w+.5)+.003*cos(9*w+v),z*k*1.08-.014)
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
export {BARETT,KREMPE,gesichtshaut,gewebe,hautlicht,kopfputz,kopftuch,standflecken};
