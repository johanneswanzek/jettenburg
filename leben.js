'use strict';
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
// A wool shoulder cape with a gathered collar. The edging follows each pleat.
function umhang(body,i,col){
 const c=garment(body,col,[[.306,.296],[.389,.296],[.437,.281],[.486,.255],[.528,.192],[.561,.138],[.628,.096],[.645,.089]],.772,.0065);
 let p=c.geometry.attributes.position,ring=[];
 for(let k=0;k<p.count;k++){
  const x=p.getX(k),z=p.getZ(k),y=p.getY(k),a=Math.atan2(x,z);
  const base=(1-Math.max(0,cos(a*2)))*.102+.014*sin(5*a)+.027*cos(2*a)-.077*Math.max(0,-cos(a));
  p.setXYZ(k,x,y+base*clamp((.55-y)*4.1,0,1),z);
  if(k%8===0)ring.push(V(x,p.getY(k)+.016,z))
 }
 c.geometry.computeVertexNormals();
 let trim=new T.TubeGeometry(new T.CatmullRomCurve3(ring),60,.0058,5,false);
 piece(body,trim,0xbb975e);
 piece(body,cyl,0xd4a461,0,.504,.176,.028,.015,.028).rotation.x=pi/2;
 piece(body,orb,0x672c20,0,.504,.19,.014,.014,.007)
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
 piece(head,cyl,new T.MeshStandardMaterial({color:man?0xb87e64:0xd59980,roughness:.7}),0,-.116,-.032,.053,.136,.054);
 if(!man){
  const scarf=[0x944c2d,0x356348,0x394977][[0,3,5].indexOf(i)];

  for(let n=0;n<6;n++)piece(body,orb,0xc79962,0,.2+n*.046,.119+n*.005,.008,.008,.009)
 }
 if(man){
  piece(head,orb,i===2?0x876745:tunic,i===1?.014:0,.092,-.012,i===1?.125:.11,.069,.126).rotation.z=i===1?.166:-.06;
  const hatBand=stitched(i);
  garment(head,hatBand,[[.048,.101],[.051,.102],[.066,.105],[.069,.104]],1.144,.0015).position.z=-.004;
  piece(head,cyl,i===2?0x533522:leather,0,.056,-.004,.095,.023,.11);

  if(i===4)piece(head,cyl,0x9f723d,0,.059,-.003,.167,.012,.166)
 }else{
 }
 if(!man){
  const coif=garment(head,sleeve,[[-.169,.078],[-.13,.098],[-.05,.112],[.023,.113],[.078,.09],[.096,.059]],1,.003,1.64);
  coif.rotation.y=pi;coif.position.z=-.014;
  piece(head,orb,sleeve,0,-.076,-.131,.055,.048,.048);
  for(let f of [-1,1])piece(head,orb,sleeve,.029*f,-.128,-.127,.023,.084,.013).rotation.z=f*.33
 }
 for(let brow of brows)brow.userData.animated=true;
 joinTrim(head);
 const edging=[0xd1a762,0xb39562,0x9c8668,0xc0ad74,0xcf9454,0xb7afce][i];
 if(i===0||i===1||i===4)for(let n=0;n<17;n++){
  const a=(n-8)*.127;
  piece(body,orb,edging,.242*sin(a),.481-.014*cos(a),.18*cos(a),.005,.006,.005)
 }
 for(let n=-2;n<=2;n++)piece(body,orb,0xc29a56,.055*n,.133,.131-.009*n*n,.005,.005,.005);
 if(i===2||i===3||i===5)umhang(body,i,[0,0,0x633f2e,0x365746,0,0x35445d][i]);
 if(i===1||i===4){
  const strap=new T.CatmullRomCurve3([V(-.173,.467,-.003),V(-.127,.448,.128),V(-.04,.351,.159),V(.076,.224,.117),V(.143,.132,.076)]);
  for(let j of [-1,0,1])piece(body,new T.TubeGeometry(strap,17,.009,5,false),0x6a462c,.011*j,0,0);
  garment(body,0x75442d,[[-.416,.231],[-.275,.234],[-.088,.218],[.1,.173]],.936,.009,.813);
  piece(body,orb,0xc79962,-.064,.373,.172,.022,.021,.009)
 }
 if(!man){
  for(let j=0;j<7;j++){
   let l=piece(body,cyl,0xd9ba83,0,.213+j*.036,.125+j*.004,.003,.081,.003);
   l.rotation.z=pi/2+(j%2?-.31:.31);
   for(let f of [-1,1])piece(body,orb,0x81633a,f*.039,.209+j*.036,.124+j*.004,.006,.007,.006)
  }
 }
 joinTrim(body);
 garment(body,tunic,[[-.17,.205],[-.016,.158],[.121,.142],[.21,.154],[.39,.19],[.47,.202],[.493,.19],[.532,.129],[.567,.064]],.73,.005);
 if(i===0||i===1||i===4)garment(body,sleeve,[[.442,.255],[.447,.255],[.489,.23],[.518,.198],[.544,.155],[.569,.108],[.582,.089],[.601,.081],[.619,.077],[.624,.078],[.625,.069]],.765,.0036);
 const lightCape=i===0||i===1||i===4;
 if(lightCape){
  garment(body,stitched(i),[[.438,.26],[.445,.267],[.458,.259],[.468,.253]],.791,.002);
  garment(body,stitched(i),[[.589,.087],[.596,.085],[.604,.084]],.827,.002);
 }else{
  garment(body,stitched(i),[[.609,.118],[.618,.113],[.633,.107],[.639,.101]],.785,.003);
 }
 garment(body,leather,[[.103,.16],[.162,.16]],.79,.001);
 piece(body,cube,0x99763c,0,.135,.13,.062,.047,.012);
 piece(body,orb,0x75442d,.164,.046,.069,.063,.084,.053);
 piece(body,cyl,leather,.163,.113,.067,.054,.034,.044);
 piece(body,cube,0x9e7b41,.164,.082,.123,.022,.027,.008);
 if(!man){
  garment(body,tunic,[[-.755,.313],[-.68,.301],[-.34,.265],[-.058,.214],[.105,.157]],.86,.015);
  garment(body,sleeve,[[-.643,.315],[-.338,.28],[-.083,.232],[.091,.172]],.912,.006,.743);
  piece(body,cyl,leather,0,.105,0,.161,.018,.134)
 }else garment(body,tunic,[[-.262,.224],[-.16,.206],[-.04,.181],[.1,.156]],.8,.005);
 for(let j of [-1,1]){
  let leg=group(root,j*.091,.877),knee=group(leg,0,-.414,0);
  piece(leg,orb,0x5b4534,0,-.216,0,.092,.267,.102);
  piece(knee,orb,0x5b4534,0,-.17,0,.065,.222,.065);
  piece(knee,cyl,leather,0,-.25,0,.066,.272,.072);
  const foot=group(knee,0,-.398,0);
  piece(foot,orb,leather,0,0,.049,.072,.062,.14);
  piece(foot,orb,0x302018,0,-.043,.05,.074,.021,.143);
  legs.push({leg,knee,foot});
  let arm=group(body,j*.197,.453,0),elbow=group(arm,0,-.299,0);
  arm.rotation.z=j*.14;
  garment(arm,sleeve,[[-.328,.053],[-.305,.065],[-.28,.071],[-.258,.063],[-.245,.071],[-.165,.078],[-.06,.071],[.005,.069],[.04,.055],[.064,.014]],1.09,.0034);
  garment(elbow,sleeve,[[-.231,.043],[-.21,.05],[-.189,.06],[-.166,.055],[-.102,.064],[-.02,.067],[.024,.06],[.047,.042]],1.06,.0026);
  piece(elbow,cyl,tunic,0,-.225,0,.053,.046,.054);
  piece(elbow,handShape,handMat,0,-.231,0,j*.93,.94,.98);
  arms.push({arm,elbow})
 }
 const tool=group(arms[0].elbow,0,-.307,.06);
 if(i===1||i===4){
  piece(tool,cyl,0x91663f,0,0,.086,.019,.36,.019).rotation.x=pi/2;
  piece(tool,cube,0x604631,0,0,.239,.088,.161,.093)
 }else if(i===0)piece(tool,orb,0xcf873f,.12,0,.06,.153,.083,.086);
 else if(i===2){piece(tool,cyl,0x825c37,0,.02,0,.02,.92,.02).rotation.x=.67;piece(tool,orb,0xa98354,0,-.38,-.24,.088,.14,.071)}
 else piece(tool,orb,i===3?0x6e8d2b:0xc9ae8b,.06,0,.04,.086,.064,.11);
 const path=[person[3],person[7],person[5]],lens=path.slice(1).map(([x,z],k)=>dist(x-path[k][0],z-path[k][1]));
 villagers.push({root,face,eyes,brows,head,body,arms,legs,tool,person,path,lens,phase:0,i,name,trade,angle:person[4]*pi/180})
}

function duty(o,t,dt){
 const {person,path,lens,i,root,body,arms,legs,head,tool}=o;
 const engaged=direct&&activeLine>=0&&D.lines[activeLine][0]===i;
 const clock=Math.max(0,t+D.offsets[i>>1]-wartezeit[i>>1]),phase=clock%92,meeting=phase>=32&&phase<59;
 const talking=activeLine>=0&&D.lines[activeLine][0]===i,engage=talking||meeting;
 let {x,z,a,pace,travel,walking}=weg(o,phase,Math.floor(clock/92));
 const smooth=q=>q*q*(3-2*q);
 [x,z]=beiseite(o,x,z,dt);
 if(engaged){pace=0;walking=false;a=Math.atan2(player.x-x,player.z-z)}
 const handover=meeting&&!direct?clamp(Math.min((phase-38)/1.8,(45-phase)/1.95),0,1):0;
 const giver=i%2===0;
 o.gift.visible=meeting&&!direct&&phase>35&&phase<53&&(giver?phase<41.55:phase>=41.55);
 const rest=clamp((sin(.552*t+i*3.1)+.7*sin(.283*t+i)-.57)*2,0,1);
 if(!walking&&!engage)a+=rest*.57*(i%2?1:-1);
 const turn=Math.atan2(sin(a-o.angle),cos(a-o.angle));
 o.angle+=clamp(turn,-dt*7.6,dt*7.6);root.rotation.y=o.angle;
 const pivot=Math.min(1,Math.abs(turn)*2)*(1-pace);
 const scale=root.scale.x,stride=travel/(1.08*scale),step=cos(stride*2*pi)*pace;
 const ease=1-Math.exp(-dt*8),nod=sin(t*3.13+i*2.7),breath=sin(t*2.17+i);
 const cycle=t*2*pi/1.34+i,hammer=i===1||i===4;
 const impact=Math.floor((cycle-pi)/tau);
 if(hammer&&playing&&impact!==o.blow&&rest<.21&&!walking&&!engage&&o.distance<16)effect('Holz',$('ambient').value*.004*clamp(1-o.distance/17,0,1),false,anglePan(x,z));
 o.blow=impact;
 const beat=hammer?1-2*Math.pow(.5+.5*cos(cycle),4):sin(t*[2,0,1.72,2.4,0,3.54][i]+i);
 const work=!walking&&!engage;
 o.work=(o.work||0)+ease*(Number(work)*(1-rest)-(o.work||0));
 o.gesture=(o.gesture||0)+ease*(Number(talking)- (o.gesture||0));
 const w=o.work,g=o.gesture,hip=.858-.044*step*step;
 root.position.set(x,H(x,z)-.003,z);
 body.position.y=hip+.023+.003*breath;
 body.position.x=.018*sin(stride*2*pi)*pace+.009*breath*(1-pace);
 body.rotation.set(.035*pace+w*(.158-.078*beat)+handover*.174,-.109*step+.055*breath+w*.083*beat,.014*nod+.019*step);
 head.rotation.set(.021*nod-g*jaw*.04-body.rotation.x*.56+w*.24,clamp(turn*.46,-.46,.46)+(.11-.069*g)*sin(t*1.51+i),.019*nod+g*.045*breath);
 const attention=clamp(1.24-dist(x-player.x,z-player.z)*.22,0,1)*(1-g)*(1-pace);
 const glance=Math.atan2(player.x-x,player.z-z)-o.angle;
 if(cos(glance)>-.2)head.rotation.y+=attention*clamp(Math.atan2(sin(glance),cos(glance)),-.69,.69);
 if(meeting&&!talking)head.rotation.x+=.053*sin(t*4.8+i);
 const shut=Math.pow(Math.max(0,cos(t*(1.231+i*.093)+i*1.67)),534);
 for(const e of o.eyes)e.scale.y=[1,.98,1.017,.972,1.025,1.031][i]*(1-.973*shut);
 for(const b of o.brows)b.position.y=-.008+.0028*g*jaw+.00064*nod;
 const m=o.face.morphTargetInfluences;
 m[2]=shut+(1-shut)*(.083+.052*sin(t*2.82+i)+.102*g*jaw);m[1]+=ease*((engage?.27+.27*g+.171*nod:.064)-m[1]);m[0]+=(1-Math.exp(-dt*29))*((talking?jaw:0)-m[0]);
 m[3]+=(1-Math.exp(-dt*17))*((talking?roundSound:0)-m[3]);
 const teeth=o.face.userData.teeth;
 teeth.visible=m[0]>.24;
 teeth.scale.y=clamp((m[0]-.21)*1.69,.01,1);
 teeth.scale.x=1-.19*m[3];
 
 for(const eye of o.eyes)eye.position.x=.00078*sin(1.33*t+i)+.00031*sin(3.1*t);
 tool.visible=w>.45;
 tool.rotation.x=hammer?.24*beat:i===2?1.03+.16*beat:.78+.13*beat;
 for(let k=0;k<2;k++){
  const s=k?1:-1,{arm,elbow}=arms[k],{leg,knee,foot}=legs[k];
  // Constant world contact during stance, smooth recovery during swing.
  const p=(stride+k*.5)%1,h=Math.max(0,2*p-1);
  const reach=pace*(.27-1.08*p+1.08*smooth(h));
  const lift=.105*pace*sin(pi*h)**2+.046*pivot*Math.max(0,s*sin(t*16));
  const down=hip-.064-lift;
  const bend=Math.acos(clamp((down*down+reach*reach-.414**2-.398**2)/(2*.414*.398),-1,1));
  leg.position.y=hip;
  leg.rotation.x=-Math.atan2(reach,down)-Math.atan2(.398*sin(bend),.414+.398*cos(bend));
  knee.rotation.x=bend;
  foot.rotation.x=-bend-leg.rotation.x+.24*sin(2*pi*h)*pace;
  foot.rotation.y=s*.072;
  const wave=(g+.24*Number(meeting&&!talking))*(k===i%2?.91:.39)*(.68+.32*sin(t*3.4+i))*(.81+.19*jaw);
  let shoulder=-.38,flex=-.89;
  if(hammer){shoulder=k?-.48:-.58-.44*beat;flex=k?-.64:-.76-.52*beat}
  else if(i===2){shoulder-=.24*beat;flex+=.12*beat}
  else if(i===5){shoulder+=s*.21*beat;flex-=s*.29*beat}
  else {shoulder+=.13*beat;flex+=k?.23*sin(t*3+i):-.12*beat}
  arm.rotation.x=-.146-.31*s*step-.4*wave+w*(shoulder+.14)+.058*sin(2*t+i+k);
  arm.rotation.z=s*(.12+.25*wave-.071*w+.029*sin(t*1.82+k));
  arm.rotation.y=-s*w*(hammer?.13:.37)-s*wave*.34;
  elbow.rotation.x=-.33-.13*pace-1.07*wave+w*(flex+.33)-.091*sin(t*2.7+k);
  elbow.rotation.z=s*(wave*.21-w*(hammer?.08:.29));
  if(!k&&meeting&&!direct){
   const carry=giver?clamp((phase-34)*2,0,1)*clamp((42-phase)*2,0,1):clamp((phase-41)*2,0,1)*clamp((54-phase)*1.6,0,1);
   const lift=Math.max(handover,carry);
   arm.rotation.x=T.MathUtils.lerp(arm.rotation.x,-.43-handover*.75,lift);
   elbow.rotation.x=T.MathUtils.lerp(elbow.rotation.x,-1.03+handover*.62,lift);
   arm.rotation.y=T.MathUtils.lerp(arm.rotation.y,.409,lift);
   arm.rotation.z+=lift*.113
  }
  if(!walking&&!engage){
   if(k===1){arm.rotation.z+=rest*.24;arm.rotation.x-=.4*rest;elbow.rotation.x-=rest*1.14;elbow.rotation.z-=.56*rest}
   else arm.rotation.z-=rest*.053
  }
 }
 o.phase=phase;o.round=Math.floor(clock/92);o.walking=walking;o.meeting=meeting;o.distance=dist(player.x-x,player.z-z)
}
