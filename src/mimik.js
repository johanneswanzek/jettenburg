'use strict';
// Köpfe, Haare, Bärte, Gesichtsformen, für Agnes eine eigene Haube. Wichtige Namen: besetzeKopf.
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
   if(z>.059)shadow*=1-.092*Math.exp(-((u-.034)**2*2550+y*y*5800));

   const flush=clamp((z-.045)*36,0,1)*Math.exp(-((u-.043)**2*2080+(y+.032)**2*2040));
   const socket=clamp((z-.055)*55,0,1)*Math.exp(-((u-.032)**2*4050+(y-.005)**2*15200));
   color.push(shadow*(1+.084*flush-.104*socket),shadow*(1-.098*flush-.137*socket),shadow*(1-.06*flush-.12*socket))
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
 const grey=id===2;
 for(let j=0;j<idx.length;j+=3){
  const A=idx[j],B=idx[j+1],D=idx[j+2];
  a.fromBufferAttribute(poses[0],A);if(a.y>-.025||a.z<.008)continue;
  b.fromBufferAttribute(poses[0],B);c.fromBufferAttribute(poses[0],D);
  n.crossVectors(b.sub(a),c.sub(a));
  const count=Math.floor(n.length()*(grey?241000:187000)+rand());
  n.normalize();if(n.z<-.09||n.y>.53)continue;
  for(let m=0;m<count;m++){
   const r=Math.sqrt(rand()),s=rand()*r;
   function sample(attr){
    p.fromBufferAttribute(attr,A).multiplyScalar(1-r);
    p.addScaledVector(b.fromBufferAttribute(attr,B),r-s).addScaledVector(c.fromBufferAttribute(attr,D),s)
   }
   sample(poses[0]);
   const u=Math.abs(p.x),y=-p.y,sign=Math.sign(p.x);
   const moustache=y>.048+u*.32+rand()*.004&&y<.058+u*.31&&u<.025+rand()*.006&&u>rand()*.003;
   if(p.z<.015||y>.121||u>.073)continue;
   if(!moustache){
    const edge=.084-.74*u+.005*sin(149*u)+.002*sin(215*p.x);
    if(y<edge+.022*rand()||y<.071+.016*rand()&&u<.021+.011*rand())continue
   }
   const len=(grey?.011:.0073)*(.52+.75*rand())*(moustache?.72:1);
   const w=.00035*(.65+.65*rand());
   const dx=len*((moustache?.88:-.145)*sign+(rand()-.5)*.51);
   const lift=len*(.26+rand()*.34);
   const shade=(.046+rand()**2*.086)*(grey&&rand()<.46?2.36:1);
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
 const tuft=piece(face,hair,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91,transparent:true,opacity:.46,depthWrite:false}),0,0,0);
 tuft.castShadow=false;tuft.material.forceSinglePass=true;tuft.morphTargetInfluences=face.morphTargetInfluences
}
// Sweep two parts away from the crown. Vertex colours follow the comb lines.
function scheitel(){
 const g=new T.BufferGeometry(),verts=[],colors=[],faces=[],uv=[];
 for(let side of [-1,1]){
  const off=verts.length/3,rows=34,cols=80;
  for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
   const u=j/rows,v=k/cols,a=u*1.74;
   const b=.265+2.99*v+.52*u*u+.035*sin(8*v+u*4)+.034*sin(v*23+side)*sin(pi*u);
   const wave=sin(v*97+2*u+1.6*sin(24*v))+.43*sin(v*212+u*6);
   const vol=1+(.007*wave+.009*sin(51*v+side+u*4))*sin(2.9*u)-.039*Math.exp(-29*u);
   const x=.099*side*sin(a)*vol-(.007+.002*sin(b*4))*cos(a);
   const y=.013+.131*cos(a)*sin(b)*vol-.024*u**3;
   const z=-.016+.114*cos(a)*cos(b)*vol;
   verts.push(x,y,z);uv.push(u,v);
   const h=(.72+.099*wave+.069*sin(k*11.41))*(.74+.26*sin(a*2))*(1-.32*Math.exp(-42*u));
   colors.push(h,h*.91,h*.84);
   if(j&&k){
    const l=off+j*(cols+1)+k;
    if(side>0)faces.push(l-cols-2,l-1,l,l-cols-2,l,l-cols-1);
    else faces.push(l-cols-2,l,l-1,l-cols-2,l-cols-1,l)
   }
  }
 }
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(faces);g.computeVertexNormals();
 return g
}
// Combed lengths tucked under the ribbon. UV.x follows the bend of each
// lock, so the crown's fibre map can continue down the cheek and back.
function langhaar(){
 const g=new T.BufferGeometry(),verts=[],colors=[],faces=[],uv=[];
 const rows=27,cols=144;
 for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
  const t=j/rows,v=k/cols,e=Math.min(k,cols-k);
  const drape=smoothHat(t+.19),temple=Math.exp(-e*.105);
  const wave=sin(14*t+v*13)+.52*sin(22*t-v*18);
  const comb=sin(v*221+2*sin(39*v)+t*2)+.55*sin(v*372+t);
  const edge=.58+.24*smoothHat(t*2+.18)+.14*t+.038*wave;
  const a=edge+v*(tau-2*edge)+.036*wave*drape;
  const r=.089+.007*drape+.00155*comb+.003*sin(98*v+3*t)+.003*wave*drape
      -.009*Math.exp(-e*.72)-.026*t**3;
  const y=.068-t*(.227+.011*sin(v*69)+.008*comb-.017*temple);
  verts.push(r*sin(a),y,-.014+1.18*r*cos(a)-.011*t);
  uv.push(t,v*1.7);
  const h=(.81+.104*comb+.098*sin(87*v+2*t)+.082*sin(k*6.92))
    *(.78+.22*sin(t*pi))*(1-.26*t*t);
  colors.push(h,h*.91,h*.84);
  if(j&&k){
   const l=j*(cols+1)+k;
   faces.push(l-cols-2,l,l-1,l-cols-2,l-cols-1,l)
  }
 }
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(faces);g.computeVertexNormals();
 return g
}
function loseLocken(source){
 const g=source.clone(),a=g.attributes.position;
 for(let j=0;j<a.count;j++){
  const x=a.getX(j),y=a.getY(j),z=a.getZ(j);
  const v=clamp((z-.026)*22,0,1)*clamp((.078-Math.abs(x))*46,0,1);
  const side=Math.sign(x)*(.076-Math.abs(x));
  const tuck=1-.155*clamp((y+.025)*21,0,1);
  a.setXYZ(j,(x+v*side*.92)*tuck,(y+.062*clamp((y+.14)/.16,0,1))*tuck,(z-v*.043-.008)*tuck)
 }
 g.computeVertexNormals();return g
}
function schlaefen(hair,i){
 const pos=[],norm=[],col=[],idx=[];
 let seed=3819+i*247;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const shade=C([0x855937,0x563421,0x9d8a74,0x583720,0x754428,0x42281b][i]);
 const wave=[4.2,2.1,3.8,1.3,1.4,5.1][i],end=[-30,-17,-38,-14,-8,-43][i];
 for(let side of [-1,1])for(let family=0;family<7;family++){
  const phase=rand()*tau,offset=family*3.35+(i===5?5:1),ym=47+rand()*9;
  const length=ym-end+rand()*12-8;
  for(let strand=0;strand<7;strand++){
   const shift=offset+rand()*5-2,span=length*(.7+rand()*.36),bend=rand()*2.5;
   const tone=.9+1.15*rand(),width=.32+.63*rand();
   for(let j=0;j<=10;j++){
    const t=j/10,y=ym-span*t;
    const d=shift+wave*sin(.086*y+phase)+(bend+6)*t*t;
    const ridge=1.2+1.6*sin(pi*t);
    const x=61-.276*Math.max(0,y)-.114*Math.min(0,y)+.42*d+ridge;
    const z=62+.275*y-d+ridge;
    const size=width*(1-t*t),k=pos.length/3;
    for(let edge of [-1,1]){
     pos.push(side*(x+.47*size*edge)*.001,y*.001,(z-size*edge)*.001);
     norm.push(side*.873,.1,.477);
     const value=tone*(.78+.22*sin(t*pi));
     col.push(shade.r*value,shade.g*value,shade.b*value)
    }
    if(j){
     if(side<0)idx.push(k-2,k-1,k,k,k-1,k+1);
     else idx.push(k-2,k,k-1,k,k+1,k-1)
    }
   }
  }
 }
 const g=new T.BufferGeometry();
 for(let [key,arr] of [['position',pos],['normal',norm],['color',col]])g.setAttribute(key,new T.Float32BufferAttribute(arr,3));
 g.setIndex(idx);
 const mat=new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.23,depthWrite:false,roughness:.82});
 mat.forceSinglePass=true;
 const tuft=piece(hair,g,mat,0,0,0);
 tuft.castShadow=false;tuft.renderOrder=1
}
// Agnes trägt ein eigenes Kopftuch: vorn einmal umgeschlagen, an der Schläfe in eine Falte gelegt, das Volumen zur linken Seite.
// Maße in Millimetern im Raum des Kopfes, `width` steckt schon darin. Winkel a läuft von der Stirn (0) Richtung +x.
function baeckerhaube(head){
 const per=small?2:3,rows=2+9*per,step=T.MathUtils.smoothstep;
 // Monotone Kubik durch Stützwerte im Abstand 1. `flat` legt den Stoff am Scheitel waagrecht auf.
 function curve(v,flat){
  const d=v.slice(1).map((y,k)=>y-v[k]),n=d.length;
  const m=v.map((y,k)=>!k?d[0]:k===n?(flat?0:d[n-1]):d[k-1]*d[k]>0?2*d[k-1]*d[k]/(d[k-1]+d[k]):0);
  return p=>{
   const k=Math.min(n-1,Math.floor(p)),u=p-k;
   return v[k]+u*(m[k]+u*(3*d[k]-2*m[k]-m[k+1]+u*(m[k]+m[k+1]-2*d[k])))
  }
 }
 const frontY=curve([56,62,74,84,91,99,118,145,162,170],true),frontR=curve([126,133,133,127,124,126,114,87,52,0]);
 const sideY=curve([-41,-30,-12,14,24,34,78,119,152,170],true),sideR=curve([119,122,124,123,124,127,121,102,67,0]);
 const napeR=curve([119,120,121,123,123,123,115,89,47,0]),shift=curve([0,0,0,0,0,0,5,15,10,0]);
 // Spalten je Viertel von hinten links bis hinten rechts, auf der Faltenseite dichter. [Winkel ohne Falte, mit Falte, Abstand, Helligkeit]
 // Die Quetschfalte bekommt acht eigene: vor, unter sich zurück und wieder vor. Je Zeile Weg, Abstand und Helligkeit.
 const cols=[],pleat=-pi/4,lap=[[4,3.8,1],[9,4,1],[10.5,3.2,.9],[9.5,2.2,.35],[4,1.8,.3],[-1.5,1.3,.3],[-2.4,.5,.3],[0,0,.3]];
 (small?[9,14,9,8]:[18,34,20,16]).forEach((n,q)=>{
  for(let k=0;k<n;k++){
   const a=(q-2+k/n)*pi/2,b=a-pleat;
   cols.push([a,a,b>0?0:3.6*Math.exp(b*8),b>0?1-.8*Math.exp(-((b/.17)**2)):1]);
   if(b===0)lap.forEach(([way,lift,tone],m)=>cols.push([a+(m+1)/9*pi/2/n,a+way*.008,lift,tone]))
  }
 });
 cols.push([pi,pi,0,1]);
 const pos=[],shades=[],uv=[],hem=[],around=[],idx=[],line=cols.length;
 for(let j=0;j<=rows;j++){
  const p=Math.max(0,j-2)/per,hold=1-step(p,4,7),apart=1-step(p,5.5,7),loose=1-step(p,3,6);
  for(const [flat,laid,lift,tone] of cols){
   const a=flat+(laid-flat)*hold,c=cos(a),front=smoothHat(c);
   // Fünf flache Mulden vom Umschlag zum Scheitel.
   let dent=0;
   const t=clamp((p-4)/4,0,1);
   [4,6.6,8,5.3,2.6].forEach((deep,k)=>{
    const from=-1.25+.1*k,way=(a-from-(-1.5+.675*k-from)*t)*sideR(p);
    dent+=deep*sin(pi*t)*Math.exp(-((way/9.6)**2))
   });
   // Von Hand gelegt: Der Rand liegt nicht überall gleich hoch und vorn nicht überall gleich dicht an. Seitlich und hinten
   // bleibt er außen am Nackentuch.
   const r=lift*apart-dent+front*loose*2.4*sin(4*a-.6)-(j<2?laid===flat?1+2*front:1:0);
   const y=sideY(p)+(frontY(p)-sideY(p))*front+loose*(1.5+4*cos(3*a-.5)+2.5*cos(5*a-.4))+3*sin(4*a+.5)*Math.exp(-(((p-4)/1.3)**2))-.7*lift*apart+(j?0:8);
   pos.push(((sideR(p)+r)*sin(a)+shift(p)*Math.max(0,sin(a)))*.001,y*.001,(((c<0?napeR:frontR)(p)+r)*c-15)*.001);
   const s=(1+(tone-1)*hold)*(1-.06*dent)*(1-.3*Math.exp(-(((p-4)*1.7)**2)))*(j<2?.55:1);
   shades.push(s,s*(.94+.06*s),s*(.86+.14*s))
  }
 }
 // Stoffwege in Metern: `saum` ab der Unterkante nach oben, `laenge` um den Kopf, dort mit ganzer Zahl von Strichen.
 const last=line-1,way=(a,b)=>V().fromArray(pos,a*3).distanceTo(V().fromArray(pos,b*3)),length=[0];
 for(let k=1;k<line;k++)length.push(length[k-1]+way((2+per)*line+k,(2+per)*line+k-1));
 const whole=Math.round(length[last]/.014)*.014;
 for(let j=0;j<=rows;j++)for(let k=0;k<line;k++){
  const at=j*line+k;
  hem.push(j<2?[-.011,-.003][j]:j===2?0:hem[at-line]+way(at,at-line));
  around.push(length[k]/length[last]*whole);
  // Rundum genau drei Wiederholungen, sonst springt das Gewebe an der hinteren Naht.
  uv.push(length[k]/length[last]*3,hem[at]*4);
  if(j&&k)idx.push(at-line-1,at-line,at,at-line-1,at,at-1)
 }
 const geo=new T.BufferGeometry();
 for(const [key,data,size] of [['position',pos,3],['uv',uv,2],['color',shades,3],['saum',hem,1],['laenge',around,1]])geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
 geo.setIndex(idx);geo.computeVertexNormals();
 const normal=geo.attributes.normal;
 for(let j=0;j<=rows;j++){
  const a=j*line,b=a+last,m=V().fromBufferAttribute(normal,a).add(V().fromBufferAttribute(normal,b)).normalize();
  if(j===rows)for(let k=0;k<line;k++)normal.setXYZ(a+k,0,1,0);
  else for(const k of [a,b])normal.setXYZ(k,m.x,m.y,m.z)
 }
 // Leinwandbindung mit ungleich dicken Fäden, dicke Fäden sind heller und glatter.
 let seed=262;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const warp=Array.from({length:256},random),weft=Array.from({length:256},random),rough=new Uint8ClampedArray(512*512*4);
 const paint=(g,fill)=>{const image=g.createImageData(512,512);fill(image.data);g.putImageData(image,0,0)};
 const map=canvas(512,512,g=>paint(g,data=>{
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const u=x>>1,v=y>>1,over=(u+v)%2,at=(y*512+x)*4;
   const thread=clamp(.5+.62*((over?warp[u]:weft[v])-.5)+(over?.09:-.09)+.12*(random()-.5)+.05*sin(x/512*tau*2+2*sin(y/512*tau)),0,1);
   data.set([188+50*thread,177+50*thread,151+50*thread,255],at);
   rough.fill(255*(.94-.2*thread),at,at+4);rough[at+3]=255
  }
 }));
 const roughnessMap=canvas(512,512,g=>paint(g,data=>data.set(rough)));
 map.colorSpace=T.SRGBColorSpace;
 for(const m of [map,roughnessMap]){m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=small?2:6}
 const mat=new T.MeshStandardMaterial({map,roughnessMap,normalMap:linen,normalScale:new T.Vector2(.41,.41),color:new T.Color(1,.95,.84),vertexColors:true,side:T.DoubleSide});
 // Webstreifen 9 bis 16 mm über dem Saum, darüber eine Linie mit 8 mm Strich und 6 mm Lücke. In der Karte käme er am Scheitel wieder.
 mat.customProgramCacheKey=()=>'baeckerhaube';
 mat.onBeforeCompile=s=>{
  s.uniforms.webfarbe={value:C(0x7a3b26)};
  s.vertexShader='attribute float saum,laenge;varying vec2 stoffweg;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n stoffweg=vec2(laenge,saum)*1000.;');
  s.fragmentShader='uniform vec3 webfarbe;varying vec2 stoffweg;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 weich=max(fwidth(stoffweg),.01)*.5;
  vec3 mitte=vec3(abs(stoffweg.y-12.5),abs(stoffweg.y-20.),abs(mod(stoffweg.x,14.)-7.)),halb=vec3(3.5,1.,4.),rand=weich.yyx;
  vec3 web=1.-smoothstep(halb-rand,halb+rand,mitte);
  float strich=web.y*web.z*(1.-smoothstep(1.,1.5,weich.y));
  // Der Fadenwechsel der Karte bleibt sichtbar, 1.7 gleicht ihre mittlere Helligkeit aus.
  diffuseColor.rgb=mix(diffuseColor.rgb,webfarbe*vColor.rgb*sampledDiffuseColor.g*1.7,max(web.x,strich));`)
 };
 piece(head,geo,mat,0,0,0).name='baeckerhaube'
}
function besetzeKopf(head,i,man,width,eyes,brows){
 const {heads,shapes,maps}=portr;
 const albedo=maps['kopf'+i];
 const faceMat=new T.MeshStandardMaterial({map:albedo,roughness:.72,bumpMap:albedo,bumpScale:.000092,vertexColors:true,color:[0xffeadb,0xf5dfcc,0xffebdb,0xffe6d9,0xeccdb6,0xffe7db][i]});
 const height=[1,.98,1.017,.972,1.025,1.031][i];
 faceMat.customProgramCacheKey=()=>man?'faceBeard'+i:'faceSkin';faceMat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 skinPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n skinPoint=position;');
  shader.fragmentShader=`
  varying vec3 skinPoint;
  float skinHash(vec2 q){
    vec3 v=fract(q.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float skinNoise(vec2 q){
    vec2 p=floor(q),f=fract(q);
    f=f*f*(3.-2.*f);
    return mix(mix(skinHash(p),skinHash(p+vec2(1.,0.)),f.x),
               mix(skinHash(p+vec2(0.,1.)),skinHash(p+1.),f.x),f.y);
  }
  `+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  // Rest coordinates keep freckles and whiskers anchored during speech.
  vec3 xy=skinPoint*1000.;
  float u=abs(xy.x),down=-xy.y;
  vec2 skinUV=vec2(xy.x*(1.46-.005*xy.z),down-.16*xy.z);
  float footprint=length(fwidth(skinUV));
  float detail=1.-smoothstep(.65,2.4,footprint);
  float pore=(skinNoise(skinUV*1.14)-.5)*detail;
  float cloud=skinNoise(skinUV*.115)-.5;
  float mottle=skinNoise(skinUV*.43)-.5;
  float cheek=1.-smoothstep(3.,31.,length(vec2(u-39.,down-29.)));
  float nose=1.-smoothstep(4.,20.,length(vec2(xy.x,down-37.)));
  float flush=(.72*cheek+nose)*smoothstep(38.,80.,xy.z);
  float underEye=1.-smoothstep(1.,14.,length(vec2(.73*(u-34.),down-12.)));
  float freckle=smoothstep(.316,.478,mottle+.16*cloud)*flush;
  diffuseColor.rgb*=vec3(1.+.069*flush+.064*cloud,1.-.048*flush,1.-.032*flush-.029*cloud)
     *(1.+.073*pore+.054*mottle+.047*cloud-.115*freckle)
     *(1.-.079*underEye*smoothstep(42.,71.,xy.z));
  float socketLight=1.-smoothstep(3.,16.,length(vec2(.67*(u-32.),down+1.)));
  totalEmissiveRadiance+=vec3(.012,.006,.004)*socketLight*smoothstep(56.,74.,xy.z);
  ${man?`
   float line=84.-.74*u+5.*sin(.149*u)+2.*sin(.215*xy.x)+cloud*6.;
   float chin=smoothstep(line-4.,line+21.,down)*smoothstep(5.,40.,xy.z)
       *max(smoothstep(68.,88.,down),smoothstep(16.,33.,u));
   float lip=down-.31*u;
   float whisker=smoothstep(46.,53.,lip)*(1.-smoothstep(55.,61.,lip))
      *(1.-smoothstep(20.,32.,u))*smoothstep(59.,78.,xy.z)*(.71+.29*smoothstep(0.,4.,u));
   float beard=max(chin,whisker);
   float comb=skinNoise(vec2((u+down*(.18-whisker))*.78,down*.19))-.5;
   vec3 tint=${i===2?'vec3(.095,.071,.052)':'vec3(.043,.024,.016)'};
   tint*=1.+.56*comb+.29*cloud;
   float coverage=${i===4?'.32+.19*mottle+.26*pore':'.86+.13*comb+.09*mottle'};
   diffuseColor.rgb=mix(diffuseColor.rgb,tint,beard*coverage);
  `:''}
  `)
 };
 const face=piece(head,heads[i],faceMat,0,0,0,width,height,1);
 if(man&&i!==4)bart(face,i);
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
 const cornea=new T.MeshStandardMaterial({roughness:.38});
 // Lichtsaum: x und y in mm ab der Augenmitte, z ist das Gewicht. Beide Augen teilen die Werte.
 const reflex={value:new T.Vector3()},himmelFarbe={value:hemi.color};
 cornea.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{gaze,iris,reflex,himmelFarbe});
  s.vertexShader='varying vec2 eyeXY;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n eyeXY=position.xy*1000.;');
  s.fragmentShader='varying vec2 eyeXY;uniform vec2 gaze;uniform vec3 iris,reflex,himmelFarbe;\n'+s.fragmentShader.replace('#include <map_fragment>',`
    vec2 q=eyeXY-vec2(sign(eyeXY.x)*31.9,.45),p=q-gaze;
    float r=length(p),angle=atan(p.y,p.x+.0001);
    float aa=clamp(fwidth(r)*.72,.38,1.66);
    float ring=.54+(.081*sin(23.*angle+1.6*r)+.073*sin(39.*angle-r))*(1.-smoothstep(.35,1.,aa));
    vec3 hue=mix(iris,vec3(.21,.114,.048),.39*(1.-smoothstep(2.7,4.6,r)))*ring*(1.15-.074*p.y);
    hue=mix(vec3(.008,.006,.005),hue,smoothstep(2.77-aa,2.77+aa,r))*(1.-.62*smoothstep(4.94,6.14,r));
    float corner=smoothstep(6.,14.,abs(abs(eyeXY.x)-31.9));
    vec3 white=mix(vec3(.46,.416,.387),vec3(.27,.16,.135),corner);
    diffuseColor.rgb=mix(hue,white,smoothstep(6.23-aa,6.23+aa,r));
    diffuseColor.rgb*=1.-.52*smoothstep(-2.,4.5,eyeXY.y);
    // Himmel in der feuchten Hornhaut: ortsfest zum Auge, oben vom Lid beschnitten, ab 2 Irispixeln abwärts aus.
    float saum=length((q-reflex.xy)/vec2(1.3,.72)),weich=max(fwidth(saum),.25);
    totalEmissiveRadiance+=himmelFarbe*.42*reflex.z*(1.-smoothstep(1.-weich,1.+weich,saum))
      *(1.-smoothstep(3.1,4.6,q.y))*smoothstep(2.,4.,12.46/max(fwidth(eyeXY.x),.001));
  `)
 };
 const eyeballs=piece(head,shapes.auge,cornea,0,0,.001,width,height,1);eyes.push(eyeballs);
 eyeballs.userData.animated=true;eyeballs.castShadow=false;
 const look=V(0,0,0),blick=V(0,0,0),auge=V(0,0,0),drehung=new T.Quaternion();
 const messung=eyeballs.userData.augenlicht={reflex:reflex.value,gaze:gaze.value,abstand:0};
 shapes.auge.boundingBox||shapes.auge.computeBoundingBox();
 const augeZ=.001+shapes.auge.boundingBox.max.z;
 // Aus der aktuellen Pose, ohne Gedächtnis. Der Kopfraum ist ungestaucht, das blinzelnde Auge wird nie invertiert.
 const spiegle=camera=>{
  auge.set(0,.00045*height,augeZ).applyMatrix4(head.matrixWorld);
  const abstand=messung.abstand=blick.setFromMatrixPosition(camera.matrixWorld).distanceTo(auge);
  if(!(abstand<3)){reflex.value.set(0,0,0);return}
  head.getWorldQuaternion(drehung);
  head.worldToLocal(blick);blick.y-=.00045*height;blick.z-=augeZ;blick.normalize();
  const himmel=himmelImAuge(auge.copy(blick).applyQuaternion(drehung).toArray(),sonneVersatz);
  const r=augenReflex(blick.toArray(),himmel&&auge.fromArray(himmel).applyQuaternion(drehung.invert()).toArray(),eyeballs.scale.y/height,abstand);
  reflex.value.set(r.x,r.y,r.gewicht)
 };
 eyeballs.onBeforeRender=(_renderer,_scene,camera)=>{
  spiegle(camera);
  const focus=film?.v?.face===face;
  const partner=head.userData.partner;
  if(partner)partner.getWorldPosition(look);
  else look.set(player.x,1.65+H(player.x,player.z),player.z);
  head.worldToLocal(look);
  const weight=focus||partner?1:clamp(3.9-look.length(),0,1)*clamp(look.z*2,0,1);
  gaze.value.set(weight*clamp(look.x/Math.max(.4,look.z)*11,-3.3,3.3)+.49*Math.tanh(6*sin(2.79*t+i)),
    weight*clamp(look.y/Math.max(.4,look.z)*10,-2.25,2.25)+.28*sin(2*t+i))
 };
 const hairCol=[0xb08468,0x77563e,0xbcae9c,0x887568,0x996c49,0x734835][i];
 const tufts=(key,color)=>new T.MeshStandardMaterial({map:maps[key],side:T.DoubleSide,roughness:.786,alphaTest:key==='braue'?.31:.46,color});
 const eyebrow=tufts('braue',hairCol);eyebrow.transparent=true;eyebrow.opacity=i===2?.75:man?.92:.89;eyebrow.depthWrite=false;eyebrow.alphaTest=.018;
 eyebrow.forceSinglePass=true;
 eyebrow.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 browXY;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n browXY=position.xy*1000.;');
  s.fragmentShader='varying vec2 browXY;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float arch=abs(browXY.x)+.58*(browXY.y-34.)+.6*sin(3.2*browXY.x+1.3*browXY.y);
    float grain=sin(2.6*browXY.y-abs(browXY.x)*.91);
    diffuseColor.a*=smoothstep(8.,19.,arch)*(1.-.64*smoothstep(44.,59.,arch))*(1.+.11*grain);
  `)
 };
 const brow=piece(head,shapes.braue,eyebrow,0,-.008,.004,width,.93,1);brows.push(brow);
 brow.scale.y=man?.875:.854;brow.position.z=.006;brow.castShadow=false;
 const key='kurz';
 const locks=tufts(key,[0xffdaba,0xeab488,0xfdf6ea,0xf6e2c5,0xffcd93,0xe3aa8d][i]);
 // Feather the front hairline along the sweep from brow to ear.
 locks.transparent=true;locks.depthWrite=false;locks.forceSinglePass=true;locks.alphaTest=.035;
 locks.onBeforeCompile=s=>{
  s.uniforms.lockTint={value:C([0xffd0a6,0xc79974,0xfff0dc,0xa18b84,0xffd5a5,0x966d60][i])};
  s.vertexShader='varying vec3 lockP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n lockP=position*1000.;');
  s.fragmentShader='uniform vec3 lockTint;varying vec3 lockP;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float sweep=lockP.z-.34*lockP.y+1.74*sin(lockP.y*.113+lockP.x*.076);
    float lockWave=sin(.61*sweep+1.48*sin(.083*lockP.y));
    float strand=sin(2.73*sweep+.97*lockWave)*(1.-smoothstep(.48,1.45,fwidth(sweep)));
    float edgeDist=abs(lockP.x)-61.+.286*lockP.y+.61*lockWave+.43*strand;
    float fade=smoothstep(-1.,6.,edgeDist+1.32*sin(sweep*.93));
    diffuseColor.a*=mix(1.,.08+.92*fade,smoothstep(28.,53.,lockP.z));
    diffuseColor.rgb+=lockTint*vec3(.176,.138,.109)*(.59+2.28*sqrt(diffuseColor.r));
    diffuseColor.rgb*=1.+.14*lockWave+.097*strand;
  `)
 };
 const hair=piece(head,shapes[key],locks,0,.001,-.003,width*1.04,height,1.04);
 hair.castShadow=false;
 if(i===5){
  const cut=hair.geometry=hair.geometry.clone(),a=cut.attributes.position;
  for(let j=0;j<a.count;j++){
   const h=clamp((a.getY(j)-.017)*24,0,1);
   a.setXYZ(j,a.getX(j)*(.924-h*.10),a.getY(j)*(1-h*.18),a.getZ(j)*(.934-h*.087))
  }
 }
 schlaefen(hair,i);
 // The cap follows the forehead. Pin the hem high over both brows.
 if(i===5){
  const fibre=canvas(512,1024,g=>{
   g.fillStyle='#b59577';g.fillRect(0,0,512,1024);
   let seed=213,random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
   for(let j=0;j<3100;j++){
    const y=random()*1030,grad=53+random()*202,shift=random()*7-3;
    g.strokeStyle='rgba('+grad+','+(grad*.953)+','+(grad*.92)+',.59)';g.lineWidth=.55+random()*1.38;
    g.beginPath();g.moveTo(-2,y);
    g.bezierCurveTo(120,y+shift-8*sin(y*.133),310,y+shift+9*sin(y*.06),514,y+shift);g.stroke()
   }
  });
  fibre.wrapT=T.MirroredRepeatWrapping;fibre.anisotropy=4;
  const parted=new T.MeshStandardMaterial({map:fibre,bumpMap:fibre,bumpScale:.00038,color:C(0x684329).multiplyScalar(1.43),vertexColors:true,roughness:.69,side:T.DoubleSide});
  piece(head,scheitel(),parted,0,0,.001);
  piece(head,langhaar(),parted,0,0,0).castShadow=false;
  const tie=garment(head,stitched(i),[[.056,.095],[.061,.099],[.076,.098],[.078,.092]],1.148,.001);
  tie.position.z=-.013;tie.rotation.x=.13
 }
 if(i===0)baeckerhaube(head);
 else if(!man&&i!==5){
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
