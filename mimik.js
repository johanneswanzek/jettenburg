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
 const heads=MH.pos.map((p,id)=>{
  let g=mesh(p,MH.uv,MH.tri);
  const a=g.attributes.position.array,mouth=a.slice(),smile=a.slice(),lid=a.slice(),roundLip=a.slice(),color=[];
  const base=floats(MH.pos[0]);
  for(let k=0;k<a.length;k+=3){
   let x=base[k],y=base[k+1],z=base[k+2],u=Math.abs(x);
   let cheek=Math.exp(-((u-.026)**2*3400+(y+.064)**2*3710));
   let cavity=clamp((z-.031)/.041,0,1);
   const slit=.0616+.0011*cos(x*108);
   let low=clamp((-y-slit+.0007)/.0025,0,1)*clamp((.049-u)/.036,0,1);
   mouth[k+1]-=.0106*cavity*low;mouth[k+2]-=.002*cavity*low;
   smile[k]+=.0042*Math.sign(x)*cheek*cavity;smile[k+1]+=.0064*cheek*cavity;
   const lip=Math.exp(-(x*x*1422+(y+.064)**2*3880))*cavity;
   roundLip[k]-=x*.29*lip;roundLip[k+2]+=.005*lip;
   if(z>.061&&Math.abs(u-.032)<.022&&Math.abs(y)<.016){
    const l=clamp(1.7-Math.abs(y)*77,0,1);
    lid[k+1]=a[k+1]*(1-l*.985)-.001*l;lid[k+2]+=.004*l
   }
   let shadow=.83+.17*clamp((a[k+1]+.105)*25,0,1);
   if(u<.039&&z>.065){
    const seam=clamp((.028-u)/.012,0,1)*clamp((.0035-Math.abs(y+slit))/.0027,0,1);
    shadow*=1-.77*seam;
    if(z<.093)shadow*=1-.93*Math.exp(-((y+slit)**2*25137+x*x*1814))
   }
   if(z>.059)shadow*=1-.24*Math.exp(-((u-.034)**2*2550+y*y*5800));
   if(id===1||id===2||id===4){
    let beard=(clamp((-y-.025-.039*Math.exp(-u*30))/.035,0,1)+.27*Math.exp(-((y+.052)**2*39000+x*x*2050)))*clamp((z-.02)/.05,0,1);
    shadow*=1-(id===2?.71:id===1?.59:.31)*beard
   }
   color.push(shadow,shadow,shadow)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.morphAttributes.position=[mouth,smile,lid,roundLip].map(arr=>new T.BufferAttribute(arr,3));
  return g
 });
 return {heads,shapes,maps}
}
function smoothHat(r){let x=clamp((r-.21)/.52,0,1);return x*x*(3-2*x)}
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
  diffuseColor.rgb*=.953+.095*pore;
  ${man?`
   float beard=smoothstep(27.,62.,-xy.y-27.*(1.-smoothstep(8.,58.,abs(xy.x))))*smoothstep(8.,56.,xy.z);
   beard=max(beard,.79*(1.-smoothstep(0.,3.,abs(xy.y+53.+abs(xy.x)*.23)))*(1.-smoothstep(17.,31.,abs(xy.x)))*step(68.,xy.z));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.057,.041,.035),beard*(.152+.426*pore));
  `:''}
  `)
 };
 const face=piece(head,heads[i],faceMat,0,0,0,width,height,1);
 // The central lip seam in the shared hm08 topology anchors a small upper dental arch.
 const anchor=heads[i].attributes.position;
 const enamel=new T.SphereGeometry(1,9,6);
 const teeth=face.userData.teeth=group(face,0,anchor.getY(554)+.0001,anchor.getZ(554)+.0004);
 for(let j=-2;j<2;j++){
  const x=(j+.5)*.0076;
  piece(teeth,enamel,0xb2a58b,x,-.0017,-x*x*25,.00397,.00255,.00153)
 }
 joinTrim(teeth);teeth.visible=false;
 const eyeballs=piece(head,shapes.auge,new T.MeshStandardMaterial({roughness:.2,emissive:0x100d0b,map:maps[['green','blue','brown','brown','green','blue'][i]],color:0xffffff}),0,0,.001,width,height,1);eyes.push(eyeballs);
 const hairCol=[0xb08468,0x77563e,0xbcae9c,0x887568,0x996c49,0x734835][i];
 const tufts=(key,color)=>new T.MeshStandardMaterial({map:maps[key],side:T.DoubleSide,roughness:.786,alphaTest:key==='braue'?.31:.46,color});
 const eyebrow=tufts('braue',hairCol);eyebrow.transparent=true;eyebrow.opacity=i===2?.54:man?.76:.59;eyebrow.depthWrite=false;eyebrow.alphaTest=.09;
 const brow=piece(head,shapes.braue,eyebrow,0,-.008,.004,width,.93,1);brows.push(brow);
 for(let side of [-1,1]){
  const glint=new T.Mesh(new T.SphereGeometry(.00089,6,5),new T.MeshBasicMaterial({color:0xf5eacc}));
  glint.position.set((.031*side-.001)*width,.002,.083);eyeballs.add(glint)
 }
 const key='kurz';
 piece(head,shapes[key],tufts(key,[0xffdaba,0xeab488,0xfdf6ea,0xf6e2c5,0xffcd93,0xe3aa8d][i]),0,.001,-.003,width*1.04,height,1.04);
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
