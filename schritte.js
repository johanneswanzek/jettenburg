'use strict';
// Imported, weighted meshes and joint tracks. All joints use the common rest axes in metres.
const schneiderei={};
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
  const rim=typ==='tracht'?1.293:typ==='wams'?1.53:1.446;
  const v=g.attributes.position;
  for(let i=0;i<v.count;i++){
   const k=clamp(1-(rim-v.getY(i))/.092,0,1);
   v.setXYZ(i,v.getX(i)*(1-.18*k*k),v.getY(i)-.023*k,v.getZ(i)*(1-.26*k))
  }
  data[lod]=null;
  return g
 }
 return schneiderei[typ]={map,normalMap,roughnessMap,nah:netz('nah'),fern:netz('fern'),data}
}
function anziehen(o,id,man,extra){
 const typ=man?(!o.child&&(extra?id%5===1:id===4))?'wams':'kittel':'tracht';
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
 const y=typ==='tracht'?1.113:typ==='kittel'?1.012:.954;
 const x=typ==='tracht'?1.064:typ==='kittel'?.922:.87;
 const z=typ==='tracht'?1.03:.963;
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
 collar.position.z=typ==='wams'?.063:.003;
 const scarf=new T.MeshStandardMaterial({map:wool,normalMap:linen,normalScale:new T.Vector2(.47,.47),side:T.DoubleSide,roughness:.98,
  color:C([0xe5cc9d,0x624936,0x9b865d,0xdfd5bd,0x55403a,0xc0ad87][id%6]).multiplyScalar(3.55)});
 const width=typ==='wams'?1.17:man?1.091:.853;
 const neck=[[-.074,.12],[-.045,.195],[-.03,.205],[-.021,.191],[-.017,.196],[.002,.188],[.004,.17],[.012,.179],[.032,.164],[.035,.137],[.05,.146],[.063,.128],[.066,.099],[.074,.103],[.084,.086],[.083,.058],[.046,.049]];
 const g=new T.LatheGeometry(neck.map(([y,r])=>new T.Vector2(r,y)),56);
 const pos=g.attributes.position;
 for(let i=0;i<pos.count;i++){
  const k=i%neck.length,a=2*pi*Math.floor(i/neck.length)/56;
  const [v,r]=neck[k],p=sin(a),q=cos(a),edge=clamp((r-.078)*8,0,1);
  const fall=.014*sin(3*a+id)+.007*cos(6*a+v*22)+.003*sin(11*a);
  const radius=r+fall*.27;
  pos.setXYZ(i,p*radius*(1+(width-1)*edge),v+edge*(.047*p*p-.034*q+.006*sin(a)+fall)+.004*sin(a+v*25),q*radius*(.83-.124*q)+.006)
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
 const h=b[0],s=sin(t*1.95+id),q=sin(t*.955+id*2.7),g=o.gesture||0;
 const set=(bone,x,y,z)=>bone.quaternion.setFromEuler(poseE.set(x,y,z,'XYZ'));
 for(let k=0;k<b.length;k++)b[k].quaternion.identity();
 h.position.copy(rest);h.position.x+=.009*q*(1-walk);h.position.y-=.005*(1-walk);
 set(h,.015,.029*q,-.009*q);
 set(by.Spine02,.035*o.body.rotation.x,0,.01*q);
 set(by.Spine01,.31*o.body.rotation.x,.42*o.body.rotation.y,.36*o.body.rotation.z);
 set(by.Spine,.56*o.body.rotation.x+.012*s,.46*o.body.rotation.y,.52*o.body.rotation.z);
 for(let k=0;k<2;k++){
  const side=k?'Left':'Right',j=k?1:-1,arm=by[side+'Arm'],fore=by[side+'ForeArm'],hand=by[side+'Hand'];
  const action=extra?o.limbs[k]:o.arms[k];
  const r=action.arm.rotation,e=action.elbow.rotation;

  set(arm,r.x*.86,r.y,r.z-j*(man?.45:.41));
  set(fore,e.x*.85,e.y,e.z-j*.21);
  set(hand,-.045+.043*s,j*(.09+.22*g),-.073*j);
  if(!extra)hand.quaternion.multiply(action.wrist.quaternion);
  const thigh=by[side+'UpLeg'],knee=by[side+'Leg'];
  set(thigh,-.066-.02*j*q,.064*j,-.036*j);set(knee,.09+.025*j*q,0,0);
  set(by[side+'Foot'],-.03,.024*j,0)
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

