'use strict';
// A work shift starts at a bench, includes an errand with another worker and returns home.
// The three pairs keep independent clocks so that a conversation pauses only its own pair.
const wartezeit=[0,0,0],besuche=[
 [[-42.08,-19.35],[-39.5,-11.6],[-46,-19.65],[-29.2,-11.4]],
 [[-17.825,2],[-17.18,-10.51],[-10.46,8.36],[-23.94,-4.47]],
 [[-28.17,-8],[-29.7,-16.24],[-20.67,-25.1],[-29.56,.33]]
];
function bereiteWege(){
 const freiCache=new Map(),h=.52;
 function frei(x,z){
  const key=x*1024+z;
  if(!freiCache.has(key))freiCache.set(key,!intersects(h*x,h*z,.334));
  return freiCache.get(key)
 }
 function directPath(a,b,r=.25){
  const n=Math.ceil(dist(b[0]-a[0],b[1]-a[1])/.169);
  for(let i=0;i<=n;i++)if(intersects(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,r))return false;
  return true
 }
 function plan(a,b){
  if(directPath(a,b))return [a,b];
  let open=[],cost=new Map();
  function add(x,z,q,g){
   if(!frei(x,z))return;
   const key=x*1024+z;if(cost.has(key)&&cost.get(key)<=g)return;
   cost.set(key,g);
   const p=[x*h,z*h],d=dist(p[0]-b[0],p[1]-b[1]);
   open.push({x,z,p,g,q,d,score:g+d})
  }
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   let x=Math.round(a[0]/h)+i,z=Math.round(a[1]/h)+j,p=[x*h,z*h];
   if(directPath(a,p))add(x,z,null,dist(p[0]-a[0],p[1]-a[1]))
  }
  for(let n=0;open.length&&n<2300;n++){
   let at=0;
   for(let i=1;i<open.length;i++)if(open[i].score<open[at].score)at=i;
   const c=open[at];open[at]=open[open.length-1];open.pop();
   if(c.d<.82&&directPath(c.p,b)){
    const nodes=[b];
    for(let v=c;v;v=v.q)nodes.unshift(v.p);
    let list=[a];
    while(nodes.length){
     let next=nodes.length-1;
     while(next>0&&!directPath(list[list.length-1],nodes[next]))next--;
     list.push(nodes[next]);nodes.splice(0,next+1)
    }
    return list
   }
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    if(!i&&!j||i&&j&&(!frei(c.x+i,c.z)||!frei(c.x,c.z+j)))continue;
    add(c.x+i,c.z+j,c,c.g+(i&&j?1.414:1)*h)
   }
  }
  return null
 }
 for(let pair=0;pair<3;pair++){
  let first=villagers[pair*2],second=villagers[pair*2+1];
  for(let v of [first,second]){
   const path=v.path;
   const safe=path.slice(1).every((p,k)=>directPath(path[k],p));
   v.touren=[safe?path:plan(path[0],path[path.length-1])||path]
  }
  for(let i=1;i<4;i++){
   let [x,z]=besuche[pair][i],ok=false;
   for(let [a,b] of [[0,0],[.6,0],[-.6,0],[0,.7],[0,-.8],[1,1],[-1,-1]]){
    const shift=pair===0?-1:1;
    let u=[x+a+shift*.725,z+b],v=[x+a-shift*.725,z+b];
    if(!directPath(u,v,.39))continue;
    let A=plan(first.person[3],u),B=plan(second.person[3],v);
    if(!A||!B)continue;
    first.touren.push(A);second.touren.push(B);ok=true;break
   }
   if(!ok){first.touren.push(first.path);second.touren.push(second.path)}
  }
 }
 for(const v of villagers){
  v.touren=v.touren.map(p=>{
   const lengths=p.slice(1).map(([x,z],k)=>dist(x-p[k][0],z-p[k][1]));
   return {p,lengths,total:lengths.reduce((a,b)=>a+b,0)}
  });
  const col=v.i===0?0xc58547:v.i===2?0xa57452:0xd9ce97;
  const gift=group(v.arms[0].elbow,0,-.282,.051);
  if(v.i===0||v.i===1){
   piece(gift,orb,0xbd7535,.01,0,.032,.145,.072,.095);
   for(let j of [-1,0,1])piece(gift,orb,0xeebc73,.049*j,.066,.029,.009,.006,.062).rotation.y=.29
  }else if(v.i===2||v.i===3){
   piece(gift,cyl,0x966142,0,0,0,.019,.165,.018);
   for(let k=0;k<8;k++)piece(gift,orb,k%2?0x50854b:0x829a44,.038*cos(k*2.39),-.092,.041*sin(k*2.39),.035,.069,.021).rotation.z=.62*sin(k)
  }else{
   piece(gift,cyl,0xdbbc8f,.017,0,.032,.065,.251,.065).rotation.z=pi/2;
   for(let j of [-1,1])piece(gift,cyl,0x70342e,.017+j*.071,0,.032,.067,.017,.067).rotation.z=pi/2
  }
  gift.visible=false;v.gift=gift
 }
}
function weg(o,phase,round){
 const route=o.touren[round%o.touren.length],{p,lengths,total}=route;
 const rev=phase>=59,meet=phase>=32&&!rev;
 const duration=Math.min(31,total/(1.19+.078*sin(o.i*1.35+round))+.81);
 const at=rev?phase-59:phase-32+duration,walking=at>=0&&at<duration;
 let [x,z]=meet?p[p.length-1]:p[0],a=o.person[meet?6:4]*pi/180;
 let travel=0,pace=0;
 if(walking){
  let v=clamp((at-.36)/(duration-.81),0,1);
  const s=Math.min(.126,.19/(duration-.81));
  let u=(v<s?v*v/(2*s):v>1-s?1-s-(1-v)**2/(2*s):v-s/2)/(1-s);
  travel=clamp(u,0,1)*total;
  pace=clamp(Math.min(travel,total-travel)/.31,0,1);pace*=pace*(3-2*pace);
  let d=rev?total-travel:travel,j=0;
  while(j<lengths.length-1&&d>lengths[j])d-=lengths[j++];
  const [u0,v0]=p[j],[u1,v1]=p[j+1],f=clamp(d/(lengths[j]||1),0,1);
  x=u0+f*(u1-u0);z=v0+f*(v1-v0);
  let sign=rev?-1:1;
  a=v>=1?o.person[rev?4:6]*pi/180:Math.atan2(sign*(u1-u0),sign*(v1-v0))
 }
 return {x,z,a,walking,travel,pace}
}
function beiseite(o,x,z,dt){
 // Do not move an actor's scripted route. Blend a sideways step around the player's space.
 o.shift??=new T.Vector2();
 let dx=x-player.x,dz=z-player.z,d=dist(dx,dz),u=0,v=0;
 if(d<1.04&&!direct){
  let sign=Math.sign(dx*cos(o.angle)-dz*sin(o.angle))||1;
  if(d>.88||!o.avoid)o.avoid=sign;
  for(let j of [o.avoid,-o.avoid]){
   let f=j*.68*clamp((1.04-d)/.63,0,1);
   if(!intersects(x+f*cos(o.angle),z-f*sin(o.angle),.27)){u=f*cos(o.angle);v=-f*sin(o.angle);break}
  }
 }else o.avoid=0;
 o.shift.lerp(new T.Vector2(u,v),1-Math.exp(-dt*12));
 if(intersects(x+o.shift.x,z+o.shift.y,.232))o.shift.set(0,0);
 return [x+o.shift.x,z+o.shift.y]
}
