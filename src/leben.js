'use strict';
// Die sechs sprechenden Bewohner und ihr Tagesablauf. Wichtige Namen: resident, duty, villagers.
import {besetzeKopf} from './mimik.js';
import './reihen.js';
import {$,C,H,T,V,canvas,clamp,cos,cube,dist,orb,pi,scene,sin,tau,tex} from './welt.js';
import {BARETT,KREMPE,hautlicht,kopfputz} from './figurstoff.js';
import {webtakt} from './webtakt.js';
import {belebt} from './schritte.js';
import {folgeErreicht} from './auftragsdaten.js';
import {arbeitsgeraet,beiseite,wartezeit,weg} from './tagwerk.js';
import {activeLine,anglePan,direct,effect,jaw,player,playing,roundSound,stage,until,webklang} from './spiel.js';
import {gegenueber} from './reihenspiel.js';
import {film,still} from './regie.js';
import {wegweisung} from './wegweisung.js';
import {landmarks} from './ort.js';
const villagers=[],headShape=new T.BufferGeometry();
const facePos=D.heads.map(x=>x*.000103);
headShape.setAttribute('position',new T.Float32BufferAttribute(facePos,3));headShape.setIndex(D.faces);headShape.computeVertexNormals();
const handShape=new T.BufferGeometry();
handShape.setAttribute('position',new T.Float32BufferAttribute(HAND[0].map(x=>x*.000102),3));handShape.setIndex(HAND[1]);handShape.computeVertexNormals();
const handMat=new T.MeshStandardMaterial({color:0xc98664,roughness:.8});
const openMouth=facePos.slice();
for(let k=0;k<openMouth.length;k+=3){
 const x=openMouth[k],y=openMouth[k+1],z=openMouth[k+2];
 if(z>.042&&y<-.059)openMouth[k+1]-=.008*clamp((-y-.059)/.009,0,1)*clamp((.051-Math.abs(x))/.032,0,1);
}
headShape.morphAttributes.position=[new T.Float32BufferAttribute(openMouth,3)];
const smile=facePos.slice(),blink=facePos.slice();
for(let k=0;k<facePos.length;k+=3){
 let x=facePos[k],y=facePos[k+1],z=facePos[k+2];
 if(z<.061)continue;
 let cheek=Math.exp(-((Math.abs(x)-.024)**2*5800+(y+.06)**2*6250));
 smile[k]+=.0034*Math.sign(x)*cheek;smile[k+1]+=.0048*cheek;
 if(y>-.013&&y<.014&&Math.abs(Math.abs(x)-.032)<.022){
  blink[k+1]*=.168;blink[k+2]+=.0028
 }
}
headShape.morphAttributes.position.push(new T.Float32BufferAttribute(smile,3),new T.Float32BufferAttribute(blink,3));
const faceTint=[];
for(let i=0;i<facePos.length;i+=3){
 let x=Math.abs(facePos[i]),y=facePos[i+1],z=facePos[i+2];
 let color=C(0xd89674);
 color.multiplyScalar(.975+.04*sin(1384*x+62*y)*sin(1432*y-z*182));
 let blush=Math.exp(-((x-.043)**2*2406+(y+.027)**2*2762));
 color.lerp(C(0xc8674f),.34*blush);
 if(z>.079){
  let lips=(x/.024)**2+((y+.064-.002*cos(x*160))/.007)**2;
  color.lerp(C(0x833e37),.68*clamp(1.34-lips,0,1));
  color.multiplyScalar(1-.48*Math.exp(-((y+.064)**2*1800000+x*x*2100)));
  const socket=Math.exp(-((x-.033)**2*2300+(y-.002)**2*5400));
  color.multiplyScalar(1-.38*socket);
 }
 const n=facePos.length?headShape.attributes.normal.getY(i/3):0;
 color.multiplyScalar(.94+clamp(n,-.8,.72)*.32);
 if(z>.028&&y>-.033&&y<-.011&&x>.023)color.lerp(C(0xc56a51),.32);
 if(y>.01&&y<.021&&x>.012&&x<.054&&z>.065)color.lerp(C(0x774832),.39);
 faceTint.push(...color.toArray())
}
headShape.setAttribute('color',new T.Float32BufferAttribute(faceTint,3));
function group(parent,x=0,y=0,z=0){let obj=new T.Group();obj.position.set(x,y,z);parent.add(obj);return obj}
const fabrics=new Map(),linen=tex('rough_linen_n',true),wool=tex('poly_wool_herringbone'),woolN=tex('poly_wool_herringbone_n',true),hide=tex('brown_leather');
const cloth=new T.MeshStandardMaterial({map:wool,normalMap:woolN,color:C(0xffffff).multiplyScalar(1.72),roughness:.99,normalScale:new T.Vector2(.47,.47)});
const leatherMat=new T.MeshStandardMaterial({map:hide,roughness:.69,color:C(0xffe6ce).multiplyScalar(1.65)});
function piece(parent,geo,col,x,y,z,w=1,h=1,d=1){
 if(!col.isMaterial&&!fabrics.has(col)){
  let m=cloth.clone();m.color.multiply(C(col));m.side=T.DoubleSide;
  if(col===0x472e20||col===0x75442d)m=leatherMat;
  if([0xe6d6b1,0xb5a284].includes(col)){m.map=wool;m.normalMap=linen;m.normalScale.set(.41,.41);m.color=C(col).multiplyScalar(4.62)}
  if(geo===orb&&w<.08||geo===cube)m=new T.MeshStandardMaterial({color:col,roughness:.83});
  fabrics.set(col,m)
 }
 let m=new T.Mesh(geo,col.isMaterial?col:fabrics.get(col));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m
}
function garment(parent,c,spec,depth,fold=.004,arc=pi){
 const g=new T.LatheGeometry(spec.map(([y,r])=>new T.Vector2(r,y)),40,-arc,arc*2);
 let p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const a=Math.atan2(p.getX(i),p.getZ(i)),y=p.getY(i),f=1+fold*(sin(a*14+y*2)+.45*sin(27*a+y*4))/.18;
  p.setXYZ(i,p.getX(i)*f,y,p.getZ(i)*depth*f)
 }g.computeVertexNormals();return piece(parent,g,c,0,0,0)
}
// Bake rigid details sharing one joint into one coloured mesh.
const trimMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.79});
function joinTrim(parent){
 const parts=parent.children.filter(m=>m.isMesh&&!m.userData.animated&&!m.material.map&&!m.material.normalMap&&!m.material.vertexColors);
 if(parts.length<2)return;
 const pos=[],norm=[],colors=[],idx=[];
 for(const m of parts){
  m.updateMatrix();
  const g=m.geometry.clone().applyMatrix4(m.matrix),base=pos.length/3;
  pos.push(...g.attributes.position.array);norm.push(...g.attributes.normal.array);
  for(let n=0;n<g.attributes.position.count;n++)colors.push(...m.material.color.toArray());
  for(const n of g.index.array)idx.push(base+n);
  parent.remove(m)
 }
 const g=new T.BufferGeometry();
 for(const [key,data] of [['position',pos],['normal',norm],['color',colors]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
 g.setIndex(idx);piece(parent,g,trimMat,0,0,0)
}
// Cut cloth on closely spaced rings. UV distance follows the pattern in metres.
function panel(parent,col,profile,depth,fold,seed,arc=pi,kind=''){
 const slices=arc===pi?76:36,rows=[],pos=[],uv=[],rgb=[],idx=[],right=[],left=[];
 for(let j=1;j<profile.length;j++){
  const [a,r]=profile[j-1],[b,s]=profile[j],count=Math.max(1,Math.ceil((b-a)/.031));
  for(let n=0;n<count;n++)rows.push([a+(b-a)*n/count,r+(s-r)*n/count]);
 }
 rows.push(profile.at(-1));
 const low=rows[0][0],high=rows.at(-1)[0],skirt=kind==='skirt',apron=kind==='apron',loose=skirt||apron;
 for(let j=0;j<rows.length;j++){
  const [y,r]=rows[j],t=(y-low)/(high-low),drop=1-t;
  for(let k=0;k<=slices;k++){
   let u=k/slices,a=(2*u-1)*arc;
   let A=a+.043*sin(4*a+seed+y*4)+.036*sin(2*a+y*8)+.035*y;
   let ridge=.63*sin(15*A+seed)+.26*sin(24*A-4*y)+.24*cos(9*A+seed);
   const ripple=sin(76*y+2.7*sin(a*3+seed)+2*cos(a+y*12));
   const pinch=loose?0:Math.pow(.5+.5*ripple,3);
   let rad=r+fold*(ridge*(loose?.42+.7*drop:.67)-.67*pinch);
   let h=y+(loose?drop**3*(.013*sin(3*a+seed)+.007*cos(6*a)+.034*Math.abs(2*u-1)**5*Number(apron)):.003*sin(4*a+seed)*sin(t*pi));
   let shade=.94+.15*ridge-.23*pinch-.09*(1-cos(a*3+seed+y*8));
   if(loose){
    shade-=.26*t**9+.17*drop**9;
    const edge=h-low-(h-y);
    if(apron&&((j===1)||(j===3&&seed===5)||k===1||k===slices-1))shade*=seed===5?.29:.62;
    if(skirt&&edge<.04)shade*=.66;
   }
   if(kind==='bodice')shade*=.67+.33*sin(pi*t);
   if(kind==='cape'){
    h+=drop*(.057*sin(a)**2-.052*Math.max(0,-cos(a))+.013*sin(5*a+seed));
    shade*=.98-.48*t**3;
   }
   const x=rad*sin(a),z=rad*depth*cos(a),at=pos.length/3;
   pos.push(x,h,z);uv.push(u*arc*rows[0][1]*3.7,(y-low)*1.85);
   rgb.push(shade,shade,shade);
   if(loose){
    for(let side of [-1,1]){
     const near=.5+.5*side*sin(a),front=clamp(z/.099,-1,1);
     const swing=Math.min(1,drop*2.35);
     (side===1?right:left).push(x+.012*side*drop,h+.036*drop*near, z+swing*front*(.026+.122*(front>0?near:1-near)));
    }
   }
   if(k&&j){const prev=at-slices-1;idx.push(prev-1,prev,at,prev-1,at,at-1)}
  }
 }
 const geo=new T.BufferGeometry();
 for(let [key,data,size] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
 geo.setIndex(idx);geo.computeVertexNormals();
 if(loose)geo.morphAttributes.position=[left,right].map(arr=>new T.Float32BufferAttribute(arr,3));
 const obj=piece(parent,geo,col,0,0,0);
 obj.material=obj.material.clone();obj.material.vertexColors=true;obj.material.side=T.DoubleSide;
 return obj
}
function cord(parent,col,points,r=.003){
 const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>V(x,y,z)));
 return piece(parent,new T.TubeGeometry(path,points.length*3,r,6,false),col,0,0,0)
}
// Narrow embroidered braid, repeated around a cap or a cape. Keep the seam at the back.
const braids=[];
function stitched(i){
 if(braids[i])return braids[i];
 const trim=canvas(256,96,g=>{
  g.fillStyle=['#813c29','#493125','#885c35','#354b39','#74411f','#2a4158'][i];g.fillRect(0,0,256,96);
  g.lineWidth=5;g.strokeStyle=['#eccf93','#c5a57a','#d2a35a','#c7ba80','#d5a060','#a6bace'][i];
  for(let y of [10,86]){g.beginPath();g.moveTo(0,y);g.lineTo(256,y);g.stroke()}
  g.setLineDash([6,2]);g.lineWidth=4;
  for(let j=0;j<4;j++){
   let x=j*64;
   g.beginPath();g.moveTo(x,48);g.lineTo(x+32,21);g.lineTo(x+64,48);g.lineTo(x+32,75);g.closePath();g.stroke();
   g.beginPath();g.arc(x+32,48,7,0,tau);g.stroke()
  }
 });
 trim.colorSpace=T.SRGBColorSpace;trim.wrapS=T.RepeatWrapping;trim.repeat.x=10;trim.anisotropy=4;
 return braids[i]=new T.MeshStandardMaterial({side:T.DoubleSide,map:trim,roughness:.85,normalMap:linen,normalScale:new T.Vector2(.29,.29)})
}
function resident(person,i){
 const [name,trade,color]=person,man=[1,2,4].includes(i),tunic=parseInt(color,16),skin=0xc2815b,sleeve=man?0xb5a284:0xe6d6b1,leather=0x472e20;
 const root=group(scene),body=group(root,0,.9),head=group(body,0,.735,.026),arms=[],legs=[];
 root.scale.setScalar([.975,1.03,1,.953,1.06,.96][i]);
 const width=[.958,1.128,1.009,1.047,1.047,.941][i],eyes=[],brows=[];
 const face=besetzeKopf(head,i,man,width,eyes,brows);
 const nackenhaut=new T.MeshStandardMaterial({color:man?0xaf7558:0xc58c70,roughness:.68});nackenhaut.onBeforeCompile=hautlicht;
 piece(head,new T.LatheGeometry([[.065,-.191],[.058,-.15],[.051,-.105],[.056,-.081],[.066,-.061],[.063,-.034]].map(a=>new T.Vector2(...a)),36),nackenhaut,0,0,-.025,1,1,.97);
 if(man){
  const filz=cloth.clone();filz.side=T.DoubleSide;filz.normalScale.set(.9,.9);filz.color=C(i===2?0x6b5138:i===4?0x7a5a35:tunic).multiplyScalar(i===1?2.2:3.6);
  const hut=piece(head,kopfputz(i===4?KREMPE:BARETT),filz,0,0,.002,i===1?1.09:1.03,1.03,1.05);hut.rotation.z=i===1?.07:-.04;
  // Das Band liegt knapp außen auf dem Hut und macht dessen Falten und Neigung mit.
  piece(hut,kopfputz(i===4?[[.108,.064],[.1135,.066],[.1125,.082],[.106,.084]]:[[.105,.048],[.112,.05],[.112,.067],[.104,.07]]),stitched(i),0,0,0);
 }
 if(!man&&i!==5){
  const coif=garment(head,sleeve,[[-.169,.078],[-.13,.098],[-.05,.112],[.023,.113],[.078,.09],[.096,.059]],1,.003,1.64);
  coif.rotation.y=pi;coif.position.z=-.014;
  piece(head,orb,sleeve,0,-.076,-.131,.055,.048,.048);
  for(let f of [-1,1])piece(head,orb,sleeve,.029*f,-.128,-.127,.023,.084,.013).rotation.z=f*.33
 }
 for(let brow of brows)brow.userData.animated=true;
 joinTrim(head);
 const waist=group(root,0,.881);
 const edging=[0xc49b63,0xac864e,0x927549,0xbd985d,0xc58b49,0xa09873][i];
 const cape=[2,3].includes(i),bib=i===1;
 panel(body,tunic,[[.064,.16],[.134,.148],[.175,.151],[.201,.16],[.234,.159],[.326,.181],[.384,.196],[.456,.2],[.493,.19],[.532,.129],[.567,.064]],.744,.006,i,pi,'bodice');
 // Linen chemise gathered at the throat, with a folded binding.
 panel(body,sleeve,[[.452,.19],[.478,.194],[.501,.183],[.532,.14],[.553,.114],[.563,.093],[.571,.091],[.581,.076],[.593,.074],[.599,.078],[.603,.073]],.81,.004,i);
 if(cape){
  const tone=i===2?0x714832:0x455b3b;
  panel(body,tone,[[.312,.288],[.338,.29],[.409,.281],[.467,.263],[.513,.215],[.55,.159],[.573,.111],[.591,.105],[.599,.094],[.612,.088],[.617,.079]],.745,.011,i,pi,'cape');
  piece(body,new T.TorusGeometry(.022,.0038,6,24),edging,0,.474,.197).rotation.x=.42;
  cord(body,edging,[[-.024,.463,.205],[0,.476,.201],[.02,.484,.194]],.0022)
 }else{
  // Open V of the shirt, bound with a narrow wool edge.
  for(let side of [-1,1]){
   cord(body,tunic,[[0,.44,.151],[side*.082,.472,.141],[side*.134,.504,.104],[side*.153,.523,.027],[side*.125,.528,-.071],[0,.531,-.116]],.009);
   cord(body,edging,[[0,.44,.16],[side*.082,.472,.15],[side*.134,.504,.113],[side*.153,.523,.036]],.0018)
  }
 }
 if(!man){
  for(let side of [-1,1])cord(body,tunic,[[side*.037,.151,.113],[side*.043,.23,.119],[side*.043,.332,.136],[side*.051,.44,.147]],.008);
  const tie=[];
  for(let j=0;j<(cape?7:13);j++){
   const y=.18+.021*j,s=j%2?1:-1,z=.12+.039*j/12;
   tie.push([s*(.038+j*.0008),y,z]);
   piece(body,new T.TorusGeometry(.0043,.0014,5,9),edging,s*(.038+j*.0008),y,z);
  }
  cord(body,0xd3b88a,tie,.0024)
 }else if(bib){
  panel(body,leather,[[.132,.17],[.225,.178],[.332,.189],[.411,.196]],.836,.003,i,.656);
  for(let s of [-1,1]){
   cord(body,0x67432a,[[s*.103,.39,.148],[s*.124,.481,.132],[s*.138,.535,.048],[s*.132,.533,-.042],[s*.09,.427,-.14],[0,.152,-.116]],.013);
   piece(body,orb,edging,s*.103,.398,.156,.006,.006,.005)
  }
 }else{
  for(let j=0;j<(cape?5:10);j++)piece(body,orb,edging,0,.178+.028*j,.117+.0042*j,.006,.006,.006);
 }
 joinTrim(body);
 panel(waist,tunic,man?[[i===2?-.49:-.264,.238],[-.129,.216],[.036,.19],[.123,.152]]:[[-.793,.322],[-.702,.308],[-.32,.263],[-.062,.211],[.123,.152]],man?.855:.923,.016,i,pi,'skirt');
 if(i!==2&&i!==4){
  const clothColor=i===1?leather:i===3?0xb5a284:sleeve;
  panel(waist,clothColor,[[i===1?-.389:i===3?-.526:-.674,i===1?.26:i===3?.31:.33],[-.306,.291],[-.118,.252],[.041,.203],[.122,.16]],.983,i===1?.006:.014,i,i===3?.69:i===5?1.026:.85,'apron')
 }
 garment(waist,leather,[[.099,.175],[.103,.176],[.145,.165],[.149,.161]],.851,.001);
 piece(waist,new T.TorusGeometry(.022,.004,6,28),edging,0,.125,.15,1.34,.9,1);
 cord(waist,edging,[[-.031,.125,.152],[0,.125,.157],[.021,.125,.156]],.002);
 for(let j of [-3,-2,-1,1,2,3])piece(waist,orb,edging,.176*sin(j*.247),.124,.148*cos(j*.247),.0035,.0035,.0035);
 const bag=group(waist,.157,.075,.096);bag.rotation.y=.72;
 panel(bag,leather,[[-.109,.007],[-.103,.049],[-.082,.064],[-.021,.063],[.017,.043],[.043,.05]],.72,.004,i);
 piece(bag,orb,0x613418,0,-.021,.038,.061,.042,.013);
 piece(bag,orb,edging,0,-.045,.051,.007,.007,.004);
 joinTrim(waist);
 for(let j of [-1,1]){
  let leg=group(root,j*.091,.877),knee=group(leg,0,-.414,0);
  piece(leg,orb,0x5b4534,0,-.216,0,.092,.267,.102);
  piece(knee,orb,0x5b4534,0,-.17,0,.065,.222,.065);
  panel(knee,leather,[[-.407,.062],[-.369,.063],[-.35,.057],[-.341,.062],[-.297,.055],[-.22,.067],[-.184,.073],[-.174,.079],[-.14,.078],[-.138,.072]],1.08,.003,i);
  const foot=group(knee,0,-.398,0);
  piece(foot,orb,leather,0,0,.049,.072,.062,.14);
  piece(foot,orb,0x302018,0,-.043,.05,.074,.021,.143);
  legs.push({leg,knee,foot});
  let arm=group(body,j*.197,.453,0),elbow=group(arm,0,-.299,0);
  arm.rotation.z=j*.14;
  panel(arm,cape||bib?sleeve:tunic,[[-.328,.053],[-.305,.065],[-.28,.071],[-.258,.063],[-.245,.071],[-.165,.078],[-.06,.071],[.005,.069],[.04,.055],[.064,.014]],1.09,.008,i+j);
  panel(elbow,sleeve,[[-.231,.043],[-.21,.05],[-.189,.06],[-.166,.055],[-.102,.064],[-.02,.067],[.024,.06],[.047,.042]],1.06,.007,i-j);
  garment(elbow,tunic,[[-.247,.044],[-.233,.045],[-.211,.052],[-.197,.057]],1.06,.001);
  garment(elbow,stitched(i),[[-.238,.047],[-.224,.051]],1.06,.0008);
  const wrist=piece(elbow,handShape,handMat,0,-.231,0,j*.93,.94,.98);
  arms.push({arm,elbow,wrist})
 }
 const tool=i===0||i===3?new T.Group():arbeitsgeraet(i);
 const path=[person[3],person[7],person[5]],lens=path.slice(1).map(([x,z],k)=>dist(x-path[k][0],z-path[k][1]));
 villagers.push({waist,root,face,eyes,brows,head,body,arms,legs,tool,person,path,lens,phase:0,i,name,trade,angle:person[4]*pi/180})
}

// Estimate phrase boundaries from the recording length. No word timestamps are available.
const saetze=D.lines.map(([,text],id)=>{
 const parts=text.match(/[^.!?…]+[.!?…]*/g)||[text];
 let at=0,total=text.length+4*parts.length;
 return parts.map((part,n)=>{
  const start=at;
  at+=(part.length+4)*D.durations[id]/total;
  return {start,end:at,question:part.includes('?'),strong:part.includes('!'),
   open:/\?|hände|drei ellen|zeig|nimm|gib her/i.test(part),side:(id+n)%2}
 })
});
// Anschläge an Lenes Webstuhl und wie viele davon der lose Keil nachklappern ließ.
let anschlaege=0,nachschlaege=0;
const weisArm=new T.Quaternion(),weisWinkel=new T.Euler();
function duty(o,t,dt){
 const {person,path,lens,i,root,body,arms,legs,head,tool}=o;
 const engaged=gegenueber()===i;
 const clock=Math.max(0,t+D.offsets[i>>1]-wartezeit[i>>1]),phase=clock%92,meeting=phase>=32&&phase<59;
 const talking=activeLine>=0&&D.lines[activeLine][0]===i,engage=talking||meeting;
 let {x,z,a,pace,travel,walking}=weg(o,phase,Math.floor(clock/92));
 const smooth=q=>q*q*(3-2*q);
 [x,z]=beiseite(o,x,z,dt);
 if(engaged){pace=0;walking=false;a=Math.atan2(player.x-x,player.z-z)}
 const partner=villagers[i^1],paired=meeting&&(!direct||gegenueber()<0||(gegenueber()>>1)!==(i>>1));
 head.userData.partner=paired?partner.head:null;
 let reach=0;
 if(paired){
  const round=Math.floor(clock/92);
  const target=partner.touren[round%partner.touren.length].p.at(-1);
  const dx=target[0]-x,dz=target[1]-z;
  a=Math.atan2(dx,dz);
  reach=clamp(.5*(dist(dx,dz)-[.97,.855,1.03][i>>1]),0,.42)
 }
 const listening=paired&&D.lines[activeLine]?.[0]===(i^1);
 const handover=smooth(clamp(Math.min((phase-40)/1.12,(42.94-phase)/1.04),0,1))*Number(paired);
 const giver=i%2===0;
 o.gift.visible=paired&&phase>35&&phase<53&&(giver?phase<41.55:phase>=41.55);
 const rest=clamp((sin(.552*t+i*3.1)+.7*sin(.283*t+i)-.57)*2,0,1);
 if(!walking&&!engage)a+=rest*.57*(i%2?1:-1);
 const turn=Math.atan2(sin(a-o.angle),cos(a-o.angle));
 o.angle+=clamp(turn*(1-Math.exp(-dt*12)),-dt*6.4,dt*6.4);root.rotation.y=o.angle;
 const pivot=Math.min(1,Math.abs(turn)*2)*(1-pace);
 const scale=root.scale.x,stride=travel/(1.08*scale),step=cos(stride*2*pi)*pace;
 const ease=1-Math.exp(-dt*8),breath=sin(t*(1.71+.082*i)+i+.22*sin(.62*t));
 const follow=(key,target,rate=8)=>o[key]=T.MathUtils.lerp(o[key]??0,target,1-Math.exp(-rate*dt));
 const pulse=(time,peak,rise,release)=>smooth(clamp(1-Math.abs(time-peak)/(time<peak?rise:release),0,1));
 let stroke=0,spread=0,side=0,ask=0,accent=0,answer=0;
 if(talking||listening){
  const elapsed=D.durations[activeLine]+.24+t-until;
  for(const part of saetze[activeLine]){
   const span=part.end-part.start,peak=part.start+Math.min(.86,span*.53);
   if(listening){
    answer=Math.max(answer,pulse(elapsed,part.end+.07,.19,.28)*(part.question?.65:1));
    continue
   }
   const shape=pulse(elapsed,peak,Math.min(.66,span*.55),Math.min(1.37,span*.86));
   const echo=span>2.16?.65*pulse(elapsed,part.end-.38,.69,.65):0;
   const weight=Math.max(shape,echo)*(part.strong?1:part.open?.94:.8);
   if(weight>stroke){stroke=weight;spread=Number(part.open);side=part.side}
   if(part.question)ask=Math.max(ask,pulse(elapsed,part.end-.24,.54,.49));
   accent=Math.max(accent,pulse(elapsed,peak+.08,.22,.33),echo)
  }
 }
 const stress=follow('stress',talking?jaw:0,11);
 const nod=follow('nod',.103*answer+.078*accent-.089*ask,13);
 const tilt=follow('tilt',ask+.47*Number(listening),6);
 const offer=follow('offer',handover,12);
 // Close the distance with a short step along the original meeting axis.
 const advance=follow('advance',paired?smooth(clamp(Math.min((phase-39.72)/.96,(43.21-phase)/.97),0,1)):0,14);
 o.reach=reach;
 x+=reach*advance*sin(a);
 z+=reach*advance*cos(a);
 const pause=follow('pause',!walking&&!engage?rest:0,5);
 const cycle=t*2*pi/1.34+i,hammer=i===1||i===4;
 const impact=Math.floor(cycle/tau);
 if(hammer&&playing&&impact!==o.blow&&rest<.21&&!walking&&!engage&&o.distance<16)effect(i===1?'K_Fass'+impact%4:'Holz',$('ambient').value*.004*clamp(1-o.distance/17,0,1),false,anglePan(x,z));
 o.blow=impact;
 const beat=hammer?1-2*Math.pow(.5+.5*cos(cycle),4):sin(t*[2,0,1.72,2.4,0,3.54][i]+i);
 const work=!walking&&!engage&&!(t<o.innehalten);
 if(i===5){
  const webphase=t*3.54+5,{streichen,anschlag}=webtakt(o.webphase,webphase);
  o.webphase=webphase;
  o.nachgriff=(o.nachgriff||0)*Math.exp(-dt*9);
  if(playing&&work&&rest<.21&&!direct&&o.distance<12){
   if(streichen)webklang('faden');
   if(anschlag){
    anschlaege++;webklang('klack');
    // Der lose Keil schlägt nach, und die Hand mit der Garnspule fasst nach.
    if(!folgeErreicht(stage,'webstuhl-fest')){nachschlaege++;webklang('tack',.115);o.nachgriff=1}
   }
  }
 }
 o.work=(o.work||0)+ease*(Number(work)*(1-rest)-(o.work||0));
 o.gesture=(o.gesture||0)+ease*(Number(talking)- (o.gesture||0));
 const w=o.work,g=o.gesture,hip=.868-.043*step*step;
 const sway=sin(stride*tau)*pace,settle=Math.tanh(1.76*sin(.56*t+i*1.7+.44*sin(.79*t)))*(1-pace);
 o.settle=settle;
 const belt=o.waist;
 belt.position.set(-.022*sway+.013*settle,hip+.023,0);
 belt.rotation.set(body.rotation.x*.19,.084*step+.032*settle,.029*sway-.019*settle);
 for(const layer of belt.children)if(layer.morphTargetInfluences){
  const swing=cos(stride*tau-.23)*pace;
  layer.morphTargetInfluences[0]=Math.max(0,swing);
  layer.morphTargetInfluences[1]=Math.max(0,-swing)
 }
 root.position.set(x,H(x,z)-.003,z);
 body.position.y=hip+.023+.003*breath;
 body.position.x=belt.position.x;
 const twist=follow('twist',(side?-1:1)*stroke*.102);
 body.rotation.set(.035*pace+w*(.158-.078*beat)+offer*.35+.037*g+.27*nod,-.119*step+.026*breath+w*.083*beat+twist*(1-offer)+.13*offer,.024*settle-.021*sway);
 const glance=Math.atan2(player.x-x,player.z-z)-o.angle;
 const attention=paired?0:engaged?1:clamp(1.24-dist(x-player.x,z-player.z)*.22,0,1)*(1-pace)*smooth(clamp(cos(glance)+.24,0,1));
 const gaze=clamp(Math.atan2(sin(glance),cos(glance)),-.76,.76);
 const pitch=paired?Math.atan2(1.62*(scale-partner.root.scale.x),1.65):attention*Math.atan2(1.62*scale-1.65,Math.max(1,dist(x-player.x,z-player.z)));
 const look=attention*gaze+(1-attention)*clamp(turn*.52,-.53,.53);
 const glanceAway=.14*Math.sign(i-2.5)*pulse((t+i*2.31)%5.71,2,.41,.76)*(1-attention);
 head.rotation.set(follow('pitch',pitch+nod-.56*body.rotation.x+.24*w+.21*offer+.014*breath,14),
  follow('look',look+glanceAway-.81*body.rotation.y+.025*sin(t*1.21+i),12),
  follow('roll',.019*settle+(giver?1:-1)*.091*tilt+.016*breath));
 const shut=Math.pow(Math.max(0,cos(t*(1.36+i*.077)+i*1.67+.55*sin(.93*t+i)+.47*sin(.41*t))),407);
 for(const e of o.eyes)e.scale.y=[1,.98,1.017,.972,1.025,1.031][i]*(1-.973*shut);
 for(const b of o.brows)b.position.y=-.008+.0024*stress+.0036*tilt+.0004*breath;
 const m=o.face.morphTargetInfluences;
 m[2]=shut+(1-shut)*(.083+.052*sin(t*2.82+i)+.102*stress);m[1]+=ease*((engage?.24+.19*g+.071*breath-.11*tilt:.064)-m[1]);m[0]+=(1-Math.exp(-dt*29))*((talking?jaw:0)-m[0]);
 m[3]+=(1-Math.exp(-dt*17))*((talking?roundSound:0)-m[3]);
 const teeth=o.face.userData.teeth;
 teeth.visible=m[0]>.24;
 teeth.scale.y=clamp((m[0]-.21)*1.69,.01,1);
 teeth.scale.x=1-.19*m[3];
 
 for(const eye of o.eyes)eye.position.x=.00078*sin(1.33*t+i)+.00031*sin(3.1*t);
 tool.visible=w>.45;
 // Nur bei der ersten Bitte, und nur solange ihre Einstellung läuft.
 const weist=i===0&&engaged&&activeLine===0&&film?.v===o&&film.end===null&&!still.matches?wegweisung(t-film.began,landmarks[0][1]-x,landmarks[0][2]-z,o.angle):null;
 tool.rotation.x=hammer?.16*beat:i===2?.29+.22*beat:.07*beat;
 for(let k=0;k<2;k++){
  const s=k?1:-1,{arm,elbow}=arms[k],{leg,knee,foot}=legs[k];
  // Constant world contact during stance, smooth recovery during swing.
  const p=(stride+k*.5)%1,h=Math.max(0,2*p-1);
  const reach=pace*(.27-1.08*p+1.08*smooth(h));
  const lift=.105*pace*sin(pi*h)**2+.046*pivot*Math.max(0,s*sin(t*16));
  const down=hip-.064-lift;
  const bend=Math.acos(clamp((down*down+reach*reach-.414**2-.398**2)/(2*.414*.398),-1,1));
  leg.position.y=hip;
  leg.position.x=s*.091+belt.position.x;
  leg.rotation.z= -belt.position.x/.812;
  leg.rotation.x=-Math.atan2(reach,down)-Math.atan2(.398*sin(bend),.414+.398*cos(bend));
  knee.rotation.x=bend;
  foot.rotation.x=-bend-leg.rotation.x+.24*sin(2*pi*h)*pace;
  foot.rotation.y=s*.072;
  // The right hand keeps its grip through a handover. Let the free hand speak.
  const carry=giver?clamp((phase-34)*2,0,1)*clamp((42-phase)*2,0,1):clamp((phase-41)*2,0,1)*clamp((54-phase)*1.6,0,1);
  const grip=k?0:follow('grip',paired?Math.max(handover,smooth(carry)):0,13);
  const lead=k===side||k&&o.grip>.2;
  const wave=follow('handBeat'+k,stroke*(lead?1:.16+.49*spread)*(.91+.21*stress),lead?11:6)*(1-grip);
  const palm=follow('palm'+k,wave*(.33+.67*spread),8);
  const wrist=arms[k].wrist;
  wrist.rotation.set(-.09+.18*palm+.066*pace*sin(stride*tau-.71)*s,s*(.13+palm*.72),s*(.12-.29*wave));
  let shoulder=-.38,flex=-.89;
  if(hammer){shoulder=k?-.48:-.58-.44*beat;flex=k?-.64:-.76-.52*beat}
  else if(i===2){shoulder-=.24*beat;flex+=.12*beat}
  else if(i===5){shoulder+=s*.21*beat;flex-=s*.29*beat;if(!k)flex-=.16*o.nachgriff*w}
  else {shoulder+=.13*beat;flex+=k?.23*sin(t*3+i):-.12*beat}
  arm.rotation.x=.027-.27*s*cos(stride*tau-.185)*pace-.53*wave-.22*palm+w*(shoulder+.07)+.026*sin(2*t+i+k);
  arm.rotation.z=s*(.12+.114*wave+.093*palm-.052*w+.018*sin(t*1.82+k));
  arm.rotation.y=-s*w*(hammer?.13:.29)-s*(.36*wave-.19*palm);
  elbow.rotation.x=-.206-.068*pace+.109*s*step-1.28*wave+.22*palm+w*(flex+.21)-.037*sin(t*2.7+k);
  elbow.rotation.z=-s*(wave*.073+w*(hammer?.08:.21));
  if(!k){
   arm.rotation.x=T.MathUtils.lerp(arm.rotation.x,-.43-offer*(i===5?1.115:.89),grip);
   elbow.rotation.x=T.MathUtils.lerp(elbow.rotation.x,-1.03+offer*.72,grip);
   arm.rotation.y=T.MathUtils.lerp(arm.rotation.y,i===4?.76:.59,grip);
   arm.rotation.z+=grip*.11;
   arm.rotation.z-=pause*.053
  }else{
   arm.rotation.z+=pause*.173;arm.rotation.x-=.29*pause;elbow.rotation.x-=pause*1.08;elbow.rotation.z-=.41*pause;
   // Die freie Hand ersetzt die Grundhaltung nach Stärke, sie kommt nicht obendrauf.
   if(weist?.staerke){
    const m=weist.staerke,misch=(teil,x,y,z)=>teil.rotation.set(T.MathUtils.lerp(teil.rotation.x,x,m),T.MathUtils.lerp(teil.rotation.y,y,m),T.MathUtils.lerp(teil.rotation.z,z,m));
    arm.quaternion.slerp(weisArm.setFromEuler(weisWinkel.set(-1.7,weist.richtung-body.rotation.y,0,'YXZ')),m);
    misch(elbow,-.35,0,0);misch(wrist,-.1,.72,-.12)
   }
  }
 }
 belebt(o,t,dt,dist(player.x-x,player.z-z),pace,travel/(1.32*scale));
 // Actors are updated in pairs. Interpolate the parcel only after both wrists have moved.
 if(!giver){
  const from=partner.gift,to=o.gift;
  from.position.set(0,0,.025);to.position.set(0,0,.025);
  if(paired&&Math.abs(phase-41.55)<.36){
   const mix=smooth(clamp((phase-41.19)/.72,0,1));
   const point=from.getWorldPosition(new T.Vector3()).lerp(to.getWorldPosition(new T.Vector3()),mix);
   const close=from.getWorldPosition(new T.Vector3()).distanceTo(to.getWorldPosition(new T.Vector3()))<.36;
   const parcel=from.visible?from:to;
   if(close)parcel.position.copy(parcel.parent.worldToLocal(point))
  }
 }
 o.phase=phase;o.round=Math.floor(clock/92);o.walking=walking;o.meeting=meeting;o.distance=dist(player.x-x,player.z-z)
}
export {anschlaege,cloth,duty,garment,group,handShape,hide,joinTrim,leatherMat,linen,nachschlaege,piece,resident,stitched,villagers,wool,woolN};
