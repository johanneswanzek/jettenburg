'use strict';
// Hände für Nahaufnahmen. Wichtige Namen: feineHaende, fingers, handstoff, mitHaenden.
import './alltag.js';
import {T,V,clamp,sin,small,tex} from './welt.js';
import {decode} from './details.js';
import {hautlicht} from './figurstoff.js';
import {group,piece} from './leben.js';
import {trocken} from './luft.js';
// Die Farbkarte liegt auf .72, damit der Hautton im Material steht.
const KARTENTON=1/.72;
let fingerForm=null;
// Linke Hand aus der Werkstatt (werkstatt/figuren/haende.py). Formziele: halb geschlossen und Faust.
function fingers(){
 if(fingerForm)return fingerForm;
 const punkt=decode(HAND.punkt,Uint16Array),uv=decode(HAND.uv,Uint16Array),dreieck=decode(HAND.dreieck,Uint16Array),[offen,...ziele]=['offen','halb','faust'].map(name=>decode(HAND[name],Int16Array));
 const forme=ort=>{
  // Normalen am geschlossenen Netz, sonst bliebe an der Kartennaht eine Kante stehen.
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(Float32Array.from(ort,w=>w*1e-5),3));
  g.setIndex(Array.from(dreieck,e=>punkt[e]));g.computeVertexNormals();
  return ['position','normal'].map(name=>new T.Float32BufferAttribute(Array.from(punkt).flatMap(i=>Array.from(g.attributes[name].array.subarray(i*3,i*3+3))),3))
 };
 const geo=new T.BufferGeometry(),[ort,normale]=forme(offen),formen=ziele.map(forme);
 geo.setAttribute('position',ort);geo.setAttribute('normal',normale);
 geo.setAttribute('uv',new T.BufferAttribute(uv,2,true));geo.setIndex(new T.BufferAttribute(dreieck,1));
 geo.morphAttributes.position=formen.map(f=>f[0]);geo.morphAttributes.normal=formen.map(f=>f[1]);
 return fingerForm=geo
}
function handstoff(ton){
 const orm=tex('hand_orm',true),m=trocken(new T.MeshStandardMaterial({color:new T.Color(ton).multiplyScalar(KARTENTON),map:tex('hand_farbe'),normalMap:tex('hand_normal',true),roughnessMap:orm,aoMap:orm,roughness:1}));
 m.onBeforeCompile=hautlicht;return m
}
function feineHaende(o,by,hautton,man){
 const skin=handstoff(hautton);
 o.hands=['Right','Left'].map((side,k)=>{
  const hand=by[side+'Hand'],j=k?1:-1;
  const palm=group(hand);
  palm.quaternion.setFromUnitVectors(V(0,-1,0),hand.position.clone().normalize());
  const scale=man?1.044:.92;
  const handMesh=piece(palm,fingers(),skin,0,-.004,0,j*scale,scale,scale);
  const hem=group(hand.parent,...hand.position.toArray());
  hem.quaternion.copy(palm.quaternion);
  return {palm,hem,handMesh}
 });
 return o.hands[0].palm
}
function mitHaenden(o,t,d){
 if(!o.hands)return;
 for(let k=0;k<2;k++){
  const {hem,handMesh}=o.hands[k];
  const work=o.work||0,grip=o.grip||0;

  const gripTool=!k&&o.i!==0&&o.i!==3;
  const flex=k?(.198+.087*work):Math.max(grip*.39,work*(gripTool?.96:.31),.21);
  const curl=clamp(flex+.037*sin(t*2.07+k)-.145*(o['palm'+k]||0),.035,.92);
  const weights=handMesh.morphTargetInfluences;
  weights[1]=Math.max(0,(curl-.45)/.47);
  weights[0]=Math.min(1,curl/.45)-weights[1];
  handMesh.visible=d<(small?5.7:9.5);
  hem.visible=handMesh.visible
 }
}

export {feineHaende,fingers,handstoff,mitHaenden};
