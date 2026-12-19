'use strict';
// MakeHuman hm08 head models. Preserve the texture seams and attach the eye and hair meshes separately.
const portr=DatenPortrait();
function DatenPortrait(){
 const floats=s=>new Float32Array(decode(s,Int16Array)).map(x=>x*.0001);
 const shapes={},maps={};
 function mesh(verts,uv,tri){
  let g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(floats(verts),3));
  g.setAttribute('uv',new T.BufferAttribute(floats(uv),2));g.setIndex(tri);g.computeVertexNormals();return g
 }
 for(let [key,dat] of Object.entries(MH.extra))shapes[key]=mesh(...dat);
 for(let name of ['kurz','lang','welle','braue','green','brown','blue',...MH.pos.map((v,i)=>'kopf'+i)]){
  let map=maps[name]=tex('mh_'+name);map.wrapS=map.wrapT=T.ClampToEdgeWrapping
 }
 // The two lips overlap in profile. Follow mesh edges from the central
 // upper and lower lip instead of cutting through both with a plane.
 const base=floats(MH.pos[0]),neighbors=Array.from({length:base.length/3},()=>[]);
 for(let k=0;k<MH.tri.length;k+=3){
  for(let n=0;n<3;n++){
   const a=MH.tri[k+n],b=MH.tri[k+(n+1)%3];
   neighbors[a].push(b);neighbors[b].push(a)
  }
 }
 function rings(seed){
  const d=new Uint8Array(neighbors.length).fill(255),queue=[seed];d[seed]=0;
  for(let j of queue)for(let k of neighbors[j])if(d[k]===255){queue.push(k);d[k]=d[j]+1}
  return d
 }
 const upper=rings(521),lower=rings(701);
 const heads=MH.pos.map((p,id)=>{
  let g=mesh(p,MH.uv,MH.tri);
  const a=g.attributes.position.array,mouth=a.slice(),smile=a.slice(),lid=a.slice(),roundLip=a.slice(),color=[];
  for(let k=0;k<a.length;k+=3){
   let x=base[k],y=base[k+1],z=base[k+2],u=Math.abs(x);
   let cheek=Math.exp(-((u-.026)**2*3400+(y+.064)**2*3710));
   let cavity=clamp((z-.031)/.041,0,1);
   const slit=.0617+.001*cos(x*108)+.0023*(u/.023)**4;
   const inside=clamp((.025-u)/.015,0,1)*clamp((.009-Math.abs(y+.062))/.005,0,1);
   const jaw=clamp((-y-.052)/.024,0,1)*clamp((.078-u)/.051,0,1);
   const low=jaw*(1-inside)+inside*clamp(.5+(upper[k/3]-lower[k/3])*.5,0,1);
   const lift=Math.exp(-(x*x*1840+(y+.06)**2*8600))*(1-low);
   mouth[k+1]+=cavity*(.0028*lift-.012*low);
   mouth[k+2]-=.0029*cavity*low;
   smile[k]+=.0036*Math.sign(x)*cheek*cavity;smile[k+1]+=.0058*cheek*cavity;
   smile[k+1]+=.0027*cavity*Math.exp(-((u-.04)**2*2100+(y+.022)**2*2400));
   const lip=Math.exp(-(x*x*1422+(y+.064)**2*3880))*cavity;
   roundLip[k]-=x*.54*lip;roundLip[k+2]+=.0065*lip;
   if(z>.061&&Math.abs(u-.032)<.022&&Math.abs(y)<.016){
    const l=clamp(1.7-Math.abs(y)*77,0,1);
    lid[k+1]=a[k+1]*(1-l*.985)-.001*l;lid[k+2]+=.004*l
   }
   let shadow=.83+.17*clamp((a[k+1]+.105)*25,0,1);
   if(u<.039&&z>.065){
    const seam=clamp((.026-u)/.005,0,1)*clamp((.0019-Math.abs(y+slit))/.0017,0,1);
    shadow*=1-.52*seam;
    if(z<.095-x*x*16)shadow*=1-.98*Math.exp(-((y+slit)**2*19937+x*x*1444))
   }
   if(z>.059)shadow*=1-.24*Math.exp(-((u-.034)**2*2550+y*y*5800));
   if(id===1||id===2||id===4){
    let beard=(clamp((-y-.025-.039*Math.exp(-u*30))/.035,0,1)+.27*Math.exp(-((y+.052)**2*39000+x*x*2050)))*clamp((z-.02)/.05,0,1);
    shadow*=1-(id===2?.71:id===1?.59:.31)*beard
   }
   const flush=clamp((z-.045)*36,0,1)*Math.exp(-((u-.043)**2*2080+(y+.032)**2*2040));
   const socket=clamp((z-.055)*55,0,1)*Math.exp(-((u-.032)**2*4050+(y-.005)**2*15200));
   color.push(shadow*(1+.095*flush-.18*socket),shadow*(1-.12*flush-.28*socket),shadow*(1-.069*flush-.19*socket))
  }
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.morphAttributes.position=[mouth,smile,lid,roundLip].map(arr=>new T.BufferAttribute(arr,3));
  g.morphAttributes.normal=g.morphAttributes.position.map(attr=>{
   const tmp=new T.BufferGeometry();tmp.setAttribute('position',attr);tmp.setIndex(g.index);tmp.computeVertexNormals();return tmp.attributes.normal
  });
  return g
 });
 return {heads,shapes,maps}
}
function smoothHat(r){let x=clamp((r-.21)/.52,0,1);return x*x*(3-2*x)}
// Sample follicles by triangle area. Interpolate the same surface coordinates
// in every expression so the beard stays attached when the chin moves.
function bart(face,id){
 const geo=face.geometry,idx=geo.index.array;
 const poses=[geo.attributes.position,...geo.morphAttributes.position],out=poses.map(()=>[]);
 const colors=[],normals=[],a=V(),b=V(),c=V(),n=V(),p=V();
 let seed=id*317;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const grey=id===2,short=id===4;
 for(let j=0;j<idx.length;j+=3){
  const A=idx[j],B=idx[j+1],D=idx[j+2];
  a.fromBufferAttribute(poses[0],A);if(a.y>-.025||a.z<.008)continue;
  b.fromBufferAttribute(poses[0],B);c.fromBufferAttribute(poses[0],D);
  n.crossVectors(b.sub(a),c.sub(a));
  const count=Math.floor(n.length()*(short?104000:grey?282000:205000)+rand());
  n.normalize();if(n.z<-.09||n.y>.53)continue;
  for(let m=0;m<count;m++){
   const r=Math.sqrt(rand()),s=rand()*r;
   function sample(attr){
    p.fromBufferAttribute(attr,A).multiplyScalar(1-r);
    p.addScaledVector(b.fromBufferAttribute(attr,B),r-s).addScaledVector(c.fromBufferAttribute(attr,D),s)
   }
   sample(poses[0]);
   const u=Math.abs(p.x),y=-p.y,sign=Math.sign(p.x);
   const moustache=y>.049+u*.36&&y<.059+u*.3&&u<.029&&u>.001;
   if(p.z<.015||y>.121||u>.073)continue;
   if(!moustache&&y<.094-.89*u+rand()*.009)continue;
   if(!moustache&&u<.029&&y<.085)continue;
   const len=(short?.0014:grey?.010:.0058)*(.52+.75*rand())*(moustache?.72:1);
   const w=(short?.00019:.000418)*(.65+.65*rand());
   const dx=len*((moustache?.88:-.145)*sign+(rand()-.5)*.51);
   const lift=len*(.26+rand()*.34);
   const shade=(.039+rand()**3*.106)*(grey&&rand()<.37?3.9:1);
   for(let h=0;h<poses.length;h++){
    sample(poses[h]);
    p.addScaledVector(n,.00034);
    out[h].push(p.x-w*n.z,p.y,p.z+w*n.x,p.x+w*n.z,p.y,p.z-w*n.x,
     p.x+dx+n.x*lift,p.y-len+n.y*lift,p.z+n.z*lift)
   }
   for(let q=0;q<3;q++){
    const l=shade*(q===2?1.27:.82);
    colors.push(l,l*(grey?.78:.57),l*(grey?.59:.32));normals.push(n.x,n.y,n.z)
   }
  }
 }
 const hair=new T.BufferGeometry(),attr=x=>new T.Float32BufferAttribute(x,3);
 hair.setAttribute('position',attr(out[0]));hair.setAttribute('normal',attr(normals));hair.setAttribute('color',attr(colors));
 hair.morphAttributes.position=out.slice(1).map(attr);
 const tuft=piece(face,hair,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.88}),0,0,0);
 tuft.castShadow=false;tuft.morphTargetInfluences=face.morphTargetInfluences
}
function besetzeKopf(head,i,man,width,eyes,brows){
 const {heads,shapes,maps}=portr;
 const albedo=maps['kopf'+i];
 const faceMat=new T.MeshStandardMaterial({map:albedo,roughness:.582,bumpMap:albedo,bumpScale:.00034,vertexColors:true,color:[0xffeadb,0xf5dfcc,0xffebdb,0xffe6d9,0xeccdb6,0xffeddf][i]});
 const height=[1,.98,1.017,.972,1.025,1.031][i];
 faceMat.customProgramCacheKey=()=>man?'faceStubble':'faceSkin';faceMat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 skinPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n skinPoint=position;');
  shader.fragmentShader='varying vec3 skinPoint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec3 xy=skinPoint*1000.;
  float pore=fract(sin(dot(floor(xy*1.89),vec3(19.25,79.18,42.01)))*35271.462);
  float detail=1.-smoothstep(.48,1.3,length(fwidth(xy)));
  pore=mix(.5,pore,detail);
  float cheek=1.-smoothstep(3.,28.,length(vec2(abs(xy.x)-38.,xy.y+27.)));
  float nose=1.-smoothstep(3.,18.,length(vec2(xy.x,xy.y+37.)));
  float flush=(.79*cheek+nose)*smoothstep(38.,80.,xy.z);
  float underEye=1.-smoothstep(0.,13.,length(vec2(.72*(abs(xy.x)-34.),xy.y+14.)));
  diffuseColor.rgb*=vec3(1.+.07*flush,1.-.065*flush,1.-.049*flush)*(.95+.10*pore)*mix(1.,.865,underEye*smoothstep(42.,71.,xy.z));
  ${man?`
   float beard=smoothstep(27.,62.,-xy.y-27.*(1.-smoothstep(8.,58.,abs(xy.x))))*smoothstep(8.,56.,xy.z);
   beard=max(beard,.79*(1.-smoothstep(0.,3.,abs(xy.y+53.+abs(xy.x)*.23)))*(1.-smoothstep(17.,31.,abs(xy.x)))*step(68.,xy.z));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.057,.041,.035),beard*(.203+.248*pore));
  `:''}
  `)
 };
 const face=piece(head,heads[i],faceMat,0,0,0,width,height,1);
 if(man)bart(face,i);
 // The central lip seam in the shared hm08 topology anchors a small upper dental arch.
 const anchor=heads[i].attributes.position;
 const enamel=new T.SphereGeometry(1,10,8);
 const edge=enamel.attributes.position;
 for(let j=0;j<edge.count;j++){
  const rounded=x=>Math.sign(x)*Math.pow(Math.abs(x),.52);
  edge.setXYZ(j,rounded(edge.getX(j)),rounded(edge.getY(j)),rounded(edge.getZ(j)))
 }
 enamel.computeVertexNormals();
 const teeth=face.userData.teeth=group(face,0,anchor.getY(554)+.0016,anchor.getZ(554)-.00076);
 const toothMat=new T.MeshStandardMaterial({color:0xbba98e,roughness:.43});
 for(let j=-3;j<3;j++){
  const x=(j+.5)*.0069;
  const tooth=piece(teeth,enamel,toothMat,x,-.00041,-x*x*19,.00357,.00335-.041*Math.abs(x),.00147);
  tooth.rotation.y=x*27
 }
 joinTrim(teeth);teeth.visible=false;
 const gaze={value:new T.Vector2()},iris={value:C([0x718165,0x577486,0x744c32,0x704e38,0x77865a,0x668396][i])};
 const cornea=new T.MeshStandardMaterial({roughness:.3});
 cornea.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{gaze,iris});
  s.vertexShader='varying vec2 eyeXY;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n eyeXY=position.xy*1000.;');
  s.fragmentShader='varying vec2 eyeXY;uniform vec2 gaze;uniform vec3 iris;\n'+s.fragmentShader.replace('#include <map_fragment>',`
    vec2 p=eyeXY-vec2(sign(eyeXY.x)*31.9,.45)-gaze;
    float r=length(p),angle=atan(p.y,p.x+.0001);
    float ring=.56+.12*sin(43.*angle+2.*r)+.11*sin(71.*angle-r);
    vec3 hue=iris*ring*(1.16-.082*p.y);
    hue=mix(vec3(.006,.004,.003),hue,smoothstep(2.1,2.85,r))*(1.-.76*smoothstep(4.8,5.8,r));
    diffuseColor.rgb=mix(hue,vec3(.59,.53,.48),smoothstep(5.7,6.35,r));
    diffuseColor.rgb*=1.-.59*smoothstep(-1.,4.7,eyeXY.y);
    totalEmissiveRadiance+=vec3(.97,.94,.87)*(1.-smoothstep(.32,1.08,length(p-vec2(-1.9,1.55))));
    totalEmissiveRadiance+=vec3(.038,.054,.072)*exp(-.26*dot(p+vec2(-1.,2.8),p+vec2(-1.,2.8)));
  `)
 };
 const eyeballs=piece(head,shapes.auge,cornea,0,0,.001,width,height,1);eyes.push(eyeballs);
 eyeballs.userData.animated=true;eyeballs.castShadow=false;
 const look=V(0,0,0);
 eyeballs.onBeforeRender=()=>{
  const focus=film?.v?.face===face;
  look.set(player.x,1.65+H(player.x,player.z),player.z);head.worldToLocal(look);
  const weight=focus?1:clamp(3.9-look.length(),0,1)*clamp(look.z*2,0,1);
  gaze.value.set(weight*clamp(look.x/Math.max(.4,look.z)*11,-3.3,3.3)+.49*Math.tanh(6*sin(2.79*t+i)),
    weight*clamp(look.y/Math.max(.4,look.z)*10,-2.25,2.25)+.28*sin(2*t+i))
 };
 const hairCol=[0xb08468,0x77563e,0xbcae9c,0x887568,0x996c49,0x734835][i];
 const tufts=(key,color)=>new T.MeshStandardMaterial({map:maps[key],side:T.DoubleSide,roughness:.786,alphaTest:key==='braue'?.31:.46,color});
 const eyebrow=tufts('braue',hairCol);eyebrow.transparent=true;eyebrow.opacity=i===2?.74:man?.98:.78;eyebrow.depthWrite=false;eyebrow.alphaTest=.09;
 const brow=piece(head,shapes.braue,eyebrow,0,-.008,.004,width,.93,1);brows.push(brow);
 brow.scale.y=man?.96:.92;brow.position.z=.006;
 const key='kurz';
 const locks=tufts(key,[0xffdaba,0xeab488,0xfdf6ea,0xf6e2c5,0xffcd93,0xe3aa8d][i]);
 locks.onBeforeCompile=s=>s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   diffuseColor.rgb+=vec3(.21,.135,.078)*(.6+2.6*sqrt(diffuseColor.r));
 `);
 piece(head,shapes[key],locks,0,.001,-.003,width*1.04,height,1.04);
 // The cap follows the forehead. Pin the hem high over both brows.
 if(!man){
  const hood=new T.SphereGeometry(1,48,23,0,tau,0,pi/2),v=hood.attributes.position,hem=[];
  for(let k=0;k<v.count;k++){
   let x=v.getX(k),z=v.getZ(k),y=v.getY(k),a=Math.atan2(x,z);
   let fold=(1-y)**3*(.003*sin(17*a)+.0015*sin(29*a));
   let base=-.041+.099*smoothHat(cos(a))-.006*cos(a*3);
   let r=.103+fold;
   v.setXYZ(k,x*r*width,y*.142+base*(1-y)**2,z*(.122+fold)-.015);
   if(k>=v.count-49)hem.push(V(v.getX(k),v.getY(k),v.getZ(k)))
  }
  hood.computeVertexNormals();
  const cap=cloth.clone();cap.color=C(i===3?0xffdda5:0xfff1ce).multiplyScalar(5.42);cap.side=T.DoubleSide;
  cap.normalMap=linen;cap.normalScale.set(.27,.27);
  piece(head,hood,cap,0,0,0);
  piece(head,new T.TubeGeometry(new T.CatmullRomCurve3(hem),65,.0048,6,false),cap,0,0,0);
 }
 return face
}
