'use strict';
// Wegweiser an Kreuzungen. Wichtige Namen: wegweiser.
import './blumen.js';
import {H,T,block,box,canvas,clamp,cos,dist,draw,here,intersects,metal,onRoad,pi,plain,plane,region,rock,round,setzeWelt,sin,stone,wood} from './welt.js';
import {landmarks} from './ort.js';
function wegweiser(){
 // KAT road nodes, preferred verge relative to the junction, destination indices.
 const sites=[
  [67,-1,4.7,-2.5,true,[0,1,6]],
  [10,0,1.3,3.8,false,[6,9]],
  [1,-1,-4.7,4.2,true,[0,8,5]],
  [72,1,1,-4.9,false,[7,8,5]],
  [0,0,-4,-3.6,true,[9,5]],
  [17,-1,4.5,2.4,false,[9,6]],
  [8,0,-4,-2.8,true,[8,7]]
 ];
 const old=region;
 setzeWelt.region('trim');
 const outline=new T.Shape();
 outline.moveTo(-.18,-.134);
 for(const [x,y] of [[1.31,-.134],[1.51,-.008],[1.51,.008],[1.31,.134],[-.18,.134]])outline.lineTo(x,y);
 outline.closePath();
 const plank=new T.ExtrudeGeometry(outline,{depth:.081,bevelSegments:1,bevelSize:.007,bevelThickness:.006}).translate(0,0,-.0405);
 const names=new Map();
 function lettering(id){
  if(names.has(id))return names.get(id);
  const title=id===7?'Brunnen':landmarks[id][0];
  const map=canvas(768,144,g=>{
   g.font='bold 110px Georgia, serif';g.textAlign='center';g.textBaseline='middle';
   g.strokeStyle='#492512';g.lineWidth=7;
   g.strokeText(title,384,76,722);
   g.fillStyle='#ffedb5';g.fillText(title,384,73,722);
   for(const y of [6,138]){
    g.fillStyle='#deb476';g.fillRect(10,y-1,748,2)
   }
  });
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map,alphaTest:.42,roughness:.89});
  names.set(id,mat);return mat
 }
 function clear(x,z){
  if(onRoad(x,z,.43)||intersects(x,z,.56)||dist(x+36,z+14)<3)return false;
  if(landmarks.some(([,,,a,b])=>dist(x-a,z-b)<2.1))return false;
  for(const p of D.people)for(const [i,j] of [[3,7],[7,5]]){
   const [a,b]=p[i],u=p[j][0]-a,v=p[j][1]-b;
   const f=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v||1),0,1);
   if(dist(x-a-u*f,z-b-v*f)<1.07)return false
  }
  return true
 }
 for(const [road,node,dx,dz,cross,targets] of sites){
  const pts=KAT.roads[road][2],[a,b]=pts[node<0?pts.length-1:node];
  let x=a+dx,z=b+dz;
  if(!clear(x,z)){
   let found=false;
   for(let n=1;n<220;n++){
    const r=.49*Math.sqrt(n),u=a+dx+r*cos(n*2.4),v=b+dz+r*sin(n*2.4);
    if(dist(u-a,v-b)<8.6&&clear(u,v)){x=u;z=v;found=true;break}
   }
   if(!found)continue
  }
  const top=2.06+targets.length*.343,height=H(x,z),face=Math.atan2(a-x,b-z);
  here(x,height,z,face,()=>{
   block(0,0,.37,.37);
   box(stone,0xb8a686,0,.112,0,.416,.33,.416);
   box(stone,0xd1bb93,0,.298,0,.324,.079,.324);
   box(wood,0xb18a60,0,top*.5,0,.166,top,.166);
   for(const y of [.41,1.97,top-.041])box(metal,0x513b2b,0,y,0,.182,.047,.182);
   box(wood,0xc89761,0,top+.036,0,.24,.078,.24);
   if(cross){
    box(wood,0xb68756,0,top+.444,0,.103,.75,.103);
    box(wood,0xb68756,0,top+.569,0,.546,.102,.107);
    for(const s of [-1,1])box(metal,0xd5a45e,0,top+.569,s*.059,.099,.099,.012,0,0,pi/4)
   }else draw(rock,wood,0xc7925c,0,top+.127,0,.133,.137,.133)
  });
  targets.forEach((id,k)=>{
   const [,u,v]=landmarks[id],angle=Math.atan2(z-v,u-x);
   here(x,height+top-.218-k*.343,z,angle,()=>{
    draw(plank,wood,0xc18a54,0,0,0,1,1,1);
    for(const side of [-1,1]){
     draw(plane,lettering(id),0xffffff,.747,0,.049*side,1.094,.216,1,0,side<0?pi:0);
     for(const y of [-.064,.064])draw(round,metal,0x604633,.157,y,side*.048,.017,.017,.011);
     for(const s of [-1,1])box(plain,0xf6d391,1.366,s*.04,side*.048,.14,.014,.004,0,0,-s*.59)
    }
   })
  })
 }
 setzeWelt.region(old)
}
export {wegweiser};
