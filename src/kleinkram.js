'use strict';
// Dorfdinge der sparsamen Fassung, je Feld zu einem Netz verschmolzen: ein Zeichenaufruf statt einem je Art. Wichtige Namen: legeKleinkram, zeigeKleinkram.
// Ein Feld wird gebaut, wenn man ihm nahe kommt, und weggeräumt, wenn man es verlässt. So bleibt der Speicher klein.
import {T,scene} from './welt.js';
const felder=new Map();
let stoff;
// Nimmt ein Ding [Form, Lage] auf. Schuppen, Karren, Zäune und Mauern sieht man bis 48 m, alles Kleinere nur bis 26 m. Nur die großen werfen Schatten.
function legeKleinkram(form,lage,material){
 const gross=form.userData.range>=72||/zaun|mauer/.test(form.name),weit=Math.min(form.userData.range,gross?48:26);
 stoff=material;
 // Kantenlängen gemessen: So liegen Dreiecke und Zeichenaufrufe an Kirche, Dorfbrunnen und Ochsen zusammen am niedrigsten.
 const kante=gross?32:20,e=lage.elements,i=Math.floor(e[12]/kante),j=Math.floor(e[14]/kante),k=i+','+j+','+gross;
 if(!felder.has(k))felder.set(k,{x:(i+.5)*kante,z:(j+.5)*kante,kante,weit:0,liste:[],netz:null,gross});
 const f=felder.get(k);f.liste.push([form,lage]);f.weit=Math.max(f.weit,weit)
}
function verschmilz(liste){
 let n=0,m=0;for(const [g] of liste){n+=g.attributes.position.count;m+=g.index.count}
 const ort=new Float32Array(n*3),nor=new Int8Array(n*4),uv=new Uint16Array(n*2),ton=new Uint8Array(n*4).fill(255),index=n>65535?new Uint32Array(m):new Uint16Array(m);
 let ab=0,q=0;
 for(const [g,lage] of liste){
  const e=lage.elements,p=g.attributes.position,a=g.attributes.normal,b=g.attributes.uv.data.array,sb=g.attributes.uv.data.stride,ob=g.attributes.uv.offset,c=g.attributes.color.data.array,d=a.data.array;
  for(let i=0;i<p.count;i++){
   const x=p.array[i*3],y=p.array[i*3+1],z=p.array[i*3+2],o=ab+i,u=d[i*4],v=d[i*4+1],w=d[i*4+2];
   for(let k=0;k<3;k++){ort[o*3+k]=e[k]*x+e[4+k]*y+e[8+k]*z+e[12+k];nor[o*4+k]=e[k]*u+e[4+k]*v+e[8+k]*w;ton[o*4+k]=c[i*4+k]}
   uv[o*2]=b[i*sb+ob];uv[o*2+1]=b[i*sb+ob+1]
  }
  for(let i=0;i<g.index.count;i++)index[q++]=g.index.array[i]+ab;
  ab+=p.count
 }
 const geo=new T.BufferGeometry();geo.name='kleinkram';
 geo.setAttribute('position',new T.BufferAttribute(ort,3));geo.setIndex(new T.BufferAttribute(index,1));
 geo.setAttribute('normal',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(nor,4),3,0,true));
 geo.setAttribute('uv',new T.BufferAttribute(uv,2,true));
 geo.setAttribute('color',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(ton,4),3,0,true));
 return geo
}
// Aus cull(): teil kürzt die Sichtweite wie bei den Stapeln.
function zeigeKleinkram(x,z,teil){
 for(const f of felder.values()){
  const d=Math.hypot(Math.max(0,Math.abs(x-f.x)-f.kante/2),Math.max(0,Math.abs(z-f.z)-f.kante/2)),da=d<f.weit*teil;
  if(da&&!f.netz){f.netz=new T.Mesh(verschmilz(f.liste),stoff);f.netz.receiveShadow=true;scene.add(f.netz)}
  else if(f.netz&&d>f.weit+16){scene.remove(f.netz);f.netz.geometry.dispose();f.netz=null}
  // Schatten wirft nur, was nah genug ist, dass man sie sieht.
  if(f.netz){f.netz.visible=da;f.netz.castShadow=f.gross&&d<3}
 }
}
export {legeKleinkram,zeigeKleinkram};
