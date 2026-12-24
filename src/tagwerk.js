'use strict';
// Werkzeuge und Werkstücke, Wegfindung der Bewohner. Wichtige Namen: bereiteWege, weg, beiseite.
// A work shift starts at a bench, includes an errand with another worker and returns home.
// The three pairs keep independent clocks so that a conversation pauses only its own pair.
import './wegweiser.js';
import {C,T,clamp,cos,dist,intersects,orb,pi,sin,tau,wood} from './welt.js';
import {group,linen,piece,villagers} from './leben.js';
import {direct,player} from './spiel.js';
const wartezeit=[0,0,0],besuche=[
 [[-42.08,-19.35],[-39.5,-11.6],[-46,-19.65],[-29.2,-11.4]],
 [[-17.825,2],[-17.18,-10.51],[-10.46,8.36],[-23.94,-4.47]],
 [[-28.17,-8],[-29.7,-16.24],[-20.67,-25.1],[-29.56,.33]]
];
// Collect the patches of one material in a single draw call.
function werkform(){
 const root=new T.Group();
 let positions=[],colors=[],uv=[],indices=[];
 function surface(nx,ny,sample){
  const start=positions.length/3;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx,v=j/ny,[x,y,z,c]=sample(u,v);
   positions.push(x,y,z);colors.push(c.r,c.g,c.b);uv.push(u,v);
   if(i&&j){
    const b=start+j*(nx+1)+i,a=b-nx-1;
    indices.push(a-1,a,b,b,b-1,a-1)
   }
  }
 }
 function finish(options={}){
  const geo=new T.BufferGeometry();
  for(const [key,data,size] of [['position',positions,3],['color',colors,3],['uv',uv,2]])
   geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
  geo.setIndex(indices);geo.computeVertexNormals();
  piece(root,geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84,...options}),0,0,0);
  positions=[];colors=[];uv=[];indices=[]
 }
 return {root,surface,finish}
}
function arbeitsgeraet(i){
 const {root,surface,finish}=werkform();
 const timber={map:wood.map,normalMap:wood.normalMap,normalScale:new T.Vector2(.29,.29),roughness:.72};
 // Turn a profile around the grip, or across the shaft for a hammer head.
 // The exponent changes a round section into a chamfered square.
 function turn(profile,color,cross=false,power=1,n=24){
  const shape=x=>Math.sign(x)*Math.abs(x)**power;
  surface(n,profile.length-1,(u,v)=>{
   const [z,r,d=r,shade=1]=profile[Math.round(v*(profile.length-1))],a=tau*u;
   const x=r*shape(cos(a)),y=d*shape(sin(a)),c=C(color).multiplyScalar(shade);
   return cross?[x,z,.235-y,c]:[x,y,z,c]
  })
 }
 if(i===1||i===4){
  const cooper=i===1,end=cooper?.286:.264;
  turn([[-.103,0],[-.103,.015],[-.099,.02],[-.09,.021],[-.068,.017],[-.02,.016,.018],
   [.052,.015,.017],[.12,.013,.016],[.18,.016,.019],[end-.003,.014],[end,.012],[end,0]],0xffd294);
  if(cooper){
   turn([[-.098,0],[-.098,.041],[-.093,.048],[-.061,.05],[0,.052],[.061,.05],[.093,.048],[.098,.041],[.098,0]],0xe9aa6b,true,.83,16);
   finish(timber);
   for(let s of [-1,1]){
    const b=s*.069;
    turn([[b-.009,.048],[b-.008,.051],[b-.006,.052],[b+.006,.052],[b+.008,.051],[b+.009,.048]],0x625448,true,.83,16)
   }
  }else{
   finish(timber);
   turn([[-.089,0],[-.089,.018],[-.086,.022],[-.074,.022],[-.065,.017],[-.053,.017],
    [-.032,.023,.025],[.026,.023,.025],[.05,.021,.017],[.085,.024,.004],[.087,.022,.002],[.087,0]],0x696566,true,.31);
   turn([[-.09,0],[-.09,.018],[-.087,.0225],[-.083,.0225],[-.082,.021]],0xc3b9a7,true,.31);
   turn([[.164,.015],[.167,.018,.02],[.175,.018,.02],[.176,.015]],0x775541)
  }
  finish({metalness:.48,roughness:.43})
 }else if(i===2){
  turn([[-.495,0],[-.49,.018],[-.32,.017],[.04,.014],[.28,.016],[.392,.014],[.397,.011],[.397,0]],0xedba82);
  finish(timber);
  // Packed stems splay beyond two lashings. Vary their tips independently
  // without consuming any random numbers from the village generator.
  for(let k=0;k<104;k++){
   const a=k*2.39996,r=Math.sqrt((k+1)/104),L=.298+.034*sin(48*k)+.017*cos(17*k);
   const twig=C(0x71432b).lerp(C(0xe4ad62),.48+.38*sin(8*k));
   surface(5,8,(u,v)=>{
    const d=.016+.019*r+v*v*(.013+.059*r),w=.006-.0046*v*v;
    const bend=.007*v*sin(k+6*v),c=twig.clone().multiplyScalar(.64+.46*v+.09*cos(tau*u));
    return [d*cos(a)+bend+w*cos(tau*u),d*sin(a)*(.99-.24*v)+w*sin(tau*u),-.329-L*v,c]
   })
  }
  finish();
  for(let z of [-.357,-.416])for(let n=-2;n<=2;n++){
   const h=z+.004*n,r=z<-.4?.047:.041;
   turn([[h-.0022,r-.004],[h-.001,r],[h+.001,r],[h+.0022,r-.004]],n===0?0xc99a58:0x805337)
  }
  finish()
 }else if(i===5){
  turn([[-.124,0],[-.124,.01],[-.121,.014],[-.085,.014],[-.085,.046],[-.082,.052],[-.075,.052],[-.072,.048],
   [-.072,.019],[.072,.019],[.072,.048],[.075,.052],[.082,.052],[.085,.046],[.085,.014],[.121,.014],[.124,.01],[.124,0]],0xf8bd80);
  finish(timber);
  surface(32,152,(u,v)=>{
   const a=tau*u,z=.143*(v-.5),twist=cos(tau*(v*37-u));
   const r=.041+.004*sin(pi*v)+.0012*twist+.0008*sin(29*v+2*a);
   const c=C(0xe4c799).multiplyScalar(.78+.18*twist+.08*cos(65*v));
   return [r*cos(a),r*sin(a),z,c]
  });
  finish({normalMap:linen,normalScale:new T.Vector2(.54,.54)})
 }
 return root
}
// Build each object once. Both hands use the same geometry and materials.
// In the hand's local frame +Z is the palm normal, -Y points along the fingers.
function handstueck(kind){
 const {root,surface,finish}=werkform();
 const bell=x=>Math.exp(-x*x);
 if(kind===0){
  // Flatten the oven floor and cut three tapered scores through the crust.
  const crumb=C(0xffcd81),flour=C(0xffe6bc);
  surface(112,72,(u,v)=>{
   const a=(u-.5)*pi,t=(v-.5)*tau,r=Math.pow(Math.max(0,cos(a)),.79);
   const x=.146*sin(a),y=.094*r*sin(t),h=r*cos(t);
   const grain=sin(858*x+574*y+4*h)*cos(587*y-322*x+39*h);
   const blister=.42*sin(109*x+90*y)+.24*sin(196*x-225*y)+.34*grain;
   const d=Math.min(...[-1,0,1].map(k=>Math.hypot((x-.055*k-.31*y-.002*blister)/.012,t/1.26)));
   const split=bell(d*d*1.52),lip=bell((d-.93)*5);
   const z=.032+.078*(h<0?Math.tanh(h*2)*.74:h)-.009*split+.003*lip+.0016*blister;
   const c=C(0xa34b1b).lerp(C(0xe79843),clamp(.65-.48*h+.38*blister,0,1));
   c.lerp(flour,Math.max(0,.35*blister+.12*sin(69*x+6*h)+.07*h));
   c.multiplyScalar(1-.48*lip).lerp(crumb,split).multiplyScalar(.91+.17*grain+.22*Math.min(0,h));
   return [.01+x,y*(1+.022*blister),z,c]
  });
  finish()
 }else if(kind===1){
  // Opposite pairs on five cut sprigs, each blade cupped around its midrib.
  for(let k=0;k<5;k++){
   const angle=k*2.4,length=.204+.016*sin(k*4);
   function stem(f){
    const r=k===0?0:.009+.037*f*f;
    return [r*cos(angle),.081-length*f,.01+r*sin(angle)]
   }
   surface(8,12,(u,v)=>{
    const [x,y,z]=stem(v);
    return [x+.003*cos(tau*u),y,z+.003*sin(tau*u),C(0x849044)]
   });
   for(let j=0;j<3;j++)for(let side of [-1,1]){
    const a=angle+j*pi/2,L=.075-j*.012,b=stem(.55+j*.2);
    surface(12,28,(u,v)=>{
     const q=u*2-1,w=Math.abs(q),arch=sin(pi*v);
     const tooth=cos(14*pi*v);
     const width=L*.35*Math.pow(Math.max(0,arch),.72)*(1.23-.45*v)*(1+.065*tooth*w);
     const out=side*L*v*(.9-.17*j),across=q*width;
     const vein=bell(8*sin(pi*(v-.18*w)*6))*(1-w);
     const fold=.009*arch*w+.003*tooth*w*w*arch-.005*v*v+.001*vein;
     const c=C(0x31582c).lerp(C(0x91ac49),.17+.18*j+.12*sin(k+j)+.13*v);
     c.lerp(C(0xc0c97a),q===0?.68:.36*vein).multiplyScalar(.64+.36*v+.12*tooth*w);
     return [b[0]+out*cos(a)-across*sin(a),b[1]-L*(.8*v+.15*arch)+fold,b[2]+out*sin(a)+across*cos(a),c]
    })
   }
  }
  finish({roughness:.63});
  for(let j=-1;j<=1;j++)surface(28,8,(u,v)=>{
   const a=tau*u,r=.013+.0027*cos(tau*v);
   return [r*cos(a),.018+.005*j+.0027*sin(tau*v)+.002*cos(a),.01+r*sin(a),C(0xc58b49).multiplyScalar(.82+.16*cos(16*a+tau*v))]
  });
  finish()
 }else{
  // Rolled linen with two woven border stripes. The cut ends follow
  // the same spiral as the outside, with dark contact between layers.
  const flax=C(0xedd4a1),red=C(0x9c3827);
  function fabric(u,v,edge){
   const a=tau*(v*6-.17),r=.012+.051*v-.0085*edge+.0014*sin(3*a);
   const x=(u-.5)*.251+.0018*sin(2*a+u*5)+.003*sin(24*v);
   const d=Math.abs(x),trim=Math.abs(d-.109);
   const c=(trim<.003||Math.abs(trim-.007)<.0014?red:flax).clone();
   c.multiplyScalar((.58+.42*v)*(.96-.63*edge**4-.36*bell((d-.071)/.011)));
   return [.017+x,r*cos(a),.032+r*sin(a),c]
  }
  surface(96,72,(u,v)=>fabric(u,(4.5+1.5*v)/6,0));
  for(let end of [0,1])surface(216,5,(u,v)=>fabric(end,u,v));
  surface(96,4,(u,v)=>fabric(u,1,v));
  surface(8,36,(u,v)=>fabric(u,v/6,1));
  finish({normalMap:linen,normalScale:new T.Vector2(.47,.47)});
  for(let s of [-1,1]){
   surface(12,48,(u,v)=>{
    const a=tau*(v-.17),r=.056+.0085*v+.0085*bell(v/.05)+.0014*sin(3*a)+.001*sin(pi*u);
    const c=C(0x803e29).lerp(C(0xe0af61),(u===1/12||u===11/12)?.61:0);
    return [.017+s*.071+.018*(u-.5),r*cos(a),.032+r*sin(a),c]
   })
  }
  finish();
  const brass=new T.MeshStandardMaterial({color:0xc79548,roughness:.39,metalness:.38});
  for(let s of [-1,1])piece(root,orb,brass,.017+s*.071,0,.091,.005,.005,.0028)
 }
 return root
}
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
 const goods=[0,1,2].map(handstueck);
 for(const v of villagers){
  v.touren=v.touren.map(p=>{
   const lengths=p.slice(1).map(([x,z],k)=>dist(x-p[k][0],z-p[k][1]));
   return {p,lengths,total:lengths.reduce((a,b)=>a+b,0)}
  });
  const gift=group(v.arms[0].elbow,0,-.282,.051);
  gift.add(goods[v.i<2?0:v.i<4?1:2].clone());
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
function beiseite(o,x,z,dt,spricht){
 // Do not move an actor's scripted route. Blend a sideways step around the player's space.
 o.shift??=new T.Vector2();
 // Im Gespräch bleibt die Person, wo sie beim Ansprechen stand. Sonst rückt sie zurück und die Nahaufnahme zeigt ins Leere.
 if(spricht)return [x+o.shift.x,z+o.shift.y];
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
export {arbeitsgeraet,beiseite,bereiteWege,besuche,handstueck,wartezeit,weg};
