'use strict';
// Imported, weighted meshes and joint tracks. All joints use the common rest axes in metres.
const schneiderei={};
// Local body axes, neckline height and shoulder span for each garment.
const masse={
 kittel:[.922,1.012,.963,1.446,1.091],tracht:[1.064,1.113,1.03,1.293,.853],wams:[.87,.954,.963,1.53,1.17],
 kaufmann:[.915,.975,.963,1.517,1.17],wirt:[.94,1.05,.975,1.411,1.04],leinen:[.98,1.01,1,1.45,.96]
};
function gewand(o,id,man,extra){
 if(!extra)return ['tracht','kittel','wirt','tracht','wams','leinen'][id];
 if(o.child)return man?'kittel':'tracht';
 if(!man)return (id%6===0||id%10===4)?'leinen':'tracht';
 if(id===13||id===29)return 'kaufmann';
 if(id===7||id===19||id===27)return 'wams';
 return id%4===1?'wirt':'kittel'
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
   sk.push(0,1,5,p>=0?2:6);
   sw.push(1-free,free*(1-lower)*bias,free*(1-lower)*(1-bias),free*lower);
   const trim=k===2||k===4||k===14;
   let c=trim?V(2.4,1.65,.87):k>=13?V(.34,.18,.12):V(1,.97,.99).multiplyScalar((.81+.12*fold)*(.64+.36*swing));
   col.push(c.x,c.y,c.z)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(sk,4));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));
  geo.computeVertexNormals();data.skirt=geo
 }
 const mat=new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:ink.clone().multiplyScalar(5.4),roughness:.92,side:T.DoubleSide,vertexColors:true});
 const dress=new T.SkinnedMesh(data.skirt,mat);dress.bind(mesh.skeleton,mesh.bindMatrix);
 dress.boundingSphere=mesh.boundingSphere;dress.castShadow=dress.receiveShadow=true;puppet.add(dress)
}
function schnitt(typ){
 if(schneiderei[typ])return schneiderei[typ];
 const data=KLEID[typ];
 const fetchTex=(s)=>{const a=tex(typ+'_'+s,s!=='farbe');a.flipY=false;return a};
 const map=fetchTex('farbe'),normalMap=fetchTex('relief'),roughnessMap=fetchTex('stoff');
 function netz(lod){
  const [p,n,u,j,w,f]=data[lod],g=new T.BufferGeometry();
  const dec=(s,k)=>Float32Array.from(decode(s,Int16Array),x=>x/k);
  g.setAttribute('position',new T.BufferAttribute(dec(p,12000),3));
  g.setAttribute('normal',new T.BufferAttribute(new Int8Array(decode(n,Int8Array)),3,true));
  g.setAttribute('uv',new T.BufferAttribute(dec(u,30000),2));
  g.setAttribute('skinIndex',new T.BufferAttribute(new Uint8Array(decode(j,Uint8Array)),4));
  g.setAttribute('skinWeight',new T.BufferAttribute(Float32Array.from(decode(w,Uint8Array),k=>k/255),4));
  g.setIndex(new T.BufferAttribute(new Uint16Array(decode(f,Uint16Array)),1));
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
   // Remove the hidden middle of the old trousers under the skirt.
   const faces=g.index.array,kept=[];
   for(let j=0;j<faces.length;j+=3){
    const y=v.getY(faces[j]);
    if(y<.184||y>.81||Math.abs(v.getX(faces[j]))>.262)kept.push(faces[j],faces[j+1],faces[j+2])
   }
   g.setIndex(kept)
  }
  data[lod]=null;
  return g
 }
 return schneiderei[typ]={map,normalMap,roughnessMap,nah:netz('nah'),fern:netz('fern'),data}
}
function anziehen(o,id,man,extra){
 const typ=gewand(o,id,man,extra);o.gewand=typ;
 const {map,normalMap,roughnessMap,nah,fern,data}=schnitt(typ);
 const pigment=[0x934126,0x375469,0x77412c,0x486042,0x7d4833,0x404a73,0x86672f,0x72334a];
 const ink=C(pigment[extra?(id*3+2)%8:id]);
 const mat=new T.MeshStandardMaterial({map,normalMap,roughnessMap,roughness:.98,side:T.DoubleSide});
 mat.normalScale.set(.82,-.82);
 mat.customProgramCacheKey=()=> 'flachs'+typ;
 mat.onBeforeCompile=s=>{
  s.uniforms.thread={value:ink};
  s.vertexShader='varying vec3 cut;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncut=position;');
  s.fragmentShader='varying vec3 cut;uniform vec3 thread;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec3 c=diffuseColor.rgb;
  float lum=dot(c,vec3(.3,.55,.15));
  float mask=1.-smoothstep(.19,.27,abs(cut.x))*smoothstep(.67,.84,cut.y)*(1.-smoothstep(1.17,1.28,cut.y));
  float dye=smoothstep(.21,.50,max(c.r-c.g,max(c.b-c.g,c.g-c.r))/(lum+.014))*mask;
  dye*=${man?'smoothstep(.455,.56,cut.y)':'smoothstep(.26,.35,cut.y)'};
  ${typ==='leinen'?'dye=.69*smoothstep(.94,1.18,cut.y)*(1.-smoothstep(.15,.20,abs(cut.x)));':typ==='kaufmann'?'dye=max(dye,.79*(1.-smoothstep(.88,.94,cut.y)));c*=vec3(.72,.67,.58);':typ==='wirt'?'dye=max(dye,.74*smoothstep(.46,.69,cut.y)*(1.-smoothstep(.18,.28,abs(cut.x))));c=mix(c,vec3(lum),.37);':''}
  ${['wirt','leinen','kaufmann'].includes(typ)?'float hand=smoothstep(.31,.38,abs(cut.x))*(1.-smoothstep(.88,.96,cut.y));c=mix(c,vec3(.75,.38,.225)*(.53+lum),hand*.95);dye*=1.-hand;':''}
  float weave=sin(cut.y*3800.)*sin((cut.x+cut.z)*2830.)*(1.-smoothstep(.00025,.0013,fwidth(cut.y)));
  vec3 panel=mix(vec3(lum),c,.86);
  ${man?'':'panel=mix(panel,vec3(.058,.041,.028)+lum*.31,.89*smoothstep(.22,.27,cut.y)*(1.-smoothstep(.065,.098,length(vec2(abs(cut.x)-.115,cut.z+.041))))*(1.-smoothstep(.33,.38,cut.y)));'}
  diffuseColor.rgb=mix(panel,thread*lum*6.8,dye*.87)*(1.02+.054*weave);`)
 };
 const puppet=new T.Group(),joints=data.pos.map(()=>new T.Bone()),by={};
 data.parents.forEach((p,j)=>{
  let b=joints[j];b.name=data.names[j];by[b.name]=b;b.position.fromArray(data.pos[j]);
  if(p>=0)b.position.sub(V(...data.pos[p]));
  (p<0?puppet:joints[p]).add(b)
 });
 const mesh=new T.SkinnedMesh(nah,mat);if(!data.normalized){
  mesh.normalizeSkinWeights();mesh.geometry=fern;mesh.normalizeSkinWeights();data.normalized=true
 }
 puppet.add(mesh);puppet.updateMatrixWorld(true);mesh.bind(new T.Skeleton(joints));
 mesh.boundingSphere=new T.Sphere(V(0,.88,0),1.2);mesh.castShadow=mesh.receiveShadow=true;
 if(typ==='leinen')faltenrock(mesh,puppet,ink,id);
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
  const pivot=group(by.RightHand,0,-.055,.019);pivot.scale.set(1/x,1/y,1/z);
  pivot.add(o.gift);o.gift.position.set(0,0,.025);
  const t=group(by.RightHand,0,-.047,.031);t.add(o.tool);o.tool.position.set(0,0,0)
 }
 anchor.add(head);head.position.set(0,0,0);
 // A folded linen band at the cut neckline closes the opening when looking up.
 const collar=group(by.neck);collar.scale.set(1/x,1/y,1/z);
 collar.position.z=typ==='wams'?.063:typ==='leinen'?.029:.003;
 if(typ==="wirt")collar.position.y=-.042;
 const cut=typ==='leinen'?1:typ==='kaufmann'?2:typ==='wirt'?3:extra?id%3:([1,0,3,2,0,1][id]);
 const scarf=new T.MeshStandardMaterial({map:wool,normalMap:linen,normalScale:new T.Vector2(.47,.47),side:T.DoubleSide,roughness:.98,
  color:C([0xe5cc9d,0x624936,0x9b865d,0xdfd5bd,0x55403a,0xc0ad87][id%6]).multiplyScalar(3.55)});
 const width=masse[typ][4]*(1+build*.56);
 const neck=[[-.074,.12],[-.045,.195],[-.03,.205],[-.021,.191],[-.017,.196],[.002,.188],[.004,.17],[.012,.179],[.032,.164],[.035,.137],[.05,.146],[.063,.128],[.066,.099],[.074,.103],[.084,.086],[.083,.058],[.046,.049]];
 const g=new T.LatheGeometry(neck.map(([y,r])=>new T.Vector2(r,y)),56);
 const pos=g.attributes.position;
 for(let i=0;i<pos.count;i++){
  const k=i%neck.length,a=2*pi*Math.floor(i/neck.length)/56;
  const [v,r]=neck[k],p=sin(a),q=cos(a),edge=clamp((r-.078)*8,0,1);
  const fall=.014*sin(3*a+id)+.007*cos(6*a+v*22)+.003*sin(11*a);
  const radius=(r+fall*.27)*(1-edge*(cut===1?.061:cut===2?.014:cut===3?.092:0));
  const dip=cut===1?-.036*q*q-.007:cut===2?-.018+.031*p:cut===3?-.054*Math.max(0,q)**3+.013*p:0;
  pos.setXYZ(i,p*radius*(1+(width-1)*edge),v+edge*(dip+.047*p*p-.034*q+.006*sin(a)+fall)+.004*sin(a+v*25),q*radius*(.83-.124*q)+.006)
 }

 g.computeVertexNormals();
 const nm=g.attributes.normal;
 for(let i=0;i<neck.length;i++){
  const j=pos.count-neck.length+i;
  const n=V().fromBufferAttribute(nm,i).add(V().fromBufferAttribute(nm,j)).normalize();
  nm.setXYZ(i,n.x,n.y,n.z);nm.setXYZ(j,n.x,n.y,n.z)
 }
 const band=new T.Mesh(g,scarf);band.castShadow=band.receiveShadow=true;collar.add(band);
 if(!extra&&id!==1&&id!==3){
  const brooch=new T.Group();
  brooch.position.fromBufferAttribute(pos,(id===2?51:5)*neck.length+7);
  brooch.position.z+=.008;
  brooch.rotation.set(-.37,id===2?-.4:.4,-.14*id);
  collar.add(brooch);
  const brass=new T.MeshStandardMaterial({color:id===4?0xb3ada0:0xc99750,metalness:.48,roughness:.36});
  const pin=new T.Mesh(new T.TorusGeometry(.023,.0037,8,36),brass);
  const bar=new T.Mesh(new T.CylinderGeometry(.001,.0023,.059,10),brass);
  bar.rotation.z=1.1;bar.position.z=.003;
  brooch.add(pin,bar)
 }
 if(extra&&o.child)head.scale.set(1.19,1.14,1.2);
 o.root.add(puppet);
 o.puppe={mesh,nah,fern,joints,by,rest,puppet,data,extra,man,id,age:0};
}
const poseA=new T.Quaternion(),poseB=new T.Quaternion(),poseV=new T.Vector3(),poseE=new T.Euler();
function belebt(o,t,dt,d,walk,phase,run=false){
 const {mesh,nah,fern,joints:b,by,rest,puppet,data,extra,man,id}=o.puppe;
 mesh.geometry=d<(small?5.7:9.5)?nah:fern;
 mesh.castShadow=d<(small?10:21);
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
  h.position.addScaledVector(poseV,amt)
 }
 if(o.kick){
  const k=sin(pi*o.kick/.48);
  by.LeftUpLeg.rotation.x-=.95*k;by.LeftLeg.rotation.x+=.38*k*k;by.LeftFoot.rotation.x-=.09*k
 }
}
const poseCVec=new T.Vector3();


