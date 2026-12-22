'use strict';
// Baumkronen. Wichtige Namen: begruenen.
// Branch cards assembled from Poly Haven Island Tree 01 leaves (CC0).
function begruenen(){
 const saved=seed,oldRegion=region;
 seed=335171;
 leaf.map=tex('laub_insel');
 leaf.map.wrapS=leaf.map.wrapT=T.ClampToEdgeWrapping;
 leaf.alphaTest=.39;
 // Give each tree its own late summer tint. Preserve the existing branch lighting.
 const trunks=[];
 for(const batch of batches.values()){
  if(batch.mat===leaf&&batch.region==='leaf'){
   for(const [matrix,color] of batch.data){
    const e=matrix.elements;
    const sunlit=sin(e[12]*.48+e[14]*.24)*.5+.5;
    color.r*=.86+sunlit*.27;color.g*=1.07;color.b*=1.21;
   }
  }
  if(batch.geo===assets.baum[0][0])for(const [matrix] of batch.data){
   const e=matrix.elements;trunks.push([e[12],e[14]])
  }
 }
 region='meadow';
 const pixels=maskCtx.getImageData(0,0,2048,2048).data;
 function road(x,z){
  return pixels[4*(Math.floor((z+220)*2048/600)*2048+Math.floor((x+300)*2048/600))]
 }
 function open(x,z,r){
  return road(x,z)<90&&!intersects(x,z,r)&&!(x<-70&&z>37&&waterAt(x,z)[2]<1.32)
 }
 // Four crossed, wind-bent silhouettes. Draw the flowers and leaves only once.
 function herb(type){
  const map=canvas(512,512,g=>{
   function oval(x,y,w,h,a,c){
    g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,a,0,tau);g.fill()
   }
   function line(x,y,u,v,r,c){
    g.strokeStyle=c;g.lineWidth=r;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
   }
   for(let j=0;j<(type===3?17:8);j++){
    const x=range(62,449),y=range(42,205),base=256+(x-256)*.55;
    const stem=pick(['#718434','#667732','#899440','#99a345']);
    line(base,511,x,y,3.8,stem);
    for(let n=0;n<10;n++){
     let f=range(.08,.84),u=base+(x-base)*f,v=511+(y-511)*f,b=(n%2?1:-1)*range(.48,1.35);
     let l=range(22,62)*(1.23-f*.6);
     oval(u+l*.5*sin(b),v-l*.5*cos(b),l*(type===3?.066:.136),l*.55,b,pick(['#60762f','#8a9634','#637f41','#a5b750']))
    }
    if(type===3){
     for(let k=0;k<12;k++)oval(x+(k%2?4:-4),y+k*5,3.2,9,k%2?.54:-.54,k%3?'#d9b866':'#e7d28f')
    }else{
     const r=range(11,21),count=[11,5,8][type],s=range(.45,1);
     for(let k=0;k<count;k++){
      const a=tau*k/count+j;
      oval(x+sin(a)*r*.69,y-cos(a)*r*.69*s,r*[.23,.6,.35][type],r*.72,a,
       [['#fff5cd','#fffcf2'],['#dc3922','#fa5434'],['#7188ef','#9399ff']][type][k%2])
     }
     oval(x,y,r*.42,r*.4*s,0,type===1?'#392222':'#f4ad26')
    }
   }
  });
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshLambertMaterial({map,alphaTest:.38,side:T.DoubleSide});
  winds(mat,type===3?'0.092':'0.068');return mat
 }
 const plants=[0,1,2,3].map(herb);
 const patch=new T.PlaneGeometry(1,1);patch.userData.range=small?29:36;
 const bush=new T.MeshLambertMaterial({map:leaf.map,alphaTest:.41,side:T.DoubleSide});
 winds(bush,'0.049');
 const branch=new T.PlaneGeometry(1,1);branch.userData.range=49;
 function thicket(x,z,h){
  if(!open(x,z,.4)||road(x,z)>0||onRoad(x,z,h*.68))return;
  const tint=pick([0x99b77c,0xe6dd9e,0xb9c887,0xd4eabb]);
  for(let n=0;n<8;n++){
   const a=n*2.4,f=range(.62,1.14)*h;
   draw(branch,bush,C(tint).multiplyScalar(.56+.48*f/h),x+sin(a)*.24*h,H(x,z)+f*.39,z+cos(a)*.24*h,f*.93,f,1,range(.12,.79),a,range(-.55,.55))
  }
 }
 for(const [x,z] of trunks){
  for(let n=0;n<(small?2:4);n++){
   const a=rand()*tau,d=range(.69,2.1);
   thicket(x+sin(a)*d,z+cos(a)*d,range(.48,1.14))
  }
 }
 for(let j=0;j<(small?1250:2080);j++){
  const valley=j%4===0;
  let x=valley?range(-158,-79):range(-73,33),z=valley?range(64,124):range(-56,60);
  if(!open(x,z,.12))continue;
  const type=pick([0,0,1,2,3,3,3]),a=rand()*tau;
  if(j%14===0)thicket(x,z,range(.43,.86));
  for(let n=0;n<(small?4:7);n++){
   const r=range(-1.28,1.28),u=x+r*sin(a)+range(-.52,.52),v=z+r*cos(a)+range(-.52,.52);
   if(road(u,v)>89||hausTest(u,v,.09)||valley&&waterAt(u,v)[2]<1.14)continue;
   const h=range(.29,.64)*(type===3?1.19:1)*(road(u,v)>0?.67:1);
   const phi=rand()*pi,tint=pick([0xfff6df,0xece9bf,0xffffff,0xe6f3df]);
   for(let k=0;k<(small&&n%2?1:2);k++)
    draw(patch,plants[type],tint,u,H(u,v)+h*.438,v,h*range(.86,1.34),h,1,range(-.21,.21),phi+k*1.52,range(-.12,.12))
  }
 }
 region=oldRegion;seed=saved
}
