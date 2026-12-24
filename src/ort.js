'use strict';
// Karte der Sehenswürdigkeiten, Fassaden-Baukasten, die fünf Einzelbauten. Wichtige Namen: landmarks, ortskern, streetscape.
// Reconstructed street elevations. X east, Z south, metres. Each facade is authored facing local +Z.
import {bluete,fenster,sohlspur} from './fenster.js';
import {C,H,T,V,barrel,beam,block,boards,box,canvas,clamp,cos,cube,cyl,dist,draw,frame,frameAt,gableGeo,here,houses,iron,laubstoff,merkeTuer,metal,orb,pi,pick,plain,plane,pole,rand,range,scene,seed,setzeWelt,sin,small,tau,tex,up} from './welt.js';
import {obj} from './details.js';
import {FASSADE} from './fassade.js';
import {mausPfad} from './ritzbild.js';
import {kirchhecke} from './hecke.js';
import {ziegelnetz} from './dach.js';
import {tueren} from './handlung.js';
import {zeigerwinkel} from './tageszeit.js';
const landmarks=[
 ['St. Ulrich',-10.9,-2.36,-24,-20,-6,-5,9.3],
 ['Rathaus',-7.35,-24.64,-26.5,-25.5,-7,-24.64,5.15],
 ['Dorfstraße 2',-24.2,9.35,-12.72,4.171,-24.2,9.35,3.8],
 ['Dorfstraße 4',-20.5,26.6,-1.6,15.6,-20.5,26.6,6.57],
 ['Dorfstraße 6',-10.25,40,5,34.9,-10.25,40,5.4],
 ['Friedrichsplatz',-26,52,-31.66,64,-15.1,50.7,3.8],
 ['Dorfbrunnen',-41,-21,-36,-14,-42,-19,1.6],
 ['Brunnenstraße',56.58,31.14,45.8,37.93,57,30.7,2.52],
 ['Zum Ochsen',144.8,43.8,160.42,57.46,147.44,46.6,3.98],
 ['Hollbach',-112,93,-112,96.4,-121,93,.7]
];
const footprints=[],front=pi/2;
// Kalkputz: zwei Maßstäbe derselben Aufnahme, der zweite gedreht. Das Relief bleibt fein, die Flecken wiederholen sich nicht sichtbar.
// Der Farbton kommt vom Haus, die Aufnahme liefert nur Hell und Dunkel. siedlung.js benutzt denselben Baustein.
const PUTZ=`{
    vec3 nah=texture2D(map,vMapUv).rgb,fern=texture2D(map,vMapUv.yx*.37+.31).rgb;
    float korn=dot(nah,vec3(.3,.6,.1))/.225,fleck=dot(fern,vec3(.3,.6,.1))/.225;
    diffuseColor.rgb*=vec3(.285)*pow(korn,.55)*pow(fleck,.4)/max(nah,vec3(.02));
   }`;
// Gebrochene, von Hand behauene Kanten ohne zusätzliche Dreiecke: Nahe der Kante kippt die Normale zur Nachbarfläche,
// die Kantenlinie ist unruhig, und das Holz ist dort heller abgestoßen.
const KANTEN=`
 vec3 gebrochen(vec3 n,vec3 glatt,inout vec3 farbe){
  vec3 rest=kanteMass-abs(kantePunkt),seite=sign(kantePunkt);
  float r=min(.022,.32*min(kanteMass.x,min(kanteMass.y,kanteMass.z))),lauf=dot(kantePunkt,vec3(1.))+dot(localPoint,vec3(.37));
  vec3 e=1.-smoothstep(vec3(0.),vec3(r)*(.55+.9*fn(vec2(lauf*7.,localPoint.y*3.+2.))),rest);
  vec3 k=vec3(0.);
  for(int i=0;i<3;i++){vec3 a=kanteAchsen[i]*seite[i];k+=a*e[i]*(1.-step(.95,abs(dot(glatt,kanteAchsen[i]))));}
  float s=clamp(length(k),0.,1.);
  farbe*=1.+.55*s*s*fn(vec2(lauf*19.,localPoint.x*11.));
  return normalize(n+k*.95);
 }
`;
// Handbehauene Hölzer sind krumm und ungleich breit. Lange Balken biegen sich in der Wandebene, an den Enden bleibt der Anschluss.
// Das braucht Zwischenpunkte: box() mit balkenLang oder balkenHoch statt des Würfels, siehe holz().
const KRUMM=`#include <begin_vertex>
 #ifdef USE_INSTANCING
 if(krumm>.5){
  bool quer=sides.x>sides.y;float lang=max(sides.x,sides.y),dick=min(sides.x,sides.y),t=quer?position.x:position.y;
  if(lang>.8){
   vec2 wurf=fract(sin(vec2(dot(instanceMatrix[3].xyz,vec3(12.99,78.23,37.72)),dot(instanceMatrix[3].xyz,vec3(39.35,11.14,83.16))))*43758.5453);
   float bogen=(1.-4.*t*t)*(wurf.x-.5)*min(.085,lang*.024)+sin(t*12.+wurf.y*6.)*(1.-4.*t*t)*min(.013,lang*.006);
   float breit=1.+.10*sin(t*7.+wurf.x*20.)+.07*(wurf.y-.5);
   if(quer)transformed.y=transformed.y*breit+bogen/dick;else transformed.x=transformed.x*breit+bogen/dick;
  }
 }
 #endif`;
const balkenLang=small?cube:new T.BoxGeometry(1,1,1,8,1,1),balkenHoch=small?cube:new T.BoxGeometry(1,1,1,1,8,1);
// Nur diese Formen tragen das Attribut. Andere Hölzer aus demselben Stoff lesen 0 und bleiben gerade.
if(!small)for(const g of [balkenLang,balkenHoch])g.setAttribute('krumm',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1),1));
function holz(c,x,y,z,w,h,t,rx=0,ry=0,rz=0){draw(Math.max(w,h)<.8?cube:w>h?balkenLang:balkenHoch,oak,c,x,y,z,w,h,t,rx,ry,rz)}
function scan(id,repeat,gain=1,n=.72,grain=false){
 let key=id==='ziegel'?id:'ph_'+id,putz=grain==='putz',packed=tex(key+'_arm',true);
 let mat=new T.MeshStandardMaterial({color:C(0xffffff).multiplyScalar(gain),map:tex(key),normalMap:tex(key+'_n',true),roughnessMap:packed,normalScale:new T.Vector2(n,n),roughness:1});
 mat.customProgramCacheKey=()=>key+(putz?'_putz':'');
 mat.onBeforeCompile=s=>{
  s.vertexShader='attribute float giebelform;varying float giebel;varying vec3 localPoint,wandNormale,kantePunkt,kanteMass;varying mat3 kanteAchsen;varying float kantig;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
  #ifdef USE_INSTANCING
   giebel=giebelform;localPoint=(instanceMatrix*vec4(position,1.)).xyz;
   vec3 sides=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   wandNormale=mat3(instanceMatrix)*(normal/(sides*sides));
   // Lage im Balken in Metern und seine Achsen im Blickraum, für gebrochene Kanten. Rundhölzer (Radius 1) bleiben außen vor.
   kantePunkt=position*sides;kanteMass=sides*.5;kantig=step(max(abs(position.x),abs(position.z)),.51);
   kanteAchsen=normalMatrix*mat3(instanceMatrix[0].xyz/sides.x,instanceMatrix[1].xyz/sides.y,instanceMatrix[2].xyz/sides.z);
   vec2 len=abs(normal.x)>.88?sides.zy:(abs(normal.y)>.88?sides.xz:sides.xy);
   vec2 realuv=len*uv;
   ${grain===true?'if(len.x>len.y*1.6)realuv=realuv.yx;':''}
   vMapUv=realuv/${repeat.toFixed(3)}+instanceMatrix[3].xz*vec2(.397,.253);
   vNormalMapUv=vMapUv;vRoughnessMapUv=vMapUv;
  #endif`);
  if(id==='rough_wood'&&!small)s.vertexShader='attribute float krumm;\n'+s.vertexShader.replace('#include <begin_vertex>',KRUMM);
  s.fragmentShader='varying float giebel;varying vec3 localPoint,wandNormale,kantePunkt,kanteMass;varying mat3 kanteAchsen;varying float kantig;\n#define PUTZBRUCH '+(id==='sandstone_blocks_04'?'2.':'.67')+'\n'+FASSADE+(['rough_wood','sandstone_blocks_04'].includes(id)?KANTEN:'')+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   ${putz?PUTZ:''}
   diffuseColor.rgb*=mix(.45,1.0,texture2D(roughnessMap,vMapUv).r);
   roughnessFactor=clamp(roughnessFactor,.41,1.);
   ${['sandstone_blocks_04','grey_plaster_02'].includes(id)?`
    // Oberkante des Bauteils, beim Giebel die Schräge. Teile unter 1,2 m Höhe (Quader, niedrige Sockel) tragen keine Laufspuren.
    float oben=giebel>.5?2.*kanteMass.y*(1.-abs(kantePunkt.x)/kanteMass.x):kanteMass.y;
    diffuseColor.rgb=verwittert(diffuseColor.rgb,localPoint,wandNormale,kanteMass.y>.6?oben-kantePunkt.y:99.);
   `:''}`)
 
  if(['rough_wood','sandstone_blocks_04'].includes(id))s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   if(kantig>.99)normal=gebrochen(normal,normalize(vNormal),diffuseColor.rgb);`)
 };return mat
}
const oak=scan('rough_wood',1.18,2.1,.65,true),lime=scan('grey_plaster_02',2.45,2.16,1.5,'putz'),quarry=scan('sandstone_blocks_04',1.65,1.13),rubble=scan('old_stone_wall',2.25,1.38),grey=scan('grey_plaster_02',2.66,1.36),clay=scan('ziegel',2.56,1.35,1.15),mossRoof=scan('ziegel',2.56,1.1,1.15),terra=scan('ziegel',2.56,1.3,1.15);
// Ein Ziegel, drei Brände: braun, vermoost und rötlich.
mossRoof.color.multiply(C(0xe6f2dc));terra.color.multiply(C(0xfff0e6));
const whitewash=0xfff9eb,ashlar=0xe6d6c3,oxblood=0xda6e64,walnut=0x886354,bottle=0x38504a;
function facade(x,z,a,fn){here(x,0,z,a,fn)}
function place(i,a,w,d,fn){
 const [name,x,z]=landmarks[i];footprints.push([x,z,a,w,d,name]);
 here(x,H(x,z)-.04,z,a,()=>{block(0,0,w+.18,d+.18);fn()})
}
// Tischlerware wie Türbretter und Läden bleibt gerade, nur das Fachwerk ist krumm.
function plank(col,x,y,w,h,t=.14,z=.044){box(oak,col,x,y,z,w,h,t)}
function stud(col,x,y1,y2,w=.15){holz(col,x,(y1+y2)*.5,.044,w,y2-y1,.14)}
function rail(col,y,w,h=.14){holz(col,0,y,.059,w,h,.15)}
function brace(col,x,y,u,v,r=.12,z=.05){
 let a=Math.atan2(x-u,v-y);
 holz(col,(x+u)/2,(y+v)/2,z,r,dist(u-x,v-y)+.045,.113,0,0,a)
}
// ebene: Lage der Putzfläche vor dem Fenster, dort liegen die Laufspuren.
function pane(x,y,w,h,shut=0,mode=0,frameColor=0x926548,bars=2,ebene=0){
 here(x,y,0,0,()=>{
  if(mode!==2)sohlspur(0,0,w,h,ebene);
  fenster(0,0,w,h,mode,frameColor,bars);
  // So viele Zufallszahlen verbrauchten die einzeln gebauten Scheiben. Ohne sie rücken in siedlung.js Farben, Läden und Häuser.
  for(let n=3*bars*Math.max(2,Math.round(h/.415));n;n--)rand();
  if(shut){
   for(let j of [-1,1]){
    if(mode===1&&j<0||mode===-1&&j>0)continue;
    let sw=w*.51;
    here(j*(w/2+sw/2+.108),0,.14,j*.082,()=>{
     plank(shut,0,0,sw,h+.12,.064,.012);
     for(let q of [-1,1]){
      plank(shut,q*(sw/2-.03),0,.054,h+.12,.048,.07);
      plank(shut,0,q*(h/2+.022),sw,.067,.039,.072);
      box(metal,0x453e31,-j*sw*.21,q*h*.38,.116,sw*.58,.026,.028)
     }
     for(let q=0;q<4;q++)box(oak,shut,0,h*.36-q*.053,.081,sw-.081,.043,.073,.36);
     plank(shut,0,-.076,sw,.041,.04,.066)
    })
   }
  }
 })
}
function arch(x,y,w,h,col,portal=true,ratio=.48){
 if(portal)merkeTuer(x,w);
 const radius=w/2,rise=w*ratio,base=y+h-rise,thick=portal?.19:.115;
 here(x,base,0,0,()=>{
  const mesh=portal?oak:plain;
  box(mesh,col,0,(y-base)/2,.057,w,base-y+.025,.149);
  for(let l=0;l<21;l++){
   let x0=(l-10)*w/21,hh=rise*Math.sqrt(Math.max(.01,1-(x0/radius)**2));
   box(mesh,col,x0,hh*.5,.057,w/21+.006,hh,.146)
  }
  for(let j of [-1,1])box(quarry,ashlar,j*(radius+thick/2),(y-base)*.5,.098,thick,base-y,.184);
  for(let q=0;q<17;q++){
   let a=q*pi/17,b=(q+1)*pi/17;
   let dx=cos(b)*(radius+.5*thick)-cos(a)*(radius+.5*thick),dy=(sin(b)-sin(a))*(rise+.5*thick);
   box(quarry,q===8?0xffebce:ashlar,(radius+.5*thick)*cos((a+b)/2),(rise+.5*thick)*sin((a+b)/2),.097,dist(dx,dy)+.024,thick*(q===8?1.19:1),.19,0,0,Math.atan2(dy,dx))
  }
  if(portal){
   for(let j of [-1,1]){
    for(let i=0;i<6;i++)plank(col,j*(i+.5)*radius/6,(y-base)/2,radius/6-.009,base-y,.045,.147);
    for(let q of [.2,.82])box(metal,iron,j*w*.31,(y-base)*q,.192,w*.35,.05,.034)
   }
   plank(0x524033,0,(y-base+rise)/2,.044,h,.05,.16);
   pole(metal,0xaf8b44,.12,y+.91-base,.246,.059,.067,pi/2)
  }else{
   for(let k=.1;k<h;k+=.122){
    let u=k-(base-y);box(oak,0x533428,0,u,.135,w*Math.sqrt(Math.max(.02,1-Math.max(0,u/rise)**2))-.03,.055,.118,.28)
   }
  }
 })
}
function edges(w,d,y,h){
 for(let j of [-1,1])for(let b of [-1,1]){
  let count=Math.floor(h/.422);
  for(let i=0;i<count;i++){
   let cw=i%2?.28:.49,cd=i%2?.49:.28;
   box(quarry,pick([0xe9d7bb,0xe3d3bd,0xefdfca]),j*(w/2-cw/2+.031),y+(i+.5)*h/count,b*(d/2-cd/2+.031),cw,h/count-.012,cd)
  }
 }
}
function eave(w,d,y,h,mat,color,plaster=whitewash,o=.32){
 const a=Math.atan2(h,w/2),slope=dist(h,w/2),len=slope+o/cos(a);
 draw(gableGeo,lime,plaster,0,y,-d/2,w,h,d);
 for(let j of [-1,1]){
  here(0,0,0,j*pi/2,()=>{
   const my=y+h*.5-o*Math.tan(a)*.5+.08,mz=w*.25+o*.5,ca=cos(a),sa=sin(a),D=(d+.76)/2;
   // Unter den Ziegelreihen liegt der Dachkasten 2 cm tiefer, sonst flimmern beide aus der Ferne ineinander.
   const tiefer=small?0:.02;
   box(mat,color,0,my-ca*tiefer,mz-sa*tiefer,d+.76,.174,len,a);
   if(!small){
    const punkt=(x,s)=>[x,my+ca*.09-sa*(s-len/2),mz+sa*.09+ca*(s-len/2),x,s];
    ziegelnetz(mat,color,[{poly:[punkt(-D,0),punkt(-D,len),punkt(D,len),punkt(D,0)],n:[0,ca,sa]}])
   }
   box(oak,0x786054,0,y-o*Math.tan(a)-.038,w/2+o,d+.85,.19,.123);
   for(let i=-d*.5;i<d*.5+.04;i+=.57)box(oak,0xae8b6a,i,y-.14,w/2+.122,.09,.13,.485,a)
  });
  for(let k of [-1,1])brace3([0,y+h+.044,k*(d/2+.389)],[j*(w*.5+o),y-o*Math.tan(a),k*(d/2+.389)],.14,0x98715a)
 }
 const count=Math.ceil((d+.84)/.42);
 for(let n=0;n<count;n++)pole(mat,color,0,y+h+.134,(d+.84)*((n+.5)/count-.5),.143,.439,pi/2)
}
function brace3(p,q,w,c){beam(p,q,w,oak,c,w)}
function dormer(x,y,z,w,h,mat,col,pointed=false){
 here(x,y,z,0,()=>{
  box(lime,whitewash,0,h*.5,-.793,w,h,1.65);
  pane(0,h*.51,w*.68,h*.67,0,0,0x89563b,2,.032);
  for(let j of [-1,1])plank(0x7d5037,j*(w/2-.04),h/2,.094,h,.14,.08);
  if(pointed)here(0,0,-.76,0,()=>eave(w,1.55,h,w*.39,mat,col,whitewash,.11));
  else box(mat,col,0,h+.25,-.822,w+.3,.118,2.06,.245)
 })
}
function simpleDoor(x,y,w,h,c){
 merkeTuer(x,w);
 const vorn=V(x,y,.12).applyMatrix4(frame),nach=V(0,0,1).transformDirection(frame);tueren.push({x:vorn.x,y:vorn.y,z:vorn.z,nx:nach.x,nz:nach.z});
 here(x,y,0,0,()=>{
  plank(0x613c29,0,h/2,w+.21,h+.18,.176,.085);
  for(let j=0;j<7;j++)plank(c,w*((j+.5)/7-.5),h/2,w/7-.011,h,.065,.201);
  for(let t of [.22,h-.22])box(metal,iron,-w*.23,t,.25,w*.53,.061,.041);
  pole(metal,0x9d8042,w*.32,h*.48,.278,.047,.097,pi/2)
 })
}
function stoop(x,w,n,c,cover=true){
 const top=n*.157;
 for(let j=0;j<n;j++){
  const h=(n-j)*.157;
  box(quarry,ashlar,x+w*.4+.196+j*.274,h/2-.095,.826,.281,h+.19,1.5)
 }
 box(rubble,0xe4d7bf,x,top/2-.07,.82,w,top+.121,1.61);
 block(x+n*.136,.84,w+n*.276,1.64);
 for(let i of [-1,1])plank(c,x+i*w*.46,top+(cover?1.275:.5),.108,cover?2.55:1,.12,1.53);
 for(let j=0;j<3;j++){
  let y=top+.32+j*.29;
  plank(c,x,y,w,.123,.082,1.56);brace(c,x+w*.46,y,x+w*.45+n*.274,y-top,.112,1.56)
 }
 if(cover)box(mossRoof,0xd39872,x,top+2.52,.86,w+.48,.19,2.02,.36)
}

// Dorfstraße 4. Two separate cellar doors and a three-level, braced gable.
function joists(w,y,c,n){
 rail(c,y-.112,w+.084,.144);rail(c,y+.136,w+.198,.125);
 for(let i=0;i<n;i++)plank(c,(i/(n-1)-.5)*(w-.21),y,w/n*.179,.21,.33,.109)
}
function framework(w,y,h,c,xs){
 rail(c,y,w,.18);rail(c,y+h,w,.15);
 for(let x of xs)stud(c,x,y,y+h,.166)
}
function crossGable(w,y,h,c){
 const cut=h/(w*.5),edge=q=>w/2-q/cut;
 for(let j of [-1,1])brace(c,j*(w/2-.078),y,0,y+h,.204);
 for(let q of [.99,2.01,2.54,2.91,3.8,4.87,5.51,6.12])rail(c,y+q,edge(q)*2,.105);
 for(let j of [-1,1]){
  for(let x of [0,2.56]){stud(c,j*x,y,y+2.55,.18);
   for(let b of [-1,1])brace(c,j*(x+.72*b),y,j*x,y+1.94,.119)}
  for(let x of [.91,1.56])stud(c,j*x,y+1,y+2.56,.103);
  brace(c,j*1.41,y,j*1.95,y+.95);
  brace(c,j*3.51,y,j*4.04,y+.89);
  pane(j*1.235,y+1.505,.384,.776,bottle,j,c,1);
  stud(c,j*.66,y+2.89,y+5.52,.144);
  brace(c,-j*.56,y+2.97,j*.56,y+3.78,.106);
  brace(c,j*1.53,y+2.96,j*1.98,y+3.84,.109);
  brace(c,j*1.53,y+2.96,j*1.13,y+3.84,.109);
  pane(j*.31,y+4.249,.41,.763,bottle,j,0xbe8250,1);
  brace(c,j*.33,y+6.11,0,y+6.57,.087)
 }
 joists(2*edge(2.84),y+2.78,c,7);stud(c,0,y+3.83,y+5.55,.116);
 pane(0,y+5.8,.236,.25,0,0,c,1)
}
function cutStone(w,h,entries){
 for(let y=.021,i=0;y<h-.06;i++){
  const t=Math.min(h-y,range(.25,.36));
  for(let x=-w/2;x<w/2-.025;){
   const b=Math.min(w/2-x,range(.47,1.12));
   const c=x+b/2;
   if(!entries.some(([a,r,top])=>Math.abs(a-c)<r+b/2-.058&&y<top)){
    box(quarry,pick([0xe5d1b3,0xffe8c7,0xf5dfbe,0xe2cbae,0xefd6a8]),c,y+t/2,.006,b-.014,t-.012,range(.055,.078))
   }
   x+=b
  }
  y+=t
 }
}
function numberFour(){
 const w=9.6,d=15,c=oxblood;
 place(3,2.11,w,d,()=>{
  box(quarry,0xf6e1c7,0,.85,0,w,2.84,d);
  box(lime,whitewash,0,3.51,0,w,2.51,d);
  box(lime,0xfffaeb,0,6.038,0,w+.18,2.561,d+.22);
  eave(w+.18,d+.22,7.308,7.06,clay,0xffd7b0);
  facade(0,d/2,0,()=>{
   arch(-2.72,.012,2.16,2,0x454946,true,.184);
   arch(2.55,.13,1.52,1.58,0x434948,true,.462);
   for(let [x,w,h] of [[-2.72,2.16,1.57],[2.55,1.52,.84]]){
    for(let i of [-1,1])for(let n=0;n<6;n++){
     let a=.08+n*(h-.55)/5;brace(0x606766,x+i*(w*.5-.041),a,x+i*.074,a+.525,.075,.189)
    }
   }
   cutStone(w,2.24,[[-2.72,1.304,2.15],[2.55,1.013,1.88],[.884,.373,1.249]]);
   pane(.884,.807,.454,.538,0,2,walnut,1);
   for(let j of [-1,1])box(metal,iron,.884,.78+j*.178,.231,.679,.033,.036);
   rail(c,3.069,w,.114);rail(c,4.46,w,.149);
   let cols=[-4.696,-3.702,-2.62,-2.235,-1.167,-.819,-.423,.63,1.47,2.481,2.96,4.054,4.682];
   framework(w,2.277,2.34,c,cols);
   for(let j of [-3.14,-1.7,.1,1.96,3.54]){
    pane(j,3.764,.696,1.062,bottle,0,0x9f653e);
    if(j!==.1)brace(c,j+.22*Math.sign(j),2.289,j-.246*Math.sign(j),3.051)
   }
   brace(c,-4.413,2.28,-3.661,4.45);brace(c,.884,4.49,1.519,2.3);
   joists(w,4.746,c,11)
  });
  facade(0,d/2+.11,0,()=>{
   rail(c,5.591,w,.125);rail(c,6.902,w,.125);
   framework(w+.17,4.903,2.239,c,[-4.763,-4.11,-3.606,-2.549,-2.231,-1.159,-.834,.238,.573,1.616,1.955,3.02,3.332,4.432,4.761]);
   brace(c,-4.651,4.89,-3.817,6.935);brace(c,-3.754,4.89,-4.57,6.935);
   for(let j=0;j<6;j++){
    const x=-3.08+j*1.389;
    pane(x,6.235,.733,.976,bottle,0,0xb68153);
    brace(c,x+(j%2?-.299:.299),4.922,x-(j%2?-.299:.299),5.574)
   }
   joists(w+.16,7.228,c,11);crossGable(w+.18,7.308,7.06,c)
  });
  for(let j of [-1,1]){
   facade(j*w/2,0,j*front,()=>{
    simpleDoor(-1.6,.785,1.083,2.128,bottle);stoop(-1.6,1.68,5,walnut,false);
    for(let x of [-6.4,-3.8,1.3,4.46])pane(x,1.38,.47,.688,0,2);
    for(let x of [-6.4,-4.33,.18,2.35,4.46,6.34])pane(x,3.697,.763,1.071,bottle);
    rail(c,2.28,d,.176);joists(d,4.716,c,18);
    for(let x of [-7.389,-5.3,-3.35,-.84,1.33,3.4,5.385,7.4])stud(c,x,2.287,4.62)
   });
   facade(j*(w/2+.09),0,j*front,()=>{
    framework(d+.173,4.89,2.34,c,[-7.43,-5.33,-3.21,-1.1,1.072,3.237,5.395,7.417]);rail(c,5.59,d);
    for(let x=-6.414;x<7;x+=2.138){
     pane(x,6.217,.776,1.069,bottle);brace(c,x-.5,4.918,x+.34,5.589)
    }
    for(let x of [-5.04,-1.74,1.74,5.04])dormer(x,8.794,-.915,1.19,1.041,clay,0xd7b59d)
   })
  }
  facade(0,-d/2-.11,pi,()=>{joists(w,7.21,c,11);crossGable(w+.18,7.308,7.06,c);for(let x of [-3,-1,1,3])pane(x,6.181,.76,1.062,bottle)});
  box(quarry,ashlar,1.39,13.775,2.9,.61,2.183,.557)
 })
}
function numberTwo(){
 const w=12.2,d=6.3,slate=0xe4f6ff;
 place(2,2.13,w,d,()=>{
  box(grey,0xc0bdac,0,.273,0,w+.027,1.438,d+.025);
  box(lime,0xffede0,0,2.96,0,w,3.972,d);
  here(0,0,0,front,()=>eave(d,w,4.946,3.67,mossRoof,0xdbc0ae));
  facade(0,d/2,0,()=>{
   simpleDoor(-.91,.013,.82,1.963,0xb17a52);pane(-1.89,1.795,.362,.383,0,0,walnut,1);
   pane(-1.89,3.787,.386,1.042,0,0,walnut,1);
   for(let [x,k] of [[-4.327,0],[2.134,-1],[3.482,1]])pane(x,2.739,.921,.802,slate,k);
   dormer(.73,5.324,-.149,1.174,1.258,mossRoof,0x9c8983,true)
  });
  for(let j of [-1,1])facade(j*w/2,0,j*front,()=>{
   pane(-.997,1.57,.71,.849);pane(.992,3.611,.855,.95,slate);pane(-.953,3.611,.799,.95,slate);pane(0,6.41,.627,.865)
  });
  facade(0,-d/2,pi,()=>{for(let x of [-4.337,-1.991,2.498,4.4])pane(x,3.034,.857,.83,slate);simpleDoor(.291,0,1.112,2.077,walnut)});
  here(7.041,0,-.335,0,()=>{
   box(rubble,ashlar,0,.35,0,1.983,1.619,5.26);block(0,0,2,5.29);
   box(boards,0x957456,0,1.97,0,1.959,1.868,5.215);
   for(let i=0;i<13;i++)plank(walnut,-.925+i*.152,2.15,.137,2.28,.133,2.645);
   box(mossRoof,0xc7ac96,.028,3.554,0,2.552,.157,5.78,0,0,-.397)
  })
 })
}

function numberSix(){
 const w=13.55,d=9.35,c=0xa86553;
 place(4,1.89,w,d,()=>{
  box(lime,0xfffae9,0,2.073,0,w,5.296,d);
  box(lime,0xfff4df,0,6.21,0,w+.216,3.012,d+.229);
  here(0,0,0,front,()=>eave(d+.229,w+.216,7.702,5.785,mossRoof,0xebd2bb));
  facade(0,d/2,0,()=>{
   simpleDoor(-.45,.08,1.106,1.98,0x684338);simpleDoor(2.64,1.43,1.105,2.042,0x784c38);
   stoop(2.64,1.957,9,walnut);pane(-4.9,1.59,.733,.853);pane(-1.6,3.877,.6,.83);pane(5.72,3.845,.871,.972);
   for(let x of [-5.278,-4.432])pane(x,4.145,.498,.574,0,0,walnut);
   for(let y of [2.67,3.692,4.602])plank(c,-4.826,y,3.819,.174);
   for(let x of [-6.609,-4.837,-3.001])stud(c,x,2.666,4.616,.183);
   brace(c,-6.56,4.6,-5.796,2.71,.155);brace(c,-3.02,4.58,-3.747,2.71,.151);
   joists(w+.09,4.739,c,21)
  });
  for(let i of [1,-1])facade(0,i*(d/2+.1145),i>0?0:pi,()=>{
   framework(w+.216,4.939,2.68,c,[-6.744,-6.3,-5.286,-4.971,-3.94,-2.62,-1.59,-.507,1.512,2.789,4.147,4.659,5.759,6.744]);
   for(let x of [-5.792,-4.451,-1.056,2.185,5.196])pane(x,6.37,.742,1.013,0,0,0x685048);
   rail(c,5.712,w+.21,.121);rail(c,7.041,w+.21,.114);
   for(let x of [-5.8,-4.474,-.051,1.145,6.292])brace(c,x,4.98,x+.522*(x<-4.5||x>0?1:-1),5.687,.112);
   brace(c,-3.63,4.931,-2.79,7.629,.128);
   brace(c,.946,4.931,1.538,6.671,.176);stud(c,-2.001,4.95,7.59,.108);
   for(let x of [-3.53,-1.162])dormer(x,8.269,-.285,.948,1.017,mossRoof,0xe1b49c);
   for(let x of [-5.05,.155,4.722])dormer(x,10.614,-2.247,.935,.966,mossRoof,0xe1b49c)
  });
  for(let i of [-1,1])facade(i*(w/2+.108),0,i*front,()=>{
   joists(d,4.738,c,14);
   framework(d+.2,4.92,2.762,c,[-4.7,-3.106,-1.44,.674,2.442,4.679]);
   for(let x of [-3.82,-.45,3.6]){pane(x,3.633,.648,.858,0,0,0x926548,2,-.108);pane(x,6.159,.764,1.105)}
   for(let [y,l] of [[7.71,9.58],[8.628,7.943],[10.136,5.432],[11.659,3.018]])rail(c,y,l);
   stud(c,0,7.7,13.38);
   for(let j of [-1,1]){
    brace(c,0,13.42,j*4.706,7.742,.194);stud(c,j*2.31,7.72,10.558);brace(c,j*3.692,7.717,j*2.34,9.32);pane(j*1.231,9.29,.681,1.066);pane(j*.676,10.99,.558,.822)
   }
  });
  box(quarry,ashlar,-.658,12.884,.951,.676,2.673,.7)
 })
}
function painting(w,h,paint){
 const map=canvas(w,h,paint);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return new T.MeshStandardMaterial({map,transparent:true,alphaTest:.3,roughness:.71})
}
const clockFace=painting(768,768,g=>{
 g.fillStyle='#771e20';g.fillRect(0,0,768,768);g.translate(384,384);
 g.strokeStyle=g.fillStyle='#f9cc68';g.lineWidth=7;
 for(let a of [-1,1])for(let b of [-1,1]){g.beginPath();g.arc(a*314,b*314,17,0,tau);g.fill()}
 g.fillStyle='#191920';g.beginPath();g.arc(0,0,367,0,tau);g.fill();g.stroke();
 g.fillStyle='#75191d';g.beginPath();g.arc(0,0,238,0,tau);g.fill();g.stroke();
 g.font='bold 83px Georgia';g.textAlign='center';g.fillStyle='#ffe483';
 for(let roman of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']){
  g.fillText(roman,0,-268);g.rotate(pi/6)
 }
 for(let n=0;n<60;n++){g.fillRect(-2,-357,4,10);g.rotate(pi/30)}
});
const gilded=new T.MeshStandardMaterial({color:0xffdc77,metalness:.27,emissive:0x5a3714});
// Die Zeiger der Turmuhr gehen mit der Spieluhr: je Zifferblatt ein kurzer für die Stunde und ein langer für die Minuten, alle in einem Netz.
const zifferblaetter=[];
let uhrzeiger=null,zeigerstand=-1;
function stelleTurmuhr(stunde){
 const minute=Math.floor(stunde*60);
 if(minute===zeigerstand||!zifferblaetter.length)return;
 zeigerstand=minute;
 if(!uhrzeiger){uhrzeiger=new T.InstancedMesh(cube,gilded.clone(),zifferblaetter.length*4);uhrzeiger.material.color.multiply(C(0xffe185));uhrzeiger.name='uhrzeiger';scene.add(uhrzeiger)}
 const teil=new T.Object3D();let i=0;
 for(const blatt of zifferblaetter)for(const [a,l] of zeigerwinkel(minute/60).map((w,k)=>[-w,[.568,.883][k]]))for(const spitze of [false,true]){
  const r=l*(spitze?.884:.4);
  teil.position.set(-sin(a)*r,19.306+cos(a)*r,spitze?.164:.162);teil.rotation.z=a+(spitze?pi/4:0);
  if(spitze)teil.scale.set(.081,.081,.061);else teil.scale.set(.039,l*1.13,.052);
  teil.updateMatrix();uhrzeiger.setMatrixAt(i++,teil.matrix.premultiply(blatt))
 }
 uhrzeiger.instanceMatrix.needsUpdate=true;uhrzeiger.boundingSphere=null
}
function dial(){
 draw(plane,clockFace,0xffffff,0,19.306,.117,2.064,2.064,1);
 zifferblaetter.push(frame.clone());
 pole(gilded,0xffda73,0,19.306,.19,.075,.06,front)
}
function vent(x,y,w=.62,h=.706){
 box(quarry,0xf2e5c7,x,y,.048,w+.177,h+.159,.146);
 for(let j=0;j<5;j++)plank(0xbb5142,x+w*((j+.5)/5-.5),y,w/5-.004,h,.035,.149);
 for(let b of [-1,1])box(metal,iron,x-w*.28,y+h*.268*b,.19,w*.49,.025,.048)
}
function ulrich(){
 const w=10.8,d=7.25,wall=0xfff9f1;
 place(0,.54,w,d,()=>{
  box(lime,wall,0,3.882,0,w,7.062,d);
  box(rubble,ashlar,0,-.055,0,w+.11,1.238,d+.11);edges(w,d,.55,6.85);
  here(0,0,0,front,()=>eave(d,w,7.4,4.126,clay,0xc0ad9e,wall,.174));
  facade(0,d*.5,0,()=>{
   for(let x of [-1.128,1.514,4.11])pane(x,4.548,1.004,3.451,0,2,0x5f5642,3);
   arch(-3.816,.209,1.358,2.859,walnut);box(quarry,ashlar,-3.816,.052,.365,2.206,.33,1.026)
  });
  facade(0,-d*.5,pi,()=>{
   for(let x of [-2.856,.047,3.32])vent(x,6.221,.524,.643);
   for(let x of [1.029,2.916])pane(x,1.832,.894,1.139,0,2);
   for(let x of [-1.819,-1.017])box(quarry,0xc8bdac,x,1.645,.087,.625,1.355,.168)
  });
  facade(-w/2,0,-front,()=>{vent(0,8.672,.59,.848);vent(-2.024,6.19);vent(2.024,6.19);box(quarry,ashlar,0,7.4,.001,d,.123,.19)});
  box(metal,iron,-5.799,11.917,0,.098,1.236,.107);box(metal,iron,-5.799,12.059,0,.098,.103,.681);
  here(8.36,0,0,0,()=>{
   let b=6.294;
   box(lime,wall,0,8.352,0,b,18.006,b);block(0,0,b+.125,b+.127);
   edges(b,b,0,17.392);
   for(let y of [4.966,10.568,17.307])box(quarry,0xd4cab9,0,y,0,b+.246,.164,b+.246);
   eave(6.294,5.288,17.22,5.15,mossRoof,0xbfb3ab,wall,.106);
   for(let i=0;i<4;i++)facade(0,0,i*front,()=>facade(0,b*.5,0,()=>{
    arch(0,13.639,1.118,2.72,0x271e18,false);
    if(i%2===0){
     box(quarry,ashlar,0,9.709,.044,.538,1.274,.164);box(plain,0x3e3130,0,9.709,.15,.273,1.01,.04);
     for(let q=-6;q<=6;q++){
      let hh=5.644-Math.abs(q)*.815;
      box(lime,wall,q*.495,17.33+hh*.5,-.116,.496,hh,.347);
      box(quarry,0x968774,q*.495,17.34+hh,-.137,.597,.129,.538)
     }
     dial();box(oak,0x55453c,0,21.454,.092,.464,.716,.117)
    }
   }));
   pole(gilded,0xffe8bc,0,23.147,0,.027,2.101);box(gilded,0xffdf84,0,23.809,0,.736,.045,.045);
   for(let y of [22.737,23.113])draw(orb,gilded,0xffd268,0,y,0,.142,.173,.142)
  });
  facade(6.19,-3.307,pi,()=>{
   block(0,1.35,8.472,2.8);
   box(lime,wall,-2.012,1.204,1.22,4.468,3.523,2.757);
   box(clay,0xc4a899,-.816,3.51,1.224,10.325,.213,3.873,.438);
   for(let x of [-3.396,-2.297])facade(x,2.603,0,()=>pane(0,1.717,.689,1.172,0,2));
   box(lime,wall,.617,1.396,.291,1.984,3.488,1.382);
   facade(.682,1.003,0,()=>arch(0,.129,1.3,2.595,walnut));
   box(quarry,ashlar,1.057,.001,1.776,2.496,.273,1.736);
   for(let x of [1.749,4.169])pole(oak,walnut,x,1.468,2.794,.075,3.004)
  })
 })
}

const signRathaus=painting(768,128,g=>{
 g.font='bold 76px Georgia';g.textAlign='center';g.fillStyle='#5a3d24';g.fillText('R A T H A U S',384,91)
});
signRathaus.alphaTest=.04;
const wheat=painting(384,512,g=>{
 g.scale(2,2);
 g.fillStyle='#386897';g.beginPath();g.roundRect(3,3,186,250,[4,4,91,91]);g.fill();g.strokeStyle=g.fillStyle='#f8edd2';g.lineWidth=7;g.stroke();
 for(let x of [57,135]){
  g.fillRect(x-4,51,8,157);for(let y of [59,78,97,116])for(let b of [-1,1]){
   g.beginPath();g.ellipse(x+b*11,y,8,16,b*.65,0,tau);g.fill()
  }
 }
});
// Die Ritzung im Lack zeigt sich erst schräg von der Seite. Rot: Tiefe der Rille, Grün: ihr Gefälle längs der Tafel.
const ritzTafel=new T.Matrix4(),ritzkarte=(()=>{
 const w=384,h=512,q=canvas(w,h,g=>{g.filter='blur(1px)';g.fillStyle=g.strokeStyle='#fff';mausPfad(g)}).image.getContext('2d').getImageData(0,0,w,h).data;
 const daten=new Uint8Array(w*h*4),tief=(x,y)=>q[(y*w+clamp(x,0,w-1))*4+3];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=((h-1-y)*w+x)*4;daten[i]=tief(x,y);daten[i+1]=clamp(128+(tief(x+2,y)-tief(x-2,y))*.5,0,255);daten[i+3]=255
 }
 const t=new T.DataTexture(daten,w,h);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t
})();
wheat.onBeforeCompile=s=>{
 s.uniforms.ritzkarte={value:ritzkarte};
 s.vertexShader='varying vec3 tafelQuer;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  tafelQuer=(modelViewMatrix*instanceMatrix*vec4(1.,0.,0.,0.)).xyz;`);
 s.fragmentShader='uniform sampler2D ritzkarte;varying vec3 tafelQuer;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 zurKamera=normalize(vViewPosition);
  float flach=degrees(acos(clamp(abs(dot(normalize(vNormal),zurKamera)),0.,1.)));
  float zeigt=smoothstep(20.,40.,flach)*(1.-smoothstep(60.,75.,flach));
  vec2 ritz=texture2D(ritzkarte,vMapUv).rg;
  float rand=(ritz.g-.502)*2.*sign(dot(normalize(tafelQuer),zurKamera));
  outgoingLight*=1.-.62*ritz.r*zeigt;
  outgoingLight+=vec3(.62,.72,.85)*.30*max(rand,0.)*zeigt;
  #include <opaque_fragment>`)
};
// Vier Flächen treffen sich an einem verkürzten First.
function hip(w,d,y,h,r){
 const side=dist(d/2,h),end=dist(w/2-r,h);
 for(let j of [-1,1])for(let k of [0,1])facade(0,0,(j<0?pi:0)+k*front,()=>{
  const half=(k?d:w)*.5,depth=(k?w:d)*.5,top=k?0:r,dz=k?r:0,l=k?end:side;
  const ecke=(x,oben)=>[x,y+(oben?h:0),oben?dz:depth,x,oben?0:l],n=[0,(depth-dz)/l,h/l];
  ziegelnetz(terra,0xf2d8c8,[{poly:k?[ecke(-half,0),ecke(half,0),ecke(0,1)]:[ecke(-half,0),ecke(half,0),ecke(top,1),ecke(-top,1)],n}]);
  box(oak,0x806253,0,y-.061,depth-.086,half*2,.193,.196);
  if(!k)for(let b of [-1,1])beam([b*r,y+h,0],[b*half,y,depth],.1,terra,0xc99478,.1,cyl)
 });
 box(terra,0xc99478,0,y+h,0,2*r+.132,.112,.156)
}
function windowGarden(x,y){
 plank(0x875738,x,y,1.044,.2,.226,.312);
 for(const j of [-1,1])plank(0x6b4a34,x+j*.36,y-.135,.075,.08,.42,.19);
 const ort=V(x,y,0).applyMatrix4(frame),art=Math.abs(Math.floor(ort.x*3.7+ort.z*2.3))%2;
 for(let i=-1;i<2;i++)bluete((art+(i?0:1))%2,x+i*.32,y+.09,.35,1.12+.06*i,i*.3);
 // Die früheren Blüten zogen 103 Zufallszahlen. Ohne sie rückt alles, was danach gebaut wird.
 for(let n=103;n;n--)rand()
}
function rathaus(){
 const w=19.5,d=11.5,c=0xffd9ad;
 place(1,-1.65,w,d,()=>{
  box(lime,0xffe5bf,0,1.172,0,w,4.082,d);box(lime,0xfff0d7,0,4.542,0,w+.123,2.724,d+.124);
  box(quarry,ashlar,0,-.091,0,w+.073,.828,d+.074);
  hip(20.392,12.493,5.968,4.978,6.04);
  // Mauerlatte: schließt den Spalt zwischen Wand und Traufe, durch den der helle Dachraum schien.
  box(oak,0x6b4a34,0,5.96,0,w+.12,.2,d+.12);
  facade(0,d/2,0,()=>{
   for(let x of [-8.671,-6.855,-4.705,-1.112,5.18,8.29])pane(x,1.986,.836,1.276,0,2,0xd7b787);
   arch(2.366,.102,1.451,2.529,0xb5845f);
   box(quarry,ashlar,2.366,.012,.327,2.038,.226,1.047);
   draw(plane,signRathaus,0xffffff,2.366,3.03,.03,3.319,.577,1);
   draw(plane,wheat,0xffffff,.71,2.188,.146,.679,.946,1);ritzTafel.multiplyMatrices(frame,frameAt(.71,2.188,.146))
  });
  for(let j of [1,-1])facade(0,j*(d/2-.006),j===1?0:pi,()=>{
   let grid=[-9.691,-8.015,-6.19,-3.479,-1.867,.248,1.818,3.448,5.105,6.805,8.366,9.694];
   framework(w+.096,3.274,2.497,c,grid);rail(c,4.314,w+.1,.098);rail(c,5.061,w+.1,.098);
   for(let i=1;i<grid.length;i++){
    let x=(grid[i]+grid[i-1])/2;
    pane(x,5.011,.776,1.232,0,0,0xffdbab,2,.068);
    for(let b of [-1,1])brace(c,x,3.338,x+.514*b,4.276,.098);
    if(i>2&&i<10&&j>0)windowGarden(x,4.172)
   }
   for(let x of [-5.937,5.937]){dormer(x,6.551,-.481,1.792,1.461,terra,0xffd5c9);plank(c,x,7.276,.116,1.364,.086,-.271)}
   if(j===1){
    box(lime,0xffefd7,0,7.306,-2.352,6.312,2.938,4.706);
    here(0,0,-1.979,0,()=>hip(6.593,4.625,8.793,1.935,.17));
    for(let b of [-1,1]){
     brace(c,b*3.721,5.897,b*3.048,8.751,.192);
     for(let x of [.43,1.719,2.946])stud(c,b*x,5.91,8.768);
     for(let x of [.99,2.248])pane(b*x,7.644,.791,1.349,0,0,0xffdbbb,2,.001)
    }
    for(let y of [5.964,6.811,8.576])rail(c,y,6.298)
   }
  });
  for(let j of [-1,1])facade(j*(w/2-.0065),0,j*front,()=>{
   framework(d,3.241,2.599,c,[-5.624,-3.489,-1.14,1.14,3.489,5.624]);
   for(let x of [-4.54,-2.284,0,2.284,4.54]){pane(x,4.62,.832,1.305,0,0,0x926548,2,.068);pane(x,1.86,.765,1.146,0,0,0x926548,2,.0065)}
  });
  for(let x of [-3.6,4.05])box(quarry,0xffeadd,x,10.597,-.75,.612,1.743,.711)
 })
}
function ortskern(){
 const saved=seed;ulrich();rathaus();numberTwo();numberFour();numberSix();setzeWelt.seed(saved)
}

// Late summer plantings and building furniture, placed in each local street elevation.
function streetscape(){
 const saved=seed;
 const clusters=laubstoff('0.027');
 const twig=new T.PlaneGeometry();twig.name='strauch';twig.userData.range=36;
 function bush(x,z,r,h,wall=false,zeichnen=true){
  let base=V(x,0,z).applyMatrix4(frame),y0=H(base.x,base.z)-base.y;
  for(let i=0;i<42;i++){
   let a=i*2.39996,u=r*range(.44,.94),f=range(.08,.98);
   let v=y0+h*(1-f*f)*.91,z0=z+sin(a)*u*f*(wall?.28:1),x0=x+cos(a)*u*f;
   let c=C(pick([0x779962,0x829c67,0x97a559,0x5c854e,0x68905b])).multiplyScalar(1+.6*(1-f));
   const neigung=range(-1.1,1.1),drehung=range(-1.43,1.43);
   // Der Zweig wächst vom Fuß des Strauchs nach außen, mit etwas Streuung. laubstoff() beleuchtet ihn nach dieser Richtung.
   const raus=V(x0-x,(v-y0)*.9+h*.35,z0-z).normalize();
   const lage=new T.Quaternion().setFromUnitVectors(up,raus).multiply(new T.Quaternion().setFromEuler(new T.Euler(neigung*.35,a,drehung*.35,'YXZ')));
   if(zeichnen)draw(twig,clusters,c,x0,v,z0,.846*r,.762*r,1,lage)
  }
 }
 function vine(x,top,sign){
  let a=x,b=.055;
  for(let n=0;n<top/.22;n++){
   let u=a+range(-.188,.204)+.028*sign,v=b+.224;
   brace(0x71492f,a,b,u,v,.017,.168);
   for(let j=0;j<4;j++){
    const dx=range(-.248,.242);
    draw(twig,clusters,pick([0x95ac66,0x749849,0x84a45d,0xc3bb5a]),u+dx,v+range(-.09,.1),range(.18,.257),.497,.515,1,range(-.73,.42),range(-.617,.699),-dx*5)
   }
   a=u;b=v
  }
  bush(x,.342,.504,.611,true)
 }
 function planter(x,z,h){
  obj('topf',x,0,z,h,range(.1,2),0xaf7759);
  for(let i=0;i<3;i++)bluete(2+i%2,x+h*.16*cos(i*2.1),h*.9,z+h*.16*sin(i*2.1),h*1.75,i*2.1);
  for(let n=36;n;n--)rand()
 }
 function site(i,fn){
  const [x,z,a,w,d]=footprints[i];here(x,H(x,z)-.04,z,a,()=>facade(0,d/2,0,()=>fn(w,d)))
 }
 site(3,()=>{
  bush(-.92,.516,.79,1.017,true);bush(4.333,.635,.83,.697);
  vine(-4.37,3.713,-1);planter(-.323,.562,.385);
  for(let b of [-1,1]){
   obj('licht',b*4.291,2.128,.223,.384);
   pole(metal,0x5b4633,b*4.78,4.981,.152,.036,4.871)
  }
  for(let x of [-3.48,-1.23,.84,3.078])box(metal,0x6a6561,x,2.174,.099,.311,.048,.088)
 });
 site(4,()=>{
  for(let [x,h] of [[-6.1,1.512],[-5.575,.647],[-3.73,.778],[-2.965,1.477],[-2.08,.617],[.957,1.15],[1.68,.846]])bush(x,.727,.664,h);
  planter(-1.389,.501,.494);obj('licht',3.371,3.11,.316,.392);
  for(let j=0;j<24;j++)box(rubble,0xcab397,-6.57+.539*j,.014,1.417,.513,.252,.214,0,range(-.1,.1))
 });
 site(2,()=>{
  vine(5.516,4.464,-1);obj('licht',-.061,2.122,.166,.446);planter(-1.578,.432,.469);
  obj('kiste',-4.951,.057,.509,.498,.144);obj('korb',-4.82,.54,.51,.317,.55);
  barrel(-5.748,.38,.842)
 });
 site(1,()=>{
  for(let j of [-1,1]){
   let x=2.395+j*3.275;
   for(let i=0;i<6;i++)for(let q=0;q<2;q++)box(quarry,ashlar,x+(i-2.5)*.605,.146*q+.016,1.164,.591,.182,.276);
   for(let i=0;i<5;i++)bush(x+(i-2)*.647,.757,.551,range(.593,1.094));
   obj('licht',2.409+j*1.063,2.162,.253,.428)
  }
 });

 // An der Kirche steht statt der ersten vier Sträucher die Hecke. Sie ziehen ihre Zufallszahlen weiter, sonst verschöbe sich alles Folgende.
 kirchhecke();
 let nr=0;
 for(let [x,z,r,h] of [[-17.02,-4.081,1.42,1.22],[-18.158,-4.173,.96,.78],[-14,-8,1.022,1.21],[-16.4,-5.444,.76,.597],[-10.22,8.29,.819,1.075],[-34,-16.968,1.088,.731],[-45.37,-26,1.621,1.475],[-48,-26,1.638,1.088],[-56,-22.66,1.671,1.425],[-53.85,-23.834,1.541,1.179],[-26.197,-37.5,1.927,1.529],[-32,15.2,1.782,1.473]]){
  bush(x,z,r,h,false,nr++>3);if(h>1.3)block(x,z,r,r)
 }
 for(let [x,z,a,w,d] of houses){
  if(dist(x+33,z+12)>46)continue;
  here(x,H(x,z),z,a,()=>facade(0,d/2,0,()=>{
   let j=x<0&&Math.abs(z)%2?1:-1;vine(j*(w/2-.396),range(1.476,4.477),-j);
   if(x===-42){
    windowGarden(0,3.769)
   }
  }))
 }
 for(let [x,z,a,l] of [[-30.86,23.315,1.551,8.83],[-21.677,12.41,.481,3.887],[-26.4,37.57,.79,6.11],[-4.83,46.13,-1.177,6.333]]){
  here(x,H(x,z),z,a,()=>{
   for(let n=0;n<3;n++)for(let j=-l/2+(n%2)*.328;j<l/2;j+=.658){
    box(rubble,pick([0xc3b89e,0xb7b091,0xd3c4a4]),j,n*.235,.007,.651,.233,.467,0,range(-.04,.04))
   }
   box(quarry,ashlar,.136,.626,0,l+.656,.126,.556);
   block(0,0,l+.535,.535)
  })
 }
 setzeWelt.seed(saved)
}
export {PUTZ,ashlar,brace,clay,footprints,holz,landmarks,lime,mossRoof,oak,ortskern,painting,pane,plank,quarry,rail,ritzTafel,rubble,simpleDoor,stelleTurmuhr,streetscape,stud,terra,walnut,windowGarden};
