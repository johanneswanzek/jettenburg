'use strict';
// Dorfplan, Wasser, Wirtshaus, Waschtag, Handwerk, Schwalben. Wichtige Namen: plot, waterAt, wirtschaft.
import {einzelbau} from './siedlung.js';
import {$,C,H,T,V,animated,bark,beam,block,boards,box,cam,clamp,cos,dist,draw,frame,here,himmelKarte,himmelVersatz,intersects,iron,laubstoff,metal,onRoad,pi,pick,plain,plane,pole,rand,range,roads,round,scene,seed,setzeWelt,sin,small,sonneRichtung,spiegelToenung,stone,tau,tickUniform,wood} from './welt.js';
import {greenery,obj,pflanze,werkstueck} from './details.js';
import {linen,villagers} from './leben.js';
import {ashlar,clay,oak,painting,quarry,walnut,windowGarden} from './ort.js';
import {flugpose,schwarmGroesse,turmNummer} from './schwalbenflug.js';
import {TUCH,leinenhoehe,tuchanlage,tuchform} from './waeschetuch.js';
import {ABSCHLUSS} from './auftragsdaten.js';
import {errands} from './auftrag.js';
import {still} from './regie.js';
import {amZiel,direction,player,sceneTime,stage,target} from './spiel.js';
import {gaeste} from './bewohner.js';
import {angebotOrte,reihenOrte} from './reihenspiel.js';
let ganzeKarte=false;
$('zoomPlan').onclick=()=>{ganzeKarte=!ganzeKarte;plot()};
function plot(){
 const a=$('plan'),g=a.getContext('2d');g.setTransform(1,0,0,1,0,0);g.fillStyle='#ded1a6';g.fillRect(0,0,a.width,a.height);
 const large=ganzeKarte,k=large?.99:3.64;
 const cx=large?0:clamp(player.x,-185,185),cz=large?80:clamp(player.z,-135,282);
 g.translate(370,285);g.scale(k,k);g.translate(-cx,-cz);
 g.lineCap='round';g.lineJoin='round';
 for(let [x,z] of KAT.trees){g.fillStyle='#a1a165';g.beginPath();g.arc(x,z,2.38,0,tau);g.fill()}
 for(let pts of KAT.streams){g.beginPath();for(let [x,z] of pts)g.lineTo(x,z);g.lineWidth=2;g.strokeStyle='#618691';g.stroke()}
 for(let j of [1,0])for(let [n,w,pts] of roads){g.beginPath();for(let [x,z] of pts)g.lineTo(x,z);g.lineWidth=w+j*1.04;g.strokeStyle=j?'#ae925e':n?'#fdf1c8':'#ecd6a5';g.stroke()}
 for(let [id,,adr,p] of KAT.buildings){
  g.beginPath();for(let [x,z] of p)g.lineTo(x,z);g.closePath();g.fillStyle=einzelbau.has(id)?'#9b5736':adr?'#a9845a':'#b89d73';g.fill();
  g.lineWidth=.85/k;g.strokeStyle='#795838';g.stroke()
 }
 g.textAlign='center';g.fillStyle='#43331f';g.font='600 '+(20/k)+'px Alegreya, serif';
 let labels=large?[[-79,-46,'Hirschstraße'],[6,-14,'St. Ulrich'],[16,61,'Friedrichsplatz'],[139,37,'Zum Ochsen'],[60,222,'Mähringer Straße'],[-135,104,'Hollbach'],[52,-122,'Auchtertstraße']]:
 [[-42,-26,'Brunnen'],[-7,-23,'Rathaus'],[-9,-3,'St. Ulrich'],[-24,9,'2'],[-21,27,'4'],[-10,40,'6'],[19,23,'Auf der Burg'],[-33,3,'Dorfstraße'],[-16,-42,'Auchtertstraße'],[54,35,'Brunnenstraße'],[-78,-3,'Hirschstraße'],[-22,58,'Friedrichsplatz'],[145,43,'Zum Ochsen'],[-132,93,'Hollbach'],[109,90,'Dorfstraße'],[4,114,'Mähringer Straße'],[54,222,'Mähringer Straße'],[66,312,'Mähringer Straße'],[181,64,'Reutlinger Straße'],[-78,-83,'Kusterdinger Straße'],[95,-54,'Im Bainken']];
 for(let [x,z,s] of labels){
  if(Math.abs(x-cx)*k+g.measureText(s).width*k/2>361||Math.abs(z-cz)*k>268)continue;
  g.strokeStyle='#ead9ad';g.lineWidth=3.5/k;g.strokeText(s,x,z);g.fillText(s,x,z)
 }
 for(let v of [...villagers,...gaeste]){
  let x=v.root.position.x,z=v.root.position.z;
  if(large&&v!==target())continue;
  g.fillStyle=v===target()&&!amZiel()?'#ae3217':'#665931';g.beginPath();g.arc(x,z,(v===target()&&!amZiel()?10:4)/k,0,tau);g.fill()
 }
 for(const {x,z} of angebotOrte()){g.beginPath();g.arc(x,z,7/k,0,tau);g.fillStyle='#2f6a4a';g.fill();g.strokeStyle='#ffecac';g.lineWidth=2/k;g.stroke()}
 for(const site of [...(errands[stage]||[]),...reihenOrte()]){
  if(site.done)continue;
  const {x,z}=site.root.position;
  g.beginPath();g.arc(x,z,(site===target()?10:5)/k,0,tau);
  g.fillStyle='#ae3217';g.fill();g.strokeStyle='#ffecac';g.lineWidth=2/k;g.stroke()
 }
 g.save();g.translate(player.x,player.z);g.rotate(player.yaw);g.scale(1/k,1/k);
 g.beginPath();g.moveTo(0,-17);g.lineTo(-11,12);g.lineTo(0,7);g.lineTo(11,12);g.closePath();g.strokeStyle='white';g.lineWidth=3;g.stroke();g.fillStyle='#215270';g.fill();g.restore();
 g.setTransform(1,0,0,1,0,0);g.fillStyle='#49371c';g.font='bold 21px Georgia';g.fillText('N',701,35);
 g.beginPath();g.moveTo(701,42);g.lineTo(710,76);g.lineTo(701,68);g.lineTo(693,76);g.fill();
 g.fillRect(20,545,k*(large?100:25),3);g.fillRect(20,539,3,9);g.fillRect(20+k*(large?100:25),539,3,9);g.fillText(large?'100 m':'25 m',67,534);
 $('zoomPlan').textContent=large?'Umgebung zeigen':'Ganzes Dorf';
 for(const button of $('visits').children)button.classList.toggle('goalVisit',button.textContent===target().name);
 $('route').textContent=amZiel()?ABSCHLUSS+'. Erkunde das Dorf.':'Du bist der blaue Pfeil. Dein Ziel ist '+target().name+' · '+Math.round(direction().d)+' m.'
}
function waterAt(x,z){
 let closest=[-41,-21,dist(x+41,z+21)];
 const check=(a,b)=>{let d=dist(x-a,z-b);if(d<closest[2])closest=[a,b,d]};
 check(56.58,31.14);
 if(x<-80&&z>75&&z<130)for(let pts of KAT.streams)for(let i=1;i<pts.length;i++){
  const [a,b]=pts[i-1],u=pts[i][0]-a,v=pts[i][1]-b,t=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v),0,1);
  check(a+u*t,b+v*t)
 }
 return closest
}
function wirtsschild(x,y,z){
 here(x,y,z,pi/2,()=>{
  box(oak,0x684d34,0,.419,0,1.66,.111,.123);
  for(let i of [-1,1])pole(metal,iron,i*.37,.213,0,.025,.51);
  box(boards,0x583119,-.075,-.377,0,1.24,.878,.105);
  const schild=painting(512,364,g=>{
   g.fillStyle='#593822';g.fillRect(0,0,512,364);g.strokeStyle=g.fillStyle='#f9d491';g.lineWidth=5;g.strokeRect(12,12,488,340);
   g.beginPath();g.moveTo(203,112);g.quadraticCurveTo(127,121,118,45);g.quadraticCurveTo(144,91,209,74);g.lineTo(302,74);g.quadraticCurveTo(368,91,394,45);g.quadraticCurveTo(385,121,309,112);g.lineTo(286,216);g.lineTo(226,216);g.fill();
   g.fillStyle='#4b2d16';for(let i of [-1,1]){g.beginPath();g.arc(256+i*34,126,9,0,tau);g.fill();g.beginPath();g.arc(256+i*15,193,6,0,tau);g.fill()}
   g.fillStyle='#f9d491';g.font='bold 59px Georgia';g.textAlign='center';g.fillText('Zum Ochsen',256,301)
  });
  for(let i of [-1,1])draw(plane,schild,0xffffff,-.075,-.377,.054*i,1.21,.85,1,0,i===1?0:pi)
 })
}
// Bachsteine: rundgeschliffene Knollen in drei Formen. Die Beulen folgen aus der Lage, nicht aus rand().
function bachstein(form,fein,sicht){
 const g=new T.IcosahedronGeometry(1,fein),p=g.attributes.position,n=g.attributes.normal,q=V(0,0,0);
 const beule=v=>v.clone().multiplyScalar(1+.13*sin(2.3*v.x+form*1.9)*cos(1.9*v.z+form)+.08*sin(3.7*v.y+2.6*v.x+form*2.7)+.05*cos(5.1*v.z-3.3*v.y+form));
 for(let i=0;i<p.count;i++){
  q.fromBufferAttribute(p,i).normalize();
  const a=(Math.abs(q.y)<.8?V(0,1,0):V(1,0,0)).cross(q).normalize(),b=q.clone().cross(a),m=beule(q);
  const u=beule(q.clone().addScaledVector(a,.02).normalize()).sub(m),v=beule(q.clone().addScaledVector(b,.02).normalize()).sub(m);
  u.cross(v).normalize();p.setXYZ(i,m.x,m.y,m.z);n.setXYZ(i,u.x,u.y,u.z)
 }
 g.userData.range=sicht;return g
}
const bachgestein=new T.MeshStandardMaterial({roughness:.93});
bachgestein.onBeforeCompile=s=>{
 s.vertexShader='varying vec3 steinOrt;varying float ueberWasser,steinOben;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
 steinOrt=(instanceMatrix*vec4(transformed,1.)).xyz;
 ueberWasser=steinOrt.y-instanceMatrix[3].y+(length(instanceMatrix[1].xyz)<.1?.019:-.022);
 steinOben=normalize(mat3(instanceMatrix)*(objectNormal/vec3(dot(instanceMatrix[0],instanceMatrix[0]),dot(instanceMatrix[1],instanceMatrix[1]),dot(instanceMatrix[2],instanceMatrix[2])))).y;`);
 s.fragmentShader=`varying vec3 steinOrt;varying float ueberWasser,steinOben;
 float korn(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z*7.);}
 float koernung(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(korn(i),korn(i+vec3(1,0,0)),f.x),mix(korn(i+vec3(0,1,0)),korn(i+vec3(1,1,0)),f.x),f.y),mix(mix(korn(i+vec3(0,0,1)),korn(i+vec3(1,0,1)),f.x),mix(korn(i+vec3(0,1,1)),korn(i+vec3(1,1,1)),f.x),f.y),f.z);}
 // Höhe der Steinoberfläche in Metern. Der Unterschied zum Nachbarpunkt wird je Bildpunkt gerechnet: dFdx der Höhe selbst
 // gilt für je 2 x 2 Bildpunkte und zeichnet im Streiflicht Klötze. Das feinste Korn entfällt, sobald es kleiner als ein Bildpunkt wird.
 float steinHoehe(vec3 p,float nahkorn){return koernung(p*31.)*.006+koernung(p*120.)*.0022*nahkorn;}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float grob=koernung(steinOrt*9.),mittel=koernung(steinOrt*31.),feinkorn=koernung(steinOrt*120.);
 float nass=1.-smoothstep(.015,.05,ueberWasser+(grob-.5)*.03);
 float moos=smoothstep(.62,.92,steinOben*.62+grob*.45+mittel*.18-.12)*(1.-nass);
 diffuseColor.rgb*=.2+.5*grob+.3*mittel+.25*feinkorn;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.125,.03)*(.55+.9*mittel+.5*feinkorn),moos*.8);
 diffuseColor.rgb*=mix(1.,.2,nass);`)
 .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.45,nass);')
 .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 {float nahkorn=1.-smoothstep(.35,1.1,length(fwidth(steinOrt))*120.),hoch=steinHoehe(steinOrt,nahkorn);
 vec2 stufe=(vec2(steinHoehe(steinOrt+dFdx(steinOrt),nahkorn),steinHoehe(steinOrt+dFdy(steinOrt),nahkorn))-hoch)*(1.+moos);
 vec3 px=dFdx(-vViewPosition),pz=dFdy(-vViewPosition),r1=cross(pz,normal),r2=cross(normal,px);float det=dot(px,r1);
 normal=normalize(abs(det)*normal-sign(det)*(stufe.x*r1+stufe.y*r2));}`)
};
bachgestein.customProgramCacheKey=()=>'bachgestein';
const bachsteine=[0,1,2].map(i=>bachstein(i,small?1:2,120)),kiesel=[0,1,2].map(i=>bachstein(i,small?0:1,45));
function alltag(){
 let nr=0;
 const x=56.58,z=31.14;
 here(x,H(x,z),z,-.53,()=>{
  block(0,0,2.42,1.23);werkstueck('laufbrunnen',0,0,0);
  brunnenwasser(-.195,1.425,.57)
 });
 for(let [x,z,k] of KAT.poi)if(k==='bench'&&x<-41&&z<-22)here(x,H(x,z),z,Math.atan2(-41-x,-21-z),()=>{
  block(0,0,1.68,.46);
  for(let j of [-1,1]){box(oak,0xa48463,.637*j,.126,0,.19,.53,.42);box(boards,0xc0a37c,0,.465,j*.114,1.75,.104,.218)}
 });
 for(let pts of KAT.streams)for(let i=1;i<pts.length;i++){
  const [a,b]=pts[i-1],[u,v]=pts[i];
  let d=dist(a-u,b-v),n=Math.ceil(d/.7);
  // Am Knick gehört das Wasser beiden Abschnitten: ein einziges Stück, um den halben Winkel gedreht und so lang, dass außen keine Lücke bleibt.
  const weiter=pts[i+1],winkel=weiter?Math.atan2(weiter[0]-u,weiter[1]-v)-Math.atan2(u-a,v-b):0,knick=Math.atan2(sin(winkel),cos(winkel))/2;
  for(let j=0;j<=n;j++){
   let x=a+(u-a)*j/n,z=b+(v-b)*j/n;
   here(x,H(x,z),z,Math.atan2(u-a,v-b),()=>{
    const dreh=j===n?knick:0;
    if(j||i===1)box(wasserGlanz,0xffffff,0,.012,0,1.574,.086,.914+1.574*Math.tan(Math.abs(dreh)/2),0,dreh);
    for(let k of [-1,1]){
     draw(bachsteine[nr++%3],bachgestein,pick([0x7b7058,0x978e79,0x7d7a66]),k*range(.762,1.062),.033,0,.338,range(.12,.246),.441,.127,rand(),.075);
     for(let q=0;q<4;q++)draw(kiesel[(nr+q)%3],bachgestein,0x877f69,k*range(.63,1.21),.074,range(-.34,.34),.091,.082,.107,rand(),rand(),.44);
     if(rand()<.4)obj('gras',1.18*k,-.05,0,range(.48,1.02),rand()*6)
    }
   })
  }
 }
}

// A single fabric surface per cloth, pinned along the rope. Positions also drive the shadow pass.
function waschtag(){
 const fabric=new T.MeshStandardMaterial({normalMap:linen,normalScale:new T.Vector2(.29,.29),roughness:.92,side:T.DoubleSide});
 let material=new Map();
 for(let [x,z,a,l] of [[-49.3,-1.68,.22,6.1],[-36.5,26.8,1.34,6.7],[-34.34,-34.54,-.22,5.63],[-28.72,40.31,.2,5.12],[-26.65,60.87,1.62,5.32],[15.4,39.27,-.32,6.37],[52,27.2,-.4,4.35],[135,64.9,.61,5.85]]){
  let test=q=>intersects(x+q*cos(a),z-q*sin(a),.38)||onRoad(x+q*cos(a),z-q*sin(a),.33);
  if(test(-l/2)||test(l/2)||test(0))continue;
  const h=H(x,z),sag=q=>2.58+.51*(q/l)**2-.134;
  const stuetzen=Array.from({length:17},(_,i)=>{const q=(i/16-.5)*l;return [q,sag(q)]});
  here(x,h,z,a,()=>{
   for(let j of [-1,1]){
    let u=l*.5*j;pole(oak,0x886141,u,1.12,0,.053,3.04);
    block(u,0,.15,.15);
    for(let i=0;i<5;i++)pole(plain,0xb09364,u,2.553+i*.009,0,.059,.011)
   }
   for(let i=0;i<16;i++){
    beam([...stuetzen[i],0],[...stuetzen[i+1],0],.014,plain,0xbfa578)
   }
   const n=Math.floor(l/1.05);
   for(let i=0;i<n;i++){
    let u=l*((i+.5)/n-.5),w=l/n*range(.63,.9),height=range(.72,1.48);
    const mitte=leinenhoehe(u,stuetzen);
    const geo=new T.PlaneGeometry(w,height,TUCH.spalten,TUCH.reihen),pos=geo.attributes.position;
    const init=pos.array.slice(),color=pick([0xe9d9b2,0xdbccab,0xb4a283,0x934435,0xf2e5cf,0x456372]);
    if(!material.has(color)){let c=fabric.clone();c.color=C(color);material.set(color,c)}
    const m=new T.Mesh(geo,material.get(color));m.position.copy(V(u,mitte-height*.5,0).applyMatrix4(frame));m.rotation.y=a;
    m.receiveShadow=m.castShadow=true;scene.add(m);
    // Jede Klammer hält den Stoff genau dort, wo eine Spalte seiner Punkte die Leine kreuzt.
    const leine=Array.from({length:TUCH.spalten+1},(_,c)=>leinenhoehe(u+(c/TUCH.spalten-.5)*w,stuetzen)-mitte);
    for(let c of TUCH.klammern)box(oak,0xc79462,u+(c/TUCH.spalten-.5)*w,mitte+leine[c],0,.031,.132,.04,.16);
    const phase=range(0,6),tuch=tuchanlage(init,{breite:w,hoehe:height,phase,boe:x*.14,leine});let old=-10;
    animated.push(t=>{
     const d=m.position.distanceToSquared(cam.position);m.visible=d<(small?4900:9409);
     if(!m.visible||t-old<(d>640?.105:.029))return;
     old=t;tuchform(init,pos.array,tuch,t);
     pos.needsUpdate=true;geo.computeVertexNormals()
    })
   }
  })
 }
}
// Low, woven hurdles, staked plants, wood piles and apple crates on the courtyard edges.
function handwerk(){
 setzeWelt.region('detail');
 for(let [x,z,a,len] of [[-53.91,-15.86,.19,4.81],[-46.87,-28.48,-.17,5.3],[-37.62,-29.89,-.29,4.61],[-57.52,-.527,.31,5.6],[-36.8,13.22,1.28,5.12],[-43.62,29.52,-.32,6.17],[-26.3,59.86,1.61,4.34],[9.81,31.12,1,5.86],[33.74,35.04,-.23,4.18],[-13.52,-43.27,.39,4.18],[135.31,66.65,.55,4.51],[-103.7,87.6,-.61,4.18]]){
  if(intersects(x,z,1.3)||onRoad(x,z,1.2))continue;
  here(x,H(x,z),z,a,()=>{
   block(0,0,len,1.32);
   box(earthBed,0x624430,0,.013,0,len,.238,1.2);
   for(let j of [-1,1]){
    for(let i=0;i<=10;i++)pole(bark,0x996c49,(i/10-.5)*len,.226,.572*j,.029,range(.72,.86),.045);
    for(let r=0;r<7;r++)for(let k=0;k<10;k++){
     let u=(k/10-.5)*len,o=r*.053+.125,b=.04*(-1)**(r+k);
     beam([u,o,j*.571+b],[u+len/10,o,j*.571-b],.048,wood,pick([0xb9864c,0x906037,0xa27b4f]),.036)
    }
   }
   // Die gemeinsame Zufallsfolge läuft so weit wie mit den früheren Karten, sonst verschiebt sich das ganze Dorf.
   for(let i=-len*.44;i<len*.46;i+=.3)for(let k=0;k<2;k++){for(let j=0;j<10;j++)rand();if(rand()<.4)for(let j=0;j<11;j++)rand()}
   const alt=seed;setzeWelt.seed(Math.round(x*971+z*577)>>>0);
   for(let i=-len*.46;i<len*.47;i+=small?.22:.155)for(let k of small?[-.29,0,.29]:[-.4,-.14,.13,.4]){
    // Am Handy tragen die Beete mehr Blüten, Pflanzen mit großen Blättern stehen dort nur in der Mitte, damit sie weniger durch das Geflecht stoßen.
    const art=!small?pick(['ringelblume','ringelblume','ringelblume','ampfer','immergruen','nessel','klee','farn']):k?pick(['ringelblume','ringelblume','ringelblume','klee','nessel']):pick(['ringelblume','nessel','ampfer','farn']);
    pflanze(art,i+range(-.06,.06),.13,k+range(-.05,.05),{ringelblume:4.3,ampfer:6,immergruen:2.6,nessel:4.4,klee:9,farn:1.7}[art]*range(.8,1.2)*(small?1.15:1),rand()*tau,0xffffff,range(-.14,.14))
   }
   setzeWelt.seed(alt)
  })
 }
 for(let [x,z,a] of [[-49,-13.75,.181],[-46.66,-25.72,.473],[-52,-19.53,.39],[-31.1,-23.67,-.23],[-36.8,-1.99,.64],[-15.17,-32.62,.29],[-25.51,55.55,.116],[51.57,32.16,.64],[143.95,51.58,.53],[156.31,48.69,.2]]){
  if(intersects(x,z,.83)||onRoad(x,z,.43))continue;
  here(x,H(x,z),z,a,()=>{
   block(0,0,1.49,.834);obj('fass',-.46,-.075,.05,range(.9,1.24),.32);obj('kiste',.42,0,.11,.52,.13);
   if(rand()<.52){obj('krug',.21,.52,.198,.39,.61);obj('topf',.68,.52,.19,.31,.34)}
   else{
    obj('korb',.421,.52,.071,.241,.15);
    for(let j=0;j<14;j++)draw(round,plain,pick([0xc3331b,0x812d16,0xba9e42,0xe3b44f]),.421+range(-.19,.19),.728+range(0,.059),.09+range(-.12,.12),.061,.067,.067)
   }
  })
 }
 setzeWelt.region('core')
}
const earthBed=new T.MeshStandardMaterial({map:stone.map,roughness:.97});
// Beginn des letzten Schrecks in `sceneTime`. Gezählt wird nur für die Tests.
let schwalbenBeginn=null,schwalbenSchrecks=0;
function schwalbenSchreck(){schwalbenBeginn=sceneTime;schwalbenSchrecks++}
function schwalben(){
 const pos=[],geometry=new T.BufferGeometry(),birds=schwarmGroesse(small);
 for(let i=0;i<birds;i++)for(let j of [-1,1]){
  const a=[0,.03,.175],b=[j*.155,0,.068],c=[j*.324,.01,-.149],d=[j*.115,0,-.038],e=[0,0,-.127],f=[j*.076,0,-.259];
  for(let q of [a,b,d,d,b,c,d,e,a,e,f,d])pos.push(...q)
 }
 const attr=new T.Float32BufferAttribute(pos,3);geometry.setAttribute('position',attr);
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x302a27,side:T.DoubleSide}));
 mesh.frustumCulled=false;scene.add(mesh);
 animated.push(t=>{
  for(let i=0;i<birds;i++){
   const p=flugpose(i,t,schwalbenBeginn,{klein:small,ruhig:still.matches}),co=cos(p.richtung),si=sin(p.richtung),nc=cos(p.neigung),ns=sin(p.neigung);
   // Die übrigen Vögel liegen fest ein wenig in der Kurve. Am Turm ergibt sich die Schräglage aus der Bahn.
   const schraeg=turmNummer(i,small)<0?.31:0;
   for(let j=i*24;j<(i+1)*24;j++){
    let a=pos[j*3],b=pos[j*3+1],c=pos[j*3+2],h=b-schraeg*a+Math.max(0,Math.abs(a)-.088)*p.schlag*.81,q=a*nc+h*ns;
    h=h*nc-a*ns;
    attr.setXYZ(j,p.x+c*co-q*si,p.y+h,p.z-c*si-q*co)
   }
  }
  attr.needsUpdate=true
 })
}

// Dorfstraße 23. The public-facing gable and furniture are an interpretation for the story.
function gaststube(x,w){
 const schild=painting(1024,180,g=>{
  g.fillStyle='#452d1b';g.fillRect(0,0,1024,180);
  g.lineWidth=4;g.strokeStyle=g.fillStyle='#e2bc73';g.strokeRect(8,8,1008,164);
  g.font='bold 92px Georgia';g.textAlign='center';g.fillText('Zum Ochsen',512,123);
  for(let i of [87,937]){g.save();g.translate(i,90);g.rotate(pi/4);g.fillRect(-21,-21,42,42);g.restore()}
 });
 here(x,0,0,0,()=>{
  box(oak,0x52311f,0,3.015,.266,4.27,.772,.17);
  draw(plane,schild,0xffffff,0,3.015,.355,4.2,.733,1);
  for(let j of [-1,1]){
   let k=j*1.52;
   box(oak,0x67452c,k,1.27,1.46,.146,2.95,.162);
   box(quarry,ashlar,k,.17,1.46,.259,.51,.26);
   beam([k,2.21,1.46],[k-j*.53,2.55,1.46],.103,oak,walnut);
   obj('licht',k,1.765,1.624,.47);
   for(let q=1;q<=2;q++)windowGarden(j*q*w,.9);
   if(j===1)wirtsschild(w*1.47,3.39,.94)
  }
  box(oak,0x64462f,0,2.55,1.46,3.45,.154,.207);
  box(clay,0xc0ad98,0,2.691,.93,3.59,.131,1.76,.18);
  for(let i=-6;i<=6;i++)box(oak,0x785435,i*.274,2.602,.923,.078,.107,1.82,.18);
  for(let j of [-1,1])block(j*1.52,1.46,.16,.17)
 })
}
function wirtschaft(){
 const planks=0xb99467;
 for(let [x,z,a] of [[146.09,53.01,.56],[151.64,49.12,.56],[141.95,54.32,.56]]){
  here(x,H(x,z),z,a,()=>{
   block(0,0,2.56,2.1);
   for(let k of [-1,0,1])box(boards,planks,0,.81,.285*k,2.44,.093,.267);
   for(let i of [-1,1]){
    box(boards,planks,0,.431,i*.878,2.4,.109,.339);
    for(let j of [-1,1]){
     box(oak,0x83573c,j*.943,.141,i*.858,.167,.531,.214);
     box(oak,0x83573c,j*.851,.298,i*.287,.118,.982,.122,0,0,.066*j);
     if(rand()>.36)obj('krug',.623*j,.869,.244*i,.249+i*.041,range(-1.3,1.3))
    }
   }
   obj('topf',.112,.87,.067,.211,.49);
   for(let i=0;i<5;i++)draw(round,plain,pick([0xa82e11,0xd18a33,0xbd672a]),.113+.097*sin(i*1.26),1.054,.067+.067*cos(i*1.26),.059,.063,.071)
  })
 }
}
// Sichtbare Stücke des Hollbachs: Zwei Lagen weichen Rauschens wandern im Wechsel mit der Strömung, damit das Muster nicht mit der Zeit verzerrt.
// In flacher Spiegelung zeigt das Wasser den dunklen Baumsaum statt des Himmels.
const wasserGlanz=new T.MeshStandardMaterial({color:0x4a4a34,roughness:.2});
wasserGlanz.onBeforeCompile=s=>{
 s.uniforms.himmel=himmelKarte;s.uniforms.himmelVersatz=himmelVersatz;s.uniforms.seconds=tickUniform;s.uniforms.spiegelToenung=spiegelToenung;s.uniforms.sonneRichtung=sonneRichtung;
 s.vertexShader='varying vec3 worldPos;varying vec2 lauf;varying float quer;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nworldPos=(instanceMatrix*vec4(transformed,1.)).xyz;lauf=normalize(instanceMatrix[2].xz);quer=transformed.x*2.;');
 s.fragmentShader=`varying vec3 worldPos;varying vec2 lauf;varying float quer;uniform float seconds,himmelVersatz;uniform sampler2D himmel;uniform vec3 spiegelToenung,sonneRichtung;
 float wuerfel(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y*3.71);}
 vec3 rauschen(vec2 p){
  vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),d=30.*f*f*(f*(f-2.)+1.);
  float a=wuerfel(i),b=wuerfel(i+vec2(1,0)),c=wuerfel(i+vec2(0,1)),e=wuerfel(i+vec2(1,1));
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+e)*u.x*u.y,d*(vec2(b-a,c-a)+(a-b-c+e)*u.yx));
 }
 vec3 wellen(vec2 p){return rauschen(p*3.1)+.55*rauschen(p.yx*7.3+4.7).xzy+.3*rauschen(p*17.+9.1);}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float rand=abs(quer),takt=seconds*.55;
  float a=fract(takt),b=fract(takt+.5),mischung=abs(a*2.-1.),tempo=1.15*(1.-.55*rand*rand);
  vec3 welle=mix(wellen(worldPos.xz-lauf*a*tempo),wellen(worldPos.xz+vec2(3.7,1.9)-lauf*b*tempo),mischung);
  float kiesel=rauschen(worldPos.xz*9.+welle.yz*.12).x;
  diffuseColor.rgb*=mix(.5,1.35,smoothstep(.35,1.,rand)*.6+kiesel*.5);`)
 .replace('#include <opaque_fragment>',`
  vec3 n=normalize(vec3(-welle.y*.085,1.,-welle.z*.085)),v=normalize(worldPos-cameraPosition),r=reflect(v,n);
  float w=atan(r.z,r.x)*.159155+himmelVersatz,w2=fract(w);
  vec3 s=texture2D(himmel,vec2(fwidth(w)<fwidth(w2)?w:w2,.49+max(0.,r.y)*.39)).rgb*spiegelToenung;
  float f=.04+.7*pow(1.-clamp(-dot(v,n),0.,1.),4.);
  float ufer=smoothstep(.55,1.,rand),laub=1.-smoothstep(.2,.62,r.y);
  s=mix(s*vec3(.62,.7,.72),vec3(.045,.06,.03)*spiegelToenung,laub*.72);
  // Das Wasser behält seinen kühlen Ton auch in der warmen Abendsonne. Helligkeit und Schatten kommen weiter vom Licht.
  vec3 wasser=mix(totalDiffuse,dot(totalDiffuse,vec3(.2126,.7152,.0722))*vec3(.82,1.07,.93),.75);
  outgoingLight=mix(wasser,s,f*(1.-.4*ufer));
  outgoingLight+=vec3(.85,.76,.53)*.6*pow(max(0.,dot(r,sonneRichtung)),160.);
  float schaum=smoothstep(.72,.98,rand+.32*(welle.x/1.85-.5));
  outgoingLight=mix(outgoingLight,vec3(.42,.45,.42)*spiegelToenung,schaum*.22);
  #include <opaque_fragment>
 `)
};
// Bewegtes Wasser des Laufbrunnens: ein frei fallender Strahl und ein Spiegel, dessen Wellen im Shader entstehen.
// Die Testschnittstelle liest aus `laufwasser`, was gerade gezeichnet wird.
let laufwasser=null;
function brunnenwasser(x,oben,pegel){
 const gruppe=new T.Group();gruppe.applyMatrix4(frame);scene.add(gruppe);
 // Je Welle Außenradius in Metern und Stärke von 0 bis 1. Der Trog lässt um den Strahl .315 m Platz.
 const wellen=[0,1,2].map(()=>new T.Vector2()),mitte=new T.Vector2(x,0);
 const himmel={himmel:himmelKarte,himmelVersatz,seconds:tickUniform,spiegelToenung};
 const kopf='uniform float seconds,himmelVersatz;uniform sampler2D himmel;uniform vec3 spiegelToenung;\n';
 // Himmel in Blickrichtung r. Die kleinere Ableitung wählt den Winkel ohne Sprung, sonst zeichnet sich die Naht als Strich ab.
 const himmelsblick=`vec3 himmelsblick(vec3 r){
  float a=atan(r.z,r.x)*.159155+himmelVersatz,b=fract(a);
  return texture2D(himmel,vec2(fwidth(a)<fwidth(b)?a:b,.49+max(0.,r.y)*.39)).rgb*spiegelToenung;
 }\n`;

 const nass=new T.MeshStandardMaterial({color:0x434f41,roughness:.14});
 nass.onBeforeCompile=s=>{
  Object.assign(s.uniforms,himmel,{wellen:{value:wellen},mitte:{value:mitte}});
  s.vertexShader='varying vec2 lokal;varying vec3 welt;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nlokal=transformed.xz;welt=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader='varying vec2 lokal;varying vec3 welt;uniform mat4 modelMatrix;uniform vec2 wellen[3],mitte;\n'+kopf+himmelsblick+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec2 weg=lokal-mitte;
  float r=length(weg),rand=min(.81-abs(lokal.x-.3),.45-abs(lokal.y)),hang=0.;
  // Jede Welle ist ein Zug aus zwei Kämmen, der nach innen und außen auf null ausläuft.
  for(int i=0;i<3;i++){
   float u=(wellen[i].x-r)/.1,h=max(0.,4.*u*(1.-u));
   hang+=wellen[i].y*h*h*sin(12.566*u);
  }
  // Verzogene Koordinaten, damit sich im ruhigen Wasser kein Raster abzeichnet.
  vec2 zug=weg+.035*sin(weg.yx*vec2(17.,23.)+seconds*vec2(.7,-.9))+.012*sin(weg.yx*vec2(-41.,37.)+seconds);
  vec2 kraus=vec2(sin(61.*zug.x+37.*zug.y-seconds*7.)+sin(29.*zug.x-83.*zug.y+seconds*9.),sin(71.*zug.y-43.*zug.x+seconds*8.)+sin(53.*zug.x+31.*zug.y-seconds*6.));
  vec2 neigung=weg/max(r,.001)*hang*.38+kraus*(.0028+.09*exp(-r*r*330.));
  // Am Auftreffpunkt schlägt der Strahl Luft unter. Der helle Fleck hat keinen festen Umriss.
  float fleck=r/(.036+.0045*(kraus.x+kraus.y)),blasen=.5+.25*sin(310.*weg.x+kraus.y*2.)+.25*sin(290.*weg.y-kraus.x*2.);
  float gischt=(1.-smoothstep(.35,1.,fleck))*(.45+.55*blasen);
  diffuseColor.rgb*=mix(.42,1.,smoothstep(0.,.16,rand));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.62,.6),gischt);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  vec3 kipp=normalize(mat3(modelMatrix)*vec3(-neigung.x,1.,-neigung.y));
  normal=normalize(mat3(viewMatrix)*kipp);`)
  .replace('#include <opaque_fragment>',`
  vec3 blick=normalize(welt-cameraPosition),zurueck=reflect(blick,kipp);
  // Flach gespiegelt steht im Wasser zuerst die Innenwand des Trogs, .11 m hoch über dem Spiegel, dahinter der Himmel.
  vec3 q=zurueck*mat3(modelMatrix);q.xz+=vec2(1e-5);
  vec2 bis=(sign(q.xz)*vec2(.81,.45)-lokal+vec2(.3,0.))/q.xz;
  float wand=1.-smoothstep(.085,.13,min(bis.x,bis.y)*q.y);
  vec3 bild=mix(himmelsblick(zurueck)*vec3(.72,.8,.84),vec3(.05,.045,.036)*spiegelToenung,wand);
  float spiegelung=.045+.8*pow(1.-clamp(-dot(blick,kipp),0.,1.),4.);
  // Die Sonne glitzert auf den Kämmen, brennt aber keine Fläche aus.
  outgoingLight=mix(totalDiffuse+totalSpecular*.5/(1.+totalSpecular),bild,spiegelung*(1.-.75*gischt))*mix(.72,1.,smoothstep(0.,.1,rand));
  #include <opaque_fragment>`)
 };
 const flaeche=new T.PlaneGeometry(1.63,.91);flaeche.rotateX(-pi/2);flaeche.translate(.3,0,0);
 const spiegel=new T.Mesh(flaeche,nass);spiegel.position.y=pegel;spiegel.receiveShadow=true;

 // Freier Fall: Die Querschnitte liegen in gleichen Zeitabständen, uv.y ist also die Fallzeit. Was schneller fällt, wird schmaler.
 const tempo=1.2,tief=oben-pegel+.004,dauer=(Math.sqrt(tempo*tempo+2*9.81*tief)-tempo)/9.81,schnitte=[];
 for(let i=0;i<=8;i++){const f=dauer*i/8;schnitte.push(new T.Vector2(.016*Math.sqrt(tempo/(tempo+9.81*f)),-tempo*f-4.905*f*f))}
 // Die Querschnitte laufen von oben nach unten, die Flächen der Drehform zeigen deshalb nach innen. BackSide zeichnet die zugewandte Hälfte.
 const klar=new T.MeshStandardMaterial({color:0xb9c6c2,roughness:.16,transparent:true,depthWrite:false,side:T.BackSide});
 klar.onBeforeCompile=s=>{
  Object.assign(s.uniforms,himmel);
  // Die Achse bleibt fest, nur die Breite schwankt. Einschnürungen fallen mit dem Wasser.
  s.vertexShader='uniform float seconds;varying vec2 fall;varying vec3 welt;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  float phase=seconds-uv.y*${dauer.toFixed(4)},winkel=uv.x*6.28319;fall=vec2(winkel,phase);
  transformed.xz*=1.+uv.y*(.15*sin(phase*23.)+.13*sin(phase*37.+winkel*2.));`)
  .replace('#include <project_vertex>','#include <project_vertex>\nwelt=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader='varying vec2 fall;varying vec3 welt;\n'+kopf+himmelsblick+s.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 blick=normalize(welt-cameraPosition),n=inverseTransformDirection(normal,viewMatrix);
  float kante=1.-clamp(-dot(blick,n),0.,1.),neben=normal.x-.35-.2*sin(fall.y*19.+sin(fall.x*2.));
  float licht=exp(-22.*neben*neben);
  outgoingLight=mix(totalDiffuse*.8+min(totalSpecular,vec3(.5)),himmelsblick(reflect(blick,n))*vec3(.72,.8,.84),.12+.5*kante*kante)*(.8+.55*licht);
  diffuseColor.a=min(1.,.42+.4*kante+.35*licht);
  #include <opaque_fragment>`)
 };
 const strahl=new T.Mesh(new T.LatheGeometry(schnitte,10),klar);strahl.position.set(x,oben,0);
 gruppe.add(spiegel,strahl);

 const fliesse=t=>{
  for(let i=0;i<3;i++){const f=(t/1.15+i/3)%1;wellen[i].set(.05+.235*f,Math.min(1,f*7)*(1-f*f))}
 };
 fliesse(0);animated.push(fliesse);laufwasser={strahl,spiegel,mitte,wellen}
}
function auen(){
 let saved=seed;setzeWelt.seed(328);
 const bushes=laubstoff('0.048');
 setzeWelt.region('trim');
 for(let i=0;i<450;i++){
  const x=range(-198,-93),z=range(83,122),r=waterAt(x,z)[2];
  if(r<1.27||r>5&&rand()<.81||onRoad(x,z,.35))continue;
  if(dist(x+112,z-96.4)<4.03)continue;
  const h=range(.38,2.15),y=H(x,z);
  if(i%11===0&&r>2.66&&dist(x+112,z-96)>3.6){greenery(x,z,range(5,11));continue}
  for(let j=0;j<7;j++){
   let a=tau*j/7;
   draw(plane,bushes,pick([0x9dab5e,0x637b4b,0xc4b67f,0xa6b372]),x+.32*h*sin(a),y+.381*h,z+.32*h*cos(a),h*1.06,h*1.13,1,.53,a,.18)
  }
 }
 for(let [x,z] of [[-117,97.8],[-109,89.4],[-126.1,100.34],[-103,89],[-101,84.6],[-125,88.6],[-133,92.9],[-143,107]]){
  if(!intersects(x,z,.78))greenery(x,z,range(7.5,12.4))
 }
 for(let i=0;i<171;i++){
  let x=range(-215,-65),z=range(40,162);
  if(waterAt(x,z)[2]<3||onRoad(x,z,2.4)||intersects(x,z,2.9))continue;
  greenery(x,z,range(5,12))
 }
 setzeWelt.region('core');setzeWelt.seed(saved)
}
// Andere Module ändern diese Werte nur hierüber, eine importierte Bindung lässt sich nicht beschreiben.
const setzeAlltag={schwalbenBeginn:w=>schwalbenBeginn=w};
export {alltag,auen,bachsteine,gaststube,handwerk,kiesel,laufwasser,plot,schwalben,schwalbenBeginn,schwalbenSchreck,schwalbenSchrecks,setzeAlltag,waschtag,wasserGlanz,waterAt,wirtschaft};
