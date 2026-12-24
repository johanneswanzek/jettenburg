'use strict';
// Hände für Nahaufnahmen. Wichtige Namen: feineHaende, fingers, mitHaenden.
import './alltag.js';
import {T,V,clamp,cos,sin,small} from './welt.js';
import {hautlicht} from './figurstoff.js';
import {group,handShape,piece} from './leben.js';
import {trocken} from './luft.js';
const fingerDaten=new Map();
function fingers(){
 if(fingerDaten.has(0))return fingerDaten.get(0);
 const geo=handShape.clone(),a=geo.attributes.position,col=[];
 const pose=amount=>{
  const arr=[];
  for(let k=0;k<a.count;k++){
   let x=a.getX(k)*1000,y=a.getY(k)*1000,z=a.getZ(k)*1000;
   const thumb=clamp((-x-9)/12,0,1)*clamp((z-15)/20,0,1);
   const softness=clamp((-y-12)/64,0,1);
   const size=z<-18?.78:z<0?.91:z<36?1:.933;
   let dx=x,dy=y;
   for(const [dist,angle] of [[143,.78],[116,1.22],[84,1.38]]){
    const hinge=-dist*size;
    const alpha=-angle*amount*clamp((hinge-y+7)/14,0,1)*(1-.9*thumb)*(1-.0017*z);
    const u=dx-6,v=dy-hinge;
    dx=6+u*cos(alpha)-v*sin(alpha);dy=hinge+v*cos(alpha)+u*sin(alpha)
   }
   const fold=amount*thumb*softness;
   dx-=9*fold;dy+=16*fold;
   z=z*(1-.18*amount*softness)-35*fold-6*softness;
   arr.push((dx+5)*.001,dy*.001,z*.001);
   if(!amount){
    const rosy=Math.max(0,(-y-108)/73),grain=.98+.022*sin(2.4*x-y*.74+z*2.35);
    const creases=1-.072*softness*(.5+.5*cos(.167*y+.04*z));
    col.push(grain,grain*creases*(1-.15*rosy),grain*creases*(1-.11*rosy))
   }
  }
  return new T.Float32BufferAttribute(arr,3)
 };
 geo.setAttribute('position',pose(0));geo.computeVertexNormals();
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 const targets=[.45,.92].map(pose);
 geo.morphAttributes.position=targets;
 geo.morphAttributes.normal=targets.map(attr=>{
  const temp=new T.BufferGeometry();temp.setAttribute('position',attr);temp.setIndex(geo.index);temp.computeVertexNormals();return temp.attributes.normal
 });
 fingerDaten.set(0,geo);return geo
}
function feineHaende(o,by,hautton,man){
 const skin=trocken(new T.MeshStandardMaterial({color:hautton,vertexColors:true,roughness:.62}));
 skin.onBeforeCompile=hautlicht;
 o.hands=['Right','Left'].map((side,k)=>{
  const hand=by[side+'Hand'],j=k?1:-1;
  const palm=group(hand);
  palm.quaternion.setFromUnitVectors(V(0,-1,0),hand.position.clone().normalize());
  const scale=man?1.044:.92;
  const handMesh=piece(palm,fingers(),skin,0,-.004,0,j*scale,scale,scale);
  const hem=group(hand.parent,...hand.position.toArray());
  hem.quaternion.copy(palm.quaternion);
  return {palm,hem,handMesh}
 });
 return o.hands[0].palm
}
function mitHaenden(o,t,d){
 if(!o.hands)return;
 for(let k=0;k<2;k++){
  const {hem,handMesh}=o.hands[k];
  const work=o.work||0,grip=o.grip||0;

  const gripTool=!k&&o.i!==0&&o.i!==3;
  const flex=k?(.198+.087*work):Math.max(grip*.39,work*(gripTool?.96:.31),.21);
  const curl=clamp(flex+.037*sin(t*2.07+k)-.145*(o['palm'+k]||0),.035,.92);
  const weights=handMesh.morphTargetInfluences;
  weights[1]=Math.max(0,(curl-.45)/.47);
  weights[0]=Math.min(1,curl/.45)-weights[1];
  handMesh.visible=d<(small?5.7:9.5);
  hem.visible=handMesh.visible
 }
}

export {feineHaende,fingers,mitHaenden};
