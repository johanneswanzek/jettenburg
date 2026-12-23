'use strict';
// Kleidung am Skelett, Gangarten. Wichtige Namen: anziehen, belebt.
// Imported, weighted meshes and joint tracks. All joints use the common rest axes in metres.
import {feineHaende,mitHaenden,nahOhneHaende} from './griffe.js';
import {C,T,V,clamp,cos,dist,file,pi,scene,sin,small,tau,tex} from './welt.js';
import {decode,holeDaten} from './details.js';
import {gewebe} from './figurstoff.js';
import {group,linen,wool,woolN} from './leben.js';
import {SAUM_GRENZE,saumSchritt} from './saum.js';
import {still} from './regie.js';
import {spaeter} from './nachladen.js';
const schneiderei={};
// Ein Netz besteht aus Punkten, Normalen, Kartenlage, Knochen, Gewichten und Dreiecken. So liegen die Teile auch in assets/modelle/kleid_*.bin: vorn sechs Längen in Byte, dann jedes Teil auf vier Byte aufgefüllt.
const NETZTEILE=[Int16Array,Int8Array,Int16Array,Uint8Array,Uint8Array,Uint16Array];
// Local body axes, neckline height and shoulder span for each garment.
const masse={
 kittel:[.922,1.012,.963,1.446,1.091],tracht:[1.064,1.113,1.03,1.293,.853],wams:[.87,.954,.963,1.53,1.17],
 kaufmann:[.915,.975,.963,1.517,1.17],wirt:[.94,1.05,.975,1.411,1.04],leinen:[.98,1.01,1,1.45,.96]
};
function gewand(o,id,man,extra){
 if(o.talar)return 'kittel';
 if(!extra)return ['tracht','kittel','wirt','tracht','wams','leinen'][id];
 if(o.child)return man?'kittel':'tracht';
 if(!man)return (id%6===0||id%10===4)?'leinen':'tracht';
 if(id===13||id===29)return 'kaufmann';
 if(id===7||id===19||id===27)return 'wams';
 return id%4===1?'wirt':'kittel'
}
// Zwei relative Formziele für den Nachlauf des Saums: 0 bei negativer, 1 bei positiver `lage` (saum.js).
// Alle Figuren in Leinen teilen sie sich, eigen sind ihnen nur die beiden Einflusswerte.
function saumziele(geo,ringe){
 const ruhe=geo.attributes.position,achse=.025;
 // Der erste und der letzte Meridian liegen aufeinander und bekommen dieselbe Normale, sonst zeigt sich dort eine Naht.
 const normalen=g=>{
  g.computeVertexNormals();
  const n=g.attributes.normal;
  for(let i=0,j=n.count-ringe;i<ringe;i++,j++){
   const m=V().fromBufferAttribute(n,i).add(V().fromBufferAttribute(n,j)).normalize();
   n.setXYZ(i,m.x,m.y,m.z);n.setXYZ(j,m.x,m.y,m.z)
  }
  return n
 };
 const grund=normalen(geo),orte=[],richtungen=[];
 for(const seite of [-1,1]){
  const hilfe=geo.clone(),a=hilfe.attributes.position;
  for(let i=0;i<a.count;i++){
   const x=ruhe.getX(i),y=ruhe.getY(i),z=ruhe.getZ(i)-achse,r=dist(x,z);
   const stark=1-T.MathUtils.smoothstep(y,.20,.82),w=seite*SAUM_GRENZE*stark;
   // Auf der nachziehenden Seite wirft der Stoff eine einzelne Falte, so breit wie eine der vorhandenen.
   const falte=stark*Math.max(0,seite*x/r)**24,weit=1+.011*falte/r;
   a.setXYZ(i,weit*(x*cos(w)+z*sin(w)),y+.006*falte,weit*(z*cos(w)-x*sin(w))+achse)
  }
  const n=normalen(hilfe);
  for(const [ziel,von,liste] of [[a,ruhe,orte],[n,grund,richtungen]]){
   liste.push(new T.Float32BufferAttribute(ziel.array.map((q,i)=>q-von.array[i]),3))
  }
  hilfe.dispose()
 }
 geo.morphAttributes={position:orte,normal:richtungen};geo.morphTargetsRelative=true
}
// A flared kirtle. Pleats are attached to hips, thighs and calves with soft weights.
function faltenrock(mesh,puppet,ink,id){
 const {data}=schneiderei.leinen;
 if(!data.skirt){
  const sections=[[.138,.32,.30],[.149,.322,.301],[.155,.323,.302],[.164,.321,.301],[.193,.317,.297],[.201,.316,.296],[.23,.312,.289],[.32,.302,.277],[.46,.284,.25],[.575,.27,.222],[.73,.255,.204],[.89,.224,.175],[.99,.191,.164],[1.028,.168,.141],[1.045,.163,.138],[1.081,.155,.132],[1.1,.139,.122]];
  const geo=new T.LatheGeometry(sections.map(([y,x])=>new T.Vector2(x,y)),80);
  const a=geo.attributes.position,uv=geo.attributes.uv;
  const col=[],sk=[],sw=[];
  for(let i=0;i<a.count;i++){
   const k=i%sections.length,[y,rx,rz]=sections[k],u=uv.getX(i),r=u*tau,p=sin(r),q=cos(r);
   const swing=clamp((1.06-y)*1.78,0,1),bias=clamp(.5+p*1.7,0,1);
   const fold=sin(14*r+y*.78)+.41*sin(27*r-y*2.7)+.21*cos(39*r);
   const volume=1+(.029+.023*swing)*fold;
   a.setXYZ(i,rx*p*volume,y+swing*(.009*sin(3*r+y*3)+.005*cos(11*r)),rz*q*volume+.025);
   uv.setXY(i,u*3,y*1.83);
   const free=clamp((1.02-y)/.33,0,1)*.84,lower=clamp((.55-y)*3.1,0,1)*.75;
   sk.push(0,1,5,p>-1e-9?2:6);
   sw.push(1-free,free*(1-lower)*bias,free*(1-lower)*(1-bias),free*lower);
   const trim=k===2||k===4||k===14;
   let c=trim?V(2.4,1.65,.87):k>=13?V(.34,.18,.12):V(1,.97,.99).multiplyScalar((.81+.12*fold)*(.64+.36*swing));
   col.push(c.x,c.y,c.z)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(sk,4));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));
  saumziele(geo,sections.length);data.skirt=geo
 }
 const mat=new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:ink.clone().multiplyScalar(5.4),roughness:.92,side:T.DoubleSide,vertexColors:true});
 const dress=new T.SkinnedMesh(data.skirt,mat);dress.bind(mesh.skeleton,mesh.bindMatrix);
 dress.boundingSphere=mesh.boundingSphere;dress.castShadow=dress.receiveShadow=true;puppet.add(dress);
 return dress
}
// Der Talar eines Geistlichen: glatte Bahn bis zu den Knöcheln über dem Kittel, Strick um die Hüfte, Holzkreuz auf der Brust.
let talarbahn;
function talar(mesh,puppet,ink,brust){
 if(!talarbahn){
  const ringe=[[.05,.318,.262],[.056,.328,.272],[.075,.33,.274],[.2,.32,.264],[.4,.304,.247],[.6,.286,.23],[.75,.264,.214],[.88,.24,.2],[.96,.214,.186],[1.0,.194,.172],[1.02,.2,.178],[1.07,.206,.182],[1.1,.17,.14]],col=[],sk=[],sw=[];
  talarbahn=new T.LatheGeometry(ringe.map(([y,x])=>new T.Vector2(x,y)),64);
  const a=talarbahn.attributes.position,uv=talarbahn.attributes.uv;
  for(let i=0;i<a.count;i++){
   const [y,rx,rz]=ringe[i%ringe.length],r=uv.getX(i)*tau,p=sin(r),q=cos(r),fall=clamp((1-y)*1.6,0,1);
   // Wenige tiefe Röhrenfalten, die erst unter dem Strick aufgehen.
   const falte=sin(9*r+.6*sin(2*r))+.35*sin(17*r+y),weite=1+(.008+.03*fall)*falte,frei=clamp((.98-y)/.4,0,1)*.5,links=clamp(.5+p*1.7,0,1);
   a.setXYZ(i,rx*p*weite,y+.006*fall*sin(3*r),rz*q*weite+.03);uv.setXY(i,uv.getX(i)*3,y*1.83);
   sk.push(0,1,5,0);sw.push(1-frei,frei*links,frei*(1-links),0);
   const hell=.8+.2*falte*fall;col.push(hell,hell,hell)
  }
  talarbahn.setAttribute('color',new T.Float32BufferAttribute(col,3));talarbahn.setAttribute('skinIndex',new T.Uint16BufferAttribute(sk,4));talarbahn.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));
  talarbahn.computeVertexNormals()
 }
 const bahn=new T.SkinnedMesh(talarbahn,new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:ink.clone().multiplyScalar(3.4),roughness:.95,side:T.DoubleSide,vertexColors:true}));
 bahn.bind(mesh.skeleton,mesh.bindMatrix);bahn.boundingSphere=mesh.boundingSphere;bahn.castShadow=bahn.receiveShadow=true;puppet.add(bahn);
 const teil=(form,farbe,x,y,z)=>{const m=new T.Mesh(form,new T.MeshStandardMaterial({color:farbe,roughness:.85}));m.position.set(x,y,z);m.castShadow=true;brust.add(m);return m};
 const strick=teil(new T.TorusGeometry(1,.045,8,48),0x9a8258,0,-.31,.02);strick.rotation.x=pi/2;strick.scale.set(.205,.184,.24);
 for(const x of [.055,.085])teil(new T.CylinderGeometry(.007,.008,.34+x,8),0x9a8258,x,-.49,.2).rotation.x=-.07;
 teil(new T.BoxGeometry(.016,.105,.012),0x7a5632,0,-.15,.186);teil(new T.BoxGeometry(.066,.016,.013),0x7a5632,0,-.128,.186);
 for(const s of [-1,1]){const m=teil(new T.CylinderGeometry(.0025,.0025,.12,5),0x4a3826,s*.028,-.045,.18);m.rotation.z=-s*.48}
}
function schnitt(typ){
 if(schneiderei[typ])return schneiderei[typ];
 const data=KLEID[typ];
 const fetchTex=(s)=>{const a=tex(typ+'_'+s,s!=='farbe');a.flipY=false;return a};
 const map=fetchTex('farbe'),normalMap=fetchTex('relief'),roughnessMap=fetchTex('stoff');
 function netz([p,n,u,j,w,f]){
  const g=new T.BufferGeometry(),dec=(s,k)=>Float32Array.from(s,x=>x/k);
  g.setAttribute('position',new T.BufferAttribute(dec(p,12000),3));
  g.setAttribute('normal',new T.BufferAttribute(n,3,true));
  g.setAttribute('uv',new T.BufferAttribute(dec(u,30000),2));
  g.setAttribute('skinIndex',new T.BufferAttribute(j,4));
  g.setAttribute('skinWeight',new T.BufferAttribute(Float32Array.from(w,k=>k/255),4));
  g.setIndex(new T.BufferAttribute(f,1));
  if(typ==='tracht'){
   const v=g.attributes.position;
   for(let i=0;i<v.count;i++){
    const y=v.getY(i),x=Math.abs(v.getX(i));
    const radial=Math.hypot(x-.114,v.getZ(i)+.038);
    const hem=clamp(Math.min((y-.379)/.065,(.89-y)/.445),0,1)*clamp(Math.max((radial-.072)/.036,(y-.53)/.12),0,1);
    const hand=clamp((x-.244)*17,0,1)*clamp((y-.59)*13,0,1);
    v.setY(i,y-.153*hem*(1-hand));
    v.setZ(i,v.getZ(i)*(1+.077*hem*(1-hand)))
   }
  }
  // Tuck the old neckline below the folded collar before binding.
  const rim=masse[typ][3];
  const v=g.attributes.position;
  for(let i=0;i<v.count;i++){
   const k=clamp(1-(rim-v.getY(i))/.092,0,1);
   v.setXYZ(i,v.getX(i)*(1-.18*k*k),v.getY(i)-.023*k,v.getZ(i)*(1-.26*k))
  }
  if(typ==='leinen'){
   // Unter dem Rock bis knapp unter den Bund weglassen, sonst sticht der Körper im Gang durch den Stoff.
   const faces=g.index.array,kept=[];
   for(let j=0;j<faces.length;j+=3){
    const y=v.getY(faces[j]);
    if(y<.184||y>1.03||Math.abs(v.getX(faces[j]))>.262)kept.push(faces[j],faces[j+1],faces[j+2])
   }
   g.setIndex(kept)
  }
  new T.SkinnedMesh(g).normalizeSkinWeights();
  return g
 }
 const fern=netz(data.fern.map((s,k)=>decode(s,NETZTEILE[k])));data.fern=null;
 const puppen=[];
 // Das feine Netz für die Nähe folgt nach dem Startknopf. Bis dahin ist auch von nahem das grobe zu sehen.
 spaeter(()=>3,async()=>{
  const roh=await holeDaten(file('kleid_'+typ+'.bin')),laengen=new Uint32Array(roh,0,6);let ab=24;
  const nah=netz(NETZTEILE.map((art,k)=>{const teil=new art(roh,ab,laengen[k]/art.BYTES_PER_ELEMENT);ab+=laengen[k]+3&~3;return teil}));
  return()=>{schneiderei[typ].nah=nah;for(const p of puppen)p.nah=p.extra?nah:nahOhneHaende(nah,data)}
 });
 return schneiderei[typ]={map,normalMap,roughnessMap,nah:fern,fern,data,puppen}
}
function anziehen(o,id,man,extra){
 const typ=gewand(o,id,man,extra);o.gewand=typ;
 const {map,normalMap,roughnessMap,nah,fern,data,puppen}=schnitt(typ);
 const pigment=[0x7c4030,0x3b5060,0x6e4433,0x4b5b43,0x71503c,0x43496a,0x80683f,0x683a47];
 const ink=C(o.stoff??pigment[extra?(id*3+2)%8:id]);
 const mat=new T.MeshStandardMaterial({map,normalMap,roughnessMap,roughness:.98,side:T.DoubleSide});
 mat.normalScale.set(.82,-.82);
 mat.customProgramCacheKey=()=> 'flachs'+typ+man+(o.stoff===undefined?'':'stoff');
 mat.onBeforeCompile=s=>{
  s.uniforms.thread={value:ink};
  s.vertexShader='varying vec3 cut;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncut=position;');
  s.fragmentShader='varying vec3 cut;uniform vec3 thread;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec3 c=diffuseColor.rgb;
  float lum=dot(c,vec3(.3,.55,.15));
  float mask=1.-smoothstep(.19,.27,abs(cut.x))*smoothstep(.67,.84,cut.y)*(1.-smoothstep(1.17,1.28,cut.y));
  // Komprimierte Karten bringen die Färbung in der Deckkraft mit (schreibeMaske in tools/kleine-karten.js), aus ihren Farben gerechnet gäbe es Flecken.
  float dye=(diffuseColor.a<.9?diffuseColor.a/.75:smoothstep(.21,.50,max(c.r-c.g,max(c.b-c.g,c.g-c.r))/(lum+.014)))*mask;
  dye*=${man?'smoothstep(.455,.56,cut.y)':'smoothstep(.26,.35,cut.y)'};
  ${typ==='leinen'?'c*=mix(vec3(.50,.33,.21),vec3(1.),smoothstep(.20,.26,cut.y));dye=.69*smoothstep(.94,1.18,cut.y)*(1.-smoothstep(.15,.20,abs(cut.x)));':typ==='kaufmann'?'dye=max(dye,.79*(1.-smoothstep(.88,.94,cut.y)));c*=vec3(.72,.67,.58);':typ==='wirt'?'dye=max(dye,.74*smoothstep(.46,.69,cut.y)*(1.-smoothstep(.18,.28,abs(cut.x))));c=mix(c,vec3(lum),.37);':''}
  ${['wirt','leinen','kaufmann'].includes(typ)?'float hand=smoothstep(.31,.38,abs(cut.x))*(1.-smoothstep(.88,.96,cut.y));c=mix(c,vec3(.75,.38,.225)*(.53+lum),hand*.95);dye*=1.-hand;':''}
  // Ein eigener Stoff färbt das ganze Gewand gleichmäßig ein, nur die Hände nicht.
  ${o.stoff===undefined?'':'dye=1.-smoothstep(.31,.38,abs(cut.x))*(1.-smoothstep(.88,.96,cut.y));lum=mix(lum,.09+.25*lum,dye);'}
  vec3 panel=mix(vec3(lum),c,.86);
  ${man?'':'panel=mix(panel,vec3(.058,.041,.028)+lum*.31,.89*smoothstep(.22,.27,cut.y)*(1.-smoothstep(.065,.098,length(vec2(abs(cut.x)-.115,cut.z+.041))))*(1.-smoothstep(.33,.38,cut.y)));'}
  // Helle Bahnen nehmen die Farbe nur begrenzt an, sonst leuchten sie.
  diffuseColor.rgb=mix(panel,thread*6.8*lum/(1.+1.7*lum),dye*.87);`);
  gewebe(s)
 };
 const puppet=new T.Group(),joints=data.pos.map(()=>new T.Bone()),by={};
 data.parents.forEach((p,j)=>{
  let b=joints[j];b.name=data.names[j];by[b.name]=b;b.position.fromArray(data.pos[j]);
  if(p>=0)b.position.sub(V(...data.pos[p]));
  (p<0?puppet:joints[p]).add(b)
 });
 const mesh=new T.SkinnedMesh(fern,mat);
 puppet.add(mesh);puppet.updateMatrixWorld(true);mesh.bind(new T.Skeleton(joints));
 mesh.boundingSphere=new T.Sphere(V(0,.88,0),1.2);mesh.castShadow=mesh.receiveShadow=true;
 const rock=typ==='leinen'?faltenrock(mesh,puppet,ink,id):null;
 if(o.talar)talar(mesh,puppet,ink,by.Spine);
 const [sx,y,sz]=masse[typ],build=extra?o.child?-.045:.093*sin(id*2.37):[.043,.075,-.079,-.04,.037,-.016][id];
 const x=sx*(1+build),z=sz*(1+build*.93);
 puppet.scale.set(x,y,z);
 const hip=joints[0],rest=hip.position.clone();puppet.position.z=-rest.z*z;
 const anchor=new T.Group();by.Head.add(anchor);anchor.scale.set(1/x,1/y,1/z);
 anchor.position.set(0,(o.child?1.633:man?1.622:1.607)/y-data.pos[17][1],.026/z+rest.z-data.pos[17][2]);
 const head=o.head;
 if(extra){
  o.parts=o.parts.filter(({part})=>{for(let p=part;p;p=p.parent)if(p===head)return true;return false});
  scene.add(o.root);o.body.remove(head);o.root.remove(o.body);
  for(const l of o.limbs)o.root.remove(l.leg)
 }else{
  o.root.remove(o.body,o.waist);for(const l of o.legs)o.root.remove(l.leg);
  const palm=feineHaende(o,by,id,man);
  const pivot=group(palm,.044,-.075,.008);pivot.scale.set(1/x,1/y,1/z);
  pivot.add(o.gift);o.gift.position.set(0,0,.025);
  const t=group(palm,.034,-.077,.011);t.add(o.tool);o.tool.position.set(0,0,0);
  if(id===0||id===3){
   const workpiece=o.gift.children[0].clone();workpiece.position.x=.027;
   o.tool.add(workpiece)
  }
 }
 anchor.add(head);head.position.set(0,0,0);
 // A folded linen band at the cut neckline closes the opening when looking up.
 const collar=group(by.neck);collar.scale.set(1/x,1/y,1/z);
 collar.position.z=typ==='wams'?.063:typ==='leinen'?.029:.003;
 if(typ==="wirt")collar.position.y=-.042;
 // Measurements from the neck joint in mm. Side, front and back radii,
 // shoulder and chest hem levels, fullness of gathers, cloth and selvedge.
 const rounded=extra?id%2:id===3;
 const style=typ==='tracht'?(rounded?'round':'kerchief'):typ;
 const [span,front,back,sideY,chest,fold,dye,thread]={
  kerchief:[181,156,146,-14,-132,6,0xe9d8b8,0x964639],
  round:   [186,168,155,-33,-102,8,0xcac1a3,0x575842],
  leinen:  [212,176,151,-19,-128,7,0x687d97,0xe2c895],
  kittel:  [169,130,187, 20, -32,2,0x826145,0xe0bb81],
  wams:    [178,140,157, 11, -62,4,0x60413b,0xbe9061],
  wirt:    [155,143,131, 18, -25,3,0xc8b992,0x604334],
  kaufmann:[186,140,159,  6, -30,3,0x563947,0xdaba74]
 }[style];
 const tint=o.talar?o.stoff:extra?[0xb3a081,0x806848,0x736759,0x9e785a,0xd4c59e,0x665549][id%6]:dye;
 const scarf=new T.MeshStandardMaterial({map:wool,normalMap:linen,normalScale:new T.Vector2(.29,.29),
  vertexColors:true,side:T.DoubleSide,roughness:.98});
 // Work the coloured thread into the wool, without extra geometry or draws.
 scarf.customProgramCacheKey=()=>'saum';
 scarf.onBeforeCompile=s=>{
  s.uniforms.trimDye={value:C(o.talar?o.stoff:extra?0xb7a682:thread).multiplyScalar(3.55)};
  s.uniforms.braid={value:style==='leinen'||style==='kaufmann'||style==='round'?1:style==='wirt'||style==='kittel'?-1:0};
  s.fragmentShader='uniform vec3 trimDye;uniform float braid;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 stitch=vec2(vMapUv.x*20.,(vMapUv.y-.29)*16.);
  float aa=clamp(fwidth(stitch.y),.035,.49);
  float row=abs(stitch.y);
  float lozenge=abs(fract(stitch.x)-.5);
  float motif=abs(lozenge+row-.42);
  float hem=abs(row-.61);
  float seam=1.-smoothstep(.043,.043+aa,hem);
  float crossStitch=1.-smoothstep(.038,.038+aa,motif);
  float dash=1.-smoothstep(.06,.06+aa,row);
  float detail=braid>0.?crossStitch:dash*step(.23,fract(stitch.x*3.));
  if(braid<0.) seam=0.;
  float fade=1.-smoothstep(.14,.55,max(fwidth(stitch.x),aa));
  diffuseColor.rgb=mix(diffuseColor.rgb,trimDye*sampledDiffuseColor.rgb,max(seam,detail)*fade*.93);`)
 };
 // A rolled inner edge, a single bias-cut panel and a doubled, turned hem.
 // Each row is [distance to hem, lift, radial offset, occlusion].
 const rows=[ [0,-38,-44,.37],[0,0,-38,.58],[0,4,-18,.93],[0,1,-4,1],
  [.05,0,0,.92],[.13,-3,0,.74],[.21,0,0,.95],[.34,0,0,1],[.48,0,0,1],
  [.62,0,0,1],[.74,0,0,1],[.84,0,0,1],[.94,1,1,1],[.97,0,1,.81],
  [1,0,2,1],[1,-4,0,.77],[1,-8,-7,.45],[1,-40,-55,.38] ];
 const count=extra?32:56;
 const g=new T.LatheGeometry(rows.map(([t])=>new T.Vector2(2-t,1-t)),count);
 const {position:pos,uv}=g.attributes,colors=[],cloth=C(tint).multiplyScalar(3.55);
 const width=1+build*.73;
 for(let i=0;i<pos.count;i++){
  const k=i%rows.length,[t,lift,offset,shade]=rows[k],u=Math.floor(i/rows.length)/count,a=-tau*u;
  const p=sin(a),q=cos(a),f=Math.max(0,q),r=Math.max(0,-q);
  const bias=style==='leinen'?24*p:style==='wams'?-7*p:style==='round'?13*p:4*p;
  const point=style==='kerchief'?1-Math.abs(p):style==='wams'?f**4:f*f;
  const hem=sideY+(chest-sideY)*(q>0?point:0)-r*r*22+bias+4*sin(3*a+id);
  const top=(style==='kittel'?87:man?77:67)-f*f*(style==='leinen'?23:12)+3*sin(2*a+id);
  const ripple=sin(9*a+id+t*.89)+.42*cos(15*a-2*t)+.64*sin(4*a+id);
  const gather=fold*ripple*(.25+.75*t);
  const drop=top+(hem-top)*t+lift+gather*(1-t*.58);
  const dx=91+(span*width-91)*t+offset+gather;
  const dz=83+((q>0?front:back)*width-83)*t+offset+gather;
  pos.setXYZ(i,p*dx*.001,drop*.001,q*dz*.001);
  uv.setXY(i,u*2,.29+(.84-t)*.48+(k<3?(3-k)*.039:k>14?(14-k)*.03:0));
  const occlusion=shade*(.91+.083*ripple);
  colors.push(cloth.r*occlusion,cloth.g*occlusion,cloth.b*occlusion)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.computeVertexNormals();
 const nm=g.attributes.normal;
 for(let i=0;i<rows.length;i++){
  const j=pos.count-rows.length+i;
  const n=V().fromBufferAttribute(nm,i).add(V().fromBufferAttribute(nm,j)).normalize();
  nm.setXYZ(i,n.x,n.y,n.z);nm.setXYZ(j,n.x,n.y,n.z)
 }
 const band=new T.Mesh(g,scarf);band.castShadow=band.receiveShadow=true;collar.add(band);
 if(!extra&&(id===0||id===4||id===5)){
  const brooch=new T.Group(),index=(id===5?6:id===4?55:52)*rows.length+8;
  const normal=V().fromBufferAttribute(nm,index);
  brooch.position.fromBufferAttribute(pos,index).addScaledVector(normal,.005);
  brooch.quaternion.setFromUnitVectors(V(0,0,1),normal);
  brooch.rotateZ(-.14*id);
  collar.add(brooch);
  const brass=new T.MeshStandardMaterial({color:id===4?0xb3ada0:0xc99750,metalness:.48,roughness:.36});
  const pin=new T.Mesh(new T.TorusGeometry(.018,.0027,8,32),brass);
  const bar=new T.Mesh(new T.CylinderGeometry(.001,.002,.046,8),brass);
  bar.rotation.z=1.1;bar.position.z=.002;
  brooch.add(pin,bar)
 }
 if(extra&&o.child)head.scale.set(1.19,1.14,1.2);
 o.root.add(puppet);
 o.puppe={mesh,rock,nah:extra?nah:nahOhneHaende(nah,data),fern,joints,by,rest,puppet,data,extra,man,id,age:0};puppen.push(o.puppe);
}
const poseA=new T.Quaternion(),poseB=new T.Quaternion(),poseV=new T.Vector3(),poseE=new T.Euler();
function belebt(o,t,dt,d,walk,phase,run=false){
 const {mesh,nah,fern,joints:b,by,rest,puppet,data,extra,man,id}=o.puppe;
 mesh.geometry=d<(small?5.7:9.5)?nah:fern;
 mesh.castShadow=d<(small?10:21);
 if(!extra)mitHaenden(o,t,d);
 const a=data.tracks[run?'run':'walk'],n=a.r.length-1,at=((phase%1)+1)%1*n,i=Math.floor(at),f=at-i;
 const h=b[0],s=sin(t*1.95+id),q=o.settle??sin(t*.76+id*2.7);
 const set=(bone,x,y,z)=>bone.quaternion.setFromEuler(poseE.set(x,y,z,'XYZ'));
 for(let k=0;k<b.length;k++)b[k].quaternion.identity();
 h.position.copy(rest);h.position.x+=.016*q*(1-walk);h.position.y-=.005*(1-walk);
 const advance=o.advance||0;
 h.position.y-=.022*advance;
 set(h,.015,.029*q,-.009*q);
 set(by.Spine02,.035*o.body.rotation.x,0,.01*q);
 set(by.Spine01,.31*o.body.rotation.x,.42*o.body.rotation.y,.36*o.body.rotation.z);
 set(by.Spine,.56*o.body.rotation.x+.012*s,.46*o.body.rotation.y,.52*o.body.rotation.z);
 for(let k=0;k<2;k++){
  const side=k?'Left':'Right',j=k?1:-1,arm=by[side+'Arm'],fore=by[side+'ForeArm'],hand=by[side+'Hand'];
  const action=extra?o.limbs[k]:o.arms[k];
  const r=action.arm.rotation,e=action.elbow.rotation;

  // Calibrate the relaxed arm against each imported bind pose.
  const upper=extra?(man?.45:.41):Math.atan2(Math.abs(fore.position.x),-fore.position.y)-.088;
  const lower=extra?.21:Math.atan2(Math.abs(hand.position.x),-hand.position.y)-upper-.06;
  const lift=extra?0:clamp((-r.x-.08)*.13,0,.105);
  set(by[side+'Shoulder'],0,-j*lift*.72,j*lift*.53);
  set(arm,r.x*.86,r.y,r.z-j*upper);
  set(fore,e.x*.85,e.y,e.z-j*lower);
  set(hand,-.045+.023*s,j*.09,-.073*j);
  if(!extra)hand.quaternion.multiply(action.wrist.quaternion);
  if(!extra&&!k){
   hand.rotation.y+=.51*(o.grip||0);
   hand.rotation.x-=.33*(o.grip||0)*(1-advance)
  }
  if(!extra&&!k&&o.offer>0){
   hand.rotation.x-=.52*o.offer;
   hand.rotation.z+=.25*o.offer
  }
  const thigh=by[side+'UpLeg'],knee=by[side+'Leg'];
  const shift=.018*q,soft=.032*(1-j*q);
  const step=clamp(advance*1.65-(k?.65:0),0,1);
  const swing=sin(pi*step)**2*.52;
  const reach=((o.reach||0)*(advance-(k?.49:1.51)*step))/.82;
  set(thigh,-.066-soft*.52+reach-.52*swing,.064*j,-.036*j-shift);set(knee,.09+soft+swing,0,0);
  set(by[side+'Foot'],-.03-.48*soft-reach-.48*swing,.024*j,shift)
 }
 const amt=clamp(walk,0,1);
 if(amt>.001){
  for(let k=0;k<b.length;k++){
   let amount=amt;
   if(k===17||k===16)amount*=.53;
   if(extra&&o.wave&&k>=20)amount*=.1;
   poseA.fromArray(a.r[i][k]);poseB.fromArray(a.r[i+1][k]);poseA.slerp(poseB,f);
   b[k].quaternion.slerp(poseA,amount)
  }
  poseV.fromArray(a.off[i]);poseV.lerp(poseCVec.fromArray(a.off[i+1]),f);
  h.position.addScaledVector(poseV,amt);
  // Die Gangspuren tragen die Sohlen je nach Schnitt 1 bis 3,5 cm über dem Boden.
  if(!run)h.position.y-=(o.gewand==='leinen'?.027:.018)*amt
 }
 if(o.kick){
  const k=sin(pi*o.kick/.48);
  by.LeftUpLeg.rotation.x-=.95*k;by.LeftLeg.rotation.x+=.38*k*k;by.LeftFoot.rotation.x-=.09*k
 }
 // Vorerst nur Lene.
 if(!extra&&id===5&&o.puppe.rock)saumFolgt(o,dt,d)
}
function saumFolgt(o,dt,d){
 const p=o.puppe,ort=o.root.position,[voll,aus]=small?[3.5,5.5]:[5,8];
 // Außer Sicht, bei reduzierter Bewegung und nach einem Sprung beginnt der Verlauf neu, ohne Impuls.
 if(d>=aus||still.matches||p.ort?.distanceTo(ort)>1)p.saum=null;
 p.ort=ort.clone();
 p.saum=saumSchritt(p.saum,o.root.rotation.y,dt);
 const stark=p.saum.lage/SAUM_GRENZE*(1-T.MathUtils.smoothstep(d,voll,aus)),w=p.rock.morphTargetInfluences;
 w[0]=Math.max(0,-stark);w[1]=Math.max(0,stark)
}
const poseCVec=new T.Vector3();


export {anziehen,belebt,schneiderei};
