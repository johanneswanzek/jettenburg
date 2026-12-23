'use strict';
// Kleine Wiesenblumen aus Dreiecken: Margerite, Hahnenfuß und Rotklee, je mit Stiel, Blättern und einzelnen Blütenblättern. Wichtige Namen: wiesenblume.
// Maße in Metern. Nur die Höhe steht in Einheiten von 1, sie kommt beim Setzen dazu. Die Farben stehen an den Ecken.
import './gruen.js';
import {H,T,cos,draw,sin,small,tau,winds} from './welt.js';
const wiesenblume=(()=>{
 const stoff=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});winds(stoff,'0.02');
 function bau(name,malen){
  const ort=[],farbe=[],uv=[];
  // Ein Dreieck. `dunkel` tönt die erste Ecke, so liegt der Grund eines Blütenblatts im Schatten.
  function dreieck(a,b,c,ton,dunkel=1){
   const f=new T.Color(ton);
   [a,b,c].forEach((p,i)=>{const k=i?1:dunkel;ort.push(...p);farbe.push(f.r*k,f.g*k,f.b*k);uv.push(.5,Math.max(0,p[1]))})
  }
  // Ein Blütenblatt als Raute vom Kelch zur Spitze: Winkel, Länge, halbe Breite, Höhe am Grund und an der Spitze.
  function blatt(a,lang,breit,unten,oben,ton,innen=0){
   const s=sin(a),c=cos(a),m=innen+(lang-innen)*.6,y=(unten+oben)/2;
   const g=[s*innen,unten,c*innen],l=[s*m-c*breit,y,c*m+s*breit],r=[s*m+c*breit,y,c*m-s*breit],t=[s*lang,oben,c*lang];
   dreieck(g,l,t,ton,.72);dreieck(g,t,r,ton,.72)
  }
  // Stiel aus zwei gekreuzten Streifen, darunter vier Laubblätter.
  for(const [u,v] of [[.0025,0],[0,.0025]]){
   dreieck([-u,0,-v],[u,0,v],[u*.7,.99,v*.7],0x5d7130,.7);dreieck([-u,0,-v],[u*.7,.99,v*.7],[-u*.7,.99,-v*.7],0x5d7130,.7)
  }
  for(let k=0;k<4;k++)blatt(k*1.9+.4,.045,.009,.08+k*.12,.2+k*.13,k%2?0x6d8237:0x5b7230);
  malen(blatt);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(ort,3));g.setAttribute('color',new T.Float32BufferAttribute(farbe,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  // Alle Flächen nehmen das Licht von oben, wie das Gras ringsum.
  g.setAttribute('normal',new T.Float32BufferAttribute(ort.map((_,i)=>i%3===1?1:0),3));
  g.userData.range=small?30:42;g.userData.blume=name;return g
 }
 const arten=[
  // Hahnenfuß: fünf breite, aufgestellte Blätter
  bau('Hahnenfuß',blatt=>{for(let k=0;k<5;k++)blatt(k*tau/5,.017,.0085,.97,1.03,k%2?0xf2cb1e:0xf7d83a);for(let k=0;k<4;k++)blatt(k*tau/4,.005,.003,1,1.01,0xb58a12)}),
  // Margerite: zwölf schmale weiße Blätter um eine gelbe Mitte
  bau('Margerite',blatt=>{for(let k=0;k<12;k++)blatt(k*tau/12,.027,.0052,1,k%2?.985:1.005,k%2?0xf3f1e8:0xfbfaf4,.004);for(let k=0;k<6;k++)blatt(k*tau/6,.0085,.0046,1.02,1.01,0xe3a820)}),
  // Rotklee: drei Kränze schmaler Blättchen, nach oben enger
  bau('Rotklee',blatt=>{for(let j=0;j<3;j++)for(let k=0;k<7;k++)blatt((k+j*.5)*tau/7,[.014,.012,.007][j],.0034,.95+j*.02,[.99,1.03,1.06][j],[0xa9587f,0xc17499,0xd795b3][j])})
 ];
 // Setzt eine Blume, deren Kopf `hoch` Meter über dem Boden steht. Drehung und Neigung folgen aus dem Ort, es wird nicht gewürfelt.
 return (art,x,hoch,z)=>{
  const h=Math.max(.09,hoch);
  draw(arten[art],stoff,0xffffff,x,H(x,z),z,1.15,h,1.15,.16*sin(x*37),(x*17.3+z*29.1)%tau,.16*sin(z*41))
 }
})();
export {wiesenblume};
