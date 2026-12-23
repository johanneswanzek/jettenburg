'use strict';
// Baumkronen. Wichtige Namen: begruenen.
import './wiese.js';
import {C,H,T,batches,cos,draw,intersects,laubstoff,leaf,maskCtx,onRoad,pick,rand,range,region,seed,setzeWelt,sin,small,tau} from './welt.js';
import {assets,pflanze} from './details.js';
import {hausTest} from './siedlung.js';
import {waterAt} from './alltag.js';
function begruenen(){
 const saved=seed,oldRegion=region;
 setzeWelt.seed(335171);
 // Give each tree its own late summer tint. Preserve the existing branch lighting.
 const trunks=[];
 for(const batch of batches.values()){
  if(batch.mat===leaf&&(batch.region==='leaf'||batch.region==='fernkrone')){
   for(const [matrix,color] of batch.data){
    const e=matrix.elements;
    const sunlit=sin(e[12]*.48+e[14]*.24)*.5+.5;
    color.r*=.88+sunlit*.22;color.g*=1.08;color.b*=1.1;
   }
  }
  if(batch.geo===assets.baum[0][0])for(const [matrix] of batch.data){
   const e=matrix.elements;trunks.push([e[12],e[14]])
  }
 }
 setzeWelt.region('meadow');
 const pixels=maskCtx.getImageData(0,0,2048,2048).data;
 function road(x,z){
  return pixels[4*(Math.floor((z+220)*2048/600)*2048+Math.floor((x+300)*2048/600))]
 }
 function open(x,z,r){
  return road(x,z)<90&&!intersects(x,z,r)&&!(x<-70&&z>37&&waterAt(x,z)[2]<1.32)
 }
 const bush=laubstoff('0.049');
 const branch=new T.PlaneGeometry(1,1);branch.userData.range=49;
 function thicket(x,z,h){
  if(!open(x,z,.4)||road(x,z)>0||onRoad(x,z,h*.68))return;
  const tint=pick([0x99b77c,0xe6dd9e,0xb9c887,0xd4eabb]);
  for(let n=0;n<8;n++){
   const a=n*2.4,f=range(.62,1.14)*h;
   draw(branch,bush,C(tint).multiplyScalar(.56+.48*f/h),x+sin(a)*.24*h,H(x,z)+f*.39,z+cos(a)*.24*h,f*.93,f,1,range(.12,.79),a,range(-.55,.55))
  }
 }
 // Jeder Stamm würfelt sein Gebüsch aus dem eigenen Ort, jede Wiesenstelle aus ihrer Nummer. Ein neuer Baum verschiebt so sonst nichts.
 for(const [x,z] of trunks){
  setzeWelt.seed((Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663))>>>0);
  for(let n=0;n<(small?2:4);n++){
   const a=rand()*tau,d=range(.69,2.1);
   thicket(x+sin(a)*d,z+cos(a)*d,range(.48,1.14))
  }
 }
 for(let j=0;j<(small?1250:2080);j++){
  // Gut gemischt, denn aufeinanderfolgende Startwerte gäben bei rand() Muster.
  let s=Math.imul(j+1,0x9E3779B1);s=Math.imul(s^s>>>16,0x85ebca6b);setzeWelt.seed((s^s>>>13)>>>0);
  const valley=j%4===0;
  let x=valley?range(-158,-79):range(-73,33),z=valley?range(64,124):range(-56,60);
  if(!open(x,z,.12))continue;
  const type=pick(['ampfer','ampfer','loewenzahn','loewenzahn','klee','nessel','immergruen','ringelblume','farn']),a=rand()*tau;
  if(j%14===0)thicket(x,z,range(.43,.86));
  // Nesseln und Farn stehen in Gruppen, Löwenzahn und Ampfer locker verteilt.
  const mal={ampfer:3.2,loewenzahn:2.4,klee:3.4,nessel:3.6,immergruen:1.5,ringelblume:2.2,farn:1.5}[type];
  for(let n=0;n<(small?2:6);n++){
   const r=range(-1.1,1.1),u=x+r*sin(a)+range(-.5,.5),v=z+r*cos(a)+range(-.5,.5);
   if(road(u,v)>89||hausTest(u,v,.09)||valley&&waterAt(u,v)[2]<1.14)continue;
   pflanze(type,u,H(u,v),v,mal*range(.75,1.25),rand()*tau,pick([0xfff6df,0xf0edd0,0xffffff,0xe6f3df]),range(-.12,.12))
  }
 }
 setzeWelt.region(oldRegion);setzeWelt.seed(saved)
}
export {begruenen};
